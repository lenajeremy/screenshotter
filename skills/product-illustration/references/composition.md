# Composition, focus and annotation

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product pages arrange an illustration, tell the eye where to look, and label what matters. This covers layering, overlap, offsets, tilts, cropping, fades and masks, dimming, focal points, scale, callouts, connectors, pill labels, captions, cursors, tooltips and toasts.

Source: the composition and annotation notes for 352 illustrations on 59 pages (`mockups/analysis/extracts/composition.md` in the library), the page index, the full page studies, and the screens. Claims marked with a screen (slug sNN) were checked on the 2x screenshot.

Headline numbers from the 352 illustrations:

- 190 crop or bleed off an edge. 58 of 59 pages do it somewhere.
- 71 put one layer across another layer's edge. 46 pages do it.
- 72 have no annotation at all. Those pages were flagged again and again in the weakness notes ("the viewer must work out what to look at").
- About 35 pages draw connector lines. About 25 use a pill as a real callout tied to a target. About 20 draw a pointer cursor. About 16 freeze a tooltip. Only about 7 use a true leader-line callout, and those are some of the most-praised annotations in the study.

---

## 1. The patterns

Each pattern lists how many pages use it, which pages, and where it works best.

### 1.1 Crop the main subject off an edge (58 pages)

The product is never shown as a whole rectangle floating in space. It is cut by the fold, by the card, or by the cell, so it reads as part of a bigger, real system.

Three forms:

- **Cut by the fold.** The hero window starts at about 57 to 59% of a 900px viewport and runs off the bottom. Amie's starts at y 513, Linear's at y 527 (linear-app s00), Mixpanel's at y 528. Tines shows only the top 270px (www-tines-com s00). Tuple shows about 40% (tuple-app s00). Also used by Loops, Dub, Attio, Cal.com, GitBook, Campsite, Zed, Windsurf, Framer, Weavy, ReadMe, Stripe Billing, Linear Customer Requests, Linear Agents, Notion Calendar, ClickUp, Superhuman, Polar. About 25 pages.
- **Cut by the card or cell.** The window sits inset on two sides and runs off the other two. Windsurf, Superhuman, Retool, Mercury, Notion Calendar, Campsite, Stripe Payments, Plaid, Orb, Framer, Granola, Cloudflare and Lemon Squeezy all do this in their bento cells.
- **Cut mid-word.** Text is sliced at the edge so the eye reads "this continues". Stripe's order summary ends "US$150.0" and "Fre" (stripe-com s01). Hex's satellite windows end "product line", "tabl" (hex-tech s02). Plain's terminal ends "waiting for se". Cloudflare's agent terminal ends "179.6k toke". Lemon Squeezy's card shows "ightroom Presets".

Works on every kind of page. It is the single most common move.

### 1.2 Fade instead of cut (about 43 pages)

A mask or a page-coloured gradient dissolves the subject into the background, so there is no hard bottom or side edge.

- **Dark pages** fade into the page colour and use it everywhere: Linear, Linear Customer Requests, Linear Agents, Raycast, Raycast Pro, Resend, Framer, Trigger.dev, Better Stack, Slash, ClickUp's dark half, Clerk's dark bento.
- **Light pages** use a bottom overlay in the page colour: Vercel, Vercel Observability, Tuple, ReadMe, Loops, Ramp, Arc, Notion AI (rows fade by opacity).
- **Radial masks** ghost everything except a centre: Clerk's hero (clerk-com s00), Ramp's logo cloud, Raycast's keyboard, Render's grid.

Fades work best on dark pages, where a hard crop on near-black looks like a rendering bug and a fade into #08090A looks like depth.

### 1.3 One layer breaks the frame (46 pages)

A second, smaller layer (popover, toast, chip, phone, terminal, tooltip) crosses the main frame's edge. This is how flat UI gets depth without big shadows. Stripe Billing applies it as a rule: one floating chip or toast breaks the card boundary in every bento cell (stripe-com-billing s02).

Best examples:

- incident.io hero (incident-io s01): a phone crosses the window's left edge, an AI thread card crosses the bottom edge, a terminal crosses the right edge. Nothing sits inside a single box.
- Cursor (cursor-com s00): the CLI window (480x360 at 858,679) breaks out of the main window's bottom edge.
- Stripe Tax (stripe-com-tax s00): the callout node sits at x 1160 to 1321; the card ends at 1112.
- Granola (www-granola-ai s00): the phone breaks out of the note window's right edge; the lime plate peeks from behind on the left.
- Also: Stripe, ClickUp, Hex, Linear, Loops, Railway, Ramp, Stripe Connect, Stripe Radar, Attio, Cal.com, Clerk, Linear Customer Requests, Mercury, Mixpanel, Render, ReadMe, Campsite, GitBook, Notion AI, Plain, Raycast Pro, Shopify, Slash, Superhuman, Windsurf, Cloudflare, Lemon Squeezy, Notion Calendar, xAI, Zed, Plaid.

Works on light and dark. On light pages the top layer gets a stronger shadow. On dark pages it gets a brighter border.

### 1.4 Focus by dimming the background layers (about 22 pages)

The focal card stays at full brightness. Everything behind it drops to 20 to 60% opacity or is washed toward the page colour. Size stays the same; brightness does the ranking.

- Linear (linear-app s04): the Slack thread is at full brightness, the kanban behind at 30 to 60%, the far columns fade to nothing.
- Linear Customer Requests (s05): a toast stack recedes at opacity 1, .7, .4, .1, 0.
- Clerk (clerk-com s00): the sign-up card is crisp; the neighbouring component states ghost out through a radial mask.
- Retool: inactive sticky tiles sit at opacity .2 and rise to 1.
- Notion AI (www-notion-com-product-ai s04): table rows step down from black to about 45%, 30%, 20% ink.
- Also: ClickUp, Linear Agents, Vercel, Vercel Observability, Superhuman, Slash, Stripe Billing, Dub, Trigger.dev, Customer.io, Shopify, Arc, Warp, Neon, Render, ReadMe.

Strongest on dark pages, which have no shadows to rank layers. Blur is rarely used for focus. Dub's list rows going from blur(0) to blur(2px) is the main case.

### 1.5 One saturated focal element (about 28 pages)

The scene is near-monochrome. Colour is spent only on the thing being explained.

