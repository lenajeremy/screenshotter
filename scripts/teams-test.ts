// End-to-end teams & live collaboration test: runs the real collaboration server (against a
// throwaway Postgres) and two separate Glassine Studio engines (Alice's Mac and Bob's Mac), plus
// two real Chromium tabs via Playwright, verifying:
//   - Mac device-code sign-in
//   - Creating a team, inviting a teammate, inspecting members/invites
//   - Moving a local board with a local PNG picture into a team (assets upload + proxy download)
//   - Live edits between Alice and Bob (and an external MCP agent writing to Alice's disk)
//   - Live cursors, selections and avatars across two real Studio browser windows
//
//   npm run test:teams
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

process.env.QUIET_MAIL = "1";
const { startServer } = await import("../server/src/app.js");
const { readConfig } = await import("../server/src/config.js");
const { outbox } = await import("../server/src/mail.js");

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

const waitFor = async <T>(fn: () => Promise<T | false | null | undefined>, ms = 10_000, step = 100): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("Timed out waiting");
    await new Promise((r) => setTimeout(r, step));
  }
};

// 1. Throwaway Postgres for the collaboration server.
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "glassine-teams-"));
const pgDir = path.join(tmpRoot, "pg");
const pgPort = await freePort();
execFileSync("initdb", ["-D", path.join(pgDir, "data"), "-U", "test", "--auth=trust", "-E", "UTF8"], { stdio: "ignore" });
const pgProc = spawn("postgres", ["-D", path.join(pgDir, "data"), "-p", String(pgPort), "-k", pgDir, "-c", "listen_addresses=127.0.0.1"], { stdio: "ignore" });
for (let i = 0; i < 100; i++) {
  try {
    execFileSync("pg_isready", ["-h", "127.0.0.1", "-p", String(pgPort)], { stdio: "ignore" });
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 100));
  }
}
execFileSync("createdb", ["-h", "127.0.0.1", "-p", String(pgPort), "-U", "test", "glassine"]);
const dbUrl = `postgres://test@127.0.0.1:${pgPort}/glassine`;

// 2. Start collaboration server.
const cloudPort = await freePort();
const cloudBase = `http://localhost:${cloudPort}`;
const cloudServer = await startServer(readConfig({ DATABASE_URL: dbUrl, PORT: String(cloudPort), BASE_URL: cloudBase }));

