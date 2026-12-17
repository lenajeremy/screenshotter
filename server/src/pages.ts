/**
 * Browser pages for Glassine (`glassine.thesunset.live`):
 *   - `/boards`    Web Dashboard, signed in (`/` and the rest of the website are site.ts)
 *   - `/b/:id`     Web Board Viewer (desktop + mobile, anonymous view-only or signed-in full access)
 *   - `/web/*`     Static browser assets (web.css, render.js, dashboard.js, viewer.js)
 *   - `/connect`   The dashboard's page for connecting ChatGPT and Claude (connections.ts)
 *   - `/signin`, `/consent`, `/device`, `/invite/:id`, `/privacy`
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import type pg from "pg";
import type { Auth } from "./auth.js";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { APP_NAME, mcpUrl } from "./auth.js";
import { identify } from "./connections.js";
import type { Config } from "./config.js";
import { accessForBoard, hasPaidAccess } from "./entitlements.js";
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
  "code-view.js": "text/javascript; charset=utf-8",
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
function page(title: string, body: string, script = "", mark?: string): string {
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
h1{margin:0 0 8px;text-wrap:balance;font:600 26px/1.2 -apple-system,"SF Pro Display",system-ui,sans-serif;letter-spacing:-.025em}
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
.marks{display:flex;align-items:center;margin-bottom:20px}.marks .mark{margin:0}.marks i{width:28px;height:1px;background:var(--line-2)}
.mark.app{display:grid;place-items:center;background:var(--panel);color:var(--text)}
.who{margin-bottom:20px;font-size:13px;overflow-wrap:anywhere}
button.link{display:inline;width:auto;height:auto;margin:0;padding:0;border-radius:0;background:none;box-shadow:none;color:var(--text-2);font:inherit;text-decoration:underline;text-underline-offset:2px}
.warn{margin:0 0 20px;padding:12px 14px;border-radius:10px;background:rgb(255 170 60 / .1);box-shadow:inset 0 0 0 1px rgb(255 170 60 / .28);font-size:13px;color:var(--text-2);overflow-wrap:anywhere}
.can{display:flex;flex-direction:column;gap:11px;margin:0 0 14px;padding:15px 16px;list-style:none;border-radius:12px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);font-size:13.5px;color:var(--text-2)}
.can li{display:flex;gap:10px}.can svg{flex:none;margin-top:2px;color:rgb(var(--accent-rgb))}
.show{position:relative;overflow:hidden;background:var(--show);box-shadow:inset 1px 0 0 var(--line)}
.show img{position:absolute;left:9%;top:13%;width:max(980px,118%);border-radius:12px;opacity:.72;box-shadow:0 0 0 1px var(--line-2),0 40px 100px rgb(0 0 0 / calc(.5 * var(--shade)))}
.show:after{content:"";position:absolute;inset:0 0 0 1px;background:linear-gradient(90deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 26%),linear-gradient(0deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 38%),linear-gradient(180deg,var(--show) 5%,rgb(var(--show-rgb) / 0) 28%),linear-gradient(270deg,var(--show) 0%,rgb(var(--show-rgb) / 0) 26%)}
@media (max-width:900px){.gate{grid-template-columns:minmax(0,1fr)}.show{display:none}.gate-form{padding:48px 24px}}
</style></head><body><div class="gate"><section class="gate-form"><main>${mark && MARKS[mark] ? `<div class="marks"><span class="mark app"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">${MARKS[mark]}</svg></span><i></i><a class="mark" href="/" aria-label="${esc(APP_NAME)}"></a></div>` : `<a class="mark" href="/" aria-label="${esc(APP_NAME)}"></a>`}${body}</main></section>
<section class="show" aria-hidden="true"><picture><source media="(prefers-color-scheme: light)" srcset="/assets/glassine/hero-light-1440.webp"><img src="/assets/glassine/hero-1440.webp" alt=""></picture></section></div>${script ? `<script>${script}</script>` : ""}</body></html>`;
}

/** A value written into a page's script: "</script>" in it can't end the script. */
const inScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

// Claude's and OpenAI's own marks (Simple Icons, CC0), as in the Mac app (src/studio/ui/agent-logos.js).
const MARKS: Record<string, string> = {
  claude: `<path fill="#d97757" d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/>`,
  chatgpt: `<path fill="currentColor" d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>`,
};

const api = `async function api(path, body) {
  const r = await fetch("/api/auth" + path, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || j.error_description || j.error || "Something went wrong.");
  return j;
}`;

