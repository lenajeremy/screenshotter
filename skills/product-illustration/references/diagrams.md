# Diagrams, charts, graphs and line art

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product pages draw node graphs, workflow graphs, integration maps, architecture diagrams, charts, timelines, isometric figures and globes in code, and what makes them look precise and expensive instead of like clip art.

Sources: the theme extract (54 of the 59 pages have a section on this theme; Arc, ClickUp, Windsurf, Granola and Notion Calendar do not), the page index, the full studies where the extract was thin (ClickUp, Warp, Neon, Loops, Railway, Linear, Raycast, Dub, Vercel Observability, Stripe Radar, Stripe Connect, Ramp, Clerk, Cal.com, Linear Customer Requests), and about 45 screens opened and cropped to check claims. Screen references are `slug sNN`.

## The short version

1. The best diagrams are the product itself, drawn at true size. Railway's architecture diagram is its real project canvas, zoom controls included (railway-com s03). Loops' workflow is its real builder, Human/Agent toggle included (loops-so s02). A drawing *about* the product loses to a rebuild *of* the product.
2. Every node and every line carries a real word or number. "Audience filter / by !activated". "frontend-prod.up.railway.app / Deployed just now". "Load ↓ Compute ↓ Idle → $0". No "Service A", no "Data".
3. Lines are 1px, grey, 12 to 20% darker than the stage, with rounded elbows or horizontal-tangent curves, and almost never arrowheads. Charts use 1.5px. Isometric figures use 0.5px.
4. The geometry states the claim. Polar's hatch fills exactly the gap between revenue and cost, so the hatch *is* the margin (polar-sh s00). Dub's funnel narrows from 7.2K to $506 (dub-co s05). Neon draws the same traffic twice, red where it breaks the limit, green where it scales (neon-com s10).
5. One thing is lit. One selected node, one coloured wire, one red spike, one filled part in a grey drawing. Everything else stays grey.
6. Edges dissolve. Dot grids, line fields and wires fade into the stage through masks, so the diagram looks like a crop of a bigger system.
7. The weak versions are rasters (blurry at 2x, cannot animate), logo walls with no wires, hubs with no focal mass, and lines so faint they vanish.

---

## 1. The patterns

