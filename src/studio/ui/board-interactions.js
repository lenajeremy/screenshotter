// Interactions Inspector section & canvas prototype flow connectors (Level 2 — no arbitrary JS).
import { useEffect, useRef, useState } from "preact/hooks";
import {
  INTERACTION_ACTIONS,
  INTERACTION_TRANSITIONS,
  INTERACTION_TRIGGERS,
  OVERLAY_POSITIONS,
  TOGGLE_MODES,
  cleanInteractions,
  componentSetOf,
  defaultInteraction,
  instanceRootOf,
  interactionsIndexOf,
  isSafeInteractionUrl,
  rootOf,
  subtree,
  variantPropertiesOf,
  variantPropsOf,
  variantsOf,
} from "./board-core.js";
import { B, CANVAS_ONLY, currentPage, node, select, useBoard } from "./board-state.js";
import { elOf } from "./board-canvas.js";
import { Dropdown, Num, Popover, Section, Seg, Slider, Switch, html } from "./controls.js";
import { Icon } from "./icons.js";

const frameEl = (id) => elOf(id);

const TRIGGER_SHORT = Object.fromEntries(INTERACTION_TRIGGERS.map((t) => [t.value, t.short]));
const TRIGGER_ICON = { click: "pointer", hover: "bolt", press: "hand", enter: "history" };
const TRANSITION_LABEL = Object.fromEntries(INTERACTION_TRANSITIONS.map((t) => [t.value, t.label]));
const POSITION_LABEL = Object.fromEntries(OVERLAY_POSITIONS.map((p) => [p.value, p.label]));

/** Find the component variant/master id governing `id` (either via enclosing instance or enclosing variant). */
function governingComponentOf(board, id) {
  if (!board?.nodes?.[id]) return null;
  const inst = instanceRootOf(board, id);
  if (inst && board.nodes[inst]?.instanceOf) {
    return { kind: "instance", ownerId: inst, compId: board.nodes[inst].instanceOf };
  }
  let cur = id;
  let guard = 0;
  while (cur && guard++ < 64) {
    const n = board.nodes[cur];
    if (!n) break;
    if (n.isComponent) return { kind: "component", ownerId: cur, compId: cur };
    cur = n.parent;
  }
  return null;
}

/** Collect all playable screens across the board (current page first). */
function screenOptions(board, activePageId, curRootId) {
  if (!board?.pages) return [];
  const multi = board.pages.length > 1;
  const pages = [...board.pages].sort((a, b) => (a.id === activePageId ? -1 : b.id === activePageId ? 1 : 0));
  const out = [];
  for (const p of pages) {
    for (const cid of p.children ?? []) {
      const n = board.nodes[cid];
      if (!n || n.isComponentSet) continue;
      out.push({
        value: cid,
        label: n.name || "Untitled",
        ...(cid === curRootId ? { hint: "Current" } : {}),
        ...(multi ? { group: p.name || "Page" } : {}),
      });
    }
  }
  return out;
}

/** Collect layers inside `rootId` with subtle depth indentation. */
function layerOptions(board, rootId, selfId) {
  if (!board?.nodes?.[rootId]) return [];
  const out = [];
  const walk = (id, depth) => {
    const n = board.nodes[id];
    if (!n || n.type === "vector") return;
    if (depth > 0) {
      const pad = depth > 1 ? `${"· ".repeat(Math.min(depth - 1, 5))}` : "";
      const hint = id === selfId ? "This layer" : n.hidden ? "Hidden" : undefined;
      out.push({ value: id, label: `${pad}${n.name || n.type}`, ...(hint ? { hint } : {}) });
    }
    for (const cid of n.children ?? []) walk(cid, depth + 1);
  };
  walk(rootId, 0);
  return out;
}