/** What /consent's buttons do, for an app's signed request. */
const consentScript = (query: string) => `${api}
const $ = (id) => document.getElementById(id), oauth_query = ${inScript(query)};
const busy = (v) => { for (const b of [$("yes"), $("no")]) if (b) b.disabled = v; };
const answer = async (accept) => { busy(true); $("err").textContent = "";
  try { const r = await api("/oauth2/consent", { accept, oauth_query }); location.href = r.url; }
  catch (x) { $("err").textContent = /invalid_signature/.test(x.message) ? "This took too long. Go back to the app and start again." : x.message; busy(false); } };
if ($("yes")) $("yes").onclick = () => answer(true);
$("no").onclick = () => answer(false);
$("switch").onclick = async () => { await fetch("/signout", { method: "POST", credentials: "same-origin", redirect: "manual" }); location.href = "/signin?" + oauth_query; };`;

export function pageRoutes(auth: Auth, pool: pg.Pool, config: Config) {
  const app = new Hono();
  const signedIn = async (h: Headers) => (await auth.api.getSession({ headers: h }))?.user ?? null;
  const back = (url: string) => `/signin?next=${encodeURIComponent(url)}`;

  /** The sign-in request an app sent someone here with, if Better Auth signed it and it hasn't run out. */
  const signedQuery = async (url: string): Promise<{ query: string; params: URLSearchParams } | null> => {
    const all = new URL(url).searchParams;
    if (!all.get("sig")) return null;
    const signed = new Set(["sig", "ba_param", ...all.getAll("ba_param")]);
    const query = new URLSearchParams([...all].filter(([k]) => signed.has(k))).toString();
    const { secret } = await auth.$context;
    return (await verifyOAuthQueryParams(query, secret).catch(() => false)) ? { query, params: new URLSearchParams(query) } : null;
  };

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
    return c.html(appShell("Recents", "app", "dashboard.js", { appName: APP_NAME, baseUrl: config.baseUrl, mcpUrl: mcpUrl(config), marks: MARKS }));
  });

  // Connecting ChatGPT, Claude and other apps, and the ones connected: a page of the dashboard.
  app.get("/connect", async (c) => {
    if (!(await signedIn(c.req.raw.headers))) return c.redirect(back("/connect"));
    return c.html(appShell("Claude and ChatGPT", "app", "dashboard.js", { appName: APP_NAME, baseUrl: config.baseUrl, mcpUrl: mcpUrl(config), marks: MARKS, nav: "connect" }));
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
          marks: MARKS,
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
        `<h1>Privacy</h1><p>${esc(APP_NAME)} uses your name, email address and profile picture solely to sign you in, identify you in teams, and show your cursor while collaborating on boards.</p><p>Your boards and uploaded assets are stored to sync them with your team and are never sold or shared with third parties.</p><p>If you connect an app like Claude or ChatGPT, it can see your name and email address, and see and change the boards you can, until you <a href="/connect">disconnect it</a>. What it does with them is covered by its own privacy policy.</p><p class="small">Questions? Contact the workspace administrator.</p>`,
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
    // Sent here by an app that wants in (ChatGPT, Claude): signing in carries on to /consent. Someone
    // already signed in is only sent here to sign in again, so they get the form.
    const oauth = await signedQuery(c.req.url);
    if (!oauth && (await signedIn(c.req.raw.headers))) return c.redirect(next);
    const asking = oauth ? identify(oauth.params.get("redirect_uri") ?? "") : null;
    const lead = asking?.mark ? `Sign in to connect ${asking.name} to your boards.` : oauth ? `Sign in to connect an app to your boards.` : "Your team and your agents, designing on the same canvas.";
    const google = config.google ? `<button class="quiet" id="google" type="button"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button><div class="or">or</div>` : "";
    return c.html(
      page(
        "Sign in",
        `<h1 id="title">Welcome to ${esc(APP_NAME)}</h1><p id="lead">${esc(lead)}</p>
${google}<form id="email-form"><label for="email">Email</label><input id="email" type="email" autocomplete="email" required autofocus placeholder="you@company.com"><button id="send">Continue with email</button></form>
<p class="fine" id="fine">We'll email you a six-digit code. By continuing you agree to the <a href="/privacy">Privacy Policy</a>.</p>
<form id="code-form" hidden><label for="code">Code</label><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required><button id="verify">Sign in</button><button class="quiet" type="button" id="again">Use another email</button></form>
<p class="err" id="err" role="alert"></p>`,
        `${api}
const next = ${inScript(next)}, oauth = ${inScript(oauth ? { oauth_query: oauth.query } : {})}, $ = (id) => document.getElementById(id), err = (e) => ($("err").textContent = e ? e.message || e : "");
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
  try { const r = await api("/sign-in/email-otp", { email, otp: $("code").value.replace(/\\D/g, ""), ...oauth }); location.replace(r.redirect && r.url ? r.url : next); }
  catch (x) { err(x); $("verify").disabled = false; } };
$("again").onclick = () => location.reload();
${config.google ? `$("google").onclick = async () => { err(); try { const r = await api("/sign-in/social", { provider: "google", callbackURL: next, ...oauth }); location.href = r.url; } catch (x) { err(x); } };` : ""}`,
      ),
    );
  });

  // An app (ChatGPT, Claude...) asking to use someone's boards over MCP: what it may do, and yes or no.
  app.get("/consent", async (c) => {
    // Never inside another site's page, where someone could be tricked into pressing Allow.
    c.header("Content-Security-Policy", "frame-ancestors 'none'");
    c.header("X-Frame-Options", "DENY");
    const oauth = await signedQuery(c.req.url);
    const gone = () =>
      c.html(page("Start again", `<h1>This link has expired</h1><p>Go back to the app you were connecting and start again.</p><a class="button quiet" href="/boards">Go to your boards</a>`), 400);
    if (!oauth) return gone();
    const u = await signedIn(c.req.raw.headers);
    if (!u) return c.redirect(`/signin?${oauth.query}`);
    const clientId = oauth.params.get("client_id") ?? "";
    const client = await auth.api.getOAuthClientPublic({ query: { client_id: clientId }, headers: c.req.raw.headers }).catch(() => null);
    if (!client) return gone();
    const who = identify(oauth.params.get("redirect_uri") ?? "", client.client_name);
    // An app we don't know is named by its address. What it calls itself is shown as just that.
    const title = who.known ? who.name : `an app at ${who.host}`;
    const own = who.known || who.name === who.host ? "" : `<p class="warn">It calls itself “${esc(who.name)}”. ${esc(APP_NAME)} doesn't know this app, so only allow it if you trust <b>${esc(who.host)}</b>.</p>`;
    // It's part of Pro (mcp/allowance.ts): said here, before there's a connection that can't do anything.
    if (!(await hasPaidAccess(pool, u.id))) {
      const app = who.known ? who.name : "other apps";
      return c.html(
        page(
          `${APP_NAME} Pro`,
          `<h1>Working from ${esc(app)} is part of Pro</h1><p class="who">Signed in as <b>${esc(u.email)}</b>, on the Free plan. <button class="link" id="switch" type="button">Use another account</button></p>
<p>The Mac app still works with the agents on your computer, for free.</p>
<a class="button" href="/#pricing">See Pro</a><button class="quiet" id="no">Not now</button><p class="err" id="err" role="alert"></p>`,
          consentScript(oauth.query),
          who.mark,
        ),
      );
    }
    const tick = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
    return c.html(
      page(
        `Connect ${title}`,
        `<h1>Let ${esc(title)} use your boards?</h1><p class="who">Signed in as <b>${esc(u.email)}</b>. <button class="link" id="switch" type="button">Use another account</button></p>${own}
<ul class="can"><li>${tick}See your boards and your teams' boards</li><li>${tick}Make boards, and change the ones you can edit</li><li>${tick}Read and post comments</li><li>${tick}See your name and email address</li></ul>
<button id="yes">Allow</button><button class="quiet" id="no">Cancel</button><p class="err" id="err" role="alert"></p>
<p class="fine">${who.host === "this computer" ? "You'll go back to the app on this computer." : `You'll go back to ${esc(who.host)}.`} You can disconnect it any time in <a href="/connect" target="_blank">Connected apps</a>.</p>`,
        consentScript(oauth.query),
        who.mark,
      ),
    );
  });

  // Where Better Auth sends someone when an app's request can't be answered.
  app.get("/connect-error", (c) => {
    const code = (c.req.query("error") ?? "").replace(/[^a-z_]/gi, "").slice(0, 60);
    return c.html(page("Couldn't connect", `<h1>That didn't connect</h1><p>Go back to the app you were connecting and try again.</p><a class="button quiet" href="/connect">How to connect an app</a>${code ? `<p class="fine">Error: ${esc(code)}</p>` : ""}`), 400);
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
