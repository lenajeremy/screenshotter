// The font field of a text layer: a select with the board's font tokens and fonts first, then fonts to
// pick from, each name in its own typeface. A name that isn't listed is looked up on Google Fonts.
import { useEffect, useRef, useState } from "preact/hooks";
import { GENERIC_FONTS, fontFamilies } from "./board-core.js";
import { isColorValue } from "./board-fills.js";
import { Dropdown, html, resolveVars } from "./controls.js";
import { Icon } from "./icons.js";

/** Fonts to pick from, by kind. SF Pro is the Mac's own; the rest are on Google Fonts. */
const GROUPS = [
  ["Sans", ["SF Pro", "Inter", "Geist", "Manrope", "DM Sans", "Plus Jakarta Sans", "Instrument Sans", "Hanken Grotesk", "Schibsted Grotesk", "Bricolage Grotesque", "Space Grotesk", "Host Grotesk", "Funnel Sans", "Onest", "Figtree", "Outfit", "Sora", "Urbanist", "Lexend", "Albert Sans", "Be Vietnam Pro", "Public Sans", "Work Sans", "IBM Plex Sans", "Source Sans 3", "Noto Sans", "Roboto", "Roboto Flex", "Open Sans", "Lato", "Nunito", "Nunito Sans", "Poppins", "Montserrat", "Raleway", "Rubik", "Karla", "Mulish", "Red Hat Display", "Red Hat Text", "Archivo", "Barlow", "Epilogue", "Syne", "Unbounded", "Google Sans"]],
  ["Serif", ["Instrument Serif", "Newsreader", "Fraunces", "Playfair Display", "Source Serif 4", "Lora", "Merriweather", "EB Garamond", "Cormorant Garamond", "Libre Baskerville", "Libre Caslon Text", "Crimson Pro", "Spectral", "DM Serif Display", "Young Serif", "Bodoni Moda", "Literata", "IBM Plex Serif", "Noto Serif", "Roboto Serif"]],
  ["Display", ["Bebas Neue", "Anton", "Oswald", "Archivo Black", "Big Shoulders Display", "League Spartan", "Abril Fatface", "Climate Crisis"]],
  ["Handwriting", ["Caveat", "Gloria Hallelujah", "Patrick Hand", "Kalam", "Dancing Script", "Pacifico", "Permanent Marker", "Shadows Into Light"]],
  ["Mono", ["Geist Mono", "JetBrains Mono", "IBM Plex Mono", "DM Mono", "Space Mono", "Fira Code", "Source Code Pro", "Roboto Mono", "Red Hat Mono", "Martian Mono", "Azeret Mono", "Inconsolata"]],
];
const LISTED = new Set(GROUPS.flatMap(([, names]) => names));

