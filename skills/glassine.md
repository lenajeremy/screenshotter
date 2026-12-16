# What Glassine can do

A board is live HTML and CSS, so anything CSS can draw works: grids, gradients, gradient text, blend modes, `backdrop-filter`, `clip-path`, 3D transforms, `corner-shape: squircle`. Glassine adds what's below. Reach for one when it serves the design's idea, not because it's there.

`data-…` goes on an element in `board_write_html`. `{ do: … }` is a change in `board_edit`.

## Light and material

- **Liquid Glass**: `data-glass` bends and lights whatever is behind it.
  - On a frame it's a pane of glass: a card, a button, a nav bar.
  - On text with no background, the letters themselves are glass, in any font, and stay editable: a clock like the iPhone's lock screen, a big number, a headline. `data-glass='{"shape":"box"}'` gives a pane behind the words instead.
  - On an inline `<svg>` it follows the shape's outline, holes included: a logo, an icon, any path.
  - Looks: `{"style":"clear"}`, `"frosted"`, `"tinted"` (the layer's colour tints it); then `refraction`, `depth`, `dispersion`, `frost`, `lightAngle`. It needs a photo, gradient or shader behind it, and letters need to be large and heavy (about 80px and weight 700 up).
- **15 more effects**: `data-effects='[{"type":"bloom"}]'` or `{ do: "effects" }`. Glass and lenses: pattern-refraction (fluted glass), lens-distortion, warp. Movement and melt: moving-blobs, slice-shift, pixel-stretch, gooey-merge. Light and colour: bloom, bokeh-blur, gradient-map (duotone), color-adjust. Print and screen: pixelate, crt-screen, outlines, chromatic-metal (liquid chrome on shapes and text). Settings: `board_read { what: "effects" }`.
- **Shaders**: `data-shader="aurora"` fills a frame with a live WebGL picture. 24 presets (mesh-gradient, grain-gradient, liquid-chrome, halftone, caustics, silk-folds…), or your own GLSL with `{ do: "shader", code }`. List: `board_read { what: "shaders" }`.
- **Masks**: `{ do: "mask" }` shows layers only through another layer: a photo inside words, a fade to nothing.

## Shapes and vectors

- Inline `<svg>` becomes editable parts. Draw or reshape with `{ do: "path" }` (Bezier points or `d`), and combine shapes with `{ do: "boolean" }`: union, subtract, intersect, exclude.
- **Text to vector**: `{ do: "outline" }` turns text into one path per letter, in any font, to reshape, cut or join into a logo. The words can't be retyped after, so do it last.
- Ready-made: `{ do: "shape" }` (arrows, stars, badges, laurels, ratings, ribbons, speech bubbles, sticky notes), and `<img src="sticker:heart">` or `"art:squiggle"`.

## Pictures and video

- Free photos: `<img src="unsplash:misty forest">`. Your own files and URLs are copied onto the board. Video: `<video src="…" autoplay loop muted>`.
- AI images: `board_generate_image`, when no real photo will do.

## Systems

- **Components** with variants and per-copy changes: `data-component`, then `<component name="Button" variant="Kind=Primary">Save</component>`. Change one and every copy follows.
- **Tokens** for colours, type, spacing and radii: `var(--brand)`. **Design systems** share both across boards: `{ do: "library" }`.
- Copy any layer, from any board, with changes: `{ do: "duplicate", items }` or `<clone from="Card">`.

## Motion and prototypes

- `{ do: "interact" }` makes a design clickable: open a screen or an overlay, switch a variant on hover or press, show and hide, scroll, open a link, each with a transition. The person plays it in Preview.

## Bringing work in, checking it, handing it over

- `board_import_website` turns a live page into layers, and `board_import_figma` does the same for a Figma link or `.fig` file.
- `board_read { what: "check" }` finds clipped, overflowing and overlapping layers. `board_screenshot` shows you the result.
- `{ do: "checkpoint" }` before a big change, `{ do: "restore" }` to go back. `board_done` saves your round as a version.
- `board_export` gives PNG or JPEG files, and `board_read { what: "html" }` the code. Explain decisions with `board_comment`.
