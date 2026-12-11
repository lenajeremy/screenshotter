// The server end to end, against a Postgres of its own (Homebrew's initdb in a temporary folder):
// signing in with an emailed code, the Mac's sign-in by approving its code, a team, an invitation
// and joining it, team boards and who can see them, two people editing one board live (and a
// change that can't apply), catching up after a reconnect, a restart that keeps everything, a
// browser's ticket in, and board files moving from Postgres into a bucket (a fake R2).
//
//   npm test                      (DATABASE_URL=… uses that database instead: it must be empty)
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";

process.env.QUIET_MAIL = "1";
process.env.COMMENT_DIGEST_MS = "60";
const { startServer } = await import("../src/app.js");
const { readConfig } = await import("../src/config.js");
const { outbox } = await import("../src/mail.js");
const { MAC_CLIENT_ID } = await import("../src/auth.js");
const { setUserPlan, setTeamPlan } = await import("../src/entitlements.js");

let failed = 0;
const check = (ok: unknown, what: string) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const freePort = () =>
  new Promise<number>((ok) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => ok(p));
    });
  });

// A Postgres of its own.
let dbUrl = process.env.DATABASE_URL ?? "";
let stopDb = () => undefined as void;
if (!dbUrl) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "glassine-pg-"));
  const port = await freePort();
  execFileSync("initdb", ["-D", path.join(dir, "data"), "-U", "test", "--auth=trust", "-E", "UTF8"], { stdio: "ignore" });
  const pg = spawn("postgres", ["-D", path.join(dir, "data"), "-p", String(port), "-k", dir, "-c", "listen_addresses=127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try {
      execFileSync("pg_isready", ["-h", "127.0.0.1", "-p", String(port)], { stdio: "ignore" });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  execFileSync("createdb", ["-h", "127.0.0.1", "-p", String(port), "-U", "test", "glassine"]);
  dbUrl = `postgres://test@127.0.0.1:${port}/glassine`;
  stopDb = () => {
    pg.kill("SIGINT");
    setTimeout(() => rmSync(dir, { recursive: true, force: true }), 500);
  };
}

// Local mock upstream for OpenAI GPT Image and Google Gemini Nano Banana.
const PNG_OPENAI = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=", "base64");
const PNG_THOUGHT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const PNG_GEMINI = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQzwAEjDAGACdaAwP8s/hDAAAAAElFTkSuQmCC", "base64");
const upstreamCalls: Array<{ url: string; method: string; headers: http.IncomingHttpHeaders; body: string }> = [];
const mockUpstream = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  upstreamCalls.push({ url: req.url ?? "", method: req.method ?? "", headers: req.headers, body: raw });
  // Stands in for a downloads host too (DOWNLOADS_ORIGIN), where a server with no bucket sends them.
  if (req.url === "/downloads/manifest.json") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ app: "Glassine", version: "9.9.9", builds: {} }));
    return;
  }
  if (req.url === "/v1/images/generations" || req.url === "/v1/images/edits") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ data: [{ b64_json: PNG_OPENAI.toString("base64") }] }));
    return;
  }
  if (req.url === "/v1beta/models/gemini-3.1-flash-image:generateContent") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "models/gemini-3.1-flash-image is not found" } }));
    return;
  }
  if (req.url === "/v1beta/models/gemini-3.1-flash-image-preview:generateContent") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, inlineData: { mimeType: "image/png", data: PNG_THOUGHT.toString("base64") } },
                { text: "Generated." },
                { inlineData: { mimeType: "image/png", data: PNG_GEMINI.toString("base64") } },
              ],
            },
          },
        ],
      }),
    );
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: { message: `Unhandled mock path ${req.url}` } }));
});
await new Promise<void>((ok) => mockUpstream.listen(0, "127.0.0.1", () => ok()));
const mockPort = (mockUpstream.address() as net.AddressInfo).port;
const mockBase = `http://127.0.0.1:${mockPort}`;

const port = await freePort();
const env: Record<string, string> = {
  // Plans enforced: the checks below are of who can do what on each plan. The preview is checked at the end.
  PLANS: "enforce",
  DATABASE_URL: dbUrl,
  PORT: String(port),
  BASE_URL: `http://localhost:${port}`,
  OPENAI_API_KEY: "sk-test-openai",
  OPENAI_BASE_URL: mockBase,
  GEMINI_API_KEY: "AIza-test-gemini",
  GEMINI_BASE_URL: mockBase,
  DOWNLOADS_ORIGIN: mockBase,
};
let server = await startServer(readConfig(env));
const base = `http://localhost:${port}`;

async function call(p: string, o: { method?: string; body?: unknown; token?: string; raw?: BodyInit; type?: string } = {}) {
  const r = await fetch(base + p, {
    method: o.method ?? (o.body !== undefined || o.raw !== undefined ? "POST" : "GET"),
    headers: { ...(o.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(o.type ? { "Content-Type": o.type } : {}), ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}), Origin: base },
    body: o.raw ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
  });
  const text = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, json, headers: r.headers };
}

/** Sign in with an emailed code: the token the app would keep. */
async function signIn(email: string): Promise<string> {
  const sent = await call("/api/auth/email-otp/send-verification-otp", { body: { email, type: "sign-in" } });
  const mail = outbox.filter((m) => m.to === email).at(-1);
  const otp = mail?.text.match(/\b(\d{3}) (\d{3})\b/)?.slice(1).join("") ?? "";
  const r = await call("/api/auth/sign-in/email-otp", { body: { email, otp } });
  const token = r.headers.get("set-auth-token") ?? "";
  if (sent.status !== 200 || r.status !== 200 || !token) throw new Error(`Couldn't sign ${email} in: ${sent.status} ${r.status} ${JSON.stringify(r.json)}`);
  return token;
}

check((await call("/health")).json?.ok, "the server answers");

// Signing in.
const wrong = await call("/api/auth/sign-in/email-otp", { body: { email: "nobody@example.com", otp: "000000" } });
check(wrong.status >= 400, "a wrong code doesn't sign in");
const alice = await signIn("alice@example.com");
const mail = outbox.find((m) => m.to === "alice@example.com");
check(/^\d{3} \d{3} is your .+ code$/.test(mail?.subject ?? ""), `the code is emailed, in its subject too (${mail?.subject})`);
const meA = await call("/api/me", { token: alice });
check(meA.status === 200 && meA.json.user.email === "alice@example.com" && meA.json.teams.length === 0, "signed in with the code: the app's token says who it is, and they have no teams yet");
check((await call("/api/me")).status === 401, "without a token, nothing");

// The Mac's sign-in: a code shown in the app, approved in the browser.
const dev = await call("/api/auth/device/code", { body: { client_id: MAC_CLIENT_ID } });
check(dev.status === 200 && dev.json.user_code && String(dev.json.verification_uri_complete).startsWith(`${base}/device`), `the Mac asks for a code and gets the page to approve it on (${dev.json.verification_uri_complete})`);
const poll = () => call("/api/auth/device/token", { body: { grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: dev.json.device_code, client_id: MAC_CLIENT_ID } });
check((await poll()).json.error === "authorization_pending", "until it's approved, the Mac waits");
const page = await fetch(`${base}/device?user_code=${dev.json.user_code}`, { redirect: "manual" });
check(page.status === 302 && page.headers.get("location")?.startsWith("/signin?next="), "the approval page asks a signed-out browser to sign in first");
// As the page does: the signed-in browser claims the code, then approves it.
const claim = await call(`/api/auth/device?user_code=${dev.json.user_code}`, { token: alice });
const approve = await call("/api/auth/device/approve", { body: { userCode: dev.json.user_code }, token: alice });
check(claim.status === 200 && approve.status === 200, `the signed-in browser claims the code and approves it (${approve.status} ${JSON.stringify(approve.json)})`);
// It asks again no sooner than it was told to (every 2 seconds).
await new Promise((r) => setTimeout(r, 2100));
const got = await poll();
if (!got.json.access_token) console.log("token answer:", got.status, JSON.stringify(got.json));
const macToken = got.json.access_token;
check(Boolean(macToken) && (await call("/api/me", { token: macToken })).json?.user?.email === "alice@example.com", "approved, the Mac gets a token of its own");
check((await call("/api/auth/device/code", { body: { client_id: "something-else" } })).status >= 400, "only the app can ask for a code");