/** The first font of a font-family, without its quotes. */
export const familyName = (v) => (v ?? "").split(",")[0].replace(/["']/g, "").trim();
/** Its name to show: the Mac's own font goes by several. */
export const shownFamily = (v) => (/^(-apple-system|blinkmacsystemfont|system-ui|sf pro( text| display)?)$/i.test(familyName(v)) ? "SF Pro" : familyName(v));

const HANDS = GROUPS.find(([g]) => g === "Handwriting")[1];
/** A font's name as a font-family, with what to use while it loads. */
const familyCss = (name) => (name === "SF Pro" ? "-apple-system, 'SF Pro Text', system-ui, sans-serif" : `${/[^a-z-]/i.test(name) ? `'${name}'` : name}, ${HANDS.includes(name) ? "'Bradley Hand', cursive" : "system-ui, sans-serif"}`);

const google = (name, more = "") => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, "+")}${more}`;

/**
 * The letters of a font's own name, to write it in. Under another name than the font's: these few
 * letters mustn't stand in for the font on the canvas.
 */
const sample = (name) => `Sample of ${name}`;
const samples = new Map();
function loadSample(name) {
  if (!samples.has(name))
    samples.set(
      name,
      (async () => {
        const r = await fetch(google(name, `&text=${encodeURIComponent(name)}`));
        const url = r.ok && /url\((https:[^)]+)\)/.exec(await r.text())?.[1];
        if (url) document.fonts.add(await new FontFace(sample(name), `url(${url})`).load());
      })().catch(() => samples.delete(name)),
    );
  return samples.get(name);
}

const fontObsNames = new WeakMap();
let sharedFontObserver = null;
function observeFontSample(el, name) {
  if (!sharedFontObserver) {
    sharedFontObserver = new IntersectionObserver(
      (rows) => {
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          if (!r.isIntersecting) continue;
          const fam = fontObsNames.get(r.target);
          sharedFontObserver.unobserve(r.target);
          fontObsNames.delete(r.target);
          if (fam) loadSample(fam);
        }
      },
      { rootMargin: "120px" },
    );
  }
  fontObsNames.set(el, name);
  sharedFontObserver.observe(el);
  return () => {
    sharedFontObserver?.unobserve(el);
    fontObsNames.delete(el);
  };
}

/** A font's name in its own typeface, loaded when its row comes into sight. */
function FontName({ name, own }) {
  const ref = useRef();
  useEffect(() => {
    // The Mac's fonts and the board's own typefaces are here already.
    if (own || GENERIC_FONTS.has(name.toLowerCase()) || !ref.current) return;
    return observeFontSample(ref.current, name);
  }, [name]);
  const css = name === "SF Pro" ? "-apple-system, system-ui" : `'${sample(name)}', '${name}', var(--sans)`;
  return html`<span class="bd-font-name" ref=${ref} style=${{ fontFamily: css }}>${name}</span>`;
}

/** The name Google Fonts has for what was typed (it minds the capitals), or null. */
const lookups = new Map();
function lookup(typed) {
  if (!lookups.has(typed)) {
    const title = typed.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
    lookups.set(
      typed,
      (async () => {
        // Google's "no such font" can't be read from here: it comes as a request that failed.
        for (const name of new Set([typed, title])) if (await fetch(google(name)).then((r) => r.ok, () => false)) return name;
        if (!navigator.onLine) lookups.delete(typed);
        return null;
      })(),
    );
  }
  return lookups.get(typed);
}

/** The board's tokens that are fonts: ones its text uses as fonts, and ones named or valued as one. */
function fontTokens(scope, used) {
  return scope.flatMap((t) => {
    const value = resolveVars(t.value, scope).trim();
    const name = familyName(value);
    if (!name || /[()#]|^[\d.-]+[a-z%]*$/i.test(name) || isColorValue(value, scope) || !CSS.supports("font-family", value)) return [];
    if (!used.has(t.name) && !LISTED.has(name) && !/font|family|sans|serif|mono|grotesk/i.test(t.name)) return [];
    return [{ value: `var(${t.name})`, token: t.name, label: t.name.slice(2), hint: shownFamily(value), group: "Tokens" }];
  });
}

const usedFontTokenCache = new WeakMap();
function usedFontTokensOf(nodes) {
  let used = usedFontTokenCache.get(nodes);
  if (used) return used;
  used = new Set();
  for (const id in nodes) {
    const ff = nodes[id].style?.fontFamily;
    if (!ff || !ff.includes("var(")) continue;
    for (const m of ff.matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  }
  usedFontTokenCache.set(nodes, used);
  return used;
}

function fontOptions(board, scope, value, inherited) {
  const used = usedFontTokensOf(board.nodes);
  const own = new Set((board.fonts ?? []).map((f) => f.family));
  const rootIds = [];
  for (let i = 0; i < board.pages.length; i++) {
    const ch = board.pages[i].children;
    for (let j = 0; j < ch.length; j++) rootIds.push(ch[j]);
  }
  const names = new Set([...fontFamilies(board, rootIds).keys(), ...own]);
  if (value && value !== "mixed" && !value.startsWith("var(")) names.add(value);
  const here = [...names].filter((x) => !x.startsWith("var(")).sort((a, b) => a.localeCompare(b));
  const font = (group) => (name) => ({ value: name, label: name, group, font: name, own: own.has(name) });
  return [
    { value: "", label: "Inherit", hint: inherited },
    ...fontTokens(scope, used),
    ...here.map(font("On this board")),
    ...GROUPS.flatMap(([g, list]) => list.filter((x) => !names.has(x)).map(font(g))),
  ];
}

/**
 * The select. `value` is a font's name, a token as var(--name), "" for a layer with none of its own, or
 * "mixed"; `inherited` the font it draws with then. `onChange` gets a font-family, or null to inherit.
 */
export function FontField({ of, board, scope, value, token, inherited, title, onChange }) {
  const [found, setFound] = useState({});
  const timer = useRef();
  const layer = useRef();
  layer.current = of;
  const search = (q) => {
    clearTimeout(timer.current);
    const typed = q.trim();
    if (typed.length < 3 || found[typed] !== undefined) return;
    timer.current = setTimeout(async () => {
      const name = await lookup(typed);
      setFound((f) => ({ ...f, [typed]: name }));
    }, 350);
  };
  useEffect(() => () => (clearTimeout(timer.current), (layer.current = null)), []);
  /** A font that isn't listed: the one Google Fonts has by that name, or the name as typed (one on this Mac). */
  const other = (q, options) => {
    const typed = q.trim();
    if (!typed || /["'`;{}()<>\\]/.test(typed)) return null;
    const name = found[typed] || typed;
    if (options.some((o) => o.label.toLowerCase() === name.toLowerCase())) return null;
    if (found[typed]) return { value: name, label: name, font: name, hint: "Google Fonts" };
    return { value: `typed:${typed}`, label: `Use “${typed}”`, hint: found[typed] === null ? "Not on Google" : "" };
  };
  const pick = async (v) => {
    if (!v) return onChange(null);
    if (v.startsWith("var(")) return onChange(v);
    if (!v.startsWith("typed:")) return onChange(familyCss(v));
    // Chosen before its look-up was done: with the name Google has for it, if the same layer is still selected then.
    const typed = v.slice(6);
    const name = await lookup(typed);
    if (layer.current === of) onChange(familyCss(name ?? typed));
  };
  const shown = value === "mixed" ? "Mixed" : token ? shownFamily(resolveVars(value, scope)) : value || inherited;
  return html`<${Dropdown} value=${value === "mixed" ? null : value} options=${() => fontOptions(board, scope, value, inherited)} search="Search fonts" onSearch=${search} other=${other} menuClass="bd-font-menu"
    btnClass=${`dd-btn bd-font ${token ? "from-token" : ""} ${value && value !== "mixed" ? "" : "inherited"}`} title=${title}
    trigger=${html`<span class="label">${shown}</span><${Icon} n="down" s=${13} />`}
    item=${(o) => (o.token ? html`<span class="cb-token">${o.label}</span>` : o.font ? html`<${FontName} name=${o.font} own=${o.own} />` : html`<span class="bd-font-word">${o.label}</span>`)}
    onChange=${pick} />`;
}
