/**
 * Browser pages for Glassine (`glassine.thesunset.live`):
 *   - `/boards`    Web Dashboard, signed in (`/` and the rest of the website are site.ts)
 *   - `/b/:id`     Web Board Viewer (desktop + mobile, anonymous view-only or signed-in full access)
 *   - `/web/*`     Static browser assets (web.css, render.js, dashboard.js, viewer.js)
 *   - `/signin`, `/device`, `/invite/:id`, `/privacy`
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import type pg from "pg";
import type { Auth } from "./auth.js";
import { APP_NAME } from "./auth.js";
import type { Config } from "./config.js";
import { accessForBoard } from "./entitlements.js";
import { measure, prefetched, visitorOf } from "./telemetry.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(here, "web");
const WEB_MIME: Record<string, string> = {
  "icon.svg": "image/svg+xml; charset=utf-8",
  "web.css": "text/css; charset=utf-8",
  "render.js": "text/javascript; charset=utf-8",
  "export.js": "text/javascript; charset=utf-8",
  "board-html.js": "text/javascript; charset=utf-8",
  "board-shader-runtime.js": "text/javascript; charset=utf-8",
  "board-effects-runtime.js": "text/javascript; charset=utf-8",
  "board-proto-player.js": "text/javascript; charset=utf-8",
  "dashboard.js": "text/javascript; charset=utf-8",
  "viewer.js": "text/javascript; charset=utf-8",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function appShell(title: string, mountId: string, script: string, bootData: Record<string, unknown> = {}): string {
  const safeJson = JSON.stringify(bootData).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
  <title>${esc(title)} · ${esc(APP_NAME)}</title>
  <link rel="icon" type="image/svg+xml" href="/web/icon.svg">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#2c2c2c" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <link rel="stylesheet" href="/web/web.css">
</head>
<body class="gl-body">
  <div id="${mountId}" class="gl-root"></div>
  <script>window.__GLASSINE__ = ${safeJson};</script>
  <script type="module" src="/web/${script}"></script>
</body>
</html>`;
}

/**
 * The small pages (sign in, the Mac's sign-in, invitations, privacy, errors), laid out as the Mac
 * app's sign-in screen (src/studio/ui/styles.css, .gate): a column on the left, the product on the
 * right, the app's colours in light or dark as the system is.
 */
