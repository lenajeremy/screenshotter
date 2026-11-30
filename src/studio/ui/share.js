// Share popover: matches `14 · Share Popover (Pro, Free & Team)` & `7 · Share`.
// Works for Personal online-first boards (Free & Pro) AND Team boards with default-closed link toggles.
import { useEffect, useState } from "preact/hooks";
import { Popover, Switch, html } from "./controls.js";
import { Icon } from "./icons.js";
import { Avatar, TeamMark } from "./avatars.js";
import { B } from "./board-state.js";
import { openVersionHistory } from "./board-versions.js";
import { api, fail, set, toast, useStore } from "./store.js";
import { THIS_COMPUTER } from "./platform.js";

export function SharePopover({ anchor, onClose }) {
  const s = useStore();
  const me = s.cloud?.user;
  const [info, setInfo] = useState(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [err, setErr] = useState("");

  const load = () => {
    if (!B.id) return;
    api(`/api/cloud/boards/share-info?id=${encodeURIComponent(B.id)}`)
      .then(setInfo)
      .catch(() => setInfo({ synced: false }));
  };

  useEffect(() => {
    load();
  }, [B.id, B.live?.teamId]);

  const isTeam = Boolean(info?.teamId ?? B.live?.teamId);
  const share = info?.share ?? { linkEnabled: false, allowComments: false, allowInspect: false, allowExport: false };
  const ownerHasPro = Boolean(info?.access?.ownerHasPro || isTeam || me?.effectivePlan === "pro" || me?.effectivePlan === "team");
  const canManage = info?.access?.canManageShare !== false;
  const go = (modal) => (onClose(), set({ modal }));

  const copyLink = async () => {
    const url = info?.shareUrl;
    if (!url) return;
    // If owner clicks Copy link on a personal board with link off, turn view link on so the link works right away.
    if (!share.linkEnabled && !isTeam && canManage) {
      await patchShare({ linkEnabled: true }, true);
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ kind: "ok", icon: "link", title: "Link copied", text: url.replace(/^https?:\/\//, "") });
    } catch {
      toast({ kind: "info", title: "Share link", text: url });
    }
  };

  const patchShare = async (patch, silent = false) => {
    if (toggling || !B.id) return;
    setToggling(true);
    setErr("");
    try {
      const res = await api("/api/cloud/boards/share", { id: B.id, ...patch });
      setInfo((cur) => (cur ? { ...cur, share: res.share } : cur));
    } catch (x) {
      if (!silent) setErr(x.message || "Couldn't update share settings.");
    } finally {
      setToggling(false);
    }
  };

  const invite = async (e) => {
    e?.preventDefault();
    const target = email.trim();
    if (!target || busy) return;
    setBusy(true);
    setErr("");
    try {
      if (isTeam) {
        await api("/api/cloud/teams/invite", { teamId: info.teamId, email: target, role: "member" });
      } else {
        await api("/api/cloud/boards/collaborators/invite", { id: B.id, email: target });
      }
      toast({ kind: "ok", title: "Invitation sent", text: target });
      setEmail("");
      load();
    } catch (x) {
      setErr(x.message || "Couldn't send the invitation.");
    } finally {
      setBusy(false);
    }
  };

  const removeCollaborator = async (target) => {
    try {
      await api("/api/cloud/boards/collaborators/remove", { id: B.id, target });
      load();
    } catch (x) {
      fail(x, "Couldn't remove collaborator");
    }
  };

  const openUpgradePro = () => go({ kind: "upgrade", plan: "pro" });

  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${388} align="end" class="share-pop">
    <div class="share">
      <div class="share-head">
        <b class="ellipsis">Share “${B.board?.name}”</b>
        ${info?.synced &&
        html`<button class="share-copy" onClick=${copyLink} title="Copy link to open in any browser">
          <${Icon} n="link" s=${12} /><span>Copy link</span>
        </button>`}
      </div>

      ${info === null
        ? html`<div class="share-solo"><span class="spinner"></span><span style="margin-left:8px;color:var(--text-3)">Loading share settings…</span></div>`
        : !info.synced
          ? html`<div class="share-solo">
                <i><${Icon} n="lock" s=${16} /></i>
                <div class="grow">
                  <b>Only on ${THIS_COMPUTER}</b>
                  <span>${s.cloud?.signedIn ? "Move or sync this board online to share a link." : "Sign in to sync boards online and share them with anyone."}</span>
                </div>
              </div>
              <div class="share-foot">
                ${!s.cloud?.signedIn
                  ? html`<button class="btn primary sm" onClick=${() => go({ kind: "signIn" })}>Sign in</button>`
                  : s.cloud?.teams?.length
                    ? html`<button class="btn primary sm" onClick=${() => go({ kind: "moveToTeam", boardId: B.id, boardName: B.board?.name })}>Move to a team</button>`
                    : html`<button class="btn primary sm" onClick=${() => go({ kind: "upgrade", plan: "team" })}>Start a team</button>`}
              </div>`
          : html`
              ${(isTeam || ownerHasPro) && canManage &&
              html`<form class="share-invite" onSubmit=${invite}>
                <input class="input" type="email" placeholder=${isTeam ? `Invite to ${info.teamName || "team"}` : "Invite by email"} value=${email} autoFocus spellcheck=${false}
                  onInput=${(e) => (setEmail(e.target.value), setErr(""))} onKeyDown=${(e) => e.stopPropagation()} />
                <button class="btn primary sm" type="submit" disabled=${busy || !email.trim()}>${busy ? html`<span class="spinner"></span>` : "Invite"}</button>
              </form>`}
              ${err && html`<p class="share-err" role="alert">${err}</p>`}

              <div class="share-list">
                <p>Who can open this</p>

                ${isTeam
                  ? html`
                      <div class="share-row">
                        <${TeamMark} team=${{ id: info.teamId, name: info.teamName }} cls="gate-team sm" />
                        <div class="grow"><b>Everyone at ${info.teamName || "the team"}</b><span>${info.teamMembers?.length ?? 0} ${(info.teamMembers?.length ?? 0) === 1 ? "person" : "people"}</span></div>
                        <em>Can edit</em>
                      </div>
                      ${(info.teamMembers ?? []).slice(0, 4).map((m) => html`<div class="share-row" key=${m.id}>
                        <${Avatar} user=${m.user} />
                        <div class="grow"><b>${m.user?.name || m.user?.email}${m.user?.email === me?.email && html`<small> (you)</small>`}</b><span>${m.user?.email}</span></div>
                        <em>${m.role === "owner" ? "Owner" : m.role === "admin" ? "Admin" : "Can edit"}</em>
                      </div>`)}
                      ${(info.teamInvitations ?? []).slice(0, 2).map((i) => html`<div class="share-row" key=${i.id}>
                        <span class="cloud-av dim"><${Icon} n="link" s=${13} /></span>
                        <div class="grow"><b>${i.email}</b><span>Invited</span></div>
                        <em>Pending</em>
                      </div>`)}
                    `
                  : html`
                      <div class="share-row">
                        <${Avatar} user=${{ id: info.ownerId || me?.id, name: info.ownerName || me?.name, email: me?.email, image: info.ownerImage || me?.image }} />
                        <div class="grow"><b>${info.ownerName || me?.name || me?.email}${(!info.ownerId || info.ownerId === me?.id) && html`<small> (you)</small>`}</b><span>${me?.email || ""}</span></div>
                        <em>Owner</em>
                      </div>
                      ${(info.collaborators ?? []).map((c) => html`<div class="share-row" key=${c.userId}>
                        <${Avatar} user=${c.user} />
                        <div class="grow"><b>${c.user?.name || c.user?.email}</b><span>${c.user?.email}${c.hasPaidAccess ? " · Pro" : " · Needs Pro to edit"}</span></div>
                        <em>${c.hasPaidAccess ? "Can edit" : "View only"}</em>
                        ${canManage && html`<button class="icon-btn xs share-rm" title="Remove access" onClick=${() => removeCollaborator(c.userId)}><${Icon} n="x" s=${12} /></button>`}
                      </div>`)}
                      ${(info.invitations ?? []).map((i) => html`<div class="share-row" key=${i.id}>
                        <span class="cloud-av dim"><${Icon} n="link" s=${13} /></span>
                        <div class="grow"><b>${i.email}</b><span>Invited</span></div>
                        <em>Pending</em>
                        ${canManage && html`<button class="icon-btn xs share-rm" title="Cancel invite" onClick=${() => removeCollaborator(i.id)}><${Icon} n="x" s=${12} /></button>`}
                      </div>`)}
                    `}

                <div class="share-link-sep"></div>

                <!-- Anyone with the link (default-closed) -->
                <div class="share-row">
                  <span class="share-globe ${share.linkEnabled ? "on" : ""}"><${Icon} n=${share.linkEnabled ? "globe" : "lock"} s=${13} /></span>
                  <div class="grow">
                    <b>Anyone with the link</b>
                    <span>${share.linkEnabled ? (ownerHasPro ? "View in any browser" : "View only") : isTeam ? "Off · team members only" : "Off · private"}</span>
                  </div>
                  ${canManage
                    ? html`<button class="share-link-state ${share.linkEnabled ? "on" : ""}" disabled=${toggling} onClick=${() => patchShare({ linkEnabled: !share.linkEnabled })}>${share.linkEnabled ? "On" : "Off"}</button>`
                    : html`<em>${share.linkEnabled ? "On" : "Off"}</em>`}
                </div>

                ${share.linkEnabled &&
                html`<div class="share-caps">
                  ${ownerHasPro
                    ? html`
                        <div class="share-cap"><span>Allow comments</span><${Switch} checked=${share.allowComments} disabled=${!canManage || toggling} onChange=${(v) => patchShare({ allowComments: v })} /></div>
                        <div class="share-cap"><span>Inspect & copy code</span><${Switch} checked=${share.allowInspect} disabled=${!canManage || toggling} onChange=${(v) => patchShare({ allowInspect: v })} /></div>
                        <div class="share-cap"><span>Allow export</span><${Switch} checked=${share.allowExport} disabled=${!canManage || toggling} onChange=${(v) => patchShare({ allowExport: v })} /></div>
                      `
                    : html`
                        <button class="share-cap locked" onClick=${openUpgradePro}><span>Allow comments</span><em>Pro</em></button>
                        <button class="share-cap locked" onClick=${openUpgradePro}><span>Inspect & copy code</span><em>Pro</em></button>
                        <button class="share-cap locked" onClick=${openUpgradePro}><span>Allow export</span><em>Pro</em></button>
                        <button class="share-cap locked" onClick=${openUpgradePro}><span>Invite co-editors</span><em>Pro</em></button>
                      `}
                </div>`}
              </div>

              <div class="share-foot">
                ${!ownerHasPro && !isTeam
                  ? html`<span class="share-foot-hint">Comments & inspect from $15/mo</span>
                      <button class="share-foot-cta" onClick=${openUpgradePro}>Upgrade →</button>`
                  : isTeam
                    ? html`<button onClick=${() => go({ kind: "teamMembers", teamId: info.teamId })}><${Icon} n="users" s=${13} />Manage team</button>
                        <span class="share-foot-hint">Saved to ${info.teamName || "team"}</span>`
                    : html`<button onClick=${() => { onClose(); openVersionHistory(); }}><${Icon} n="history" s=${13} />Published versions${info.publishedVersionCount ? ` (${info.publishedVersionCount})` : ""}</button>
                        <span class="share-foot-hint">Online</span>`}
              </div>
            `}
    </div>
  <//>`;
}
