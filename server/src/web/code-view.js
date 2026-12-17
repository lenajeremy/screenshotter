// Copied from src/studio/ui/code-view.js by server/scripts/shared.mjs: change it there.
// A layer's HTML laid out to read: one element a line, indented, each CSS declaration on its own
// line, and coloured. What's copied is the same text. A line is only broken where the browser
// ignores the space, so the tidied HTML draws exactly as the HTML it was made from.
//
// The app's Code tab and shared pages both use this file (server/scripts/shared.mjs copies it there).

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
/** Elements that sit in a line of words: a space beside one shows. */
const INLINE = new Set(["a", "abbr", "audio", "b", "bdi", "br", "button", "canvas", "cite", "code", "data", "del", "em", "font", "i", "iframe", "img", "input", "ins", "kbd", "label", "mark", "picture", "q", "s", "samp", "select", "small", "span", "strong", "sub", "sup", "svg", "textarea", "time", "u", "var", "video", "wbr"]);
const SVG_WORDS = new Set(["text", "tspan", "textpath"]);
const WS = /^[ \t\n\r\f]+|[ \t\n\r\f]+$/g;
const trim = (s) => s.replace(WS, "");
/** A style stays on its element's line up to this many characters. */
const SHORT = 48;
/** And an element's other attributes share a line up to this many. */
const WIDE = 72;

// ---------------------------------------------------------------------------------------------
// Reading