/** Fast short-circuit check for whether any multi-variant component target exists in `rootId`. */
function hasVariantTarget(board, rootId, id) {
  const gov = governingComponentOf(board, id);
  if (gov) {
    const setId = componentSetOf(board, gov.compId);
    if (setId && variantsOf(board, setId).length > 1) return true;
  }
  if (!board?.nodes?.[rootId]) return false;
  const stack = [rootId];
  while (stack.length) {
    const nid = stack.pop();
    const n = board.nodes[nid];
    if (!n) continue;
    if (n.instanceOf && !(gov?.kind === "instance" && gov.ownerId === nid)) {
      const setId = componentSetOf(board, n.instanceOf);
      if (setId && variantsOf(board, setId).length >= 2) return true;
    }
    const ch = n.children;
    if (ch) for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
  }
  return false;
}

/** Collect component instances with multiple variants inside `rootId`. */
function variantTargetOptions(board, rootId, id) {
  const out = [];
  const gov = governingComponentOf(board, id);
  if (gov) {
    const setId = componentSetOf(board, gov.compId);
    if (setId && variantsOf(board, setId).length > 1) {
      out.push({
        value: "",
        label: gov.kind === "component" ? "This component" : board.nodes[gov.ownerId]?.name || "This copy",
        hint: gov.kind === "component" ? "Each copy" : "This copy",
      });
    }
  }
  if (board?.nodes?.[rootId]) {
    for (const nid of subtree(board, rootId)) {
      const n = board.nodes[nid];
      if (!n?.instanceOf) continue;
      if (gov?.kind === "instance" && gov.ownerId === nid) continue;
      const setId = componentSetOf(board, n.instanceOf);
      if (!setId || variantsOf(board, setId).length < 2) continue;
      out.push({ value: nid, label: n.name || "Copy" });
    }
  }
  return out;
}

/** Resolve the component set governing a `variant` interaction target. */
function resolvedVariantSet(board, id, target) {
  if (target && board?.nodes?.[target]?.instanceOf) {
    const compId = board.nodes[target].instanceOf;
    const setId = componentSetOf(board, compId);
    return setId ? { setId, compId } : null;
  }
  const gov = governingComponentOf(board, id);
  if (!gov) return null;
  const setId = componentSetOf(board, gov.compId);
  return setId ? { setId, compId: gov.compId } : null;
}

/** Pick a smart initial interaction when the user presses "+". */
function smartDefaultInteraction(board, id) {
  const gov = governingComponentOf(board, id);
  if (gov) {
    const setId = componentSetOf(board, gov.compId);
    const vars = setId ? variantsOf(board, setId) : [];
    if (setId && vars.length >= 2) {
      const curIdx = vars.findIndex((v) => v.id === gov.compId);
      const nextVar = vars[(curIdx + 1) % vars.length];
      const curProps = variantPropsOf(board, gov.compId);
      const nextProps = variantPropsOf(board, nextVar.id);
      const diff = {};
      for (const [k, v] of Object.entries(nextProps)) {
        if (curProps[k] !== v) diff[k] = v;
      }
      const variant = Object.keys(diff).length ? diff : nextProps;
      return defaultInteraction({ trigger: "click", action: "variant", variant });
    }
  }
  const curRoot = rootOf(board, id);
  const page = currentPage();
  const siblings = (page?.children ?? []).filter((cid) => cid !== curRoot && board.nodes[cid] && !board.nodes[cid].isComponentSet);
  if (siblings.length) {
    return defaultInteraction({ trigger: "click", action: "navigate", target: siblings[0], transition: "dissolve", duration: 240 });
  }
  return defaultInteraction({ trigger: "click", action: "navigate", transition: "dissolve", duration: 240 });
}