| # | Pattern | Pages | Which (best screens) | Works best |
|---|---|---|---|---|
| 1 | Hub-and-spoke integration map (many logos wired to one product tile) | 13 | Stripe s13, ClickUp s09, Cal.com s08, Mixpanel s08, Amie s12, Dub s10, GitBook s02, Linear Customer Requests s01, Retool s05, Vercel Observability s06, xAI, Slash s09, Clerk s03 | Both. Dark pages get a glow or metal chip under the hub (ClickUp, Slash, Stripe). Light pages need the hub to be the one dark mass (Cal.com) or the one colour (GitBook orange). Any product that "connects to your tools". |
| 2 | Product-canvas graph (the product's own workflow or architecture editor, rebuilt in DOM) | 8 | Loops s02, Attio s05, Railway s03 and s10, Render s00, Weavy s01 and s16, Shopify Editions flow card, Customer.io builder, Neon s02 | Light for marketing and CRM automation (Loops, Attio, Shopify, Customer.io). Dark for infra (Railway, Neon). Only when the product really has a canvas. |
| 3 | Schematic flow or callout chain (input, step, result, values on the wire) | 9 | Stripe Connect s00 and s10, Stripe Tax s00, Stripe Radar s00, Trigger.dev s04, Tuple s07-s08, incident.io s04, Ramp s06-s08 and s14, Dub s05 | Payments and fintech (money moving), dev tools (event, file, code). Light and dark. |
| 4 | Layered system diagram (nested boxes, stacks, arcs, loops) | 8 | Neon s09, Warp s07, incident.io s06, Stripe Radar s01-s02, Cloudflare s05, GitBook s03, Orb s03, Attio s04 | Infra and platforms explaining "how it works inside" or "one core, many layers". Light pages more than dark. |
| 5 | Product charts (line, area, step, bar, stacked, scatter, beeswarm, heat map, funnel) | 25 in code, 5 raster | Code: Stripe, Hex, Linear, Loops, Railway, Stripe Connect, Stripe Radar, Stripe Billing, Attio, Dub, Mixpanel, Neon, Polar, ReadMe, Render, Resend, Vercel Observability, Framer, Warp, Trigger.dev, Stripe Payments, Raycast Pro, Better Stack, Orb, xAI. Raster: Notion AI, Slash, Lemon Squeezy, Customer.io, Warp's scatter | Everywhere. Analytics, billing, observability. Best when the chart has one story (dip and recovery, spike, before/after). |
| 6 | Timelines and Gantt | 7 | Linear s05, Trigger.dev s05, Vercel Observability s06, Resend s05, xAI waveform, Tines s00 scrubber, Amie s00 | Planning, tracing, billing by time. |
| 7 | Isometric and technical line art (and flat wired objects) | 6 iso, 3 object | Iso: Linear s02-s03, Raycast s14-s17, Hex s08 and s13, GitBook s03, Shopify blueprint plane, Better Stack s03 (raster). Objects: Clerk s02-s04, Hex s13, Tines s02 | Abstract claims that have no UI ("purpose-built", "secure", "extensible"). Dev-tool brands. Dark (Linear, Raycast) and light (Hex, GitBook). |
| 8 | Dot-matrix globes, particle fields, radial bursts | 11 | Stripe s02, s05, s06; Ramp s00, s14; Neon s07; Cloudflare s01; Mercury s09; Plain s00; Vercel Observability s08; Attio s14; incident.io s07; Polar; Hex s01 | "Global", "many small events", "one hub reaching everything". Pale stages (Stripe, Plain, Vercel, Ramp) more than dark. |
| 9 | Type-set glyph diagrams (mono text as the drawing) | 5 | Warp s00, Raycast Pro s06, Trigger.dev s04, Orb s03, Neon s09 | Engineering brands with a terminal voice. |
| - | Weak variant: logo wall posing as integration diagram (no wires) | 7 | Ramp s03, Campsite s06, Stripe Tax logo river, Customer.io grid, Granola logo row, Render logo band, Plain connected agents | The studies flag every one: "says logos, not how data moves". |

Stage and chrome patterns that sit under the diagrams:

| Pattern | Pages | Which |
|---|---|---|
| Dot grid behind the diagram | 14 | Stripe s13, Hex, Loops, Railway, Ramp s14, Stripe Connect s10, Attio s05, Shopify, Raycast, Warp, Mixpanel, Dub s02, Neon (inside charts), Trigger.dev (cross pattern) |
| Hairline square grid or blueprint plane | 8 | Stripe Radar s00, Render s04, Shopify blueprint, ReadMe, Weavy, Dub hero, Vercel blue slab, Raycast cells |
| Drafting marks (corner ticks, crop marks, tick marks on rules, dashed column rails) | 6 | Raycast s15 (grid lines run past the cells), Hex (corner crop marks on the nav and frame), Warp s04 (ticks where column lines meet rules), Cloudflare (square corner handles), ReadMe (square handles at crossings), Stripe (dashed page column guides) |
| Figure captions (FIG labels, bracketed mono captions) | 5 | Linear "FIG 0.1", Raycast "FIG_02", Warp "[ fig. 4 · quality loop · sample run ]", ReadMe "FEA. [0n]", Trigger.dev mono node labels |

By product type:
- Infra and dev tools (Railway, Render, Neon, Trigger.dev, Warp, Vercel, Raycast): schematic, mono labels, square or 2 to 4px corners, hatching, step charts, FIG captions.
- Payments and fintech (Stripe family, Ramp, Polar, Slash, Lemon Squeezy): values on connectors, callouts that escape a card, globes, money splitting.
- Marketing, CRM, scheduling (Loops, Attio, Customer.io, Cal.com, Dub): product-canvas workflow graphs and integration hubs on light dot grids.
- Data and analytics (Hex, Mixpanel, Dub, Polar): charts with one story, often with a frozen tooltip.

---

## 2. The techniques, with real values

### 2.1 Stages

Dot grids (pitch, dot, colour):

| Page | CSS | Pitch |
|---|---|---|
| Loops s02 (light) | `radial-gradient(#E9E8E6 .85px, transparent .85px)` on `#FDFDFC` | 22px |
| Warp (light) | `radial-gradient(circle at 1px 1px, rgba(26,21,34,.07) 1px, transparent 0)`, masked `linear-gradient(#000 0, #000 60vh, transparent 200vh)` | 22px |
| Attio s05 (light) | `#f7f7f8 radial-gradient(#d9dce3 1px, transparent 1px)` | 16px |
| Stripe Connect s10 (light) | `radial-gradient(rgba(203,214,224,.35) 18.75%, transparent 0)` | 16px |
| Shopify flow card (light) | `radial-gradient(#c9c9c9 1px, transparent 1.2px)` on `#f6f6f4` | 16px |
| Ramp s14 (light) | `radial-gradient(rgba(0,0,0,.1) 1px, transparent 1.5px)` on `#f4f2f0` | 28px |
| Hex (light) | `background:#8a8290; mask: radial-gradient(#fff, #fff 1px, transparent 1px)` at opacity .5 | 12px |
| Railway s03 (dark) | `#0f0e17 radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)` | 16px |
| Raycast s15 (dark) | `radial-gradient(#1d1e21 1px, transparent 1px)` | 16px |
| Stripe s13 (dark) | SVG tile `<rect width=2 height=2 fill=#30437F>` in a 10x10 tile, opacity .46, mask `linear-gradient(transparent, #737373 50%, transparent)` on `#0D1738` | 10px |

So: pitch 16 to 22px for node canvases, 10 to 12px for dense technical art, 28px for big chips. Dot 0.85 to 2px. Dot alpha 7 to 35%. On dark pages the dot is 7% white or a navy a step lighter than the ground.

Line grids:
- Stripe Radar s00: `linear-gradient(rgb(24,38,89) 1px, transparent 1px), linear-gradient(to right, rgb(24,38,89) 1px, transparent 1px)` on about `#0A0F3C`. Barely lighter than the ground, so it reads as texture. A `blur(200px)` indigo/pink glow at opacity .5 tints it around the card.
- Render s04: 24px grid `linear-gradient(90deg, #0d0d0d14 1px, transparent 1px), linear-gradient(#0d0d0d14 1px, transparent 1px)`, masked `radial-gradient(54% 330px at 50% 100%, #000, #000000b3 38%, #00000040 70%, transparent)` so it rises from the chart.
- Shopify blueprint plane: `perspective:1200px; transform: rotateX(55deg)` on a 48px grid of `#ffffff0d` lines.
- Neon s09: vertical rules `repeating-linear-gradient(90deg, #0000 0 11px, #0001 11px 12px)` behind the mint diagram.

Edge dissolves (every strong diagram has one):
- Stripe s13: dot grid fades top and bottom; a row of empty dashed slot boxes under "Orchestration" fades out too.
- ClickUp s09: hub lines masked `radial-gradient(80% 70%, #000 30%, transparent 75%)`.
- Linear s05: `mask-image: linear-gradient(to top, transparent 0, #000 300px), linear-gradient(to left, transparent 0, #000 560px), linear-gradient(to right, transparent 48px, #000 448px)` with `mask-composite: intersect`.
- Dub s05: funnel panel `mask: linear-gradient(black 75%, transparent)` plus a horizontal `linear-gradient(90deg, transparent, black 20%, black 80%, transparent)`.
- Ramp s03: logos `radial-gradient(60% 55% at 50% 53%, #000 50%, rgba(0,0,0,.9) 50%, rgba(0,0,0,.15) 80%, transparent 100%)`.
- Vercel Observability: an absolute 20% bottom div `linear-gradient(transparent, #fafafa)`.

### 2.2 Lines and connectors

Weights:
- 0.5px: Linear isometric strokes (linear-app s02).
- 1px: almost every connector (Loops, Attio, Railway, Stripe s13, Slash, Linear Customer Requests, Weavy, Mixpanel, Retool, Neon, GitBook).
- 1.2 to 1.5px: Cal.com hub fan 1.5, xAI 1.2, Vercel fan-out 1.5, and chart lines (Stripe Connect, Attio, Render, Warp, Polar, Railway, Vercel Observability, Notion AI all 1.5).
- 2px: incident.io wires, but in a pale beige `#E6DCCD` on `#F8F5F0` so they stay quiet; Hex node chart 2px.
- 3px: Vercel Observability's anomaly chart only, the one hero chart (`stroke-width="3"`, round joins).
- 14px: Amie's integration "pipes" in `#ececec` with round caps, a soft alternative to hairlines.

Colour: a line is 12 to 20% darker than its stage, never black.
- Light: `#D9D8D5` on `#FDFDFC` (Loops), `#c9ccd3` on `#f7f7f8` (Attio), `#c9cdd3` (Cal.com), `#c9ced1` (Weavy), `#ddd` (Vercel), `rgba(0,0,0,.25)` (Retool).
- Dark: `#44435a` on `#0f0e17` (Railway), `#3a3b40` (Slash), `rgba(255,255,255,.15)` (Linear Customer Requests), `#4A5FD0` on `#0D1738` (Stripe s13, tinted to the brand).
- On a saturated gradient: `rgba(255,255,255,.7)` (Mixpanel s08).
- Colour on a line means state: Stripe Connect cyan `#10e2f4` for the customer leg; Trigger.dev one hue per pattern; Neon black for flow; GitBook orange `#ff5a1f` dotted for everything because orange is the brand.

Dash arrays:
- `1 4` with `stroke-linecap: round` gives round dots (Stripe s13).
- `1.5 3` (GitBook), `2 2` (Trigger.dev, the branch not taken), `2 3` (Polar's cost line), `3 3` (Railway connectors, Trigger.dev crosshair), `3 4` (xAI), `3 5` (Ramp).
- Dashed means "possible", "optional" or "not yet": Railway's private-network links, Trigger.dev's untaken branches, Stripe s13's empty slots, Vercel's dashed source pill versus solid destinations.

Routing:
- Orthogonal with rounded elbows: Loops (`Q` corners r=8), Attio (r=12), Slash (r=12), incident.io (r=20 arcs), Linear Customer Requests (quarter circles), Stripe s13 (about 8px).
- Cubic curves with horizontal tangents at both ends: Cal.com, Weavy (`M255 185 C 330 185, 320 232, 395 232`), Mixpanel, Retool, Amie.
- Bus lines: ClickUp s09 runs about eight parallel S-curved traces per side into a bracketed hub, more lines than logos. The logos sit *on* the bus. It reads as infrastructure, not a clip-art star.
- Cal.com s08 lands its curves at different heights along the hub's edge (spread over about 60% of its height), so the fan never knots into one point.
- Linear Customer Requests s01: wires drop from each tile's port dot, turn along a bus, merge into one trunk, and the trunk runs down into the next section.

Ends:
- Nothing (Loops, Railway, Cal.com). This is the most common choice on the best pages.
- Port dots: Weavy 10px `#d5d8da` with 1px white border at the node edge; Linear Customer Requests indigo dots under each tile; GitBook r=3 solid junction dots; Stripe Connect 8px dots with 1px white border and `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)` (a bead).
- Arrowheads: small and solid when used at all (Neon, Trigger.dev triangles about 5px; Attio "tiny arrowheads"; Dub uses a hollow start circle and a 5px open chevron).

Labels on lines:
- Neon s09: mono "reads", "writes", "WAL" beside the arrows.
- Stripe Connect s00: white price pills (`€430.00`, 11px/500, letter-spacing .18px) sit on the connector.
- Dub s10: a "Lead created" pill on the wire.
- Trigger.dev s04: "ACTION" above and "FEEDBACK" below a loop, in dim mono.

Gradient and lit lines:
- Vercel Observability s06: fan-out stroke is a gradient from `#555` at the trunk to `#ddd` at the arrowheads.
- Orb s03: the arc stroke fades out toward its ends.
- Slash s09: one lit gradient segment travels down a wire under the metallic hub.
- GitBook s03: one orange segment of the dotted loop track is solid and lit.
- Stripe Connect s10: chevrons march along each leg, each with its own gradient (`#0073e6` to `#0cc2ff`; `#fcd669` to `#5ae6e6` for the fee leg), keyframes `connectFlowDiagramArrowsLinear`.

### 2.3 Nodes

| Page | Size | Radius | Fill and border | Shadow | Active state |
|---|---|---|---|---|---|
| Loops s02 | 200x56 (42 for the end node) | 10px | `#FDFDFC`, 1px `#E9E8E6` | `0 2px 6px rgba(28,25,23,.055)` | 1px near-black `#21201C` border, nothing else |
| Attio s05 | 216x74 | 15px | white | `0 1px 3px rgba(0,0,0,.04), 0 0 2px rgba(28,40,64,.18)` | shadow off, 1px `#266df0` border, a blue "Trigger" tab on the top edge, a green "Triggered" tick |
| Render s00 | about 66px tall | 4px | white, 1px `#ddd` | `0 1px 1px #0000000d, 0 10px 12px #00000038` | 1px `#6c35f5` plus `0 0 0 3px #6c35f524` focus ring, "Deploying" |
| Railway s03 | 160 to 225px wide | 8px | `#1b1a26`, 1px `#2a2937` | none | spinner and "Deploying..." text; docked second strip for a volume |
| Stripe s13 | chips | 4px | `#533AFD`, text `#F2F7FE` | `0 14px 21px -14px rgba(3,3,39,.25)` | the Stripe tile: 80px, 6px radius, `linear-gradient(288deg, #0D1738, #4032C8)` |
| Stripe Connect s10 | 50px circle | 50% | white | `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)` | role colour in the icon |
| Trigger.dev s04 | text boxes | 2px | tinted fill `#13200a`, 1px `#a8ff3c` | none | tinted fill and border; others `#14161a` with `#4a4d55` |
| Linear Customer Requests s01 | 66px tiles | about 8px | outline only | none | indigo port dot |
| Cal.com s08 | 46px tiles, 96px hub | about 10px, hub 20px | white tiles, dark hub | soft | the hub is the only dark thing |
| Mixpanel s08 | 77px tiles, 154px orb | 12px | `linear-gradient(0deg, rgba(255,255,255,.2), rgba(255,255,255,.5))` | `inset 0 3px 4px rgba(255,255,255,.15), 0 30px 60px rgba(21,0,64,.2)` | orb `linear-gradient(0deg, rgba(255,255,255,.3), #5f41cf 78%)` |
| ClickUp s09 | 40px logo discs | 50% | `rgba(226,232,255,.04)`, 1px `rgba(226,232,255,.1)`, `backdrop-filter: blur(5px)` | conic glow under the hub, `blur(28px)` | "MCP ONLINE" mono pill `rgba(255,255,255,.12)`, radius 100px |
| Slash s09 | pills | 999px | dark | none | hub chip `linear-gradient(#d4d5da, #8f9096)`, `0 10px 20px rgba(0,0,0,.4), inset 0 1px 0 #fff` |
| Neon s09 | boxes | 0 | mint `#cae6dc`, 1px `#5d9985` | none | ghost child branch at opacity .45 with 135deg hatching |

Node content pattern (every product-canvas page): a 14 to 16px icon at left, a 14px semibold title, a 12 to 13px grey second line with a real value. Railway adds a third line with a status tick. Attio adds a status chip above the node.

Node grid: Loops uses a 276px column stride and about 26px vertical gaps. Nodes snap to the dot grid. Nothing sits at a random position.

### 2.4 Hubs

- Light page, hub is the one dark mass: Cal.com s08 (96px near-black tile with "Cal"), Dub s10 (`linear-gradient(#4a4a4a, #111)` tile inside a 7px-padded white ring).
- Dark page, hub is lit: ClickUp s09 (blue-pink-orange conic gradient blurred 28px under the Brain mark, inside bracket corners with a gradient on the sides), Slash s09 (bright metal chip), Stripe s13 (indigo gradient tile).
- Gradient page: Mixpanel s08 (violet orb, white-glass tiles).
- Orbit hubs: Attio s04 (concentric 1px `#d9dce3` rings, green chips "ICP: 98"), Orb s03 (120px `#130f0b` disc "ACTIVE PRICING", mono chips at .12em tracking), Hex s01 (arcs from below the headline with glass logo bubbles, "?" marks and 6px grey squares along them).
- What fails: Cal.com's study calls its hub "flat for the centre-piece" (no glow). Amie's is "flat and static; no animated flow, no glow". A hub with tiles and lines but no light, motion or contrast reads as a template.

### 2.5 Charts

Lines and fills:
- Line 1.5px, round joins, one brand colour: Warp `#2a1eff`, Render `#6c35f5`, Attio `#266df0`, Loops `#FC5200`, Railway `#3b6cff`.
- Area: same colour from 18 to 35% down to 0. Attio `stop-opacity .18 → 0`; Render `.35 → 0`; Vercel step fills `fill-opacity .12`; Warp area `fill-opacity .2`; Resend `rgba(34,200,120,.08)`.
- End dot on the last point: Loops (it pops in), Polar, Dub, Vercel UTM.
- Two series: the second is dashed and dimmer (Polar cost: `stroke-opacity .5`, `stroke-dasharray 2 3`; Framer `#888` dashed `2 4` under `#bbb`).

Hatching as meaning:
- Polar s00: `<pattern width=4 height=4 patternTransform="rotate(45)">` with a white line at opacity .12, filling only the band between the revenue line and the dashed cost line. The hatch is the gross margin (61%).
- Trigger.dev s05: the paid $0.06 slice is `repeating-linear-gradient(135deg, rgba(255,255,255,.18) 0 2px, transparent 2px 7px)` on `#1d3fe0`; idle time is a thin `#5fb4f0` line labelled $0.00.
- Trigger.dev s06: step area with a 6px 45deg hatch in `#a8ff3c` at .5.
- Neon s10: vertical 1px lines at about 6px pitch for "fixed capacity", a 6px dot fill for "database load", solid fill for "Neon autoscaling". The legend shows the textures, not colour swatches.
- Linear s05: a Gantt bar that overruns gets a red tail `linear-gradient(90deg, transparent, rgba(235,87,87,.2))` with a dashed red outline.

Grids, axes, labels:
- Gridlines: three horizontal `#ddd` lines (Warp); dotted `stroke="#fff2" stroke-dasharray="1 4"` (Railway); dashed verticals (Linear Gantt).
- Axis labels: 10px, `#8a8999` on dark (Railway), mono 10px grey on light (Warp). Real units: "2.5 vCPU", "25 GB", "$200 to $800", "apr 01 ... jul 01".
- Square status tags in chart corners: Warp "pass", "best", "auto-fix" in 1px-bordered mono boxes.

Frozen interaction (the chart looks mid-use):
- Tooltips: Vercel UTM "Wed 10 Apr 2024 / buy-it-now / 40,171 clicks" (s08); Lemon Squeezy "101 deliveries, 100 successful, 1 failed"; Trigger.dev "Run waiting 01:41:21 / HRS MIN SEC"; ReadMe "API CALLS 354,530"; Warp's pinned "Benchmark Winner" card (2px `#2a1eff` border with a solid blue footer); Mixpanel pops its tooltip in with `scale(.94) translateY(8px)` at .4s after .6s.
- Crosshairs: Trigger.dev s06 dashed `#3b82f6` `3 3` vertical with a boxed value "0" or "84" at the top; Warp s08 a dashed "now" line with end dots.

Semantic colour, one per chart:
- Vercel Observability s01: grey line, then a red `#e5484d` 3px fall over a `#fff0f0` band, then a fade to the right. Nothing else is red.
- Neon s10: the red `#cc3a3a` fill appears only above the limit line.
- Vercel UTM: the line turns from dark grey to green after the selected point.

Bars and others:
- Stacked bars with a 2px white stroke so segments separate: Stripe Payments s11 (`#9966ff`, `#1473e6`, `#0bbcf0`).
- Thin bars: ReadMe 3px wide `#d4d4d8` with 6px gaps; xAI waveform 5px, radius 3px, `#555` played and `#d9d9d9` unplayed, 4px gap.
- Heat map: Raycast Pro s06, 14px cells `hsl(0 70% calc(15% + var(--v)*40%))` with MON/WED/FRI and SEP/OCT/NOV labels in red mono.
- Beeswarm: Linear s05-s06, hundreds of teal dots (around `#2D8FB8`) clustered by month, with stepped median lines that ramp diagonally between levels. Density reads as glow.
- Funnel (Sankey band): Dub s05, `#1a5cff` to `#9b1cff` to `#2dd4bf`, each band with about three nested lighter halo paths, % chips (100%, 36%, 1.3%) in white pills on the bands.
- Bar versus dot: Better Stack s01, a full-width grey bar (13px, `rgba(47,53,71,.5)`) against a 13px indigo dot, $56,774 vs $687. The shape is the price argument.

Step charts: draw with `H` and `V` only (Trigger.dev, Vercel Observability `M0 90h20v-10h20v20...`, Railway).

### 2.6 Isometric and line art

Linear (linear-app s02), dark:
- Fill every solid with the page colour `#08090A`, so solids hide the lines behind them. Depth comes from occlusion, not shading.
- Strokes 0.5px in three tones: `#D0D6E0` for silhouettes and top edges, `#3E3E44` for lower layers, `#2E2E32` for creases.
- True 2:1 rhombi with rounded corners (3 to 7 units on a 265-wide viewBox). Dashed hairlines mark the gaps between lifted slabs.
- Cubes cast a dark SVG drop shadow on their neighbour, and a faint ghost reflection sits under the cluster.
- Slabs lift apart by `--purpose-lift: 31.667px` with staggered `--lift-delay`; a mask hides lines that would cross the gap.
- Caption "FIG 0.1" in about 11px mono `#52555B` above, a 13px white title and grey body below. Three columns split by 1px hairlines. No card.

Raycast (www-raycast-com s15), dark:
- White and grey outline strokes at `stroke-opacity .5`; hidden edges dashed.
- One component filled in blue: top `#5a9bff`, sides `#0b2a73`, outline `#4d8dff`. The eye finds the "live" part.
- Exploded view of the Raycast window as stacked layers, with thin leader lines to mono callouts ("LIST CONTENT", "SELECTED ITEM").
- Cells: `box-shadow: 0 0 0 1px #1b1c1e, inset 0 0 0 1px #07080a`, a 16px dot lattice, "FIG_02" 11px GeistMono `#555`. Grid lines run past the cells into the margin.

Hex (hex-tech s08, s13), light:
- 1px `#1a1426` strokes, white top faces, `#f2eef0` left faces. Text set on faces with an affine matrix.
- s08: the machine is cropped on all four sides by the card, so it reads as a slice of something larger.
- s13: six integration cards drawn as tiny machines (an isometric grid with database icons standing on it, a docs window over a table, posts on diamonds for OAuth, a branch line for git, a DAG for orchestration, curves around "HEX API"). Real logos sit above each drawing. Cell `#ede7e9`, hover `#e3dcdf` plus `0 0 0 1px rgba(49,38,59,.3)` at .2s.

GitBook (www-gitbook-com s03): a cube from three tones of one hue: `#fff` top, `#ffe3da` sides, `#ff5a1f` outline, with the logo on the top face.

Clerk (clerk-com s02-s04), dark: each feature is a small grey object (laptop, rack, keypad, fingerprint disc) wired with 1px lines and junction dots. Object tiles are `rgb(47,48,55)` on `rgb(33,33,38)` cards, pills get `linear-gradient(rgba(255,255,255,.1), transparent)`, and one cyan target dot is the only colour.

2:1 isometric text transforms (for labels on faces):
- Top face: `matrix(1, .5, -1, .5, 0, 0)`
- Left face: `matrix(1, .5, 0, 1, 0, 0)` (same as `skewY(26.565deg)`)
- Right face: `matrix(1, -.5, 0, 1, 0, 0)`

### 2.7 Globes, particles, bursts

- Cloudflare (s01, a PNG, but the recipe is known): about 6,000 dots, orthographic projection, fill `#f0451b`, radius `1.2 + 1.6*cos(angle from centre)`, alpha `cos^1.5`, 12 graticule ellipses in `#e9dfd2` at 0.5px.
- Ramp (s14, an image): halftone dots shrinking toward the rim (`r = 3.2*cos(theta)`), on a sphere lit by `radial-gradient(circle at 50% 45%, #fff 55%, #e9e7e5 100%)`. Faint dotted latitude rings continue past the land. White tags with a flag, mono caps city and amount ("LONDON OFFICE £48,000", 600 10px), `0 2px 10px rgba(0,0,0,.08)`, and a black location dot.
- Neon (s07): two stacked 1178px canvases, customer logos knocked out of the dots, a `scale-noise.svg` grain and a 56px scan band at opacity .05.
- Stripe (s02): a ring of about 600 canvas particles, 2px squares in `#F44BCC`, `#7F7DFC`, `#FF8C6C`, cropped by the card edge, with chat UI in front. Stripe s06: a starburst of hundreds of fine blue lines from one origin with a dot at each tip, densest at the centre.
- Plain (s00): about 100 dashed grey rays with grey dot tips and about 10 solid green rays with green tips, all from a white hub disc with the logo. The green rays are the "live" connections.
- Vercel Observability (s08): about 1px `#ddd` lines from a centre pill "yoursite.com ✓" to `r=3` `#444` dots.

### 2.8 Captions and annotation

- Mono, small, wide-tracked: Orb chips 13px at .12em, uppercase; Neon callout 13px at .06em; Warp captions 11px Azeret Mono at .88px letter-spacing, `rgba(26,21,34,.45)`.
- Brackets: Warp "[ fig. 4 · quality loop · sample run ]"; Raycast Pro "[CLOUD SYNC]"; Linear Customer Requests "SUPPORT TOOLS" and "CRM TOOLS" over a hairline with a short centre tick; ClickUp's bracket corners around the hub.
- One heavy callout: Neon s09's near-black `#18191b` box "SCALES WITH LOAD / Load ↓ Compute ↓ Idle → $0" with a 1px leader line to a square marker. Warp s01's solid blue `#2a1eff` code callout is the only shadowed object in its figure (`0 6px 20px rgba(26,21,34,.08)`).
- Hotspots: Neon's 12px orange `#f08a3c` squares with a `#7a3d10` border and a "+" on box edges.
- Placeholders that say "more plugs in here": Stripe s13 draws empty dashed boxes in the systems row and a ghost row of dashed boxes under "Orchestration".

### 2.9 Motion timings

| Effect | Page | Values |
|---|---|---|
| Value pills pop in, staggered | Stripe Connect s00, Stripe Tax s00 | `opacity 0 → 1`, `scale(.8) → 1`, about .4s, one after another |
| Connector draws on | Stripe Radar s00, Shopify blueprint | stroke-dashoffset draw, masked per path; Shopify recipe 1.2s |
| Chevrons march | Stripe Connect s10 | 12px period, about 1.2s linear infinite |
| Glyph cells flip | Warp s00 | new working cells about every .25s, `transition: color .3s`, pulse keyframe opacity 1 → .45 |
| Layer hover lift | Warp s07 | `translateY(-2px)`, border to `#2a1eff`, .15s |
| Slab lift | Linear s02 | 31.667px with staggered delays (recipe uses .8s `cubic-bezier(.2,.7,.2,1)`) |
| Window rise | Polar s00 | 700ms `cubic-bezier(0.2,0.8,0.2,1)` after 150ms |
| Log lines in | Render s00 | `opacity 0 → 1`, `translateY(4px) → 0`, .3s each |
| Travelling border | Stripe Radar s01 | 1512px gradient square rotating behind a 1px ring, then a static end state fades in |
| Funnel draws | Dub s05 | "Play demo": checkout press, a line travels down, numbers count up, bands draw left to right |
| State flip | Orb s03, incident.io s04, Weavy s16 | hollow "STATIC PRICING" to filled "ACTIVE PRICING"; Problem / Solution toggle; Workflow / Tool toggle |
| Re-layout on tab | Stripe Connect s10 | nodes translate to new positions, extra nodes fade in from 0 |

---

## 3. What separates the best pages from the rest

1. **The diagram is the product, not a picture of it.**
   Best: Railway s03 rebuilds its own canvas, with the zoom +/- and fit buttons, "Sync" and "+ Create", an "Activity" tray, a "Backend" folder group holding redis and postgres. Loops s02 has its real Human/Agent toggle and "Acquisition" dropdown above the graph. Attio s05 has the "Trigger" tab and a "Triggered" tick.
   Rest: Cal.com s08 is an abstract fan with no product chrome, and its study says it "feels flat for the centre-piece". Campsite s06 is a PNG of logo discs on faint rings.

2. **Every element names something real.**
   Best: Loops "Branch / 3 branches", "Audience filter / by !activated". Railway "[CRON] Batch upload / Ready to Run / Next in 12m". Stripe Connect "Customer → €430.00 → #1008". Neon "Pageserver (NVMe)", "Safekeepers (NVMe)", "Lake (Object Storage)". Trigger.dev "IN → LLM ROUTER → LLM 1 → OUT".
   Rest: GitBook s02's hub "has no readable labels; tiles and avatars are unnamed". Slash s09 shows "$0" under every bank, which its study calls confusing. Stripe Connect s10 puts its labels in a legend far below three small circles.

3. **One thing is selected, lit or wrong. The rest is grey.**
   Best: Loops s02 marks the selected Branch node with a dark border only. Trigger.dev s04 dims untaken routes to about 30% and dots them. Neon s09 ghosts the child branch at .45 with hatching. Vercel Observability s01 makes only the anomaly red. Raycast s15 fills only the live part blue. ClickUp s09 puts the only colour (a conic glow) under the hub.
   Rest: Stripe Payments s11's chart is "fully saturated cyan/blue that clashes with the quiet palette". Cal.com s08 has no focal light.

4. **The shape carries the argument.**
   Best: Polar s00 (hatch = margin). Dub s05 (band width = drop-off). Neon s10 (same traffic, two outcomes, textures for series). Trigger.dev s05 (hatched paid slice beside a free line). Warp s07 (colour ramp `#f4f3ff`, `#e2e0ff`, `#bfbbff`, `#2a1eff` gets darker toward the foundation layer). Better Stack s01 (bar versus dot). incident.io s06 (core, layer, products as nested arcs).
   Rest: Cloudflare s05's "five identical dashed cells do not show traffic flowing or being filtered".

5. **One visual system per page, held everywhere.**
   Best: Warp puts every figure in the same plate (lavender frame `#f6f5fb`, 1px `rgba(26,21,34,.12)`, white well, 16px gutter, bracket caption, one blue). Hex draws every piece of line art in 1px `#1a1426` with real logos above. Trigger.dev uses mono boxes, 2px corners and one hue per diagram. Linear's three greys run through the isometric figures and the UI hairlines alike.
   Rest: Warp's own scatter is a raster that "clashes with the diagram style". Retool mixes a glass-and-hand 3D render with flat UI tiles.

6. **The diagram is a crop of something bigger.**
   Best: Stripe s13's dot grid fades top and bottom and empty dashed slots trail off. Hex s08's machine is cut on all four sides. Linear s05 dissolves Gantt and chart through three masks. Linear Customer Requests s01's trunk runs into the next section. ClickUp s09's traces come in from beyond the card.
   Rest: Dub s10's graph is "small relative to its cell, leaving a lot of empty grey". Warp s03 and s09 are big flat `#ddd` boxes with a tiny card that "look empty and unfinished".

7. **Motion shows cause and effect, once.**
   Best: Stripe Connect s00 pops each price pill along the money path. Stripe Radar s00 draws connectors from a filled field to its check. Dub s05 presses Checkout, then the funnel draws. Orb s03 fills the hub as chips arrive. Warp s00 flips cells like jobs starting.
   Rest: Lemon Squeezy's flow is a still JPG: "a page about live payments feels still". Vercel Observability "feels static".

8. **Depth comes from occlusion, tone and masks, not effects.**
   Best: Linear fills solids with the page colour. Tines fills overlaps with the page colour. Neon nests three mint tones (`#d4e4dc` stage, `#e4efea` panel, `#cae6dc` node). Clerk lifts objects by a few percent of lightness. Warp uses no shadow at all except on its one callout.

Note: diagram quality and page score are not the same thing. Trigger.dev (6) and Neon (7) have two of the sharpest diagrams in the study (trigger-dev s04-s06, neon-com s09-s10), but Trigger.dev's pattern diagrams are PNGs and both pages lose points for low contrast elsewhere.

---

## 4. Mistakes that make diagrams look flat, cheap, generic or AI-made

1. **Rasters.** Better Stack's isometric service map (s03), Campsite's orbit (s06), Cloudflare's globe (s01, its cream square shows against the white page), Trigger.dev's pattern diagrams (s04, 382x184 PNGs with 11px text), Retool's fan, Lemon Squeezy's flow cards, Weavy's flattened workflow cards, Notion AI's chart. They blur at 2x, cannot animate, cannot theme, and the text cannot be read or selected.
2. **A logo wall called an integration diagram.** Stripe Tax's logo river, Customer.io's grid, Granola's logo row, Plain's connected-agents tiles. No wires, no hub, no data on the lines.
3. **A hub with no focal mass.** Cal.com and Amie: tiles and lines, but no dark centre, glow, lit wire or motion.
4. **Too faint to see.** Stripe's particle ring and globe ("dots are small and faint"), Linear's `#2E2E32` creases, GitBook's hair-thin dotted loop in peach on white, Mixpanel's MCP curves on the pink side, Polar's line-art bursts, Hex's hero canvas, Shopify's 10px flow text.
5. **Accidental crossings.** incident.io s04's connectors "cross in a way that looks accidental rather than designed". If wires cross, make it the point (chaos) and fix it in the next state.
6. **Wires that go nowhere.** Clerk's fraud card has a vertical wire with empty nodes.
7. **Busy line art.** Hex s08's rotated code text at tiny size "is noise, and the dotted grid competes with the lines".
8. **Symbols that need the caption.** Raycast's floppy disks and batteries are "only loosely tied", Mercury's thread and globe "do not explain themselves", Raycast Pro's window-management dot grid "does not read as windows".
9. **Placeholder or impossible data.** Slash's $0 in every bank. Stripe's blank Visa card "reads as a placeholder".
10. **Still frames caught half-built.** Linear and Tuple: "still frames (and reduced-motion users) see half-built states". The resting state must be the finished diagram.
11. **Unreadable scale.** Warp's computer-use scene scaled to .4888.

What none of the 59 pages do, so treat each as an AI tell:
- A glowing orb in the centre with six identical logo circles spaced evenly on a ring, joined by straight spokes.
- Neon gradient strokes and outer glow on every line.
- Arrowheads on every edge, or thick arrows.
- Gradient-filled isometric faces (blue top, purple side). The best use page-colour fills or one tint ramp of one hue.
- Drop shadows on every node. The best use a hairline, or one shadow on one object.
- Smooth random splines with no axis, no units, no dates and no story.
- Labels like "Service A", "API", "Data", "Users", and round numbers like 1,000 or 50%.
- Rainbow series colours. The best use one ink plus grey, or one hue per idea.
- Equal sizes, perfect symmetry and equal spacing everywhere with nothing selected.
- Emoji or generic icon-font glyphs as nodes. The best use real brand logos or product icons.

---

## 5. Rules and recipes

### 5.1 Rules

Choosing the diagram:
1. Pick the diagram from the claim:
   - "Connects to your tools" → a hub with real logos and data on the wires (Cal.com s08, ClickUp s09, Linear Customer Requests s01).
   - "Automations run themselves" → the product's own workflow canvas (Loops s02, Attio s05).
   - "Your stack in one place" → the product's architecture canvas (Railway s03, Render s00).
   - "How it works inside" → nested boxes with labelled arrows (Neon s09).
   - "Money or data moves from A to B" → a callout chain with values on the wire (Stripe Connect s00, Stripe Tax s00).
   - "We cut cost / prevent outages" → before and after with the same input shape (Neon s10, Trigger.dev s05).
   - "Parallel work at scale" → a glyph grid (Warp s00).
   - "Abstract quality" (fast, secure, extensible) → an isometric line figure with a FIG caption (Linear s02, Raycast s15).
   - "Global" → a dot globe with real place and amount tags (Ramp s14).
   - "Chaos before us" → crossing wires between real artefacts, then the ordered state (incident.io s04, Ramp s06-s08).
2. If the product has a canvas, rebuild that canvas. Include its chrome: toolbar, zoom buttons, tabs, status chips.
3. Build everything in SVG and DOM. Use canvas only for thousands of particles. Never ship a diagram as a PNG or JPG.

Content:
4. Give every node a title and a second line with a real value. Use names, URLs, IDs, money, units and times.
5. Use real brand logos for integrations, at 20 to 28px inside 40 to 66px tiles.
6. Put values on the wires when something flows: a price pill, an event name, a mono verb ("reads", "writes").
7. Let numbers agree. If clicks are 7.2K and leads are 165, the % chip says 2.3% or the band narrows to match.

Lines:
8. Draw connectors at 1px, 12 to 20% darker than the stage. Chart lines 1.5px. Isometric edges 0.5px. Go to 2 or 3px only for the single hero line.
9. Route with orthogonal elbows (radius 8 to 12px) for trees and workflows, or cubic curves with horizontal tangents for fans. Never straight diagonal spokes.
10. Leave line ends bare, or add a port dot. If you need direction, use one small solid triangle (5px), not an arrow on every edge.
11. Use dashes to mean "optional", "possible" or "not taken". Solid means it happens.
12. Spread fan endpoints along the hub's edge. Do not converge 12 curves on one pixel.
13. On dark pages, use more lines than nodes (a bus), and let them come in from outside the frame.
14. Use `gradientUnits="userSpaceOnUse"` for gradient strokes. A gradient in the default `objectBoundingBox` units does not render on a perfectly horizontal or vertical line, because its box has zero height or width.

Nodes and focus:
15. Snap nodes to the dot grid and a column stride (Loops uses 276px). Keep node sizes equal within a rank.
16. Mark exactly one node as selected, using only a darker 1px border, a 3px tinted focus ring, or a tab label. No glow.
17. Dim the rest by state, not by decoration: untaken branches at 30% opacity, ghost copies at 45% with hatching.

Stage:
18. Put node graphs on a dot grid: 16 to 22px pitch, 0.85 to 1px dots, 7 to 35% alpha. Dense technical art uses 10 to 12px.
19. Fade the stage and the wires at the edges with masks. Combine two axes with `mask-composite: intersect`.
20. Add drafting marks on engineering brands: corner ticks, ticks where rules cross, FIG or bracket captions in 11px mono at 40 to 55% ink.

Charts:
21. Give every chart one story: a dip and recovery, a spike over a limit, a before and after, a winner.
22. Label axes with real units and dates in 10 to 11px grey or mono. Three gridlines are enough.
23. Fill areas with the line colour at 18 to 35% fading to 0. Use hatching or texture when the fill has a meaning (margin, paid time, fixed capacity).
24. Freeze one interaction: a tooltip with a date and a real number, or a crosshair with a boxed value.
25. Use one ink plus grey. Add red or green only where the meaning is (over the limit, after the change).
26. With `preserveAspectRatio="none"`, add `vector-effect: non-scaling-stroke` to lines and draw dots and labels in an HTML overlay, or they will stretch.

Isometric:
27. Use 2:1 isometric (x and y axes at 26.565 degrees) so edges land on pixels.
28. Fill solids with the page colour and let occlusion make depth. Use three stroke tones. Fill at most one part with the accent.
29. Caption each figure "FIG 0.1" style in mono above, and a short title and one sentence below.

Motion:
30. Make the resting state the finished diagram. Add the "from" state only when the element scrolls into view, and skip it under `prefers-reduced-motion`.
31. Animate the cause, then the effect: field fills, line draws, value pops, result node fills. Pills pop at `scale(.8) → 1` over about .4s, staggered 100 to 150ms.
32. Use one moving light at a time: a travelling dash on one wire, marching chevrons on one leg, or a few flipping cells.

Scale:
33. Lay complex scenes out at a fixed size and scale them to fit their column with a transform (Plain and Warp do this). Keep text at 11px or more after scaling.

### 5.2 Recipes

All recipes use CSS custom properties so the same markup works in light and dark. Swap the token values for the brand.

#### R1. Dot-grid stage with edge fade

```html
<div class="stage"><!-- diagram goes here --></div>
<style>
:root{--stage:#FDFDFC;--dot:#E9E8E6;--line:#E9E8E6;--wire:#D9D8D5;--ink:#21201C;--muted:#8A8984;--accent:#FC5200}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--stage:#0f0e17;--dot:rgba(255,255,255,.07);--line:#2a2937;--wire:#44435a;--ink:#F4F4F6;--muted:#8a8999;--accent:#b28cff}}
:root[data-theme="dark"]{--stage:#0f0e17;--dot:rgba(255,255,255,.07);--line:#2a2937;--wire:#44435a;--ink:#F4F4F6;--muted:#8a8999;--accent:#b28cff}

.stage{position:relative;overflow:hidden;border-radius:14px;background:var(--stage)}
.stage::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(var(--dot) .85px,transparent .85px) 0 0/22px 22px;
  -webkit-mask:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent),linear-gradient(transparent,#000 15%,#000 85%,transparent);
  -webkit-mask-composite:source-in;
  mask:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent),linear-gradient(transparent,#000 15%,#000 85%,transparent);
  mask-composite:intersect}

/* Drafting marks: corner ticks around any figure */
.marks{position:relative}
.marks::after{content:"";position:absolute;inset:-6px;pointer-events:none;color:var(--muted);opacity:.6;
  background:
    linear-gradient(currentColor,currentColor) left top/10px 1px,linear-gradient(currentColor,currentColor) left top/1px 10px,
    linear-gradient(currentColor,currentColor) right top/10px 1px,linear-gradient(currentColor,currentColor) right top/1px 10px,
    linear-gradient(currentColor,currentColor) left bottom/10px 1px,linear-gradient(currentColor,currentColor) left bottom/1px 10px,
    linear-gradient(currentColor,currentColor) right bottom/10px 1px,linear-gradient(currentColor,currentColor) right bottom/1px 10px;
  background-repeat:no-repeat}
</style>
```

#### R2. Workflow graph: DOM nodes, SVG elbow wires (Loops s02, Attio s05)

```html
<div class="wf">
  <header class="wf-bar">
    <span class="seg"><b class="on">Human</b><b>Agent</b></span>
    <span class="pick">Acquisition</span>
  </header>
  <div class="wf-canvas" id="wf">
    <svg class="wires" aria-hidden="true"></svg>
    <div class="node" data-id="t"  style="left:340px;top:24px"><b>Contact added</b><small>Any new contact</small></div>
    <div class="node" data-id="s"  style="left:340px;top:106px"><b>Send email</b><small>Welcome to Loops</small></div>
    <div class="node sel" data-id="b" style="left:340px;top:188px"><b>Branch</b><small>3 branches</small></div>
    <div class="node" data-id="f1" style="left:64px;top:270px"><b>Audience filter</b><small>by !activated</small></div>
    <div class="node" data-id="f2" style="left:340px;top:270px"><b>Audience filter</b><small>by activated</small></div>
    <div class="node" data-id="f3" style="left:616px;top:270px"><b>Audience filter</b><small>All contacts</small></div>
    <div class="node end" data-id="x" style="left:340px;top:370px"><b>Exit workflow</b></div>
  </div>
</div>
<style>
.wf{background:var(--stage);border:1px solid var(--line);border-radius:14px;overflow:hidden;color:var(--ink);
  font:14px/1.3 Inter,system-ui,sans-serif;
  box-shadow:0 1px 2px rgba(0,0,0,.024),0 18px 44px rgba(0,0,0,.055),inset 0 1px 0 rgba(253,253,252,.9)}
.wf-bar{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line)}
.seg{display:flex;gap:4px}.seg b{font-weight:500;padding:6px 12px;border-radius:8px;color:var(--muted)}
.seg b.on{color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.pick{border:1px solid var(--line);border-radius:8px;padding:6px 12px;min-width:150px}
.wf-canvas{position:relative;width:880px;height:440px;background:radial-gradient(var(--dot) .85px,transparent .85px) 0 0/22px 22px}
.wires{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--wire);stroke-width:1;overflow:visible}
.node{position:absolute;box-sizing:border-box;width:200px;height:56px;padding:0 14px;display:flex;flex-direction:column;justify-content:center;
  background:var(--stage);border:1px solid var(--line);border-radius:10px;box-shadow:0 2px 6px rgba(28,25,23,.055)}
.node.end{height:42px}
.node b{font-weight:600}.node small{font-size:13px;color:var(--muted)}
.node.sel{border-color:var(--ink)}
</style>
<script>
const edges=[["t","s"],["s","b"],["b","f1"],["b","f2"],["b","f3"],["f1","x"],["f2","x"],["f3","x"]];
// Vertical elbow with rounded corners. Assumes y2 > y1.
function elbow(x1,y1,x2,y2,r=8){
  if(Math.abs(x1-x2)<1) return `M${x1} ${y1}V${y2}`;
  const my=(y1+y2)/2, s=Math.sign(x2-x1), k=Math.min(r,Math.abs(x2-x1)/2,(y2-y1)/2);
  return `M${x1} ${y1}V${my-k}Q${x1} ${my} ${x1+s*k} ${my}H${x2-s*k}Q${x2} ${my} ${x2} ${my+k}V${y2}`;
}
function drawWires(root){
  const svg=root.querySelector(".wires"), R=root.getBoundingClientRect(), k=R.width/root.offsetWidth||1;
  const port=(id,side)=>{const b=root.querySelector(`[data-id="${id}"]`).getBoundingClientRect();
    return [(b.left+b.width/2-R.left)/k,((side==="out"?b.bottom:b.top)-R.top)/k]};
  svg.setAttribute("viewBox",`0 0 ${root.offsetWidth} ${root.offsetHeight}`);
  svg.innerHTML=edges.map(([a,b])=>{const [x1,y1]=port(a,"out"),[x2,y2]=port(b,"in");
    return `<path d="${elbow(x1,y1,x2,y2)}"/>`}).join("");
}
const wf=document.getElementById("wf");
drawWires(wf); new ResizeObserver(()=>drawWires(wf)).observe(wf);
</script>
```

The canvas is laid out at a fixed 880px. Wrap it in R14 so it scales down in narrow columns.

Left-to-right variant (Attio): use this router with ports on the node's right and left edges, radius 12, and a 1px `#266df0` border plus a "Trigger" tab on the first node.

```js
function elbowH(x1,y1,x2,y2,r=12){ // assumes x2 > x1
  if(Math.abs(y1-y2)<1) return `M${x1} ${y1}H${x2}`;
  const mx=(x1+x2)/2, s=Math.sign(y2-y1), k=Math.min(r,Math.abs(y2-y1)/2,(x2-x1)/2);
  return `M${x1} ${y1}H${mx-k}Q${mx} ${y1} ${mx} ${y1+s*k}V${y2-s*k}Q${mx} ${y2} ${mx+k} ${y2}H${x2}`;
}
```

#### R3. Hub fan with one travelling light (Cal.com s08, ClickUp s09, Slash s09)

```html
<div class="hub" id="hub">
  <svg class="fan" aria-hidden="true"></svg>
  <ul class="side l"><li><img src="gcal.svg" alt="Google Calendar"></li><li><img src="outlook.svg" alt="Outlook"></li><li><img src="zoom.svg" alt="Zoom"></li><li><img src="meet.svg" alt="Google Meet"></li></ul>
  <i class="glow" aria-hidden="true"></i><div class="core">Cal</div>
  <ul class="side r"><li><img src="salesforce.svg" alt="Salesforce"></li><li><img src="hubspot.svg" alt="HubSpot"></li><li><img src="slack.svg" alt="Slack"></li><li><img src="stripe.svg" alt="Stripe"></li><li><img src="zapier.svg" alt="Zapier"></li></ul>
</div>
<style>
.hub{--hub-glow:none;position:relative;display:grid;grid-template-columns:auto 1fr auto 1fr auto;align-items:center;padding:56px 64px;
  border-radius:28px;background:color-mix(in srgb,var(--ink) 4.5%,var(--stage));box-shadow:inset 0 0 0 1px var(--line)}
/* Dark pages: light the hub from underneath (ClickUp s09). Light pages: the dark tile is enough (Cal.com s08). */
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .hub{--hub-glow:conic-gradient(from -39deg,#0091ff,#fa24ce 135deg,#fc6d7b,#fd9a46,#f687c6,#4fb9fa)}}
:root[data-theme="dark"] .hub{--hub-glow:conic-gradient(from -39deg,#0091ff,#fa24ce 135deg,#fc6d7b,#fd9a46,#f687c6,#4fb9fa)}
.side{grid-row:1;list-style:none;margin:0;padding:0;display:grid;gap:12px;position:relative;z-index:1}
.side.l{grid-column:1}.side.r{grid-column:5}
.side li{width:46px;height:46px;border-radius:12px;background:var(--stage);display:grid;place-items:center;
  box-shadow:0 0 0 1px var(--line),0 1px 2px rgba(15,35,75,.06)}
.side img{width:24px;height:24px}
/* The glow is a sibling in the same grid cell, so it sits behind the tile without tinting it. */
.glow{grid-column:3;grid-row:1;justify-self:center;width:110px;height:110px;border-radius:50%;filter:blur(28px);opacity:.8;background:var(--hub-glow)}
.core{grid-column:3;grid-row:1;justify-self:center;position:relative;z-index:1;width:96px;height:96px;border-radius:22px;display:grid;place-items:center;
  background:#1c1c1e;color:#fff;font:600 30px/1 Inter,system-ui;box-shadow:0 12px 24px -10px rgba(0,0,0,.35)}
.fan{position:absolute;inset:0;width:100%;height:100%;fill:none;overflow:visible}
.fan .w{stroke:var(--wire);stroke-width:1.5}
.fan .run{stroke:var(--accent);stroke-width:1.5;stroke-linecap:round;stroke-dasharray:10 90;animation:run 2.6s linear infinite}
@keyframes run{from{stroke-dashoffset:0}to{stroke-dashoffset:-100}}
@media (prefers-reduced-motion:reduce){.fan .run{display:none}}
</style>
<script>
function drawFan(root){
  const svg=root.querySelector(".fan"), R=root.getBoundingClientRect(), core=root.querySelector(".core").getBoundingClientRect();
  const rel=(x,y)=>[x-R.left,y-R.top];
  svg.setAttribute("viewBox",`0 0 ${R.width} ${R.height}`);
  let out="";
  for(const side of ["l","r"]){
    const tiles=[...root.querySelectorAll(`.side.${side} li`)], n=tiles.length;
    tiles.forEach((t,i)=>{
      const b=t.getBoundingClientRect();
      const [x1,y1]=rel(side==="l"?b.right:b.left,b.top+b.height/2);
      // Spread landing points over 60% of the hub's height so the fan never knots.
      const spread=core.height*.6, yh=core.top+core.height/2-spread/2+(n>1?spread*i/(n-1):spread/2);
      const [x2,y2]=rel(side==="l"?core.left:core.right,yh);
      const dx=(x2-x1)*.55;
      const d=side==="l"?`M${x1} ${y1}C${x1+dx} ${y1} ${x2-dx} ${y2} ${x2} ${y2}`:`M${x2} ${y2}C${x2-dx} ${y2} ${x1+dx} ${y1} ${x1} ${y1}`;
      out+=`<path class="w" d="${d}"/>`;
      if(side==="l"&&i===1) out+=`<path class="run" pathLength="100" d="${d}"/>`; // one lit wire only
    });
  }
  svg.innerHTML=out;
}
const hub=document.getElementById("hub"); drawFan(hub); new ResizeObserver(()=>drawFan(hub)).observe(hub);
</script>
```

Put a caption row under the hub that names what each integration does ("Google Calendar · Checks every calendar for conflicts and adds the booking"), as Cal.com does.

#### R4. Callout that escapes the card, with values on the wire (Stripe Tax s00, Stripe Connect s00)

```html
<div class="ck">
  <div class="row"><span>Togethere Pro</span><b>US$20.00</b></div>
  <div class="row hot"><span>Sales tax (10.25%)</span><i class="ghost"></i>
    <span class="call">
      <i class="dot" style="--i:0"></i><i class="wire" style="--i:1"></i>
      <span class="pill" style="--i:2">US$2.05</span>
      <i class="wire" style="--i:3"></i><i class="dot" style="--i:4"></i>
      <span class="tag" style="--i:5">Postcode: 99999</span>
    </span>
  </div>
  <div class="row total"><span>Total</span><b>US$22.05</b></div>
</div>
<style>
.ck{position:relative;width:392px;padding:20px 24px;background:#fff;border-radius:8px;color:#0a2540;font:14px/1.4 system-ui,sans-serif;
  box-shadow:0 50px 100px -20px rgba(50,50,93,.25),0 30px 60px -30px rgba(0,0,0,.3)}
.row{display:flex;justify-content:space-between;align-items:center;height:44px;border-top:1px solid #e6ebf1}
.row:first-child{border-top:0}
.row.hot{position:relative}
.ghost{width:54px;height:21px;border-radius:4px;background:linear-gradient(95deg,rgba(255,255,255,.3),rgba(255,255,255,0) 95%),linear-gradient(#fafafa,#ededed 90%)}
.call{position:absolute;left:calc(100% + 4px);top:50%;transform:translateY(-50%);display:flex;align-items:center;white-space:nowrap}
.call>*{animation:pop .4s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*120ms)}
.dot{width:8px;height:8px;border-radius:50%;background:#96f;border:1px solid #fff;box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.wire{width:36px;border-top:1px solid #96f}
.pill{padding:0 10px;line-height:22px;font:500 11px/22px system-ui;letter-spacing:.18px;border-radius:9999px;background:#fff;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.tag{margin-left:6px;padding:12px 18px;border-radius:8px;background:#fff;box-shadow:0 6px 12px -2px rgba(50,50,93,.25),0 3px 7px -3px rgba(0,0,0,.3)}
@keyframes pop{from{opacity:0;transform:scale(.8)}}
@media (prefers-reduced-motion:reduce){.call>*{animation:none}}
</style>
```

#### R5. Figure plate with bracket caption (Warp)

```html
<figure class="plate">
  <figcaption>[ fig. 4 · quality loop · sample run ]</figcaption>
  <div class="well"><!-- chart, grid or diagram --></div>
</figure>
<style>
.plate{margin:0;background:color-mix(in srgb,#6a5cff 5%,var(--stage));border:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.plate figcaption{padding:8px 16px;text-align:center;font:11px/22px "Azeret Mono",ui-monospace,monospace;letter-spacing:.88px;
  color:color-mix(in srgb,var(--ink) 45%,transparent)}
.well{margin:0 16px 16px;padding:32px;background:var(--stage);border:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
</style>
```

Square corners, no shadow. Put status tags ("pass", "best", "auto-fix") in 1px-bordered mono boxes in the well's corners.

#### R6. Product line chart with one story, end dot, frozen tooltip

```html
<figure class="ch" id="ch">
  <figcaption><span>Signups</span><b>27,412</b><em>Recovered after the 20% drop</em></figcaption>
  <div class="plot">
    <ol class="y"><li style="top:0">30K</li><li style="top:33.33%">25K</li><li style="top:66.67%">20K</li></ol>
    <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="ch-a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:var(--accent);stop-opacity:.18"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>
      <path class="grid" d="M0 0H600M0 60H600M0 120H600"/>
      <path class="area" fill="url(#ch-a)"/><path class="line"/>
    </svg>
    <i class="cross"></i><i class="end"></i>
    <div class="tip"><small>Mar 14, 2026</small><b>21,104</b></div>
  </div>
  <ol class="x"><li>Jan 1</li><li>Feb 1</li><li>Mar 1</li><li>Apr 1</li></ol>
</figure>
<style>
.ch{margin:0;padding:20px;border-radius:12px;background:var(--stage);box-shadow:0 0 0 1px var(--line);color:var(--ink);font:13px/1.3 Inter,system-ui}
.ch figcaption{display:grid;gap:2px;margin-bottom:16px}.ch figcaption span,.ch em{color:var(--muted);font-style:normal}
.ch figcaption b{font:500 28px/1.1 Inter,system-ui;letter-spacing:-.02em}
.plot{position:relative;height:180px;margin-left:36px}
.plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.grid{stroke:var(--line);stroke-width:1;vector-effect:non-scaling-stroke}
.line{fill:none;stroke:var(--accent);stroke-width:1.5;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.y{position:absolute;left:-36px;top:0;bottom:0;margin:0;padding:0;list-style:none;font:10px ui-monospace,monospace;color:var(--muted)}
.y li{position:absolute;left:0;transform:translateY(-50%)}
.x{display:flex;justify-content:space-between;margin:8px 0 0 36px;padding:0;list-style:none;font:10px ui-monospace,monospace;color:var(--muted)}
.end{position:absolute;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 20%,transparent)}
.cross{position:absolute;top:0;bottom:0;width:0;border-left:1px dashed color-mix(in srgb,var(--accent) 60%,transparent)}
.tip{position:absolute;transform:translate(-50%,calc(-100% - 12px));padding:6px 10px;border-radius:8px;background:var(--stage);white-space:nowrap;
  box-shadow:0 0 0 1px var(--line),0 8px 20px -8px rgba(0,0,0,.2)}
.tip small{display:block;color:var(--muted);font-size:11px}
</style>
<script>
(()=>{
  // One story: climb, a 20% drop (26.4K to 21.1K), recovery to 27.4K. Values in thousands.
  // The numbers agree with the caption (27,412) and the tooltip (21,104).
  const v=[20.1,20.8,21.4,22.9,24.2,25.6,26.4,25.1,23.0,21.1,21.6,23.4,25.2,26.8,27.4];
  const lo=15,hi=30,W=600,H=180, X=i=>i/(v.length-1)*W, Y=n=>H-(n-lo)/(hi-lo)*H; // gridlines at 30K, 25K, 20K = y 0, 60, 120
  const d=v.map((n,i)=>`${i?"L":"M"}${X(i).toFixed(1)} ${Y(n).toFixed(1)}`).join("");
  const root=document.getElementById("ch");
  root.querySelector(".line").setAttribute("d",d);
  root.querySelector(".area").setAttribute("d",`${d}L${W} ${H}L0 ${H}Z`);
  const at=(el,i)=>{el.style.left=X(i)/W*100+"%";el.style.top=Y(v[i])/H*100+"%"};
  const low=v.indexOf(Math.min(...v.slice(6)));
  at(root.querySelector(".end"),v.length-1); at(root.querySelector(".tip"),low);
  root.querySelector(".cross").style.left=X(low)/W*100+"%";
})();
</script>
```

#### R7. Hatched margin between two series, and a step chart (Polar s00, Trigger.dev s06)

```html
<svg viewBox="0 0 400 200" class="mg" aria-hidden="true">
  <defs>
    <pattern id="mg-h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="4" class="hl"/></pattern>
  </defs>
  <path class="band" fill="url(#mg-h)"/><path class="rev"/><path class="cost"/>
</svg>
<style>
.mg{width:100%;height:auto;overflow:visible} /* keep the aspect ratio: hatch patterns distort under preserveAspectRatio="none" */
.mg .hl{stroke:var(--ink);stroke-opacity:.14}
.mg .rev{fill:none;stroke:var(--ink);stroke-width:1.5}
.mg .cost{fill:none;stroke:var(--ink);stroke-opacity:.5;stroke-dasharray:2 3}
</style>
<script>
(()=>{
  const rev=[150,141,136,128,121,112,92,78,70,62,52,47,44], cost=[172,168,164,160,157,153,150,146,142,139,136,133,130];
  const X=i=>i/(rev.length-1)*400, pt=(a)=>a.map((y,i)=>`${X(i).toFixed(1)} ${y}`);
  const svg=document.querySelector(".mg");
  svg.querySelector(".rev").setAttribute("d","M"+pt(rev).join("L"));
  svg.querySelector(".cost").setAttribute("d","M"+pt(cost).join("L"));
  svg.querySelector(".band").setAttribute("d","M"+pt(rev).join("L")+"L"+pt(cost).reverse().join("L")+"Z"); // the hatch is the margin
})();
// Step chart: H and V only.
function stepPath(vals,W,H,max){const X=i=>i/(vals.length-1)*W,Y=v=>H-v/max*H;
  return vals.reduce((d,v,i)=>i?d+`H${X(i).toFixed(1)}V${Y(v).toFixed(1)}`:`M0 ${Y(v).toFixed(1)}`,"");}
</script>
```

For a paid slice beside free time (Trigger.dev s05): `background: repeating-linear-gradient(135deg, rgba(255,255,255,.18) 0 2px, transparent 2px 7px), #1d3fe0;` on the bar, then a 2px line in a lighter tint with "$0.00" in mono on it.

#### R8. Isometric line figure: page-colour fills, three tones, one live part (Linear s02, Raycast s15)

```html
<figure class="iso">
  <span class="fig">FIG 0.1</span>
  <svg viewBox="0 0 280 260" id="iso" aria-hidden="true"></svg>
  <figcaption><b>Purpose-built</b> Shaped by the practices of world-class product teams.</figcaption>
</figure>
<style>
.iso{--page:var(--stage);--edge:color-mix(in srgb,var(--ink) 82%,transparent);--mid:color-mix(in srgb,var(--ink) 24%,transparent);
  --live-top:#5a9bff;--live-side:#0b2a73;--live-edge:#4d8dff;margin:0;color:var(--ink);font:13px/1.45 Inter,system-ui}
.iso .fig{font:11px ui-monospace,monospace;color:var(--muted)}
.iso figcaption b{display:block;font-weight:500}.iso figcaption{color:var(--muted)}
.iso .solid path{fill:var(--page);stroke:var(--mid);stroke-width:.5;stroke-linejoin:round}
.iso .solid .top{stroke:var(--edge)}
.iso .live .top{fill:var(--live-top);stroke:var(--live-edge)}
.iso .live .side{fill:var(--live-side);stroke:var(--live-edge)}
.iso .slab{transition:transform .8s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i)*60ms)}
.iso:hover .slab,.iso.in .slab{transform:translateY(calc(var(--i)*-10px))}
@media (prefers-reduced-motion:reduce){.iso .slab{transition:none}}
</style>
<script>
(()=>{
  // 2:1 isometric: x runs right-down, y runs left-down, z runs up.
  const P=(ox,oy)=>(x,y,z)=>[ox+(x-y),oy+(x+y)/2-z];
  function box(p,x,y,z,w,d,h,cls){
    const q=(a,b,c)=>p(x+a,y+b,z+c).map(n=>n.toFixed(1)).join(" ");
    const top=`M${q(0,0,h)}L${q(w,0,h)}L${q(w,d,h)}L${q(0,d,h)}Z`;
    const right=`M${q(w,0,h)}L${q(w,d,h)}L${q(w,d,0)}L${q(w,0,0)}Z`;
    const left=`M${q(0,d,h)}L${q(w,d,h)}L${q(w,d,0)}L${q(0,d,0)}Z`;
    return `<g class="solid ${cls||""}"><path class="side" d="${left}"/><path class="side" d="${right}"/><path class="top" d="${top}"/></g>`;
  }
  const p=P(140,140), slabs=[];
  // Five slabs. Paint the bottom one first, so each slab hides the lines of the ones below it.
  // i=0 is the bottom, i=4 the top. The top slab is the live part and lifts the most.
  for(let i=0;i<5;i++) slabs.push(`<g class="slab" style="--i:${i}">${box(p,0,0,i*16,110,110,10,i===4?"live":"")}</g>`);
  document.getElementById("iso").innerHTML=slabs.join("");
})();
</script>
```

Light-page variant (Hex): `--page:#fff`, both strokes `#1a1426` at 1px, and give the left face `fill:#f2eef0`. For more than one solid, sort by `x + y + z` ascending before painting. To set text on a face, use the 2:1 matrices in section 2.6.

#### R9. Architecture boxes with labelled arrows and one black callout (Neon s09)

```html
<div class="arch">
  <div class="app">Your application</div>
  <div class="link"><svg width="40" height="8" aria-hidden="true"><path d="M0 4H36" marker-end="url(#ah)"/></svg></div>
  <section class="grp"><span class="gl">Compute</span>
    <div class="bx">Postgres
      <div class="sub"><div class="bx sm">Shared buffers<small>RAM</small></div><div class="bx sm">Cache<small>NVMe</small></div></div>
    </div>
    <div class="bx ghost">Postgres<small>(child branch)</small></div>
    <i class="hot" style="left:50%;top:-6px"></i>
  </section>
  <div class="links">
    <div class="link"><span>reads</span><svg width="96" height="8" aria-hidden="true"><path d="M0 4H92" marker-end="url(#ah)"/></svg></div>
    <div class="link"><span>writes</span><svg width="96" height="8" aria-hidden="true"><path d="M0 4H92" marker-end="url(#ah)"/></svg></div>
  </div>
  <section class="grp"><span class="gl">Storage</span>
    <div class="bx hd"><header>Serves reads</header>Pageserver<small>(NVMe)</small></div>
    <div class="bx hd"><header>Handle writes</header>Safekeepers<small>(NVMe)</small></div>
  </section>
  <aside class="note">SCALES WITH LOAD<small>Load ↓ Compute ↓ Idle → $0</small></aside>
  <svg width="0" height="0" style="position:absolute"><defs>
    <marker id="ah" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M0 0L6 3L0 6z" fill="#18191b"/></marker></defs></svg>
</div>
<style>
.arch{--s1:#d4e4dc;--s2:#e4efea;--s3:#cae6dc;--b1:#9db8ad;--b2:#5d9985;--dash:#7fa496;
  position:relative;display:flex;align-items:center;gap:0;padding:56px 32px 32px;background:var(--s1);
  font:14px/1.3 Inter,system-ui;color:#18191b}
.app,.bx{background:var(--s2);border:1px solid var(--b1);padding:14px 18px}
.app{background:#fff}
.grp{position:relative;display:grid;gap:14px;padding:36px 18px 18px;border:1px dashed var(--dash);background:var(--s2)}
.gl{position:absolute;left:18px;top:12px}
.bx{background:var(--s3);border-color:var(--b2);text-align:center}
.bx small{display:block;font:11px ui-monospace,monospace;opacity:.7}
.sub{display:flex;gap:8px;margin-top:10px}.bx.sm{flex:1;padding:8px;background:#b6d5c8;font-size:12px}
.bx.ghost{opacity:.45;background:repeating-linear-gradient(135deg,#0000 0 5px,#0002 5px 6px),var(--s3)}
.bx.hd{padding:0 0 12px}.bx.hd header{padding:4px;margin-bottom:10px;border-bottom:1px solid var(--b2);background:var(--s2);font-size:11px}
.links{display:grid;gap:48px}
.link{display:grid;justify-items:center;font:11px ui-monospace,monospace}
.link path{stroke:#18191b;stroke-width:1;fill:none}
.hot{position:absolute;width:12px;height:12px;margin-left:-6px;background:#f08a3c;border:1px solid #7a3d10}
.note{position:absolute;right:32px;top:-18px;padding:12px 16px;background:#18191b;color:#fff;font:13px/1.5 ui-monospace,monospace;letter-spacing:.06em}
.note small{display:block;font-size:11px;opacity:.75;letter-spacing:.02em}
</style>
```

Square corners, 1px borders only, dashed groups, one dark callout. Ghost what is a copy.

#### R10. Dot-matrix globe on canvas (Cloudflare, Ramp, Neon recipes)

```html
<canvas id="globe" width="1040" height="1040" style="width:520px;height:520px;max-width:100%;color:var(--accent)"></canvas>
<script>
(()=>{
  const cv=document.getElementById("globe"), g=cv.getContext("2d"), S=cv.width, R=S*.46, C=S/2;
  const ink=getComputedStyle(cv).color, N=5200, ga=Math.PI*(3-Math.sqrt(5));
  let pts=[]; // Fibonacci sphere: even spacing, no pole clumps
  for(let i=0;i<N;i++){const y=1-2*(i+.5)/N, r=Math.sqrt(1-y*y), t=ga*i; pts.push([Math.cos(t)*r,y,Math.sin(t)*r]);}
  // Optional land mask: a 360x180 equirectangular PNG, white = land. Without it, the globe is all dots.
  const img=new Image();
  img.onload=()=>{const c=document.createElement("canvas");c.width=360;c.height=180;const x=c.getContext("2d");x.drawImage(img,0,0,360,180);
    const m=x.getImageData(0,0,360,180).data;
    pts=pts.filter(([px,py,pz])=>{const lat=Math.asin(py)*57.2958, lon=Math.atan2(-pz,px)*57.2958; // -pz so east is on the right
      const u=Math.min(359,Math.floor(lon+180)), v=Math.min(179,Math.floor(90-lat)); return m[(v*360+u)*4]>128;});};
  img.src="land-360x180.png";
  const tilt=.35, still=matchMedia("(prefers-reduced-motion: reduce)").matches; // positive tilt leans the north pole toward you
  function frame(t){
    g.clearRect(0,0,S,S); g.fillStyle=ink;
    const a=(still?0:t)*.00008, ca=Math.cos(a), sa=Math.sin(a), ct=Math.cos(tilt), st=Math.sin(tilt);
    for(const [x,y,z] of pts){
      const X=x*ca-z*sa, Z0=x*sa+z*ca, Y=y*ct-Z0*st, Z=y*st+Z0*ct;
      if(Z<=0) continue;                       // back half hidden
      g.globalAlpha=Math.pow(Z,1.5);            // fade toward the rim
      g.beginPath(); g.arc(C+X*R,C-Y*R,(1.2+1.6*Z)*S/1040,0,6.2832); g.fill(); // shrink toward the rim
    }
    if(!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
</script>
```

Put DOM tags over it (white, 4px radius, `0 2px 10px rgba(0,0,0,.08)`, a flag, mono caps city, amount) with a black dot on the location, as Ramp does. Put a soft white radial glow behind the sphere on light pages.

#### R11. Radial burst with a few live rays (Plain s00, Vercel Observability s08)

```html
<svg viewBox="0 0 600 600" class="burst" id="burst" aria-hidden="true">
  <circle cx="300" cy="300" r="44" class="hubc"/>
</svg>
<style>
.burst .ray{stroke:color-mix(in srgb,var(--ink) 25%,transparent);stroke-width:1;stroke-dasharray:2 3}
.burst .tip{fill:color-mix(in srgb,var(--ink) 45%,transparent)}
.burst .hot{stroke:#22c55e;stroke-dasharray:none;stroke-width:1.5}.burst .tip.hot{fill:#22c55e}
.burst .hubc{fill:var(--stage);stroke:var(--line)}
</style>
<script>
(()=>{
  let s=7; const rnd=()=>((s=(s*1664525+1013904223)>>>0)/4294967296); // seeded, so the layout is stable
  const cx=300,cy=300,r0=48; let out="";
  for(let i=0;i<110;i++){
    const a=rnd()*Math.PI*2, len=140+rnd()*150, hot=i<10;
    const x1=cx+Math.cos(a)*r0,y1=cy+Math.sin(a)*r0,x2=cx+Math.cos(a)*len,y2=cy+Math.sin(a)*len;
    out+=`<line class="ray${hot?" hot":""}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`+
         `<circle class="tip${hot?" hot":""}" cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${hot?3.5:2.5}"/>`;
  }
  document.getElementById("burst").insertAdjacentHTML("afterbegin",out);
})();
</script>
```

Put the logo in the hub disc. Keep the live rays to about 10% of the total.

#### R12. Bracket-labelled integration tree with one trunk (Linear Customer Requests s01)

```html
<div class="tree" id="tree">
  <div class="brk" style="grid-column:1/7"><span>SUPPORT TOOLS</span></div>
  <div class="brk" style="grid-column:7/9"><span>CRM TOOLS</span></div>
  <div class="tile"><img src="intercom.svg" alt="Intercom"></div><div class="tile"><img src="slack.svg" alt="Slack"></div>
  <div class="tile"><img src="zendesk.svg" alt="Zendesk"></div><div class="tile"><img src="front.svg" alt="Front"></div>
  <div class="tile"><img src="mail.svg" alt="Email"></div><div class="tile"><img src="asana.svg" alt="Asana"></div>
  <div class="tile"><img src="salesforce.svg" alt="Salesforce"></div><div class="tile"><img src="attio.svg" alt="Attio"></div>
  <svg class="wires" aria-hidden="true"></svg>
