// Copied from src/board/interactions.ts by scripts/shared.mjs: change it there.
/**
 * Structured prototype interactions on boards (Level 2 — no arbitrary JS execution).
 *
 * Pure module (no Node or DOM APIs), shared between the core engine, Studio UI (/ui/board-core.js),
 * and the web server/viewer (server/src/shared/interactions.ts + board-html.js).
 */

export type InteractionTrigger = "click" | "hover" | "press" | "enter";

export type InteractionAction =
  | "navigate"
  | "back"
  | "overlay"
  | "closeOverlay"
  | "variant"
  | "toggle"
  | "scroll"
  | "url";

export type InteractionTransition =
  | "instant"
  | "dissolve"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "push-left"
  | "push-right"
  | "scale";

export type OverlayPosition = "center" | "top" | "bottom" | "left" | "right";

export type ToggleMode = "toggle" | "show" | "hide";

export interface Interaction {
  /** Short unique id within the layer's interaction list. */
  id: string;
  trigger: InteractionTrigger;
  action: InteractionAction;
  /** Target artboard id (`navigate`/`overlay`), layer id (`toggle`/`scroll`), or instance id (`variant`, omit for nearest enclosing instance). */
  target?: string;
  /** Partial or full variant property updates when `action === "variant"`, e.g. `{ State: "Hover" }`. */
  variant?: Record<string, string>;
  /** Direct variant component id when `action === "variant"`. */
  variantId?: string;
  /** Visibility mode when `action === "toggle"`. Default `"toggle"`. */
  mode?: ToggleMode;
  /** External link URL when `action === "url"` (`http:`, `https:`, or `mailto:` only). */
  url?: string;
  /** Screen/overlay transition style. */
  transition?: InteractionTransition;
  /** Transition duration in milliseconds (0..2000). */
  duration?: number;
  /** Overlay placement inside the viewport. Default `"center"`. */
  position?: OverlayPosition;
  /** Backdrop dim opacity for `overlay` (0..1). Default `0.45`. */
  backdrop?: number;
  /** Close overlay when clicking outside its frame. Default `true`. */
  closeOutside?: boolean;
  /** Auto-advance delay in milliseconds for `enter` trigger (0..30000). */
  delay?: number;
  /** Auto-revert `variant`/`toggle` when `hover` leaves or `press` releases. Default `true`. */
  revert?: boolean;
  /** Disabled interactions stay listed without firing in Play Mode. */
  disabled?: boolean;
}

export const INTERACTION_TRIGGERS: Array<{ value: InteractionTrigger; label: string; short: string }> = [
  { value: "click", label: "On click", short: "Click" },
  { value: "hover", label: "While hovering", short: "Hover" },
  { value: "press", label: "While pressing", short: "Press" },
  { value: "enter", label: "After delay", short: "Delay" },
];

export const INTERACTION_ACTIONS: Array<{ value: InteractionAction; label: string; short: string }> = [
  { value: "navigate", label: "Go to screen", short: "Go to" },
  { value: "back", label: "Go back", short: "Back" },
  { value: "overlay", label: "Open overlay", short: "Overlay" },
  { value: "closeOverlay", label: "Close overlay", short: "Close overlay" },
  { value: "variant", label: "Change variant", short: "Variant" },
  { value: "toggle", label: "Toggle layer", short: "Toggle" },
  { value: "scroll", label: "Scroll to", short: "Scroll to" },
  { value: "url", label: "Open link", short: "Open link" },
];

export const INTERACTION_TRANSITIONS: Array<{ value: InteractionTransition; label: string }> = [
  { value: "instant", label: "Instant" },
  { value: "dissolve", label: "Dissolve" },
  { value: "slide-left", label: "Slide left" },
  { value: "slide-right", label: "Slide right" },
  { value: "slide-up", label: "Slide up" },
  { value: "slide-down", label: "Slide down" },
  { value: "push-left", label: "Push left" },
  { value: "push-right", label: "Push right" },
  { value: "scale", label: "Scale" },
];

