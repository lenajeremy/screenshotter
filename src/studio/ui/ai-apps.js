// Claude and ChatGPT: using your online boards from Claude, ChatGPT or any app that takes a remote
// MCP server. How to connect on the left; the apps connected and this month's tool calls on the
// right. The web dashboard has the same page (/connect, server/src/web/dashboard.js).
import { useEffect, useRef, useState } from "preact/hooks";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { AgentLogo } from "./agent-logos.js";
import { closeBoard } from "./board-state.js";
import { openExternal } from "./cloud.js";
import { S, api, fail, set, useStore, when } from "./store.js";
import { THIS_COMPUTER } from "./platform.js";

/** Show the page, from wherever you are. */
export function openConnect() {
  if (S.boardId) closeBoard();
  set({ homeView: "connect", modal: null });
}

async function load() {
  try {
    const { connections, allowance } = await api("/api/cloud/connections");
    set({ aiApps: { connections, allowance, failed: false } });
  } catch {
    set({ aiApps: { ...S.aiApps, failed: true } });
  }
}

/** An app's own mark, or a plug for one we don't know. */
const Mark = ({ id, s }) => (id === "claude" ? html`<${AgentLogo} id="claude" s=${s} />` : id === "chatgpt" ? html`<${AgentLogo} id="codex" s=${s} />` : html`<${Icon} n="plug" s=${s} />`);

/** How to add the server's address to each app, in the words on that app's own buttons. The first step has the address under it. */
const APPS = [
  {
    id: "claude",
    label: "Claude",
    opens: "https://claude.ai/customize/connectors",
    steps: () => [
      "Copy the server address, and open Connectors in Claude.",
      html`Choose <b>Add</b>, then <b>Add custom connector</b>.`,
      html`Paste the address, choose <b>Continue</b>, then <b>Add</b>.`,
      html`Choose <b>Connect</b>, sign in to Glassine and allow it.`,
    ],
    note: () => "It then works in Claude on the web, on your computer and on your phone. On a Team or Enterprise plan, an owner has to add it for everyone first.",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    opens: "https://chatgpt.com/plugins",
    steps: () => [
      "Copy the server address, and open Plugins in ChatGPT.",
      html`Choose <b>+</b>, then <b>Add custom MCP server</b>.`,
      html`Name it Glassine, paste the address as the <b>Server URL</b> and pick <b>OAuth</b>.`,
      html`Choose <b>I understand and want to continue</b>, then <b>Create as a plugin</b>.`,
      html`Install it, sign in to Glassine and allow it. In a chat, type <b>@</b> and pick Glassine.`,
    ],
    note: () => "ChatGPT supports servers you add yourself on the web. They may not show up in its phone app.",
  },
  {
    id: "other",
    label: "Other",
    steps: () => ["Copy the server address, and add it to your app as a remote MCP server.", "Sign in to Glassine when it asks, and allow it."],
    note: () => html`Connect agents on ${THIS_COMPUTER}, like Claude Code, from <button class="cn-link" onClick=${() => set({ modal: { kind: "settings", tab: "agents" } })}>Settings</button> instead. They can then use files on ${THIS_COMPUTER} too.`,
  },
];

const KEY = "home:connect";
const n = (x) => x.toLocaleString("en-US");

/** The server's address, with one button that copies it and opens the app's page to paste it in. */
function Address({ url, app }) {
  const [copied, setCopied] = useState(false);
  const code = useRef();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      getSelection().selectAllChildren(code.current);
    }
  };
  const go = async () => {
    await copy();
    if (app.opens) openExternal(app.opens);
  };
  return html`<div class="cn-address">
    <div class="cn-url">
      <code ref=${code}>${url}</code>
      <button class="cn-copy" title=${copied ? "Copied" : "Copy"} aria-label="Copy the server address" onClick=${copy}><${Icon} n=${copied ? "check" : "copy"} s=${13} w=${copied ? 2 : 1.7} /></button>
    </div>
    <button class="btn primary" onClick=${go}>${app.opens ? `Copy and open ${app.label}` : "Copy address"}</button>
  </div>`;
}

function Connected({ list }) {
  const [busy, setBusy] = useState("");
  const disconnect = async (a) => {
    setBusy(a.id);
    try {
      await api("/api/cloud/connections/disconnect", { id: a.id });
    } catch (e) {
      fail(e, `Couldn't disconnect ${a.name}`);
    }
    await load();
    setBusy("");
  };
  return html`<section>
    <h2>Connected</h2>
    <div class="cn-card">
      ${list.length
        ? list.map(
            (a) => html`<div class="cn-row" key=${a.id}>
              <span class="cn-mark"><${Mark} id=${a.mark} s=${18} /></span>
              <div><b>${a.name}</b><span>${[a.known ? null : a.host, a.lastUsed ? `Last used ${when(a.lastUsed)}` : `Connected ${when(a.since)}`].filter(Boolean).join(" · ")}</span></div>
              <button class="btn sm" aria-label=${`Disconnect ${a.name}`} disabled=${busy === a.id} onClick=${() => disconnect(a)}>Disconnect</button>
            </div>`,
          )
        : html`<div class="cn-row">
            <span class="cn-mark none"><${Icon} n="plug" s=${17} w=${1.6} /></span>
            <div><b>No apps yet</b><span>An app shows up here as soon as you allow it.</span></div>
          </div>`}
    </div>
  </section>`;
}