</div>
<style>
.tree{position:relative;display:grid;grid-template-columns:repeat(8,66px);column-gap:37px;row-gap:24px;justify-content:center;padding-bottom:140px}
.brk{position:relative;border-top:1px solid var(--line);margin-top:28px;text-align:center}
.brk::before{content:"";position:absolute;left:50%;top:-12px;height:12px;border-left:1px solid var(--line)}
.brk span{position:absolute;left:50%;top:-32px;transform:translateX(-50%);font:11px ui-monospace,monospace;letter-spacing:.08em;color:var(--muted)}
.tile{position:relative;width:66px;height:66px;border-radius:10px;display:grid;place-items:center;box-shadow:inset 0 0 0 1px var(--line);z-index:1}
.tile::after{content:"";position:absolute;left:50%;bottom:-2px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:#6a6fd8}
.tile img{width:26px;height:26px}
.wires{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--wire);stroke-width:1;overflow:visible}
</style>
<script>
function drawTree(root){
  const svg=root.querySelector(".wires"), R=root.getBoundingClientRect(), r=14;
  const ports=[...root.querySelectorAll(".tile")].map(t=>{const b=t.getBoundingClientRect();return [b.left+b.width/2-R.left,b.bottom-R.top]});
  const cx=R.width/2, bus=ports[0][1]+48, end=R.height;
  svg.setAttribute("viewBox",`0 0 ${R.width} ${R.height}`);
  svg.innerHTML=ports.map(([x,y])=>{
    if(Math.abs(x-cx)<1) return `<path d="M${x} ${y}V${end}"/>`;
    const s=Math.sign(cx-x);
    return `<path d="M${x} ${y}V${bus-r}Q${x} ${bus} ${x+s*r} ${bus}H${cx-s*r}Q${cx} ${bus} ${cx} ${bus+r}V${end}"/>`;
  }).join("");
}
const tree=document.getElementById("tree"); drawTree(tree); new ResizeObserver(()=>drawTree(tree)).observe(tree);
</script>
```

Let the trunk run off the bottom of the section into the next one.

#### R13. Schematic pattern diagram with the route taken (Trigger.dev s04)

```html
<svg viewBox="0 0 382 184" class="pat" aria-label="Routing: input goes to the router, which picks LLM 1">
  <defs>
    <marker id="pa" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" class="pa"/></marker>
    <marker id="pd" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" class="pd"/></marker>
  </defs>
  <g class="n"><rect x="22" y="80" width="40" height="24" rx="2"/><text x="42" y="96">IN</text></g>
  <g class="n on"><rect x="96" y="80" width="92" height="24" rx="2"/><text x="142" y="96">LLM ROUTER</text></g>
  <g class="n"><rect x="232" y="38" width="56" height="24" rx="2"/><text x="260" y="54">LLM 1</text></g>
  <g class="n off"><rect x="232" y="80" width="56" height="24" rx="2"/><text x="260" y="96">LLM 2</text></g>
  <g class="n off"><rect x="232" y="122" width="56" height="24" rx="2"/><text x="260" y="138">LLM 3</text></g>
  <g class="n"><rect x="318" y="80" width="44" height="24" rx="2"/><text x="340" y="96">OUT</text></g>
  <path class="e on" d="M62 92H94" marker-end="url(#pa)"/>
  <path class="e on" d="M142 80V54Q142 50 146 50H230" marker-end="url(#pa)"/>
  <path class="e on" d="M288 50H336Q340 50 340 54V78" marker-end="url(#pa)"/>
  <path class="e off" d="M188 92H230" marker-end="url(#pd)"/>
  <path class="e off" d="M142 104V130Q142 134 146 134H230" marker-end="url(#pd)"/>
  <path class="e off" d="M288 92H316" marker-end="url(#pd)"/>
  <path class="e off" d="M288 134H336Q340 134 340 130V106" marker-end="url(#pd)"/>