export const OVERLAY_POSITIONS: Array<{ value: OverlayPosition; label: string }> = [
  { value: "center", label: "Center" },
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom sheet" },
  { value: "left", label: "Left drawer" },
  { value: "right", label: "Right drawer" },
];

export const TOGGLE_MODES: Array<{ value: ToggleMode; label: string }> = [
  { value: "toggle", label: "Toggle" },
  { value: "show", label: "Show" },
  { value: "hide", label: "Hide" },
];

const TRIGGER_SET = new Set<string>(INTERACTION_TRIGGERS.map((x) => x.value));
const ACTION_SET = new Set<string>(INTERACTION_ACTIONS.map((x) => x.value));
const TRANSITION_SET = new Set<string>(INTERACTION_TRANSITIONS.map((x) => x.value));
const POSITION_SET = new Set<string>(OVERLAY_POSITIONS.map((x) => x.value));
const MODE_SET = new Set<string>(TOGGLE_MODES.map((x) => x.value));

const MAX_INTERACTIONS = 24;

let seq = 0;
export function newInteractionId(): string {
  seq = (seq + 1) % 1679616;
  const rand = Math.floor(Math.random() * 1679616).toString(36).padStart(4, "0");
  return `ix_${rand}${seq.toString(36)}`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Allow only http:, https:, and mailto: URLs (blocks javascript:, data:, file:, etc.). */
export function isSafeInteractionUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const s = raw.trim();
  if (!s || s.length > 2048) return false;
  // Strip ASCII control chars check (reject if any control character is embedded).
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return false;
  }
  if (s.startsWith("//")) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" || u.protocol === "mailto:";
  } catch {
    return false;
  }
}

function cleanVariantMap(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(k).trim().slice(0, 80);
    const val = typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v).trim().slice(0, 120) : "";
    if (key && val) out[key] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

export function cleanInteraction(raw: unknown, warnings?: string[], seen?: Set<string>): Interaction | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const triggerRaw = typeof r.trigger === "string" ? r.trigger.trim() : "click";
  const trigger: InteractionTrigger = TRIGGER_SET.has(triggerRaw) ? (triggerRaw as InteractionTrigger) : "click";
  if (r.trigger !== undefined && !TRIGGER_SET.has(triggerRaw)) {
    warnings?.push(`Unknown interaction trigger "${String(r.trigger)}"; defaulted to "click".`);
  }

  const actionRaw = typeof r.action === "string" ? r.action.trim() : "";
  if (!ACTION_SET.has(actionRaw)) {
    warnings?.push(`Dropped interaction with unknown action "${String(r.action ?? "")}".`);
    return null;
  }
  const action = actionRaw as InteractionAction;

  let id = typeof r.id === "string" && r.id.trim() ? r.id.trim().slice(0, 40) : newInteractionId();
  if (seen) {
    while (seen.has(id)) id = newInteractionId();
    seen.add(id);
  }

  const out: Interaction = { id, trigger, action };

  if (action === "navigate" || action === "overlay" || action === "variant" || action === "toggle" || action === "scroll") {
    if (typeof r.target === "string" && r.target.trim()) {
      out.target = r.target.trim().slice(0, 120);
    }
  }

  if (action === "variant") {
    const vm = cleanVariantMap(r.variant);
    if (vm) out.variant = vm;
    if (typeof r.variantId === "string" && r.variantId.trim()) {
      out.variantId = r.variantId.trim().slice(0, 120);
    }
  }

  if (action === "toggle") {
    const m = typeof r.mode === "string" ? r.mode.trim() : "toggle";
    out.mode = MODE_SET.has(m) ? (m as ToggleMode) : "toggle";
  }

  if (action === "url") {
    const u = typeof r.url === "string" ? r.url.trim() : "";
    if (u) {
      if (!isSafeInteractionUrl(u)) {
        warnings?.push(`Rejected unsafe interaction URL "${u.slice(0, 60)}" (only http, https, and mailto links are allowed).`);
        return null;
      }
      out.url = u;
    }
  }

  if (action === "navigate" || action === "overlay") {
    const tRaw = typeof r.transition === "string" ? r.transition.trim() : "";
    const defTransition: InteractionTransition = action === "overlay" ? "dissolve" : "instant";
    const transition: InteractionTransition = TRANSITION_SET.has(tRaw) ? (tRaw as InteractionTransition) : defTransition;
    out.transition = transition;
    if (r.duration !== undefined && Number.isFinite(Number(r.duration))) {
      out.duration = Math.round(clamp(Number(r.duration), 0, 2000));
    } else if (transition !== "instant") {
      out.duration = action === "overlay" ? 200 : 260;
    }
  }

  if (action === "overlay") {
    const posRaw = typeof r.position === "string" ? r.position.trim() : "center";
    out.position = POSITION_SET.has(posRaw) ? (posRaw as OverlayPosition) : "center";
    const bd = r.backdrop !== undefined && Number.isFinite(Number(r.backdrop)) ? Number(r.backdrop) : 0.45;
    out.backdrop = Math.round(clamp(bd, 0, 1) * 100) / 100;
    out.closeOutside = r.closeOutside === undefined ? true : Boolean(r.closeOutside);
  }

  if (trigger === "enter") {
    const d = r.delay !== undefined && Number.isFinite(Number(r.delay)) ? Number(r.delay) : 0;
    out.delay = Math.round(clamp(d, 0, 30000));
  }

  if ((trigger === "hover" || trigger === "press") && (action === "variant" || action === "toggle")) {
    out.revert = r.revert === undefined ? true : Boolean(r.revert);
  }

  if (r.disabled) out.disabled = true;

  return out;
}

