# Board recipes

The exact Glassine board calls for the website-design skill. The board is real HTML
and CSS that the person watches you build in Glassine.

## How boards read HTML

- **Inline styles only** (`style="…"`): no classes, no `<style>` blocks, no scripts.
- Lay out with flexbox: `display:flex`, `flex-direction`, `gap`, `padding`,
  `align-items`. Block elements become flex columns.
- Words go in text elements (`p`, `h1`–`h6`, `span`). Inline `<svg>` for icons and line art.
- `data-name="…"` names a layer. Name everything you'll comment on or come back to.
- `<img src>` takes an **absolute file path** (the board copies the file in, so it stays
  when the original moves) or a URL (kept as a link, which breaks if the link expires).
  With a width and no height, the picture keeps its own shape. With both, it's
  `object-fit: cover`.
- Every `board_write_html` returns the new layers' ids and outline. Keep the ids: comments,
  edits and exports need them. `board_read` with `what: "tree"` lists them again.

## 1. Set up the board

```
board_create  { name: "Acme website" }
→ { id, page: { id: "<page-1>", name: "Page 1" } }

board_edit { board: "<id>", changes: [
  { do: "page", id: "<page-1>", name: "Mood board" },
  { do: "page", name: "Design" }
]}

board_read { board: "<id>" }       → the page ids for "Mood board" and "Design"
```

## 2. Pictures for the references

- **From the library:** `board_design_guide { path: "linear/frames/0010.jpg" }` shows the picture
  and says where it's kept on this computer. Use that absolute path in `<img src>`. A site's full
  page is `<site>/page.jpg`, its first screen `<site>/hero.jpg`, a 2x screen of an illustration page
  `<slug> sNN`.
- **From a live site:** `board_import_website { url, page: "<research page>", width: 1440 }` brings
  it in as layers; `board_export` the part you want as a PNG and use that file in `<img src>`.
- **From the web:** a picture's URL works in `<img src>` (kept as a link, which breaks if the link
  expires); a file on disk is copied into the board and stays.

Keep a list of where each reference came from in `design/references/README.md`.

## 3. The References artboard

The artboard, with its title only (no subtitle or sentences: those go in comments):

```
board_write_html { board, page: "<mood-board page>", html: `
<div data-name="References" style="width:2400px;height:fit-content;display:flex;flex-direction:column;gap:72px;padding:80px;background:#f5f4f0;">
  <p data-name="Title" style="font-family:Inter;font-size:40px;font-weight:600;letter-spacing:-0.02em;color:#151515;">Acme · references</p>
</div>` }
```