function ThisMonth({ a }) {
  const resets = new Date(a.resetsAt).toLocaleDateString(undefined, { day: "numeric", month: "long", timeZone: "UTC" });
  return html`<section>
    <h2>This month</h2>
    <div class="cn-card cn-use">
      <div class="cn-use-top"><b>${n(a.used)} of ${n(a.limit)} tool calls</b><span>${a.used < a.limit ? "" : "All used. "}Starts again on ${resets}</span></div>
      <div class="cn-bar" role="meter" aria-label="Tool calls used this month" aria-valuemin="0" aria-valuemax=${a.limit} aria-valuenow=${a.used}><i style=${{ width: `${Math.min(100, (a.used / a.limit) * 100)}%` }}></i></div>
      <p>Each time an app reads, changes or draws a board counts as one.</p>
    </div>
  </section>`;
}

/** Nothing known yet: on its way, or it couldn't be reached. */
function Unknown({ failed }) {
  const offline = !navigator.onLine || S.cloud?.offline;
  return html`<section>
    <h2>Connected</h2>
    <div class="cn-card">
      ${failed
        ? html`<div class="cn-row cn-failed">
            <div><b>${offline ? "You're offline" : "Couldn't load your apps"}</b><span>${offline ? "Your connected apps show up once you're back online." : "Glassine's server didn't answer."}</span></div>
            <button class="btn sm" onClick=${load}>Try again</button>
          </div>`
        : html`<div class="cn-row cn-wait"><span class="spinner"></span></div>`}
    </div>
  </section>`;
}

export function ConnectAiApp() {
  const s = useStore();
  const { connections, allowance, failed } = s.aiApps ?? {};
  const [pick, setPick] = useState(() => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  });
  const choose = (id) => {
    setPick(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {}
  };
  // Someone who went off to connect an app comes back to see it listed.
  useEffect(() => {
    load();
    addEventListener("focus", load);
    return () => removeEventListener("focus", load);
  }, []);
  const app = APPS.find((a) => a.id === pick) ?? APPS[0];
  const lead = html`<p class="cn-lead">Make and edit your boards from Claude or ChatGPT, wherever you are. ${THIS_COMPUTER.replace(/^t/, "T")} can be off.</p>`;
  // Part of Pro: someone on Free sees what it is and where the plans are, not steps that end in a no.
  const included = allowance ? allowance.included : s.cloud?.user?.effectivePlan !== "free";
  if (!included)
    return html`<div class="cn">
      ${lead}
      <div class="cn-pro">
        <div class="cn-marks"><span class="cn-mark"><${Mark} id="claude" s=${24} /></span><span class="cn-mark"><${Mark} id="chatgpt" s=${24} /></span></div>
        <b>Connecting Claude and ChatGPT is part of Pro</b>
        <p>${allowance ? `You get ${n(allowance.limit)} tool calls a month. ` : ""}Agents on ${THIS_COMPUTER}, like Claude Code, stay free.</p>
        <button class="btn primary sm" onClick=${() => set({ modal: { kind: "upgrade", plan: "pro" } })}>See Pro</button>
        ${connections?.length > 0 && html`<${Connected} list=${connections} />`}
      </div>
    </div>`;
  const [first, ...rest] = app.steps();
  return html`<div class="cn">
    ${lead}
    <div class="cn-cols">
      <section>
        <h2>How to connect</h2>
        <div class="cn-card">
          <div class="cn-tabs" role="tablist" aria-label="App">
            ${APPS.map((a) => html`<button key=${a.id} role="tab" aria-selected=${a === app} class=${a === app ? "on" : ""} onClick=${() => choose(a.id)}><${Mark} id=${a.id} s=${14} />${a.label}</button>`)}
          </div>
          <ol class="cn-steps" key=${app.id}>
            <li><div>${first}<${Address} url=${`${s.cloud?.serverUrl || "https://glassine.thesunset.live"}/mcp`} app=${app} /></div></li>
            ${rest.map((step) => html`<li><div>${step}</div></li>`)}
          </ol>
          <p class="cn-note">${app.note()}</p>
        </div>
      </section>
      <div class="cn-side">
        ${connections ? html`<${Connected} list=${connections} />` : html`<${Unknown} failed=${failed} />`}
        ${allowance && html`<${ThisMonth} a=${allowance} />`}
      </div>
    </div>
  </div>`;
}