// A team, an invitation, and joining it.
const team = await call("/api/auth/organization/create", { body: { name: "Studio", slug: "studio" }, token: alice });
check(team.status === 200 && team.json.id, "Alice starts a team");
const teamId = team.json.id;
const invite = await call("/api/auth/organization/invite-member", { body: { email: "bob@example.com", role: "member", organizationId: teamId }, token: alice });
const inviteMail = outbox.filter((m) => m.to === "bob@example.com").at(-1);
check(invite.status === 200 && inviteMail && /invited you to Studio/.test(inviteMail.subject) && inviteMail.text.includes(`${base}/invite/`), "she invites Bob: he gets an email with a link to join");
const bob = await signIn("bob@example.com");
const accept = await call("/api/auth/organization/accept-invitation", { body: { invitationId: invite.json.id }, token: bob });
const meB = await call("/api/me", { token: bob });
check(accept.status === 200 && meB.json.teams.some((t: any) => t.id === teamId && t.role === "member"), "Bob joins: the team is his too, as a member");
const carol = await signIn("carol@example.com");

// Plans enforced: a team without a Team plan can't start boards, and says so in the app's /api/me.
const noPlan = await call(`/api/teams/${teamId}/boards`, { body: { name: "Not yet" }, token: alice });
const meNoPlan = await call("/api/me", { token: alice });
check(noPlan.status === 402 && meNoPlan.json.plans?.mode === "enforce" && meNoPlan.json.teams?.find((t: any) => t.id === teamId)?.plan?.active === false, `once plans are enforced, a team without Team can't start boards (${noPlan.status}), and the app is told it has no plan`);
await setTeamPlan(server.pool, teamId, { seats: 5 });
check((await call("/api/me", { token: alice })).json.teams?.find((t: any) => t.id === teamId)?.plan?.active === true, "with a Team plan, it has Team");

// Team boards.
const made = await call(`/api/teams/${teamId}/boards`, { body: { name: "Landing page" }, token: alice });
const boardId = made.json.id;
check(made.status === 201 && boardId, "Alice makes a team board");
const list = await call(`/api/teams/${teamId}/boards`, { token: bob });
check(list.json.boards?.some((b: any) => b.id === boardId), "Bob sees it in the team's boards");
check((await call(`/api/boards/${boardId}`, { token: carol })).status === 404 && (await call(`/api/teams/${teamId}/boards`, { token: carol })).status === 404, "Carol, not in the team, can't see the board or the team");
const local = { pages: [{ id: "p1", name: "Page 1", children: ["a1"] }], nodes: { a1: { id: "a1", type: "frame", name: "Hero", parent: null, children: [], style: { width: "1440px", height: "900px" } } }, tokens: [{ name: "--brand", value: "#ff5500" }] };
const brought = await call(`/api/teams/${teamId}/boards`, { body: { name: "From my Mac", board: local }, token: alice });
const broughtDoc = (await call(`/api/boards/${brought.json.id}`, { token: bob })).json.doc;
check(brought.status === 201 && broughtDoc?.nodes?.a1?.name === "Hero" && broughtDoc.tokens[0].value === "#ff5500", "a board from the Mac comes into the team as it was (layers, pages, tokens)");

// Pictures.
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a2d9b2a30000000049454e44ae426082", "hex");
const up = await call(`/api/teams/${teamId}/assets`, { raw: png, type: "image/png", token: alice });
const down = await fetch(base + up.json.url, { headers: { Authorization: `Bearer ${bob}` } });
check(up.status === 201 && down.status === 200 && Buffer.from(await down.arrayBuffer()).equals(png), "a picture kept for the team comes back the same, for anyone in it");
check((await fetch(base + up.json.url, { headers: { Authorization: `Bearer ${carol}` } })).status === 404, "and not for anyone else");

