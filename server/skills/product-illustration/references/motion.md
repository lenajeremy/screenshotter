# Motion and interaction in product illustrations

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


This covers how the illustrations on 59 product pages move and respond. It includes what animates, what triggers it, timings and easing, typing and streaming text, cursors, state changes, counters, scene changes and interactive demos.

Sources: the motion section of every page study (`mockups/analysis/extracts/motion.md` in the library), the page index, the full studies, the screen JSON and the 2x screens. Screen references read `slug sNN`.

**A note on evidence.** Each screen JSON is one frozen frame. It records animation names, transitioned properties, transforms, opacities and filters caught mid-motion. It almost never records durations. The values below are of three kinds:

- **Measured**: read from the DOM. Examples are Polar's `rise 700ms cubic-bezier(0.2,0.8,0.2,1) 150ms both`, Tuple's `animation-delay:500ms`, Retool's `duration-[500ms]`, Cal's `duration-150 ease-in`, Warp's `transition: color .3s` and `.15s` hover, the Tailwind `duration-500 ease-out` on incident.io, and every gradient, blur, scale, offset and opacity quoted from a frame.
- **Observed**: timed from the scroll videos, for example "the Stripe Tax hero plays in 2 to 3 s and holds".
- **Starting values**: durations in the recipes that no page exposed. These are marked as such. Tune them by eye.

---

## 0. The short version

1. On the best pages, the motion is the explanation. Stripe Tax draws a line from the tax row to a postcode node, and the node fills to a check. Radar fills a form and wires each field to a fraud check. Warp flips grid cells to show parallel work. Remove the motion and the claim gets weaker.
2. The motion plays the real product. It types, streams, spins "Deploying...", prints log lines, pops toasts and rolls digits. None of the top pages use decorative bounce or float as the main event.
3. Scenes are short, then they hold. Most entrances take 1.5 to 3 s. A story scene takes 4 to 6 s. Then it rests, or it loops behind a visible progress bar or scrubber.
4. Every frame is a finished picture, including the first one. Waiting states are drawn as ghost placeholders, never as empty boxes.
5. Motion stays small. Pages animate only transform, opacity and filter. Things move 8 to 24px, scale between 0.8 and 1.03, and blur 2 to 8px. The easing is a strong ease-out such as `cubic-bezier(.2,.8,.2,1)`.
6. Only one thing moves at a time, and the rest dims. On dark pages light moves (beams, glows, shimmer). On light pages state moves (fields fill, pills pop, numbers change).
7. A demo the viewer can play beats one they watch. Tuple's compare slider, Weavy's toggle, Loops' token editor and Tines' scrubber let the viewer try the feature.

---

## 1. The patterns

The counts are pages out of 59 that use the pattern inside an illustration. Logo marquees and nav effects are not counted unless noted. Many pages use several patterns.

| # | Pattern | Pages | Who does it best | Works best on |
|---|---|---|---|---|
| 1 | Scripted product demo: the illustration performs a real task (types, fills, deploys, answers), then holds or loops | about 34 | Stripe Tax, Stripe Radar, Stripe Connect, Render, Granola, Cursor, Plain, Railway, Ramp, Loops, Attio, Cal, Clerk, Polar, Warp | Both themes. Dev tools and AI agents (logs, chats); fintech (forms, payment flows) |
| 2 | Staggered entrance on load or in view (fade, rise, small scale) | about 28 | Polar, Linear, Mixpanel, Loops, Dub, Render, Shopify Editions, Stripe Connect | Everywhere. It is the default layer under everything else |
| 3 | Blur as a motion material (blur-in entrances, blur crossfades between states) | 20 (blur values in the JSON) | Linear, Attio, Cal, Plain, Mercury, Render, Hex, Dub, Linear Agents | Strongest on dark (Linear, Linear Agents) and on calm light UI (Cal, Plain) |
| 4 | Typing and streaming text (prompt typing, word-by-word answers, log lines, fields filling) | about 25 | Granola, Plain, Render, Cursor, Stripe Radar, Ramp, Polar, Resend | AI agents, editors, terminals, sign-up forms |
| 5 | A pinned scene that steps through states as you scroll | about 22 | Railway, Raycast, GitBook, Tines, Retool, Granola, Orb, Weavy, Neon | Platforms with 3 to 5 features to tour |
| 6 | Hover response on the illustration (lift, light, dim the others, pointer glow) | about 21 | Stripe Billing, Stripe Radar, Linear, Warp, Slash, Linear Customer Requests | Bento grids, dark cells |
| 7 | "It is running" signals (spinners, ping dots, pulses, blinking carets, status words) | about 18 | Railway, Ramp, Cursor, Mercury, Zed, Warp, incident.io | Agents and infrastructure |
| 8 | Cycles and scene changes inside one frame (the frame stays, the content swaps) | about 16 | Stripe Connect, Raycast, GitBook, ClickUp, Linear Customer Requests, Tines, Mercury | Multi-story heroes, feature accordions |
| 9 | Moving connectors (draw-on, marching dashes, travelling pulses) | about 15 | Stripe Radar, Stripe Tax, Stripe Connect, Mixpanel, Loops, Tuple, Dub | Flow and architecture diagrams, mostly light |
| 10 | User-driven demos (drag, scrub, toggle, play, replay) | about 15 | Tuple, Weavy, Tines, Loops, Dub, Warp, Stripe Connect | Collaboration, creative and workflow tools |
| 11 | Shimmer on a status line ("Working...", "Searching...") | 13 | Cursor, Windsurf, Raycast Pro, incident.io, Cal, Linear Agents, Mixpanel | AI agent products, both themes |
| 12 | Parallax or layer separation on scroll | about 12 | incident.io, Dub, Tines, Linear Agents, Plaid, Notion AI | Light collage layouts with overlapping layers |
| 13 | Numbers that move (rolling digits, split-flap, live ticks, count-ups, meters, gauges) | about 12 | Ramp, Railway, Polar, Framer, Stripe Billing, Stripe Radar | Fintech, analytics, infrastructure |
| 14 | Scroll-scrubbed motion (scroll position drives the motion directly) | about 11 | Mercury, incident.io, Weavy, Orb, Ramp, Linear Agents | Story transitions (chaos to order, static to active), CG film heroes |
| 15 | Auto-advance with visible progress (tab underline fills, segmented scrubber, pause ring) | 10 | incident.io, Render, Tines, Granola, Plain, Mercury | Tabbed feature panels and looping demos |
| 16 | Cursors (10 draw one; 5 move it: Tuple, Mercury, Cal, Dub, Ramp) | 10 | Tuple, Mercury, Cal | Collaboration, booking, finance flows |
| 17 | Light travelling around a border (conic beam, rotating gradient) | about 7 | ClickUp, Stripe Radar, Stripe Billing, Superhuman, Attio | Dark sections; on light pages only one small element |
| 18 | Ambient drift (marquee chip rows, drifting art, canvas particles, a rotating globe or cube) | about 17 | incident.io (opposite chip rows), Cloudflare (waveform), Tines (flower beds), Resend (cube) | Background and mood only |
| 19 | Static or nearly static | about 10 | Hex (score 8), Campsite (7), Vercel Observability (7), Lemon Squeezy, Notion Calendar, Things | Pages that win on the still alone |

### Notes on each pattern

**1. Scripted product demo.** This is the biggest pattern, and it is where the top scores are. The illustration is live HTML that performs one real task in order:
- Stripe Tax s00 draws the tax line, fills the plus to a check, then shows the number.
- Stripe Radar s00 raises the card, fills the fields one by one and draws the connectors. The button turns indigo, then a "Start selling" success appears.
- Render s00 fades in the service graph, then prints seven build lines over about 5 s and ends on "Your service is live".
- Granola s00 types the note, pops in the call card and shows a "Transcribing" pill that becomes "Generate notes".
- Cursor s00 adds "Thought", file chips and a "Done! Fonts preload..." paragraph.

Light pages use it for forms and money flows. Dark pages use it for terminals and agent chats (Railway s01, Linear s07, Raycast Pro s02).

**2. Staggered entrance.** Children fade and rise in order, so the card seems to build itself:
- Loops: `lifecycleV2NodeIn` top to bottom, then `checklistCascadeIn`, then `repDotIn` pops a dot after the line draws.
- Mixpanel: `enterUp` rows, then `cardPop` tooltip, then the selected ring.
- Dub s00: tabs, then the frame `slide-up-fade`, then the sidebar, the header and the chart line.

Everyone uses this pattern. It only stands out when the order follows how the product works.

**3. Blur as material.** The JSON shows `filter: blur(0px)` as an end state on 20 pages. Mid-transition values show the starting blur:
- Linear headline: about 8px, sharp by about 0.6 s.
- Render's per-letter "burn" heading: 6px.
- Mercury's tab swap (`fadeOutBlur`): 4px.
- Plain's per-word blur-in: 4px.
- Cal's step crossfades: 2px with `scale(.985)`.
- Hex icons: 2px with `matrix(.8,0,0,.8,-20,20)`.

Dub uses blur for depth of field, not motion. List rows go from `blur(0px)` to `blur(2px)` down the list.

**4. Typing and streaming.** There are four forms:
- A prompt typing letter by letter with a caret (Attio, Polar s09, Granola s07, Cloudflare s07, Hex s05).
- An answer streaming word by word, where the newest words enter faint or blurred. Ramp s08 catches "hotel," at about 20% opacity behind "Great, I'll find you a flight and". Plain uses `span.cac-w` with `cac-in`.
- Log lines appending one at a time (Render `platform-line-in`, Railway build logs).
- Form fields filling one after another (Stripe Radar s00, Clerk s00).