- Stripe Tax: purple appears only on the tax line, the connector and the node (stripe-com-tax s00).
- Warp: one electric blue (#2a1eff) on near-white; 17 blue squares in a grey task grid; one blue callout (www-warp-dev s01, s02).
- GitBook: one #FF5A1F bar among mint skeleton bars (www-gitbook-com s02).
- Cursor: the blue inspector tag is the only colour in the hero (cursor-com s00).
- Vercel Observability: one red line and an rgb(255,240,240) band.
- Neon: one near-black #18191b callout card is the only dark mass on mint (neon-com s09).
- Also: Linear, Render, Resend, Mixpanel, Tuple, Campsite, ReadMe, incident.io, Ramp, Orb, Cal.com, Customer.io, Stripe Payments, Stripe Billing, xAI, Mercury, Notion AI, Slash, Superhuman, Trigger.dev.

Works everywhere. It is what makes a crop or a dim readable.

### 1.6 Stacks and ghost copies (about 14 pages)

A deck of copies behind the front card, each smaller, lower or fainter, says "there are many of these".

- Linear Customer Requests toast stack (s05): widths 453/431/409/388/366px, 18px steps, opacity 1/.7/.4/.1/0.
- ClickUp: ghost windows offset about 37px at opacity 0/.5/.8/1.
- Dub: two copies of the hero frame translateY(24px) beneath.
- ReadMe: ghost duplicates offset -20px up-left.
- Also: Render, Campsite, Orb, Mercury, Cloudflare (ghost cards at scale .7), Vercel, Railway (docked second strip), Retool (next tile peeks), Neon (window cascade), Stripe Tax.

Works on light and dark. Dark pages use opacity steps. Light pages use white copies with their own shadows.

### 1.7 Tilt (about 19 pages)

Two kinds, with different results.

- **Small in-plane tilts on paper cards** (2 to 8 degrees). The scene looks dropped on a desk or whiteboard. Campsite uses 2 and 5 degrees in opposite directions (www-campsite-com s03, s05). incident.io tilts cards 1 to 3 degrees and chips -5 degrees (incident-io s08). Attio tilts a dragged kanban card -3 degrees (attio-com s06). Also xAI (8 degrees), Cal.com (polaroid -6), Dub (cards -8, chips -15), Ramp (-2 to 3), Plain (fan 15/30/45/60), Cloudflare (footer tiles -12 to 32), Arc (signatures -3), ClickUp (fanned doc pages).
- **3D perspective tilts.** Things, Better Stack, Linear Customer Requests, Framer, Shopify (blueprint plane at rotateX 55deg), Lemon Squeezy and Slash (both baked into rasters), Retool (hero video).

Small tilts work best on light, warm, paper-like pages (Campsite, incident.io, Cal.com, Dub, xAI). On dark pages, 3D tilts of translucent layers read as murky (Linear Customer Requests s06 was flagged for it).

### 1.8 Connector lines (about 35 pages)

Lines join an input to its result, or a source to a hub. The best ones carry the product's logic, not decoration.

- Payments and fintech join a field to a number: Stripe, Stripe Connect, Stripe Radar, Stripe Tax, Ramp, Mercury, Slash, Lemon Squeezy.
- Infra and devtools draw graphs: Railway, Loops, Linear Customer Requests, Linear Agents, Dub, Vercel Observability, Neon, Render, Trigger.dev, ReadMe, Tuple, GitBook, Weavy, Mixpanel, Retool, Cal.com, Amie, Clerk, Hex, xAI, Customer.io, Plain, Orb.

Light pages use coloured lines with dot ends. Dark pages use hairlines in white at low alpha or one accent colour.

### 1.9 Pill labels and chips as callouts (about 25 pages tie a pill to a target)

Pills appear on 54 pages, but on about 25 they act as true callouts placed on or next to a target:

- Stripe Connect: role pills (Customer, Merchant, Shopify) and price pills on connectors (stripe-com-connect s00).
- Stripe Tax: the "US$2.05" pill on the line (stripe-com-tax s00).
- Hex: prompt pills hanging off each dashboard card.
- incident.io: tilted white chips ("Paging on-call engineer").
- Mercury: AI chips overhanging the bill card on three sides, pointing at fields.
- Railway: a "TCP:5432 | Private | Encrypted | <1ms" pill wider than the cards it joins.
- Tines: a "YOUR WORKSPACE" pill on a stem above a scrubber knob.
- xAI: a marker pill on a stem at a future timestamp.
- Clerk: a "Last used" micro-badge straddling a button's edge (clerk-com s00).
- GitBook: a black "AI Assistant" pill half over the window's bottom edge.
- Also: Tuple, Weavy, Orb, Retool, Stripe Radar, Render, Granola, Arc, Linear, Superhuman, Attio, Amie, Ramp.

### 1.10 Leader-line callouts (about 7 pages, rare and strong)

A label sits outside the UI and a thin line runs to the exact object.

- Amie (amie-so s14): orange #e8782a labels "Company Pages" and "Custom Page", a horizontal leader to a vertical bracket that spans the grouped rows. The study calls it the best annotation on the page.
- Neon (neon-com s09): one black "SCALES WITH LOAD" card hangs off the diagram's top edge with a 1px diagonal leader to a black square marker on the Postgres box.
- Arc: a black "Profiles" pill with a dot-ended line to the switcher it names.
- Shopify's blueprint plane, Cloudflare's globe (boxed callouts on hairline pins), Ramp's currency tags with leader dots, and Stripe Tax's dot, line, pill and node chain.

Works best on technical and diagram pages (Neon, Amie, Shopify developer). Pages that skipped it were often criticised for "no callouts explain what to look at".

### 1.11 The product's own UI as the annotation (most pages)

Instead of drawing arrows, the best pages freeze a real UI state that points at the subject: a popover over a row, a tooltip on a data point, a toast after an action, a selection ring.

- Tooltips (about 16 pages): Hex, Raycast, Mixpanel, Neon, Render, Trigger.dev, Vercel Observability, Framer, Warp, Lemon Squeezy, Notion AI, ReadMe, Stripe Billing, Better Stack, Tuple.
- Toasts and notifications (about 10 pages): Railway, Linear Customer Requests, Stripe Billing, GitBook, Slash, Cal.com, Plaid, incident.io, Retool, Mercury.
- Popovers and menus: Linear Customer Requests, Windsurf, Raycast Pro, Slash, Notion AI, Attio, Campsite, Notion Calendar.
- Selection rings: Render, Mixpanel, Notion AI, Loops, Attio, Cursor (inspector box).

Works everywhere. It is the safest annotation because it never looks added on.

### 1.12 Cursors and carets (about 20 pages draw a pointer, about 13 a caret)

- Pointer cursors: Hex, incident.io, Loops, Railway, Ramp, Tines, Cal.com, Clerk, Cursor, Dub, Mercury, Mixpanel, Retool, Tuple, Notion AI, Superhuman, Windsurf, Better Stack, Linear Agents, Shopify.
- Multiplayer cursors with name pills: Tuple (tuple-app s00) and incident.io (s04). Both are collaboration or response products, where the cursor is the product.
- Text carets mid-word: Hex ("Style this li|"), Linear Agents ("@cha|", linear-app-agents s02), Campsite ("@|"), Granola, Polar, Raycast Pro, Cloudflare, Superhuman, xAI, Zed, GitBook, Railway, Notion AI.

A cursor says where to click. A caret says the agent or user is typing right now.

### 1.13 Figure captions outside the art (about 22 pages)

- **Spec-sheet captions** (about 8 pages, all devtools): Warp's "[ fig. 1 · the factory ]", Linear's "FIG 0.1", Raycast's "FIG_01", ReadMe's "FEA. [02]", Hex's dashed mono tabs, Retool's mono engineering labels, Neon, Trigger.dev.
- **Bold lead plus grey sentence**: Raycast ("Remember Everything. Stop playing Clipboard ping pong..."), Slash, Neon, Cal.com, Resend, Vercel, Vercel Observability, Windsurf, Linear Agents, Raycast Pro, Better Stack.
- **Editorial**: Granola (hairline, serif label left, body right), Amie (a one-line changelog above the window).

### 1.14 Captions synced to the art (about 13 pages)

A tab list or numbered list next to the illustration shows which state is on screen, often with a progress bar.

incident.io (orange underline, incident-io s08), Plain (green bar about 56px over a 1px rule), Customer.io (2px underline), Granola (2px underline that fills), Attio (progress bar under the list), Neon (dot on the active nav item), Mercury (accordion dot), Arc (inactive paragraphs in light grey), Warp (01 to 08 captions, active one dark), Retool (left list 0.2 to 1 opacity), Resend, Tines (scrubber chapters), Trigger.dev.

### 1.15 Hand-drawn annotation (about 5 pages)

Campsite's script "automatic backlinks" with a grey curved arrow (www-campsite-com s03). incident.io's thin curved arrows from chip to phone (incident-io s08). Notion AI's and Tines' mascots as caption art. Customer.io's looping path.

Only works on light, warm, informal pages. It gives a human voice and a reading order.

### 1.16 Staircase and diagonal cascades (about 11 pages)

Items step down and to the right so the eye travels.

Dub's domain rows step translateX 0/66/120px down to the pending row (dub-co s03). Neon's five tiles share a bottom at y 887 while their tops step 585, 628, 691, 754, 789. Stripe Connect's Customer pills step x 37, 90, 145. Also Ramp (indented rule builder), Vercel Observability (trace waterfall), Plaid (zigzag toasts), Vercel (zigzag windows), Linear Agents (properties cascade), Render, xAI (zig-zag chat), Hex (zigzag prompt pills).

### 1.17 Scale contrast (about 8 pages)

Ramp sets chat bubbles in about 20px type over 10px documents, and artefacts at 0.5 to 0.66 scale. Better Stack shows a full-width grey bar against a 13px indigo dot ($56,774 vs $687), so the size gap is the claim. Amie scales the sidebar list about 2x as a zoomed crop. Ramp zooms a policy document so its text is huge and cut. Also Stripe Tax (logo bubbles at scale .6 to .7), Cloudflare (.75), Warp (.4888), Plain.

### 1.18 Symmetric hub or asymmetric scatter

- **Hub**: one dark or bright centre, spokes in. Cal.com (dark tile with a bezier fan), incident.io (platform arc), Stripe (systems diagram), Mixpanel (MCP fan), GitBook, Amie, Orb (one black disc), Linear Customer Requests (integration tree), Vercel Observability (fan-out), Slash (FDIC tree). Good for "connects to everything".
- **Scatter**: hand-placed, uneven. Ramp's "systems that never spoke", Railway's architecture canvas, Weavy, Superhuman, Dub. Good for "chaos before" and for canvases that should feel hand-arranged.

---

## 2. The techniques, with real values

### 2.1 Cropping

**Fold crop.** Put the window top at about 57 to 59% of viewport height (y 513 to 528 of 900). Make the window wider than the text column: Linear's is 1320px against a narrower headline; GitBook's is 1120px of a 1160px content width.

**Edge bleed by corner radius.** Round only the corners that are visible:

- Windsurf: `border-radius: 12px 0 0 0` so the window bleeds off the bottom and right of its tile.
- Vercel Observability, Notion Calendar, Linear: `border-radius: 12px 12px 0 0`, anchored at the bottom.
- Campsite: `border-radius: 8px 0 0 0` on a 700px-wide fragment inside a 292x164 tray.

**Inset on two sides, bleed on two.** Notion AI insets its page card about 40px inside a grainy colour field, with a top radius of about 28px, and crops it at the bottom. Amie insets about 38px. Polar about 49px. Retool about 40px from the tile's left edge.

**Oversize and offset.** Lemon Squeezy places 1080px art at `left:-360px; top:-313px` so it bleeds off three sides. Hex places a window at x = -67. Cursor centres a 1080px window in a 1300px stage, leaving 110px of painting on each side.

### 2.2 Fades and masks

Bottom fades, from soft to hard:

| Page | Mask |
|---|---|
| Resend | `linear-gradient(#000 40%, transparent 100%)` |
| Framer | `linear-gradient(#000 44%, transparent 95%)`; preview `#000 70%, transparent 95%` |
| Dub | `linear-gradient(black 50%, transparent 90%)` |
| ClickUp | `linear-gradient(#000 52%, transparent 92%)` |
| Raycast Pro | `linear-gradient(#000 55%, transparent)` on the whole window |
| Linear CR | `linear-gradient(#000 0%, #000 40%, transparent 100%)` on 464px cards |
| Raycast | `linear-gradient(#000 calc(100% - 72px), rgba(0,0,0,.25) calc(100% - 36px), transparent)` under floating footer pills |
| Arc | `linear-gradient(#000 796px, rgba(0,0,0,.62) 845px, rgba(0,0,0,.22) 874px, transparent 894px)` (stepped) |

Side and two-edge fades:

- Linear's board, two edges: `mask-image: linear-gradient(#000 40%, transparent 90%), linear-gradient(to right, #000 68%, transparent 96%); mask-composite: intersect` (`-webkit-mask-composite: source-in`).
- Linear's roadmap, three edges: `linear-gradient(to top, transparent 0, #000 300px), linear-gradient(to left, transparent 0, #000 560px), linear-gradient(to right, transparent 48px, #000 448px)`.
- Linear's agent row: 400px fades on both sides plus 300px at the bottom, so only the centre two cards read.
- Raycast reel: `linear-gradient(to right, transparent, #000 64px, #000 calc(100% - 224px), transparent)`.
- Stripe Connect code: `linear-gradient(90deg, #000 calc(100% - 20px), transparent)`.
- Stripe Payments tabs: `linear-gradient(90deg, transparent, #000 16px, #000 calc(100% - 16px), transparent)`.
- Attio graph: `linear-gradient(to right, black 88%, transparent)`; table under a floating card: `#000 38%, transparent`.
- Cursor text: `linear-gradient(to right, #000 80%, transparent)` (86% on the install pill).
- Zed rows: `linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px))`.
- Arc tab titles: `linear-gradient(90deg, #000 calc(100% - 18px), transparent)`.
- Trigger.dev hero, four sides: `linear-gradient(transparent 0%, black 11.875%, black 88.125%, transparent 100%), linear-gradient(to right, transparent 0%, black 50%, transparent 100%)`.
- Top fades for streams: Plain `linear-gradient(transparent 0, #000 16px)` so old lines leave; Retool `linear-gradient(transparent 0, #000 28px, #000 calc(100% - 28px), transparent)`.

Radial ghosting:

- Clerk: `radial-gradient(652.8px 340px at 50% calc(50% - 32px), #000 32.71%, transparent)` on a 1200x698 panel (clerk-com s00).
- Ramp: `radial-gradient(60% 55% at 50% 53%, #000 50%, rgba(0,0,0,.9) 50%, rgba(0,0,0,.15) 80%, transparent 100%)` on the logo cloud.
- Tuple vignette over dark windows: `radial-gradient(closest-side, rgba(39,39,42,0) 75%, #27272a 100%)`.

Overlay fades in the page colour (when the content cannot take a mask):

- Vercel: a 160px div, `linear-gradient(to top in oklab, #fafafa 0%, transparent 100%)`.
- Vercel Observability: an absolute 20%-tall div (89px), `linear-gradient(transparent, rgb(250,250,250))`, leaving the last row at about 40%.
- Trigger.dev: 80px, `linear-gradient(to top, #121317 0%, transparent 100%)`.
- ReadMe: 56px, `linear-gradient(to top, #fff 50%, transparent)`, melting the art into a caption row.
- Tuple: 128px `linear-gradient(to top, #fafafa, transparent)`.
- Loops: `linear-gradient(rgba(252,252,251,0), #FDFDFC 68%)`.
- Ramp: 20%-wide side `linear-gradient(to right, rgba(244,242,240,0), rgb(244,242,240))` plus a 105px bottom gradient to the tray colour.
- Railway: 300px into the next section, `linear-gradient(to top, rgb(49,60,60), rgba(40,52,52,0))`.
- Better Stack: a 177px `linear-gradient(to left, #0B0C14 20%, rgba(23,25,38,.7) 80%, transparent)` that is also the carousel's scroll button.

### 2.3 Overlap distances and the shadow on the top layer

How far the breaking layer crosses:

- Mixpanel tooltip: about 14px over the frame edge (x 816 vs frame 830).
- Cloudflare prompt box: offset 16px left of the log box above it (x 931 vs 947).
- Hex prompt pills: about 40px over the card's bottom edge.
- Stripe Tax callout: the node starts 48px past the card's right edge.
- Granola action card: overlaps the note card by about 80px.
- ReadMe assistant panel: overhangs the viewport's right edge by 110px.
- Plain: front window 130px right and 40px down of the back one, covering the terminal's right half.
- Cursor: the terminal is 132px right and 166px down of the Slack window.
- Linear Customer Requests: front card about 50px higher than the rear, covering its right third.

The top layer always gets more lift than the base:

- Windsurf popover: `0 12px 28px -8px rgba(0,0,0,.18), 0 2px 6px rgba(0,0,0,.06)`; the window under it has `0 18px 40px -16px rgba(0,0,0,.18)` plus a 1px rgba(0,0,0,.08) border.
- Attio dragged card: `transform: rotate(-3deg) scale(1.04); box-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 12px 28px rgba(0,22,62,.16)`.
- Stripe Connect active card: `scale(1.018)` while a second layer `0 60px 100px rgba(50,50,93,.15)` fades in.
- Linear floating window, on dark: border rgba(255,255,255,.12), against .08 on the panels behind, plus `0 2px 32px rgba(0,0,0,.25)`.
- Linear Customer Requests menu, on dark, with page-coloured shadows: `rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px` and a 1px rgba(255,255,255,.05) border. The shadow only darkens what is under it.
- Ramp: big documents stay flat; only floating items get `0 6px 24px rgba(0,0,0,.1)`.

### 2.4 Dimming ladders

| Page | Ladder |
|---|---|
| Linear | focal card 100%, board 30 to 60%, list behind the diff about 40%, inner panel opacity .8 |
| Linear CR toasts | opacity 1, .7, .4, .1, 0; width 453, 431, 409, 388, 366px; 18px steps down |
| Linear CR panels | rear about 55% with a smaller radius; front lighter with a 20px radius |
| ClickUp | ghost windows 0, .5, .8, 1; back role card about 40% |
| Notion AI | rows 100%, about 45%, 30%, 20% ink |
| Stripe Billing plan morph | opacity .88, .77, .57, .15 with translateX 4.8, 9, 16.7, 33px |
| Retool | inactive tiles .2, active 1, `transition-opacity 500ms` |
| Slash | hovered card scale(1.02), rgba(0,0,0,.2) dimmer over neighbours |
| Trigger.dev | unused branches about 30% |
| Customer.io | outer logo tiles about 35% |
| Neon | ghost child branch .45 plus diagonal hatching |
| Dub | list rows blur(0) to blur(2px) going down (depth of field) |

Linear Customer Requests brightens a hovered card with `filter: brightness(1.5)` and `transition: filter`, rather than lifting it.

### 2.5 The focal element

- Render active node: 1px #6c35f5 border plus a `0 0 0 3px rgb(108 53 245 / .14)` focus ring.
- Mixpanel selected KPI: `inset 0 0 0 1.5px #7856ff, 0 0 0 4px rgba(120,86,255,.14)`.
- Notion AI lifted row: white, orange 2px ring, `0 8px 24px rgba(0,0,0,.08)`.
- Attio active node: 1px #266df0 border plus a tab label.
- Loops selected graph node: a dark 1px border on 200x56 nodes.
- Vercel Observability anomaly: red line plus an rgb(255,240,240) band and pill.
- Warp code highlight: lavender band `#e8e6ff` with a 2px #2a1eff left rule on lines 21 to 23.
- Resend: one coloured glow per mock (green radial behind "98%").

### 2.6 Tilts

In-plane, for paper cards:

- Campsite: 2 and 5 degrees in opposite directions (matrix 0.999391/0.0348995 and 0.996195/0.0871557), with a 5-layer micro shadow: `0 3px 6px -3px, 0 2px 4px -2px, 0 1px 2px -1px, 0 1px 1px -1px, 0 1px 0 -1px` all rgba(0,0,0,.05), plus a 1px rgba(0,0,0,.1) border.
- incident.io: cards rotated 1 to 3 degrees; chips rotated about -5 degrees.
- Attio: the dragged card at -3 degrees and scale 1.04.
- xAI: a PDF chip at about 8 degrees, breaking out of a dashed drop zone, with a stronger shadow than its neighbours.
- Cal.com: polaroid at -6 degrees, `padding: 8px 8px 36px; box-shadow: 0 10px 24px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.05)`.
- Dub: partner cards at -8 degrees, 48px icon chips at -15 degrees.
- Ramp: cards at -2 to 3 degrees with four tiny black dots at the corners, like selection handles.
- Plain: a fan at 0, 15, 30, 45, 60 degrees, mirrored, with the logos inside unrotated at scale(1.1).
- Cloudflare: footer tiles at -12 to +32 degrees and scale .75, keeping the centre clear for the headline.

3D:

- Linear Customer Requests: `rotateX(18deg) rotateZ(-8deg)` (murky on dark).
- Things: `rotateX(18deg) rotateY(-14deg) rotateZ(-9deg)` with `transform-origin: left top`.
- Better Stack: `rotateY(-18deg) rotateX(6deg)`, sharp top-left, rows fading to 20 to 30%.
- Shopify developer plane: perspective plus `rotateX(55deg)`, with SVG callout paths revealed by stroke-dashoffset.
- Framer: matrix3d tilt with `box-shadow: 0 40px 64px rgba(0,0,0,.2)`.

### 2.7 Connectors

| Page | Line | Ends | Route |
|---|---|---|---|
| Stripe Connect | 1px solid in the role colour | 8px dot, 1px white border, bead shadow `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)` | straight |
| Stripe Tax | 1px purple | 8px purple dots with 1px white border | straight, pill sits on the line |
| Stripe Radar | dashed pink #F44BCC SVG path | filled dot at the start | elbows, drawn on with stroke-dash animation |
| Stripe | 1px dotted blue | none | small right-angle bends |
| Railway | `stroke="#44435a" stroke-dasharray="3 3"` | none | right angles, one kink |
| Ramp | 1px #333, `stroke-dasharray="3 5"` | small arrowheads on some | curved beziers with loops where a thing "goes round" |
| Loops | 1px grey | none | orthogonal, rounded elbows |
| Dub | 1px #3b82f6 | hollow circle start, arrowhead end | straight; dashed grey 1px for fan-out |
| Vercel Obs | gradient stroke, dark to light | none | one bezier trunk splitting into four |
| Linear CR | hairline | indigo dots | quarter-circle wires merging into one trunk |
| GitBook | dotted orange | solid dots at junctions | right angles |
| Tuple | 2px #22c55e | green circular node | elbow from the selected row |
| Trigger.dev | solid = main path, dotted = alternate, dashed double-arrow = human in the loop | tiny filled triangles | words on the line (ACTION, FEEDBACK) |
| Neon | 1px | arrows | right angles with rounded corners; mono labels "reads", "writes", "WAL" on the lines |
| ReadMe | coloured sprite lines | tiny circle nodes, hollow square caps | L-shaped tick from title to art |
| Render | 1px dark | none | runs in the gaps, hidden behind cards |
| Weavy | 1px light grey | 10px #d5d8da port dots | short S-curves port to port (too faint on a pale plate) |

### 2.8 Pills and chips

- **Stripe Connect role pill**: 14px/500 white, `border-radius: 9999px`, solid fill plus a 1px dashed #cfd7df ring outside it (a double edge; `outline: 1px dashed #cfd7df; outline-offset: 3px`). Customer cyan #10e2f4, Merchant blue #0073e6, Shopify navy #32325d. The connector takes the pill's colour.
- **Stripe price pill**: white, 11px/500, letter-spacing .18px, #0a2540, 22px tall. It enters at scale .8 with opacity 0, overshoots to 1.03, settles at 1, staggered one after another.
- **Hex prompt pill**: 42px tall, white with `linear-gradient(79deg, rgba(245,192,192,.13), rgba(49,38,59,.05))`, `box-shadow: 0 0 0 1px rgb(206,161,166), 0 0 0 5px rgba(49,38,59,.03), 0 4px 7px rgba(49,38,59,.05)`, a return-arrow glyph, and a caret mid-word.
- **Hex dashed caption tab**: 11px IBM Plex Mono, letter-spacing .08em, padding 6px 12px, `border: 1px dashed #afa9b1`, `backdrop-filter: blur(15px)`, `mask: linear-gradient(#000 90%, transparent)` so it melts into the window top.
- **incident.io chip**: white, radius 8px, padding 6px 12px, 12 to 13px type with a leading icon, `box-shadow: 0 1px 6px rgba(0,0,0,.06)`, rotate(-5deg).
- **Tines chapter pill**: 12px mono bold, 133x22, radius 999px, on a short vertical stem to a 9px knob dot on a scrubber. Purple "YOUR WORKSPACE", then orange "ASK 3B" at the next knob.
- **Tuple glass pill**: `rgba(24,24,27,.75)`, `backdrop-filter: blur(8px)`, radius 9999px, 14px/20px 500 white; the second is `rgba(106,94,217,.9)`. They fade as the slider handle crosses them.
- **Orb concept chip**: white at about 50%, 1px white edge, `0 4px 12px` soft shadow, mono uppercase tracked about .12em.
- **Render "New" tag**: hairline, inset 1px shadow, straddling the card edge.
- **Stripe Radar title chip**: sits on a card's top border and interrupts the line.

### 2.9 Leader-line callouts

- **Amie**: label #e8782a, 15px/500 Inter, a 1px line about 140px long, ending at a 2px vertical bracket that spans the grouped rows. The labels sit in empty grey space to the left of the window.
- **Neon**: callout `#18191b`, white mono uppercase 13px, letter-spacing .06em, padding 14px 18px, title plus three short lines ("Load ↓ / Compute ↓ / Idle → $0"). A 1px black diagonal leader goes to a black 12px square on the target box. Other hotspots are 12px orange squares with a "+". On scroll, the card slides and its leader re-aims at the next node.
- **Arc**: a black #111 pill with white 17px text in the toolbar row, plus a thin black line with a dot at its far end, running to the control it names.

### 2.10 Tooltips

- **Mixpanel**: 246x93, `rgba(255,255,255,.8)`, `backdrop-filter: blur(10px)`, `box-shadow: 0 0 10px rgba(0,0,0,.1)`, radius 8px. It enters from `opacity: 0; transform: scale(.94) translateY(8px)` after the chart has drawn. The hero version is a white card with a 2px red left accent: "Auto-flagged by Mixpanel AI".
- **Trigger.dev**: about #1e2128, 1px grey border, radius about 6px, a caret on top, a mono countdown "01:41:21" with HRS MIN SEC labels, hanging under the free segment (trigger-dev s05).
- **Framer**: rgb(17,17,17), radius 15px, `0 10px 20px rgba(0,0,0,.05)`, a 1px divider under its title, two dot markers on the two series.
- **Vercel Observability**: white, radius 8px, `rgba(0,0,0,.05) 0 0 0 1px, rgba(0,0,0,.08) 0 0 0 1px, rgba(0,0,0,.02) 0 1px 1px, rgba(0,0,0,.04) 0 4px 8px`, at the end of a rising line in the top right of the cell.
- **Raycast**: a small dark label above the active dock key; that key is lifted and brighter, the others dim (www-raycast-com s02).
- **Neon**: two tooltip cards level with the limit line, each overlapping its own chart's edge, so the two halves compare directly.
- **Render**: dashed vertical lines with dots, a cursor-and-tooltip pair frozen mid-hover.

### 2.11 Toasts

- **Linear Customer Requests stack**: bg rgb(25,26,27), 1px rgb(35,37,42), radius 12px, shadow `rgba(8,9,10,.8) 0 8.576px 12.863px, rgba(8,9,10,.7) 0 0 68.604px`, front toast about 453x85. Ladder in 2.4.
- **Railway**: a dark toast about 300px wide with a 1px border ("Starting deployment...") over the log's lower right, and a floating pill tab bar over the window edge, lit from below with five layers from `rgba(65,78,166,.1) 0 -12px 127px` down to `.03 0 -.4px 4.4px` (railway-com s01).
- **Stripe Billing**: a 1px rotating conic border, `conic-gradient(#533afd 0, #f72df3 33%, #e5edf5 50%, #e5edf5 75%, #533afd)`, on a toast offset up and right over the form's title row (stripe-com-billing s02).
- **GitBook**: radius 12.21px, `box-shadow: 0 2.79px 29.5px rgba(0,0,0,.15)`, `backdrop-filter: blur(3px)`, crossing the window and its dotted outline. A 14px shimmer underline `linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.72) 55%, rgba(255,255,255,0))` moves with translateX (www-gitbook-com s02).

### 2.12 Cursors and carets

- **Cal.com**: SVG arrow 20x22, `filter: drop-shadow(rgba(0,0,0,.25) 0 2px 3px)`, at opacity 0 until its step.
- **Tuple**: `drop-shadow(0 1px 1px rgba(0,0,0,.4))`, moved by `transition: transform 1.2s ease`. Name tags: 1px solid white border, radius 9999px, 12px/600 Inter white, 47 to 56 x 22px. Paul is `linear-gradient(rgb(224,108,72), rgb(205,62,41))`, Sarah `linear-gradient(rgb(140,145,237), rgb(106,94,217))`. Each cursor type matches its tool: pencil next to Paul, I-beam next to Sarah and Mike.
- **incident.io**: a black arrow plus a coloured name pill (amber #F59E0B for Ryan, blue for Nia), padding 3px 10px 3px 4px, with a 15px avatar, pointing at the card that person is "touching".
- **Windsurf**: a small black cursor, model-cursor.svg 12x19, over the dropdown it implies you open.
- **Tines**: a pixel-style arrow drawn with a purple outline, a cursor in the brand's style.
- **Mixpanel session replay**: pointer arrow, red trail, click ring.

### 2.13 Captions

- **Warp figure frame**: figure bg #f6f5fb with a 1px rgba(26,21,34,.12) border; figcaption 11px Azeret Mono rgba(26,21,34,.45), centred, "[ fig. 1 — the factory ]"; a white well inside with `margin: 0 16px 16px` and the same border; a meta row "[ fig. t4 · the factory ]" and "8 × 28 · live"; a legend under a hairline rule. Square corners, no shadow.
- **Linear**: mono "FIG 0.2", then a white 13px title, then two grey 13px lines.
- **ReadMe**: "FEA. [02]" in mono at the bottom right of each cell.
- **Bold lead plus grey**: one sentence, the first clause in white or ink, the rest in grey, in the same paragraph.

---

## 3. What separates the best pages from the rest

**1. The annotation is the explanation.**
Stripe Tax's hero (stripe-com-tax s00) blurs the tax value, then runs a purple dot and line to a "US$2.05" pill and a "Postcode: 99999" node outside the card. Without the callout there is no idea, just a checkout. Stripe Connect (s00) puts the money split in the pills: the customer pays €430 into an order, Shopify takes a fee, and the merchant receives €1,130. Warp's blue callout sits on the exact YAML lines it explains (www-warp-dev s02). The weaker pages either have no annotation (Stripe Payments, Windsurf, Loops, Resend, Zed, Cursor, Raycast Pro, Framer, Granola and Lemon Squeezy were all flagged) or decorate without adding meaning.

**2. One focus, and the rest is dimmed but still legible.**
Linear's Slack thread over a faded kanban (linear-app s04) has one bright card. The board sits at 30 to 60%, and a two-edge mask dissolves it. There is no drop shadow. Clerk's hero (clerk-com s00) keeps one sign-up card crisp and lets its neighbours ghost out through a radial mask. In contrast, Polar ("everything grayscale and uniformly sized"), xAI ("no one card is the hero") and Windsurf ("all tiles the same shape and tone") have no focus. At the other extreme, Linear at rest, Raycast Pro (33% grey text) and Framer (faded rows under 4:1) dim so far that the content is unreadable.

**3. Layers cross edges in more than one direction.**
incident.io's hero (incident-io s01) is a phone crossing the left edge, a thread card crossing the bottom and a terminal crossing the right, each with a different shadow weight. Granola's hero collage (s00) is diagonal: plate behind left, window, phone breaking out right. The weaker scenes are one window centred in a box: Arc (a window on plain white, "the shadow is all it has"), Things, and Warp's grey-field cards ("a tiny white card in a large flat #ddd box").

**4. The crop cuts the secondary layers, not the story.**
Hex (hex-tech s02) keeps the main agent window complete and readable, and cuts only the three satellite windows mid-word at the viewport edge. Stripe's payments bento (stripe-com s01) cuts the browser's order summary but keeps the terminal's US$5.46 whole. The weaker pages crop the subject itself: Cal.com's hero shows only a strip of the window, Ramp's policy card "cuts text mid-word, which reads as a bug", Mercury's invoice form is cut so it "looks unfinished", Framer's SEO card loses its point.

**5. The label sits on the exact object.**
Neon's leader line ends on a marker on the Postgres box (neon-com s09). The study notes "each anchored to the exact object". Amie's bracket spans exactly the grouped rows (amie-so s14). Mercury's AI chips sit beside the fields they extracted. The weaker pages put labels in a legend far away: Stripe Connect's flow diagram has three small circles in a big cell, and its labels are "in a legend far below". Linear Customer Requests' captions "sit far from their visuals".

**6. The still frame is a finished frame.**
Hex freezes a tooltip mid-hover and a caret mid-word, so any screenshot looks alive. Lemon Squeezy freezes a webhook tooltip (101 deliveries, 100 successful, 1 failed). The weaker pages depend on scroll timing. Mixpanel's cards are blank when they enter (mixpanel-com s04 shows an empty chart card with no tooltip). Stripe Billing's hero morph is caught at opacity .3. Plain's stages are two-thirds empty at some scroll positions. Cloudflare and Raycast show blank cells until their animations run.

**7. The annotation style matches the page's world.**
Devtools pages use engineering-paper captions and mono labels: Warp, Linear, Raycast, ReadMe, Hex. Warm, informal pages use hand-lettered script and sketched arrows: Campsite (www-campsite-com s03), incident.io (s08). Collaboration products use multiplayer cursors with name tags: Tuple (s00), incident.io (s04). Finance pages put numbers in pills: the Stripe family. When styles clash it shows. Notion AI's 3px black-outline mascots "clash with the hairline UI".

---

## 4. Mistakes that make illustrations look flat, cheap, generic or AI-made

- **No annotation at all.** About 1 in 5 of the 352 illustrations has none. A dense window with no callout, no selection and no cursor makes the viewer hunt (Stripe Payments, Windsurf, Loops, Resend, Zed).
- **One window, centred, whole, on an empty field.** No crop, no overlap, no second layer. This is the generic AI mockup look (Arc, Things, Warp s03 and s09).
- **Everything the same size and brightness.** No ranking, so the section reads as a list (Polar, xAI, Windsurf, Notion Calendar's uniform grey grid).
- **Over-dimming.** Ghost layers under 3% contrast (Vercel's Sandbox art), grey text under 4:1 on black (Framer, Raycast Pro, Trigger.dev), panels so faded they are unreadable at rest (Linear, Linear Agents, Better Stack).
- **Overlap that covers what it explains.** Hex's pills cover the chart's axis labels "which reads as accidental". Stripe Billing's chip hides the first bars of its chart. Tuple's portrait stack covers the code it should show. Mercury's pause rings sit on the permissions card.
- **Cropping the focal layer.** Cutting the one thing you want read (Cal.com s00, Ramp s12, Mercury, Framer, Raycast's translate rows). Cut only secondary layers.
- **A hard crop with no fade on a light page.** Campsite's hero window "is cut at the section bottom with a hard edge", which looks like a layout bug, not a choice.
- **Connectors that cross by accident or end nowhere.** incident.io's s04 wires "cross in a way that looks accidental". Clerk has "wires that end nowhere". Weavy's 1px light-grey wires on a pale plate "almost vanish". GitBook's dotted lines are "hair-thin".
- **Relations implied only by being close.** Orb's chips, Plain's connected-agent tiles and Weavy's floating chips have no wires, so "the idea of plugging in is implied only by position".
- **Labels far from their objects.** Legends below the diagram (Stripe Connect s10), captions separated from art by masks and space (Linear Customer Requests s04, s05).
- **A small vignette in a huge empty card.** Ramp's hero ("tiny in a very large tray"), Warp's grey-field cards, Clerk's dark cards, Stripe Connect's flow diagram, Tines' line-art cards, xAI. The illustration should fill its cell or bleed out of it.
- **Tilted translucent 3D layers on dark.** Linear Customer Requests s06 is "murky; the translucent layers have weak edges". On dark pages, keep layers flat and separate them by brightness.
- **A half-built resting state.** Blank cards on entry (Mixpanel), a mid-fade hero (Stripe Billing), empty stages (Plain). Screenshots, reduced-motion users and fast scrollers see this frame.
- **Tiny type in callouts.** 11px price pills on a pale phone (Stripe Connect) and 8 to 11px phone text (incident.io s08, s09) cannot be read at normal size. A callout must be the easiest thing on screen to read.
- **Mixed annotation languages.** Hand-drawn arrows next to engineering captions, or heavy-outline mascots next to hairline UI. Pick one voice per page.
- **Third-party overlays in the art.** Cookie banners, chat widgets and "Book a demo" cards covered the best part of the art on Cursor, Zed, Stripe Tax, Superhuman, Loops and others. Keep the focal point out of the bottom corners where those overlays sit.

---

## 5. Rules for an agent

### 5.1 Composition

1. Pick one focal element per illustration before you place anything. Write it down: "the tax line", "the pending domain row", "the red error row".
2. Give the focal element the only saturated colour and full opacity. Keep the rest of the scene in neutrals and one accent tint.
3. Never show the product as a whole rectangle centred on an empty field. Crop it by the fold, the card or the cell on at least one side.
4. For a hero window, put its top at about 57 to 59% of viewport height (about y 520 of 900) and let it run off the bottom. Make it wider than the headline column.
5. In a bento cell, inset the UI 40 to 50px on two sides and bleed it off the other two. Round only the visible corners (`border-radius: 12px 0 0 0`).
6. Crop only secondary layers mid-word. The focal layer must stay readable.
7. Fade, don't cut, on dark pages. Mask the last 30 to 60% to transparent, or overlay a gradient in the exact page colour. On light pages, a fade or a clean card edge both work. Never cut hard in the middle of open space.
8. To fade two edges, stack two masks and intersect them. Do not hand-paint a corner gradient.
9. Add exactly one breaking layer per cell: a popover, toast, chip, tooltip, phone or terminal that crosses the main frame's edge by 14 to 130px. Give it a stronger shadow (light pages) or a brighter border (dark pages) than the layer under it.
10. Make the breaking layer point at the focal element. It must not cover the content it explains.
11. For a hero, cross more than one edge: one layer off the left, one off the bottom, one off the right, each with a different shadow weight.
12. Rank background layers by opacity: front 100%, middle 55 to 70%, back 20 to 40%. On dark pages use opacity and page-coloured shadows. Do not use blur for this except as a gentle depth of field (0 to 2px).
13. To show "many of these", stack 3 to 5 copies behind the front one. Step each 18 to 24px down or 20 to 37px up-left, make it narrower, and drop its opacity (1, .7, .4, .1, 0).
14. Tilt only on light, paper-like pages: 2 to 5 degrees for cards, two cards in opposite directions, -3 degrees plus scale(1.04) and a deeper shadow for a "being dragged" card. Do not tilt translucent layers on dark pages.
15. Use a staircase (steps of about 50 to 65px) when the eye should travel down to the last item, such as a pending row or the final rule.
16. Use scale contrast on purpose: the human words big (about 20px), the artefacts small (scale .5 to .66). Or a full bar against a tiny dot, when the size gap is the claim.
17. Fill the cell. If the art covers less than half of its card, make it bigger or bleed it out.

### 5.2 Annotation

18. Annotate every illustration. Use the cheapest device that works, in this order:
    1. a real UI state: a selection ring, a popover, a tooltip, a toast;
    2. a pill on a connector, or a chip beside the target;
    3. a leader line with a label, for diagrams;
    4. a cursor or caret, for "click here" or "typing now".
19. Attach every label to the exact object, not to a legend. Connector ends sit on the row, field or node.
20. Put the meaning in the label. Use numbers and names ("US$2.05", "Postcode: 99999", "TCP:5432 | Private | <1ms"), not generic words ("Feature", "AI").
21. Connectors are 1px, in the colour of the role they carry. Give them 8px dot ends with a 1px white border. Route them with right angles and rounded elbows, or as one smooth bezier. They never cross. Solid means the main path; dashed or dotted means pending, alternate or "in transit".
22. Keep callout type at least 12px, with high contrast. A callout is the easiest thing on screen to read.
23. Freeze one hover state in the resting frame: a tooltip on a real data point, a cursor on the target, a caret mid-word.
24. Use one cursor per scene, unless the product is multiplayer. Make it 20x22 with `drop-shadow(0 2px 3px rgba(0,0,0,.25))`. For multiplayer cursors, give each one a name pill with a gradient fill and a 1px white border, and match the cursor shape to the tool (pencil, I-beam, arrow).
25. Caption outside the art, in one consistent form per page. Either a bold lead clause plus a grey sentence, or a spec-sheet mono caption ("[ fig. 2 · title ]", "FIG 0.2"). Devtools pages take the mono form.
26. When the art cycles through states, sync it to a tab or numbered list with a progress bar on the active item.
27. Use hand-drawn script and sketched arrows only on warm, informal, light pages. Keep the arrow grey, 1.5px, and curved. Put the script in the empty margin, never on the UI.
28. Build the finished frame first, then animate into it. With `prefers-reduced-motion`, show the finished frame. A screenshot at any moment must look complete.
29. Keep the focal point and its callout out of the bottom-left and bottom-right 400x200px, where cookie banners and chat widgets sit.

---

## 6. Recipes

All recipes are plain HTML and CSS. Values come from the pages named.

### 6.1 Focus by dimming and a two-edge mask (Linear, dark)

```html
<div class="stage">
  <div class="board">
    <div class="col"><div class="card">ENG-926 Remove UI inconsistencies</div>…</div>
    <div class="col">…</div><div class="col">…</div>
  </div>
  <div class="thread">…the one bright card…</div>
</div>
<style>
.stage{position:relative;background:#08090A;padding:48px;overflow:hidden}
.board{display:flex;gap:12px;margin-left:240px;opacity:.6;
  border:1px solid rgba(255,255,255,.08);border-radius:22px;padding:16px;
  -webkit-mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  -webkit-mask-composite:source-in;
  mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  mask-composite:intersect}
.board .card{background:#0F1011;border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:12px;color:#D0D6E0;font:13px Inter}
.thread{position:absolute;left:56px;top:48px;width:460px;background:#161718;color:#F7F8F8;
  border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 2px 32px rgba(0,0,0,.25);padding:20px}
</style>
```

### 6.2 A callout that escapes its card: dot, line, pill, node (Stripe Tax, light)

```html
<div class="scene">
  <div class="card">
    …
    <div class="row hot"><span>Sales tax (10.25%)</span><span class="ghost"></span></div>
    …
  </div>
  <div class="arm">
    <i class="dot"></i><b class="line"></b><span class="pill">US$2.05</span><b class="line s"></b><i class="dot"></i>
    <div class="node"><span class="tick">✓</span>Postcode: 99999</div>
  </div>
</div>
<style>
.scene{position:relative;background:#f6f9fc;padding:80px}
.card{width:392px;background:#fff;border-radius:8px;padding:32px 40px;
  box-shadow:0 50px 100px -20px rgba(50,50,93,.25),0 30px 60px -30px rgba(0,0,0,.3)}
.row{display:flex;justify-content:space-between;padding:12px 0;border-top:1px solid #e6ebf1;font:14px system-ui;color:#0a2540}
.row.hot{color:#8c5cf6}
.ghost{width:54px;height:18px;border-radius:4px;background:linear-gradient(#fafafa,#ededed 90%)}
.arm{position:absolute;left:452px;top:var(--y,268px);display:flex;align-items:center}
.dot{width:8px;height:8px;border-radius:50%;background:#8c5cf6;border:1px solid #fff;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.line{width:28px;height:1px;background:#8c5cf6}.line.s{width:12px}
.pill{height:22px;padding:0 10px;display:grid;place-items:center;border-radius:9999px;background:#fff;
  font:500 11px/22px system-ui;letter-spacing:.18px;color:#0a2540;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.node{margin-left:6px;display:flex;gap:10px;align-items:center;background:#fff;border-radius:8px;padding:14px 20px;
  font:15px system-ui;color:#0a2540;box-shadow:0 13px 27px -5px rgba(50,50,93,.25),0 8px 16px -8px rgba(0,0,0,.3)}
.tick{width:20px;height:20px;border-radius:50%;background:#8c5cf6;color:#fff;display:grid;place-items:center;font-size:11px}
.arm>*{animation:pop .4s cubic-bezier(.2,.8,.2,1) both}
.arm>*:nth-child(2){animation-delay:.1s}.arm>*:nth-child(3){animation-delay:.2s}
.arm>*:nth-child(4){animation-delay:.3s}.arm>*:nth-child(5){animation-delay:.35s}.arm>*:nth-child(6){animation-delay:.45s}
@keyframes pop{from{opacity:0;transform:scale(.8)}70%{transform:scale(1.03)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.arm>*{animation:none}}
</style>
```

Place `.arm` so its first dot sits on the row's right edge. The node must end outside the card.

### 6.3 Role pills on connectors (Stripe Connect, light)

```html
<span class="role" style="--c:#10e2f4;left:40px;top:500px">Customer</span>
<i class="end" style="--c:#10e2f4;left:150px;top:514px"></i>
<b class="wire" style="--c:#10e2f4;left:158px;top:518px;width:140px"></b>
<i class="end" style="--c:#10e2f4;left:298px;top:514px"></i>
<style>
.role,.end,.wire{position:absolute}
.role{padding:9px 16px;border-radius:9999px;background:var(--c);color:#fff;font:500 14px/14px system-ui;
  outline:1px dashed #cfd7df;outline-offset:3px}
.end{width:8px;height:8px;border-radius:50%;background:var(--c);border:1px solid #fff;
  box-shadow:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3)}
.wire{height:1px;background:var(--c)}
</style>
```

Use one colour per role: cyan #10e2f4, blue #0073e6, navy #32325d. Step the pills right as they go down (x 37, 90, 145) so they do not stack in a column.

### 6.4 Leader-line label with a bracket (Amie) and a dark callout card (Neon)

```html
<!-- Amie: label in the empty margin, leader to a bracket that spans the rows -->
<div class="lbl" style="left:150px;top:340px">Company Pages <i></i></div>
<i class="bracket" style="left:416px;top:300px;height:100px"></i>
<style>
/* label 15px tall: its centre (top + 9px) lands on the bracket's middle (300 + 50 = 350) */
.lbl{position:absolute;display:flex;align-items:center;gap:8px;
  color:#e8782a;font:500 15px/18px Inter;white-space:nowrap}
.lbl i{width:140px;height:1px;background:#e8782a}
.bracket{position:absolute;width:2px;background:#e8782a}
</style>

<!-- Neon: one dark card hangs off the diagram; a 1px leader ends on a square marker -->
<div class="call">SCALES WITH LOAD<small>Load ↓<br>Compute ↓<br>Idle → $0</small></div>
<i class="mark" style="left:398px;top:262px"></i>
<svg class="lead"><line x1="560" y1="96" x2="404" y2="266" stroke="#000" stroke-width="1"/></svg>
<style>
.call{position:absolute;left:520px;top:-24px;background:#18191b;color:#fff;padding:14px 18px;
  font:13px/1.4 ui-monospace,monospace;letter-spacing:.06em}
.call small{display:block;margin-top:8px;font-size:11px;opacity:.8}
.mark{position:absolute;width:12px;height:12px;background:#000}
.lead{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
</style>
```

Use one leader callout per view. Other hotspots get small 12px markers only.

### 6.5 Receding toast stack (Linear Customer Requests, dark)

```html
<div class="stack">
  <div class="t" style="--w:453px;--y:0;--o:1">…front toast…</div>
  <div class="t" style="--w:431px;--y:18px;--o:.7"></div>
  <div class="t" style="--w:409px;--y:36px;--o:.4"></div>
  <div class="t" style="--w:388px;--y:54px;--o:.1"></div>
</div>
<style>
.stack{position:relative;height:160px;display:grid;justify-items:center}
.t{grid-area:1/1;width:var(--w);height:85px;transform:translateY(var(--y));opacity:var(--o);
  background:#191a1b;border:1px solid #23252a;border-radius:12px;
  box-shadow:rgba(8,9,10,.8) 0 8.6px 12.9px,rgba(8,9,10,.7) 0 0 68.6px}
.t:nth-child(1){z-index:4}.t:nth-child(2){z-index:3}.t:nth-child(3){z-index:2}.t:nth-child(4){z-index:1}
</style>
```

The shadows are in the page colour, so each one only darkens the toast beneath it.

### 6.6 Tilted caption chips with a hand-drawn arrow (incident.io, Campsite; light, warm)

```html
<div class="stage">
  <span class="chip" style="left:40px;top:60px;rotate:-5deg">🔔 Paging on-call engineer</span>
  <svg class="arrow" style="left:120px;top:110px" width="120" height="90" viewBox="0 0 120 90">
    <path d="M6 4 C 4 50, 40 76, 108 72" fill="none" stroke="#bdb3a3" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M98 64 L108 72 L97 80" fill="none" stroke="#bdb3a3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <div class="phone" style="left:250px;top:40px">…</div>
  <span class="script" style="left:24px;top:300px">automatic backlinks</span>
</div>
<style>
.stage{position:relative;background:#F1EBE2;border-radius:16px;height:460px;overflow:hidden}
.chip,.arrow,.phone{position:absolute}
.chip{background:#fff;border-radius:8px;padding:6px 12px;font:13px Inter;color:#3a3530;
  box-shadow:0 1px 6px rgba(0,0,0,.06)}
.script{position:absolute;font:20px "Caveat","Comic Neue",cursive;color:#8a8580;rotate:-8deg}
</style>
```

Tilt chips by 2 to 6 degrees, each a little differently. Keep the arrow grey, thin and curved, ending just short of its target.

### 6.7 Tooltip frozen on a data point (Trigger.dev dark, Vercel light)

```html
<div class="tip" style="left:228px;top:96px">
  <b>Run waiting</b><span class="clock">01:41:21</span>
</div>
<style>
.tip{position:absolute;transform:translateX(-50%);padding:10px 14px;border-radius:6px;
  background:#1e2128;border:1px solid #33363f;color:#cfd3dc;font:12px ui-monospace,monospace;text-align:center}
.tip::before{content:"";position:absolute;left:50%;top:-5px;width:8px;height:8px;background:#1e2128;
  border-left:1px solid #33363f;border-top:1px solid #33363f;transform:translateX(-50%) rotate(45deg)}
.tip b{display:block;font:500 13px Inter;color:#7dd3fc}
.clock{font-size:16px;letter-spacing:.08em;color:#fff}
/* light version (Vercel Observability) */
.tip.light{background:#fff;color:#171717;border:0;border-radius:8px;
  box-shadow:rgba(0,0,0,.05) 0 0 0 1px,rgba(0,0,0,.08) 0 0 0 1px,rgba(0,0,0,.02) 0 1px 1px,rgba(0,0,0,.04) 0 4px 8px}
</style>
```

Put the tooltip on a real point with a real number ("Visitors 595,106"), and put a dot on the line where it points.

### 6.8 Multiplayer cursor with a name tag (Tuple, incident.io)

```html
<span class="cur" style="--x:743px;--y:236px">
  <svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 1l15 9-7 1.5L6.5 19z" fill="#111" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>
  <b class="tag" style="--a:#e06c48;--b:#cd3e29">Paul</b>
</span>
<style>
.cur{position:absolute;left:0;top:0;transform:translate(var(--x),var(--y));transition:transform 1.2s ease;
  filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}
.tag{position:absolute;left:16px;top:18px;padding:5px 10px;border-radius:9999px;border:1px solid #fff;
  background:linear-gradient(var(--a),var(--b));color:#fff;font:600 12px/12px Inter;white-space:nowrap}
</style>
```

Second colour: `--a:#8c91ed; --b:#6a5ed9`. For a single-user scene, drop the tag and use `drop-shadow(0 2px 3px rgba(0,0,0,.25))`.

### 6.9 Figure frame with a spec caption (Warp) and a dashed tab caption (Hex)

```html
<figure class="fig">
  <figcaption>[ fig. 1 · the factory ]</figcaption>
  <div class="well">
    <div class="meta"><span>[ fig. t4 · the factory ]</span><span>8 × 28 · live</span></div>
    …the illustration…
    <div class="legend">224 tasks · 17 active · 1,422 PRs shipped</div>
  </div>
</figure>
<style>
.fig{margin:0;background:#f6f5fb;border:1px solid rgba(26,21,34,.12)}
.fig figcaption{padding:8px 16px;text-align:center;font:11px "Azeret Mono",ui-monospace,monospace;
  letter-spacing:.88px;color:rgba(26,21,34,.45)}
.well{margin:0 16px 16px;background:#fff;border:1px solid rgba(26,21,34,.12);padding:32px}
.meta,.legend{display:flex;justify-content:space-between;font:11px "Azeret Mono",monospace;color:rgba(26,21,34,.45)}
.legend{margin-top:24px;padding-top:12px;border-top:1px solid rgba(26,21,34,.12)}
/* Hex: a dashed mono tab that sits on top of a window and melts into it */
.tab{display:inline-block;padding:6px 12px;font:11px "IBM Plex Mono",monospace;letter-spacing:.08em;color:#31263b;
  border:1px dashed #afa9b1;backdrop-filter:blur(15px);
  -webkit-mask:linear-gradient(#000 90%,transparent);mask:linear-gradient(#000 90%,transparent)}
</style>
```

### 6.10 Ghost the neighbours with a radial mask (Clerk, light)

```css
.panel{position:relative;width:1200px;height:698px;border-radius:16.5px;border:1px solid #eee;overflow:hidden;
  -webkit-mask-image:radial-gradient(652.8px 340px at 50% calc(50% - 32px),#000 32.71%,transparent);
  mask-image:radial-gradient(652.8px 340px at 50% calc(50% - 32px),#000 32.71%,transparent)}
/* the focal card sits dead centre, neighbouring states sit left and right, inside the panel */
```

### 6.11 A code callout on highlighted lines (Warp, light)

```html
<div class="code">
  …
  <div class="ln hl"><i>21</i><span class="k">agentDefaults</span>:</div>
  <div class="ln hl"><i>22</i>  <span class="k">model</span>: auto</div>
  <div class="ln hl"><i>23</i>  <span class="k">runner</span>: standard</div>
  <div class="callout">Agent defaults set the model, harness, runner and environment that roles inherit. ↗</div>
</div>
<style>
.code{position:relative;font:13px/22.75px "Azeret Mono",ui-monospace,monospace;color:#1a1522}
.ln{padding-left:16px}.ln i{display:inline-block;width:28px;color:#b5b1bd;font-style:normal}
.k{color:#2a1eff}
.hl{background:#e8e6ff;border-left:2px solid #2a1eff}
.callout{position:absolute;right:190px;bottom:12px;width:336px;padding:20px 16px;
  background:#2a1eff;color:#fff;font:14px/1.55 Inter;box-shadow:0 6px 20px rgba(26,21,34,.08)}
</style>
```

The callout is the only shadowed object in the figure. It sits beside the lines it explains, with no arrow.

### 6.12 A dragged card across two columns (Attio, light)

```css
.drag{position:absolute;left:var(--x);top:var(--y);width:258px;z-index:3;
  transform:rotate(-3deg) scale(1.04);
  box-shadow:0 0 0 1px rgba(0,0,0,.06),0 12px 28px rgba(0,22,62,.16)}
/* place it so it covers part of a card in its column and its right edge crosses into the next column */
```

### 6.13 An inspector tag on a selection (Cursor, light)

```html
<span class="sel"><em>Tagline · span</em>We have much to learn, try, and build.</span>
<style>
.sel{position:relative;outline:1px solid #6aa7f8;background:rgba(106,167,248,.10);padding:2px 4px}
.sel em{position:absolute;left:-1px;bottom:100%;margin-bottom:2px;padding:1px 6px;font:500 11px Inter;font-style:normal;
  color:#2f6fd0;background:#e3eefc;border-radius:2px;white-space:nowrap}
</style>
```

Use it as the only colour in an otherwise neutral scene. It tells the viewer which element the agent is working on.

### 6.14 Fold-cropped hero window with a page-colour fade

```css
.hero{min-height:100svh;position:relative;overflow:hidden;background:var(--page)}
.hero .window{position:absolute;top:58svh;left:50%;translate:-50% 0;width:min(1320px,calc(100% - 32px));
  border-radius:12px 12px 0 0;box-shadow:0 0 0 1px rgba(0,0,0,.08),0 24px 48px -24px rgba(33,32,28,.22)}
.hero::after{content:"";position:absolute;inset:auto 0 0 0;height:160px;pointer-events:none;
  background:linear-gradient(to top,var(--page),transparent)}
@media (max-width:640px){.hero .window{top:auto;bottom:-40%;width:calc(100% - 32px)}}
```

### 6.15 One chip that straddles a cell divider (Stripe Billing, light)

```css
.cell{position:relative;overflow:visible}
.cell .chip{position:absolute;left:-60px;top:46%;z-index:2;background:#fff;border-radius:8px;padding:12px 14px;
  box-shadow:0 13px 27px -5px rgba(50,50,93,.25),0 8px 16px -8px rgba(0,0,0,.3)}
/* half on the chart, half on the neighbouring column: it belongs to neither, so it reads as a live layer */
```

---

## 7. Checklist before you ship an illustration

- Can you name the one focal element, and is it the only saturated thing?
- Is the product cropped on at least one side, with only secondary layers cut mid-word?
- Does exactly one layer break the frame, and does it point at the focus without covering it?
- Are background layers dimmed (20 to 60%) but still readable?
- Is there an annotation, attached to the exact object, with a real number or name in it?
- Do connectors stay 1px, in the role's colour, with dot ends, never crossing?
- Is there a caption outside the art in the page's one caption style?
- Does the frame look finished as a still, with reduced motion on, and with a cookie banner in the bottom corner?