function page(title: string, body: string, script = ""): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${esc(APP_NAME)}</title>
<meta name="color-scheme" content="light dark">
<link rel="icon" type="image/svg+xml" href="/web/icon.svg">
<style>
:root{--win:#1e1e1e;--panel:#2c2c2c;--panel-3:#383838;--line:rgba(255,255,255,.08);--line-2:rgba(255,255,255,.13);--text:#f5f5f5;--text-2:#cfcfcf;--text-3:#b4b4b4;--text-4:#ababab;--text-off:#6e6e6e;--lime:#d7ff3f;--lime-ink:#16190a;--focus:rgb(215 255 63 / .75);--accent-rgb:215 255 63;--danger:#ff9a9a;--show:#161616;--show-rgb:22 22 22;--shade:1;color-scheme:dark}
@media (prefers-color-scheme:light){:root{--win:#efeff1;--panel:#fff;--panel-3:#eaeaee;--line:rgba(0,0,0,.07);--line-2:rgba(0,0,0,.11);--text:#18181b;--text-2:#3f3f46;--text-3:#52525b;--text-4:#5f5f69;--text-off:#a1a1aa;--lime:#d2ff4d;--lime-ink:#0d1100;--focus:#4d7c0f;--accent-rgb:63 98 18;--danger:#c81e1e;--show:#e6e6e9;--show-rgb:230 230 233;--shade:.3;color-scheme:light}}
*{box-sizing:border-box}[hidden]{display:none!important}html,body{margin:0;height:100%}
body{background:var(--win);color:var(--text);font:12.5px/1.45 -apple-system,"SF Pro Text",Inter,system-ui,sans-serif;letter-spacing:-.003em;-webkit-font-smoothing:antialiased}
.gate{min-height:100%;display:grid;grid-template-columns:minmax(420px,560px) minmax(0,1fr)}
.gate-form{display:grid;place-items:center;padding:56px 40px}
main{width:min(360px,100%);display:flex;flex-direction:column}
.mark{width:48px;height:48px;margin-bottom:20px;border-radius:13px;background:url(/web/icon.svg) center/cover;box-shadow:0 0 0 1px var(--line-2)}
h1{margin:0 0 8px;font:600 26px/1.2 -apple-system,"SF Pro Display",system-ui,sans-serif;letter-spacing:-.025em}
p{margin:0 0 26px;font-size:14.5px;line-height:1.5;color:var(--text-3)}
p b{color:var(--text);font-weight:560}
form{display:flex;flex-direction:column;margin:0}
label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
input{width:100%;height:42px;padding:0 13px;border:0;border-radius:10px;outline:none;background:var(--panel);color:var(--text);font:14px -apple-system,"SF Pro Text",Inter,system-ui,sans-serif;box-shadow:inset 0 0 0 1px var(--line-2);transition:box-shadow .14s}
input::placeholder{color:var(--text-off)}
input:focus{box-shadow:inset 0 0 0 1px var(--focus),0 0 0 3px rgb(var(--accent-rgb) / .16)}
input.code{height:56px;text-align:center;font:600 24px ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.3em}
button,.button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:42px;margin-top:14px;padding:0 12px;border:0;border-radius:10px;background:var(--lime);color:var(--lime-ink);font:650 14px -apple-system,"SF Pro Text",Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(0,0,0,.08);transition:filter .12s,transform .08s}
button:hover,.button:hover{filter:brightness(1.04)}button:active{transform:scale(.985)}
button:disabled{background:var(--panel-3);color:var(--text-off);box-shadow:none;filter:none;cursor:default}
button.quiet,.button.quiet{background:transparent;color:var(--text-2);font-weight:500;box-shadow:inset 0 0 0 1px var(--line-2)}
button.quiet:hover,.button.quiet:hover{background:rgb(128 128 128 / .08);filter:none}
#google{margin-top:0;background:#fff;color:#18181b;font-weight:600;box-shadow:inset 0 -1px 0 rgba(0,0,0,.1),0 0 0 1px var(--line)}
#google:hover{background:#f1f1f2}
.or{display:flex;align-items:center;gap:12px;margin:14px 0;color:var(--text-4);font-size:12px}
.or:before,.or:after{content:"";flex:1;height:1px;background:var(--line-2)}
.fine{margin:22px 0 0;font-size:12px;line-height:1.5;color:var(--text-4)}
.fine a{color:var(--text-2);text-decoration:underline;text-underline-offset:2px}
.err{margin:10px 0 0;min-height:1em;font-size:12.5px;line-height:1.45;color:var(--danger)}
.big{margin:4px 0 12px;font:600 30px/1 ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.14em;color:var(--text)}
.small{font-size:12.5px}
.show{position:relative;overflow:hidden;background:var(--show);box-shadow:inset 1px 0 0 var(--line)}
.show img{position:absolute;left:9%;top:13%;width:max(980px,118%);border-radius:12px;opacity:.72;box-shadow:0 0 0 1px var(--line-2),0 40px 100px rgb(0 0 0 / calc(.5 * var(--shade)))}
.show:after{content:"";position:absolute;inset:0 0 0 1px;background:linear-gradient(90deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 26%),linear-gradient(0deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 38%),linear-gradient(180deg,var(--show) 5%,rgb(var(--show-rgb) / 0) 28%),linear-gradient(270deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 26%)}
@media (max-width:900px){.gate{grid-template-columns:minmax(0,1fr)}.show{display:none}.gate-form{padding:48px 24px}}
</style></head><body><div class="gate"><section class="gate-form"><main><a class="mark" href="/" aria-label="${esc(APP_NAME)}"></a>${body}</main></section>
<section class="show" aria-hidden="true"><picture><source media="(prefers-color-scheme: light)" srcset="/assets/glassine/hero-light-1440.webp"><img src="/assets/glassine/hero-1440.webp" alt=""></picture></section></div>${script ? `<script>${script}</script>` : ""}</body></html>`;
}

const api = `async function api(path, body) {
  const r = await fetch("/api/auth" + path, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || j.error_description || j.error || "Something went wrong.");
  return j;
}`;

export function pageRoutes(auth: Auth, pool: pg.Pool, config: Config) {
  const app = new Hono();
  const signedIn = async (h: Headers) => (await auth.api.getSession({ headers: h }))?.user ?? null;
  const back = (url: string) => `/signin?next=${encodeURIComponent(url)}`;

  // Serve browser web-app static assets with strict allowlist.
  app.get("/web/:file", (c) => {
    const file = c.req.param("file");
    const mime = WEB_MIME[file];
    if (!mime) return c.text("Not found", 404);
    try {
      const body = readFileSync(path.join(WEB_DIR, file), "utf8");
      return new Response(body, { headers: { "Content-Type": mime, "Cache-Control": "no-cache" } });
    } catch (e) {
      console.error("[web] failed to read static asset:", file, (e as Error).message);
      return c.text("Not found", 404);
    }
  });

  // Web Dashboard (`/boards`): your boards, signed in. `/` is the website (site.ts).
  app.get("/boards", async (c) => {
    if (!(await signedIn(c.req.raw.headers))) return c.redirect(back("/boards"));
    return c.html(appShell("Recents", "app", "dashboard.js", { appName: APP_NAME, baseUrl: config.baseUrl }));
  });

  // Web Board Viewer (`/b/:id` — desktop + mobile, anonymous view-only or signed-in full capabilities).
  app.get("/b/:id", async (c) => {
    const id = c.req.param("id");
    const u = await signedIn(c.req.raw.headers);
    // Each opening of a board's page, the way in and whether it opened (the viewer's own calls
    // after it aren't counted).
    const opened = (result: "ok" | "unavailable", via = "none") => {
      if (c.req.method === "GET" && !prefetched(c.req.raw.headers)) {
        measure.boardOpens.add(1, { result, via, signed_in: Boolean(u), visitor: visitorOf(c.req.raw.headers) });
      }
    };
    try {
      const access = await accessForBoard(pool, u?.id ?? null, id);
      opened("ok", access.via);
      return c.html(
        appShell(access.board.name || "Board", "app", "viewer.js", {
          appName: APP_NAME,
          baseUrl: config.baseUrl,
          boardId: access.board.id,
          signedIn: Boolean(u),
        }),
      );
    } catch (e: any) {
      const status = typeof e?.status === "number" ? e.status : 404;
      opened("unavailable");
      if (!u) {
        return c.html(
          page(
            "Sign in to view",
            `<h1>This board is private</h1><p>Sign in to your ${esc(APP_NAME)} account to open it if you've been invited.</p><a class="button" href="${esc(back(`/b/${id}`))}">Sign in</a>`,
          ),
          status as 401 | 403 | 404,
        );
      }
      return c.html(
        page(
          "Board not found",
          `<h1>Couldn't open this board</h1><p>${esc(e?.message || "This link may have been turned off or removed.")}</p><a class="button quiet" href="/boards">Back to your boards</a>`,
        ),
        status as 403 | 404,
      );
    }
  });

  app.get("/privacy", (c) =>
    c.html(
      page(
        "Privacy",
        `<h1>Privacy</h1><p>${esc(APP_NAME)} uses your name, email address and profile picture solely to sign you in, identify you in teams, and show your cursor while collaborating on boards.</p><p>Your boards and uploaded assets are stored to sync them with your team and are never sold or shared with third parties.</p><p class="small">Questions? Contact the workspace administrator.</p>`,
      ),
    ),
  );

  app.post("/signout", async (c) => {
    const r = await auth.api.signOut({ headers: c.req.raw.headers, asResponse: true });
    const out = c.redirect("/");
    for (const ck of r.headers.getSetCookie()) out.headers.append("Set-Cookie", ck);
    return out;
  });

  // Sign in: an email, then the code sent to it; or Google.
  app.get("/signin", async (c) => {
    const asked = c.req.query("next") ?? "/boards";
    const next = asked.startsWith("/") && !asked.startsWith("//") ? asked : "/boards";
    if (await signedIn(c.req.raw.headers)) return c.redirect(next);
    const google = config.google ? `<button class="quiet" id="google" type="button"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button><div class="or">or</div>` : "";
    return c.html(
      page(
        "Sign in",
        `<h1 id="title">Welcome to ${esc(APP_NAME)}</h1><p id="lead">Your team and your agents, designing on the same canvas.</p>
${google}<form id="email-form"><label for="email">Email</label><input id="email" type="email" autocomplete="email" required autofocus placeholder="you@company.com"><button id="send">Continue with email</button></form>
<p class="fine" id="fine">We'll email you a six-digit code. By continuing you agree to the <a href="/privacy">Privacy Policy</a>.</p>
<form id="code-form" hidden><label for="code">Code</label><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required><button id="verify">Sign in</button><button class="quiet" type="button" id="again">Use another email</button></form>
<p class="err" id="err" role="alert"></p>`,
        `${api}
const next = ${JSON.stringify(next)}, $ = (id) => document.getElementById(id), err = (e) => ($("err").textContent = e ? e.message || e : "");
let email = "";
// As in the app: ready once there's an email to send to.
const ready = () => ($("send").disabled = !/\\S+@\\S+\\.\\S+/.test($("email").value));
$("email").oninput = ready; ready();
$("email-form").onsubmit = async (e) => { e.preventDefault(); err(); $("send").disabled = true;
  try { email = $("email").value.trim(); await api("/email-otp/send-verification-otp", { email, type: "sign-in" });
    $("email-form").hidden = true; $("fine").hidden = true; $("code-form").hidden = false; ${config.google ? `$("google").hidden = true; document.querySelector(".or").hidden = true;` : ""}
    $("title").textContent = "Check your email"; $("lead").textContent = "Type the 6-digit code we sent to " + email + "."; $("code").focus();
  } catch (x) { err(x); } finally { ready(); } };
$("code-form").onsubmit = async (e) => { e.preventDefault(); err(); $("verify").disabled = true;
  try { await api("/sign-in/email-otp", { email, otp: $("code").value.replace(/\\D/g, "") }); location.replace(next); }
  catch (x) { err(x); $("verify").disabled = false; } };
$("again").onclick = () => location.reload();
${config.google ? `$("google").onclick = async () => { err(); try { const r = await api("/sign-in/social", { provider: "google", callbackURL: next }); location.href = r.url; } catch (x) { err(x); } };` : ""}`,
      ),
    );
  });

  // The Mac app's sign-in: the code it shows, approved here.
  app.get("/device", async (c) => {
    const code = (c.req.query("user_code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!(await signedIn(c.req.raw.headers))) return c.redirect(back(`/device${code ? `?user_code=${code}` : ""}`));
    const shown = code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
    return c.html(
      page(
        "Sign in on your Mac",
        code
          ? `<div id="ask"><h1>Sign in ${esc(APP_NAME)} on your Mac?</h1><p>Check this is the code the app shows:</p><p class="big">${esc(shown)}</p><button id="yes">Sign in on this Mac</button><button class="quiet" id="no">That isn't my code</button></div><div id="done" class="done" hidden><h1 id="done-title"></h1><p id="done-text"></p></div><p class="err" id="err" role="alert"></p>`
          : `<h1>Sign in on your Mac</h1><p>Type the code ${esc(APP_NAME)} shows.</p><form method="get"><input name="user_code" class="code" required autofocus maxlength="9"><button>Continue</button></form>`,
        code
          ? `${api}
const $ = (id) => document.getElementById(id), code = ${JSON.stringify(code)};
const finish = (t, x) => { $("ask").hidden = true; $("done").hidden = false; $("done-title").textContent = t; $("done-text").textContent = x; };
// The code is claimed by this signed-in browser first; only then can it be approved.
$("yes").disabled = $("no").disabled = true;
api("/device?user_code=" + encodeURIComponent(code)).then(() => { $("yes").disabled = $("no").disabled = false; }).catch((x) => { $("ask").hidden = true; $("err").textContent = "That code didn't work: it may have expired. Start again from the app."; });
$("yes").onclick = async () => { try { await api("/device/approve", { userCode: code }); finish("You're signed in", "Go back to ${esc(APP_NAME)}: it has signed in. You can close this tab."); } catch (x) { $("err").textContent = x.message; } };
$("no").onclick = async () => { try { await api("/device/deny", { userCode: code }); } catch {} finish("Not signed in", "Nothing was signed in. You can close this tab."); };`
          : "",
      ),
    );
  });

  // Joining a team from an invitation.
  app.get("/invite/:id", async (c) => {
    const id = c.req.param("id");
    const u = await signedIn(c.req.raw.headers);
    if (!u) return c.redirect(back(`/invite/${encodeURIComponent(id)}`));
    return c.html(
      page(
        "Join a team",
        `<div id="ask"><h1 id="title">Join the team</h1><p id="lead">Loading the invitation…</p><button id="yes" disabled>Join the team</button></div><div id="done" class="done" hidden><h1>You're in</h1><p id="done-text"></p></div><p class="err" id="err" role="alert"></p>`,
        `${api}
const $ = (id) => document.getElementById(id), id = ${JSON.stringify(id)}, me = ${JSON.stringify(u.email)};
api("/organization/get-invitation?id=" + encodeURIComponent(id)).then((inv) => {
  $("title").textContent = "Join " + inv.organizationName;
  $("lead").textContent = (inv.inviterEmail ? inv.inviterEmail + " invited you" : "You're invited") + " to design with the " + inv.organizationName + " team on ${esc(APP_NAME)}.";
  $("yes").disabled = false;
  $("yes").onclick = async () => { try { await api("/organization/accept-invitation", { invitationId: id }); $("ask").hidden = true; $("done").hidden = false; $("done-text").textContent = "Open ${esc(APP_NAME)} on your Mac: the team's boards are there."; } catch (x) { $("err").textContent = x.message; } };
}).catch(() => { $("lead").textContent = "This invitation isn't for " + me + ", or it has expired. Ask for a new one."; $("yes").hidden = true; });`,
      ),
    );
  });

  return app;
}
