# Implementation recipes

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product pages build their illustrations in HTML, CSS, SVG and canvas. This is a library of named patterns, the real values behind them, and copy-paste code.

Source: 59 page studies (407 illustrations, 281 of them built in code). Values are quoted from computed styles in the studies. Screen references are `slug sNN` and are read with `board_design_guide`. Some of these I opened and cropped to check: stripe-com s01, linear-app s01 and s04, www-raycast-com s02, loops-so s02, hex-tech s02, clickup-com s08, railway-com s01, www-warp-dev s00, linear-app-customer-requests s05, stripe-com-tax s00, stripe-com-connect s00, stripe-com-radar s00, incident-io s01, ramp-com s03, www-plain-com s04, mixpanel-com s04 and betterstack-com s00.

## The headline finding

The best pages draw their pictures in code. Raster pictures pull the score down.

| Score band | Pages | Illustrations | Built in code |
|---|---|---|---|
| 8 and up | 13 | 99 | 87% |
| 7 | 30 | 213 | 68% |
| 6 and below | 14 | 95 | 53% |

Each of the 13 pages that scored 8 or more builds at least two thirds of its illustrations in code. Fifteen pages build less than half in code, and none of them scores above 7. Those pages are Mercury, Lemon Squeezy, Retool, Slash, Notion AI, Notion Calendar, Superhuman, Better Stack, Plaid, Weavy, Granola, Neon, Shopify Editions, Arc and Things. Mercury reaches 7 with no code at all, but only because its rendered objects are good art. An agent cannot copy that route.

The second finding: the top pages use a small kit and apply it every time. Stripe Tax has three shadow steps. Loops has one card shell. Hex uses one window recipe for four windows. Cursor has one window component. The kit is not hard. The discipline is in using it every time.

---

## 1. The patterns

Counts are pages where the study records the pattern inside an illustration, not only in the nav. Counts are approximate (about ±2).

| # | Pattern | Pages | Who does it best | Works best on |
|---|---|---|---|---|
| P1 | Live DOM product UI with one invented story | 42 of 57 build at least half in code | Stripe, Linear, Hex, incident.io, Loops, Railway | Every product type. Essential for SaaS and dev tools |
| P2 | Hairline edge: a 1px border or a `0 0 0 1px` ring | ~48 | Linear, Cal.com, Vercel, Zed, Plain | Both. On dark it replaces the drop shadow |
| P3 | Layered, tinted shadow stack with negative spread | ~34 | Stripe family, Hex, incident.io, Raycast, Clerk | Light pages mainly. On dark, only the Raycast style |
| P4 | Double frame: a rim around an inner sheet | ~24 | Stripe, Loops, Mixpanel, Dub, Linear, Warp, Polar | Both. It is the cheapest way to look finished |
| P5 | Frosted glass over a coloured stage | ~21 | Stripe, Stripe Billing, Tines, Attio, Raycast, Superhuman | Pages with a colourful field. Useless on a flat page |
| P6 | Mask dissolve at the edge (`mask-image`) | 47 | Linear, Raycast, ClickUp, Ramp, Framer, Dub | Both. On dark it is the main depth device |
| P7 | Overlay fade div in the page colour | ~14 | Vercel, Vercel Observability, ReadMe, Notion AI, Trigger.dev | Over raster images, or when a mask would clip a shadow |
| P8 | Crop and bleed off the edge | 58 | Hex, Stripe, Windsurf, Retool, Cursor | Both |
| P9 | Ghost stack: a receding deck in opacity steps | ~11 | Linear Customer Requests, ClickUp, Render, ReadMe, Campsite | Both. Strongest on dark |
| P10 | Dim the rest: one bright element at full strength | ~12 | Linear, Linear Customer Requests, Trigger.dev, Notion AI | Dark pages, dense UIs |
| P11 | Coloured light behind or under a card (glow, halo, disc) | ~19 | ClickUp, Stripe Radar, Resend, Raycast, Stripe | Dark pages. Discs at half opacity on light pages |
| P12 | Built stage: gradient wash, painting or photo with a tint, grain field, lit floor | ~30 | Stripe, incident.io, Railway, Cursor, Linear | Light pages and bentos |
| P13 | Grid texture (dot, line, blueprint) and noise | ~21 grid, ~10 noise | Loops, Railway, Stripe Radar, Warp, Hex | Node canvases, dev tools, "engineering paper" brands |
| P14 | Connectors with end beads and pill labels | ~29 | Stripe Connect, Stripe Tax, Stripe Radar, Loops, Linear CR | Flows, money movement, integrations |
| P15 | Node cards with one selected state | ~14 | Loops, Attio, Render, Mixpanel | Workflow and automation products |
| P16 | Breakout chip or popover crossing the card edge | ~18 | Stripe Tax, Hex, Mixpanel, Mercury, Windsurf | Both |
| P17 | Animated border light (conic or linear beam on a 1px ring) | ~8 | ClickUp, Stripe Radar, Stripe Billing | Dark pages, or as a single accent on light |
| P18 | Text effects: shimmer, AI wipe, gradient numerals, end fade | ~9 shimmer, ~12 gradient text | Granola, Cursor, Windsurf, Linear Agents, Stripe | AI and agent products |
| P19 | Window chrome and devices built from divs | ~36 | Raycast, Attio, Cursor, Arc, Zed | Both |
| P20 | Purposeful motion: stagger, pop, draw-on, typing, crossfade | ~25 | Stripe Connect, Stripe Radar, Plain, Render, Warp | Both |
| P21 | Line art: isometric or outline SVG | ~7 | Linear, Hex, Raycast, Tines | Abstract claims next to real UI |
| P22 | SVG mini charts: area, step, hatch, gauge | ~15 | Loops, Vercel Observability, Polar, Trigger.dev, Render | Analytics, billing, infra |
| P23 | Placeholders as art: skeleton bars, obfuscators, spinners | ~8 | Stripe Tax, Ramp, Campsite, GitBook | Secondary content only |
| P24 | CSS-mask icons and one-colour logos | ~7 | ClickUp, Cal.com, Plain, Neon | Both |
| P25 | Tilt and paper overlap | ~11 | Campsite, incident.io, Attio, xAI | Light, friendly products |
| P26 | Canvas or WebGL for many marks, with DOM labels on top | ~14 | Stripe, Plain, Hex, Neon | Hero atmosphere, globes, bursts |

Light vs dark: about 18 pages are dark and about 41 are light. ClickUp, Clerk, Attio, ReadMe and Tuple have both worlds. The two worlds need different depth tools.

- **Dark pages** get depth from rings, masks and light. They use an inset hairline (`#23252A` on `#0F1011`), page-colour shadows, dimming, one coloured halo, a top spotlight, glass pills with `plus-lighter`, and dissolves into the page black. A drop shadow is close to invisible on `#08090A`. Raycast is the exception: it stacks four black shadows plus a 0.5px ring and still gets a crisp edge.
- **Light pages** get depth from tinted negative-spread shadows, double frames, frosted glass over a gradient stage, dot grids and warm paper neutrals.

By product type:

- **Dev tools** (Linear, Raycast, Warp, Railway, Zed, Render, Resend, Trigger.dev): dark windows, mono type, logs that print line by line, terminals.
- **Finance** (Stripe, Ramp, Polar, Mercury, Slash): real receipts and amounts that add up, white cards, one accent colour.
- **AI and agents** (Hex, Plain, Cursor, Granola, Linear Agents): chat threads, "Thinking..." shimmer, a typing caret, a blur-in per word.
- **Workflow** (Loops, Attio, Tines, Weavy, Customer.io): node graphs on dot grids, elbow wires, one selected node.

---

## 2. The techniques and their values

### 2.1 Shadow stacks, quoted

Light pages. These are tinted with the page ink or the brand blue, never pure black at high alpha.