/** CSS declarations as [property, value]. `html`: as written in an attribute, where &quot; is a quote and its ";" isn't an end. */
function declarations(css, html = false) {
  const out = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  let colon = -1;
  const take = (end) => {
    const text = trim(css.slice(start, end));
    if (text) out.push(colon < 0 ? [text, null] : [trim(css.slice(start, colon)), trim(css.slice(colon + 1, end))]);
    start = end + 1;
    colon = -1;
  };
  for (let i = 0; i < css.length; i++) {
    let c = css[i];
    let last = i;
    if (html && c === "&") {
      const e = /^&(#?[a-z0-9]+);/i.exec(css.slice(i, i + 12));
      if (e) {
        last = i + e[0].length - 1;
        c = /^(quot|#34|#x22)$/i.test(e[1]) ? '"' : /^(apos|#39|#x27)$/i.test(e[1]) ? "'" : "&";
      }
    }
    if (c === "\\") last = Math.max(last, i + 1);
    else if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ":" && colon < 0 && !depth) colon = i;
    else if (c === ";" && !depth) take(i);
    i = last;
  }
  take(css.length);
  return out;
}

/** HTML as a tree that keeps every piece as it was written, or null when its tags don't match up. */
function parse(src) {
  const root = { tag: "", kids: [], inner: 0, innerEnd: src.length };
  const open = [root];
  const tagAt = /<(\/?)([a-z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|<!--[\s\S]*?-->|<![^>]*>/giy;
  let at = 0;
  const words = (end) => end > at && open.at(-1).kids.push({ text: src.slice(at, end) });
  for (let i = src.indexOf("<"); i >= 0; i = src.indexOf("<", i)) {
    tagAt.lastIndex = i;
    const m = tagAt.exec(src);
    if (!m) {
      i++;
      continue;
    }
    words(i);
    at = i = tagAt.lastIndex;
    const up = open.at(-1);
    if (!m[2]) {
      up.kids.push({ note: m[0] });
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      if (open.length === 1 || up.tag !== tag) return null;
      up.innerEnd = m.index;
      open.pop();
      continue;
    }
    const closed = /\/$/.test(m[3]) && !/=[^\s"']*\/$/.test(m[3]);
    const n = { tag, name: m[2], attrs: attributes(closed ? m[3].slice(0, -1) : m[3]), kids: [], empty: closed || VOID.has(tag), up, inner: at, innerEnd: at };
    up.kids.push(n);
    if (n.empty) continue;
    if (tag === "script" || tag === "style" || tag === "textarea") {
      const end = new RegExp(`</${tag}\\s*>`, "gi");
      end.lastIndex = at;
      const e = end.exec(src);
      if (!e) return null;
      n.raw = src.slice(at, e.index);
      at = i = end.lastIndex;
      continue;
    }
    open.push(n);
  }
  words(src.length);
  return open.length === 1 ? root : null;
}

/** [name, value as written, quote]; value null for a name alone. */
const attributes = (text) => [...text.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g)].map((m) => (m[3] !== undefined ? [m[1], m[3], "'"] : [m[1], m[2] ?? m[4] ?? null, '"']));

const styleOf = (n) => (n.style ??= Object.fromEntries(declarations(n.attrs?.find((a) => a[0].toLowerCase() === "style")?.[1] ?? "", true).map(([k, v]) => [k.toLowerCase(), v ?? ""])));
const blank = (n) => n.text !== undefined && !trim(n.text);
const outOfFlow = (n) => /^(absolute|fixed)/.test(styleOf(n).position ?? "");
const inLine = (n) => {
  const d = styleOf(n).display;
  return d ? /^inline/.test(d) : INLINE.has(n.tag) && !/^(left|right)/.test(styleOf(n).float ?? "");
};
const flexOrGrid = (n) => /(flex|grid)/.test(styleOf(n).display ?? "");

/** Spaces and line breaks show in this element's words as they're typed. */
const keepsSpaces = (n) => {
  for (let x = n; x?.tag; x = x.up) {
    const w = styleOf(x)["white-space"] ?? styleOf(x)["white-space-collapse"];
    if (w && !/^(inherit|unset)/.test(w)) return /pre|break-spaces/.test(w);
    if (x.tag === "pre" || x.tag === "textarea") return true;
  }
  return false;
};

const inSvg = (n) => {
  for (let x = n; x?.tag; x = x.up) {
    if (x.tag === "foreignobject") return false;
    if (x.tag === "svg") return true;
  }
  return false;
};

/** Whether what's in `n` can go one to a line without a space showing between any two. */
function canSplit(n) {
  const kids = n.kids.filter((k) => !blank(k));
  if (!kids.length || kids.some((k) => k.text !== undefined) || keepsSpaces(n)) return false;
  if (inSvg(n)) return !SVG_WORDS.has(n.tag);
  if (!n.tag || flexOrGrid(n)) return true;
  const flow = kids.filter((k) => k.tag && !["script", "style"].includes(k.tag) && !outOfFlow(k));
  return !flow.some((k, i) => i && inLine(k) && inLine(flow[i - 1]));
}

// ---------------------------------------------------------------------------------------------
// Writing: pieces as [kind, text]. "t" a tag's name, "a" an attribute's or property's, "v" a value,
// "p" punctuation, "c" a comment, "s" a script, "" words.

function writer() {
  const out = [];
  const put = (kind, text) => text && out.push([kind, text]);
  return { out, put, line: (depth) => put("", `\n${"  ".repeat(depth)}`) };
}

/** "Geist",sans-serif as "Geist", sans-serif: a space after each comma, but not in quotes or a url(). */
const spaced = (v) => (v.includes(",") && !v.includes("\\") && v.length < 4000 ? v.replace(/url\((?:"[^"]*"|'[^']*'|&quot;.*?&quot;|&(?!quot;)|[^)"'&])*\)|"[^"]*"|'[^']*'|&quot;.*?&quot;|,(?=[^\s])/g, (m) => (m === "," ? ", " : m)) : v);

function putDeclaration(w, [k, v]) {
  w.put("a", k);
  if (v === null) return;
  // A quoted name in an attribute reads as 'Geist Mono', not &quot;Geist Mono&quot;.
  if (v.includes("&quot;") && !/['\\]|&(apos|#)/.test(v)) v = v.replaceAll("&quot;", "'");
  w.put("p", ": ");
  w.put("v", spaced(v));
}

function putAttr(w, [name, value, q]) {
  w.put("a", name);
  if (value === null) return;
  w.put("p", `=${q}`);
  w.put("v", value);
  w.put("p", q);
}

/** The opening tag. Answers whether it took several lines. `asIs`: in a line of words, so all on one. */
function putOpen(w, n, depth, asIs = false) {
  w.put("p", "<");
  w.put("t", n.name);
  // The style goes last, so the rest can be read before its lines.
  const isStyle = (a) => a[0].toLowerCase() === "style" && a[1];
  const style = n.attrs.find(isStyle);
  const rest = asIs ? n.attrs : n.attrs.filter((a) => a !== style);
  const list = style ? declarations(style[1], true) : [];
  const wide = !asIs && n.attrs.length > 1 && rest.reduce((a, [k, v]) => a + k.length + (v?.length ?? 0) + 4, 0) > WIDE;
  const tall = !asIs && list.length > 1 && list.reduce((a, [k, v]) => a + k.length + (v?.length ?? 0) + 4, 0) > SHORT;
  const at = wide ? depth + 1 : depth;
  const gap = () => (wide ? w.line(at) : w.put("", " "));
  const putStyle = () => {
    w.put("a", "style");
    w.put("p", `=${style[2]}`);
    list.forEach((d, i) => {
      if (tall) w.line(at + 1);
      else if (i) w.put("p", "; ");
      putDeclaration(w, d);
      if (tall) w.put("p", ";");
    });
    if (tall) w.line(at);
    w.put("p", style[2]);
  };
  for (const a of rest) {
    gap();
    if (a === style) putStyle();
    else putAttr(w, a);
  }
  if (style && !asIs) {
    gap();
    putStyle();
  }
  const nothing = !n.raw && !n.kids.length;
  const closes = n.empty ? !VOID.has(n.tag) : nothing && n.tag !== "svg" && inSvg(n) && !SVG_WORDS.has(n.tag);
  if (wide) w.line(depth);
  w.put("p", closes ? (wide ? "/>" : " />") : ">");
  return { tall: tall || wide, done: n.empty || closes };
}

function putClose(w, n) {
  w.put("p", "</");
  w.put("t", n.name);
  w.put("p", ">");
}

/** Everything exactly as written, coloured. */
function putAsIs(w, kids) {
  for (const k of kids) {
    if (k.text !== undefined) w.put("", k.text);
    else if (k.note) w.put("c", k.note);
    else {
      const { done } = putOpen(w, k, 0, true);
      if (done) continue;
      if (k.raw !== undefined) w.put(k.tag === "textarea" ? "" : "s", k.raw);
      else putAsIs(w, k.kids);
      putClose(w, k);
    }
  }
}

function putCss(w, css, depth) {
  let start = 0;
  let quote = "";
  let round = 0;
  const statement = (end) => {
    for (const d of declarations(css.slice(start, end))) {
      w.line(depth);
      if (d[1] === null) w.put("a", d[0]);
      else putDeclaration(w, d);
      w.put("p", ";");
    }
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "\\") i++;
    else if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end < 0 ? css.length : end + 2;
      if (!trim(css.slice(start, i))) {
        w.line(depth);
        w.put("c", css.slice(i, stop));
        start = stop;
      }
      i = stop - 1;
    } else if (c === "(") round++;
    else if (c === ")") round = Math.max(0, round - 1);
    else if (c === ";" && !round) {
      statement(i);
      start = i + 1;
    } else if (c === "{") {
      w.line(depth++);
      w.put("t", trim(css.slice(start, i)));
      w.put("p", " {");
      start = i + 1;
    } else if (c === "}") {
      statement(i);
      w.line((depth = Math.max(0, depth - 1)));
      w.put("p", "}");
      start = i + 1;
    }
  }
  statement(css.length);
}

function putNode(w, n, depth) {
  if (n.note) return w.put("c", n.note);
  const { tall, done } = putOpen(w, n, depth);
  if (done) return;
  if (n.raw !== undefined) {
    if (n.tag === "style" && trim(n.raw)) {
      putCss(w, n.raw, depth + 1);
      w.line(depth);
    } else w.put(n.tag === "textarea" ? "" : "s", n.raw);
  } else if (canSplit(n)) {
    for (const k of n.kids) {
      if (blank(k)) continue;
      w.line(depth + 1);
      putNode(w, k, depth + 1);
    }
    w.line(depth);
  } else if (n.kids.length) {
    // Words: on a line of their own under a tall tag, where the space around them doesn't show.
    const own = tall && !keepsSpaces(n) && !inLine(n) && !inSvg(n) && n.kids.some((k) => !blank(k));
    if (!own) putAsIs(w, n.kids);
    else {
      const kids = n.kids.map((k) => ({ ...k }));
      if (kids[0].text !== undefined) kids[0].text = kids[0].text.replace(/^[ \t\n\r\f]+/, "");
      if (kids.at(-1).text !== undefined) kids.at(-1).text = kids.at(-1).text.replace(/[ \t\n\r\f]+$/, "");
      w.line(depth + 1);
      putAsIs(w, kids);
      w.line(depth);
    }
  }
  putClose(w, n);
}

/** HTML laid out to read, as coloured pieces (`codeText` joins them, `codeMarkup` draws them). */
export function tidyHtml(src) {
  const root = parse(src);
  if (!root || root.kids.some((k) => k.text !== undefined && !blank(k))) return [["", src]];
  const w = writer();
  root.kids.filter((k) => !blank(k)).forEach((k, i) => {
    if (i) w.line(0);
    putNode(w, k, 0);
  });
  return w.out;
}

/** One layer's CSS declarations, a line each, as coloured pieces. */
export function tidyCss(css) {
  const w = writer();
  declarations(css).forEach((d, i) => {
    if (i) w.line(0);
    if (d[1] === null) return w.put("c", d[0]);
    putDeclaration(w, d);
    w.put("p", ";");
  });
  return w.out;
}

export const codeText = (pieces) => pieces.map((p) => p[1]).join("");

// ---------------------------------------------------------------------------------------------
// Drawing

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])|\b(?:rgb|hsl)a?\([\d\s.,%/]+(?:deg)?[\d\s.,%/]*\)/gi;
/** sans-serif and space-between stay whole where a line wraps. */
const whole = (s) => esc(s).replace(/\b[a-z]{2,}(?:-[a-z]+)+\b/g, (m) => (m.length > 24 ? m : `<span class="cv-w">${m}</span>`));
/** A value, with a dot by each colour it names (drawn by the CSS, so it isn't in what's selected). */
const valueMarkup = (s) => {
  if (s.length > 2000) return esc(s);
  let out = "";
  let at = 0;
  for (const m of s.matchAll(COLOUR)) {
    out += `${whole(s.slice(at, m.index))}<span class="cv-dot" style="--c:${esc(m[0])}">${esc(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + whole(s.slice(at));
};
const size = (n) => (n < 1000 ? `${n} characters` : `${Math.round(n / 1000)} KB`);

/**
 * The pieces as lines of HTML for a <pre>: a wrapped line hangs under its own start, a very long
 * value (a drawing's path, a picture kept in the page) shows its first lines, and a script its size.
 */
export function codeMarkup(pieces, { lines: most = 1500 } = {}) {
  const lines = [[]];
  for (const [kind, text] of pieces) {
    if (kind === "s" && text.length > 400) {
      lines.at(-1).push(["c", `/* ${size(text.length)} of script, included when you copy */`]);
      continue;
    }
    text.split("\n").forEach((t, i) => {
      if (i) lines.push([]);
      if (t) lines.at(-1).push([kind, t]);
    });
  }
  const shown = lines.slice(0, most).map((line) => {
    const text = line.map((p) => p[1]).join("");
    const indent = /^ */.exec(text)[0].length;
    const inside = line
      .map(([k, t]) => {
        // A long word (a web address) starts on its own line and breaks where it must, with no gap above it.
        const run = /[^ ]{20}/.test(t) ? " run" : "";
        if (k === "v") return `<span class="cv-v${run}">${valueMarkup(t)}</span>`;
        return k || run ? `<span class="cv-${k || "text"}${run}">${esc(t)}</span>` : esc(t);
      })
      .join("");
    return `<span class="cv-line${line.some((p) => p[0] === "v" && p[1].length > 240) ? " long" : ""}" style="--in:${Math.min(indent, 24)}">${inside || "\n"}</span>`;
  });
  if (lines.length > most) shown.push(`<span class="cv-line cv-more" style="--in:0">${(lines.length - most).toLocaleString("en-US")} more lines, included when you copy</span>`);
  return shown.join("");
}