// Live.
type Msg = Record<string, any>;
function connect(token: string, q: string) {
  const ws = new WebSocket(`ws://localhost:${port}/live?${q}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const inbox: Msg[] = [];
  const waiters: Array<{ test: (m: Msg) => boolean; ok: (m: Msg) => void }> = [];
  ws.on("message", (d) => {
    const m = JSON.parse(String(d));
    inbox.push(m);
    for (const w of waiters.splice(0)) (w.test(m) ? w.ok(m) : waiters.push(w));
  });
  const next = (test: (m: Msg) => boolean, ms = 4000) =>
    new Promise<Msg>((ok, no) => {
      const had = inbox.find(test);
      if (had) return ok(had);
      waiters.push({ test, ok });
      setTimeout(() => no(new Error("timed out waiting")), ms);
    });
  const opened = new Promise<void>((ok, no) => (ws.once("open", () => ok()), ws.once("unexpected-response", (_q, r) => no(new Error(String(r.statusCode)))), ws.once("error", no)));
  return { ws, inbox, next, opened, send: (m: Msg) => ws.send(JSON.stringify(m)) };
}

const a = connect(alice, `board=${boardId}`);
await a.opened;
const wa = await a.next((m) => m.t === "welcome");
const pageId = wa.doc.pages[0].id;
check(wa.rev === 0 && wa.doc?.name === "Landing page" && wa.peers.length === 0, "Alice opens the board live: it comes whole, at revision 0");
const b = connect(bob, `board=${boardId}`);
await b.opened;
const wb = await b.next((m) => m.t === "welcome");
check(wb.peers.some((p: Msg) => p.user.email === "alice@example.com") && (await a.next((m) => m.t === "joined")).peer.user.email === "bob@example.com", "Bob joins: each sees the other");

a.send({ t: "ops", id: "a-1", ops: [{ op: "add", nodes: { f1: { id: "f1", type: "frame", name: "Card", parent: null, children: [], style: { width: "300px", height: "200px" } } }, ids: ["f1"], parent: null, page: pageId }] });
const ack1 = await a.next((m) => m.t === "ack" && m.id === "a-1");
const got1 = await b.next((m) => m.t === "ops" && m.rev === 1);
check(ack1.rev === 1 && got1.ops[0].op === "add" && got1.by === wa.you.id, "Alice adds a frame: it's confirmed to her as revision 1 and reaches Bob, from her");
b.send({ t: "ops", id: "b-1", ops: [{ op: "set", id: "f1", style: { backgroundColor: "#ff5500" } }], agent: "Claude" });
const got2 = await a.next((m) => m.t === "ops" && m.rev === 2);
check(got2.ops[0].style.backgroundColor === "#ff5500" && got2.agent === "Claude", "Bob's agent colours it: Alice sees the change, and that an agent made it");
a.send({ t: "presence", p: { cursor: { x: 120, y: 40 }, selection: ["f1"], page: pageId, junk: "x" } });
const pres = await b.next((m) => m.t === "presence");
check(pres.peer === wa.you.id && pres.p.cursor.x === 120 && pres.p.selection[0] === "f1" && !("junk" in pres.p), "Alice's cursor and selection reach Bob (and nothing else she sent)");
b.send({ t: "ops", id: "b-2", ops: [{ op: "set", id: "gone", style: { opacity: "0.5" } }] });
const rej = await b.next((m) => m.t === "reject" && m.id === "b-2");
check(rej.rev === 2 && /gone/.test(rej.reason), `a change to a layer that isn't there is refused, to Bob alone (${rej.reason})`);
await new Promise((r) => setTimeout(r, 200));
check(!a.inbox.some((m) => m.t === "ops" && m.rev === 3), "and nobody else hears of it");

// Catching up after a reconnect.
b.ws.close();
await a.next((m) => m.t === "left");
a.send({ t: "ops", id: "a-2", ops: [{ op: "set", id: "f1", name: "Pricing card" }] });
await a.next((m) => m.t === "ack" && m.id === "a-2");
const b2 = connect(bob, `board=${boardId}&since=2`);
await b2.opened;
const wb2 = await b2.next((m) => m.t === "welcome");
check(!wb2.doc && wb2.changes?.length === 1 && wb2.changes[0].rev === 3 && wb2.changes[0].ops[0].name === "Pricing card", "Bob reconnects from revision 2: he gets only what he missed");

// Reconnecting at the exact current revision skips both doc transfer and DB history query.
const b3 = connect(bob, `board=${boardId}&since=3`);
await b3.opened;
const wb3 = await b3.next((m) => m.t === "welcome");
check(!wb3.doc && Array.isArray(wb3.changes) && wb3.changes.length === 0 && wb3.rev === 3, "Bob connects with since === current rev: welcome carries empty changes and no duplicate doc");

// Per-property LWW, delete-wins rebase, and batch-ID deduplication.
const lwwNow = Date.now();
a.send({ t: "ops", id: "lww-a", baseRev: 3, hlc: { ts: lwwNow + 500, client: "a" }, ops: [{ op: "set", id: "f1", style: { left: "140px" } }] });
await a.next((m) => m.t === "ack" && m.id === "lww-a");
await b3.next((m) => m.t === "ops" && m.rev === 4);
b3.send({ t: "ops", id: "lww-b", baseRev: 3, hlc: { ts: lwwNow, client: "b" }, ops: [{ op: "set", id: "f1", style: { left: "20px", borderRadius: "8px" } }] });
const lwwAck = await b3.next((m) => m.t === "ack" && m.id === "lww-b");
const aGotLww = await a.next((m) => m.t === "ops" && m.rev === 5);
check(Boolean(lwwAck.rebased) && !aGotLww.ops[0]?.style?.left && aGotLww.ops[0]?.style?.borderRadius === "8px", "per-property LWW drops stale conflicting style key while preserving disjoint keys");
// Duplicate retry of lww-b returns an idempotent ack at rev 5 without creating rev 6.
b3.send({ t: "ops", id: "lww-b", baseRev: 3, hlc: { ts: lwwNow, client: "b" }, ops: [{ op: "set", id: "f1", style: { left: "20px", borderRadius: "8px" } }] });
const dupAck = await b3.next((m) => m.t === "ack" && m.id === "lww-b");
check(dupAck.rev === 5, "retrying an already-applied batch id returns an idempotent ack at the same revision");
b3.ws.close();

// Who may connect.
const c = connect(carol, `board=${boardId}`);
check(await c.opened.then(() => false, (e) => e.message === "404"), "Carol can't open the board live");
const anon = connect("", `board=${boardId}`);
check(await anon.opened.then(() => false, (e) => e.message === "401"), "nobody signed out can");
const ticket = await call("/api/live/ticket", { body: { board: boardId }, token: bob });
const t1 = connect("", `board=${boardId}&ticket=${ticket.json.ticket}`);
await t1.opened;
check((await t1.next((m) => m.t === "welcome")).rev === 5, "a browser gets in with a ticket");
const t2 = connect("", `board=${boardId}&ticket=${ticket.json.ticket}`);
check(await t2.opened.then(() => false, (e) => e.message === "401"), "once");
for (const x of [a, b2, t1]) x.ws.close();

// A restart keeps everything.
await server.close();
server = await startServer(readConfig(env));
const after = await call(`/api/boards/${boardId}`, { token: bob });
check(after.json.rev === 5 && after.json.doc.nodes.f1?.name === "Pricing card" && after.json.doc.nodes.f1.style.backgroundColor === "#ff5500" && after.json.doc.nodes.f1.style.left === "140px" && after.json.doc.nodes.f1.style.borderRadius === "8px", "after a restart the board is as it was: revision 5, every LWW-merged change in it");
const hist = await call(`/api/boards/${boardId}/changes?since=0`, { token: alice });
check(hist.json.changes?.length === 5 && hist.json.changes[1].agent === "Claude", "and every change is kept, in order, with who (and which agent) made it");
check((await call(`/api/boards/${boardId}`, { method: "DELETE", token: bob })).status === 403 && (await call(`/api/boards/${boardId}`, { method: "DELETE", token: alice })).status === 200, "a member who didn't make it can't delete a board; its owner can");

// AI image generation (OpenAI GPT Image + Google Gemini Nano Banana).
check((await call("/api/images/models")).status === 401, "signed-out clients can't read image models");
check((await call("/api/images/generate", { body: { prompt: "a pear", provider: "openai" } })).status === 401, "signed-out clients can't generate images");
const mods = await call("/api/images/models", { token: alice });
check(
  mods.status === 200 &&
    mods.json?.providers?.openai?.available === true &&
    mods.json?.providers?.gemini?.available === true &&
    mods.json?.providers?.openai?.models?.some((m: any) => m.id === "gpt-image-2") &&
    mods.json?.providers?.gemini?.models?.some((m: any) => m.id === "gemini-3.1-flash-image"),
  "signed-in users get both GPT Image and Nano Banana model catalogs",
);

upstreamCalls.length = 0;
const oaGen = await call("/api/images/generate", {
  token: alice,
  body: { prompt: "minimalist ceramic cup", provider: "openai", model: "gpt-image-2", aspect: "16:9", quality: "best", background: "transparent" },
});
const oaReq = upstreamCalls.at(-1);
const oaBody = oaReq ? JSON.parse(oaReq.body) : null;
check(
  oaGen.status === 200 &&
    oaGen.json?.data === PNG_OPENAI.toString("base64") &&
    oaReq?.url === "/v1/images/generations" &&
    oaReq?.headers?.authorization === "Bearer sk-test-openai" &&
    oaBody?.model === "gpt-image-2" &&
    oaBody?.size === "1536x864" &&
    oaBody?.quality === "high" &&
    oaBody?.background === "transparent",
  "GPT Image generates via /v1/images/generations with exact size, quality, and transparency",
);

const oaEdit = await call("/api/images/generate", {
  token: alice,
  body: {
    prompt: "add warm sunset lighting",
    provider: "openai",
    model: "gpt-image-2.6-flare",
    aspect: "1:1",
    quality: "fast",
    reference: { data: PNG_OPENAI.toString("base64"), mimeType: "image/png" },
  },
});
const oaEditReq = upstreamCalls.at(-1);
check(
  oaEdit.status === 200 &&
    oaEditReq?.url === "/v1/images/edits" &&
    String(oaEditReq?.headers?.["content-type"] ?? "").includes("multipart/form-data") &&
    oaEditReq.body.includes("gpt-image-2.6-flare") &&
    oaEditReq.body.includes("add warm sunset lighting"),
  "GPT Image edits with a reference image via multipart /v1/images/edits",
);

const gemGen = await call("/api/images/generate", {
  token: alice,
  body: {
    prompt: "neon cyberpunk bento box",
    provider: "gemini",
    model: "gemini-3.1-flash-image",
    aspect: "3:4",
    quality: "best",
    reference: { data: PNG_OPENAI.toString("base64"), mimeType: "image/png" },
  },
});
const gemCalls = upstreamCalls.filter((x) => x.url.includes("generateContent"));
const gemFinalReq = gemCalls.at(-1);
const gemBody = gemFinalReq ? JSON.parse(gemFinalReq.body) : null;
check(
  gemGen.status === 200 &&
    gemGen.json?.data === PNG_GEMINI.toString("base64") &&
    gemGen.json?.model === "gemini-3.1-flash-image-preview" &&
    gemCalls.length === 2 &&
    gemFinalReq?.headers?.["x-goog-api-key"] === "AIza-test-gemini" &&
    gemBody?.generationConfig?.imageConfig?.aspectRatio === "3:4" &&
    gemBody?.generationConfig?.imageConfig?.imageSize === "2K" &&
    gemBody?.contents?.[0]?.parts?.[0]?.inlineData?.data === PNG_OPENAI.toString("base64"),
  "Nano Banana falls back on 404 preview id, passes reference + 2K config, and skips thought draft images",
);

await new Promise((r) => setTimeout(r, 150));
const genCount = await server.pool.query(`select count(*)::int as n from image_generations`);
check(genCount.rows[0]?.n === 3, `generations are logged in Postgres (${genCount.rows[0]?.n})`);

// Free tier ($0 AI COGS): Carol (solo, not in a team) cannot generate AI images.
const carolMods = await call("/api/images/models", { token: carol });
const carolGen = await call("/api/images/generate", { token: carol, body: { prompt: "a pear", provider: "openai" } });
check(carolMods.status === 200 && carolMods.json.allowed === false && carolGen.status === 403, "Free user gets $0 AI COGS (allowed=false, 403 on generate)");

// Online-first Personal boards & default-closed share links.
const carolMe = await call("/api/me", { token: carol });
const carolId = carolMe.json.user.id;
check(carolMe.json.plan === "free" && carolMe.json.effectivePlan === "free", "Carol starts on Free plan");

const pBoardRes = await call("/api/boards", { token: carol, body: { name: "Carol Portfolio", board: local } });
const pBoardId = pBoardRes.json.id;
check(pBoardRes.status === 201 && pBoardRes.json.teamId === null, "Carol creates an online-first Personal board");
const dash = await call("/api/boards", { token: carol });
check(dash.status === 200 && dash.json.personal?.some((b: any) => b.id === pBoardId), "Web dashboard lists Carol's Personal board");

// Before link sharing is enabled, anonymous and other users get 404.
check((await call(`/api/boards/${pBoardId}`)).status === 404, "Personal board is private before link sharing is enabled");

// Free user can enable view-only link sharing, but CANNOT enable comments/inspect/export.
const freeProTry = await call(`/api/boards/${pBoardId}/share`, { method: "PATCH", token: carol, body: { linkEnabled: true, allowComments: true } });
check(freeProTry.status === 403, "Free user cannot enable comments/inspect/export on shared links");
const freeShare = await call(`/api/boards/${pBoardId}/share`, { method: "PATCH", token: carol, body: { linkEnabled: true } });
check(freeShare.status === 200 && freeShare.json.share.linkEnabled === true && freeShare.json.share.allowComments === false && freeShare.json.share.allowInspect === false, "Free user enables pure view-only shared link");

// Anonymous viewer can view the shared board, cannot view versions or connect live WS.
const anonView = await call(`/api/boards/${pBoardId}`);
check(anonView.status === 200 && anonView.json.access.canEdit === false && anonView.json.access.canComment === false && anonView.json.access.canInspect === false && anonView.json.access.canSeeLiveCursors === false, "Anonymous viewer gets view-only access (no edit/comment/inspect/live cursors)");
check((await call(`/api/boards/${pBoardId}/versions`)).status === 401, "Anonymous viewer cannot access version history");

// Board-scoped asset upload + security check + uploaded WebP LOD.
const pAsset = await call(`/api/boards/${pBoardId}/assets`, { raw: png, type: "image/png", token: carol });
const unusedAsset = await call(`/api/boards/${pBoardId}/assets`, { raw: PNG_GEMINI, type: "image/png", token: carol });
// Put pAsset hash into Carol's board doc via live WS so anonymous viewer can fetch referenced asset, but NOT unusedAsset.
const carolWs = connect(carol, `board=${pBoardId}`);
await carolWs.opened;
await carolWs.next((m) => m.t === "welcome");
carolWs.send({ t: "ops", id: "c-img", ops: [{ op: "set", id: "a1", style: { backgroundImage: `url(${pAsset.json.url})` } }] });
await carolWs.next((m) => m.t === "ack" && m.id === "c-img");
carolWs.ws.close();
// Wait briefly for room snapshot flush or trigger save via server close? Wait: room snapshots every 2s or on close after 30s; let's force a quick version save or test via direct doc check.
await new Promise((r) => setTimeout(r, 2200));
const anonAssetOk = await fetch(base + pAsset.json.url);
const anonAssetBlock = await fetch(base + unusedAsset.json.url);
check(pAsset.status === 201 && anonAssetOk.status === 200 && anonAssetBlock.status === 404, "Board-scoped assets allow referenced images on shared link and block unreferenced hashes");

const lodUp = await call(`/api/boards/${pBoardId}/lods/a1/256?rev=1`, { method: "PUT", raw: png, type: "image/webp", token: carol });
const lodGet = await fetch(`${base}/api/boards/${pBoardId}/lods/a1/256`);
check(lodUp.status === 200 && lodGet.status === 200 && Buffer.from(await lodGet.arrayBuffer()).equals(png), "Uploaded LOD bitmaps serve cleanly on shared board links");

// Upgrade Carol to Personal Pro!
await setUserPlan(server.pool, carolId, "pro");
const carolProMe = await call("/api/me", { token: carol });
const carolProGen = await call("/api/images/generate", { token: carol, body: { prompt: "a green apple", provider: "openai" } });
check(carolProMe.json.plan === "pro" && carolProGen.status === 200, "Upgrading Carol to Personal Pro unlocks AI image generation");

const proShare = await call(`/api/boards/${pBoardId}/share`, { method: "PATCH", token: carol, body: { linkEnabled: true, allowComments: true, allowInspect: true, allowExport: false } });
check(proShare.status === 200 && proShare.json.share.allowComments === true && proShare.json.share.allowInspect === true && proShare.json.share.allowExport === false, "Personal Pro unlocks default-closed link toggles (comments + inspect on, export off)");

// Published version milestones: 1 unpublished draft, 1 published milestone.
const vDraft = await call(`/api/boards/${pBoardId}/versions`, { token: carol, body: { label: "Internal WIP", published: false } });
const vPub = await call(`/api/boards/${pBoardId}/versions`, { token: carol, body: { label: "v1 Client Review", published: true } });
const dave = await signIn("dave@example.com");
const daveId = (await call("/api/me", { token: dave })).json.user.id;
const daveVersions = await call(`/api/boards/${pBoardId}/versions`, { token: dave });
const daveDraftRead = await call(`/api/boards/${pBoardId}/versions/${vDraft.json.entry.id}`, { token: dave });
const davePubRead = await call(`/api/boards/${pBoardId}/versions/${vPub.json.entry.id}`, { token: dave });
check(
  daveVersions.status === 200 &&
    daveVersions.json.versions.length === 1 &&
    daveVersions.json.versions[0].label === "v1 Client Review" &&
    daveDraftRead.status === 404 &&
    davePubRead.status === 200,
  "Signed-in viewer sees ONLY owner-published version milestones, never internal drafts",
);

// Signed-in non-editor viewer can join /live for cursors & comments, but CANNOT send board ops.
const daveWs = connect(dave, `board=${pBoardId}`);
await daveWs.opened;
const daveWelcome = await daveWs.next((m) => m.t === "welcome");
daveWs.send({ t: "ops", id: "d-hack", ops: [{ op: "set", id: "a1", name: "Hacked" }] });
const daveReject = await daveWs.next((m) => m.t === "reject" && m.id === "d-hack");
check(daveWelcome.canEdit === false && /view-only/i.test(daveReject.reason), "Signed-in link viewer gets live WS for cursors/comments, while edit ops are rejected");

// Synced human-first comments + live WS broadcast + author/owner resolve + Resend email digest!
const anonCommentPost = await call(`/api/boards/${pBoardId}/comments`, { body: { anchor: { page: "p1", artboard: "a1", layer: "a1", names: { a1: "Hero" } }, text: "Guest comment" } });
check(anonCommentPost.status === 401, "Anonymous guest must sign in to post a comment");

const outboxBefore = outbox.length;
const daveC1 = await call(`/api/boards/${pBoardId}/comments`, {
  token: dave,
  body: { anchor: { page: "p1", artboard: "a1", layer: "a1", names: { a1: "Hero" } }, text: "Can we make the headline bigger?" },
});
const daveC2 = await call(`/api/boards/${pBoardId}/comments/${daveC1.json.thread.id}/reply`, {
  token: dave,
  body: { text: "Also bump button contrast please." },
});
const liveCommentEvent = await daveWs.next((m) => m.t === "comments" && m.action === "created");
check(daveC1.status === 201 && daveC2.status === 201 && liveCommentEvent.thread?.id === daveC1.json.thread.id, "Signed-in reviewer posts comments synced to Postgres and broadcast live over WS");

// Non-editor cannot spoof an agent reply.
const daveAgentSpoof = await call(`/api/boards/${pBoardId}/comments/${daveC1.json.thread.id}/reply`, {
  token: dave,
  body: { text: "Fake agent", agent: { key: "claude", name: "Claude Code" } },
});
check(daveAgentSpoof.status === 403, "Non-editor cannot post agent replies");

// Owner CAN post an agent reply, and comment author CAN resolve their own thread.
const carolAgentReply = await call(`/api/boards/${pBoardId}/comments/${daveC1.json.thread.id}/reply`, {
  token: carol,
  body: { text: "Increased headline to 56px and boosted CTA contrast.", agent: { key: "claude:1", name: "Claude Code", kind: "claude" } },
});
const daveResolve = await call(`/api/boards/${pBoardId}/comments/${daveC1.json.thread.id}`, { method: "PATCH", token: dave, body: { resolved: true } });
check(carolAgentReply.status === 201 && carolAgentReply.json.message.authorKind === "agent" && daveResolve.status === 200 && Boolean(daveResolve.json.thread.resolved), "Editor posts agent reply and comment author resolves their own thread");

// Bundled Resend email digest sent to offline owner Carol (both of Dave's messages bundled into 1 email).
await new Promise((r) => setTimeout(r, 140));
const carolDigest = outbox.slice(outboxBefore).filter((m) => m.to === "carol@example.com");
check(carolDigest.length === 1 && /2 comments on Carol Portfolio/.test(carolDigest[0].subject) && carolDigest[0].text.includes("headline bigger") && carolDigest[0].text.includes("button contrast"), `Offline owner receives 1 bundled Resend digest (${carolDigest[0]?.subject})`);
daveWs.ws.close();

// Pro-to-Pro per-board co-editing (no double-billing; Free invitee prompted to upgrade).
const inviteDave = await call(`/api/boards/${pBoardId}/collaborators`, { token: carol, body: { email: "dave@example.com" } });
const daveAsFreeCollab = await call(`/api/boards/${pBoardId}`, { token: dave });
check(inviteDave.status === 201 && inviteDave.json.canEditNow === false && daveAsFreeCollab.json.access.canEdit === false && daveAsFreeCollab.json.access.upgradeRequiredForEdit === true, "Free collaborator invited to a Pro personal board is prompted to upgrade to edit");

await setUserPlan(server.pool, daveId, "pro");
const daveAsProCollab = await call(`/api/boards/${pBoardId}`, { token: dave });
const daveDash = await call("/api/boards", { token: dave });
check(daveAsProCollab.json.access.canEdit === true && daveAsProCollab.json.access.role === "editor" && daveDash.json.sharedWithMe?.some((b: any) => b.id === pBoardId), "Once Dave upgrades to Pro, Pro-to-Pro co-editing activates immediately with no Team required");

// @human mentions: /api/boards/:id/people lists board humans & @mention triggers targeted mention email.
const peopleRes = await call(`/api/boards/${pBoardId}/people`, { token: carol });
check(
  peopleRes.status === 200 &&
    peopleRes.json.people?.some((p: any) => p.id === carolId) &&
    peopleRes.json.people?.some((p: any) => p.id === daveId),
  "Board /people endpoint lists owner & collaborators for @human mentions",
);
const mentionOutboxBefore = outbox.length;
const mentionPost = await call(`/api/boards/${pBoardId}/comments`, {
  token: carol,
  body: {
    anchor: { page: "p1", artboard: "a1", layer: "a1", names: { a1: "Hero" } },
    text: "@dave@example.com can you double-check the spacing here?",
    mentions: [daveId],
  },
});
await new Promise((r) => setTimeout(r, 140));
const daveMentionMail = outbox.slice(mentionOutboxBefore).filter((m) => m.to === "dave@example.com");
check(
  mentionPost.status === 201 &&
    mentionPost.json.message?.mentions?.includes(daveId) &&
    daveMentionMail.length === 1 &&
    /mentioned you on Carol Portfolio/i.test(daveMentionMail[0].subject),
  `@human mention persists userId and sends targeted mention email (${daveMentionMail[0]?.subject})`,
);

// The website at `/`, the Web Dashboard at `/boards`, Web Board Viewer (`/b/:id`), static web bundle, preview & LOD metadata.
const home = await fetch(`${base}/`);
const homeHtml = await home.text();
const signedInHome = await call("/", { token: carol });
check(
  home.status === 200 && String(home.headers.get("content-type")).startsWith("text/html") && homeHtml.includes("The design canvas for teams and their agents") && signedInHome.status === 200 && String(signedInHome.json).includes("The design canvas"),
  "GET / is the landing page, signed in or not",
);
const heroPic = await fetch(`${base}/assets/glassine/hero-1440.webp`);
const homeCss = await fetch(`${base}/home.css`);
const dlPage = await fetch(`${base}/downloads/`);
const dlBare = await fetch(`${base}/downloads`, { redirect: "manual" });
check(
  heroPic.status === 200 && heroPic.headers.get("content-type") === "image/webp" && (await heroPic.arrayBuffer()).byteLength > 1000 &&
    String(homeCss.headers.get("content-type")).startsWith("text/css") &&
    dlPage.status === 200 && (await dlPage.text()).includes("Download Glassine") &&
    dlBare.status === 301 && dlBare.headers.get("location") === "/downloads/",
  "the landing page's pictures, styles and Downloads page are served beside it",
);
const dmg = await fetch(`${base}/downloads/Glassine.dmg`, { redirect: "manual" });
const exe = await fetch(`${base}/downloads/Glassine-Setup.exe`, { redirect: "manual" });
const dlList = await call("/downloads/manifest.json");
check(
  dmg.status === 302 && dmg.headers.get("location") === `${mockBase}/downloads/Glassine.dmg` &&
    exe.status === 302 && exe.headers.get("location") === `${mockBase}/downloads/Glassine-Setup.exe` &&
    dlList.status === 200 && dlList.json?.version === "9.9.9",
  "installers (Mac and Windows) come from the downloads host, and its list of builds is passed through",
);
const winPage = await fetch(`${base}/downloads/windows/`);
const winBare = await fetch(`${base}/downloads/windows`, { redirect: "manual" });
check(
  winPage.status === 200 && (await winPage.text()).includes("Glassine for Windows") && winBare.status === 301 && winBare.headers.get("location") === "/downloads/windows/",
  "the Windows downloads page is served, with or without its slash",
);
const outside = await Promise.all(["/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/src/site.ts", "/site/index.html", "/nothing-here.html"].map((p) => fetch(base + p).then((r) => r.status)));
const apiMiss = await call("/api/nothing-here");
check(outside.every((st) => st === 404) && apiMiss.status === 404, `nothing outside the website is served, and the API's own misses stay misses (${outside.join(" ")})`);

// Requests are named for the route that answered (traces and metrics), not for the website's "*",
// which matches every address too; the website's own are named for what they were.
{
  const { Hono } = await import("hono");
  const { routeOf } = await import("../src/telemetry.js");
  const { siteRoutes } = await import("../src/site.js");
  const named: string[] = [];
  const mini = new Hono();
  mini.use("*", async (c, next) => {
    try {
      await next();
    } finally {
      named.push(routeOf(c));
    }
  });
  mini.use("/api/*", async (c, next) => (c.req.header("authorization") ? next() : c.json({ error: "Sign in first." }, 401)));
  mini.get("/api/things/:id", (c) => c.json({ ok: true }));
  mini.route("/", siteRoutes(readConfig(env)));
  for (const [p, h] of [["/api/things/1", { authorization: "Bearer x" }], ["/api/things/1", {}], ["/", {}], ["/downloads", {}], ["/home.css", {}], ["/wp-login.php", {}], ["/downloads/Glassine.dmg", {}]] as const) {
    await mini.request(p, { headers: h });
  }
  const want = ["/api/things/:id", "/api/things/:id", "(website page)", "(website page)", "(website file)", "(website file)", "(website download)"];
  check(named.join("|") === want.join("|"), `requests are named for the route that answered, the website's by kind (${named.join(", ")})`);
}

const anonBoards = await fetch(`${base}/boards`, { redirect: "manual" });
const signedHome = await call("/boards", { token: carol });
check(
  anonBoards.status === 302 && anonBoards.headers.get("location") === "/signin?next=%2Fboards" && signedHome.status === 200 && typeof signedHome.json === "string" && signedHome.json.includes("/web/dashboard.js"),
  "the Web Dashboard is at /boards: signed out, it asks to sign in first",
);
const signinDone = await fetch(`${base}/signin`, { redirect: "manual", headers: { Authorization: `Bearer ${carol}` } });
const signinAway = await fetch(`${base}/signin?next=//evil.example`, { redirect: "manual", headers: { Authorization: `Bearer ${carol}` } });
check(
  signinDone.status === 302 && signinDone.headers.get("location") === "/boards" && signinAway.headers.get("location") === "/boards",
  "signing in goes to your boards, never to another site",
);

const webCss = await call("/web/web.css");
const webViewer = await call("/web/viewer.js");
const webBlocked = await call("/web/pages.ts");
check(
  webCss.status === 200 &&
    String(webCss.headers.get("content-type") || "").includes("text/css") &&
    webViewer.status === 200 &&
    String(webViewer.headers.get("content-type") || "").includes("javascript") &&
    webBlocked.status === 404,
  "Static /web/* serves allowlisted browser assets and blocks everything else",
);

// Public Pro board viewer page works anonymously AND signed-in; private board blocks anonymous viewers.
const anonPublicViewer = await call(`/b/${pBoardId}`);
check(anonPublicViewer.status === 200 && typeof anonPublicViewer.json === "string" && anonPublicViewer.json.includes("/web/viewer.js") && anonPublicViewer.json.includes(pBoardId), "Anonymous GET /b/:id serves Web Board Viewer for enabled link");

const privBoard = await call("/api/boards", { token: carol, body: { name: "Private Draft" } });
const anonPrivViewer = await call(`/b/${privBoard.json.id}`);
const ownerPrivViewer = await call(`/b/${privBoard.json.id}`, { token: carol });
check(anonPrivViewer.status === 404 && typeof anonPrivViewer.json === "string" && anonPrivViewer.json.includes("Sign in") && ownerPrivViewer.status === 200 && ownerPrivViewer.json.includes("/web/viewer.js"), "Private GET /b/:id prompts anonymous viewers to sign in while allowing owner");

// LOD upload populates /api/boards/:id/lods and dashboard thumbUrl; boards without LOD get fallback preview subtree.
const lodPut = await call(`/api/boards/${pBoardId}/lods/a1/768`, {
  method: "PUT",
  token: carol,
  type: "image/webp",
  raw: PNG_OPENAI,
});
const lodList = await call(`/api/boards/${pBoardId}/lods`, { token: carol });
const carolDash = await call("/api/boards", { token: carol });
const pBoardRow = carolDash.json.personal?.find((b: any) => b.id === pBoardId);
const privBoardRow = carolDash.json.personal?.find((b: any) => b.id === privBoard.json.id);
check(
  lodPut.status === 200 &&
    lodList.status === 200 &&
    lodList.json.lods?.some((l: any) => l.artboardId === "a1" && l.tier === "768") &&
    Boolean(pBoardRow?.thumbUrl?.includes("/lods/a1/768")) &&
    privBoardRow?.artboardCount === 0,
  "LOD upload surfaces in /api/boards/:id/lods and populates Web Dashboard card thumbUrl",
);

// Saving a whole document: the list's counts follow it (a trigger keeps them beside the document),
// what the save leaves out (tokens) is kept, and restoring a version brings its pages back.
const privId = privBoard.json.id;
const emptyVersion = await call(`/api/boards/${privId}/versions`, { token: carol, body: { label: "Empty" } });
const frame = (id: string) => ({ id, type: "frame", name: id, parent: null, children: [], style: { width: "100px", height: "100px" } });
const threeArtboards = {
  pages: [
    { id: "p1", name: "Page 1", children: ["x1", "x2"] },
    { id: "p2", name: "Page 2", children: ["x3"] },
  ],
  nodes: { x1: frame("x1"), x2: frame("x2"), x3: frame("x3") },
};
const firstSave = await call(`/api/boards/${privId}/doc`, { method: "PUT", token: carol, body: { board: { ...threeArtboards, tokens: [{ name: "--ink", value: "#111111" }] } } });
const secondSave = await call(`/api/boards/${privId}/doc`, { method: "PUT", token: carol, body: { board: threeArtboards } });
const savedDoc = (await call(`/api/boards/${privId}`, { token: carol })).json;
const savedRow = (await call("/api/boards", { token: carol })).json.personal?.find((b: any) => b.id === privId);
check(
  emptyVersion.status === 201 && firstSave.status === 200 && secondSave.status === 200 && secondSave.json.rev === firstSave.json.rev + 1 &&
    savedDoc.rev === secondSave.json.rev && Object.keys(savedDoc.doc.nodes).length === 3 && savedDoc.doc.tokens?.[0]?.name === "--ink" &&
    savedRow?.pageCount === 2 && savedRow?.artboardCount === 3 && savedRow?.firstArtboardId === "x1",
  `saving a whole board keeps its tokens and the list's counts follow it (${JSON.stringify({ rev: savedDoc.rev, pages: savedRow?.pageCount, artboards: savedRow?.artboardCount, first: savedRow?.firstArtboardId })})`,
);
const restored = await call(`/api/boards/${privId}/versions/${emptyVersion.json.entry.id}/restore`, { token: carol, body: {} });
const restoredRow = (await call("/api/boards", { token: carol })).json.personal?.find((b: any) => b.id === privId);
const backups = (await call(`/api/boards/${privId}/versions`, { token: carol })).json.versions ?? [];
check(
  restored.status === 200 && restored.json.rev === secondSave.json.rev + 1 && restoredRow?.artboardCount === 0 && restoredRow?.firstArtboardId === null &&
    backups.some((v: any) => v.kind === "restore" && v.rev === secondSave.json.rev),
  `restoring a version brings its pages back, keeps a backup of what was there, and the list's counts follow (${JSON.stringify({ status: restored.status, rev: restored.json?.rev, artboards: restoredRow?.artboardCount, kinds: backups.map((v: any) => v.kind) })})`,
);

// Viewer metadata exposes ownerName, publishedVersionCount, lods, and viewer identity.
const viewerMeta = await call(`/api/boards/${pBoardId}`, { token: dave });
const anonMeta = await call(`/api/boards/${pBoardId}`);
check(
  viewerMeta.status === 200 &&
    viewerMeta.json.viewer?.id === daveId &&
    Array.isArray(viewerMeta.json.lods) &&
    viewerMeta.json.lods.length >= 1 &&
    anonMeta.status === 200 &&
    anonMeta.json.viewer === null,
  "GET /api/boards/:id returns viewer identity, LOD list, and anonymous viewer=null cleanly",
);

// Files in a bucket. A fake R2: PUT and GET (with ranges), refusing anything not signed with SigV4.
const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
const bucketFiles = new Map<string, { bytes: Buffer; type: string }>();
let bucketRefuses = "";
let bucketPuts = 0;
let unsigned = 0;
let bucketLinks = 0;
const fakeBucket = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks);
  const auth = String(req.headers.authorization ?? "");
  const sha = String(req.headers["x-amz-content-sha256"] ?? "");
  const q = new URL(req.url ?? "/", "http://bucket").searchParams;
  // A presigned link (the installers): signed in its query, for a GET.
  const linked = req.method === "GET" && q.get("X-Amz-Algorithm") === "AWS4-HMAC-SHA256" && String(q.get("X-Amz-Credential")).startsWith("test-key/") && Boolean(q.get("X-Amz-Signature")) && Boolean(q.get("X-Amz-Expires"));
  if (linked) bucketLinks++;
  else if (!auth.startsWith("AWS4-HMAC-SHA256 Credential=test-key/") || !auth.includes("Signature=") || !req.headers["x-amz-date"] || sha !== (req.method === "GET" || req.method === "HEAD" ? "UNSIGNED-PAYLOAD" : createHash("sha256").update(body).digest("hex"))) {
    unsigned++;
    res.writeHead(403);
    return res.end("SignatureDoesNotMatch");
  }
  const key = decodeURIComponent(new URL(req.url ?? "/", "http://bucket").pathname);
  if (bucketRefuses && key.includes(bucketRefuses)) {
    res.writeHead(403);
    return res.end("AccessDenied");
  }
  if (req.method === "DELETE") {
    bucketFiles.delete(key);
    res.writeHead(204);
    return res.end();
  }
  if (req.method === "PUT") {
    bucketPuts++;
    bucketFiles.set(key, { bytes: body, type: String(req.headers["content-type"]) });
    res.writeHead(200, { ETag: `"${md5(body)}"` });
    return res.end();
  }
  const f = bucketFiles.get(key);
  if (req.method === "HEAD" && f) {
    res.writeHead(200, { "Content-Type": f.type, "Content-Length": f.bytes.length, ETag: `"${md5(f.bytes)}"` });
    return res.end();
  }
  if (req.method !== "GET" || !f) {
    res.writeHead(404);
    return res.end("NoSuchKey");
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range ?? ""));
  if (range) {
    const start = Number(range[1]);
    const end = range[2] ? Number(range[2]) : f.bytes.length - 1;
    res.writeHead(206, { "Content-Type": f.type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${f.bytes.length}`, "Accept-Ranges": "bytes" });
    return res.end(f.bytes.subarray(start, end + 1));
  }
  res.writeHead(200, { "Content-Type": f.type, "Content-Length": f.bytes.length, "Accept-Ranges": "bytes", ETag: `"${md5(f.bytes)}"` });
  res.end(f.bytes);
});
await new Promise<void>((ok) => fakeBucket.listen(0, "127.0.0.1", () => ok()));
const bucketEnv = {
  STORAGE_BUCKET: "glassine-files",
  STORAGE_ENDPOINT: `http://127.0.0.1:${(fakeBucket.address() as net.AddressInfo).port}`,
  STORAGE_ACCESS_KEY_ID: "test-key",
  STORAGE_SECRET_ACCESS_KEY: "test-secret",
  STORAGE_REGION: "auto",
};
const inPostgres = async () => Number((await server.pool.query(`select count(*) from assets where bytes is not null`)).rows[0].count);
const filesBefore = await inPostgres();
check(filesBefore >= 3, `without a bucket, files are kept in Postgres (${filesBefore})`);
// The bucket refuses one file: the move stops there, and that file keeps its bytes.
bucketRefuses = unusedAsset.json.hash;
await server.close();
Object.assign(env, bucketEnv);
server = await startServer(readConfig(env));
const stopped = await server.moving;
const refusedRow = await server.pool.query(`select bytes is not null as kept from assets where hash = $1`, [unusedAsset.json.hash]);
check(Boolean(stopped.error?.includes("refused")) && stopped.waiting >= 1 && refusedRow.rows[0]?.kept === true, `a file the bucket refuses stops the move and stays in Postgres (${stopped.error})`);
// Started again, the rest move: each file in the bucket, byte for byte, its row's bytes cleared.
bucketRefuses = "";
await server.close();
server = await startServer(readConfig(env));
const movedAll = await server.moving;
const teamKey = `/glassine-files/teams/${teamId}/${up.json.hash}`;
check(!movedAll.error && movedAll.waiting === 0 && (await inPostgres()) === 0 && bucketFiles.get(teamKey)?.bytes.equals(png) === true && bucketFiles.get(teamKey)?.type === "image/png", `started with a bucket, every file moves into it, byte for byte (${stopped.moved} + ${movedAll.moved} of ${filesBefore})`);
// Links don't change: each file comes from the bucket, to those who may see it and no one else.
const fromBucket = await fetch(base + up.json.url, { headers: { Authorization: `Bearer ${bob}` } });
const anonFromBucket = await fetch(base + pAsset.json.url);
check(fromBucket.status === 200 && Buffer.from(await fromBucket.arrayBuffer()).equals(png) && fromBucket.headers.get("content-type") === "image/png" && fromBucket.headers.get("cache-control")?.includes("immutable") && anonFromBucket.status === 200 && Buffer.from(await anonFromBucket.arrayBuffer()).equals(png), "from the bucket, a file comes back the same, at the same link, with the same type and caching");
check((await fetch(base + up.json.url, { headers: { Authorization: `Bearer ${carol}` } })).status === 404 && (await fetch(base + unusedAsset.json.url)).status === 404, "and still not to anyone outside the team, or for a file the shared board doesn't use");
const ranged = await fetch(base + up.json.url, { headers: { Authorization: `Bearer ${bob}`, Range: "bytes=0-7" } });
check(ranged.status === 206 && ranged.headers.get("content-range") === `bytes 0-7/${png.length}` && Buffer.from(await ranged.arrayBuffer()).equals(png.subarray(0, 8)), "a range of a file (how videos play) comes from the bucket as that range");
// New files go straight into the bucket, once each.
const newPicture = Buffer.from("a picture added once there's a bucket");
const putsBefore = bucketPuts;
const added = await call(`/api/teams/${teamId}/assets`, { raw: newPicture, type: "image/webp", token: alice });
const addedAgain = await call(`/api/teams/${teamId}/assets`, { raw: newPicture, type: "image/webp", token: bob });
const addedRow = await server.pool.query(`select bytes is null as in_bucket, size from assets where team_id = $1 and hash = $2`, [teamId, added.json.hash]);
const addedDown = await fetch(base + added.json.url, { headers: { Authorization: `Bearer ${alice}` } });
check(added.status === 201 && addedAgain.status === 201 && bucketPuts === putsBefore + 1 && addedRow.rows[0]?.in_bucket === true && addedRow.rows[0]?.size === newPicture.length && Buffer.from(await addedDown.arrayBuffer()).equals(newPicture), "a new file goes into the bucket (sent once, however often it's added), with its row as the index");
bucketFiles.delete(`/glassine-files/teams/${teamId}/${added.json.hash}`);
check((await fetch(base + added.json.url, { headers: { Authorization: `Bearer ${alice}` } })).status === 404 && unsigned === 0, "a file missing from the bucket is a 404, and every request to the bucket was signed");
// The installers and their list come from the bucket too (downloads/), even with DOWNLOADS_ORIGIN set.
const installer = Buffer.from("a disk image");
bucketFiles.set("/glassine-files/downloads/Glassine.dmg", { bytes: installer, type: "application/x-apple-diskimage" });
bucketFiles.set("/glassine-files/downloads/manifest.json", { bytes: Buffer.from(JSON.stringify({ app: "Glassine", version: "7.7.7", builds: {} })), type: "application/json" });
const dmgLink = await fetch(`${base}/downloads/Glassine.dmg`, { redirect: "manual" });
const dmgTo = dmgLink.headers.get("location") ?? "";
const dmgBytes = dmgTo ? await fetch(dmgTo) : null;
check(
  dmgLink.status === 302 && dmgTo.startsWith(`${bucketEnv.STORAGE_ENDPOINT}/glassine-files/downloads/Glassine.dmg?`) && dmgTo.includes("X-Amz-Expires=3600") && dmgLink.headers.get("cache-control") === "no-store" &&
    dmgBytes?.status === 200 && Buffer.from(await dmgBytes.arrayBuffer()).equals(installer) && bucketLinks === 1,
  "an installer's address sends the browser straight into the bucket, with a link that works for an hour",
);
const listFromBucket = await call("/downloads/manifest.json");
const noSuch = await fetch(`${base}/downloads/Glassine-Old.dmg`, { redirect: "manual" });
const sneaky = await fetch(`${base}/downloads/..%2Fteams%2Fx.dmg`, { redirect: "manual" });
check(listFromBucket.status === 200 && listFromBucket.json?.version === "7.7.7" && noSuch.status === 404 && sneaky.status === 404 && unsigned === 0, "the list of builds is read from the bucket, an installer it hasn't got is a 404, and only the downloads folder can be reached");

// The design library (design/ in the bucket): a file its list names is a link into the bucket; nothing else is.
const scrollFrame = Buffer.from("a frame of a site's scroll");
bucketFiles.set("/glassine-files/design/library/styles/sites/air/frames/0020.jpg", { bytes: scrollFrame, type: "image/jpeg" });
bucketFiles.set("/glassine-files/design/library/styles/sites/air/secret.jpg", { bytes: scrollFrame, type: "image/jpeg" });
bucketFiles.set("/glassine-files/design/manifest.json", { bytes: Buffer.from(JSON.stringify({ files: { "library/styles/sites/air/frames/0020.jpg": { size: scrollFrame.length } } })), type: "application/json" });
const linksBefore = bucketLinks;
const frameLink = await fetch(`${base}/design/library/styles/sites/air/frames/0020.jpg`, { redirect: "manual" });
const frameTo = frameLink.headers.get("location") ?? "";
const frameBytes = frameTo ? await fetch(frameTo) : null;
const unlisted = await fetch(`${base}/design/library/styles/sites/air/secret.jpg`, { redirect: "manual" });
const climbing = await fetch(`${base}/design/library/..%2F..%2Fdownloads/Glassine.dmg`, { redirect: "manual" });
const dotted = await fetch(`${base}/design/.hidden/x.jpg`, { redirect: "manual" });
const listItself = await fetch(`${base}/design/manifest.json`, { redirect: "manual" });
check(
  frameLink.status === 302 && frameTo.startsWith(`${bucketEnv.STORAGE_ENDPOINT}/glassine-files/design/library/styles/sites/air/frames/0020.jpg?`) && frameBytes?.status === 200 && Buffer.from(await frameBytes.arrayBuffer()).equals(scrollFrame) &&
    unlisted.status === 404 && climbing.status === 404 && dotted.status === 404 && listItself.status === 404 && bucketLinks === linksBefore + 1 && unsigned === 0,
  `a picture of the design library is a link into the bucket; one its list doesn't name, a climb out of design/ and the list itself are 404s (${frameLink.status}, ${unlisted.status}, ${climbing.status}, ${dotted.status}, ${listItself.status})`,
);

// Deleting a team: only its owner can, and its boards, members and files go with it.
const doomed = await call("/api/auth/organization/create", { body: { name: "Doomed", slug: "doomed" }, token: alice });
const doomedId = doomed.json.id;
await setTeamPlan(server.pool, doomedId, { seats: 5 });
const doomedInvite = await call("/api/auth/organization/invite-member", { body: { email: "bob@example.com", role: "admin", organizationId: doomedId }, token: alice });
await call("/api/auth/organization/accept-invitation", { body: { invitationId: doomedInvite.json.id }, token: bob });
const doomedBoard = await call(`/api/teams/${doomedId}/boards`, { body: { name: "Going away" }, token: alice });
const doomedFile = await call(`/api/teams/${doomedId}/assets`, { raw: Buffer.concat([png, Buffer.from("doomed")]), type: "image/png", token: alice });
const doomedKeys = () => [...bucketFiles.keys()].filter((k) => k.includes(`/teams/${doomedId}/`)).length;
const keysBefore = doomedKeys();
const byAdmin = await call(`/api/teams/${doomedId}`, { method: "DELETE", token: bob });
const stillThere = (await call(`/api/boards/${doomedBoard.json.id}`, { token: alice })).status;
check(doomedBoard.status === 201 && doomedFile.status < 300 && keysBefore === 1 && byAdmin.status === 403 && stillThere === 200, `an admin can't delete the team, only its owner (${byAdmin.status}: ${byAdmin.json?.error ?? ""})`);
const byOwner = await call(`/api/teams/${doomedId}`, { method: "DELETE", token: alice });
const boardAfter = (await call(`/api/boards/${doomedBoard.json.id}`, { token: alice })).status;
const bobTeams = (await call("/api/me", { token: bob })).json.teams?.map((t: any) => t.id) ?? [];
const rowsAfter = Number((await server.pool.query(`select count(*) from assets where team_id = $1`, [doomedId])).rows[0].count);
check(
  byOwner.status === 200 && byOwner.json.boards?.includes(doomedBoard.json.id) && boardAfter === 404 && !bobTeams.includes(doomedId) && rowsAfter === 0 && doomedKeys() === 0 && bobTeams.includes(teamId),
  `the owner deletes the team: its board, its members and its files (rows and bucket) are gone, other teams stay (${byOwner.status}, board ${boardAfter}, files ${rowsAfter}/${doomedKeys()})`,
);

// Shared Team Design Systems (Libraries): publish, list, fetch, team board badge, default auto-enable on new team boards, and unpublish.
{
  const dsCreate = await call(`/api/teams/${teamId}/boards`, { body: { name: "Team Design System" }, token: alice });
  const dsBoardId = dsCreate.json.id;
  const dsPkg = {
    id: dsBoardId,
    name: "Team Design System",
    version: 1,
    hash: "h-v1",
    tokens: [{ name: "--brand", value: "#7c3aed" }],
    fonts: [],
    shaders: [],
    components: [
      {
        id: "btn1",
        refId: `lib:${dsBoardId}:btn1`,
        name: "PrimaryButton",
        isSet: false,
        variantCount: 1,
        nodes: {
          [`lib:${dsBoardId}:btn1`]: { id: `lib:${dsBoardId}:btn1`, type: "frame", name: "PrimaryButton", parent: null, isComponent: true, style: { background: "var(--brand)", padding: "10px 16px" }, children: [] },
        },
      },
    ],
  };
  const pub = await call(`/api/libraries/${dsBoardId}/publish`, { body: { isDefault: true, package: dsPkg }, token: alice });
  const listBob = await call("/api/libraries", { token: bob });
  const fetchBob = await call(`/api/libraries/${dsBoardId}`, { token: bob });
  const teamBoardsBob = await call(`/api/teams/${teamId}/boards`, { token: bob });
  const dsRow = teamBoardsBob.json.boards?.find((b: any) => b.id === dsBoardId);
  check(
    pub.status === 200 &&
      pub.json.library?.version === 1 &&
      pub.json.library?.isDefault === true &&
      listBob.json.libraries?.some((l: any) => l.id === dsBoardId && l.componentCount === 1) &&
      fetchBob.json.library?.components?.length === 1 &&
      dsRow?.isLibrary === true &&
      dsRow?.libraryDefault === true,
    "a team Design System publishes, appears to teammates with Library metadata, and returns its package",
  );
  // Creating a brand-new team board automatically attaches the team's default Design System!
  const newProj = await call(`/api/teams/${teamId}/boards`, { body: { name: "Sprint Project" }, token: bob });
  const newProjDoc = await call(`/api/boards/${newProj.json.id}`, { token: bob });
  check(
    newProj.status === 201 &&
      newProjDoc.json.doc?.libraries?.some((l: any) => l.id === dsBoardId && l.version === 1) &&
      newProjDoc.json.doc?.tokens?.some((t: any) => t.name === "--brand" && t.value === "#7c3aed" && t.libraryId === dsBoardId),
    "creating a new team board automatically enables the team's default Design System and its theme tokens",
  );
  // Non-member cannot read the team's Design System.
  const carolLib = await call(`/api/libraries/${dsBoardId}`, { token: carol });
  check(carolLib.status === 403, `someone outside the team can't read its Design System (${carolLib.status})`);
  // Unpublish removes library entry while keeping the board itself intact.
  const unpub = await call(`/api/libraries/${dsBoardId}`, { method: "DELETE", token: alice });
  const boardStillThere = await call(`/api/boards/${dsBoardId}`, { token: alice });
  const afterUnpub = await call("/api/libraries", { token: bob });
  check(
    unpub.status === 200 && boardStillThere.status === 200 && !afterUnpub.json.libraries?.some((l: any) => l.id === dsBoardId),
    "unpublishing a Design System removes it from libraries while keeping the board itself intact",
  );
}

// The preview: every account has Pro and every team has Team; a team started now is the preview's.
await server.close();
server = await startServer(readConfig({ ...env, PLANS: "preview" }));
const erin = await signIn("erin@example.com");
const meCarol = await call("/api/me", { token: erin });
check(meCarol.json.plans?.mode === "preview" && meCarol.json.effectivePlan === "pro" && meCarol.json.plan === "free", `in the preview, a free account has Pro (${meCarol.json.effectivePlan}), its own plan still Free`);
const pteam = await call("/api/auth/organization/create", { body: { name: "Preview team", slug: "preview-team" }, token: erin });
const pteamId = pteam.json.id;
const pboard = await call(`/api/teams/${pteamId}/boards`, { body: { name: "Tried in the preview" }, token: erin });
const marked = await server.pool.query(`select source from team_plans where team_id = $1`, [pteamId]);
check(pteam.status === 200 && pboard.status === 201 && marked.rows[0]?.source === "preview", "in the preview, anyone can start a team, it's marked as the preview's, and it starts boards");
// Enforced with a grace date: the preview's teams keep Team until then.
await server.close();
const graceUntil = new Date(Date.now() + 7 * 864e5);
server = await startServer(readConfig({ ...env, PLANS: "enforce", PLANS_GRACE_UNTIL: graceUntil.toISOString() }));
const inGrace = await call(`/api/boards/${pboard.json.id}`, { token: erin });
const meGrace = await call("/api/me", { token: erin });
check(inGrace.json.access?.canEdit === true && meGrace.json.teams?.find((t: any) => t.id === pteamId)?.plan?.endsAt?.slice(0, 10) === graceUntil.toISOString().slice(0, 10) && meGrace.json.effectivePlan === "team", "enforced with a grace date: the preview's team keeps Team until then, and the app is told when it ends");
// Enforced, the grace over: the preview's team has its boards to look at, not to change; Erin is Free again.
await server.close();
server = await startServer(readConfig({ ...env, PLANS: "enforce" }));
const lapsed = await call(`/api/boards/${pboard.json.id}`, { token: erin });
const meLapsed = await call("/api/me", { token: erin });
check(lapsed.status === 200 && lapsed.json.access?.canEdit === false && lapsed.json.access?.upgradeRequiredForEdit === true && meLapsed.json.effectivePlan === "free", `the grace over, the preview's team's boards are there to look at, not to change (${JSON.stringify(lapsed.json.access)}), and Erin is Free`);
const ended = new Date(Date.now() - 864e5);
const erinId = meCarol.json.user.id;
await setUserPlan(server.pool, erinId, "pro", { endsAt: ended });
check((await call("/api/me", { token: erin })).json.effectivePlan === "free", "a Pro plan that has ended counts as Free");

await server.close();
mockUpstream.close();
fakeBucket.close();
stopDb();
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("All passed");
process.exit(0);