**5. Pinned scroll scenes.** A sticky window stays put while its content steps through states as the text scrolls past:
- Railway s00 to s01: the window goes from "New Project" to "Deploying...". The tab bar steps Deploy, Network, Scale, Monitor, Evolve, and a train advances on a rail.
- GitBook s00 to s01: four tabbed states, 1 to 2 s each.
- Raycast s01 to s02: colour swatches, then Images Only.
- Retool s02 to s05: the active list item lights up and its tile rises in about 1 s, while the previous one dims to 0.2.
- Orb s02 to s03: a hollow "STATIC PRICING" circle fills black and is relabelled "ACTIVE PRICING" as chips fill in.

Retool's study praises it because "scroll stays native". Resend's is criticised because the "pinned scroll costs time" (s14 to s15).

**6. Hover.** Hover is small and always optional:
- Warp `translateY(-2px)` plus a `#2a1eff` border at `.15s`.
- Slash `scale(1.02)` plus a `rgba(0,0,0,.2)` dimmer on the neighbouring cards.
- Linear Customer Requests `filter: brightness(1.5)`.
- Orb shadow up to `0 4px 16px rgba(0,0,0,.15)`.
- Stripe Billing and Stripe Radar light the 1px cell border where the pointer is.

Radar's study names the cost: "hover gradient borders are invisible on touch and in static captures".

**7. "It is running" signals.**
- Spinners: Railway "Deploying...", Ramp 8-spoke spinners, Clerk dotted rings, Mercury "Uploading 2/3", Neon "Scaling...", Cursor "Generating plan".
- Ping dots: Zed `animate-ping` on the active thread, Tuple `ping-slow`, Dub `ping`.
- Pulses: Warp `w-fig-pulse` opacity 1 to .45; Raycast Pro dots pulse through three sizes; Mixpanel's ring pulses opacity 0 to .05 at scale 1.476 to 1.5.
- Blinking carets: Railway, Polar, Granola, Raycast Pro, Cloudflare, Notion AI.

These are cheap and believable. On calm pages (Zed) one signal is the only motion, and that is enough.

**8. Cycles and scene changes in one frame.**
- Stripe Connect s00: one phone tells three stories. Shopify, then map markers and DoorDash and Lyft drawers with new EUR amounts.
- ClickUp s07: `contextWindowCycle` slides stacked windows through 37px offsets at opacity 0/.5/.8/1.
- Linear Customer Requests s05: the toast stack pushes down and fades the oldest out.
- Stripe Payments s00: the plan flips Annual to Monthly and US$1,400 to US$149 on a loop.
- Weavy: 13 tool states crossfade behind the chips.

**9. Moving connectors.**
- Draw-on by `stroke-dashoffset`: Radar `radar-hero-connection-path-dash`, with each dashed path revealed through an SVG mask. The Stripe Tax line, Loops' reputation line, Tuple's green line, Shopify's blueprint callouts and ReadMe's wires also draw on.
- Marching chevrons: Stripe Connect `connectFlowDiagramArrowsLinear` and `...Bounce`. Each arrow has its own gradient, `#0073e6 to #0cc2ff` and `#fcd669 to #5ae6e6` for the fee leg, so the colour change shows money changing owner.
- Travelling dashes: Mixpanel's MCP graph sends brighter dashes toward the orb.

**10. User-driven demos.**
- Tuple s04: a draggable "Drag to compare" divider. It sweeps by itself once as the section enters, then rests.
- Weavy s01: nodes with `cursor: grab` and `translate3d`, whose wires follow.
- Tines s01: a real `<input type=range>` scrubber with a 0:04 / 2:25 timecode.
- Loops s03: the theme token editor restyles the email live.
- Dub s05: a "Play demo" button. Warp s09: a replay button.
- Stripe Connect s10: tabs re-lay out the diagram by translating nodes.

**11. Shimmer status line.** Measured on 9 pages. Every shimmering label is an agent's progress line in the present tense, set at 12 to 16px:
- Cursor: "Working", "Searching expose patterns"
- Windsurf: "Working..."
- Raycast Pro: "Finding last week's meetings..."
- incident.io: "Scribe is taking notes…"
- Cal: "Checking Priya's calendar"
- Mixpanel: "Building your board…"
- Retool: the prompt being sent

None of them shimmers a static title, with two exceptions: Windsurf's "Fast Context" and ClickUp's "Intelligence" eyebrow.

**12. Parallax.** Small offsets, used on layered light collages:
- incident.io s01 to s02: the window group scales to `0.906` from the top left while the thread card moves `-27.7px` and the phone `-35.5px`.
- Dub: text `translateY(-62px)` against cards `+16px`.
- Plaid: `-25px`. Notion AI: about 30px. Linear Agents: `-138.8px`, the largest, on a dark page. Linear Customer Requests: a `-4px` drift.

**13. Numbers that move.**
- Ramp s00: odometer digit reels. Each column sits at a different roll position mid-frame ("292,5^6 4"), in small mono pills along an "AGENTS AT WORK TODAY" ticker and in a "0.984 2076%" counter.
- Railway s14: a split-flap board of dark tiles reading "LOGS 1,041,989,517,130", with the last digit caught mid-flip.
- Polar s00: live ticks from $7,105.53 to $7,109.08, a few cents at a time.
- Framer s09 to s10: a visitor count from 400 to 413.
- Stripe Billing s02: the meter fill is counter-translated so the gradient never stretches.
- Stripe Radar s03: a gauge knob slides along its arc with `offset-distance`.

**14. Scroll-scrubbed.**
- Mercury s00 to s02 scrubs a rendered film from desk to laptop to dashboard in about 2 to 3 s of scrolling, then crossfades to a still end frame.
- Weavy s14 to s17 slides the toggle knob `translate(49.98px)` as you scroll. The thumbnails fly into place and the Lottie wires wipe out.
- Ramp s06 to s08 turns "Systems that never spoke" into "Now sing together".

It works best for one transformation, not for a tour.

**15. Auto-advance with visible progress.**
- incident.io s08 to s11 fills an orange line under the active tab and across the sticky section nav (about 26% at s09, 50% at s10).
- Render s00 fills a six-segment scrubber with pause and skip icons.
- Tines s00 to s01 has a scrubber with chapter pills ("ASK 3B") and a timecode.
- Granola s04 to s07 fills a 2px underline as a scroll progress bar.
- Mercury s06 puts a 40px glass pause ring with a progress arc on each looping tile.

**16. Cursors.**
- Tuple s00: name-tag cursors on `translate(...)` transitions wander over the code. Tuple s02 to s03: `#cursor` moves to the share button, which turns green.
- Cal s00: a cursor picks day 22, then the booking card fades in.
- Mercury s02 to s03: a hand cursor moves down the list, clicks, then sits on "View".
- Hex s02 freezes a cursor with its tooltip mid-hover. This reads as motion in a still.

**17. Light around borders.**
- ClickUp s07: a 620px conic square, mostly transparent with a 72-degree coloured arc, rotating under a 1px ring ("beam snake").
- Stripe Radar s01 to s02: a 1512px rotating gradient, plus an end-reveal keyframe that settles the border to a static state.
- Stripe Billing s02: a conic border on one toast only.
- Superhuman: the CTA icon chip.
- Attio: the announcement pill.

It is dark-section work. On light pages it is limited to one small element.

**18. Ambient drift.**
- incident.io s06: two chip rows run in opposite directions (`react-fast-marquee`).
- Cloudflare s04: the "Fighting infra" side drifts its dot-matrix waveform (`waveform-scroll`, -728px) while the orange "Shipping with Cloudflare" side stays still. Here the motion itself carries the contrast.
- Tines: flower beds drift (`visualBedDrift`).
- Resend: the WebGL cube rotates on two axes.

**19. Static pages.** Hex scores 8 with almost no motion: windows hold still, and a frozen tooltip and caret stand in for motion. Campsite (7) and Vercel Observability (7) do not move at all. Motion is not needed for a good illustration. It is the tool for showing a process. If the claim is a process, animate it. If it is a state, a well-made still with a frozen mid-action detail is enough.

### Light versus dark

- **Dark pages move light.** ClickUp's beam, Raycast's keys lighting up through animated custom properties (`--key-bg-start-color`), and Linear's stage brightening as it centres. Also white-band shimmer on 33% white text (Raycast Pro) and blur-in on black (Linear, Linear Agents). Hierarchy comes from dimming the inactive parts to 0.2 to 0.55.
- **Light pages move state.** Stripe's pills pop and fields fill, Warp's glyphs flip colour, Ramp's digits roll, Loops' nodes cascade and Granola's text types. Light pages rarely animate glow. When they do, it is one pointer-follow border (Stripe Billing) or one breathing video (the Cloudflare hero).

---

## 2. Techniques and their values

### 2.1 Entrances

| Value | Source |
|---|---|
| `animation: rise 700ms cubic-bezier(0.2,0.8,0.2,1) 150ms both` (measured) | Polar hero block |
| `transition-opacity duration-[500ms]` (measured), inactive tiles at `opacity: .2` | Retool sticky stack |
| `duration-500 ease-out` (measured, Tailwind) | incident.io |
| `animate-slide-fade-in` with `animation-delay: 500ms` (measured) | Tuple hero button |
| Side glow `opacity 0 to 1` over 700ms (`duration-700`) | Shopify Editions |
| Rows slide in from 12px left, staggered about 100 to 300ms | Dub s03 `slide-left-fade` |
| Sleeves pop left to right, 0.15 s stagger over 1 s | Shopify Editions s00 |
| Headline blur about 8px, sharp at about 0.6 s; window fills by about 3 s | Linear s00 |
| Headline, then buttons, then window: about 1.5 to 2 s in total | Attio s00 |
| Window appears at about 3 s after load (`threeBVisualAppear`) | Tines s00 |
| Rise distances: 8px (Radar dispute rows), 12px (Dub), 14px (Granola `translateY(14px)` waiting sibling), 16px (Stripe Billing invoice) | JSON |
| Horizontal: ±24px (Cloudflare tab panels), -20px with opacity .2 (Framer cards), -100px (Windsurf dropdown), +100px (Stripe Billing invoice drawer) | JSON |
| Scale-ins: .8 (Stripe Connect price pills, Hex icons), .94 plus 8px (Mixpanel tooltip), .97 plus -4px (Loops agent menu), .98 (Arc windows), .985 (Cal steps) | JSON |
| Overshoot: price pill 0.8, then 1.03, then 1 (playful pages only; on a calm page reviewers reject any bounce) | Stripe Connect s00 |
| Stagger seen as a frozen cascade: opacity .88/.77/.57/.15 with x offsets 4.8/9/16.7/33px | Stripe Billing s00 plan morph |