export function cleanInteractions(raw: unknown, warnings?: string[]): Interaction[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: Interaction[] = [];
  for (const item of raw.slice(0, MAX_INTERACTIONS)) {
    const cleaned = cleanInteraction(item, warnings, seen);
    if (cleaned) out.push(cleaned);
  }
  return out.length ? out : undefined;
}

export function cloneInteractions(list: Interaction[] | undefined): Interaction[] | undefined {
  if (!list?.length) return undefined;
  return list.map((ix) => ({
    ...ix,
    ...(ix.variant ? { variant: { ...ix.variant } } : {}),
  }));
}

/** Remap internal `target` ids when cloning or instantiating a subtree. */
export function remapInteractions(list: Interaction[] | undefined, map: Record<string, string>): Interaction[] | undefined {
  if (!list?.length) return undefined;
  return list.map((ix) => ({
    ...ix,
    ...(ix.variant ? { variant: { ...ix.variant } } : {}),
    ...(ix.target && map[ix.target] ? { target: map[ix.target] } : {}),
  }));
}

/** Reverse a directional transition (used automatically by `back`). */
export function reverseTransition(t?: InteractionTransition): InteractionTransition {
  switch (t) {
    case "slide-left": return "slide-right";
    case "slide-right": return "slide-left";
    case "slide-up": return "slide-down";
    case "slide-down": return "slide-up";
    case "push-left": return "push-right";
    case "push-right": return "push-left";
    case "dissolve": return "dissolve";
    case "scale": return "scale";
    default: return "instant";
  }
}

