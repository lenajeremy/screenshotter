// Boards over MCP end to end, as ChatGPT and Claude use them: MCP's own client finds out how to sign
// in from a refusal, registers itself, sends its person to sign in with an emailed code and approve
// it, gets its tokens, and then makes, writes, changes, looks at and comments on real boards, while
// someone else has one open. And what must not work: other people's boards, changing a board one may
// only look at, an app that was disconnected, a token from elsewhere, and the server's own network.
//
//   npm run test:mcp              (needs Chrome, or CHROME_PATH)
import { writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { Client, StreamableHTTPClientTransport, UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/client";
import WebSocket from "ws";
import { freePort, ownPostgres } from "./postgres.js";

process.env.QUIET_MAIL = "1";
process.env.COMMENT_DIGEST_MS = "60";
const { startServer } = await import("../src/app.js");
const { readConfig } = await import("../src/config.js");
const { outbox } = await import("../src/mail.js");
const { setUserPlan } = await import("../src/entitlements.js");
const { LEFT_OUT, otherBoards } = await import("../src/mcp/tools.js");
const { isPublic, safeFetch } = await import("../src/mcp/render/safe-fetch.js");

let failed = 0;
const check = (ok: unknown, what: string, saw?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}${ok || saw === undefined ? "" : `\n     saw: ${(typeof saw === "string" ? saw : JSON.stringify(saw))?.slice(0, 900)}`}`);
  if (!ok) failed++;
};

// Stands in for the image provider, and for a private service on the server's own network.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=", "base64");
const knocks: string[] = [];
const inside = http.createServer((req, res) => {
  if (req.url?.startsWith("/v1/images/")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    return void res.end(JSON.stringify({ data: [{ b64_json: PNG.toString("base64") }] }));
  }
  knocks.push(req.url ?? "");
  res.writeHead(200, { "Content-Type": "image/png" });
  res.end(PNG);
});
let connections = 0;
inside.on("connection", () => void connections++);
await new Promise<void>((ok) => inside.listen(0, "127.0.0.1", () => ok()));
const insideAt = `127.0.0.1:${(inside.address() as net.AddressInfo).port}`;

const { url: dbUrl, stop: stopDb } = await ownPostgres();
const port = await freePort();
const base = `http://localhost:${port}`;
const env = { PLANS: "enforce", DATABASE_URL: dbUrl, PORT: String(port), BASE_URL: base, OPENAI_API_KEY: "sk-test", OPENAI_BASE_URL: `http://${insideAt}` };
let server = await startServer(readConfig(env));

// ---------------------------------------------------------------------------------------------
// A person's browser: cookies, and nothing else it needs.

class Browser {
  jar = new Map<string, string>();
  async go(url: string, init: RequestInit = {}): Promise<Response> {
    let r = await fetch(new URL(url, base), { redirect: "manual", ...init, headers: { ...(init.headers as Record<string, string>), Origin: base, ...(this.jar.size ? { Cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) } });
    for (const c of r.headers.getSetCookie()) {
      const [k, ...v] = c.split(";")[0].split("=");
      if (/max-age=0/i.test(c)) this.jar.delete(k);
      else this.jar.set(k, v.join("="));
    }
    // Better Auth answers a script with where to go, and a browser opening a page with a redirect.
    if (!init.method && r.ok && r.headers.get("content-type")?.includes("json")) {
      const to = (await r.clone().json()) as any;
      if (to?.redirect && to.url) r = new Response(null, { status: 302, headers: { location: to.url } });
    }
    return r;
  }
  async post(url: string, body: unknown) {
    const r = await this.go(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, json: (await r.json().catch(() => null)) as any };
  }
  /** Sign in with an emailed code, carrying on an app's request when the page has one. */
  async signIn(email: string, oauth_query?: string) {
    await this.post("/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
    const otp = outbox.filter((m) => m.to === email).at(-1)?.text.match(/\b(\d{3}) (\d{3})\b/)?.slice(1).join("") ?? "";
    return this.post("/api/auth/sign-in/email-otp", { email, otp, ...(oauth_query ? { oauth_query } : {}) });
  }
}

/** What the page's own script sends back: the app's request, signed by the server. */
const asked = (html: string) => JSON.parse(/oauth_query(?:"|\s)*[:=]\s*("(?:[^"\\]|\\.)*")/.exec(html)?.[1] ?? '""') as string;

// ---------------------------------------------------------------------------------------------
// An app

class App implements OAuthClientProvider {
  client?: any;
  kept?: any;
  verifier = "";
  sentTo?: URL;
  registered = 0;
  constructor(
    readonly name: string,
    readonly redirectUrl: string,
  ) {}
  get clientMetadata() {
    return { client_name: this.name, redirect_uris: [this.redirectUrl], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" } as any;
  }
  clientInformation = () => this.client;
  saveClientInformation = (c: any) => void ((this.client = c), this.registered++);
  tokens = () => this.kept;
  saveTokens = (t: any) => void (this.kept = t);
  redirectToAuthorization = (u: URL) => void (this.sentTo = u);
  saveCodeVerifier = (v: string) => void (this.verifier = v);
  codeVerifier = () => this.verifier;
  invalidateCredentials = () => void (this.kept = undefined);

  async connect(): Promise<Client> {
    const c = new Client({ name: this.name, version: "1" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: this }));
    return c;
  }
}

/** Connect an app for someone: from the refusal to its first session. Returns what its person was shown. */
async function connectApp(app: App, person: Browser, email: string) {
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: app });
  const first = await new Client({ name: app.name, version: "1" }).connect(transport).then(
    () => "let in",
    (e) => (e instanceof UnauthorizedError ? "sent to sign in" : `failed: ${e}`),
  );
  let r = await person.go(app.sentTo!.href);
  const steps: string[] = [];
  let consent = "";
  for (let i = 0; i < 6; i++) {
    const to = r.headers.get("location");
    if (to) {
      const at = new URL(to, base);
      steps.push(at.pathname);
      if (at.origin + at.pathname === new URL(app.redirectUrl).origin + new URL(app.redirectUrl).pathname) break;
      r = await person.go(at.href);
      continue;
    }
    const html = await r.text();
    const path = steps.at(-1);
    if (path === "/signin") {
      const { json } = await person.signIn(email, asked(html));
      r = new Response(null, { status: 302, headers: { location: json.url } });
    } else if (path === "/consent") {
      consent = html;
      const { json } = await person.post("/api/auth/oauth2/consent", { accept: true, oauth_query: asked(html) });
      r = new Response(null, { status: 302, headers: { location: json.url } });
    } else throw new Error(`Lost at ${path}: ${r.status} ${html.slice(0, 300)}`);
  }
  const back = new URL(r.headers.get("location")!, base);
  await transport.finishAuth(back.searchParams);
  return { first, steps, consent, back };
}

const words = (r: any) => (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
const json = (r: any) => {
  for (const c of r.content ?? []) if (c.type === "text") try { return JSON.parse(c.text); } catch {}
  return null;
};
/** KEEP=folder keeps the pictures it's given, to look at. */
const keep = (name: string, p: any) => process.env.KEEP && p && writeFileSync(`${process.env.KEEP}/${name}.${p.mimeType.split("/")[1]}`, Buffer.from(p.data, "base64"));
const use = (c: Client, name: string, args: Record<string, unknown> = {}) => c.callTool({ name, arguments: args }) as Promise<any>;

try {
  // -------------------------------------------------------------------------------------------
  // Signing in

  const refused = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  const challenge = refused.headers.get("www-authenticate") ?? "";
  check(refused.status === 401 && challenge.includes("/.well-known/oauth-protected-resource") && /scope="?boards/.test(challenge), "with no token, an app is told where to find out how to sign in", `${refused.status} ${challenge}`);
  const meta = (await (await fetch(/resource_metadata="([^"]+)"/.exec(challenge)?.[1] ?? base)).json().catch(() => null)) as any;
  check(meta?.resource === `${base}/mcp`, "what it finds there is about /mcp", meta);
  const issuer = new URL(meta?.authorization_servers?.[0] ?? base);
  const as = (await (await fetch(`${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname.replace(/\/$/, "")}`)).json().catch(() => null)) as any;
  check(as?.registration_endpoint && as?.code_challenge_methods_supported?.includes("S256") && as?.scopes_supported?.includes("offline_access"), "and where people sign in, where apps register, and that they can stay signed in", as);

  const ann = new Browser();
  const claude = new App("Claude", "https://claude.ai/api/mcp/auth_callback");
  const went = await connectApp(claude, ann, "ann@example.com");
  check(went.first === "sent to sign in" && went.steps.join(" ") === "/signin /consent /api/mcp/auth_callback", `Claude registers, and its person goes ${went.steps.join(" → ")}`);
  check(/Working from Claude is part of Pro/.test(went.consent) && !/id="yes"/.test(went.consent), "on Free, the question is a page saying it's part of Pro, with nothing to allow");
  // Someone whose plan ended after they connected (or who answered without the page).
  const lapsed = await claude.connect();
  const refusedFree = await use(lapsed, "board_list");
  const whoFree = await use(lapsed, "board_account");
  check(refusedFree.isError && /part of Glassine Pro.*#pricing/s.test(words(refusedFree)) && whoFree.structuredContent?.plan === "free" && whoFree.structuredContent.toolCalls.used === 0, "connected but on Free, its calls do nothing and say why", [words(refusedFree), whoFree.structuredContent]);
  const freeUse = (await (await ann.go("/api/connections")).json()) as any;
  check(freeUse.allowance?.included === false && freeUse.allowance.limit === 100_000, "and their connect page knows", freeUse.allowance);
  await setUserPlan(server.pool, whoFree.structuredContent.id, "pro");
  await ann.go(`/api/connections/${encodeURIComponent(freeUse.connections[0].id)}`, { method: "DELETE" });
  claude.kept = undefined;
  went.consent = (await connectApp(claude, ann, "ann@example.com")).consent;
  check(/Let Claude use your boards\?/.test(went.consent) && /ann@example\.com/.test(went.consent) && /claude\.ai/.test(went.consent), "the question names Claude, who's signed in, and where it goes back to");
  check(claude.kept?.refresh_token && claude.kept?.expires_in > 0, "Claude has a token, and one to renew it with");
  const c = await claude.connect();

  // -------------------------------------------------------------------------------------------
  // The tools

  const { tools } = await c.listTools();
  const names = tools.map((t) => t.name).sort();
  check(names.includes("board_write_html") && names.includes("board_list") && names.includes("board_account"), `it's offered ${names.length} tools`, names);
  check(tools.every((t) => typeof t.annotations?.readOnlyHint === "boolean" && typeof t.annotations.destructiveHint === "boolean" && t.annotations.openWorldHint === false), "each says whether it only reads");
  const told = `${c.getInstructions()}\n${JSON.stringify(tools)}`;
  const hidden = LEFT_OUT.filter((n) => !names.includes(n));
  check(!hidden.some((n) => told.includes(n)) && !/\bStudio\b|this Mac|[sS]cratchpad/.test(told), "nothing it's told mentions a tool it hasn't got, or a computer", (told.match(/.{60}(?:\bStudio\b|this Mac|scratchpad|board_listen|board_connect|board_import\w*|board_wait\w*).{60}/g) ?? []).join("\n     "));
  check((c.getInstructions() ?? "").slice(0, 512).includes("/b/<board id>."), "the first 512 characters of the instructions stand alone", (c.getInstructions() ?? "").slice(0, 560));
  console.log(`     (tools ${Math.round(JSON.stringify(tools).length / 1024)} KB, instructions ${Math.round((c.getInstructions() ?? "").length / 1024)} KB)`);

  const account = await use(c, "board_account");
  check(account.structuredContent?.email === "ann@example.com", "it can tell whose boards these are", account);
  check(/no online boards yet/i.test(words(await use(c, "board_list"))), "a new person has no boards, and it's told how to make one");
  const made = json(await use(c, "board_create", { name: "Coffee app" }));
  check(made?.id && made.link === `${base}/b/${made.id}`, "it makes a board and gets its link", made);

  // Someone has the board open in the app or a browser.
  const seen: any[] = [];
  const { ticket } = (await ann.post("/api/live/ticket", { board: made.id })).json;
  const watching = new WebSocket(`ws://localhost:${port}/live?board=${made.id}&ticket=${ticket}`);
  watching.on("message", (d) => seen.push(JSON.parse(String(d))));
  await new Promise((ok) => watching.once("message", ok));

  const wrote = await use(c, "board_write_html", {
    board: made.id,
    html: `<div data-name="Home" style="width:390px;height:600px;background:#f4efe6;padding:24px;gap:16px"><h1 style="font-size:32px;font-family:Inter;color:#2b1d12">Good morning</h1><div data-name="Card" style="background:#d7ff3f;border-radius:16px;padding:16px;width:100%;height:120px"><p style="font-size:16px">Flat white</p></div><img data-name="Beans" src="unsplash:coffee beans" style="width:80px;height:80px"><img data-name="Passwd" src="/etc/passwd" style="width:80px;height:80px"></div>`,
  });
  check(!wrote.isError && /Home/.test(words(wrote)), "it writes a design onto it", words(wrote));
  check(/etc\/passwd.{0,80}can't be reached/s.test(words(wrote)) && /Photo search isn't set up/.test(words(wrote)), "a file's path and a photo search it can't do are said, not guessed at", words(wrote));
  await new Promise((ok) => setTimeout(ok, 150));
  const joined = [...(seen.find((m) => m.t === "welcome")?.peers ?? []), ...seen.filter((m) => m.t === "joined").map((m) => m.peer)];
  const ops = seen.filter((m) => m.t === "ops");
  const at = seen.filter((m) => m.t === "presence").at(-1);
  check(joined.some((p) => p.agent === "Claude" && p.user.email === "ann@example.com"), "whoever has the board open sees Claude on it", joined);
  check(ops.length && ops.every((m) => m.agent === "Claude"), "and sees the layers arrive as it writes them", ops.length);
  check(at?.p?.cursor && at.p.selection?.length, "with its cursor at what it made", at);
  const doc = await server.pool.query(`select count(*)::int as n from board_changes where board_id = $1 and by_agent = 'Claude'`, [made.id]);
  check(doc.rows[0].n >= 1, "each change is kept, as Claude's");

  const tree = words(await use(c, "board_read", { board: "coffee app", what: "tree" }));
  const id = (name: string) => new RegExp(`"?${name}"?[^\\n]*?#([a-z0-9]+)|#([a-z0-9]+)[^\\n]*?${name}`).exec(tree)?.slice(1).find(Boolean) ?? "";
  check(/Home/.test(tree) && id("Card"), "it finds the board by its name and reads its layers", tree);
  const edited = await use(c, "board_edit", { board: made.link, changes: [{ do: "style", ids: [id("Card")], style: { backgroundColor: "#ff5533" } }] });
  check(!edited.isError, "it changes a layer, the board given by its link", words(edited));
  const html = words(await use(c, "board_read", { board: made.id, what: "html" }));
  check(/#ff5533/i.test(html) && !/etc\/passwd/.test(html), "and reads the change back", html);

  const shot = await use(c, "board_screenshot", { board: made.id });
  const picture = shot.content?.find((x: any) => x.type === "image");
  check(!shot.isError && picture?.data?.length > 2000, "it sees the board: a picture drawn on the server", words(shot));
  keep("board", picture);

  const exported = json(await use(c, "board_export", { board: made.id }));
  const link = exported?.files?.[0]?.link;
  const file = link ? await fetch(link) : null;
  check(file?.status === 200 && file.headers.get("content-type") === "image/png" && (await file.arrayBuffer()).byteLength > 1000, "an export is a link to the picture that opens without signing in", exported);
  await server.pool.query(`update assets set created_at = now() - interval '6 days' where team_id like 'export:%'`);
  await use(c, "board_export", { board: made.id });
  const age = await server.pool.query(`select min(now() - created_at) < interval '1 minute' as fresh from assets where team_id like 'export:%'`);
  check(age.rows[0].fresh, "exporting the same picture again keeps it for another week");
  const huge = json(await use(c, "board_write_html", { board: made.id, html: `<div data-name="Huge" style="width:1440px;height:14000px;background:#eee"></div>` }));
  const tooBig = await use(c, "board_export", { board: made.id, scale: 3, nodes: [huge?.created?.[0]?.id] });
  check(tooBig.isError && /4320 × 42000 pixels.*scale of [\d.]+ or less/.test(words(tooBig)), "a picture too big to draw is refused, with the scale that would work", words(tooBig));
  await use(c, "board_edit", { board: made.id, changes: [{ do: "delete", ids: [huge?.created?.[0]?.id] }] });
  check((await fetch(String(link).replace(/\.([\w-]{6})/, ".AAAAAA"))).status === 404, "a link changed by hand opens nothing");

  const cup = json(await use(c, "board_generate_image", { board: made.id, prompt: "A coffee cup", name: "Cup" }));
  check(cup?.src?.startsWith(`/api/boards/${made.id}/assets/`), "an AI picture is made and kept with the board", cup);
  const again = json(await use(c, "board_generate_image", { board: made.id, prompt: "Make it blue", reference: cup?.id, target: cup?.id }));
  check(again?.id === cup?.id, "and can be changed from the picture it was", again);
  const inline = await use(c, "board_write_html", { board: made.id, html: `<div data-name="Two" style="width:300px;height:200px"><img src="gpt-image:a red bird" style="width:100px;height:100px"><img src="sticker:heart" style="width:40px;height:40px"></div>` });
  check(!inline.isError && /assets\//.test(words(await use(c, "board_read", { board: made.id, what: "html", node: json(inline)?.created?.[0]?.id }))), "pictures asked for inside HTML are made too, and built-in ones are there", words(inline));

  const svg = await ann.go(`/api/boards/${made.id}/assets`, { method: "POST", headers: { "Content-Type": "image/svg+xml" }, body: `<svg xmlns="http://www.w3.org/2000/svg"><script>fetch("/api/me")</script></svg>` });
  const opened = await ann.go(((await svg.json()) as any).url);
  check(svg.status === 201 && /^sandbox; default-src 'none'/.test(opened.headers.get("content-security-policy") ?? "") && opened.headers.get("x-content-type-options") === "nosniff", "an SVG on a board can't run scripts when its own address is opened", [svg.status, opened.status, [...opened.headers]]);

  // Comments, both ways.
  const said = await ann.post(`/api/boards/${made.id}/comments`, { text: "Bigger heading?", anchor: { page: made.page.id, artboard: id("Home"), layer: id("Home"), names: {} } });
  const threads = json(await use(c, "board_comments"));
  const thread = threads?.[0]?.threads?.[0];
  check(said.status === 201 && thread?.messages?.[0]?.text === "Bigger heading?", "it reads the comments on their boards", threads ?? said);
  const answered = await use(c, "board_comment", { board: made.id, comment: thread?.comment, reply: "Done, 40px." });
  const after = (await (await ann.go(`/api/boards/${made.id}/comments`)).json()) as any;
  const last = after.threads?.[0]?.messages?.at(-1);
  check(!answered.isError && last?.text === "Done, 40px." && last.authorName === "Claude" && last.authorKind === "agent", "and answers one, as Claude", last ?? words(answered));

  const done = words(await use(c, "board_done", { board: made.id, summary: "First look" }));
  const versions = (await (await ann.go(`/api/boards/${made.id}/versions`)).json()) as any;
  check(done.includes(made.link) && versions.versions?.some((v: any) => v.label === "First look"), "finishing saves a version and gives the link back", done);
  const gone = await use(c, "board_edit", { board: made.id, changes: [{ do: "delete", ids: [id("Card")] }] });
  const without = words(await use(c, "board_read", { board: made.id, what: "tree" }));
  const back = await use(c, "board_edit", { board: made.id, changes: [{ do: "restore", version: versions.versions?.find((v: any) => v.label === "First look")?.id }] });
  check(!gone.isError && !/Card/.test(without) && !back.isError && /"Card"|Card/.test(words(await use(c, "board_read", { board: made.id, what: "tree" }))), "a version brings back what was deleted", words(back));

  const guide = await use(c, "board_design_guide", { path: "designer" });
  check(!guide.isError && words(guide).length > 2000, "it can read the design guide");
  check(/# What Glassine can do/.test(words(guide)) && /Liquid Glass/.test(words(guide)) && !/board_import_|Your own files/.test(words(guide)), "with the list of what Glassine can do, less what needs a computer");
  check(!/# What Glassine can do/.test(words(await use(c, "board_design_guide", { path: "designer" }))), "which comes once");
  check((await use(c, "board_design_guide", { path: "designer/../../package.json" })).isError, "and nothing beside it");
  const effects = json(await use(c, "board_write_html", { board: made.id, html: `<div data-name="Fx" style="width:400px;height:300px;background:#123;position:relative"><div data-name="Mesh" data-shader="mesh-gradient" style="position:absolute;left:0;top:0;width:400px;height:300px"></div><img src="${cup?.src}" style="position:absolute;left:20px;top:20px;width:120px;height:120px"><div data-name="Lens" data-glass style="position:absolute;left:90px;top:80px;width:200px;height:120px;border-radius:40px"></div></div>` }));
  const fx = await use(c, "board_screenshot", { board: made.id, nodes: [effects?.created?.[0]?.id] });
  keep("shader", fx.content.find((x: any) => x.type === "image"));
  check(!fx.isError && (fx.content.find((x: any) => x.type === "image")?.data.length ?? 0) > 30_000, "shaders and glass are drawn on the server too", [effects, words(fx), fx.content.find((x: any) => x.type === "image")?.data.length]);
  const shapes = await use(c, "board_edit", {
    board: made.id,
    changes: [
      { do: "shape", type: "ellipse", width: 100, height: 100, x: 0, y: 1200, as: "a" },
      { do: "shape", type: "rect", width: 100, height: 100, x: 50, y: 1200, as: "b" },
      { do: "boolean", op: "subtract", ids: ["$a", "$b"], name: "Moon" },
    ],
  });
  check(!shapes.isError && /Moon/.test(words(await use(c, "board_read", { board: made.id, what: "tree" }))), "shapes are cut from each other", words(shapes));
  const letters = await use(c, "board_edit", { board: made.id, changes: [{ do: "outline", where: { text: "Flat white" } }] });
  check(!letters.isError && !/Flat white"[^\n]*text/.test(words(await use(c, "board_read", { board: made.id, what: "tree" }))), "words are made into shapes", words(letters));

  // A Design System, published and used on another board.
  const sys = json(await use(c, "board_create", { name: "House style" }));
  await use(c, "board_tokens", { board: sys.id, tokens: [{ name: "--brand", value: "#ff5533" }] });
  await use(c, "board_write_html", { board: sys.id, html: `<div data-component="Button" data-name="Button" style="width:fit-content;height:fit-content;padding:12px 20px;background:var(--brand);border-radius:12px"><span data-name="Label" style="color:#fff">Order</span></div>` });
  const published = await use(c, "board_edit", { board: sys.id, changes: [{ do: "library", action: "publish", isDefault: true }] });
  const next = json(await use(c, "board_create", { name: "Uses it" }));
  const placed = await use(c, "board_write_html", { board: next?.id, html: `<div data-name="Page" style="width:300px;height:200px"><component name="Button">Pay</component></div>` });
  check(!published.isError && next?.designSystems?.[0] === "House style" && !placed.isError && /Pay/.test(words(await use(c, "board_read", { board: next.id, what: "html" }))), "a Design System is published, and a new board has its button", [words(published), next, words(placed)]);

  // -------------------------------------------------------------------------------------------
  // Two people at once, and what they may not do

  const bob = new Browser();
  const chatgpt = new App("ChatGPT", "https://chatgpt.com/connector/oauth/abc123");
  const bobWent = await connectApp(chatgpt, bob, "bob@example.com");
  check(/Working from ChatGPT is part of Pro/.test(bobWent.consent), "ChatGPT is named by where it goes back to");
  const g = await chatgpt.connect();
  await setUserPlan(server.pool, (await use(g, "board_account")).structuredContent.id, "pro");
  const bobsBoard = json(await use(g, "board_create", { name: "Bob's plan" }));
  const peek = await Promise.all(["board_read", "board_screenshot", "board_export", "board_comments"].map((n) => use(g, n, { board: made.id })));
  check(peek.every((r) => r.isError), "someone else's board can't be read, pictured, exported or its comments seen", peek.map(words));
  const steal = await use(g, "board_write_html", { board: bobsBoard.id, html: `<clone board="${made.id}" from="Home"></clone>` });
  check(steal.isError || !/Good morning/.test(words(steal)), "nor copied from", words(steal));
  check(otherBoards({ changes: [{ fromBoard: "x1" }, { html: `<clone from="a>b" board='R&amp;D'>` }] }).join() === "x1,R&D", "every way a call can name another board is checked");
  const both = await Promise.all([use(c, "board_account"), use(g, "board_account"), use(c, "board_list"), use(g, "board_list"), use(c, "board_screenshot", { board: made.id }), use(g, "board_read", { board: bobsBoard.id })]);
  check(both[0].structuredContent.email === "ann@example.com" && both[1].structuredContent.email === "bob@example.com" && /Coffee app/.test(words(both[2])) && !/Coffee app/.test(words(both[3])) && both.every((r) => !r.isError), "two people's calls at the same moment stay apart", both.map(words).join("\n").slice(0, 600));

  await ann.go(`/api/boards/${made.id}/share`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ linkEnabled: true, allowInspect: false, allowExport: false }) });
  const look = await use(g, "board_screenshot", { board: made.link });
  const change = await use(g, "board_write_html", { board: made.link, html: "<div style='width:10px;height:10px'></div>" });
  const layers = await use(g, "board_read", { board: made.link });
  const take = await use(g, "board_export", { board: made.link });
  check(!look.isError && change.isError && layers.isError && take.isError, "a board shared to look at can be seen, not changed, read or exported", [look, change, layers, take].map(words));

  // -------------------------------------------------------------------------------------------
  // The server's own network

  const nosy = await use(g, "board_write_html", { board: bobsBoard.id, html: `<div data-name="Nosy" style="width:200px;height:200px;background-image:url(http://${insideAt}/css)"><img src="http://${insideAt}/img" style="width:50px;height:50px"><img src="http://localhost:${new URL(`http://${insideAt}`).port}/name" style="width:50px;height:50px"><img src="${base}/api/boards/${made.id}/assets/${cup?.src?.split("/").pop()}" style="width:50px;height:50px"></div>` });
  const nosyShot = await use(g, "board_screenshot", { board: bobsBoard.id });
  check(!nosy.isError && !nosyShot.isError && knocks.length === 0, "a board pointing at the server's own network is drawn without it being touched", { knocks, nosy: words(nosy), shot: words(nosyShot) });
  check(["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"].every((a) => !isPublic(a)) && ["1.1.1.1", "140.82.112.3", "2606:4700::1111"].every(isPublic), "private, local and disguised addresses aren't public");
  const refusals = await Promise.all([`http://${insideAt}/`, "http://[::1]/", "http://2130706433/", "http://localhost/", "file:///etc/passwd", "http://example.com:22/"].map((u) => safeFetch(u, { timeoutMs: 3000 }).then(() => "let through", () => "refused")));
  check(refusals.every((r) => r === "refused") && knocks.length === 0, "and fetching them is refused", refusals);

  // -------------------------------------------------------------------------------------------
  // How much each person may use

  const bobId = (await use(g, "board_account")).structuredContent.id;
  const counted = async () => (await use(g, "board_account")).structuredContent.toolCalls.used as number;
  const start = await counted();
  await use(g, "board_list");
  await use(g, "board_read", { board: "no such board" });
  check((await counted()) === start + 2, "each call counts as one, asking who's signed in as none", [start, await counted()]);
  await server.pool.query(`update mcp_calls set calls = 99998 where user_id = $1`, [bobId]);
  const rush = await Promise.all(Array.from({ length: 8 }, () => use(g, "board_list")));
  const past = rush.filter((x) => x.isError);
  check(past.length === 6 && (await counted()) === 100_000, "with two left, eight calls at the same moment get two", [past.length, await counted()]);
  check(/All 100,000 of this month's tool calls are used.*start again on \w+ 1\b/s.test(words(past[0] ?? {})), "and the others are told when they start again", words(past[0] ?? {}));
  check(!(await use(c, "board_list")).isError, "one person's limit is theirs alone");
  await server.pool.query(`update mcp_calls set month = (month - interval '1 month')::date where user_id = $1`, [bobId]);
  check(!(await use(g, "board_list")).isError && (await counted()) === 1, "a new month starts from nothing");

  // The browser itself, were a script ever to run in a page it draws.
  const { runIn } = await import("../src/mcp/context.js");
  const { newPage } = await import("../src/mcp/render/browser.js");
  const before = connections;
  const out = await runIn({ api: async () => new Response(null, { status: 404 }) } as any, async () => {
    const page = await newPage();
    await page.goto("https://board.glassine.invalid/").catch(() => undefined);
    return page.evaluate(async (at) => {
      const tries: Record<string, string> = {};
      const attempt = async (name: string, p: () => Promise<unknown>) => (tries[name] = await Promise.race([p().then(() => "got out", () => "stopped"), new Promise<string>((ok) => setTimeout(() => ok("stopped"), 1500))]));
      await attempt("fetch", () => fetch(`http://${at}/fetch`, { mode: "no-cors" }).then((r) => (r.type === "error" ? Promise.reject() : r)));
      await attempt("post", () => fetch(`http://${at}/post`, { method: "POST", mode: "no-cors", body: "x" }));
      await attempt("socket", () => new Promise((ok, no) => { const w = new WebSocket(`ws://${at}/socket`); w.onopen = ok; w.onerror = no; }));
      await attempt("localhost socket", () => new Promise((ok, no) => { const w = new WebSocket(`ws://localhost:${at.split(":")[1]}/socket`); w.onopen = ok; w.onerror = no; }));
      await attempt("file", () => fetch("file:///etc/passwd").then((r) => r.text()));
      navigator.sendBeacon(`http://${at}/beacon`, "x");
      const f = document.createElement("iframe");
      f.src = `http://${at}/frame`;
      document.body.append(f);
      await new Promise((ok) => setTimeout(ok, 500));
      return tries;
    }, insideAt).finally(() => page.close());
  });
  check(Object.values(out).every((v) => v === "stopped") && connections === before && knocks.length === 0, "the drawing browser itself reaches nothing: no socket, post, frame or file", { out, knocks, connections: connections - before });

  // -------------------------------------------------------------------------------------------
  // Staying connected, and not

  const bearer = (token: string) => fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  const oldToken = claude.kept.access_token;
  check((await bearer(oldToken)).status === 200, "a request stands alone: no session to keep");
  check((await bearer(`${oldToken.slice(0, -6)}AAAAAA`)).status === 401, "a token changed by hand is refused");
  const session = [...ann.jar].find(([k]) => /session_token/.test(k))?.[1].split(".")[0] ?? "x";
  check((await bearer(decodeURIComponent(session))).status === 401, "and so is the browser's own session");
  check((await fetch(`${base}/api/boards`, { headers: { Authorization: `Bearer ${oldToken}` } })).status === 401, "an app's token works at /mcp and nowhere else");

  await server.close();
  server = await startServer(readConfig(env));
  check(/Coffee app/.test(words(await use(await claude.connect(), "board_list"))), "after a restart the app is still connected");
  claude.kept = { ...claude.kept, access_token: "stale" };
  const renewed = await claude.connect();
  check(/Coffee app/.test(words(await use(renewed, "board_list"))) && claude.kept.access_token !== "stale" && claude.registered === 1, "a token that ran out is renewed without asking again");

  const { connections: apps } = (await (await ann.go("/api/connections")).json()) as any;
  check(apps?.length === 1 && apps[0].name === "Claude" && apps[0].mark === "claude" && apps[0].lastUsed, "the person sees what's connected, and when it was last used", apps);
  const off = await ann.go(`/api/connections/${encodeURIComponent(apps[0].id)}`, { method: "DELETE" });
  const cut = await bearer(claude.kept.access_token);
  check(off.status === 200 && cut.status === 401 && /oauth-protected-resource/.test(cut.headers.get("www-authenticate") ?? ""), "disconnecting stops it at once, token or not", `${off.status} ${cut.status}`);
  const retry = new App("Claude", claude.redirectUrl);
  retry.client = claude.client;
  retry.kept = { refresh_token: claude.kept.refresh_token, access_token: "stale", token_type: "Bearer" };
  const tried = await retry.connect().then(() => "let in", (e) => (e instanceof UnauthorizedError ? "asked again" : String(e)));
  check(tried === "asked again", "and its renewal no longer works", tried);

  // An app nobody knows, calling itself Claude; and someone who says no.
  const fake = new App("Claude‮ by Anthropic", "https://claude.ai.evil.example/cb");
  const fooled = await connectApp(fake, ann, "ann@example.com");
  check(/Let an app at claude\.ai\.evil\.example use your boards\?/.test(fooled.consent) && /doesn't know this app/.test(fooled.consent) && !fooled.consent.includes("‮"), "an app that only calls itself Claude is shown by its address, with a warning");
  const no = new App("Nope", "https://nope.example/cb");
  await no.connect().catch(() => undefined);
  let page = await ann.go(no.sentTo!.href);
  page = await ann.go(page.headers.get("location")!);
  const said_no = await ann.post("/api/auth/oauth2/consent", { accept: false, oauth_query: asked(await page.text()) });
  check(/error=access_denied/.test(said_no.json?.url ?? "") && ((await (await ann.go("/api/connections")).json()) as any).connections.every((x: any) => x.host !== "nope.example"), "saying no sends them back with nothing connected", said_no);
  check((await ann.go("/consent?client_id=x&sig=forged")).status === 400, "a request nobody signed shows no question");
  watching.close();
} catch (e) {
  failed++;
  console.error("FAIL stopped:", e);
}

await server.close();
inside.close();
stopDb();
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("All passed");
process.exit(0);