Rule of thumb from these values: rise 8 to 16px, pop from 0.8 to 0.97 and settle at 1 without passing it, run 400 to 700ms on `cubic-bezier(.2,.8,.2,1)`, stagger 60 to 150ms. Only drawers and dropdowns travel 100px. No `back.out`, `elastic`, `bounce` or overshooting springs unless the page's tone is playful.

### 2.2 Blur

- **Blur-in:** from `opacity:0; filter:blur(4px to 8px)` to sharp. Linear uses 8px for the headline. Plain uses 4px per word and `sk-enter` per row. Render's `span.burn__char` starts at `blur(6px); opacity:0` and slides a background gradient (`transparent 0-16%, #9b52fb 34%, #e96770 52%, ink 64%, #0d0d0d 76%`), so each letter burns in from violet and coral to ink.
- **Blur crossfade between states:** Cal leaves at `filter: blur(2px); opacity:0; scale(.985)`. Mercury's old asset leaves with `fadeOutBlur` at `blur(4px); opacity:0`. ClickUp blurs its content layer during tab switches.
- **Depth by blur, static:** Dub's list rows go `blur(0)` to `blur(2px)` down the list. Plain's waiting agent card sits at `opacity:.8; filter: blur(.5px)` until it is its turn (s06).

### 2.3 Typing, streaming, shimmer, wipes