| Name | Stack | Used by |
|---|---|---|
| Stripe S (pills, beads) | `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)` | stripe-com-connect s00, stripe-com-tax s00 |
| Stripe M (cards) | `0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3)` | Stripe Tax, Stripe Connect |
| Stripe L (hero window) | `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` | stripe-com s11, stripe-com-payments s00 |
| Stripe XL (biggest card) | `0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)` | stripe-com-tax s00, s10 |
| Stripe phone | `0 44px 89px -18px rgba(50,50,93,.25), 0 26px 54px -26px rgba(0,0,0,.3), inset 0 -2px 4px rgba(10,37,64,.35)` | stripe-com-connect s00 |
| Radar blue float | `0 15px 40px -2px rgba(0,55,112,.1), 0 5px 20px -2px rgba(0,59,137,.04)` | stripe-com-radar s00, s03 |
| Hex ink window | `0 0 0 1px rgba(49,38,59,.32), 0 103px 103px rgba(49,38,59,.12), 0 26px 57px rgba(49,38,59,.15)`. Back windows drop to .22 / .09 / .10 | hex-tech s02 |
| incident.io ink | `0 20px 50px -12px rgba(22,22,24,.16), 0 4px 6px rgba(22,22,24,.04)` | incident-io s01 |
| Clerk geometric ramp | `0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px, 0 3px 3px -1.5px, 0 6px 6px -3px, 0 12px 12px -6px, 0 24px 24px -12px` (all at .05) | Clerk, Amie (.06) |
| Attio five-layer | `0 0 0 1px rgba(11,13,24,.06), 0 1px 2px rgba(11,13,24,.024), 0 3px 6px .03, 0 8px 14px .035, 0 16px 28px .04` | attio-com s00 |
| ReadMe ladder | `0 0 0 1px rgba(0,0,0,.04), 0 1px 2px .02, 0 2px 4px .02, 0 8px 16px .02, 0 16px 32px .02` | ReadMe |
| Campsite micro | `0 3px 6px -3px, 0 2px 4px -2px, 0 1px 2px -1px, 0 1px 1px -1px, 0 1px 0 -1px` (all .05) plus `1px solid rgba(0,0,0,.1)` | Campsite |
| Loops card | `0 1px 2px rgba(0,0,0,.024), 0 18px 44px rgba(0,0,0,.055), inset 0 1px 0 rgba(253,253,252,.9)` | loops-so s02 |
| Cursor window | `0 0 0 1px rgba(38,37,30,.1), 0 28px 70px rgba(0,0,0,.14), 0 14px 32px rgba(0,0,0,.1)` | cursor-com s00 |
| Zed window | `0 0 0 1px rgba(205,208,213,.6), 0 20px 25px -5px rgba(110,115,125,.2), 0 8px 10px -6px rgba(110,115,125,.2)` | zed-dev s00 |
| Windsurf window | `0 18px 40px -16px rgba(0,0,0,.18)` plus `1px solid rgba(0,0,0,.08)` | windsurf-com s02 |
| Popover | `0 12px 28px -8px rgba(0,0,0,.18), 0 2px 6px rgba(0,0,0,.06)` | windsurf-com s02 |
| Cal.com raised ring | `inset 0 1px 0 #fff, 0 0 0 1px rgba(15,35,75,.07), 0 1px 2px rgba(15,35,75,.04)` | cal-com s05 |
| Vercel bubble | `0 0 0 1px rgba(0,0,0,.08), 0 2px 2px rgba(0,0,0,.04), 0 0 0 1px #fafafa` | vercel-com s05 |
| Brand halo | `0 4px 60px rgba(255,80,10,.06), 0 2px 12px rgba(0,0,0,.03)`. The prompt box uses `0 4px 100px rgba(255,80,10,.1)` | www-cloudflare-com s07 |
| Mercury chip | `0 1px 3px rgba(40,30,80,.12), 0 14px 40px rgba(130,110,200,.28)` | mercury-com s06 |
| Hard offset | `6px 6px 0 rgba(7,77,207,.04)` | Zed cookie card |

Dark pages:

| Name | Stack | Used by |
|---|---|---|
| Raycast window | `0 16px 48px 8px rgba(0,0,0,.2), 0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8)` | www-raycast-com s02, www-raycast-com-pro s01 |
| Raycast frame highlight | `inset 0 .5px 0 rgba(255,255,255,.3)` on the outer glass frame. Cards use `inset 0 1px 0 rgba(255,255,255,.1)` | Raycast, Raycast Pro |
| Linear inset | `box-shadow: inset 0 0 0 1px #23252A` on `rgb(15,16,17)` | linear-app s09 |
| Linear float | `border: 1px solid rgba(255,255,255,.12); box-shadow: 0 2px 32px rgba(0,0,0,.25)` | linear-app s04 |
| Page-colour shadow | `0 8px 12px #08090A, 0 0 64px #08090A`. The toast version is `0 8.6px 12.9px rgba(8,9,10,.8), 0 0 68px rgba(8,9,10,.7)` | linear-app-customer-requests s03, s05 |
| Polar shell | `0 16px 40px -12px rgba(0,0,0,.75)` | polar-sh s00 |
| ClickUp dark card | `-34px -13px 37px rgba(0,0,0,.17), -9px -3px 20px rgba(0,0,0,.2)` plus `inset 0 1px 0 #ffffff14` | clickup-com s07 |
| Railway upward glow | `0 -12px 127px rgba(65,78,166,.1), 0 -4px 46px .07, 0 -2px 22px .06, 0 -1px 11px .04, 0 -.4px 4.4px .03` | railway-com s01 |

What the stacks share:

- Every good stack has two layers or more: a tight contact layer (1 to 6px) and a long soft layer (18 to 103px).
- Negative spread (`-5px` to `-30px`) keeps the shadow under the card, so no grey halo shows at the sides. 34 pages use it.
- The colour is the page ink at low alpha: `rgba(50,50,93)` for Stripe navy, `rgba(49,38,59)` for Hex violet ink, `rgba(22,22,24)` for incident.io, `rgba(110,115,125)` for Zed grey.
- Elevation means importance. Stripe Tax uses S for pills, M for cards and XL for the hero card.

### 2.2 Edges, hairlines and rims

- Light hairline: `rgba(0,0,0,.05)` to `.1`. Vercel and Windsurf use `.08`, Campsite and Ramp `.1` (`rgba(33,33,33,.1)`), Cursor `rgba(38,37,30,.1)`. Warm paper pages tint the hairline with the ink: Granola `rgba(71,67,42,.2)`, Loops `#E9E8E6`, Plain `#e8e6e1` at 1.62px.
- Dark hairline: `rgba(255,255,255,.05)` to `.12`. Linear uses `.05` inside, `.08` on panels and `.12` on floating windows. Raycast Pro uses `.06`, Neon `lab(100 0 0 / .05)`. Resend uses a cool tint, `rgba(214,235,253,.19)`.
- A ring drawn as a spread shadow (`0 0 0 1px`) does not take layout space and stacks with the drop shadow. 36 pages use it.
- Top highlight on dark: `inset 0 1px 0 rgba(255,255,255,.1)` (Raycast Pro), `inset 0 .5px 0 rgba(255,255,255,.3)` (Raycast frame). On light: `inset 0 1px 0 #fff` (Cal.com), `inset 0 1.5px 0 rgba(255,255,255,.5)` (Arc).
- Gradient hairline: `border: 1px solid rgba(255,255,255,.6)` masked with `linear-gradient(#fff, transparent)` and set to `mix-blend-mode: overlay`. The top edge glows and the sides fade out (Slash).
- A shine that follows the pointer: a 1px border shown only through `radial-gradient(200px 200px at 0% 50%, #000, rgba(0,0,0,.2) 50%, transparent 70%)` (Linear s09). Framer does the same with a blue `#09f` border and `plus-lighter`.

### 2.3 Radii

- Each brand has one radius scale and keeps to it. Stripe: 6px windows, 8px cards, 4px chips. Linear: 12px windows, 8px inner views, 22px boards. Raycast: 26px windows, 20px cards. Loops: 20px shell, 14px cards, 12px sheet, 10px nodes. Render: 4px. Warp: 0.
- Nested radii: the inner radius is 60 to 80% of the outer. Loops 20/12, Linear 12/8, Mixpanel 16/12, Polar 16/12, Framer 25/15, Dub 20/12, Cal.com 22/18.
- A window cropped by its tile gets the radius on the visible corner only: `border-radius: 12px 0 0 0` (Windsurf), `8px 0 0 0` (Campsite) or `12px 12px 0 0` (Vercel Observability, Notion Calendar).

### 2.4 Glass

- Light glass fill: `rgba(248,250,253,.45)` with `blur(12px)` (Stripe), `rgba(246,246,247,.8)` with `blur(12px)` (Attio), `rgba(250,250,250,.5)` (Mixpanel), `linear-gradient(rgba(254,249,249,.55), rgba(242,241,243,.5))` (Hex), `rgba(252,249,245,.55)` with `blur(16px) saturate(1.3)` (Tines), white `.52` with `blur(30px) saturate(1.8)` (Cal.com menu bar), white `.5` with a 1px white `.8` edge (Orb chips).
- Dark glass: a white `.15/.12/.12/.15` vertical gradient with `blur(24px) saturate(1.5)` and `mix-blend-mode: plus-lighter` (Raycast pills). `rgba(0,0,0,.4)` with `blur(8px)` and a 1px white `.2` border (Raycast Pro popover). `rgba(24,24,27,.75)` with `blur(8px)` (Tuple pills over screenshots).
- Glass over video or photo: `rgba(175,178,206,.2)` with a 1px `rgba(175,178,206,.36)` border and `blur(20px)` (Mercury). `rgba(33,33,33,.2)` with a 1px white `.2` border and `blur(12px)` (Ramp).
- Glass only reads when something colourful sits behind it. Stripe puts it over a gradient, Tines over flowers, Attio over a blue wash `radial-gradient(90% 80% at 50% 100%, #e6ecff, #bccbff 45%, #86a0ee)`.

### 2.5 Light, glows and stages

