# Isometric line art: tested example

File: `isometric-line-art.html`. It is one self-contained file: inline CSS, two inline SVGs and a small script, with Geist and Geist Mono from Google Fonts and no images. Render: `isometric-line-art.png` (1440 wide, deviceScaleFactor 2). The story loop is frozen at 6.78s, so the still shows one issue in mid-air.

The fictional product is Orbit, an issue tracker. All names are invented:
- Acme is the Orbit customer, and its Platform team owns Cycle 24 (Nov 3 – 16).
- Mara Okafor is assigned ORB-1482 and drew the sheet. J. Reyes checked it.
- The sheet is dated 2026-11-13, day 11 of the cycle.

The SVG geometry comes from a generator: 2:1 isometric math projected into paths. The page ships the output, so the drawings are live SVG, sharp at any scale.

## FIG 1.0 Issues flow from triage to cycles to release (stack of planes)

**Claim.** Every issue moves from triage into a cycle and leaves in a release.

**What it shows.** Three slabs stacked and lifted apart, read top to bottom:
- **Triage** (grey line art). 14 issue tiles with dashed "triage" status rings. Three carry a white "needs info" dot. "TRIAGE · 14 NEW" and "3 NEED INFO" are printed on the slab edges.
- **Cycle 24** (the one lit plane, in the accent). Three lanes: Todo, In progress and Done. The only bright tile at rest is the in-progress issue, ORB-1482, which Fig 2 explodes. An empty dashed slot in Todo waits for the next issue.
- **Release 2.8.0** (dimmest). The v2.8.0 bundle is a stack of six sheets. A dimmer 2.7.4 stack sits behind it.

Margin labels on a dashed rail with chevrons read "01 TRIAGE · 14 new · 3 need info", "02 CYCLE 24 · Nov 3 – 16 · 32 of 47 done" (white, accent) and "03 RELEASE 2.8.0 · Shipped Nov 12 · 41 issues". In the frozen frame, one issue has landed in the Todo slot and cooled to the plane's colour. A second is falling, bright, from Done to the release bundle, along a dashed accent flow line.

**Numbers that compute:**
- 14 tiles are drawn for "14 new": 13 resting, plus the one that drops. Three are marked, for "3 need info".
- 32 of 47 done is 68%, on day 11 of 14 (79% of the cycle gone). That is believable for a cycle that is on track.
- 2.8.0 shipped on Nov 12, inside the cycle.

**Learned from:**
- **Linear s02** (FIG 0.1 slab stack): solids filled with the page colour so they hide what is behind them, and three line tones, brightest at the front. Dashed silhouette guides mark the gaps between lifted slabs, the slabs lift apart, and the figure has a mono FIG caption.
- **Raycast s15 / s14:** one part filled in the accent, so the eye finds the live part, and leader labels in mono.
- **Shopify Editions developer plane** (`mobbin/shopify-editions/developer-3d.webp`): the left rail with dots and one current item, and labels joined to the drawing by thin lines.

## FIG 2.0 Anatomy of an issue, exploded (blueprint)

**Claim.** An Orbit issue is one card with five parts: status, priority, assignee, label and cycle.

**What it shows.** An exploded view on a blueprint sheet: rulers, registration marks, an axis triad, a title block and an isometric grid faded by a radial mask.
- **The parts float above their sockets**, each joined to its socket by a dotted drop line:
  - the status puck, the only accent object;
  - the "perf" label chip;
  - three priority bars;
  - the "MO" assignee disc.
- **The card** has real text printed on its top face: "ORB-1482 · BACKEND", the title "Search index rebuild stalls at 92%", "REINDEX · SHARD 11 / 12", a 3/5 sub-issue bar and the due date "NOV 16".
- **The cycle tray** is a dashed phantom (no fill, so the grid shows through), labelled "CYCLE 24 · ACME / PLATFORM".
- **Six numbered balloons** carry the labels: Status, Label, Priority, Assignee, the issue, and Cycle. The issue's label is the one line that reads at 1x: "Search index rebuild / stalls at 92%" at 18px white.
- **Two dimensions:** 320 along the card's front-left edge, and Δz 84 for the lift.
- **The Assemble button** puts the parts back. Hovering a label lights its part.

**Numbers that compute:**
- 92% is shard 11 of 12 (91.7%).
- The 3/5 sub-issue bar fills 58 of 96 units (60%).
- "In progress · 3 days" counts from Nov 10 to the sheet date, Nov 13.
- The card measures 320 × 200 plan units. Δz 84 is both the parts' lift above the card and the card's lift above the tray top (100 − 16).
- The due date is the cycle's last day.