</svg>
<style>
.pat{--hue:#f0479a;width:100%;max-width:382px;background:#121317;font:10px ui-monospace,SFMono-Regular,Menlo,monospace}
.pat text{fill:#e6e6e6;text-anchor:middle}
.pat .n rect{fill:#14161a;stroke:#4a4d55}
.pat .n.on rect{fill:color-mix(in srgb,var(--hue) 22%,#14161a);stroke:var(--hue)}
.pat .n.off{opacity:.35}
.pat .e{fill:none;stroke-width:1}
.pat .e.on{stroke:var(--hue)}.pat .pa{fill:var(--hue)}
.pat .e.off{stroke:var(--hue);stroke-opacity:.45;stroke-dasharray:2 2}.pat .pd{fill:var(--hue);fill-opacity:.45}
</style>
```

Give each pattern on the page its own hue (Trigger.dev: lime, violet, magenta, green), and keep the rest of the palette identical.

#### R14. Scale a fixed-size scene to its column

```html
<div class="fit"><div class="scene" data-w="1100"><!-- anything laid out at 1100px --></div></div>
<style>.fit{overflow:hidden}.scene{width:1100px;transform-origin:0 0}</style>
<script>
document.querySelectorAll(".fit").forEach(box=>{
  const sc=box.firstElementChild, w=+sc.dataset.w;
  const fit=()=>{const k=Math.min(1,box.clientWidth/w); sc.style.transform=`scale(${k})`; box.style.height=sc.offsetHeight*k+"px";};
  fit(); new ResizeObserver(fit).observe(box);
});
</script>
```

Below about 0.6 scale the text drops under 11px. At phone width, show a simpler version (fewer nodes, one column) instead of shrinking further.

#### R15. Reveal on scroll without half-built still frames

```html
<style>
@media (prefers-reduced-motion:no-preference){
  .reveal .wire{stroke-dasharray:var(--len) var(--len)}           /* solid wires only: this replaces any dash pattern */
  .reveal.pending .wire{stroke-dashoffset:var(--len)}
  .reveal.pending .node{opacity:0;transform:translateY(6px)}
  /* Transitions live on the finished state only, so adding "pending" is instant and removing it animates. */
  .reveal:not(.pending) .wire{transition:stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1) calc(var(--i,0)*90ms)}
  .reveal:not(.pending) .node{transition:opacity .4s calc(var(--i,0)*90ms),transform .4s cubic-bezier(.2,.8,.2,1) calc(var(--i,0)*90ms)}
}
</style>
<script>
// The finished diagram is the default. JS adds "pending" only when it can also remove it.
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.remove("pending");io.unobserve(e.target);}}),{threshold:.35});
  document.querySelectorAll(".reveal").forEach(el=>{
    el.querySelectorAll(".wire").forEach(p=>p.style.setProperty("--len",p.getTotalLength()+"px"));
    el.classList.add("pending"); io.observe(el);
  });
}
</script>
```

Order the `--i` values so the cause appears before the effect: the trigger node, then its wire, then the next node. With R2, give the drawn paths `class="wire"` and run this after `drawWires`.