// 3. Helper to launch an isolated Glassine Studio engine.
async function startStudioChild(name: string) {
  const lib = path.join(tmpRoot, `lib-${name}`);
  const cache = path.join(tmpRoot, `cache-${name}`);
  const child = spawn(process.execPath, [path.resolve("dist/index.js"), "studio", "--port", "0", "--no-open", "--watch-stdin"], {
    env: {
      ...process.env,
      SCREENSHOTTER_OUTPUT_DIR: lib,
      SCREENSHOTTER_CACHE_DIR: cache,
      SCREENSHOTTER_STUDIO_FILE: path.join(lib, "studio.json"),
      SCREENSHOTTER_NO_KEYCHAIN: "1",
      SCREENSHOTTER_APP_NAME: "Glassine",
      GLASSINE_SERVER_URL: cloudBase,
    },
    stdio: ["pipe", "ignore", "pipe"],
  });
  let log = "";
  const port = await new Promise<number>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Studio ${name} timed out:\n${log}`)), 30_000);
    child.stderr.on("data", (b) => {
      log += String(b);
      const m = log.match(/SCREENSHOTTER_STUDIO_PORT=(\d+)/);
      if (m) {
        clearTimeout(t);
        resolve(Number(m[1]));
      }
    });
    child.once("exit", (c) => reject(new Error(`Studio ${name} exited ${c}:\n${log}`)));
  });
  const base = `http://127.0.0.1:${port}`;
  const req = async (p: string, body?: unknown) => {
    const r = await fetch(base + p, body === undefined ? {} : { method: "POST", headers: { "x-screenshotter": "studio", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const text = await r.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: r.status, json };
  };
  return { child, port, base, lib, req, stop: () => { child.stdin.end(); child.kill("SIGTERM"); } };
}

async function cloudCall(p: string, opts: { body?: unknown; token?: string } = {}) {
  const r = await fetch(cloudBase + p, {
    method: opts.body !== undefined ? "POST" : "GET",
    headers: { ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), Origin: cloudBase },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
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

async function signInBrowser(email: string): Promise<string> {
  await cloudCall("/api/auth/email-otp/send-verification-otp", { body: { email, type: "sign-in" } });
  const mail = outbox.filter((m) => m.to === email).at(-1);
  const otp = mail?.text.match(/\b(\d{3}) (\d{3})\b/)?.slice(1).join("") ?? "";
  const r = await cloudCall("/api/auth/sign-in/email-otp", { body: { email, otp } });
  const token = r.headers.get("set-auth-token") ?? "";
  if (!token) throw new Error(`Couldn't sign ${email} in: ${r.status}`);
  return token;
}

async function signInStudio(studio: Awaited<ReturnType<typeof startStudioChild>>, email: string) {
  const browserTok = await signInBrowser(email);
  const started = await studio.req("/api/cloud/signin/start", { serverUrl: cloudBase });
  if (started.status !== 200 || !started.json.userCode) throw new Error(`signin/start failed: ${JSON.stringify(started)}`);
  const code = started.json.userCode;
  await cloudCall(`/api/auth/device?user_code=${encodeURIComponent(code)}`, { token: browserTok });
  await cloudCall("/api/auth/device/approve", { body: { userCode: code }, token: browserTok });
  const done = await waitFor(async () => {
    const s = await studio.req("/api/cloud/signin/status");
    return s.json.status === "approved" ? s.json : null;
  }, 10_000, 200);
  return { browserTok, done };
}

function openSSE(base: string, boardId: string) {
  const events: any[] = [];
  const ac = new AbortController();
  const ready = (async () => {
    const res = await fetch(`${base}/api/cloud/live/stream?board=${encodeURIComponent(boardId)}`, { signal: ac.signal });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = "";
    (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          for (let i = buf.indexOf("\n\n"); i >= 0; i = buf.indexOf("\n\n")) {
            const chunk = buf.slice(0, i);
            buf = buf.slice(i + 2);
            for (const line of chunk.split("\n")) {
              if (line.startsWith("data: ")) {
                try {
                  events.push(JSON.parse(line.slice(6)));
                } catch {}
              }
            }
          }
        }
      } catch {}
    })();
  })();
  return { events, ready, close: () => ac.abort() };
}

let aliceStudio: Awaited<ReturnType<typeof startStudioChild>> | null = null;
let bobStudio: Awaited<ReturnType<typeof startStudioChild>> | null = null;
let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

try {
  check((await fetch(`${cloudBase}/privacy`)).status === 200, "the server serves /privacy");

  aliceStudio = await startStudioChild("alice");
  bobStudio = await startStudioChild("bob");

  // Device sign-in for Alice and Bob (mark onboarding done so Home renders directly in Playwright).
  const aAuth = await signInStudio(aliceStudio, "alice@example.com");
  const aAcct = await aliceStudio.req("/api/cloud/account");
  await aliceStudio.req("/api/state", { ui: { touched: { [`onboarded:${aAcct.json.user.id}`]: true, [`welcomed:${aAcct.json.user.id}`]: true } } });
  check(aAuth.done.user?.email === "alice@example.com" && aAcct.json.signedIn && aAcct.json.user.email === "alice@example.com", "Alice signs in through the Mac device flow");

  // Alice creates a team and invites Bob.
  const teamRes = await aliceStudio.req("/api/cloud/teams/create", { name: "Design Studio" });
  const teamId = teamRes.json.id;
  check(teamRes.status === 200 && teamId, "Alice creates a team from Glassine");

  const invRes = await aliceStudio.req("/api/cloud/teams/invite", { teamId, email: "bob@example.com", role: "member" });
  const details = await aliceStudio.req(`/api/cloud/teams/details?team=${encodeURIComponent(teamId)}`);
  check(invRes.status === 200 && details.json.members?.length === 1 && details.json.invitations?.length === 1, "Alice invites Bob and sees members + pending invite");

  const bAuth = await signInStudio(bobStudio, "bob@example.com");
  await cloudCall("/api/auth/organization/accept-invitation", { body: { invitationId: invRes.json.id }, token: bAuth.browserTok });
  const bAcct = await bobStudio.req("/api/cloud/account");
  await bobStudio.req("/api/state", { ui: { touched: { [`onboarded:${bAcct.json.user.id}`]: true, [`welcomed:${bAcct.json.user.id}`]: true } } });
  check(bAcct.json.signedIn && bAcct.json.teams.some((t: any) => t.id === teamId && t.name === "Design Studio"), "Bob signs in, joins the team, and sees it in Glassine");

  // Alice creates a local board with a real PNG picture, then moves it into the team.
  const localBoard = (await aliceStudio.req("/api/board/new", { name: "Hero Concepts" })).json;
  const pngPath = path.join(aliceStudio.lib, "images", "pixel.png");
  const pngBytes = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a2d9b2a30000000049454e44ae426082", "hex");
  execFileSync("mkdir", ["-p", path.dirname(pngPath)]);
  writeFileSync(pngPath, pngBytes);
  const pageId = localBoard.pages[0].id;
  await aliceStudio.req("/api/board/ops", {
    id: localBoard.id,
    ops: [
      {
        op: "add",
        page: pageId,
        parent: null,
        ids: ["f1"],
        nodes: {
          f1: { id: "f1", type: "frame", name: "Card", parent: null, children: ["i1"], style: { left: "100px", top: "100px", width: "320px", height: "200px", backgroundColor: "#ffffff" } },
          i1: { id: "i1", type: "image", name: "Photo", parent: "f1", src: pngPath, style: { width: "40px", height: "40px" } },
        },
      },
    ],
  });

  const moved = await aliceStudio.req("/api/cloud/boards/move", { id: localBoard.id, teamId, teamName: "Design Studio" });
  const teamBoardId = moved.json.board?.id;
  const assetUrl = moved.json.board?.nodes?.i1?.src as string;
  check(moved.status === 200 && teamBoardId && /^\/api\/assets\//.test(assetUrl), `local board moves to team and uploads its local PNG (${assetUrl})`);
  const bobBoards = (await bobStudio.req(`/api/cloud/teams/boards?team=${encodeURIComponent(teamId)}`)).json.boards;
  check(bobBoards.some((b: any) => b.id === teamBoardId && b.name === "Hero Concepts"), "Bob sees the moved board in the team's list");

  // Bob opens the team board and fetches the proxied asset through his Studio.
  const bobOpen = await bobStudio.req("/api/cloud/boards/open", { id: teamBoardId, teamName: "Design Studio" });
  const assetRes = await fetch(bobStudio.base + assetUrl);
  check(bobOpen.status === 200 && assetRes.status === 200 && Buffer.from(await assetRes.arrayBuffer()).equals(pngBytes), "Bob's Studio proxies and caches the team picture identically");
  check((await cloudCall(`/api/boards/${localBoard.id}`, { token: aAuth.browserTok })).status === 404, "the online board Alice moved into the team doesn't stay behind as her own");

  // A board whose picture is already online (on Alice's own board) takes it along into the team, where Bob can see it.
  const withPic = await cloudCall("/api/boards", { body: { name: "Online picture" }, token: aAuth.browserTok });
  const picRes = await fetch(`${cloudBase}/api/boards/${withPic.json.id}/assets`, { method: "POST", headers: { Authorization: `Bearer ${aAuth.browserTok}`, "Content-Type": "image/png", Origin: cloudBase }, body: Buffer.concat([pngBytes, Buffer.from("online")]) });
  const picUrl = ((await picRes.json()) as any).url as string;
  const picDoc = { pages: [{ id: "p1", name: "Page 1", children: ["f9"] }], nodes: { f9: { id: "f9", type: "frame", name: "Card", parent: null, children: ["i9"], style: { left: "0px", top: "0px", width: "200px", height: "200px" } }, i9: { id: "i9", type: "image", name: "Photo", parent: "f9", src: picUrl, style: { width: "40px", height: "40px" } } } };
  await fetch(`${cloudBase}/api/boards/${withPic.json.id}/doc`, { method: "PUT", headers: { Authorization: `Bearer ${aAuth.browserTok}`, "Content-Type": "application/json", Origin: cloudBase }, body: JSON.stringify({ board: picDoc }) });
  await aliceStudio.req(`/api/board?id=${withPic.json.id}`);
  const movedPic = await aliceStudio.req("/api/cloud/boards/move", { id: withPic.json.id, teamId, teamName: "Design Studio" });
  const movedSrc = movedPic.json.board?.nodes?.i9?.src as string;
  await bobStudio.req("/api/cloud/boards/open", { id: movedPic.json.board?.id, teamName: "Design Studio" });
  const bobPic = movedSrc ? await fetch(bobStudio.base + movedSrc) : null;
  check(
    /^\/api\/boards\//.test(picUrl) && movedSrc?.startsWith(`/api/assets/${teamId}/`) && bobPic?.status === 200 && (await cloudCall(`/api/boards/${withPic.json.id}`, { token: aAuth.browserTok })).status === 404,
    `a moved board's online pictures go to the team with it, and Bob sees them (${movedSrc})`,
  );

  // Live SSE sync: Alice edits -> Bob receives; MCP agent edits Alice's disk -> Bob receives; presence relays.
  const aSse = openSSE(aliceStudio.base, teamBoardId);
  const bSse = openSSE(bobStudio.base, teamBoardId);
  await Promise.all([aSse.ready, bSse.ready]);
  await waitFor(async () => aSse.events.some((e) => (e.t === "welcome" || e.t === "state") && e.status === "connected"));
  await waitFor(async () => bSse.events.some((e) => (e.t === "welcome" || e.t === "state") && e.status === "connected"));

  await aliceStudio.req("/api/board/ops", { id: teamBoardId, ops: [{ op: "set", id: "f1", name: "Pricing Card" }] });
  const bobGotOp = await waitFor(async () => bSse.events.find((e) => e.t === "ops" && e.ops?.some((o: any) => o.name === "Pricing Card")));
  const bobDisk = (await bobStudio.req(`/api/board?id=${encodeURIComponent(teamBoardId)}`)).json;
  check(Boolean(bobGotOp) && bobDisk.nodes.f1.name === "Pricing Card", "Alice's edit streams live to Bob and updates Bob's local board");

  // Simulate an external MCP agent writing directly to Alice's local board file via changeBoard(..., "agent").
  const prevOut = process.env.SCREENSHOTTER_OUTPUT_DIR;
  process.env.SCREENSHOTTER_OUTPUT_DIR = aliceStudio.lib;
  const { changeBoard } = await import("../dist/board/store.js");
  changeBoard(teamBoardId, [{ op: "set", id: "f1", style: { backgroundColor: "#22aa66" } }], "agent");
  if (prevOut === undefined) delete process.env.SCREENSHOTTER_OUTPUT_DIR;
  else process.env.SCREENSHOTTER_OUTPUT_DIR = prevOut;
  const bobGotAgent = await waitFor(async () => bSse.events.find((e) => e.t === "ops" && e.ops?.some((o: any) => o.style?.backgroundColor === "#22aa66")));
  check(Boolean(bobGotAgent) && Boolean(bobGotAgent.agent), "an MCP agent's edit on Alice's disk streams live to Bob with agent attribution");

  // Boards an agent makes through MCP stay on Alice's Mac until she opens one in the Studio; then it
  // goes online under the same id, with its picture and comments, and the agent's next edits sync.
  process.env.SCREENSHOTTER_OUTPUT_DIR = aliceStudio.lib;
  const store = await import("../dist/board/store.js");
  const agentBoard = store.createBoard("Agent directions", "agent");
  const uiBoard = store.createBoard("Agent second try", "agent");
  store.changeBoard(
    agentBoard.id,
    [
      {
        op: "add",
        page: agentBoard.pages[0].id,
        parent: null,
        ids: ["a1"],
        nodes: {
          a1: { id: "a1", type: "frame", name: "Direction A", parent: null, children: ["p1"], style: { left: "0px", top: "0px", width: "400px", height: "300px", backgroundColor: "#ffffff" } },
          p1: { id: "p1", type: "image", name: "Photo", parent: "a1", src: pngPath, style: { width: "40px", height: "40px" } },
        },
      },
    ],
    "agent",
  );
  const now = new Date().toISOString();
  writeFileSync(
    store.commentsFile(agentBoard.id),
    JSON.stringify({
      rev: 2,
      threads: [
        {
          id: "thread1",
          anchor: { page: agentBoard.pages[0].id, artboard: "a1", layer: "a1", names: { a1: "Direction A" } },
          createdAt: now,
          updatedAt: now,
          messages: [
            { id: "msg1", by: "claude", authorKind: "agent", authorName: "Claude Code", agentKey: "claude", agentKind: "claude", text: "Direction A leads with the photo.", createdAt: now },
            { id: "msg2", by: "person", text: "Make it bigger.", createdAt: now },
          ],
        },
      ],
    }),
  );
  await aliceStudio.req(`/api/board?id=${agentBoard.id}`);
  const notYet = await cloudCall(`/api/boards/${agentBoard.id}`, { token: aAuth.browserTok });
  check(notYet.status === 404, `a board an agent makes stays on Alice's Mac, even when read (${notYet.status})`);

  const online = await aliceStudio.req("/api/cloud/boards/online", { id: agentBoard.id });
  const there = await cloudCall(`/api/boards/${agentBoard.id}`, { token: aAuth.browserTok });
  const onlineSrc = there.json?.doc?.nodes?.p1?.src as string;
  const onlinePic = onlineSrc ? await fetch(cloudBase + onlineSrc, { headers: { Authorization: `Bearer ${aAuth.browserTok}` } }) : null;
  check(
    online.status === 200 && online.json.online && online.json.live?.scope === "personal" && there.status === 200 && there.json.name === "Agent directions" && onlinePic?.status === 200 && Buffer.from(await onlinePic.arrayBuffer()).equals(pngBytes),
    `opening it puts it online under the same id, with its picture (${online.status} ${there.status} ${onlineSrc})`,
  );
  const onlineComments = (await cloudCall(`/api/boards/${agentBoard.id}/comments`, { token: aAuth.browserTok })).json;
  const thread = onlineComments.threads?.find((t: any) => t.id === "thread1");
  check(
    thread?.messages?.length === 2 && thread.messages[0].authorKind === "agent" && thread.messages[0].authorName === "Claude Code" && thread.messages[1].authorKind === "user",
    "its comments go online too, the agent's still the agent's",
  );

  store.changeBoard(agentBoard.id, [{ op: "set", id: "a1", name: "Direction A, final" }], "agent");
  const synced = await waitFor(async () => {
    const r = await cloudCall(`/api/boards/${agentBoard.id}`, { token: aAuth.browserTok });
    return r.json?.doc?.nodes?.a1?.name === "Direction A, final" ? r : null;
  }).catch(() => null);
  check(Boolean(synced), "the agent's next edit on Alice's Mac reaches the server");
  const again = await aliceStudio.req("/api/cloud/boards/online", { id: agentBoard.id });
  const scratch = await aliceStudio.req("/api/cloud/boards/online", { id: "scratchpad" });
  check(again.json.online && scratch.status === 200 && scratch.json.online === false, "opening it again changes nothing; the scratchpad stays on the Mac");

  // Boards made online elsewhere (the web, another Mac) show on Home and open; deleting an online board deletes it online.
  const madeOnline = await cloudCall("/api/boards", { body: { name: "Made on the web" }, token: aAuth.browserTok });
  const neverOpened = await cloudCall("/api/boards", { body: { name: "Never opened here" }, token: aAuth.browserTok });
  const homeList = (await aliceStudio.req("/api/boards")).json as any[];
  const listed = homeList.find((b) => b.id === madeOnline.json.id);
  check(listed?.away === true && listed.name === "Made on the web" && homeList.some((b) => b.id === neverOpened.json.id), "boards made online elsewhere are listed on Home");
  const openedOnline = await aliceStudio.req(`/api/board?id=${madeOnline.json.id}`);
  const homeAfter = (await aliceStudio.req("/api/boards")).json as any[];
  check(openedOnline.status === 200 && openedOnline.json._team?.scope === "personal" && homeAfter.find((b) => b.id === madeOnline.json.id)?.away === undefined, "opening one brings it to the Mac, synced");
  await aliceStudio.req("/api/board/delete", { id: madeOnline.json.id });
  await aliceStudio.req("/api/board/delete", { id: neverOpened.json.id });
  const goneA = (await cloudCall(`/api/boards/${madeOnline.json.id}`, { token: aAuth.browserTok })).status;
  const goneB = (await cloudCall(`/api/boards/${neverOpened.json.id}`, { token: aAuth.browserTok })).status;
  const homeGone = ((await aliceStudio.req("/api/boards")).json as any[]).filter((b) => b.id === madeOnline.json.id || b.id === neverOpened.json.id);
  check(goneA === 404 && goneB === 404 && homeGone.length === 0, `deleting an online board on the Mac deletes it online too, opened or not (${goneA} ${goneB})`);
  const bobDeletes = await bobStudio.req("/api/board/delete", { id: agentBoard.id });
  check(bobDeletes.status >= 400 && (await cloudCall(`/api/boards/${agentBoard.id}`, { token: aAuth.browserTok })).status === 200, "someone else's online board can't be deleted from another Mac");
  if (prevOut === undefined) delete process.env.SCREENSHOTTER_OUTPUT_DIR;
  else process.env.SCREENSHOTTER_OUTPUT_DIR = prevOut;

  // Live cursor & selection presence over SSE.
  await aliceStudio.req("/api/cloud/live/presence", { id: teamBoardId, p: { page: pageId, cursor: { x: 240, y: 180 }, selection: ["f1"] } });
  const bobGotPresence = await waitFor(async () => bSse.events.find((e) => e.t === "presence" && e.p?.cursor?.x === 240 && e.p?.selection?.[0] === "f1"));
  check(Boolean(bobGotPresence), "Alice's live cursor and selection reach Bob immediately");

  aSse.close();
  bSse.close();

  // 4. Real browser UI check with Playwright: Teams on Home + live teammate cursor on canvas.
  browser = await chromium.launch({ headless: true });
  const pageA = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageB = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await pageA.goto(aliceStudio.base);
  await pageA.waitForSelector(".home-teams button", { timeout: 10_000 });
  const teamBtnText = await pageA.textContent(".home-teams");
  check(Boolean(teamBtnText && teamBtnText.includes("Design Studio")), "Alice's Home sidebar shows her team");
  await pageA.click('.home-teams button:has-text("Design Studio")');
  await pageA.waitForSelector(`.sp-card[data-board="${teamBoardId}"]`, { timeout: 10_000 });
  check(true, "Clicking the team on Home shows its team boards");

  // Open the team board in both browser windows.
  await pageA.click(`.sp-card[data-board="${teamBoardId}"]`);
  await pageA.waitForSelector(".bd-team-pill", { timeout: 10_000 });

  await pageB.goto(bobStudio.base);
  await pageB.waitForSelector('.home-teams button:has-text("Design Studio")', { timeout: 10_000 });
  await pageB.click('.home-teams button:has-text("Design Studio")');
  await pageB.waitForSelector(`.sp-card[data-board="${teamBoardId}"]`, { timeout: 10_000 });
  await pageB.click(`.sp-card[data-board="${teamBoardId}"]`);
  await pageB.waitForSelector(".bd-team-pill", { timeout: 10_000 });

  // Wait for both browsers to see each other's avatar in PresenceBar.
  await pageB.waitForSelector(".bd-presence-bar .bd-avatar", { timeout: 10_000 });
  check(true, "Bob's canvas shows Alice's avatar in the presence bar");

  // Alice moves her mouse over the canvas -> Bob sees Alice's live cursor!
  const canvasBox = await pageA.locator(".bd-canvas").boundingBox();
  if (canvasBox) {
    await pageA.mouse.move(canvasBox.x + 320, canvasBox.y + 260);
    await pageA.mouse.move(canvasBox.x + 380, canvasBox.y + 300);
  }
  await pageB.waitForSelector(".bd-peer-cursor .bd-cursor-name", { timeout: 10_000 });
  const cursorLabel = await pageB.textContent(".bd-peer-cursor .bd-cursor-name");
  check(Boolean(cursorLabel && /alice/i.test(cursorLabel)), `Bob sees Alice's live cursor on the canvas (${cursorLabel?.trim()})`);

  // Alice adds a text layer live -> Bob's canvas DOM renders it without reloading!
  await aliceStudio.req("/api/board/ops", {
    id: teamBoardId,
    ops: [{ op: "add", parent: "f1", ids: ["t-live"], nodes: { "t-live": { id: "t-live", type: "text", name: "Headline", parent: "f1", text: "Hello live team", style: { fontSize: "20px", color: "#111111" } } } }],
  });
  await pageB.waitForSelector('[data-bid="t-live"]', { timeout: 10_000 });
  const liveText = await pageB.textContent('[data-bid="t-live"]');
  check(liveText?.includes("Hello live team"), "Alice's live layer addition renders immediately on Bob's open canvas");

  // Clicking a board an agent made, on Home, puts it online, and the open board turns live in place.
  const pageC = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await pageC.goto(aliceStudio.base);
  await pageC.evaluate(() => localStorage.removeItem("board:last"));
  await pageC.goto(aliceStudio.base);
  await pageC.click('.home-nav button:has-text("Recents")');
  await pageC.waitForSelector(`.sp-card[data-board="${uiBoard.id}"]`, { timeout: 10_000 });
  check((await cloudCall(`/api/boards/${uiBoard.id}`, { token: aAuth.browserTok })).status === 404, "the second agent board is still only on Alice's Mac");
  await pageC.click(`.sp-card[data-board="${uiBoard.id}"]`);
  await pageC.waitForSelector(".bd-head-sub, .bd-team-pill", { timeout: 10_000 });
  const uiOnline = await waitFor(async () => ((await cloudCall(`/api/boards/${uiBoard.id}`, { token: aAuth.browserTok })).status === 200 ? true : null)).catch(() => false);
  const pill = await pageC.waitForSelector(".bd-team-pill", { timeout: 10_000 }).then((e) => e.textContent()).catch(() => null);
  check(uiOnline && Boolean(pill), `clicking it on Home puts it online, and the open board turns live (${pill?.trim()})`);

  // An outside agent's versions of an online board go to the cloud through Alice's Studio (it's
  // signed in), where her history panel reads them; so do the Studio's auto-saves. On 1 December
  // they went to the Mac only, and the panel of an online board said "No saved versions yet".
  {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
    const agent = new Client({ name: "claude-code", version: "2.1.333" });
    await agent.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [path.resolve("dist/index.js")],
        env: { ...(process.env as Record<string, string>), SCREENSHOTTER_STUDIO_FILE: path.join(aliceStudio.lib, "studio.json"), SCREENSHOTTER_NO_KEYCHAIN: "1" },
        stderr: "ignore",
      }),
    );
    const tool = async (name: string, args: Record<string, unknown>) => {
      const r: any = await agent.callTool({ name, arguments: args });
      const all = r.content.map((c: any) => c.text ?? "").join("\n");
      const t = r.content.find((c: any) => c.type === "text" && !/^(Glassine: |New from the person in Glassine)/.test(c.text))?.text ?? "";
      try {
        return { json: JSON.parse(t), text: all };
      } catch {
        return { json: null as any, text: all };
      }
    };
    const cloudVersions = async () => (await cloudCall(`/api/boards/${teamBoardId}/versions`, { token: aAuth.browserTok })).json?.versions ?? [];
    const before = (await cloudVersions()).length;
    const cp = await tool("board_edit", { board: teamBoardId, changes: [{ do: "style", ids: ["f1"], style: { borderRadius: "20px" } }, { do: "checkpoint", label: "Before cleanup", note: "Every direction so far." }] });
    let vs = await cloudVersions();
    const cpEntry = vs.find((v: any) => v.label === "Before cleanup");
    check(cp.json?.results?.some((r: any) => r.checkpoint) && Boolean(cpEntry) && vs.length === before + 1, `an agent's checkpoint of an online board is saved in the cloud, where the history panel lists it (${before} → ${vs.length})`);
    const cpDoc = cpEntry ? (await cloudCall(`/api/boards/${teamBoardId}/versions/${cpEntry.id}`, { token: aAuth.browserTok })).json : null;
    check(cpDoc?.board?.nodes?.f1?.style?.borderRadius === "20px", "it holds the edit the agent made just before it");
    await tool("board_edit", { board: teamBoardId, changes: [{ do: "style", ids: ["f1"], style: { borderRadius: "24px" } }] });
    const done = await tool("board_done", { board: teamBoardId, summary: "Rounder pricing card" });
    vs = await cloudVersions();
    check(done.text.includes("Rounder pricing card") && vs.some((v: any) => v.kind === "agent" && v.label === "Rounder pricing card" && v.agent), "board_done after an agent's changes saves a version of its work in the cloud, named by its summary");
    const listed = await tool("board_read", { board: teamBoardId, what: "versions" });
    const panel = (await aliceStudio.req(`/api/board/versions?id=${teamBoardId}`)).json;
    check(
      listed.json?.versions?.some((v: any) => v.label === "Rounder pricing card") && panel.cloud && panel.versions.some((v: any) => v.label === "Before cleanup"),
      "the agent's board_read versions and Alice's history panel both list them",
    );
    // The server restores from its saved copy, which the live room refreshes every 2 s: a restore
    // sooner than that after an edit is lost to the live copy (a server issue, not the agent's).
    await new Promise((r) => setTimeout(r, 2500));
    const restored = await tool("board_edit", { board: teamBoardId, changes: [{ do: "restore", version: cpEntry?.id }] });
    const aliceNow = (await aliceStudio.req(`/api/board?id=${teamBoardId}`)).json;
    check(restored.json?.results?.[0]?.restored === cpEntry?.id && aliceNow.nodes?.f1?.style?.borderRadius === "20px", `an agent restores a version of an online board through the Studio: the cloud and Alice's Mac go back together (${restored.text.slice(0, 200)} | ${aliceNow.nodes?.f1?.style?.borderRadius})`);
    // An agent's reply on an online board reaches the server, where the person's Studio shows it
    // (on 1 December every agent reply stayed on the Mac and the next sync wiped it).
    const asked = await aliceStudio.req("/api/board/comment", { do: "new", id: teamBoardId, anchor: { layer: "f1" }, text: "Make the pricing card calmer." });
    const askedId = asked.json?.thread?.id;
    const answered = await tool("board_comment", { board: teamBoardId, comment: askedId, reply: "Softer shadow and less padding now." });
    const onlineThread = async () => ((await cloudCall(`/api/boards/${teamBoardId}/comments`, { token: aAuth.browserTok })).json?.threads ?? []).find((t: any) => t.id === askedId);
    const there = await waitFor(async () => ((await onlineThread())?.messages?.some((m: any) => m.authorKind === "agent" && m.text === "Softer shadow and less padding now.") ? true : null)).catch(() => false);
    const inStudio = ((await aliceStudio.req(`/api/board/comments?id=${teamBoardId}`)).json?.threads ?? []).find((t: any) => t.id === askedId);
    check(
      Boolean(askedId) && !answered.text.includes("didn't reach") && there && inStudio?.messages?.some((m: any) => m.authorKind === "agent" && m.authorName && m.text === "Softer shadow and less padding now."),
      "an agent's reply on an online board reaches the server through the Studio, and Alice's Studio shows it, by the agent",
    );
    await agent.close();
    // With no Studio to ask (closed, or an older one), the agent's server uses the person's sign-in
    // kept in the Studio's library, not one in the agent's own folder.
    const noStudio = path.join(tmpRoot, "studio-gone.json");
    writeFileSync(noStudio, JSON.stringify({ folder: aliceStudio.lib, port: 9, at: new Date().toISOString() }));
    const agent2 = new Client({ name: "claude-code", version: "2.1.333" });
    await agent2.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [path.resolve("dist/index.js")],
        cwd: tmpRoot,
        env: { ...(process.env as Record<string, string>), SCREENSHOTTER_STUDIO_FILE: noStudio, SCREENSHOTTER_NO_KEYCHAIN: "1", GLASSINE_SERVER_URL: cloudBase },
        stderr: "ignore",
      }),
    );
    const r2: any = await agent2.callTool({ name: "board_comment", arguments: { board: teamBoardId, comment: askedId, reply: "Also tightened the price row." } });
    const there2 = await waitFor(async () => ((await onlineThread())?.messages?.some((m: any) => m.authorKind === "agent" && m.text === "Also tightened the price row.") ? true : null)).catch(() => false);
    check(!r2.isError && there2, "without a Studio to ask, the agent's reply still reaches the server with the sign-in in the Studio's library");
    await agent2.close();
    await aliceStudio.req("/api/board/ops", { id: teamBoardId, ops: [{ op: "set", id: "f1", style: { opacity: 0.95 } }] });
    const auto1 = (await aliceStudio.req("/api/board/versions/auto", { id: teamBoardId, idle: true })).json;
    const auto2 = (await aliceStudio.req("/api/board/versions/auto", { id: teamBoardId, idle: true })).json;
    vs = await cloudVersions();
    check(auto1.entry?.kind === "auto" && !auto2.entry && vs[0]?.kind === "auto", "the Studio's auto-save of an online board goes to the cloud too, once per state");
  }

  // The team's owner deletes the team: its boards go, online and on both Macs.
  const bobMember = (await bobStudio.req("/api/cloud/account")).json.teams?.some((t: any) => t.id === teamId);
  const bobCantDelete = await bobStudio.req("/api/cloud/teams/delete", { teamId });
  const teamDeleted = await aliceStudio.req("/api/cloud/teams/delete", { teamId });
  const teamBoardOnline = (await cloudCall(`/api/boards/${teamBoardId}`, { token: aAuth.browserTok })).status;
  const aliceStill = (await aliceStudio.req(`/api/board?id=${teamBoardId}`)).status;
  const bobTeamsAfter = (await bobStudio.req("/api/cloud/account")).json.teams?.map((t: any) => t.id) ?? [];
  check(
    bobMember && bobCantDelete.status >= 400 && teamDeleted.status === 200 && teamDeleted.json.boards >= 1 && teamBoardOnline === 404 && aliceStill >= 400 && !bobTeamsAfter.includes(teamId),
    `only the owner deletes a team; its boards go online and from her Mac, and Bob is no longer in it (${bobCantDelete.status} ${teamDeleted.status} ${teamBoardOnline} ${aliceStill})`,
  );
} finally {
  await browser?.close().catch(() => undefined);
  aliceStudio?.stop();
  bobStudio?.stop();
  await cloudServer.close().catch(() => undefined);
  pgProc.kill("SIGINT");
  setTimeout(() => rmSync(tmpRoot, { recursive: true, force: true }), 500);
}

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("All passed");
process.exit(0);