- Halo under a dark card: `conic-gradient(from -39deg, #0091ff, #fa24ce 135deg, #fc6d7b 187deg, #fd9a46 210deg, #f687c6 234deg, #4fb9fa 342deg)` on a 204x40 ellipse with `blur(43px)` (clickup-com s08). Only a lit rim shows below the card.
- Glow behind a card on dark: `radial-gradient(#533afdc7, #f44bccc7 48%, #533afdc7)` on 353x463 with `blur(200px)` and `opacity .5` (stripe-com-radar s00).
- Status light: a 220px circle, `radial-gradient(closest-side, rgba(40,200,110,.7), transparent)` with `blur(24px)`, behind "98%" (Resend s07).
- Top spotlight on a dark card: `radial-gradient(70% 80% at 50% 0, rgba(255,255,255,.06) 3%, transparent 70%)` (Resend s04).
- Disc behind a light card: 550 to 750px, `radial-gradient(circle, #7F7DFC, #F44BCC 33%, #E5EDF5 66%)` at `opacity .5` (stripe-com s01).
- Corner glow on a light chart cell: `radial-gradient(40% 70% at 92% 100%, rgb(108 53 245 / .16), transparent)` (Render s04).
- Sunrise from stacked blobs: three ellipses with `radial-gradient(50% 50%, color 41-62%, transparent)`, `border-radius:100%`, `blur(10px)`, `opacity .85`, topped by a white `linear-gradient` with `blur(15px)` (stripe-com s01, Billing card).
- Built wallpaper: `radial-gradient(92% 74% at 40% 104%, #F25533 0, #F25533 44%, rgba(242,85,51,.55) 78%, transparent 104%)` under a peach top layer, plus five 50px-blurred discs at `.25` to `.73` (incident-io s01).
- Lit floor under a dark window: `linear-gradient(#08090A 10%, #D0D6E0 100%)` with a radial vignette, `radial-gradient(52% 57% at 50% 100%, rgba(8,9,10,0), rgba(8,9,10,.5))` (linear-app s01).
- Photo or painting stage: `object-fit: cover` under a `linear-gradient(rgba(0,0,0,.3), rgba(0,0,0,.05))` darkening layer (Railway). Cursor puts a painting in a 4px box tinted `rgba(38,37,30,.05)`. Polar sets the window about 49px inside a dune photo.
- Glow blur sizes in use: 8px (Clerk pill glow), 20 to 43px (Raycast, ClickUp), 50px (incident.io), 64px (Cloudflare), 200px (Stripe Radar, Dub).

### 2.6 Masks and fades

- Bottom dissolve: `linear-gradient(#000 40-55%, transparent 90-100%)`. Raycast Pro uses 55%, Resend 40%, Dub 50% to 90%, ClickUp `#000 52%, transparent 92%`, Framer `#000 44%, rgba(0,0,0,.32) 71%, transparent 95%`.
- Under floating pills: `linear-gradient(#000 calc(100% - 72px), rgba(0,0,0,.25) calc(100% - 36px), transparent)` (Raycast s02).
- Two axes at once: two gradients with `mask-composite: intersect` (`-webkit-mask-composite: source-in`). Linear s04 uses `linear-gradient(#000 40%, transparent 90%)` and `linear-gradient(to right, #000 68%, transparent 96%)`. Mercury multiplies a vertical 10/14/86/90% mask by a horizontal 22/25/73% one on video.
- Both ends of a row: `linear-gradient(90deg, transparent, #000 64px, #000 calc(100% - 224px), transparent)` (Raycast reel), or 16px each side for tab rows (Stripe Payments).
- Radial focus: `radial-gradient(652px 340px at 50% calc(50% - 32px), #000 32.7%, transparent)` makes the neighbouring states ghost around one crisp card (Clerk hero). Ramp ghosts its outer logos with `radial-gradient(60% 55% at 50% 53%, #000 50%, rgba(0,0,0,.9) 50%, rgba(0,0,0,.15) 80%, transparent 100%)` (ramp-com s03).
- Code gutter and right edge: `linear-gradient(90deg, #000 38px, transparent 38px, #000 58px, #000 calc(100% - 20px), transparent)` (Stripe Tax and Payments).
- Text end fade instead of an ellipsis: `linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px))` (Zed). Arc uses 18px.
- Overlay fades in the page colour, for rasters or when a mask would eat a shadow: 160px `linear-gradient(to top, #fafafa, transparent)` (Vercel), 20% height (Vercel Observability), 56px `linear-gradient(to top, #fff 50%, transparent)` (ReadMe), 80px (Trigger.dev), and the four-stop `rgba(252,252,252,.92) / .62 36% / .22 68% / 0` (Cursor composer).

### 2.7 Ghosts and dimming

- Toast stack: widths 453 / 431 / 409 / 388 / 366px, 18px lower each step, opacity 1 / .7 / .4 / .1 / 0 (linear-app-customer-requests s05).
- ClickUp ghost windows: offset about 37px, opacity 0 / .5 / .8 / 1 (clickup-com s08 role stack).
- Render sandboxes: top 0 / 26 / 52px, left -12 / -6 / 0px, opacity .4 / .7 / 1.
- ReadMe ghost card: `opacity .5` with `translate(-20px,-14px)` behind the hero card.
- Dimmed rows at the end of a list: opacity 1, 1, .4, .15 (Linear Customer Requests). Notion AI greys non-focus rows to `rgba(0,0,0,.35)` and lifts one row with `0 8px 24px rgba(0,0,0,.08)`.
- Rear panel: about 55% opacity with a smaller radius (12px) behind a 20px front panel (Linear Customer Requests s00).
- Depth of field: `filter: blur(0px)` stepping to `blur(2px)` down a list (Dub).

### 2.8 Grids and texture

- Dot grid, light: `radial-gradient(#E9E8E6 .85px, transparent .85px) 0 0/22px 22px` (Loops), `#e4e4e7 1px` at 16px (Mixpanel), `rgba(26,21,34,.07)` at 22px (Warp), `rgba(203,214,224,.35) 18.75%` at 16px (Stripe Connect).
- Dot grid, dark: `rgba(255,255,255,.06) 1px` at 16px inside a `#13111c` window (Railway). Stripe uses a 10px SVG tile of 2px `#30437F` squares at `opacity .46`, masked top and bottom.
- Line grid: `linear-gradient(#182659 1px, transparent 1px)` plus the same rotated 90deg at 72px on `#0a0f3c`, only a little lighter than the ground (stripe-com-radar s00). Render uses `#0d0d0d14` lines at 24px, masked with `radial-gradient(54% 330px at 50% 100%, #000, transparent)` so the grid rises from the bottom.
- Noise: an image at `opacity .03` (Zed) or `.06` (Hex) over the whole page wrapper.
- Hatch: an SVG `<pattern>` 4px wide at 45deg with a white `.12` line (Polar), or `repeating-linear-gradient(135deg, rgba(255,255,255,.18) 0 2px, transparent 2px 7px)` (Trigger.dev).

### 2.9 Connectors

- Dotted on dark: `stroke-dasharray="1 4"`, `stroke-linecap="round"`, `#4A5FD0` (Stripe s13). Dashed on dark: `3 3`, `#44435a` (Railway).
- Dotted on light: `1 3` in the brand indigo `#533afd` (Stripe Radar), `1.5 3` in orange `#ff5a1f` (GitBook), `3 4` in `#c4c2c0` at 1.2px (xAI).
- Solid elbows: 1px `#D9D8D5` with 8px rounded corners (Loops), `#c9ccd3` with 12px `Q` corners (Attio), quarter circles of 24px radius at white `.16` (Linear Customer Requests).
- End bead: an 8px dot with a 1px white border and Stripe shadow S. A 2.5px dot sits on the trunk start (Linear Customer Requests, `#5e6ad2`).
- Pill labels sit on the line: white, 11px/500, `letter-spacing .18px`, full radius (Stripe Connect).
- Fan-out: one bezier trunk split into four, with a gradient stroke from `#555` at the trunk to `#ddd` at the tips (Vercel Observability s06).

### 2.10 Motion timings

| Effect | Value | Page |
|---|---|---|
| Pill pop | `scale(.8)` to 1 with opacity, .4s, staggered | Stripe Connect |
| Card enter | `translateY(12px)` and opacity, .5s | Mixpanel |
| Tooltip pop | `translateY(8px) scale(.94)`, .4s, .6s delay | Mixpanel |
| Rise | 700ms `cubic-bezier(.2,.8,.2,1)`, 150ms delay | Polar |
| Token entrance | `translateY(12px)`, .6s `cubic-bezier(.2,.7,.2,1)` | Notion Calendar |
| Isometric lift | 31.667px per slab, .8s `cubic-bezier(.2,.7,.2,1)`, staggered | Linear |
| Message in | opacity, `blur(4px)` and `translateY(8px)`, .5s, next one .8s later | Plain |
| Word in | opacity and `blur(4px)` per word span, .4s | Plain |
| Log line in | opacity and `translateY(4px)`, .3s per line | Render |
| Text reveal | `blur(8px)` to 0 with opacity, staggered | Linear |
| Step crossfade | opacity, `blur(2px)`, `scale(.985)`, .4s | Cal.com |
| Tab swap | out: `blur(4px)` and opacity 0, .5s, both assets stacked in one grid cell | Mercury |
| Popover move | `transition: top .4s cubic-bezier(.2,.8,.2,1)` | Windsurf |
| Dash draw | `stroke-dashoffset` 200 to 0, 1.2s linear | Stripe Radar |
| Marching arrows | `background-position` loop, 1.2s linear | Stripe Connect |
| Border beam | full turn in 6s linear | ClickUp, Stripe Radar |
| Shimmer | 200 to 300% background size, 2s linear infinite | Cursor, Windsurf, Linear Agents |
| AI text wipe | `background-position` 100% to 0, about 1.2s ease-out | Granola |
| Caret | 1s `steps(1)` blink | Polar, Cal.com, Notion AI |
| Cursor travel | `transform` 1.2s ease | Tuple |
| Key press | `translateY(4px)`, .12s | Tuple |
| Active card | `scale(1.018)` plus a second shadow layer fading in, .4s | Stripe Connect |
| Hover lift | `translateY(-2px)` and a blue border, .15s | Warp |
| Hover dimmer | `scale(1.02)` plus `rgba(0,0,0,.2)` on neighbours, .3s | Slash |
| Drift | `translateY(-10px)`, 8s ease-in-out alternate | Tines |
| Marquee | `translateX(-50%)` on a doubled strip, 20 to 60s linear | incident.io, Retool |