function summarize(board, ix) {
  const nm = (tid) => (tid && board?.nodes?.[tid]?.name) || null;
  const missing = Boolean(ix.target && !board?.nodes?.[ix.target] && ["navigate", "overlay", "toggle", "scroll", "variant"].includes(ix.action));
  const trig = ix.trigger === "enter" ? `After ${ix.delay ?? 0}ms` : TRIGGER_SHORT[ix.trigger] ?? ix.trigger;
  const parts = [trig];
  let title = "";

  switch (ix.action) {
    case "navigate":
      title = nm(ix.target) ?? (missing ? "Missing screen" : "Choose screen");
      parts.push("Go to");
      if (ix.transition && ix.transition !== "instant") parts.push(TRANSITION_LABEL[ix.transition] ?? ix.transition);
      break;
    case "back":
      title = "Go back";
      break;
    case "overlay":
      title = nm(ix.target) ?? (missing ? "Missing overlay" : "Choose overlay");
      parts.push(ix.position && ix.position !== "center" ? POSITION_LABEL[ix.position] ?? "Overlay" : "Overlay");
      if (ix.transition && ix.transition !== "instant") parts.push(TRANSITION_LABEL[ix.transition] ?? ix.transition);
      break;
    case "closeOverlay":
      title = "Close overlay";
      break;
    case "variant": {
      const pairs = ix.variant ? Object.entries(ix.variant).map(([k, v]) => `${k}: ${v}`).join(", ") : "";
      title = pairs || (ix.variantId && nm(ix.variantId)) || "Choose variant";
      if (ix.target && nm(ix.target)) parts.push(nm(ix.target));
      else parts.push("Variant");
      if ((ix.trigger === "hover" || ix.trigger === "press") && ix.revert !== false) parts.push("Auto-reset");
      break;
    }
    case "toggle": {
      const verb = ix.mode === "show" ? "Show" : ix.mode === "hide" ? "Hide" : "Toggle";
      title = nm(ix.target) ?? (missing ? "Missing layer" : "Choose layer");
      parts.push(verb);
      if ((ix.trigger === "hover" || ix.trigger === "press") && ix.revert !== false) parts.push("Auto-reset");
      break;
    }
    case "scroll":
      title = nm(ix.target) ?? (missing ? "Missing layer" : "Choose layer");
      parts.push("Scroll to");
      break;
    case "url":
      title = ix.url ? ix.url.replace(/^https?:\/\//i, "").replace(/\/$/, "") : "Enter URL";
      parts.push("Open link");
      break;
    default:
      title = ix.action;
  }

  return {
    icon: TRIGGER_ICON[ix.trigger] ?? "bolt",
    title,
    meta: parts.join(" · "),
    missing,
    isVariant: ix.action === "variant",
  };
}

function InteractionPopover({ id, index, ix, anchor, commit, onRemove, onClose }) {
  const board = B.board;
  const curRoot = rootOf(board, id);
  const pageId = currentPage()?.id;
  const [urlDraft, setUrlDraft] = useState(ix.url ?? "");
  const [urlErr, setUrlErr] = useState(false);

  useEffect(() => {
    setUrlDraft(ix.url ?? "");
    setUrlErr(false);
  }, [ix.id, ix.url]);

  const put = (nextList, key, label = "Interaction") => {
    const cleaned = cleanInteractions(nextList);
    commit([{ op: "set", id, interactions: cleaned ?? null }], { key: key ? `ix:${id}:${ix.id}:${key}` : null, label });
  };

  const curList = node(id)?.interactions ?? [];
  const patch = (changes, key, label) => {
    put(curList.map((item, j) => (j === index ? { ...item, ...changes } : item)), key, label);
  };

  const switchAction = (nextAction) => {
    const fresh = defaultInteraction({
      id: ix.id,
      trigger: ix.trigger,
      action: nextAction,
      ...(ix.trigger === "enter" ? { delay: ix.delay ?? 1200 } : {}),
    });
    if ((nextAction === "navigate" || nextAction === "overlay") && (ix.action === "navigate" || ix.action === "overlay") && ix.target) {
      fresh.target = ix.target;
    }
    if ((nextAction === "toggle" || nextAction === "scroll") && (ix.action === "toggle" || ix.action === "scroll") && ix.target) {
      fresh.target = ix.target;
    }
    if (nextAction === "variant") {
      const vs = resolvedVariantSet(board, id, undefined);
      if (vs) {
        const vars = variantsOf(board, vs.setId);
        const curIdx = vars.findIndex((v) => v.id === vs.compId);
        const alt = vars[(curIdx + 1) % vars.length];
        if (alt) {
          const curP = variantPropsOf(board, vs.compId);
          const altP = variantPropsOf(board, alt.id);
          const diff = {};
          for (const [k, v] of Object.entries(altP)) if (curP[k] !== v) diff[k] = v;
          fresh.variant = Object.keys(diff).length ? diff : altP;
        }
      }
    }
    put(curList.map((item, j) => (j === index ? fresh : item)), null, "Change interaction");
  };

  const switchTrigger = (nextTrigger) => {
    const extra = {};
    if (nextTrigger === "enter" && ix.delay === undefined) extra.delay = 1200;
    if ((nextTrigger === "hover" || nextTrigger === "press") && (ix.action === "variant" || ix.action === "toggle") && ix.revert === undefined) {
      extra.revert = true;
    }
    patch({ trigger: nextTrigger, ...extra }, null, "Change trigger");
  };

  const needsScreen = ix.action === "navigate" || ix.action === "overlay";
  const needsLayer = ix.action === "toggle" || ix.action === "scroll";
  const needsTransition = ix.action === "navigate" || ix.action === "overlay";
  const supportsRevert = (ix.trigger === "hover" || ix.trigger === "press") && (ix.action === "variant" || ix.action === "toggle");
  const curTransition = ix.transition ?? (ix.action === "overlay" ? "dissolve" : "instant");

  const screens = needsScreen ? screenOptions(board, pageId, curRoot) : [];
  const anyVarTarget = ix.action === "variant" ? hasVariantTarget(board, curRoot, id) : false;
  const varSet = ix.action === "variant" ? resolvedVariantSet(board, id, ix.target) : null;
  const varProps = varSet ? variantPropertiesOf(board, varSet.setId) : [];

  const targetMissing = Boolean(ix.target && !board?.nodes?.[ix.target] && (needsScreen || needsLayer || ix.action === "variant"));
  const selectedLayerNode = needsLayer && ix.target ? board?.nodes?.[ix.target] : null;
  const selectedVarLabel = (() => {
    if (ix.action !== "variant") return "";
    if (ix.target && board?.nodes?.[ix.target]) return board.nodes[ix.target].name || "Copy";
    const gov = governingComponentOf(board, id);
    if (gov) {
      const sid = componentSetOf(board, gov.compId);
      if (sid && variantsOf(board, sid).length > 1) {
        return gov.kind === "component" ? "This component" : board.nodes[gov.ownerId]?.name || "This copy";
      }
    }
    return "";
  })();

  const commitUrl = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setUrlErr(false);
      patch({ url: undefined }, null, "Clear link");
      return;
    }
    if (!isSafeInteractionUrl(trimmed)) {
      setUrlErr(true);
      return;
    }
    setUrlErr(false);
    patch({ url: trimmed }, null, "Set link URL");
  };

  const triggerOpts = INTERACTION_TRIGGERS.map((t) => ({
    value: t.value,
    label: t.label,
    icon: TRIGGER_ICON[t.value],
  }));

  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${278} align="end" avoid=${frameEl(id)} class="bd-fx-pop bd-ix-pop">
    <div class="bd-fx-head" data-ix-field="trigger">
      <${Dropdown} value=${ix.trigger} icon=${TRIGGER_ICON[ix.trigger]} options=${triggerOpts} onChange=${switchTrigger} />
      <button class="icon-btn sm" title="Remove interaction" aria-label="Remove interaction" onClick=${onRemove}><${Icon} n="trash" s=${13} /></button>
      <button class="icon-btn sm" title="Close" aria-label="Close" onClick=${onClose}><${Icon} n="x" s=${13} /></button>
    </div>

    <div class="bd-fx-body">
      ${ix.trigger === "enter" && html`<div class="row" data-ix-field="delay">
        <label>Delay</label>
        <${Num} value=${ix.delay ?? 0} min=${0} max=${30000} step=${100} unit="ms" onChange=${(v) => v !== undefined && patch({ delay: v }, "delay")} />
      </div>`}

      <div class="row" data-ix-field="action">
        <label>Action</label>
        <${Dropdown} value=${ix.action} options=${INTERACTION_ACTIONS.map((a) => ({ value: a.value, label: a.label }))} onChange=${switchAction} />
      </div>

      ${needsScreen && html`<div class="row" data-ix-field="target">
        <label>${ix.action === "overlay" ? "Overlay" : "Screen"}</label>
        <div class="bd-ix-trow">
          <${Dropdown}
            value=${ix.target ?? ""}
            search=${screens.length > 6}
            placeholder=${targetMissing ? "Missing screen…" : "Choose screen…"}
            options=${screens}
            onChange=${(v) => patch({ target: v || undefined }, null, "Set target screen")}
          />
          ${ix.target && board.nodes[ix.target] && html`<button class="icon-btn sm" title="Jump to target screen" aria-label="Select target screen" onClick=${() => select(ix.target)}><${Icon} n="right" s=${12} /></button>`}
        </div>
      </div>`}

      ${needsLayer && html`<div class="row" data-ix-field="target">
        <label>Layer</label>
        <div class="bd-ix-trow">
          <${Dropdown}
            value=${ix.target ?? ""}
            search=${true}
            placeholder=${targetMissing ? "Missing layer…" : "Choose layer…"}
            trigger=${html`<span class="label">${selectedLayerNode ? html`${selectedLayerNode.name || selectedLayerNode.type}${ix.target === id ? html`<span class="muted">This layer</span>` : selectedLayerNode.hidden ? html`<span class="muted">Hidden</span>` : null}` : html`<span class="muted">${targetMissing ? "Missing layer…" : "Choose layer…"}</span>`}</span><${Icon} n="down" s=${13} />`}
            options=${() => layerOptions(board, curRoot, id)}
            onChange=${(v) => patch({ target: v || undefined }, null, "Set target layer")}
          />
          ${ix.target && board.nodes[ix.target] && html`<button class="icon-btn sm" title="Select target layer" aria-label="Select target layer" onClick=${() => select(ix.target)}><${Icon} n="right" s=${12} /></button>`}
        </div>
      </div>`}

      ${ix.action === "toggle" && html`<div class="row" data-ix-field="mode">
        <label>Visibility</label>
        <${Seg} value=${ix.mode ?? "toggle"} options=${TOGGLE_MODES} onChange=${(m) => patch({ mode: m }, null, "Set toggle mode")} />
      </div>`}

      ${ix.action === "variant" && html`
        ${anyVarTarget
          ? html`<div class="row" data-ix-field="target">
              <label>Component</label>
              <${Dropdown}
                value=${ix.target ?? ""}
                placeholder="Choose component…"
                trigger=${html`<span class="label">${selectedVarLabel ? selectedVarLabel : html`<span class="muted">Choose component…</span>`}</span><${Icon} n="down" s=${13} />`}
                options=${() => variantTargetOptions(board, curRoot, id)}
                onChange=${(v) => patch({ target: v || undefined, variant: undefined, variantId: undefined }, null, "Set target component")}
              />
            </div>`
          : html`<p class="bd-note">Place a component copy with 2 or more variants on this screen, or add this on a variant directly.</p>`}
        ${varProps.length > 0 && html`<div class="bd-ix-sep"></div>`}
        ${varProps.map((prop) => {
          const curVal = ix.variant?.[prop.name] ?? "";
          const opts = [{ value: "", label: "Keep current" }, ...prop.values.map((v) => ({ value: v, label: v }))];
          return html`<div class="row" key=${prop.name} data-ix-variant-prop=${prop.name}>
            <label title=${prop.name}>${prop.name}</label>
            <${Dropdown}
              value=${curVal}
              options=${opts}
              onChange=${(v) => {
                const next = { ...(ix.variant ?? {}) };
                if (v) next[prop.name] = v;
                else delete next[prop.name];
                patch({ variant: Object.keys(next).length ? next : undefined, variantId: undefined }, null, `Set ${prop.name}`);
              }}
            />
          </div>`;
        })}
      `}

      ${ix.action === "url" && html`<div class="row" data-ix-field="url">
        <label>Link</label>
        <input
          type="url"
          class="input sm ${urlErr ? "bd-ix-err-field" : ""}"
          data-ix-url
          placeholder="https://example.com"
          value=${urlDraft}
          onInput=${(e) => { setUrlDraft(e.currentTarget.value); setUrlErr(false); }}
          onBlur=${(e) => commitUrl(e.currentTarget.value)}
          onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); commitUrl(e.currentTarget.value); } }}
        />
      </div>
      ${urlErr && html`<p class="bd-note bd-ix-err">Use an http://, https://, or mailto: link.</p>`}`}

      ${(needsTransition || supportsRevert) && html`<div class="bd-ix-sep"></div>`}

      ${needsTransition && html`<div class="row" data-ix-field="transition">
        <label>Animate</label>
        <${Dropdown}
          value=${curTransition}
          options=${INTERACTION_TRANSITIONS}
          onChange=${(t) => patch({ transition: t, duration: t === "instant" ? undefined : (ix.duration ?? (ix.action === "overlay" ? 200 : 240)) }, null, "Set transition")}
        />
      </div>`}

      ${needsTransition && curTransition !== "instant" && html`<div class="row" data-ix-field="duration">
        <label>Duration</label>
        <${Num} value=${ix.duration ?? 240} min=${0} max=${2000} step=${20} unit="ms" onChange=${(v) => v !== undefined && patch({ duration: v }, "dur")} />
      </div>`}

      ${ix.action === "overlay" && html`
        <div class="bd-ix-sep"></div>
        <div class="row" data-ix-field="position">
          <label>Position</label>
          <${Dropdown} value=${ix.position ?? "center"} options=${OVERLAY_POSITIONS} onChange=${(p) => patch({ position: p }, null, "Set overlay position")} />
        </div>
        <div class="row" data-ix-field="backdrop">
          <label>Backdrop</label>
          <${Slider} value=${Math.round((ix.backdrop ?? 0.45) * 100)} min=${0} max=${100} step=${1} reset=${45} format=${(v) => `${Math.round(v)}%`} onChange=${(v) => patch({ backdrop: Math.round(v ?? 45) / 100 }, "bd")} />
        </div>
        <div class="row" data-ix-field="closeOutside">
          <label>Outside click</label>
          <div class="bd-ix-sw"><${Switch} checked=${ix.closeOutside !== false} onChange=${(on) => patch({ closeOutside: on }, null, "Toggle backdrop close")} /><span>Closes overlay</span></div>
        </div>
      `}

      ${supportsRevert && html`<div class="row" data-ix-field="revert">
        <label>Reset</label>
        <div class="bd-ix-sw"><${Switch} checked=${ix.revert !== false} onChange=${(on) => patch({ revert: on }, null, "Toggle auto-revert")} /><span>${ix.trigger === "hover" ? "When leaving" : "On release"}</span></div>
      </div>`}

      ${targetMissing && html`<p class="bd-note bd-ix-err">Target was removed. Pick another above.</p>`}
    </div>
  <//>`;
}