export function defaultInteraction(overrides: Partial<Interaction> = {}): Interaction {
  const action: InteractionAction = overrides.action ?? "navigate";
  const trigger: InteractionTrigger = overrides.trigger ?? "click";
  const base: Interaction = {
    id: newInteractionId(),
    trigger,
    action,
    ...(action === "navigate" ? { transition: "dissolve", duration: 240 } : {}),
    ...(action === "overlay" ? { transition: "dissolve", duration: 200, position: "center", backdrop: 0.45, closeOutside: true } : {}),
    ...(action === "toggle" ? { mode: "toggle" } : {}),
    ...(trigger === "enter" ? { delay: 1200 } : {}),
    ...((trigger === "hover" || trigger === "press") && (action === "variant" || action === "toggle") ? { revert: true } : {}),
    ...overrides,
  };
  return cleanInteraction(base) ?? base;
}

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** HTML attributes carrying a layer's interactions (`data-interactions='[...]'`). */
export function interactionsAttrs(list: Interaction[] | undefined): string {
  if (!list?.length) return "";
  return ` data-interactions="${escAttr(JSON.stringify(list))}"`;
}

/** Parse `data-interactions` or shorthand `data-link` attributes from HTML. */
export function interactionsFromAttrs(attrs: Record<string, string>, warnings: string[] = []): Interaction[] | undefined {
  const out: Interaction[] = [];
  if (attrs["data-link"] !== undefined) {
    const val = attrs["data-link"].trim();
    if (val) {
      if (val === "back") {
        out.push(defaultInteraction({ action: "back" }));
      } else if (val === "close" || val === "closeOverlay") {
        out.push(defaultInteraction({ action: "closeOverlay" }));
      } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val)) {
        const cleaned = cleanInteraction({ trigger: "click", action: "url", url: val }, warnings);
        if (cleaned) out.push(cleaned);
      } else {
        out.push(defaultInteraction({ trigger: "click", action: "navigate", target: val, transition: "dissolve", duration: 240 }));
      }
    }
  }
  if (attrs["data-interactions"]) {
    try {
      const parsed = JSON.parse(attrs["data-interactions"]);
      const cleaned = cleanInteractions(Array.isArray(parsed) ? parsed : [parsed], warnings);
      if (cleaned) out.push(...cleaned);
    } catch {
      warnings.push(`data-interactions isn't valid JSON: write data-interactions='[{"trigger":"click","action":"navigate","target":"screen_id"}]'.`);
    }
  }
  return cleanInteractions(out);
}

/** Concise outline summary for `board_read`. */
export function interactionsWords(
  list: Interaction[] | undefined,
  nameOf?: (id: string) => string | undefined,
): string {
  if (!list?.length) return "";
  const active = list.filter((x) => !x.disabled);
  if (!active.length) return "";
  const label = (id?: string) => {
    if (!id) return "";
    const nm = nameOf?.(id);
    return nm ? `${nm} (#${id})` : `#${id}`;
  };
  return active
    .map((ix) => {
      const trig = ix.trigger === "enter" ? `after ${ix.delay ?? 0}ms` : `on ${ix.trigger}`;
      switch (ix.action) {
        case "navigate":
          return `${trig} → go to ${ix.target ? label(ix.target) : "?"}${ix.transition && ix.transition !== "instant" ? ` (${ix.transition})` : ""}`;
        case "back":
          return `${trig} → back`;
        case "overlay":
          return `${trig} → overlay ${ix.target ? label(ix.target) : "?"}${ix.position && ix.position !== "center" ? ` (${ix.position})` : ""}`;
        case "closeOverlay":
          return `${trig} → close overlay`;
        case "variant": {
          const props = ix.variant ? Object.entries(ix.variant).map(([k, v]) => `${k}=${v}`).join(", ") : ix.variantId ? label(ix.variantId) : "?";
          return `${trig} → variant ${props}${ix.target ? ` on ${label(ix.target)}` : ""}`;
        }
        case "toggle":
          return `${trig} → ${ix.mode ?? "toggle"} ${ix.target ? label(ix.target) : "?"}`;
        case "scroll":
          return `${trig} → scroll to ${ix.target ? label(ix.target) : "?"}`;
        case "url":
          return `${trig} → link ${ix.url ?? "?"}`;
      }
    })
    .join("; ");
}