The easing that keeps coming back is a fast ease-out: `cubic-bezier(.2,.7,.2,1)` or `cubic-bezier(.2,.8,.2,1)`.

---

## 3. What separates the best pages

**1. They draw the product in code, at true scale, with one story.** Stripe, Linear, Hex and incident.io build live DOM with selectable text at 11 to 13px. They use one invented case across the page: incident.io's INC-22189 checkout outage with a Go file and line, Linear's "Faster app launch" project, Hex's NexaCorp. Better Stack shows the opposite at betterstack-com s00. Its tilted log UI is a baked 875x609 JPG, so the type is soft, the perspective is frozen, and nothing can move.

**2. They use one house recipe for every object.** Stripe Tax uses S, M and XL shadow steps, and the biggest card gets the biggest shadow (stripe-com-tax s00, s10). Hex gives four windows (chat, Claude, Slack, CLI) the same ring plus 26px and 103px ink shadows, with lower alphas on the back windows (hex-tech s02). Loops wraps six products in one 14px shell with a Human/Agent header (loops-so s02). Pages scored 6 mix recipes. Cloudflare's agents terminal has a brand halo, while its other white sections sit on `rgba(0,0,0,.02)` shadows that cannot be seen.

**3. Their shadows are tinted, layered and pulled in.** Compare `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` (Stripe) with a default `0 10px 30px rgba(0,0,0,.3)`. The first lifts the card with no grey halo, and the navy tint matches the page ink. Raycast goes further on dark: a 0.5px black ring, a contact shadow, a long shadow, a wide faint glow, then a white inset highlight on the frame (www-raycast-com s02). The edge stays crisp on black.

**4. They dissolve instead of cutting.** Linear's kanban fades out through two intersected masks. Only the bright Slack card in front has a shadow (linear-app s04). Ramp's logo field ghosts out under a radial mask (ramp-com s03). Weaker pages cut hard. Campsite's hero window stops at the section edge, and Ramp's policy card crops a title mid-word, which reads as a bug.

**5. The annotation layer carries the idea.** In stripe-com-tax s00, a dotted connector runs from a greyed tax line, out of the card, through a "US$2.05" pill, to a "Postcode: 99999" node. The checkout becomes an explanation. Stripe Connect hangs dashed-ring role pills and euro price pills on 1px lines with 8px beads, and the numbers add up (stripe-com-connect s00). Stripe Radar draws dashed pink wires from a form to a fraud checklist as you watch (stripe-com-radar s00). Missing annotation is the clearest gap on weaker pages. The studies flag "no callouts" on Stripe Payments, Windsurf and Lemon Squeezy (all 6), and on Resend, Granola and Zed (7). Linear and Loops are flagged too, and they make up for it with dimming and a single selected node.

**6. Colour goes only where the meaning is.** ClickUp puts one blurred conic halo under each dark card, so colour spills only at the focal object (clickup-com s08). Resend uses a green glow as the status light behind "98%". Vercel Observability uses one red line and an `rgb(255,240,240)` band for the anomaly. Mixpanel shows the miss at mixpanel-com s04: a loud mesh gradient fills the cell, while the card in it holds one empty purple line chart. The colour says nothing.

**7. Things are caught mid-action.** Hex leaves a tooltip mid-hover and a "Thought for 11 seconds" row. Ramp puts spinner glyphs in the empty Category and Department fields while the agent works (ramp-com s03). Railway prints real build logs under a "Starting deployment..." toast (railway-com s01). Plain blurs in each message of a support thread, with "Working..." in the header (www-plain-com s04). Warp shows parallel agents with a 224-cell glyph grid in which about 7.5% of the cells flip to blue on a timer (www-warp-dev s00). It is cheap to build and means something.

**8. One bright thing, everything else lower.** The Linear Customer Requests toast stack runs at opacity 1, .7, .4 and .1 behind one full-contrast toast (linear-app-customer-requests s05). Linear dims back panels to 30 to 60%. It goes wrong when the dimming has no anchor. Vercel's sandbox ghosts are under 3% contrast, so the card looks empty (vercel-com s05).

**9. They break the single box.** In incident-io s01 a phone, a Slack-style thread and a terminal each cross the Mac window's edge, each with its own shadow weight. In railway-com s01 the tab bar overlaps the window bottom with a five-layer blue glow. Stripe's terminal overlaps the frosted checkout (stripe-com s01). The pages scored 6 put one window in one tile, again and again. The Windsurf study calls this "reads as repetition".

---

## 4. Mistakes that make illustrations look flat, cheap, generic or AI-made

1. **Baking the UI into a JPG or PNG.** Fifteen pages do this for most visuals, and none of them scores above 7. Text goes soft at 2x (Retool serves `w=828&q=75`). Nothing can animate, theme or translate. A typo stays forever: Weavy's diagram says "PROPMT". If the picture is UI, build it as DOM.
2. **One black drop shadow.** `0 10px 30px rgba(0,0,0,.3)` with no ring and no contact layer is the default look. It leaves a grey halo on every side.
3. **No edge on white-on-white.** A white card on a white or near-white page with only a 2 to 5% shadow disappears on bright screens. The studies flag this on Campsite, Notion AI, Loops and Cloudflare. Always add a ring.
4. **A hard crop, or a crop through the key word.** Crop through data rows and secondary windows. Do not cut through the title, the hero number or the button. Ramp's policy card and Raycast's Translate rows cut text mid-word and read as broken.
5. **Dimming with no anchor.** Linear's Gantt and ChatPRD panels are unreadable at rest. Vercel's ghosts sit under 3% contrast. Keep one element at full contrast and keep ghosts at 10% opacity or more.
6. **A generic mesh gradient as the stage.** A saturated blob field with a small card in the middle reads as a template (mixpanel-com s04). Tie the stage to the brand palette and let the UI reuse those colours. The Stripe billing meter uses the same violet, pink and yellow as the blobs behind it.
7. **An empty resting state.** Scroll-triggered builds leave blank boxes in stills, for fast scrollers and for reduced-motion users: Mixpanel s04 and s06, Plain s05, Raycast s03 and s08, Cloudflare s04. The markup must show the finished scene. Animate from an offset state to the finished one, never the other way.
8. **Text too small to read.** Mock text at 8 to 11px is texture. The studies flag Mixpanel (8px), Notion Calendar (8px), Railway environments (6px) and Warp's computer-use scene, which is scaled to 0.49. Text you want read should be 12 to 14px after scaling.
9. **Glow with no meaning, or many glows.** Several coloured blobs behind every card is the AI-made look. ClickUp and Resend spend one glow per card, behind the thing that matters.
10. **Wires that go nowhere or cross by accident.** Clerk's fraud card has a vertical line ending at empty nodes. incident.io s04 has connectors crossing in a way that looks unplanned. Weavy's 1px light grey wires on a pale plate almost vanish. Every wire needs two ends and one direction.
11. **Skeletons in place of content.** Skeleton bars everywhere say "placeholder". Campsite keeps real titles and names above its 8px skeleton bars. GitBook makes one orange bar the focal point among mint ones. Mixpanel's grey skeleton blocks "carry little meaning".
12. **Mixed visual languages.** Raster 3D next to flat UI splits the page: Retool's glass-hand CTA, ClickUp's s05 renders, Zed's dark rasters on a light page.
13. **Radius mismatch.** Granola's square photo tiles sit next to 24 to 28px windows. Nested radii that do not step down look wrong too.
14. **Decoration that explains nothing.** Stripe's starburst, Raycast's hero ribbon and Mercury's "Guidance" dots work only with a caption. Use atmosphere art once per page at most, in the hero.
15. **Heavy Lottie for things CSS can do.** Dub's funnel scene has 57 SVGs and cannot be edited as HTML. Use CSS transitions for UI states and keep Lottie for drawn characters.

---

## 5. Rules and recipes

### 5.1 Rules

Build:

1. Build product UI as real DOM at true scale (12 to 14px body text, 11px labels). Never use a screenshot for a UI you can type.
2. Write one invented story with specific data and use it in every panel: one company, IDs, amounts that add up, names, timestamps.
3. Author each scene at a fixed design size (for example 1200x720) and scale it to its container with `transform: scale()`. Keep the factor between 0.75 and 1.25. Plain does this (matrix 1.186), and Warp's 0.49 shows what goes wrong below that.
4. Use canvas or WebGL only for hundreds of marks (particles, rays, globes). Put the labels in DOM on top, as Hex and Shopify do.