Then a row per section, one call each (`target` = the References artboard's id):

```
board_write_html { board, target: "<references>", html: `
<div data-name="Hero row" style="display:flex;flex-direction:column;gap:20px;">
  <p style="font-family:Inter;font-size:18px;font-weight:600;color:#151515;">Hero</p>
  <div style="display:flex;gap:32px;align-items:flex-start;flex-wrap:wrap;">
    <div data-name="Linear · hero" style="display:flex;flex-direction:column;gap:10px;">
      <img data-name="Linear hero" src="/abs/path/design/references/01-linear-hero.webp" style="width:720px;border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,0.06),0 8px 24px rgba(0,0,0,0.08);">
      <p style="font-family:Inter;font-size:14px;color:#55534e;">Linear</p>
    </div>
    <!-- 1–3 more references -->
  </div>
</div>` }
```

Widths: 720px for whole sections and pages, 480px for small details. For a very tall
capture (a full page), give it a height too (about 1100px) with `object-position:top`,
so the row shows its top.

## 4. The Direction artboard

Set the tokens first. The values below are placeholders. Choose real ones for this
product, from the references and the brief: neutrals, one accent, fonts picked on
purpose.

```
board_edit { board, changes: [
  { do: "token", name: "--bg",        value: "<background>" },
  { do: "token", name: "--surface",   value: "<cards, panels>" },
  { do: "token", name: "--ink",       value: "<main text>" },
  { do: "token", name: "--muted",     value: "<secondary text>" },
  { do: "token", name: "--line",      value: "<borders, dividers>" },
  { do: "token", name: "--accent",    value: "<the one accent>" },
  { do: "token", name: "--font-head", value: "<heading family>" },
  { do: "token", name: "--font-body", value: "<body family>" },
  { do: "token", name: "--radius",    value: "<e.g. 10px>" }
]}
```

Then the artboard, built from the tokens (palette row, type specimens, radius and spacing),
beside the References artboard. Labels only (names, hex values, sizes), no sentences:

```
board_write_html { board, page: "<mood-board page>", html: `
<div data-name="Direction" style="width:1200px;height:fit-content;display:flex;flex-direction:column;gap:48px;padding:80px;background:var(--bg);">
  <p style="font-family:var(--font-head);font-size:40px;font-weight:600;color:var(--ink);">Direction</p>
  <div data-name="Palette" style="display:flex;gap:16px;">
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div style="width:120px;height:120px;border-radius:var(--radius);background:var(--accent);"></div>
      <p style="font-family:var(--font-body);font-size:13px;color:var(--muted);">Accent · <hex></p>
    </div>
    <!-- one per colour token -->
  </div>
</div>` }
```

Add a type specimen group next (the heading font at 64/40/24px, the body font at 18/15px,
each with its size written beside it), then radius and spacing.

## 5. Comments

```
board_comment { board, on: "<layer id>", reply: "…" }
```

Few comments, each one clear. The whole budget:

| Where | How many | On which layer |
| --- | --- | --- |
| Mood board | one per section row | the row (`data-name="Hero row"`), never each screenshot |
| Direction | one | the Direction artboard |
| Heroes | one each | the hero artboard |
| Desktop page | one per section | the section's frame |
| Mobile page | one in all | the mobile artboard |

Each comment is two or three plain sentences: what you decided and why. Write it the way
you'd say it to the person sitting next to you. No labels ("Taking:", "Used in:"), no
links (they're in `design/references/README.md`), no shorthand.

A mood board row:

> All three of these heroes open with one short line saying what the product does, and a
> single button under it. Pier's hero will do the same. I'm leaving out the busy
> screenshots they put beside the text, so the headline is the first thing you read.

The Direction artboard:

> The colours come from the calm, dark pages of Railway and Linear: near-black
> backgrounds and one orange for buttons and links. It keeps the page technical without
> being loud.

A section of the design:

> Three features, one sentence each, separated by thin lines instead of cards. Cards
> would make them look like a template; the lines keep the page light and easy to scan.

Never resolve threads: only the person resolves.

## 6. Heroes and the page

Each hero is an artboard on the Design page. Build it in groups: the artboard, then the
nav, then the headline block, then the visual.

```
board_write_html { board, page: "<design page>", html: `
<div data-name="Hero A: Quiet product" style="width:1440px;height:900px;display:flex;flex-direction:column;background:var(--bg);overflow:hidden;"></div>` }

board_write_html { board, target: "<hero A>", html: `
<div data-name="Nav" style="display:flex;align-items:center;justify-content:space-between;padding:24px 64px;">…</div>` }
```

The full page: `width:1440px;height:fit-content`, built top to bottom, a section per call.
Mobile: `width:390px;height:fit-content`.

**Components.** Check what already exists with `board_components { board }` (and `board_components { board, component: "Button" }` for its variants, overridable slots, and layer ids). Build repeated elements once (with `data-component` in HTML or `{ do: "component", id }`, and `{ do: "componentSet" }` / `{ do: "variant" }` for variants), then reuse them directly in HTML or `board_edit`:

```
board_write_html { board, target: "<frame>", html: `
<component name="Button" variant="Kind=Primary">Start free</component>
<component name="Card"><set name="Title">Revenue</set><set name="Body">Up 14%</set></component>` }

board_edit { board, changes: [
  { do: "copy", of: "Button", variant: { Kind: "Primary" }, into: "<frame>", set: { Label: "Start free" } }
] }
```

Edit a component directly (with `board_edit` using its layer ids, or `board_write_html { target, position: "replace" }`) to update every copy while keeping each copy's own overrides.

**Visuals.**
- The product's own screenshots: `<img src="/abs/path.png">`. A live web app's screen can come
  in with `board_import_website` (as layers you can restyle) or from a browser you drive.
- Photos: `<img src="unsplash:coffee shop interior">` (`#2` for the second result). The result
  names the photographer: credit them on the site.
- Generated images, only when nothing above has the picture (production.md): `board_generate_image { board, prompt, into, width, aspect }`, or
  `<img src="gpt-image:…">` / `src="nano-banana:…"` in the HTML. `reference` edits an image layer
  you already have, which keeps a set consistent.
- Line art and stickers: inline `<svg>`, or `src="art:squiggle"` / `src="sticker:heart"`
  (Glassine's instructions list their names).

## 7. Check, finish, show

```
board_screenshot { board, nodes: ["<section>"] }                     # while building: a quick look after each section
board_read { board, what: "tree", node: "<artboard>", measure: true }  # real sizes, to find overflow
board_done { board }                                                  # before you stop for review
board_export { board, nodes: ["<hero A>", "<hero B>"], scale: 1, format: "png" }
```

The person sees the board live. Open the exported files yourself when you review them.

`board_screenshot` shrinks every picture to 1400px on its long side (`maxEdge`, at most
2400), so a whole page comes back as a thumbnail. Use it for quick looks while building.
For review, export full-size pictures as [critic.md](critic.md) describes.

## 8. Reading feedback

```
board_comments { board: "<id>", all: true }    # every open thread, tagged or not
board_comment  { board, comment: "<thread id>", reply: "Done: tightened the headline to one line and …" }
```