- **Caret:** a 2px bar (Granola, Notion AI) or a 0.6em block (Polar's terminal `background:#858585`), blinking with `steps(1)`. Railway, Polar, Raycast Pro, Cloudflare and Hex all show one.
- **Word stream:** the newest word enters faint. Ramp s08 shows the last word at about 20% ink. Plain gives each word `cac-in` with a blur, and the card grows with `transition: height, background-color, box-shadow`.
- **Transcript scroll:** Plain `sk-transcript` has `mask: linear-gradient(transparent 0, #000 16px)`. The inner element has `transition: transform` and slides up as rows are added.
- **Log lines:** Render's `li` uses `animation: platform-line-in` (opacity 0 until its turn). The active line has `box-shadow: inset 2px 0 #6c35f5` on a faint background. The scrubber segments fill as it plays.

**Shimmer gradients (measured):**

| Page | Gradient (clipped to text, `color: transparent`) | Size |
|---|---|---|
| Cursor | `90deg, rgba(0,0,0,.38) 0 30%, rgba(36,35,30,.92) 55%, rgba(0,0,0,.38) 70% 100%` | 12px system-ui |
| Windsurf | `90deg, rgba(0,0,0,.36) 0 35%, rgba(0,0,0,.7) 50%, rgba(0,0,0,.36) 65% 100%` | 12px Inter |
| Windsurf title | `120deg, rgba(25,25,25,.56) 35%, #000 50%, rgba(25,25,25,.56) 65%` | heading |
| Cal | `90deg, #6a6e78 35%, #242424 50%, #6a6e78 65%` | 14px/500 |
| incident.io | `90deg, #161618 0 40%, #a5a5ad 50%, #161618 60% 100%` (a light band on dark text) | 12px/500 |
| Raycast Pro (dark) | `90deg, rgba(255,255,255,.2) 0%, #fff 25%, rgba(255,255,255,.2) 50%` over text at `rgba(255,255,255,.33)` | 14px |
| Retool | `90deg, #151515 0%, rgba(21,21,21,.6) 50%, #151515 100%` (a dim band) | 16px |
| ClickUp | `250deg, transparent calc(50% - 54px), #0091ff, #a43cb4, #f100e3, #0091ff, #a43cb4, transparent calc(50% + 54px)` (a colour band about 108px wide) | 14px/500 |
| Mixpanel | `90deg, #c956ff, #ff834e, #c956ff` on the "Mixpanel AI" label | label |

So the base text sits at 33 to 60% ink. The band reaches full ink (or white on dark) and is 15 to 30% of the gradient wide. It loops every 2 to 3 s (recipe value) on linear timing. The GitBook toast uses the same idea on a 14px underline, `linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.72) 55%, rgba(255,255,255,0))`, moved by `translateX`.

**AI-writing wipe** (Granola, a one-shot reveal, not a loop): `linear-gradient(90deg, #292929 0 33%, #febe29 40%, #ff91e0 45%, #cebef8 50%, #d2e4f8 55%, #d1e043 60%, transparent 67%)` clipped to the text and slid with `bg-slide`. It is used on 12px/18px bullets with letter-spacing .24px.

### 2.4 Status signals

- **Ping** (Zed, Tailwind `animate-ping`): `@keyframes ping { 75%, 100% { transform: scale(2); opacity: 0 } }`, `1s cubic-bezier(0,0,.2,1) infinite`, on the active thread's dot only.
- **Pulse:** Warp waiting cells use opacity 1 to .45. Mixpanel's orb ring uses opacity 0 to .05 at scale 1.476 to 1.5. Raycast Pro dots step through three sizes (`KonClW_sizeOne/Two/Three`).
- **Spinners in the product's own style:** Ramp draws 8 dots. Clerk draws dotted rings under labels like "Fraudulent..." and "Authenticating...". Railway and Render pair a small ring with "Deploying". Cursor uses the asterisk glyph beside "Generating plan". incident.io s09 puts orange asterisk spinners on the current steps ("Searching docs", "Searching team messages") under ticked done steps.
- **Status words in mono caps:** Ramp "ANALYZING RECEIPT", "MATCHING..."; Radar "BUILDING BUSINESS PROFILE...", "SCANNING..."; Polar meters; Warp "8 × 28 · live".
- **Brightness as state:** in Polar, done is white, in progress is grey with a spinner and pending is dim. In Trigger.dev, unused branches sit at about 30% opacity.

### 2.5 Numbers

- **Odometer reels** (Ramp s00): a column of 0 to 9 per digit, clipped to one line and translated. Columns sit at different offsets, so the number rolls rather than flips. Tabular mono figures on a pale pill.
- **Split-flap** (Railway s14): one dark tile per character, including empty tiles, with a hairline split across the middle. Labels ("LOGS") are dimmer than the digits.
- **Live tick** (Polar s00): small realistic increments ($7,105.53 to $7,109.08 and $18,434.29 to $18,441.74). Meter rows are absolute and move by `translate(0, 24.25px)` steps, so new rows slide in and the order updates.
- **Counter-translated meter** (Stripe Billing s02 to s03): the indicator sits at `translate(-70.2px)` and the fill at `translate(70.2px)`, on the gradient `linear-gradient(90deg,#7232f1,#fb76fa 143%,#ffcf5e 287%)`.
- **Gauge along a path** (Radar s03): `transition: offset-distance`, the knob slides to 70.
- **Replace a placeholder** (Stripe Tax s00): a grey obfuscator (`linear-gradient(#fafafa,#ededed 90%)` plus a 95deg white sheen, radius 4px) holds the tax amount's place until the number arrives.

### 2.6 Connectors

- **Draw-on:** animate `stroke-dashoffset` from the path length to 0. For a dashed line, draw a solid mask path and keep the dashes static under it (Radar's paths are "each masked by an SVG `<mask>`").
- **Callout reveal** (Stripe Tax): 8px purple dots with a 1px white border, a 1px line, a 22px pill and a node past the card edge. The node's plus (`inset 0 0 0 2px #fff, inset 0 0 0 8px #abb5c5, 0 0 0 1px #abb5c5`) fills with an 18px purple circle that scales in, then becomes a check.
- **Marching chevrons** (Stripe Connect s10): an arrow strip with its own gradient per leg, masked `linear-gradient(90deg,#000,transparent)`, moved by keyframes.
- **Pulse travelling inward:** Mixpanel s08 sends brighter dashes along about 1px white curves toward the orb. Attio s14 sends comets inward on canvas. Hex s01 makes bubbles ride the lines on canvas.

### 2.7 Light on borders

- **ClickUp conic beam (measured):** `conic-gradient(#fc6d7b 0deg, #fd9a46 7deg, #f687c6 16deg, transparent 36deg 324deg, #0091ff 340deg, #fa24ce 352deg, #fc6d7b 360deg)` on a 620x620 span centred on the card (`translate(-310px,-310px)`), rotating, seen through a 1px ring.
- **Stripe Billing toast:** `conic-gradient(#533afd 0, #f72df3 33%, #e5edf5 50%, #e5edf5 75%, #533afd)`. Half the ring is the page's hairline colour, so the light reads as a moving highlight, not a rainbow.
- **Stripe Billing pointer glow (measured):** a 522px `radial-gradient(circle, #533afd 0%, rgba(247,45,243,.87) 30%, #ff6118 50%, transparent 70%)` follows the pointer under a 1px clip-path border. A `__reveal` layer fades it from opacity 0 to 1 on hover. Radar uses a 1224px version.
- **Linear pointer shine:** a 1px border shown only through a 200px `radial-gradient` mask that follows the pointer.
- **Framer:** 1px blue guide borders behind moving radial masks with `mix-blend-mode: plus-lighter`, so the glow tracks one spot.

### 2.8 State and scene changes

- **Crossfade in place:** Cal (`opacity, filter: blur(2px), scale(.985)`), Mercury (`fadeOutBlur` 4px), Arc (scale .98 to 1, with profile panels sliding 265px), Weavy (AVIFs crossfading behind chips).
- **Relayout by translate:** Stripe Connect s10 moves absolutely positioned nodes (`matrix(1,0,0,1,-145,-25)` for the buyer) and fades in extra nodes from 0. Windsurf's PR popover moves between rows with `transition: top`. Loops' Human/Agent pill slides on `left/width/opacity`.
- **Receding stack cycle** (Linear Customer Requests s05, measured): toasts are 453/431/409/388/366px wide (about 0.95 scale steps), 18px lower each, at opacity 1/.7/.4/.1/0. The background is `rgb(25,26,27)` with a `rgb(35,37,42)` border and a 12px radius. Shadows use the page colour: `rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px`.
- **Offset window cycle** (ClickUp s07, measured): windows 344x264 at offsets about 37px apart (`translate(108,61)`, `(145,24)`, `(183,-13)`) and opacity 1/.8/.5/0, fill `linear-gradient(#111, #0a0a0a 45%, #000)`, 1px `#191919`, 7.7px radius.
- **Queue drop-in** (Radar s04): one row waits at `translate(8px,8px); opacity:0`, another at `translateY(-42px)` and drops into place.
- **Dim the past** (Ramp s08): the previous scene goes to `opacity: .2` while the current chat streams.
- **Active card lift** (Stripe Connect s05 to s07): `scale(1.018)` plus a second shadow layer (`0 60px 100px rgba(50,50,93,.15)`) fading from opacity 0 to 1.

### 2.9 Scroll

- **Pinned chapters:** a sticky stage with a list of steps. Each step that reaches the middle sets the stage state. Retool lights the active item `#E9EBDF` with a "_" marker and fades the others to grey. Neon s09 re-aims a black callout's leader line at a different node per step.
- **Scrubbed:** progress from 0 to 1 drives a transform or `video.currentTime`. incident.io scales from 1 to 0.906 from the top left. Mercury's film is feathered into the page with two masks: vertical `transparent 0-10%, #000 14%-86%, transparent 90%`, multiplied by horizontal `transparent 0-22%, #000 25%-73%, transparent`.
- **Parallax distances:** -4px (Linear Customer Requests drift), 16 to 62px (Dub), 25px (Plaid), about 30px (Notion AI), 42px (Stripe Payments gradient layer), 62.8px at scroll 2880 (the Tines bed, `solutionBedParallax`), 139px (Linear Agents, dark).
- **Native scroll:** none of the high scorers hijack the wheel. Pins hold the stage. They never slow the page.

### 2.10 Hover

| Effect | Values | Page |
|---|---|---|
| Lift | `translateY(-2px)` plus border `#2a1eff`, `.15s` | Warp s07 |
| Grow and dim the others | `scale(1.02)`, neighbours get a `rgba(0,0,0,.2)` overlay | Slash |
| Brighten | `filter: brightness(1.5)`, `transition: filter` | Linear Customer Requests s06 |
| Shadow up | `0 4px 16px rgba(0,0,0,.15)` | Orb s07 |
| Border and shadow only, no movement | `transition: border-color, box-shadow, transform` | Loops integration cells |
| Name pill on a logo bubble | fades in on hover | Stripe Tax |
| Pause a marquee and add a plate | plate `#242424`, 1px `rgba(233,235,223,.12)`, blur 6px | Retool s01 |
| Pointer glow on the 1px border | 522px radial | Stripe Billing s02 |

### 2.11 Cursors

- **Arrow:** an SVG with `drop-shadow(0 2px 3px rgba(0,0,0,.25))` (Cal) or `drop-shadow(0 1px 1px rgba(0,0,0,.4))` (Tuple).
- **Name tag:** a pill with a 1px white border and `linear-gradient(#e06c48,#cd3e29)` fill, with `drop-shadow(0 1px 1px rgba(0,0,0,.2))` (Tuple).
- **Movement:** absolute wrappers moved by `transform: translate(x,y)` with a transition (Tuple `#cursor-2` at `translate(743.6px, 235.95px)`). The cursor travels, clicks, and the target changes state (Tuple's share button turns green with `transition: background-color`).
- **Frozen cursor:** a cursor plus a tooltip left mid-hover in a static scene (Hex s02, Lemon Squeezy s15). It reads as interaction without any motion.

### 2.12 Controls

- **Pause ring** (Mercury): 40x40, `rgba(175,178,206,.2)` fill, 1px `rgba(175,178,206,.36)`, `backdrop-filter: blur(20px)`, full radius, with a progress arc.
- **Segmented scrubber** (Render s00): six segments under the terminal, the first one filled, with pause and skip icons.
- **Range scrubber** (Tines s01): `<input type=range>` 110 to 1288px wide, 9px knob dot, chapter pill on a stem ("ASK 3B"), timecode "0:04 / 2:25".
- **Replay** (Warp s09): a 36px white circle in the scene's bottom right.
- **Tab underline as a progress bar:** incident.io (orange), Granola (2px), Customer.io, Plain.

### 2.13 Loop speeds (recipe values; no page exposed them)

Shimmer 2 to 3 s linear. Conic border 6 s linear. Chip marquee 20 to 40 s linear. Gallery strip 60 s (Retool translates a 4800px strip). Flower-bed drift 8 s ease-in-out alternate. Warp grid tick about 0.25 s (observed). Toast or stack cycle about 3 s (observed as frame-to-frame changes).

---

## 3. What separates the best pages

**1. The motion is the argument.**
- Stripe Tax (`stripe-com-tax s00`). The ghost "Postcode: 99999" node is there from the first frame. A dotted line draws from the blurred "Sales tax (10.25%)" row to a "US$2.05" pill. The plus fills purple and becomes a check, and the number replaces the obfuscator. In 2 to 3 s it says that Stripe found the location and computed the tax. Then it holds.
- Stripe Radar (`stripe-com-radar s00`). Fields fill one at a time. Dashed pink connectors draw to "Validate business name", "Assess risk level", "Check for suspicious website" and "Check for business EIN". "BUILDING BUSINESS PROFILE..." runs on the right, and the button goes from grey to indigo.
- Ramp (`ramp-com s06 to s08`) turns chaos into order on scroll. Orb (`www-withorb-com s02 to s03`) turns static pricing into active pricing. Warp (`www-warp-dev s00`) makes parallel work visible with 224 glyph cells, of which about 17 flip blue every quarter second.
- Weaker pages animate decoration instead, such as a drifting canvas, a breathing glow or a looping logo strip.

**2. Each beat follows the product's order.**
- Stripe Connect (`stripe-com-connect s00`): Customer pill, line to the row, "€420.00" pill pops (0.8, then 1.03, then 1), then Shopify on top with "€10.00", then Merchant. The order of the pops is the money split.
- Render (`render-com s00`): Cloning, Checking out, Using Node.js, Running build command, Uploading build, Build successful, live.
- Granola (`www-granola-ai s00`): empty note with a caret, typed lines, call card, "Transcribing", "Generate notes".
- Weaker pages stagger by DOM order (top to bottom, left to right) whatever the content.

**3. One frame holds many states.**
- Stripe Connect's phone tells Shopify, then DoorDash, then Lyft.
- The Raycast window (`www-raycast-com s01 to s02`) moves from colours to images.
- GitBook (`www-gitbook-com s00 to s01`) has four tabbed states in one sticky window.
- Tines (`www-tines-com s00 to s01`) goes from Home to Chat and Tasks to a table.

The frame never moves, so the eye stays and only the meaning changes.

**4. "Alive" is shown with the product's own words and glyphs.**
- Railway s01: "Deploying..." with a spinner, real log lines and a toast.
- Cursor s00: "Generating plan", "Thought 6s", "+52 -0".
- Mercury s06: "Uploading 2/3".
- incident.io s09: a tick list with asterisk spinners on the current steps.
- Ramp s00: the "AGENTS AT WORK TODAY" ticker with rolling digits.

**5. Short, then hold, and show the clock.**
- Stripe Tax plays in 2 to 3 s and holds. Attio's entry takes 1.5 to 2 s.
- When a scene loops, the best pages show how long it is and let you stop it: Render's segmented scrubber with pause and skip, Tines' timecode, incident.io's filling tab line, Mercury's pause ring.
- Weaker pages loop with no sign of length.

**6. The first frame is already a picture.**
- Stripe draws waiting states as content: dashed pink boxes on `#FFFAFD` with a conic sweep (`stripe-com s11`), the obfuscator bar and the ghost node.
- Render's graph is complete while its log plays.
- Plain s06 is mid-play, yet it reads: the question card is in and the agent card is dimmed with typing dots.
- Compare `vercel-com s05`, where the Backends tile is an empty white rectangle with a folded corner. Raycast's study says "several screens are mostly empty while elements animate in".

**7. Hierarchy in time.**
- One thing moves and the rest waits or dims. Ramp s08 ghosts the other tiles to 20% while the chat streams. Retool dims inactive tiles to 0.2. Linear brightens the stage only as it centres.
- Cloudflare s04 uses motion as contrast: the left "Fighting infra" half drifts and the right "Shipping" half is still.

**8. The viewer gets to play the feature.**
- Tuple's App Veil slider (`tuple-app s04`) sweeps itself once on entry, then rests at "Drag to compare" with "You see" and "Your teammate sees" pills. The privacy feature is understood by dragging. Its eyebrow even says "FIDGET TOY FOR ADHD READERS".
- Weavy's toggle reflows the workflow into an app. Loops' token editor restyles the email. Dub has "Play demo" and Warp has replay.

**9. Small physical values.**
- The Stripe Connect study notes "Animation is transform and opacity only". Across the set, moves are 8 to 24px, scales 0.8 to 1.03, blurs 2 to 8px, and curves are `cubic-bezier(.2,.8,.2,1)`-style ease-outs. Hover moves 2px.
- Nothing bounces past 1.03, nothing spins unless it is a spinner, and nothing travels across the page except a drawer or a scrubbed film.

---

## 4. Mistakes that make motion look flat, cheap, generic or AI-made

**Blank or ghost frames while waiting for a trigger.**
- Vercel s05 shows an empty Backends tile.
- Raycast s03, s08, s14 and s18 are "mostly empty while elements animate in".
- Cloudflare has bento cells "blank at capture".
- Mixpanel cards "are often blank white at the moment they enter", so "a fast scroller sees empty boxes".
- Clerk's hero is "mostly ghost text until it is scrolled to". ReadMe s11 to s14 show copy only.

Anyone who scrolls fast, prints, takes a screenshot or uses reduced motion sees a broken page.

**Washed-out states that last too long.**
- Ramp s08 holds the whole old scene at 20% opacity, so the capture "looks washed out and almost blank".
- Linear's dimmed panels are "unreadable in a still" until they brighten. Its study warns that "still frames (and reduced-motion users) see half-built states".

**Glitches mid-sequence.** Loops s01 shows "Created the" with a gap and a clipped dark bubble. Text that streams into a box that has not grown yet looks broken. Grow the container first, as Plain does with `transition: height`.

**Motion nobody notices.**
- The Linear Customer Requests toast cycle is "subtle" and "the scroll recording shows little movement".
- The Plaid dial "is subtle; little shows the product working".
- Vercel Observability: "In the first 14 seconds of the recording the frames look identical."

If you build motion, make it readable. Otherwise ship a strong still.

**Meaning that lives only on hover.** Radar's gradient borders are invisible on touch. The Stripe Tax excl/incl toggle "relies on user interaction that is not signposted". Put the point in the resting state. Hover only adds to it.

**A slow start.** The incident.io hero scene fades in under the headline after about 4.5 s. Most readers have scrolled by then. The best heroes start within about 0.5 s (Tuple's 500ms delay) and finish in 2 to 3 s.

**Long pinned tours.** Resend's dashboard tour "is long and the pinned scroll costs time". Keep a pinned scene to 3 to 5 steps, each worth about one screen of scroll.

**Controls that sit on the content.** Mercury's "pause buttons with progress rings crowd the tile corners and sit on top of content". Put the controls in the frame's chrome (Render's terminal footer, Tines' transport bar).

**Baked media that cannot change state.** Notion AI's GIFs, Superhuman's bento PNGs, Granola's bento rasters, Trigger.dev's PNG diagrams and Lemon Squeezy's frozen tooltip ("It could be interactive and is not"). Raster video is fine for a CG film (Mercury). It is wrong for UI that should type, stream or react.

**Generic, AI-made tells.** None of these appear on the top pages, so they mark a page as templated:
- Every card floats or bobs on a sine loop. Top pages drift only background art (Tines beds), never the product UI.
- Elastic or bouncy easing that overshoots more than about 3%.
- A rotating gradient border on every card. ClickUp keeps it to its dark Brain section plus a CTA and a pill. Stripe Billing puts it on one toast.
- Typewriter text on headlines and every paragraph. Top pages type prompts and stream answers inside the UI. Headlines blur in or burn in once.
- Shimmer on static titles or buttons. On top pages, shimmer marks an agent's progress line in the present tense.
- The same fade-up, same distance and same delay on every element, page-wide, with no story order.
- Counters that count from 0 every time they scroll into view. Top pages tick live from a believable value (Polar) or roll a few digits (Ramp).
- Random particles, sparkles or confetti with no meaning. Top canvases encode something, such as Plain's burst (grey dashed rays, a few green live ones) or Hex's bubbles riding graph lines.
- Loops that restart without a hold, so nothing can be read.
- Text that types or swaps faster than anyone can read it.
- Parallax on every layer at big offsets.

---

## 5. Rules for an agent

### Decide first
1. Write one sentence of what the motion proves ("the agent finds the tax line and fills it"). If you cannot, do not animate. Make a strong still with one frozen mid-action detail (a tooltip, a caret, a half-filled bar), as Hex and Lemon Squeezy do.
2. Pick one trigger per illustration. Use load for the hero. Use in-view for cards below the fold. Use pinned scroll steps only for a 3 to 5 chapter tour. Use scroll scrub only for one transformation. Use hover only for extras.
3. Choose motion by theme. On dark, move light (beams, glows, shimmer, brightening). On light, move state (fields, pills, numbers, glyph colours).

### Build the scene
4. Make the resting HTML a complete, believable frame before any script runs. Draw waiting content as ghosts: dashed boxes, grey obfuscator bars, a dimmed next card. Never leave an empty box.
5. Script the beats in the product's own order and name them in a comment (type prompt, show thinking, stream answer, show result).
6. Animate only transform, opacity and filter. Change colour only for state (a button turning indigo, a cell turning blue).
7. Use these values: rise 8 to 16px, pop from 0.8 to 0.97 to 1, blur-in from 4 to 8px, crossfade with `blur(2px)` and `scale(.985)`, hover lift 2px or `scale(1.02)`.
8. Use `cubic-bezier(.2,.8,.2,1)` for entrances and moves, `linear` for loops (shimmer, spin, marquee), and `steps(1)` for carets. Use no elastic easing. Cap overshoot at 1.03.
9. Time it: entrance children 400 to 700ms with 60 to 150ms staggers. The whole hero sequence should take 2 to 3 s and start within 0.5 s. A story scene takes 4 to 6 s. Hold the final state for at least 2.5 s before any loop restarts.
10. Type prompts at about 30 to 60ms per character with some jitter (starting value). Stream answers word by word at about 40 to 70ms per word (starting value). Let the newest word enter faint or blurred. Grow the container before the text needs the room.
11. Show "running" with the product's vocabulary: a spinner next to a present-tense status word, mono caps labels ("ANALYZING RECEIPT"), log lines, a ping on the one live item.
12. Use shimmer only on a present-tense agent status line at 12 to 16px. Set the base text at 33 to 60% ink and make the band 15 to 30% wide, sweeping every 2 to 3 s.
13. Make numbers believable. Tick small increments from a real-looking value, use tabular figures, and roll the digits (odometer) or flip them (split-flap). Do not count from zero.
14. For connectors, draw the line on, then pop the label pill, then fill the target node. Use marching dashes only to show ongoing flow, and give each leg its own colour if ownership changes.
15. Change scenes inside one fixed frame. Keep the window and swap the content with a blur crossfade or by translating nodes to new positions.
16. Move one thing at a time. Dim what is not playing to 0.2 to 0.55 opacity, or blur it 0.5 to 2px.

### Control and respect
17. For loops longer than about 6 s, show the clock: a tab underline that fills, a segmented scrubber or a pause control in the frame's chrome. Let the viewer pause, scrub or replay.
18. Start a loop only when the scene is at least 35% in view. Stop scheduling new beats when it leaves.
19. With `prefers-reduced-motion: reduce`, render the final state at once. No typing, no loops, no parallax, no scrub. Leave hover changes on.
20. Never put the meaning in hover alone. Touch screens and screenshots must still get the point.
21. Keep scroll native. Pin the stage with `position: sticky` and never take over the wheel.
22. If the user can try the feature (compare, toggle, drag, edit a token), build that instead of a video of it. Run it once by itself on entry so people see it can be used, then hand it to them.

### Check
23. Take screenshots at 0 ms, mid-sequence and at the end. Each one must read as a finished picture.
24. Watch it once at full speed and ask whether a newcomer could say what happened. If the motion is too subtle to notice, make it clearer or remove it.
25. Count the moving things on screen at once. More than two (not counting a caret or a ping) is too many.

---

## 6. Recipes

All recipes are plain HTML, CSS and JS. Durations marked "start" are starting values. Values from pages are noted. Recipes from 6.3 on use `wait`, `REDUCE` and `playWhenSeen` from 6.1, so include 6.1 first.

### 6.1 Scene runner: play when seen, hold, optional loop, reduced motion jumps to the end

```html
<script>
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
// With reduced motion every wait resolves at once, so a scene reaches its final state immediately.
const wait = ms => REDUCE ? Promise.resolve() : new Promise(r => setTimeout(r, ms));

function playWhenSeen(root, run, { loop = false, hold = 2800, threshold = 0.35 } = {}) {
  let visible = false, busy = false, done = false;
  const go = async () => {
    if (busy || !visible || (done && !loop)) return;
    busy = true;
    await run(root);
    busy = false; done = true;
    if (loop && !REDUCE) setTimeout(go, hold);   // hold the end state before restarting
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }, { threshold }).observe(root);
}
</script>
```

`run(root)` must reset the scene to its resting frame at the start, then await each beat. Example beats follow below.

### 6.2 Staggered entrance (Polar's rise; distances from the set)

```html
<style>
.js .rise { opacity: 0; }
.js .in .rise {
  opacity: 1;                                                   /* the end state, so it stays visible */
  animation: rise 700ms cubic-bezier(.2,.8,.2,1) both;          /* Polar: 700ms, 150ms base delay */
  animation-delay: calc(150ms + var(--i, 0) * 90ms);            /* stagger: start */
}
@keyframes rise { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } }
@media (prefers-reduced-motion: reduce) { .js .rise, .js .in .rise { opacity: 1; animation: none; } }
</style>
<div class="card" data-enter>
  <div class="rise" style="--i:0">Header</div>
  <div class="rise" style="--i:1">Row</div>
  <div class="rise" style="--i:2">Chart</div>
</div>
<script>
document.documentElement.classList.add('js');   // without JS, content stays visible
new IntersectionObserver((es, io) => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .3 }).observe(document.querySelector('[data-enter]'));
</script>
```

Order the `--i` values by the story (trigger, then step, then result), not by DOM order.

### 6.3 Typing with a caret

```html
<style>
.caret { display:inline-block; width:2px; height:1.1em; margin-left:1px; vertical-align:-.18em;
  background: currentColor; animation: blink 1s steps(1) infinite; }
@keyframes blink { 50% { opacity: 0; } }
/* Terminal block caret (Polar): width:.6em; background:#858585 */
</style>
<p class="prompt"><span class="t"></span><i class="caret"></i></p>
<script>
async function type(el, text, ms = 38) {            // start: 30-60ms per char
  el.textContent = '';
  for (const ch of text) { el.textContent += ch; await wait(ms + Math.random() * 40); }
}
</script>
```

### 6.4 Streaming answer, word by word (Plain's blur-in, Ramp's faint newest word)

```html
<style>
.answer .w { display:inline-block; animation: w .45s cubic-bezier(.2,.8,.2,1) both; }
@keyframes w { from { opacity:.15; filter: blur(4px); transform: translateY(2px); } }
.bubble { transition: height .3s cubic-bezier(.2,.8,.2,1); overflow: hidden; }   /* grows before text needs room */
</style>
<div class="bubble"><p class="answer"></p></div>
<script>
async function stream(el, text, ms = 55) {          // start: 40-70ms per word
  el.textContent = '';
  for (const word of text.split(' ')) {
    const s = document.createElement('span'); s.className = 'w'; s.textContent = word;
    el.append(s, ' ');                               // a text-node space between inline-blocks survives
    await wait(ms);
  }
}
</script>
```

For a transcript that scrolls as rows arrive, use Plain's pattern: an outer element with `mask: linear-gradient(transparent 0, #000 16px)`, and an inner one with `transition: transform .4s` moved up by the new row's height.

### 6.5 Log lines that append (Render)

```html
<style>
.term { background:#141414; border:1px solid #303030; border-radius:6px; font:12px/1.7 ui-monospace,monospace; color:#d6d6d6;
  box-shadow: 0 10px 30px -16px rgba(0,0,0,.5); padding:12px 0; }
.term li { list-style:none; padding:0 14px; opacity:0; }
.term li.on { animation: line .3s both; }
.term li.cur { background: rgba(238,238,238,.07); box-shadow: inset 2px 0 #6c35f5; }   /* Render's active line */
@keyframes line { from { opacity:0; transform: translateY(4px); } to { opacity:1; transform:none; } }
</style>
<ol class="term" id="log">
  <li>==> Cloning from https://github.com/acme/api</li>
  <li>==> Checking out commit 3f9a2c1 in branch main</li>
  <li>==> Using Node.js version 22.11.0</li>
  <li>==> Running build command 'npm ci && npm run build'...</li>
  <li>==> Uploading build...</li>
  <li>==> Build successful</li>
  <li>==> Your service is live</li>
</ol>
<script>
playWhenSeen(document.getElementById('log'), async root => {
  const lines = [...root.children];
  lines.forEach(l => l.classList.remove('on', 'cur'));
  for (const l of lines) {
    lines.forEach(x => x.classList.remove('cur'));
    l.classList.add('on', 'cur');
    await wait(500 + Math.random() * 500);          // Render: 7 lines in about 5 s
  }
}, { loop: true, hold: 3000 });
</script>
```

Put the scrubber (six thin segments, filled as it plays, with pause and skip icons) in the terminal footer, not over the log.

### 6.6 Shimmer status line (measured gradients)

```html
<style>
.working { background: linear-gradient(90deg, rgba(0,0,0,.38) 0 30%, rgba(36,35,30,.92) 55%, rgba(0,0,0,.38) 70% 100%)
  0 0 / 300% 100%; -webkit-background-clip:text; background-clip:text; color:transparent;
  font: 12px/15px system-ui; animation: shimmer 2s linear infinite; }                    /* Cursor values */
.dark .working { background-image: linear-gradient(90deg, rgba(255,255,255,.2) 0%, #fff 25%, rgba(255,255,255,.2) 50%);
  background-size: 200% 100%; }                                                          /* Raycast Pro values */
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .working, .dark .working { animation:none; background:none; -webkit-background-clip:border-box; background-clip:border-box; color: rgba(0,0,0,.6); }
  .dark .working { color: rgba(255,255,255,.6); } }
</style>
<span class="working">Checking Priya's calendar</span>
```

Use it only on a present-tense agent status. Stop it (remove the class) when the step completes.

### 6.7 AI-writing gradient wipe, one shot (Granola's colours)

```html
<style>
.ai-write { background: linear-gradient(90deg, #292929 0 34%, #febe29 40%, #ff91e0 45%, #cebef8 50%,
  #d2e4f8 55%, #d1e043 60%, transparent 67%) 100% 0 / 300% 100% no-repeat;
  -webkit-background-clip:text; background-clip:text; color:transparent; }
.ai-write.go { animation: wipe 1.2s ease-out forwards; }                 /* start: 1.2s */
@keyframes wipe { to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) { .ai-write { background:none; color:#292929; } }
</style>
<li class="ai-write">Confirm ICP alignment before the Q3 rollout</li>
```

Add `.go` to one bullet at a time, about 250ms apart (start value).

### 6.8 Callout pill pop with a small overshoot (Stripe Connect 0.8, 1.03, 1)

```html
<style>
.pill { display:inline-block; background:#fff; border-radius:9999px; padding:4px 12px; font:500 11px/1.4 system-ui;
  letter-spacing:.18px; color:#0a2540; box-shadow: 0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3);
  opacity:0; transform: scale(.8); }
.pill.on { animation: pop .42s cubic-bezier(.2,.8,.2,1) forwards; }
@keyframes pop { 0% { opacity:0; transform: scale(.8); } 65% { opacity:1; transform: scale(1.03); } 100% { opacity:1; transform: scale(1); } }
</style>
```

### 6.9 Connector: draw on, then march

```html
<svg width="260" height="70" viewBox="0 0 260 70" fill="none">
  <defs><mask id="reveal"><path class="draw" pathLength="1" d="M6 60 H150 Q170 60 170 40 V10 H254" stroke="#fff" stroke-width="4"/></mask></defs>
  <!-- dashed line, revealed by a solid path drawing on (Radar's masked dash) -->
  <path class="flow" mask="url(#reveal)" d="M6 60 H150 Q170 60 170 40 V10 H254" stroke="#f44bcc" stroke-width="1" stroke-dasharray="4 4"/>
  <circle cx="6" cy="60" r="4" fill="#f44bcc" stroke="#fff"/>
</svg>
<style>
.draw { stroke-dasharray: 1; stroke-dashoffset: 1; }
.on .draw { transition: stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1); stroke-dashoffset: 0; }   /* start: .8s */
.on .flow.live { animation: march 1s linear infinite; }       /* only if the flow is ongoing */
@keyframes march { to { stroke-dashoffset: -8; } }            /* one dash+gap period */
</style>
```

Sequence: add `.on` to draw the line, `await wait(800)`, pop the pill (6.8), then fill the target node.

### 6.10 Rolling digits, odometer style (Ramp)

```html
<style>
.odo { display:inline-flex; font: 500 13px/1 ui-monospace, monospace; font-variant-numeric: tabular-nums;
  background:#f4f2f0; border-radius:4px; padding:4px 6px; color:#1a1a1a; }
.odo .col { display:inline-block; height:1em; overflow:hidden; }
.odo .reel { display:flex; flex-direction:column; transition: transform .7s cubic-bezier(.2,.8,.2,1); }
.odo .reel span { height:1em; }
</style>
<span class="odo" id="spend"></span>
<script>
function odometer(el, value) {
  const chars = [...value];
  if (el.dataset.len != chars.length) {
    el.innerHTML = chars.map(c => /\d/.test(c)
      ? '<span class="col"><span class="reel">' + [...'0123456789'].map(d => '<span>' + d + '</span>').join('') + '</span></span>'
      : '<span>' + c + '</span>').join('');
    el.dataset.len = chars.length;
  }
  chars.forEach((c, i) => {
    const reel = el.children[i].querySelector('.reel');
    if (!reel) return;
    reel.style.transitionDelay = (chars.length - i) * 35 + 'ms';   // right-most digit moves first
    reel.style.transform = 'translateY(' + (-Number(c)) + 'em)';
  });
}
let v = 292564;                                   // start from a believable value, never from 0
odometer(document.getElementById('spend'), v.toLocaleString('en-US'));
if (!REDUCE) setInterval(() => { v += 1 + Math.floor(Math.random() * 9);
  odometer(document.getElementById('spend'), v.toLocaleString('en-US')); }, 1800);
</script>
```

For a live dollar tick (Polar), add a few cents every 1.5 to 3 s. Keep the change under 0.1% per tick.

### 6.11 Split-flap tile (Railway)

```html
<style>
.board { display:flex; gap:4px; perspective: 400px; }
.flap { position:relative; display:grid; place-items:center; width:38px; height:52px; border-radius:4px;
  background:#0d0c12; color:#f4f4f5; font:500 26px ui-monospace, monospace;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 1px 0 rgba(0,0,0,.6); }
.flap::after { content:''; position:absolute; left:0; right:0; top:50%; height:1px; background:rgba(0,0,0,.75); }
.flap.dim { color:#8a8a93; }                       /* labels dimmer than digits */
.flap.flip { animation: flip .16s ease-in 2 alternate; }
@keyframes flip { to { transform: rotateX(90deg); } }
</style>
<script>
function flipTo(tile, ch) {
  if (tile.textContent === ch) return;
  if (REDUCE) { tile.textContent = ch; return; }
  tile.classList.add('flip');
  tile.addEventListener('animationiteration', () => { tile.textContent = ch; }, { once: true });  // swap when edge-on
  tile.addEventListener('animationend', () => tile.classList.remove('flip'), { once: true });
}
</script>
```

Keep empty tiles around the value. They make it read as a board, not as a font.

### 6.12 Status grid that shows parallel work (Warp)

```html
<style>
.plane { display:grid; grid-template-columns: repeat(28, 1fr); }
.plane b { font: 14px/35px "Azeret Mono", ui-monospace, monospace; text-align:center; color: rgba(26,21,34,.2);
  transition: color .3s; }                          /* Warp: color .3s */
.plane b.w { color:#2a1eff; }
.plane b.q { animation: pulse 1.6s ease-in-out infinite alternate; }   /* waiting cells */
@keyframes pulse { to { opacity:.45; } }           /* Warp w-fig-pulse: 1 to .45 */
</style>
<div class="plane" id="grid"></div>
<script>
const g = document.getElementById('grid');
for (let i = 0; i < 224; i++) g.insertAdjacentHTML('beforeend', '<b>▩</b>');
const cells = [...g.children];
const set = (c, on) => { c.classList.toggle('w', on); c.textContent = on ? '■' : '▩'; };
cells.forEach(c => set(c, Math.random() < .075));          // the first frame already shows about 17 working
if (!REDUCE) setInterval(() => {                           // Warp: a few cells change about every 0.25 s
  for (let k = 0; k < 3; k++) { const c = cells[Math.random() * cells.length | 0]; set(c, !c.classList.contains('w')); }
}, 250);
</script>
```

Put a live legend under it ("224 tasks · 17 active · 1,422 PRs shipped") and keep it in sync with the grid.

### 6.13 Receding toast stack cycle (Linear Customer Requests values)

```html
<style>
.stack { position:relative; height:140px; }
.toast { position:absolute; left:50%; top:0; width:453px; max-width:calc(100% - 32px); transform-origin:50% 0; padding:16px 20px;
  background:rgb(25,26,27); border:1px solid rgb(35,37,42); border-radius:12px; color:#f7f8f8; font:500 14px/1.4 Inter, system-ui;
  box-shadow: rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px;
  transition: transform .55s cubic-bezier(.2,.8,.2,1), opacity .55s; }
.toast[data-p="in"] { transform: translate(-50%,-16px) scale(1.02); opacity:0; }
.toast[data-p="0"]  { transform: translate(-50%,0)    scale(1);    opacity:1;  z-index:5; }
.toast[data-p="1"]  { transform: translate(-50%,18px) scale(.951); opacity:.7; z-index:4; }   /* 431/453 */
.toast[data-p="2"]  { transform: translate(-50%,36px) scale(.903); opacity:.4; z-index:3; }   /* 409/453 */
.toast[data-p="3"]  { transform: translate(-50%,54px) scale(.857); opacity:.1; z-index:2; }   /* 388/453 */
.toast[data-p="4"]  { transform: translate(-50%,54px) scale(.808); opacity:0;  z-index:1; }   /* 366/453 */
</style>
<script>
const stack = [...document.querySelectorAll('.toast')];  // 5 toasts with real, different content
let order = stack.map((_, i) => i);
order.forEach((idx, k) => stack[idx].dataset.p = k);
function next() {
  const last = order.pop(); order.unshift(last);
  const t = stack[last];
  t.style.transition = 'none'; t.dataset.p = 'in'; t.offsetHeight; t.style.transition = '';
  // optionally swap t's content to the next event here
  order.forEach((idx, k) => stack[idx].dataset.p = k);
}
if (!REDUCE) setInterval(next, 3000);                    // start: about 3 s per event
</script>
```

### 6.14 Light travelling around a border (ClickUp's conic, measured stops)

```html
<style>
.beam-card { position:relative; padding:1px; border-radius:8px; overflow:hidden; background:#1a1a1a; isolation:isolate; }
.beam-card .beam { position:absolute; left:50%; top:50%; width:620px; height:620px; margin:-310px 0 0 -310px; z-index:-1;
  background: conic-gradient(#fc6d7b 0deg, #fd9a46 7deg, #f687c6 16deg, transparent 36deg 324deg,
    #0091ff 340deg, #fa24ce 352deg, #fc6d7b 360deg);
  animation: spin 6s linear infinite; }                  /* start: 6s */
.beam-card .inner { border-radius:7px; background: linear-gradient(#111 24%, #000); padding:20px; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .beam-card .beam { animation:none; } }
</style>
<div class="beam-card"><span class="beam"></span><div class="inner">…</div></div>
```

Make the square larger than the card's diagonal. Use it on one element per section. On a light page, use Stripe Billing's stops so half the ring stays hairline: `conic-gradient(#533afd 0, #f72df3 33%, #e5edf5 50%, #e5edf5 75%, #533afd)`.

### 6.15 Pointer-follow border glow (Stripe Billing, measured gradient)

```html
<style>
.gb { position:relative; border-radius:6px; background:#e5edf5; overflow:hidden; }
.gb .glow { position:absolute; width:522px; height:522px; left:var(--x,50%); top:var(--y,50%); transform:translate(-50%,-50%);
  background: radial-gradient(circle, #533afd 0%, rgba(247,45,243,.87) 30%, #ff6118 50%, transparent 70%);
  opacity:0; transition: opacity .3s; pointer-events:none; }
.gb:hover .glow { opacity:1; }
.gb .bg { position:relative; margin:1px; border-radius:5px; background:#f8fafd; }
</style>
<div class="gb"><div class="glow"></div><div class="bg">…</div></div>
<script>
document.querySelectorAll('.gb').forEach(c => c.addEventListener('pointermove', e => {
  const r = c.getBoundingClientRect();
  c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px');
}));
</script>
```

The resting state must already be complete. The glow is a bonus for mouse users.

### 6.16 Pinned chapters with blur crossfade (Railway, GitBook and Retool structure; Cal's crossfade values)

```html
<style>
.chapters { display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1.5fr); gap:48px; }
.stage { position:sticky; top:12vh; height:76vh; }
.state { position:absolute; inset:0; opacity:0; filter:blur(2px); transform:scale(.985);
  transition: opacity .5s cubic-bezier(.2,.8,.2,1), filter .5s, transform .5s; }       /* Cal: blur 2px, .985 */
.state.on { opacity:1; filter:none; transform:none; }
.steps li { min-height:70vh; padding-top:30vh; color:#8a8f98; transition: color .5s; }  /* Retool: 500ms */
.steps li.on { color:#111; }
@media (max-width:800px) { .chapters { grid-template-columns:1fr; } .stage { top:64px; height:56vh; } .steps li { min-height:60vh; } }
</style>
<section class="chapters">
  <ol class="steps"><li data-s="0" class="on">Deploy</li><li data-s="1">Network</li><li data-s="2">Scale</li></ol>
  <div class="stage"><div class="state on" data-s="0">…</div><div class="state" data-s="1">…</div><div class="state" data-s="2">…</div></div>
</section>
<script>
const steps = document.querySelectorAll('.steps li'), states = document.querySelectorAll('.state');
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  const s = e.target.dataset.s;
  steps.forEach(x => x.classList.toggle('on', x.dataset.s === s));
  states.forEach(x => x.classList.toggle('on', x.dataset.s === s));
}), { rootMargin: '-45% 0px -45% 0px' });   // a step is active while it crosses the middle band
steps.forEach(s => io.observe(s));
</script>
```

Keep it to 3 to 5 chapters. Each state is a complete frame of the same window. Only the content changes.

### 6.17 Scroll-scrubbed progress (incident.io scale, Mercury film, Weavy knob)

```html
<style>
.scrub { height: 220vh; }
.scrub .pin { position:sticky; top:0; height:100vh; display:grid; place-items:center; }
.scrub .scene { transform-origin: 0 0; transform: scale(calc(1 - var(--p, 0) * .094)); }   /* incident.io: 1 to .906 */
.scrub .knob { transform: translateX(calc(var(--p, 0) * 50px)); }                         /* Weavy: about 50px knob travel */
</style>
<section class="scrub"><div class="pin"><div class="scene">…</div></div></section>
<script>
const sec = document.querySelector('.scrub');
let ticking = false;
function update() {
  const r = sec.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -r.top / (sec.offsetHeight - innerHeight)));
  sec.style.setProperty('--p', p.toFixed(4));
  const v = sec.querySelector('video'); if (v && v.duration) v.currentTime = p * v.duration;   // Mercury
  ticking = false;
}
if (!REDUCE) addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive:true });
else sec.style.setProperty('--p', 1);
</script>
```

To scrub a video smoothly, encode it with a keyframe on every frame (for example `ffmpeg -i in.mp4 -g 1 -an out.mp4`). Feather it into the page with Mercury's two multiplied masks (section 2.9).

### 6.18 A cursor that moves, clicks and changes state (Tuple and Cal values)

```html
<style>
.cur { position:absolute; left:0; top:0; pointer-events:none; z-index:10;
  transform: translate(var(--x,0), var(--y,0)); transition: transform 1s cubic-bezier(.65,0,.35,1); }   /* start: 0.9-1.2s */
.cur svg { filter: drop-shadow(0 2px 3px rgba(0,0,0,.25)); }                                     /* Cal */
.cur .tag { margin:14px 0 0 12px; display:inline-block; padding:2px 8px; border-radius:999px; border:1px solid #fff;
  background: linear-gradient(#e06c48, #cd3e29); color:#fff; font:500 11px/1.4 system-ui;
  filter: drop-shadow(0 1px 1px rgba(0,0,0,.2)); }                                                 /* Tuple */
.cur.press svg { transform: scale(.88); transition: transform .12s; }
.share { transition: background-color .25s; } .share.done { background:#22c55e; color:#fff; }
</style>
<div class="cur" id="c"><svg width="18" height="18" viewBox="0 0 18 18"><path d="M2 1l13 7-6 1.5L6 16z" fill="#111" stroke="#fff"/></svg><span class="tag">Nia</span></div>
<script>
async function clickAt(cur, target, scene) {
  const a = scene.getBoundingClientRect(), b = target.getBoundingClientRect();
  cur.style.setProperty('--x', (b.left - a.left + b.width * .6) + 'px');
  cur.style.setProperty('--y', (b.top - a.top + b.height * .55) + 'px');
  await wait(1050);
  cur.classList.add('press'); await wait(140); cur.classList.remove('press');
  target.classList.add('done');                       // the click visibly does something
}
</script>
```

Put the cursor inside the scene element, and give the scene `position: relative`. Move it along the task's real path (field, then button, then result), never at random.

### 6.19 Compare slider that sweeps once, then hands over (Tuple)

```html
<style>
.cmp { position:relative; overflow:hidden; border-radius:12px; --s:50%; touch-action: pan-y; }
.cmp img { display:block; width:100%; }
.cmp .after { position:absolute; inset:0; clip-path: inset(0 0 0 var(--s)); }
.cmp .bar { position:absolute; top:0; bottom:0; left:var(--s); width:2px; margin-left:-1px; background:#fff; }
.cmp .bar::after { content:'<>'; position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
  width:40px; height:40px; border-radius:50%; background:#fff; display:grid; place-items:center; font:600 13px system-ui;
  box-shadow: 0 2px 8px rgba(0,0,0,.25); }
.cmp input { position:absolute; inset:0; width:100%; opacity:0; cursor:ew-resize; }
.cmp .pill { position:absolute; top:12px; padding:4px 10px; border-radius:999px; font:500 12px system-ui; color:#fff;
  background: rgba(24,24,27,.75); backdrop-filter: blur(8px); transition: opacity .3s; }        /* Tuple glass pill */
</style>
<div class="cmp" id="cmp">
  <img src="you-see.png" alt="Your screen"><img class="after" src="teammate-sees.png" alt="What your teammate sees">
  <span class="pill" style="left:12px">You see</span><span class="pill" style="right:12px">Your teammate sees</span>
  <span class="bar"></span><input type="range" min="0" max="100" value="50" aria-label="Compare">
</div>
<script>
const cmp = document.getElementById('cmp'), r = cmp.querySelector('input');
const setS = v => cmp.style.setProperty('--s', v + '%');
r.addEventListener('input', () => setS(r.value));
playWhenSeen(cmp, async () => {                      // one demo sweep, then rest at 50
  for (const v of [22, 78, 50]) await sweep(+r.value, v);
});
async function sweep(from, to, ms = 700) {
  const t0 = performance.now();
  return new Promise(res => (function f(t) {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    r.value = from + (to - from) * e; setS(r.value);
    k < 1 && !REDUCE ? requestAnimationFrame(f) : (r.value = to, setS(to), res());
  })(t0));
}
</script>
```

### 6.20 Auto-advancing tabs with a progress underline (incident.io, Granola, Plain)

```html
<style>
.tabs { display:flex; gap:24px; }
.tab { position:relative; padding:10px 0; color:#6b6b6b; background:none; border:0; font:500 14px system-ui; cursor:pointer; }
.tab.on { color:#161618; }
.tab::after { content:''; position:absolute; left:0; right:0; bottom:0; height:2px; background:#e5e1da; }
.tab i { position:absolute; left:0; bottom:0; height:2px; width:100%; background:#f25533; transform-origin:0 50%; transform:scaleX(0); z-index:1; }
.tab.on i { animation: fill var(--d, 6s) linear forwards; }
.tabs.paused .tab.on i { animation-play-state: paused; }
@keyframes fill { to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { .tab.on i { animation:none; transform:scaleX(1); } }
</style>
<div class="tabs" id="tabs">
  <button class="tab on">Scanning<i></i></button><button class="tab">Hypothesis<i></i></button><button class="tab">Agent<i></i></button>
</div>
<script>
const tabsEl = document.getElementById('tabs'), tabs = [...tabsEl.children];
function show(i) {
  tabs.forEach((t, k) => { t.classList.toggle('on', k === i); const bar = t.querySelector('i');
    bar.style.animation = 'none'; bar.offsetWidth; bar.style.animation = ''; });
  // swap the stage content for tab i here (blur crossfade, 6.16)
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => show(i));
  t.querySelector('i').addEventListener('animationend', () => { if (!REDUCE) show((i + 1) % tabs.length); });
});
new IntersectionObserver(([e]) => tabsEl.classList.toggle('paused', !e.isIntersecting)).observe(tabsEl);
</script>
```

Set `--d` per tab to the length of its scene (start: 5 to 7 s).

### 6.21 Meter fill that does not stretch its gradient (Stripe Billing)

```html
<style>
.meter { height:6px; border-radius:3px; background:#e5edf5; overflow:hidden; }
.meter .clip { height:100%; overflow:hidden; transform: translateX(calc((var(--p) - 1) * 100%));
  transition: transform .9s cubic-bezier(.2,.8,.2,1); }
.meter .fill { height:100%; background: linear-gradient(90deg, #7232f1, #fb76fa 143%, #ffcf5e 287%);
  transform: translateX(calc((1 - var(--p)) * 100%)); transition: inherit; }
</style>
<div class="meter" style="--p:0"><div class="clip"><div class="fill"></div></div></div>
<!-- set style="--p:.62" when in view -->
```

### 6.22 Gauge knob along an arc (Stripe Radar)

```html
<style>
.knob { width:12px; height:12px; border-radius:50%; background:#fff; border:2px solid #ea2261;
  offset-path: path('M10 90 A80 80 0 0 1 170 90'); offset-distance: 0%; offset-rotate: 0deg;
  transition: offset-distance 1.2s cubic-bezier(.2,.8,.2,1); }
.on .knob { offset-distance: 70%; }                 /* score 70/100 */
</style>
```

### 6.23 One live dot (Zed, Tailwind ping)

```html
<style>
.live { position:relative; width:8px; height:8px; border-radius:50%; background:#3b82f6; }
.live::before { content:''; position:absolute; inset:0; border-radius:50%; background:inherit;
  animation: ping 1s cubic-bezier(0,0,.2,1) infinite; }
@keyframes ping { 75%, 100% { transform: scale(2); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .live::before { animation:none; } }
</style>
```

Use one, on the one item that is live.

### 6.24 A full hero beat sheet (Stripe Tax shape) using the pieces above

```js
playWhenSeen(document.querySelector('#tax'), async root => {
  const $ = s => root.querySelector(s);
  // resting frame: checkout card drawn, tax value hidden under the grey obfuscator,
  // ghost node "Postcode: 99999" at 40% with a plus icon, line not drawn yet
  root.classList.remove('drawn', 'filled', 'resolved');
  await wait(400);                      // start within 0.5 s
  root.classList.add('drawn');          // 6.9: line draws from the tax row toward the node (.8s)
  await wait(800);
  $('.pill').classList.add('on');       // 6.8: "US$2.05" pops 0.8, 1.03, 1
  await wait(350);
  root.classList.add('filled');         // plus fills purple (18px circle scales in), becomes a check
  await wait(400);
  root.classList.add('resolved');       // obfuscator fades, the number appears, node goes to 100%
});                                     // about 2.4 s in total, then hold. No loop.
```

---

## 7. Quick reference: who to copy for what

| You need | Copy | Screen |
|---|---|---|
| A hero that explains a mechanism in 3 s | Stripe Tax callout, Stripe Radar form-to-checks | stripe-com-tax s00, stripe-com-radar s00 |
| Money or data moving between parties | Stripe Connect pills and marching arrows | stripe-com-connect s00, s10 |
| A deploy or build that feels live | Render log plus scrubber, Railway "Deploying..." plus toast | render-com s00, railway-com s01 |
| An agent thinking and answering | Plain word blur-in, Cursor shimmer plus "Thought 6s", incident.io step list | www-plain-com s04 to s06, cursor-com s00, incident-io s09 |
| AI-written text | Granola gradient wipe | www-granola-ai s00, s04 to s07 |
| Lots of parallel work | Warp glyph grid | www-warp-dev s00 |
| Live numbers | Ramp odometer ticker, Railway split-flap, Polar ticks | ramp-com s00, railway-com s14, polar-sh s00 |
| A feature tour | Railway or GitBook pinned window, Retool sticky list | railway-com s00 to s01, www-gitbook-com s00 to s01, retool-com s02 to s05 |
| A before and after the viewer can try | Tuple compare slider | tuple-app s04 |
| A transformation story | Ramp chaos to order, Orb static to active, Weavy toggle | ramp-com s06 to s08, www-withorb-com s02 to s03, www-weavy-ai s14 to s17 |
| A notification feed | Linear Customer Requests toast stack | linear-app-customer-requests s05 |
| Dark-section light | ClickUp beam, Raycast lit keys | clickup-com s07, www-raycast-com s19 |
| What not to do | empty waiting tile; 20% ghost scene; mid-stream glitch | vercel-com s05, ramp-com s08 (whole-scene dimming), loops-so s01 |