Depth:

5. Define one shadow scale (S, M, L) as tokens, tinted with the page ink, each with a contact layer and a long negative-spread layer. Give the most important object the largest step.
6. Give every raised surface a hairline: `0 0 0 1px` at 5 to 10% black on light, 5 to 12% white on dark.
7. On dark pages, do not rely on drop shadows. Use an inset hairline, a 1px top highlight, page-colour shadows, dimming and one coloured halo.
8. Wrap hero windows in a double frame: a rim of 4 to 12px around an inner sheet. Make the inner radius 60 to 80% of the outer.
9. Use glass only where colour sits behind it. Light glass is 45 to 80% white with 12 to 16px blur. Dark glass pills are 12 to 15% white with 24px blur, `saturate(1.5)` and `plus-lighter`.

Composition:

10. Crop every scene off at least one edge. Crop through rows and secondary windows, never through the hero number, title or button.
11. Dissolve the cropped edge with a mask (40 to 55% solid, then fade out), or use an overlay fade in the exact page colour.
12. Break the single box. Let one object (a chip, popover, phone or toast) cross the frame edge, and give it the strongest shadow in the scene.
13. Keep one element at full contrast. Dim the rest to 30 to 70%, and ghost layers to 10 to 50%, in even steps.
14. Use one accent colour, and spend it on the thing being explained: the selected node, the focus ring, the anomaly, the glow.

Annotation:

15. Explain with the annotation layer: a dotted or dashed connector, end beads, a pill label with the real value, and a node outside the card.
16. Draw connectors as SVG with rounded elbows (8 to 24px corner radius). Every wire has a start and an end, and none cross.
17. Show one selected state per diagram: a dark or accent 1px border plus a 3 to 4px tinted halo ring.

Motion:

18. Write keyframes as `from` only, with `animation-fill-mode: both`, so the finished state is the natural CSS state.
19. Enter with opacity plus 8 to 12px of `translateY` over .4 to .7s, eased `cubic-bezier(.2,.8,.2,1)`. Stagger by 60 to 150ms.
20. Tie each motion to a meaning: wires draw to show flow, logs print to show work, pills pop to show money, a shimmer shows thinking.
21. Honour `prefers-reduced-motion` by showing the finished state at once.

Texture and type:

22. Add one quiet texture at most: a dot grid at 5 to 10% contrast masked at the edges, or noise at 3 to 6% opacity.
23. Set machine values (IDs, logs, amounts, code) in mono, and labels in the UI sans. For the one big number, a light serif or a gradient fill makes the UI look designed (Loops, Stripe).
24. Fade long text at the end with a mask instead of an ellipsis.

### 5.2 Recipe library

Each recipe is self-contained. Swap in the brand ink and accent. The comments name the source page.

#### R1. Shadow and edge tokens

```css
:root{
  /* light: Stripe scale, tinted with the page ink */
  --ink: 50,50,93;
  --sh-s: 0 2px 5px -1px rgba(var(--ink),.25), 0 1px 3px -1px rgba(0,0,0,.3);
  --sh-m: 0 13px 27px -5px rgba(var(--ink),.25), 0 8px 16px -8px rgba(0,0,0,.3);
  --sh-l: 0 30px 45px -30px rgba(var(--ink),.25), 0 18px 36px -18px rgba(0,0,0,.1);
  --sh-xl: 0 50px 100px -20px rgba(var(--ink),.25), 0 30px 60px -30px rgba(0,0,0,.3);
  /* light: geometric ramp (Clerk); use alone for quiet, flat brands */
  --ramp: 0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px rgba(19,19,22,.05),
          0 3px 3px -1.5px rgba(19,19,22,.05), 0 6px 6px -3px rgba(19,19,22,.05),
          0 12px 12px -6px rgba(19,19,22,.05), 0 24px 24px -12px rgba(19,19,22,.05);
  --ring: 0 0 0 1px rgba(0,0,0,.08);
  /* dark: Raycast window stack */
  --sh-dark: 0 16px 48px 8px rgba(0,0,0,.2), 0 0 0 .5px rgba(0,0,0,.75),
             0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8);
  --hair-dark: rgba(255,255,255,.08);
  --hi-dark: inset 0 1px 0 rgba(255,255,255,.1);
}
.card{background:#fff;border-radius:8px;box-shadow:var(--ring),var(--sh-m)}
.card--hero{box-shadow:var(--ring),var(--sh-xl)}
.pill{box-shadow:var(--sh-s)}
```

#### R2. Light card shell (Loops)

```css
.shell{background:#FDFDFC;border:1px solid #E9E8E6;border-radius:14px;
  box-shadow:0 1px 2px rgba(0,0,0,.024),0 18px 44px rgba(0,0,0,.055),inset 0 1px 0 rgba(253,253,252,.9)}
.shell>header{display:flex;align-items:center;gap:8px;height:48px;padding:0 12px;border-bottom:1px solid #E9E8E6}
.shell .canvas{background:radial-gradient(#E9E8E6 .85px,transparent .85px) 0 0/22px 22px;height:470px;position:relative}
```

#### R3. Ink-tinted window with back windows (Hex)