export function InteractionsSection({ id, commit }) {
  useBoard(CANVAS_ONLY);
  const n = node(id);
  const items = n?.interactions ?? [];
  const [openId, setOpenId] = useState(null);
  const [anchorEl, setAnchorEl] = useState(null);
  const addBtn = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    setOpenId(null);
    setAnchorEl(null);
  }, [id]);

  if (!n || n.isComponentSet) return null;

  const openIdx = openId ? items.findIndex((x) => x.id === openId) : -1;

  const setList = (next, label = "Interactions") => {
    const cleaned = cleanInteractions(next);
    commit([{ op: "set", id, interactions: cleaned ?? null }], { label });
  };

  const openRowById = (ixId, el) => {
    const target = el || listRef.current?.querySelector(`[data-ix-wrap="${CSS.escape(ixId)}"]`);
    if (target) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      setAnchorEl(target);
    } else {
      setAnchorEl(addBtn.current);
    }
    setOpenId(ixId);
  };

  const add = () => {
    const ix = smartDefaultInteraction(B.board, id);
    const next = [...items, ix];
    setList(next, "Add interaction");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => openRowById(ix.id));
    });
  };

  const toggleDisabled = (i) => {
    const next = items.map((item, j) => (j === i ? { ...item, disabled: !item.disabled } : item));
    setList(next, items[i].disabled ? "Enable interaction" : "Disable interaction");
  };

  const removeAt = (i) => {
    if (items[i]?.id === openId) {
      setOpenId(null);
      setAnchorEl(null);
    }
    setList(items.filter((_, j) => j !== i), "Remove interaction");
  };

  const closePop = () => {
    setOpenId(null);
    setAnchorEl(null);
  };

  const resolvedAnchor = anchorEl?.isConnected
    ? anchorEl
    : (openId && listRef.current?.querySelector(`[data-ix-wrap="${CSS.escape(openId)}"]`)) || addBtn.current;

  return html`<${Section}
    title="Interactions"
    count=${items.length || undefined}
    right=${html`<button class="icon-btn sm" ref=${addBtn} data-ix-add title="Add interaction (click, hover, press, or delay)" aria-label="Add interaction" onClick=${add}><${Icon} n="plus" s=${14} /></button>`}
  >
    ${items.length > 0 && html`<div class="bd-ix-list" ref=${listRef}>
      ${items.map((ix, i) => {
        const s = summarize(B.board, ix);
        const isOpen = openIdx === i;
        return html`<div class="bd-prow bd-ix-row ${isOpen ? "open" : ""} ${ix.disabled ? "is-off" : ""} ${s.missing ? "is-missing" : ""}" key=${ix.id || i} data-ix-wrap=${ix.id}>
          <button class="bd-prow-main" data-ix-row=${i} title=${`${s.title} — ${s.meta}`} onClick=${(e) => {
            if (isOpen) closePop();
            else openRowById(ix.id, e.currentTarget.closest("[data-ix-wrap]"));
          }}>
            <span class="bd-ix-ico ${s.isVariant ? "comp" : ""} ${s.missing ? "err" : ""}"><${Icon} n=${s.icon} s=${11.5} /></span>
            <span class="bd-ix-text">
              <span class="bd-ix-title">${s.title}</span>
              <span class="bd-ix-meta">${s.meta}</span>
            </span>
          </button>
          <button class="icon-btn sm" title=${ix.disabled ? "Enable interaction" : "Disable interaction"} aria-label=${ix.disabled ? "Enable interaction" : "Disable interaction"} onClick=${() => toggleDisabled(i)}><${Icon} n=${ix.disabled ? "eyeOff" : "eye"} s=${13} /></button>
          <button class="icon-btn sm" title="Remove interaction" aria-label="Remove interaction" onClick=${() => removeAt(i)}><${Icon} n="minus" s=${14} /></button>
        </div>`;
      })}
    </div>`}
    ${openIdx >= 0 && items[openIdx] && html`<${InteractionPopover}
      id=${id}
      index=${openIdx}
      ix=${items[openIdx]}
      anchor=${resolvedAnchor}
      commit=${commit}
      onRemove=${() => removeAt(openIdx)}
      onClose=${closePop}
    />`}
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Calm blue (--iris) SVG bezier flow arrows on the canvas, matching Glassine's selection language.

function edgeCurve(a, b, offsetOrigin) {
  const acx = a.x + a.width / 2;
  const acy = a.y + a.height / 2;
  const bcx = b.x + b.width / 2;
  const bcy = b.y + b.height / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;
  const pad = offsetOrigin ? 7 : 0;
  let x1, y1, x2, y2, c1x, c1y, c2x, c2y;

  if (Math.abs(dx) >= Math.abs(dy) * 0.65) {
    const right = dx >= 0;
    x1 = right ? a.x + a.width + pad : a.x - pad;
    y1 = acy;
    x2 = right ? b.x - 1 : b.x + b.width + 1;
    y2 = Math.max(b.y + 20, Math.min(b.y + b.height - 20, acy));
    const span = Math.max(40, Math.min(200, Math.abs(x2 - x1) * 0.45));
    c1x = x1 + (right ? span : -span);
    c1y = y1;
    c2x = x2 + (right ? -span : span);
    c2y = y2;
  } else {
    const down = dy >= 0;
    x1 = acx;
    y1 = down ? a.y + a.height + pad : a.y - pad;
    x2 = Math.max(b.x + 20, Math.min(b.x + b.width - 20, acx));
    y2 = down ? b.y - 1 : b.y + b.height + 1;
    const span = Math.max(36, Math.min(170, Math.abs(y2 - y1) * 0.45));
    c1x = x1;
    c1y = y1 + (down ? span : -span);
    c2x = x2;
    c2y = y2 + (down ? -span : span);
  }
  const angle = Math.atan2(y2 - c2y, x2 - c2x);
  return { x1, y1, x2, y2, d: `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`, angle };
}

let ixEdgeCache = null;

export function InteractionLines({ one, screenBox }) {
  if (!one || !B.board) return null;
  const page = currentPage();
  const pageId = page?.id ?? "";
  let edges;
  if (ixEdgeCache && ixEdgeCache.nodes === B.board.nodes && ixEdgeCache.pageId === pageId && ixEdgeCache.one === one) {
    edges = ixEdgeCache.edges;
  } else {
    const pageRoots = new Set(page?.children ?? []);
    const n = node(one);
    if (!n) return null;

    /** @type {Array<{ key: string, from: string, to: string, kind: string, secondary: boolean }>} */
    edges = [];
    const seen = new Set();
    const pushEdge = (from, ix, secondary) => {
      if (ix.disabled || !ix.target || ix.target === from) return;
      if (!["navigate", "overlay", "toggle", "scroll", "variant"].includes(ix.action)) return;
      if (!B.board.nodes[ix.target]) return;
      const targetRoot = rootOf(B.board, ix.target);
      if (!pageRoots.has(targetRoot)) return;
      const key = `${from}->${ix.target}:${ix.action}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({ key, from, to: ix.target, kind: ix.action, secondary });
    };

    for (const ix of n.interactions ?? []) pushEdge(one, ix, false);

    // When a root artboard is selected, softly display outgoing cross-screen connectors inside it.
    if (!n.parent) {
      const ixIds = interactionsIndexOf(B.board.nodes).get(one);
      if (ixIds) {
        for (let i = 0; i < ixIds.length; i++) {
          const cid = ixIds[i];
          if (cid === one) continue;
          if (edges.length >= 16) break;
          const cn = B.board.nodes[cid];
          if (!cn?.interactions?.length) continue;
          for (const ix of cn.interactions) {
            if (ix.action !== "navigate" && ix.action !== "overlay") continue;
            if (ix.target === one) continue;
            pushEdge(cid, ix, true);
            if (edges.length >= 16) break;
          }
        }
      }
    }
    ixEdgeCache = { nodes: B.board.nodes, pageId, one, edges };
  }

  if (!edges.length) return null;

  const drawn = [];
  for (const e of edges) {
    const a = screenBox(e.from);
    const b = screenBox(e.to);
    if (!a || !b) continue;
    const c = edgeCurve(a, b, !e.secondary);
    const len = e.secondary ? 7.5 : 9;
    const spread = 0.44;
    const h1x = c.x2 - len * Math.cos(c.angle - spread);
    const h1y = c.y2 - len * Math.sin(c.angle - spread);
    const h2x = c.x2 - len * Math.cos(c.angle + spread);
    const h2y = c.y2 - len * Math.sin(c.angle + spread);
    const lineEndX = c.x2 - (len - 2) * Math.cos(c.angle);
    const lineEndY = c.y2 - (len - 2) * Math.sin(c.angle);
    const trimmedD = c.d.replace(/,\s*[-.\d]+\s+[-.\d]+$/, `, ${lineEndX} ${lineEndY}`);
    drawn.push({
      ...e,
      ...c,
      d: trimmedD,
      head: `M ${c.x2} ${c.y2} L ${h1x} ${h1y} L ${h2x} ${h2y} Z`,
    });
  }
  if (!drawn.length) return null;

  return html`<svg class="bd-ix-svg" aria-hidden="true">
    ${drawn.map((e) => html`<g key=${e.key} class="bd-ix-edge ${e.secondary ? "sec" : ""} kind-${e.kind}">
      <path class="bd-ix-halo" d=${e.d} />
      <path class="bd-ix-line" d=${e.d} />
      <path class="bd-ix-head" d=${e.head} />
      <circle class="bd-ix-orig" cx=${e.x1} cy=${e.y1} r=${e.secondary ? 3 : 3.75} />
    </g>`)}
  </svg>`;
}