**Learned from:**
- **Raycast s15 / s14:** the exploded window over a dashed tray, with "LIST CONTENT" and "SELECTED ITEM" leaders.
- **Neon s09:** one heavy callout anchored by a leader line to a square marker on the exact box. Here, balloon 5 is anchored to a dot on the card's edge face.
- **Shopify Editions developer plane:** a drafting world of axis numbers, thin callout lines and a grid that runs past the content.

## Techniques and the values that matter

| Technique | Values |
|---|---|
| Projection | 2:1 isometric: `P(x,y,z) = [ox + k(x − y), oy + k((x + y)/2 − z)]`. Fig 1: `ox 440, oy 480, k 1`. Fig 2: `ox 586, oy 452, k 1.2`. Edges sit at 26.565°, so they land on pixels. |
| Rounded rectangles on a plane | Build the plan rectangle with Bézier corners (`0.5523·r` handles), then project each control point. An affine projection keeps them true ellipse arcs. A circle on a plane is an `<ellipse>` with `rx = k·r·√2`, `ry = k·r/√2`. |
| Hidden lines by occlusion | Every solid paints in this order: bottom face, a "band" quad from the left to the right screen extreme (filled, which hides the bottom's back edges), side lines at the two extremes, a dim crease at the front corner, then the top face. Every face is filled with the stage colour (`#08090A` page, `#090B0E` blueprint). Paint solids back to front by `x + y` (the 14 triage tiles are sorted). Paint whatever passes under a plane (a falling token, flow lines) before that plane. |
| Line tones (raised) | `--l-hi #E9ECF1` (16.8:1 on `#08090A`), `--l-2 #B1B6BF` (9.8:1), `--l-mid #80858E` (5.4:1), `--l-lo #555961` (2.8:1), `--l-faint #34373D` (1.7:1, inset rims only). Before: `#D0D6E0 / #8E939C / #5B5F67 / #36383E / #232529`, used 2 to 3.1:1 on most edges. |
| Stroke weights (raised) | Plane silhouettes and top edges 1.25px, plane sides 1px. Card 1.25 / 1. Parts 1 / .75. Tiles, sheets, glyphs, guides, leaders and rims .75px. Before: .5 to .75 everywhere. The SVG renders at about 1:1 (viewBox 1280 in a 1280px column), so these are CSS px: a .5px line at 1x is anti-aliased to half strength. |
| Front-to-back gradient on edges | `linearGradient gradientUnits="userSpaceOnUse"`, vertical from the plane's back corner to its front corner, stops 0 and .55. Triage `#B1B6BF → #E9ECF1`. Release `#80858E → #B1B6BF`. Cycle `#C4521C → #FFB487`. |
| The one lit plane | The top face gets a vertical gradient fill, `#1F0D04` at the back corner to `#4A1D08` at the front. Side band `#150903`, side lines `#FF8A4C`. Lanes are translucent tints, not opaque: `rgba(255,123,57,.07)` fill, `rgba(255,138,76,.42)` .75px stroke. Inset rim `rgba(255,138,76,.28)`. Lane names in mono 6.5px `#FF8A4C`. The only bright tile at rest is `#FF7B39` with an `#FFB487` edge. |
| Text on faces | Top face, reading along plan +x: `matrix(k, k/2, −k, k/2, ex, ey)`. Along plan −y (front-right edge): `matrix(k, −k/2, k, k/2, ex, ey)`. Plane labels are mono 7 to 8.5px, letter-spacing .16em. The card title is Geist 500 at 10 units (12px at k 1.2). Set the size with the `font-size` attribute and keep `font:` shorthand out of those classes: CSS beats the attribute. |
| Margin labels (Fig 1) | Dot `r 1.6` on the plane's right corner, a .75px `#80858E` leader to a dashed rail with `r 3.5` nodes and chevrons. Number and title in mono 11px, .14em, `#B1B6BF` (accent row `#FF7B39`). Value Geist 16px `#C9CDD3`, accent row `#F7F8F8`. |
| Balloon leaders (Fig 2) | Dot `r 1.8` on the exact part, .75px `#B1B6BF` leader (accent `#FF7B39` for status), a `r 9` balloon with a 1px ring and 10.5px mono numeral. Title mono 11px, value Geist 15px `#F7F8F8`. Key value 18px 500 on two lines (22px leading). |
| Line breaks where lines cross | A drafting habit: under each leader and the 320 dimension sits a 7px stroke in the stage colour (`.halo`), and every label has `paint-order: stroke` with a 6px stage-colour stroke. A dashed tray line that passes under a leader breaks cleanly, so the crossing reads as deliberate. |
| Iso-true dimensions | The 320 dimension lies on the card's own plane: extension lines along plan +y, the dimension line along +x, its text on the face matrix, 45° tick slashes. The Δz dimension has extension lines along plan −y from the socket (card top) and from the disc's underside, and a vertical dimension line where they end, at screen x 1000. That puts it in one column with balloon 5. Text is mono 10px `#B1B6BF`. |
| Blueprint stage | `#090B0E`, a 1px `#1B1C20` border, radius 4. Grid at 20 plan units, every fifth line major: `rgba(150,170,210,.075)` and `.15`, .5px, masked by a radial gradient (white to .75 at .5, to 0 at 1). Frame `#2C2F36`. Ruler ticks .75px `#4D515A` (7 / 4.5 / 2.5 long); numbers mono 9px. Title block: 14px name, 7.5px keys, 9.5px values. |
| Phantom tray | No fill, .75px `#80858E`, `3 3` dashes, inset rim `#555961`. Dotted drop lines `1.5 2.5`. |
| Guides between planes | Dashed `2 3`, .75px `#555961`, at the left and right silhouette points only. |
| Motion, Fig 1 | The stack starts collapsed and lifts on scroll: 1.2s `cubic-bezier(.16,.84,.24,1)`, .12s stagger. A 7s loop drops an issue from triage to Todo (delay 1.9s), then one from Done to the bundle (5.4s). The fall is ease-in `cubic-bezier(.55,0,.9,.45)` with a 3px settle. The source tile's edge flashes accent. A dot rides the margin rail in step. The falling tile is a dim tile with a bright twin on top, whose opacity runs 1 → 0 between 24% and 40% of the loop, so a landed issue cools into the plane. Flow lines march (`stroke-dashoffset`, 1s linear). |
| Motion, Fig 2 | Starts assembled and explodes .25s after it enters view. Parts take 1s with the same ease, staggered .25 to .46s; the card leads at .05s. Leaders draw in with `pathLength="1"` and a dash offset (.8s, 1s delay). The halos draw with them, so no gap shows early. Assemble and Explode toggle; `aria-pressed` follows. |
| Reduced motion | The page shows the finished frame: all planes lifted, parts exploded, leaders drawn. Tokens and the rail dot are hidden and the Todo slot waits empty. Nothing animates. |
| Deterministic still | Playwright waits 2.8s, then `document.getAnimations()` → `pause()`, `currentTime = 6780` (the march animation at 0). Token 1 has landed and cooled; token 2 is 70% of the way down to the release bundle. |
| Phone width | Under 900px each plate keeps an 880px SVG inside `overflow-x: auto`, and the page never scrolls sideways. A script opens each plate on its hero (`data-focus` .37 and .5 of its width). The eyebrow wraps between items, not inside them. |

## Lessons: what had to be fixed and why

1. **Linear's 0.5px greys do not carry a drawing that holds data.** The last render used .5 to .75px strokes in `#36383E` to `#5B5F67` on `#08090A` (1.7 to 3.1:1) for most edges. At 1x a sub-pixel line is anti-aliased to half strength, so the planes and tiles nearly vanished. The fix:
   - silhouettes at 1.25px;
   - every tone one step up (the faintest edge in use is now `#80858E`, 5.4:1);
   - `#555961` kept only for guides and creases.

   Linear can stay faint because its figures carry a mood; these carry counts and labels.
2. **Keep occlusion when you raise contrast.** Brighter lines show every mistake in hidden-line order, so every face stays filled with the stage colour and everything is painted back to front. A brighter line drawn in the wrong order is worse than a faint one.
3. **A lit plane needs light, not just colour.** A flat deep-orange top read as brown. A back-to-front gradient on the face, bright gradient edges, and translucent lanes (not opaque boxes) make it read as one lit surface. It is the only accent on the page.
4. **One bright thing at rest.** Falling issues landed bright and stayed bright, so the cycle plane showed two or three hot tiles. Each one now cools into the plane once it lands, so at rest the only bright tile is the in-progress issue. The light that moves is the issue in flight.
5. **A line can be right in 3D and still wrong on the page.** The dashed guide at the front corner is geometrically visible, but it ran straight through the lit plane's tiles and the release bundle. Keep only the silhouette guides.
6. **Break crossings on purpose.** A leader that has to cross the phantom tray, or a dimension that spans it, gets a stage-coloured halo under it. Labels get a `paint-order` stroke. It reads as a draughtsman's break, not an accident.
7. **Draw dimensions in the projection.** Screen-horizontal extension lines on a vertical dimension looked like a UI annotation. Extension lines along a plan axis are what make it read as an engineering figure. Placing the dimension and balloon 5 in one column (x 1000) cleared the clutter at the card's corner.
8. **The key line needs room more than one line.** At 18px, "Search index rebuild stalls at 92%" did not fit in the right margin on one line. The choice was to break it in two or to route the leader across the tray. Two lines at 18px won.
9. **Print real text on the face.** Skeleton bars where the title belongs are a tell. The card now carries the real title and "REINDEX · SHARD 11 / 12", which is also where 92% comes from.
10. **Drawn counts must match labelled counts.** The triage plane drew 9 tiles under a "14 new" label, so it now draws 14 and marks 3. Dates must agree too: "32 of 47 done" on Nov 13 was implausible for a cycle running Nov 10 – 23 (day 4). Cycle 24 now runs Nov 3 – 16 everywhere it appears.
11. **Freeze the loop, don't race it.** A screenshot after a fixed wait caught the tokens at random points. Pausing every CSS animation at a chosen `currentTime` makes the still a designed moment: one issue landed, one in flight.
12. **A fixed-ratio plate needs a phone plan.** At 390px the 1280-wide drawing scaled to 0.27x, with 4px labels. The plate now keeps a readable width, pans inside its frame and opens on its hero.

## Checklist result (final render)

| Item | Result |
|---|---|
| Claim in one sentence, proved with the caption covered | Pass. Fig 1: three labelled planes, with issues seen moving from one to the next. Fig 2: five parts lifted off their sockets, each numbered and named. |
| One invented company and person, reused | Pass. Orbit, Acme / Platform, Cycle 24 in both figures. Mara Okafor is the assignee and drew the sheet. ORB-1482 is the bright in-progress tile in Fig 1 and the exploded card in Fig 2. |
| Numbers odd, specific, and they compute | Pass (after fixes). 14 drawn tiles with 3 marked. 32/47 = 68% on day 11 of 14. 11/12 shards = 92%. 3/5 = 60% bar. 3 days from Nov 10 to Nov 13. Δz 84 = 100 − 16. |
| One awkward truth and one live state | Pass. "Stalls at 92%" and "3 need info". The issue frozen mid-drop; hover a label to light its part; Assemble toggle. |
| Hero object is brightest, nearest, the only accent | Pass. Fig 1: the lit Cycle 24 plane, with the in-progress tile the only solid-bright object at rest. Fig 2: the status puck, the only filled and saturated part. |
| One line reads at 1x (16 to 28px, full contrast) | Pass. Fig 1 "Nov 3 – 16 · 32 of 47 done" at 16px `#F7F8F8`. Fig 2 "Search index rebuild / stalls at 92%" at 18px 500 `#F7F8F8`. |
| Leaves its frame (crop + fade); one layer breaks the edge | Deliberate exception for this family. Like Linear s02, Fig 1 is a figure on the page with no frame. Fig 2's grid dissolves into the stage through a radial mask. An engineering plate shows the whole part, because dimensions need both ends. Nothing is cropped. |
| No crop cuts the key word; art fills 60%+ of the cell | Pass. Fig 1 drawing and labels span 70% of the width and 90% of the trimmed viewBox height. Fig 2's drawing and labels fill the sheet inside the title block and rulers. |
| Rings and hairlines instead of black shadows on dark; rear layers weaker | Pass. No drop shadows. Front-to-back edge gradients; the release plane is the weakest, triage the strongest. |
| One accent; stage lit from the brand, UI borrows it once | Pass. Orange `#FF7B39` only on the cycle plane, its tiles, the flow lines and the status puck with its leader. |
| Relation drawn on the object; wires end on nodes; no accidental crossings | Pass. Every leader starts on a dot on its part and ends at a balloon or rail node. Drop lines end in sockets. The two crossings that cannot be avoided (leader 5 over a guide, the 320 dimension over the tray) are broken by halos. |
| Still complete; motion explains; reduced motion shows the end state | Pass. Frames at +0.25s, +0.9s, +2.6s, +3.4s and +6.3s (Fig 1), and at +0.15s, +0.7s, +1.4s and assembled (Fig 2), each read as a complete drawing. The reduced-motion render is the finished frame, with nothing moving. |
| Live HTML/CSS/SVG, sharp at 2x; one shell, one radius family, one shadow scale | Pass. All SVG. Radii 16 (planes), 14 (card), 4.5 to 5 (tiles, sheets), 9 to 12 (rims, lanes). No shadows. |
| Holds up next to the references | Pass. Next to Linear s02 it keeps the page-colour occlusion and lifted stack, and reads at 1x where Linear's 0.5px figures do not. Next to Raycast s15 it adds what Raycast lacks: real data on the faces, numbered leaders, iso-true dimensions and a title block. |
