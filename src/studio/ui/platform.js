// The computer the app runs on, and how its words for keys and places differ: macOS's ⇧⌘O and
// Finder, or Windows' Ctrl+Shift+O and File Explorer.

/** "darwin", "win32" or "linux": the desktop app says (preload.cjs); in a browser, the browser's guess. */
export const PLATFORM = window.glassine?.platform ?? (/Mac|iPhone|iPad/.test(navigator.platform) ? "darwin" : /Win/.test(navigator.platform) ? "win32" : "linux");
export const IS_MAC = PLATFORM === "darwin";
export const IS_WIN = PLATFORM === "win32";

/** The computer, as the app's words name it: "this Mac", "this PC". */
export const THIS_COMPUTER = IS_MAC ? "this Mac" : IS_WIN ? "this PC" : "this computer";
/** "your Mac", "your PC". */
export const YOUR_COMPUTER = IS_MAC ? "your Mac" : IS_WIN ? "your PC" : "your computer";
/** The system's file browser: "Finder", "File Explorer". */
export const FILE_MANAGER = IS_MAC ? "Finder" : IS_WIN ? "File Explorer" : "Files";

document.documentElement.classList.add(IS_MAC ? "mac" : IS_WIN ? "win" : "linux");

// ---------------------------------------------------------------------------------------------
// Shortcuts: written once in the Mac's glyphs (⇧⌘O, ⌥⌘I, ⌘-click), shown Windows' way there.

const MOD_NAME = { "⌘": "Ctrl", "⌃": "Ctrl", "⌥": "Alt", "⇧": "Shift" };
const KEY_NAME = { "↩": "Enter", "↵": "Enter", "⏎": "Enter", "⌫": "Backspace", "⌦": "Delete", "⎋": "Esc", "⇥": "Tab", "+": "Plus", "−": "Minus", "-": "Minus" };
const SHORTCUT = /([⌃⌥⇧⌘]+)(-(?=[a-z]))?([^\s⌃⌥⇧⌘/·,;:()]*)/gi;

/**
 * Mac shortcuts in a piece of text, written the Windows way: ⇧⌘O → Ctrl+Shift+O, ⌘↩ → Ctrl+Enter,
 * ⌘-click → Ctrl-click, "hold ⌘" → "hold Ctrl". ⌃⌘ (Control and Command together) is Ctrl+Alt.
 */
export function pcKeys(text) {
  return String(text).replace(SHORTCUT, (_all, mods, dash, key) => {
    const has = (g) => mods.includes(g);
    const names = [];
    if (has("⌘") || has("⌃")) names.push("Ctrl");
    if (has("⌥") || (has("⌘") && has("⌃"))) names.push("Alt");
    if (has("⇧")) names.push("Shift");
    if (dash) return `${names.join("+")}-${key}`;
    if (!key) return names.join("+");
    return `${names.join("+")}+${KEY_NAME[key] ?? key}`;
  });
}

const HAS_GLYPH = /[⌃⌥⇧⌘]/;
const ATTRS = ["title", "aria-label", "placeholder", "data-kbd"];
/** Where the words are someone's design or code, not the app's: left as they are. */
const KEEP = ".bd-world, pre, code, textarea, [contenteditable]";

function translateAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && HAS_GLYPH.test(v)) el.setAttribute(a, pcKeys(v));
  }
}

function translateText(t) {
  if (!HAS_GLYPH.test(t.data) || t.parentElement?.closest(KEEP)) return;
  const next = pcKeys(t.data);
  if (next !== t.data) t.data = next;
}

function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest(KEEP)) return;
  translateAttrs(root);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType === Node.ELEMENT_NODE) return n.matches?.(KEEP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      return HAS_GLYPH.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  for (let cur = walk.nextNode(); cur; cur = walk.nextNode()) {
    if (cur.nodeType === Node.ELEMENT_NODE) translateAttrs(cur);
    else translateText(cur);
  }
}

/** Off a Mac, keep every shortcut the page shows written that computer's way, as the page changes. */
export function watchShortcutNames() {
  if (IS_MAC) return;
  translateTree(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.target?.closest?.(".bd-world")) continue;
      if (r.type === "attributes") !r.target.closest(KEEP) && translateAttrs(r.target);
      else if (r.type === "characterData") translateText(r.target);
      else for (const n of r.addedNodes) translateTree(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