```css
.win{background:#fff;border-radius:6px;
  box-shadow:0 0 0 1px rgba(49,38,59,.32),0 103px 103px rgba(49,38,59,.12),0 26px 57px rgba(49,38,59,.15)}
.win.back{box-shadow:0 0 0 1px rgba(49,38,59,.22),0 103px 103px rgba(49,38,59,.09),0 26px 57px rgba(49,38,59,.1)}
.stage{position:relative;overflow:hidden;background:#f6f1f2}          /* crop satellites at the edge */
.stage::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.06;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
```
(The SVG noise is a stand-in for Hex's `light-bkg-noise.webp`.)

#### R4. Frosted double frame on a gradient stage (Stripe)

```html
<div class="stage">
  <div class="disc"></div>
  <div class="rim">
    <div class="bar"><i></i><i></i><i></i><span>roastery.com/checkout</span></div>
    <div class="page"><!-- real checkout rows, 1px #E5EDF5 dividers --></div>
  </div>
</div>
<style>
.stage{position:relative;overflow:hidden;border:1px solid #E5EDF5;border-radius:8px;height:560px;
  background:linear-gradient(200deg,#f6d1f5,#e24bd6 55%,#ff8a2a 100%)}  /* Radar's stage; stands in for Stripe's raster wash */
.disc{position:absolute;width:550px;height:550px;right:-60px;top:80px;border-radius:50%;opacity:.5;
  background:radial-gradient(circle,#7F7DFC,#F44BCC 33%,#E5EDF5 66%)}
.rim{position:absolute;left:290px;top:120px;width:630px;padding:0 6px 6px;border-radius:6px;
  background:rgba(248,250,253,.45);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  box-shadow:0 15px 35px rgba(23,23,23,.08)}
.bar{display:flex;align-items:center;gap:6px;height:32px;padding:0 6px}
.bar i{width:8px;height:8px;border-radius:50%;background:rgba(10,37,64,.15)}
.bar span{margin:0 auto;padding:1px 40px;border-radius:16px;background:rgba(255,255,255,.38);font:11px system-ui;color:#425466}
.page{background:#fff;border-radius:6px;box-shadow:0 3px 6px rgba(23,23,23,.06);height:520px;font:12px/1.4 system-ui;color:#0a2540}
</style>
```
Opaque variant (Loops hero): `.rim{background:#F1F0EF;padding:12px;border-radius:20px;box-shadow:inset 0 0 0 1px #DAD9D6,0 24px 48px -24px rgba(33,32,28,.22)}` and `.page{border:1px solid #E9E8E6;border-radius:12px}`.
Glass rim variant (Mixpanel): `.rim{padding:4px;border-radius:16px;background:rgba(250,250,250,.5);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.2),inset -2px -2px 4px rgba(0,0,0,.05),inset 2px 2px 2px #fff,0 8px 40px rgba(0,0,0,.1)}` with an inner radius of 12px.

#### R5. Dark glass window with floating pills (Raycast)

```html
<div class="frame"><div class="win">
  <div class="content"><!-- rows --></div>
  <div class="gpill" style="left:8px">Clipboard History</div>
  <div class="gpill" style="right:8px">Copy to Clipboard <kbd>&#9166;</kbd></div>
</div></div>
<style>
.frame{position:relative;padding:12px;border-radius:32px;border:1px solid rgba(255,255,255,.08); /* radius = window 26 + padding; Raycast's own frame is 19px around a wider stage */
  background:radial-gradient(85% 50% at 51% 5%,rgba(255,150,150,.11),rgba(222,226,255,.08) 46%,rgba(241,242,255,.02)),rgba(0,0,0,.44);
  box-shadow:0 0 40px 20px rgba(255,255,255,.03),inset 0 .5px 0 rgba(255,255,255,.3)}
.win{position:relative;width:750px;height:475px;border-radius:26px;overflow:hidden;
  background:linear-gradient(rgba(17,18,23,.96),rgba(17,18,23,.98));
  box-shadow:0 16px 48px 8px rgba(0,0,0,.2),0 0 0 .5px rgba(0,0,0,.75),0 4px 8px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.8)}
.content{height:100%;-webkit-mask-image:linear-gradient(#000 calc(100% - 72px),rgba(0,0,0,.25) calc(100% - 36px),transparent);
  mask-image:linear-gradient(#000 calc(100% - 72px),rgba(0,0,0,.25) calc(100% - 36px),transparent)}
.gpill{position:absolute;bottom:8px;height:36px;padding:0 12px;display:flex;align-items:center;gap:8px;border-radius:18px;
  color:#fff;font:13px system-ui;mix-blend-mode:plus-lighter;
  background:linear-gradient(rgba(255,255,255,.15),rgba(255,255,255,.12) 20%,rgba(255,255,255,.12) 80%,rgba(255,255,255,.15));
  -webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);box-shadow:0 0 0 .5px rgba(0,0,0,.25)}
</style>
```

#### R6. Dark panel without a drop shadow (Linear)

```css
body{background:#08090A}
.panel{background:#0F1011;border-radius:12px;box-shadow:inset 0 0 0 1px #23252A}
.panel--float{background:#161718;border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 2px 32px rgba(0,0,0,.25)}
.menu{background:#141516;border:1px solid rgba(255,255,255,.05);border-radius:8px;box-shadow:0 8px 12px #08090A,0 0 64px #08090A} /* page-colour shadow */
.dim{opacity:.55}                                       /* rear panel */
.diff .del{background:rgba(235,87,87,.12)} .diff .add{background:rgba(76,183,130,.1)}
```

#### R7. Stages

```css
/* Stacked blob sunrise (Stripe billing) */
.sunrise{position:relative;overflow:hidden;background:#fff}
.sunrise i{position:absolute;left:-20%;right:-20%;height:55%;border-radius:100%;filter:blur(10px);opacity:.85}
.sunrise i:nth-child(1){bottom:-30%;height:60%;background:radial-gradient(50% 50%,rgba(83,58,253,.8) 62.5%,transparent)}
.sunrise i:nth-child(2){bottom:10%;background:radial-gradient(50% 50%,rgba(243,99,243,.8) 53.85%,transparent)}
.sunrise i:nth-child(3){bottom:35%;background:radial-gradient(50% 50%,#FFCF5E 41.35%,transparent)}
.sunrise::after{content:"";position:absolute;inset:0 0 40% 0;filter:blur(15px);background:linear-gradient(#fff 41.35%,transparent)}

/* Built wallpaper (incident.io) */
.wall{position:relative;overflow:hidden;border-radius:24px;background:#F1EBE2;
  background-image:radial-gradient(92% 74% at 40% 104%,#F25533 0,#F25533 44%,rgba(242,85,51,.55) 78%,transparent 104%)}
.wall::before{content:"";position:absolute;inset:0;
  background:radial-gradient(100% 106% at 50% -10%,rgba(254,228,209,.99),rgba(254,228,209,.7) 47%,transparent 80%)}

/* Lit floor under a dark window (Linear) */
.floor{padding:48px 48px 0;border-radius:6px;
  background:radial-gradient(52% 57% at 50% 100%,rgba(8,9,10,0),rgba(8,9,10,.5)),linear-gradient(#08090A 10%,#D0D6E0 100%)}

/* Photo or painting with a tint (Railway) */
.photo{position:relative;overflow:hidden;border-radius:16px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)}
.photo>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.photo::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.3),rgba(0,0,0,.05))}
```

#### R8. Edge masks

```css
.fade-b{-webkit-mask-image:linear-gradient(#000 55%,transparent);mask-image:linear-gradient(#000 55%,transparent)}
.fade-br{ /* Linear s04 */
  -webkit-mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  -webkit-mask-composite:source-in;
  mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  mask-composite:intersect}
.fade-x{mask-image:linear-gradient(90deg,transparent,#000 64px,#000 calc(100% - 64px),transparent)}
.focus{mask-image:radial-gradient(650px 340px at 50% 48%,#000 33%,transparent)}        /* Clerk */
.ghost-ring{mask-image:radial-gradient(60% 55% at 50% 53%,#000 50%,rgba(0,0,0,.9) 50%,rgba(0,0,0,.15) 80%,transparent)} /* Ramp */
.text-end{white-space:nowrap;overflow:hidden;
  mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent calc(100% - 4px))}  /* Zed */
.code-mask{mask-image:linear-gradient(90deg,#000 38px,transparent 38px,#000 58px,#000 calc(100% - 20px),transparent)} /* Stripe */

/* Overlay fade: use over rasters, or when a mask would clip a shadow. Match the page colour exactly. */
.fade-over{position:relative}
.fade-over::after{content:"";position:absolute;inset:auto 0 0;height:160px;pointer-events:none;
  background:linear-gradient(to top,var(--page,#fafafa),transparent)}
```

#### R9. Crop and bleed

```css
.tile{position:relative;overflow:hidden;border-radius:16px;aspect-ratio:1;background:linear-gradient(180deg,#f2eeed 55%,#bcd0ef)}
.tile .win{position:absolute;left:40px;top:60px;right:-40px;bottom:-40px;   /* Retool: runs off right and bottom */
  border-radius:12px 0 0 0;background:#fff;border:1px solid rgba(0,0,0,.08);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.18)}                               /* Windsurf */
/* Make the window wider than the stage to crop it on one side (Cursor, Hex x=-67) */
.stage{overflow:hidden}.stage .win.wide{width:115%;margin-left:-67px}
```

#### R10. Receding deck (Linear Customer Requests)

```html
<div class="deck">
  <div class="toast" style="--w:453px;--y:0;--o:1;--z:5">…</div>
  <div class="toast" style="--w:431px;--y:18px;--o:.7;--z:4"></div>
  <div class="toast" style="--w:409px;--y:36px;--o:.4;--z:3"></div>
  <div class="toast" style="--w:388px;--y:54px;--o:.1;--z:2"></div>
</div>
<style>
.deck{position:relative;height:140px}
.toast{position:absolute;left:50%;top:var(--y);width:var(--w);height:80px;translate:-50% 0;opacity:var(--o);z-index:var(--z);
  background:#191a1b;border:1px solid #23252a;border-radius:12px;
  box-shadow:0 8.6px 12.9px rgba(8,9,10,.8),0 0 68px rgba(8,9,10,.7);transition:opacity .4s,top .4s}
</style>
```
On light pages, swap to `#fff`, a ring of `rgba(0,0,0,.08)` and the Campsite micro shadow. Order the cards so the front one is the one being explained.

#### R11. Halo, spotlight and status light (ClickUp, Resend)

```css
.cell{position:relative;overflow:hidden;background:#000;border:1px solid #1c1c1c;display:grid;place-items:end center;padding-bottom:50px;height:360px}
.halo{position:absolute;left:50%;bottom:50px;width:204px;height:40px;translate:-50% 0;border-radius:50%;filter:blur(43px);
  background:conic-gradient(from -39deg,#0091ff,#fa24ce 135deg,#fc6d7b 187deg,#fd9a46 210deg,#f687c6 234deg,#4fb9fa 342deg)}
.mem{position:relative;width:220px;padding:16px;border-radius:15px;background:linear-gradient(#111 24%,#000);
  box-shadow:inset 0 0 0 1px #2a2a2a,inset 0 1px 0 #ffffff14;color:#eee}
.spot{position:absolute;inset:0 0 auto;height:324px;pointer-events:none;
  background:radial-gradient(70% 80% at 50% 0,rgba(255,255,255,.06) 3%,transparent 70%)}
.status{position:absolute;width:220px;height:220px;border-radius:50%;filter:blur(24px);
  background:radial-gradient(closest-side,rgba(40,200,110,.7),transparent)}  /* behind the "98%" */
```

#### R12. Grids and texture

```css
.dots-light{background:radial-gradient(#E9E8E6 .85px,transparent .85px) 0 0/22px 22px}
.dots-dark{background:#13111c radial-gradient(rgba(255,255,255,.06) 1px,transparent 1px) 0 0/16px 16px}
.lines-dark{background:#0a0f3c;background-image:linear-gradient(#182659 1px,transparent 1px),linear-gradient(90deg,#182659 1px,transparent 1px);background-size:72px 72px}
.grid-rise{position:relative;isolation:isolate}
.grid-rise::before{content:"";position:absolute;inset:0;z-index:-1;
  background:linear-gradient(90deg,#0d0d0d14 1px,transparent 1px) 0 0/24px 24px,linear-gradient(#0d0d0d14 1px,transparent 1px) 0 0/24px 24px;
  -webkit-mask-image:radial-gradient(54% 330px at 50% 100%,#000,#000000b3 38%,#00000040 70%,transparent);
  mask-image:radial-gradient(54% 330px at 50% 100%,#000,#000000b3 38%,#00000040 70%,transparent)}  /* Render */
.dots-fade{background:radial-gradient(circle at 1px 1px,rgba(26,21,34,.07) 1px,transparent 0) 0 0/22px 22px;
  mask-image:linear-gradient(#000 60vh,transparent)}                                                  /* Warp */
```

#### R13. Callout chain: bead, line, value pill, node (Stripe Tax and Connect)

```html
<div class="row">Sales tax <i class="obf"></i>
  <span class="callout"><b class="bead"></b><i class="wire"></i><span class="vpill">US$2.05</span><i class="wire"></i><b class="bead"></b>
    <span class="node">Postcode: 99999</span></span>
</div>
<style>
.row{position:relative;display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid #e6ebf1;color:#9966ff}
.obf{width:54px;height:21px;border-radius:4px;
  background:linear-gradient(95deg,rgba(255,255,255,.3),rgba(255,255,255,0) 95%),linear-gradient(#fafafa,#ededed 90%)}
.callout{position:absolute;left:100%;top:50%;translate:0 -50%;display:flex;align-items:center;white-space:nowrap}
.bead{width:8px;height:8px;border-radius:50%;background:#96f;border:1px solid #fff;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.wire{width:24px;height:1px;background:#96f}
.vpill{padding:0 10px;line-height:22px;border-radius:9999px;background:#fff;color:#0a2540;font:500 11px system-ui;letter-spacing:.18px;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3);animation:pop .4s .3s both}
.node{margin-left:6px;padding:14px 20px;border-radius:8px;background:#fff;color:#0a2540;font:500 13px system-ui;
  box-shadow:0 6px 12px -2px rgba(50,50,93,.25),0 3px 7px -3px rgba(0,0,0,.3);animation:pop .4s .45s both}
@keyframes pop{from{opacity:0;transform:scale(.8)}}
</style>
```
Role pill (Connect): a solid fill with `outline:1px dashed #cfd7df; outline-offset:3px; border-radius:9999px; padding:10px 18px; font:500 14px; color:#fff`.

#### R14. SVG connectors: elbows, dotted, draw-on, marching

```html
<svg class="wires" viewBox="0 0 920 470" fill="none">
  <!-- rounded elbow (Loops/Attio): straight, quarter turn, straight -->
  <path d="M460 120 V150 Q460 160 450 160 H210 Q200 160 200 170 V200" stroke="#D9D8D5" stroke-width="1"/>
  <!-- dotted on dark (Stripe) -->
  <path d="M400 260 H680" stroke="#4A5FD0" stroke-dasharray="1 4" stroke-linecap="round"/>
  <!-- draws itself in -->
  <path class="draw" pathLength="1" d="M0 20 H110 V180" stroke="#f44bcc"/>
  <circle cx="110" cy="180" r="3" fill="#f44bcc"/>
</svg>
<style>
.wires{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.2s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes draw{to{stroke-dashoffset:0}}
/* marching arrows between nodes (Stripe Connect) */
.march{height:8px;width:65px;background:repeating-linear-gradient(90deg,#0073e6 0 8px,transparent 8px 12px);
  -webkit-mask:linear-gradient(90deg,#000,transparent);mask:linear-gradient(90deg,#000,transparent);animation:march 1.2s linear infinite}
@keyframes march{to{background-position:12px 0}}
</style>
```
`pathLength="1"` with `stroke-dasharray:1` gives a solid draw-on. Do not combine it with a dashed pattern on the same path. To draw on a dashed wire, animate a mask path over it instead. Stripe Radar does this with `mask="url(#…)"`.

#### R15. Node graph card with one selected node (Loops, Attio, Render)

```css
.node{position:absolute;width:200px;height:56px;display:flex;align-items:center;gap:10px;padding:0 14px;
  background:#FDFDFC;border:1px solid #E9E8E6;border-radius:10px;box-shadow:0 2px 6px rgba(28,25,23,.055);font:500 13px/1.25 Inter,system-ui}
.node small{display:block;font-weight:400;color:#8a8984}
.node.sel{border-color:#21201C}                                   /* Loops: dark border, nothing else */
.node.active{border-color:#266df0}                                /* Attio: accent border plus a tab label */
.node.active::before{content:attr(data-tab);position:absolute;top:-22px;left:-1px;padding:2px 8px;border-radius:6px 6px 0 0;background:#266df0;color:#fff;font:500 11px system-ui}
.node.focus{border-color:#6c35f5;box-shadow:0 0 0 3px rgb(108 53 245/.14),0 10px 24px -14px rgba(0,0,0,.22)}  /* Render */
.kpi.sel{box-shadow:inset 0 0 0 1.5px #7856ff,0 0 0 4px rgba(120,86,255,.14),0 6px 20px -8px rgba(31,32,35,.16)} /* Mixpanel */
.field.inspected{outline:1px dashed #533afd;outline-offset:2px;border-radius:4px}                               /* Radar */
```

#### R16. Breakout chip and popover

```css
.host{position:relative}
.breakout{position:absolute;left:-12px;bottom:-24px;height:42px;padding:0 20px;display:flex;align-items:center;gap:12px;border-radius:999px;
  background:#fff linear-gradient(79deg,rgba(245,192,192,.13),rgba(49,38,59,.05));
  box-shadow:0 0 0 1px #cea1a5,0 0 0 5px rgba(49,38,59,.03),0 4px 7px rgba(49,38,59,.05)}                  /* Hex prompt pill */
.tip{position:absolute;left:-14px;top:30px;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.8);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 0 10px rgba(0,0,0,.1);
  animation:tip .4s .6s cubic-bezier(.2,.8,.2,1) both}                                                      /* Mixpanel */
@keyframes tip{from{opacity:0;transform:translateY(8px) scale(.94)}}
.pop{position:absolute;right:8px;width:275px;background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:10px;
  box-shadow:0 12px 28px -8px rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.06);transition:top .4s cubic-bezier(.2,.8,.2,1)} /* Windsurf */
.tilted{transform:rotate(8deg);box-shadow:0 8px 24px rgba(0,0,0,.10),0 1px 2px rgba(0,0,0,.06)}                 /* xAI chip over a dashed zone */
```

#### R17. Animated border beam (ClickUp)

```css
@property --a{syntax:'<angle>';initial-value:0deg;inherits:false}
.beamed{position:relative;border-radius:8px}
.beamed::after{content:"";position:absolute;inset:0;padding:1px;border-radius:inherit;pointer-events:none;
  background:conic-gradient(from var(--a),transparent 0 300deg,#0091ff 330deg,#fa24ce 350deg,#fc6d7b 360deg);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
  animation:beam 6s linear infinite}
@keyframes beam{to{--a:360deg}}
```
A fallback with no `@property` (Stripe Radar): give the ring `padding:1px; overflow:hidden; border-radius:6px`. Inside it, spin a 1512px square `linear-gradient(90deg,#533afd,#b9b9f9 50%,transparent)` centred with `margin:-756px` and `rotate` over 6s, and put an opaque inner div with `border-radius:5px` on top. Use one beam per page.

#### R18. Glass chips on light (Orb, Clerk)

```css
.chip-glass{padding:10px 16px;border-radius:8px;font:13px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;
  background:rgba(255,255,255,.5);border:1px solid rgba(255,255,255,.8);box-shadow:0 4px 12px rgba(0,0,0,.08);
  -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.capsule{display:flex;align-items:center;padding:7px;border-radius:22px;background:#f4f4f5d9;
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  box-shadow:0 8px 16px #0000000f,0 2px 4px -1px #00000014,0 1px 1px -.5px #00000029}
.av{width:30px;height:30px;border-radius:50%;margin-right:-10px;box-shadow:inset 0 .5px #ffffffb3,0 0 0 .5px #00000038,0 1px 2px -1px #00000073}
```

#### R19. Text effects

```css
/* "Thinking..." shimmer (Linear Agents, Cursor, Windsurf) */
.think{background:linear-gradient(90deg,#8a8f98 40%,#fff 50%,#8a8f98 60%) 0 0/200% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;animation:sh 2s linear infinite}
@keyframes sh{to{background-position:-200% 0}}
/* light-page version: rgba(0,0,0,.38) 30%, #26251e 55%, rgba(0,0,0,.38) 70% */

/* AI-written wipe (Granola) */
.wipe{color:transparent;-webkit-background-clip:text;background-clip:text;background-size:300% 100%;
  background-image:linear-gradient(90deg,#292929 0 33%,#febe29 40%,#ff91e0 45%,#cebef8 50%,#d2e4f8 55%,#d1e043 60%,transparent 67%);
  animation:wipe 1.2s ease-out both}
@keyframes wipe{from{background-position:100% 0}to{background-position:0 0}}

/* Gradient numeral (Stripe) */
.num{font:300 48px/1 system-ui;letter-spacing:-.96px;color:transparent;-webkit-background-clip:text;background-clip:text;
  background-image:linear-gradient(68deg,rgba(83,58,253,.08),rgba(255,140,108,.8) 30%,rgba(218,75,254,.8) 79%)}

/* Caret */
.caret{display:inline-block;width:2px;height:1em;vertical-align:-2px;background:currentColor;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
```

#### R20. Motion kit

```css
/* from-only keyframes: the finished state is the natural CSS */
@keyframes enterUp{from{opacity:0;transform:translateY(12px)}}
@keyframes blurIn{from{opacity:0;filter:blur(4px);transform:translateY(8px)}}
@keyframes lineIn{from{opacity:0;transform:translateY(4px)}}
.scene>*{animation:enterUp .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*90ms)}
.thread>p{animation:blurIn .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*.8s)}   /* Plain */
.log>li{animation:lineIn .3s both;animation-delay:calc(var(--i,0)*120ms)}                            /* Render */
.armed>*{animation-play-state:paused}            /* waits on its first frame until scrolled in */
.log li.active{background:#eeeeee12;box-shadow:inset 2px 0 #6c35f5}
.step{transition:opacity .4s,filter .4s,transform .4s}.step:not(.on){opacity:0;filter:blur(2px);transform:scale(.985)} /* Cal.com */
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
/* scroll-linked parallax as an enhancement (Tines) */
@supports (animation-timeline:view()){.bed{animation:par linear both;animation-timeline:view()}@keyframes par{from{transform:translateY(90px)}}}
```
```js
// set --i for the stagger; scenes below the fold wait until they scroll in, then play once
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.remove('armed'); io.unobserve(e.target); }
}), { threshold: .2 });
document.querySelectorAll('.scene,.thread,.log').forEach(el => {
  [...el.children].forEach((c, i) => c.style.setProperty('--i', i));
  if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('armed'); io.observe(el); }
});
```
With no JS, every scene plays once on load and ends finished. With JS, only scenes below the fold wait, paused on their first frame. Scenes already in view are never hidden, so a screenshot of the first screen is always complete. Under reduced motion there is no animation, so everything shows finished.

#### R21. SVG mini charts

```html
<!-- area chart with end dot (Loops, Attio) -->
<svg viewBox="0 0 600 120"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#FC5200" stop-opacity=".15"/><stop offset="1" stop-color="#FC5200" stop-opacity="0"/></linearGradient></defs>
  <path d="M0 110 L60 108 L120 100 L240 92 L360 70 L480 55 L600 8 V120 H0Z" fill="url(#a)"/>
  <path d="M0 110 L60 108 L120 100 L240 92 L360 70 L480 55 L600 8" fill="none" stroke="#FC5200" stroke-width="1.5"/>
  <circle cx="600" cy="8" r="4.5" fill="#FC5200"/></svg>

<!-- step chart: H and V commands only (Vercel Observability, Trigger.dev) -->
<svg viewBox="0 0 600 160"><path d="M0 90h20v-10h20v20h20v-40h20v60h20v-90h30v40h20v70H0z" fill="#0070f3" fill-opacity=".12" stroke="#0070f3" stroke-width="1.5"/></svg>

<!-- hatch between two lines (Polar) -->
<svg viewBox="0 0 400 200"><defs><pattern id="h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  <line x2="0" y2="4" stroke="#fff" stroke-opacity=".12"/></pattern></defs>
  <path d="M0 150 C100 120 200 110 400 20 L400 170 C200 150 100 160 0 170Z" fill="url(#h)"/>
  <path d="M0 150 C100 120 200 110 400 20" fill="none" stroke="#fff" stroke-width="1.5"/>
  <path d="M0 170 C200 150 300 140 400 128" fill="none" stroke="#fff" stroke-opacity=".5" stroke-dasharray="2 3"/></svg>

<!-- anomaly band behind one red segment (Vercel Observability) -->
<svg viewBox="0 0 480 120"><rect x="250" width="160" height="100" fill="#fff0f0"/>
  <path d="M0 98h250" stroke="#8f8f8f" stroke-width="3" fill="none"/>
  <path d="M250 98l20-14 25 10 30-40 30 10 40-12 35 40 30 6" stroke="#e5484d" stroke-width="3" fill="none" stroke-linejoin="round"/></svg>

<!-- ring gauge -->
<svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="#e5e5e5" stroke-width="4"/>
  <circle cx="32" cy="32" r="28" fill="none" stroke="#2fa34a" stroke-width="4" stroke-dasharray="170 176" stroke-linecap="round" transform="rotate(-90 32 32)"/></svg>
```

#### R22. Window chrome and devices from divs

```css
.chrome{display:flex;align-items:center;gap:8px;height:36px;padding:0 12px}
.chrome i{width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.12)}
.chrome i:nth-child(1){background:#ff5f57}.chrome i:nth-child(2){background:#febc2e}.chrome i:nth-child(3){background:#28c840}
.chrome.quiet i{width:10px;height:10px;background:rgba(38,37,30,.1);box-shadow:none}   /* Cursor: muted dots on warm paper */
.url{margin:0 auto;padding:2px 40px;border-radius:16px;background:rgba(0,0,0,.04);font:11px system-ui;color:#697386}
.phone{width:300px;height:650px;border-radius:44px;background:#3a3a3c;padding:4px}
.phone>.screen{height:100%;border-radius:40px;background:#fff;overflow:hidden}
.key{width:80px;height:80px;border-radius:12px;display:grid;place-items:center;background:#3f3f46;border:1px solid #52525b;color:#e4e4e7;
  font:600 36px Inter,system-ui;box-shadow:0 1px 3px #0000001a,0 1px 2px -1px #0000001a;transition:transform .12s}
.key.down{transform:translateY(4px)}
.key-light{background:linear-gradient(#d9d9d9,#fefefe);box-shadow:0 3px 0 #d2d2d2,inset 0 4px 4px #fff;border-radius:10px} /* Arc */
.menubar{height:30px;padding:0 14px;font:700 13px -apple-system,system-ui;background:rgba(255,255,255,.52);
  -webkit-backdrop-filter:blur(30px) saturate(1.8);backdrop-filter:blur(30px) saturate(1.8);box-shadow:inset 0 -1px #dee1e6}  /* Cal.com */
```

#### R23. Icons and logos in one colour

```css
.ico{width:16px;height:16px;background:var(--c,#0091ff);
  -webkit-mask:url(icon.svg) center/contain no-repeat;mask:url(icon.svg) center/contain no-repeat}  /* ClickUp, Plain, Cal.com */
.logo-mono{filter:brightness(0) invert(1)}            /* white on dark (Neon) */
.logo-grey{filter:brightness(0) invert(.4)}           /* grey ribbon (Slash) */
```

#### R24. Isometric line art

```html
<svg viewBox="0 0 265 262" fill="none">
  <g class="slab" style="--i:0">
    <path fill="#08090A" stroke="#3E3E44" stroke-width=".5" d="M130 120 L250 180 L130 240 L10 180Z"/>
    <path stroke="#D0D6E0" stroke-width=".5" d="M10 180 L130 240 L250 180"/></g>
  <g class="slab" style="--i:1">
    <path fill="#08090A" stroke="#3E3E44" stroke-width=".5" d="M130 80 L250 140 L130 200 L10 140Z"/>
    <path stroke="#D0D6E0" stroke-width=".5" d="M10 140 L130 200 L250 140"/></g>
</svg>
<style>.slab{transition:transform .8s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i)*80ms)}
.lifted .slab{transform:translateY(calc(var(--i)*-31.667px))}</style>
```
Rules (Linear, Hex): fill each solid with the page colour so overlaps hide the lines behind them. Use 0.5px strokes on dark, in three greys (`#D0D6E0` front edges, `#3E3E44` outlines, `#2E2E32` creases). On light, use 1px `#1a1426` strokes on a white fill with one side face in `#f2eef0`. Use at most one colour, and only on the part being explained (Raycast fills one part blue).

#### R25. Glyph grid (Warp)

```html
<div class="plane" id="plane"></div>
<style>
.plane{display:grid;grid-template-columns:repeat(28,1fr);font:14px ui-monospace,monospace}
.plane b{height:35px;display:grid;place-items:center;font-weight:400;color:rgba(26,21,34,.2);transition:color .3s}
.plane b.w{color:#2a1eff}
</style>
<script>
const p = document.getElementById('plane');
p.innerHTML = '<b>▩</b>'.repeat(224);
const cells = [...p.children];
const tick = () => cells.forEach(b => { const on = Math.random() < .075; b.className = on ? 'w' : ''; b.textContent = on ? '■' : '▩'; });
tick();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(tick, 900);
</script>
```

#### R26. Fixed-size scene scaled to fit (Plain, Warp)

```html
<div class="fit"><div class="world"><!-- scene authored at 1200x720 --></div></div>
<style>.fit{position:relative;width:100%;aspect-ratio:1200/720;overflow:hidden}
.world{position:absolute;left:0;top:0;width:1200px;height:720px;transform-origin:0 0;transform:scale(var(--k,1))}</style>
<script>
document.querySelectorAll('.fit').forEach(f => new ResizeObserver(([e]) =>
  f.style.setProperty('--k', Math.max(.75, Math.min(1.25, e.contentRect.width / 1200)))).observe(f));
</script>
```
The clamp means the scene stops shrinking at 0.75 and gets cropped instead, so the text stays readable. On phones, give the scene its own narrower layout rather than scaling it down further.

### 5.3 Assembly order for one illustration

1. Pick the one idea and the one bright element.
2. Build the stage (R7) and one texture at most (R12).
3. Build the product UI in DOM with real data, inside the house frame (R2 to R6).
4. Apply the shadow scale and hairlines (R1). The focal object gets the biggest step.
5. Crop it (R9) and dissolve the cut edges (R8).
6. Add one breakout object (R16) and the annotation layer (R13, R14).
7. Dim the background layers (R10), or light the focal one (R11).
8. Add motion that explains (R20), with a finished resting state and reduced motion handled.
9. Check it at 1x. Is the hero number readable at 12px or more? Does one element win? Does any wire end nowhere? Does any crop cut a key word? Does the still frame look complete?
