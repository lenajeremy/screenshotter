# Stage, light and depth

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product illustrations in the study (59 pages) set a stage behind the product, and how they make light and depth. Built from the stage-and-light sections of every page study and the page index. The key claims were re-checked on the 2x screens (`slug sNN`).

Scores: Stripe 9. ClickUp, Hex, incident.io, Linear, Loops, Railway, Ramp, Stripe Connect, Stripe Radar, Stripe Tax, Raycast, Tines 8. Thirty pages at 7. Twelve at 6. Arc and Things 5. Amie and Linear Agents unscored.

The short version:

1. A stage is a surface with one light source. The best pages decide where the light comes from and why, then build everything else to agree with it.
2. The product is made from the page's colour, one step away from its ground, never the opposite value. On a dark page, panels are a step lighter than the page with hairline borders (Linear: #08090A page, #0F1011 panels). On a light page, a surface one step off the paper, or a white card on a grey tray one step darker than the page. On a photo, the UI takes the photo's tones. A white card on a dark page or on a photo is the loudest thing on screen; in our test a reviewer said it "sticks out like a sore thumb". Use that much contrast only for the one thing the section must be read for first, and even then in the page's own tint, not pure #fff.
3. Texture, grids and glows are near invisible. Noise at 3 to 6 percent. Dot grids at 7 percent ink. Grid lines a few RGB units above the ground. One glow per object, never one per page.
4. Shadows take their colour from the ink or the stage, fall downward through negative spread, and get stronger with importance.
5. Glass is used only where something coloured sits right behind it.
6. Stage edges dissolve into the page through masks. They do not end on a hard rectangle.

---

## 1. The patterns

Counts are pages that use the pattern in at least one illustration. A page can use several. Lists use the page names from the index.

| # | Pattern | Pages | Which | Works best |
|---|---|---|---|---|
| 1 | No stage: product on the page ground | about 29 | Light: ClickUp (hero), Loops, Campsite, Plain, Arc, Amie (hero), Vercel, Vercel Observability, Stripe Tax, Stripe Connect, Stripe Payments, Hex, Zed, Warp, Tines, Things, Tuple. Dark: Linear, Linear Customer Requests, Linear Agents, Raycast Pro, Framer, Resend, Trigger.dev, Polar, Neon, Better Stack, Retool, Raycast | Dark dev tools that make depth by dimming (Linear, Framer, Resend). Light pages only when the UI is rich and the page ground is warm or textured (Loops, Hex, Zed). Fails on plain white with a plain window (Arc, Things). |
| 2 | Tonal tray: a flat panel one step off the page | 30 | Light: Ramp, incident.io, Plain, Cal.com, Notion Calendar, Notion AI, xAI, Campsite, Stripe Radar, Stripe Billing, Dub, Tuple, Vercel Observability, Warp, Neon (mint), Mercury, GitBook, Shopify, Loops, Superhuman. Dark: Clerk, Linear, Railway, Raycast Pro, Slash, Better Stack, Framer, Trigger.dev, Polar, Tuple, Customer.io, Neon (charcoal), Mercury (navy) | Bento cells. Finance and ops tools that want calm and credible (Ramp, Plain, incident.io, Notion). The most common stage in the set. |
| 3 | Saturated flat colour field | 9 | Lemon Squeezy, Superhuman, Notion AI, Granola, incident.io, Cloudflare, Tines, Railway (chapter tints), Customer.io | Brand-led light pages with a strong colour (violet, lime, orange, teal). White UI pops by contrast alone. Needs grain or a glow to avoid looking flat. |
| 4 | Built gradient light (CSS radial, conic, blurred blobs) | 22 | Stripe, incident.io, Linear, Stripe Radar, ClickUp, Attio, Dub, Tuple, Cloudflare, Stripe Billing, Mixpanel, Clerk, Render, Resend, Raycast Pro, Vercel Observability, Things, Weavy, Shopify, Plaid, Better Stack, Railway | Payments and fintech on light (Stripe family). Warm brands (incident.io, Cloudflare). On dark, as one glow tied to one card (Radar, ClickUp, Resend). |
| 5 | Painted or raster gradient art (wave, mesh, swoosh, ribbons, streaks) | 16 | Stripe, Stripe Billing, Stripe Radar, Stripe Payments, Stripe Connect, Stripe Tax, Mixpanel, Render, Plaid, Retool, GitBook, Raycast, Raycast Pro, Resend, Campsite, Orb | A brand with its own art direction (Stripe waves, GitBook satin, Raycast ribbons). Works when the art sits behind glass or is cut by the window edge so it flows behind it. |
| 6 | Photo, painting or video as stage | 16 | Railway, Cursor, Polar, Windsurf, Granola, Customer.io, Amie, Mercury, Superhuman, Retool, Slash, Shopify, Cal.com, Weavy, Linear Agents, Notion Calendar | AI agents and productivity tools that want a calm, human mood (Cursor, Windsurf, Granola). Dev infra with a story (Railway, Polar). Needs a tint, darkening or blur so it stays below the UI. |
| 7a | Grain or noise | 15 | Hex, Zed, Notion AI, Mercury, Polar, Raycast, ClickUp, Neon, Customer.io, Slash, Orb, Shopify, Stripe, Cal.com, Granola | Warm light pages (Hex, Zed, Notion AI, Mercury). On dark pages grain lives inside renders and photos, not on the page. |
| 7b | Dot grid | 18 | Stripe, Hex, Loops, Ramp, Stripe Connect, Stripe Radar, Raycast, Attio, Clerk, Dub, Warp, Mixpanel, Shopify, Cloudflare, Better Stack, Zed, Railway, Orb | Node graphs and workflow canvases. It says "this is a canvas you build on". |
| 7c | Line grid or blueprint | 15 | Stripe Radar, Raycast, ReadMe, Render, Dub, Vercel, Weavy, Shopify, Tuple, ClickUp, Mixpanel, Neon, Attio, Trigger.dev, Cloudflare | Developer and infra pages. Technical-drawing mood. |
| 7d | Concentric rings | 8 | Stripe Connect, Tuple, Campsite, Vercel, Mercury, Trigger.dev, Clerk, Retool | A hub, event or source that radiates (an event node, a phone, a heart). |
| 7e | Hatching | 4 | Polar, Trigger.dev, Neon, Zed | Print-like fills for time and work on flat dark or paper pages. |
| 8 | Glass (backdrop blur) on a window or frame | 14 | Stripe, Stripe Billing, Stripe Radar, Mixpanel, Raycast, Raycast Pro, Hex, Attio, Tines, GitBook, Superhuman, Arc, Retool, Orb | Only over colour: gradients, flowers, ribbons, sky. Plus small glass chips, pills or bars on 9 more pages (Cal.com, Clerk, Campsite, Ramp, Mercury, Tuple, Shopify, ClickUp, Linear). |
| 9 | Double frame (a shell around the window) | 16 | Stripe, Stripe Billing, Stripe Radar, Mixpanel, Hex, Loops, Dub, Cal.com, Warp, Polar, Raycast, incident.io, Stripe Payments, Retool, Granola, Tines | Everywhere. It reads as a device or a glass pane and gives a second edge for light to catch. |
| 10a | Two-layer shadow with negative spread | 16 | Stripe, Stripe Connect, Stripe Tax, Stripe Payments, Loops, Windsurf, Mixpanel, Render, incident.io, Polar, Tuple, Granola, Warp, Zed, Stripe Radar, Stripe Billing | Light pages with floating cards. The shadow falls below only, no grey halo on the sides. |
| 10b | Many-layer low-alpha shadow ladder | 8 | Attio, Clerk, ReadMe, Campsite, Notion AI, Notion Calendar, Plaid, Superhuman | Quiet light UIs where cards must lift a little but never look heavy. |
| 10c | Heavy black stack for dark windows | 5 | Raycast, Raycast Pro, Polar, Retool, Framer | Dark pages with one floating window. |
| 10d | Ring only, no drop shadow | 13 | Linear, Neon, Plain, Cal.com, Vercel, Ramp, Framer, Trigger.dev, Warp, Resend, Tines, Weavy, Slash | Flat, honest UIs where depth comes from tone steps and dimming. |
| 10e | Shadow tinted from ink, brand or page colour | 15 | Stripe, Stripe Radar, Hex, incident.io, Loops, Clerk, Cal.com, Zed, Superhuman, Cloudflare, Mixpanel, Warp, Railway, Linear Customer Requests, Vercel | Light pages with a warm or coloured ground. Most score-8 light pages tint (the Stripe family, Hex, incident.io, Loops); the rest use almost no shadow (Ramp, Tines, Linear). |
| 11a | Inset top highlight (a 0.5 to 1.7px light line) | 15 | Raycast, Raycast Pro, Clerk, Cal.com, Loops, Mixpanel, Arc, ClickUp, Slash, Resend, Linear Agents, Railway, Cloudflare, Better Stack, Zed | Glass and dark cards. It is the cheapest way to say "lit from above". |
| 11b | Top spotlight inside dark cards | 5 | Resend, Clerk, Raycast Pro, Linear, Raycast | Dark bentos. Each card looks lit from above. |
| 11c | Light that travels along a border | 10 | ClickUp, Stripe Radar, Stripe Billing, Framer, Linear, Attio, Trigger.dev, Tines, Plaid, Superhuman | One element that is "live" or selected. |
| 12a | Blurred colour disc or blob behind an object | 18 | Stripe, incident.io, Stripe Radar, ClickUp, Stripe Billing, Cloudflare, Clerk, Mixpanel, Dub, Tines, Resend, Shopify, Vercel, Raycast, Plaid, Better Stack, Retool, Render | Behind one card, tight, or barely visible. |
| 12b | Glow that carries meaning (a status light) | 7 | Resend, ClickUp, Railway, Raycast, Mercury, Trigger.dev, Better Stack | The strongest use of glow in the set. |
| 13 | Stage edge dissolved into the page | 15 | incident.io, Railway, Slash, Mercury, Retool, Attio, Warp, Stripe, Render, Dub, Weavy, Cloudflare, Clerk, Orb, Ramp | Hero stages and full-bleed photos. |

### 1.1 No stage

The product window sits on the page colour. Depth comes from the window's own ring and shadow, from tone steps inside the UI, and on dark pages from dimming the layers behind.

- On dark pages this is the house style of Linear and its sub-pages, Framer, Resend, Raycast Pro and Trigger.dev. They do not add glows to compensate. They dim. Linear shows the bright chat card at full value over a board at 30 to 60 percent (linear-app s04). Linear Customer Requests steps a toast stack 1, .7, .4, .1, 0 (s05).
- On light pages it works when the ground itself has character: warm paper with noise (Hex, Zed), a warm near-white gradient `linear-gradient(rgb(253,253,252), rgb(249,249,248))` (Loops), lavender figure frames (Warp).
- It fails on plain white with a plain window. Arc's Dia window (arc-net s05) is a glass window on a white page, so the glass shows nothing and the window reads only by its border. Things (culturedcode-com-things s02) puts four devices on near-white with one soft shadow each. Both are the lowest scores in the set.

### 1.2 Tonal tray

A flat panel one small step off the page colour, usually with a 1px border of the same family and 8 to 28px radius. White UI sits on it. No gradient, often no shadow.

- Light trays are warm greys: Ramp `lab(95.6 0.43 1.2)` with `1px rgba(33,33,33,.1)` and 12px radius, Plain `#f5f4f2`, Notion `#F6F5F4` with a 2px border of the same colour, xAI `rgb(250,248,246)`, incident.io `#F1EBE2` under `#F8F5F0` cards, Mercury `#EEECE7` on a `#F6F5F2` page. Or a cool tint: Cal.com uses navy at 4.5 percent (`oklab(0.265 -0.01 -0.078 / 0.045)`, about `#f3f4f7`), Stripe uses `#F8FAFD` with `1px #E5EDF5`.
- Dark trays are a few percent lighter than the page: Clerk `rgb(33,33,38)` on `#131316`, Better Stack `#0F101A` on `#0B0C14`, Polar `rgb(17,17,17)` on `#090909`, Linear `rgb(15,16,17)` on `#08090A`. Raycast Pro and Slash add a faint diagonal gradient so one corner is lit: `linear-gradient(137deg, #111214, #0c0d0f)` and `linear-gradient(201deg, #121317 14%, #0b0c0e)`.
- The tray is the stage of choice for bentos. It lets the page carry many illustrations without each one shouting.

### 1.3 Saturated flat field

A single strong colour, edge to edge, with the UI in white.

- Lemon Squeezy (`#5423E7` violet, then pink, mint, cyan blocks), Superhuman (`rgb(66,29,36)` plum, `rgb(12,66,67)` teal, `rgb(222,219,213)` stone), Granola (lime `#b2c248` family), Notion AI (teal about `#8ACFCF`, yellow, salmon, peach), incident.io and Cloudflare (orange `#F25533`, `rgb(255,94,31)`).
- The better ones add one more thing. Notion AI bakes paper grain into the field (www-notion-com-product-ai s04). Cloudflare raises a cream sunrise out of the bottom through a masked video and a 64px blurred circle (www-cloudflare-com s00). incident.io stacks a radial orange pour and peach light (incident-io s01).
- Lemon Squeezy keeps the field fully flat and lets a baked device shadow do everything (www-lemonsqueezy-com s00). It is clean but looks like an ad, and scores 6.

### 1.4 Built gradient light

Light built in CSS from radial gradients, conic gradients and blurred discs. This is where the top pages live.

- Stripe stacks four blurred blobs into a sunrise (white, yellow, pink, indigo) behind the Billing card, and floats 550 to 750px gradient discs at 50 percent under the Payments bento (stripe-com s01).
- incident.io builds its whole desktop wallpaper: a cream base, an orange radial rising from below, a peach radial pouring from above, five 50px-blurred amber discs drifting behind (incident-io s01).
- Linear lights the floor under its dark hero window: the page black slides to cool grey `#D0D6E0` behind the window's lower half (linear-app s00, s01).
- Stripe Radar puts one 353x463 indigo-pink glow, blurred 200px at 50 percent, behind one white card on a navy grid (stripe-com-radar s00).
- Attio washes the space behind its window with a pale blue radial at 40 percent and clears the headline area with a white radial on top (attio-com s00).

### 1.5 Painted or raster gradient art

The same idea as 1.4 but as an image: Stripe's waves and swooshes, Mixpanel's mesh tiles, GitBook's satin ribbons, Raycast's red ribbons, Resend's light streaks, Render's painted lilac-to-indigo mat, Campsite's ink splashes.

- It works when the window cuts the art so it seems to flow behind (Stripe Billing hero, GitBook hero) or when glass lets it show through (Stripe s01, Raycast s02).
- Campsite only lets two saturated ink splashes show at the sides of the window, `filter: saturate(2)`, so a white page gets one burst of energy (www-campsite-com s00).

### 1.6 Photo, painting or video stage

- Railway's anime-style painted dusk sky with a bullet train, under `linear-gradient(rgba(0,0,0,.3), rgba(0,0,0,.05))` (railway-com s00, s01).
- Cursor's muted public-domain landscape paintings in a 4px-radius box, tinted `rgba(38,37,30,.05)` over `#f2f1ed` (cursor-com s00). Each section gets a different painting; the cloud section gets a washed grey-blue one (s03).
- Polar's one grey sand-dune photo with film grain, reused behind every window (polar-sh s00, s06, s09).
- Windsurf's pale blurred sky and cloud photos, one greyscale leaves photo for variety (windsurf-com s00).
- Granola's sea and mountain photos with a riso halftone print and a lime plate (www-granola-ai s00).
- Superhuman's portrait video under a four-stop violet tint (superhuman-com s00). Retool's hero video under `rgba(0,0,0,.45)` plus two corner radials. Mercury's scroll-scrubbed film of a desk in misty hills.
- Weaker: Customer.io puts a full-strength lifestyle room photo behind a screenshot that fills it, then slices the photo with a logo strip (customer-io s01). Amie drops the stock macOS Sonoma wallpaper behind a window (amie-so s10).

### 1.7 Texture

- **Grain.** Hex lays a noise image over the whole page at opacity .06 (hex-tech s02, clearly visible at 2x as paper tooth). Zed uses a fixed noise image at .03. Mercury and Notion AI bake grain into tile fills. Neon uses a stipple noise mask and a 5 percent scan band. On dark pages grain lives inside the art: Raycast's ribbons, Polar's dune photo, Slash's card noise.
- **Dot grid.** The canvas pattern for node graphs: Loops, Attio, Stripe Connect, Shopify, Hex. Always faint and usually masked so it fades at the edges.
- **Line grid.** Blueprint and graph paper for developer pages: Radar's navy grid barely above the ground, Render's graph paper masked to a pool at the bottom, ReadMe's 56px blueprint with square handles at crossings, Raycast's hairline cells, Vercel's white grid on a blue slab.
- **Rings.** Tuple's six radar rings 400 to 1150px fading .06 to .01 behind an event node (tuple-app s07). Stripe Connect's thin grey circles about 100px apart centred on the phone.
- **Hatching.** Polar and Trigger.dev fill charts with diagonal hatch instead of gradients, which keeps a dark page print-like.

### 1.8 Glass

Glass is backdrop blur plus a translucent fill. Every strong use has colour right behind it:

- Stripe's frosted browser frame `rgba(248,250,253,.45)` blur 12px over the orange-pink wash (stripe-com s01, the wash visibly tints the frame top).
- Tines' 3B window blur 16px saturate 1.3 over a bed of flowers placed behind its top edge.
- Raycast's outer glass frame over the dimmed, blurred hero ribbons (www-raycast-com s02).
- Superhuman's cards over a dusk sky portrait, with a 210deg white sheen in the top corner.
- Mixpanel's 4px frosted rim over a saturated violet mesh (mixpanel-com s04).

Weak use: Arc's window glass `rgba(245,245,245,.84)` over a white page (arc-net s05). Nothing shows through.

### 1.9 Double frame

A shell, then the window. It gives the illustration a device-like weight and a second edge to catch light. Stripe (frosted rim around a white page), Mixpanel (`rgba(250,250,250,.5)` 16px radius, 4px padding, white 12px inner), Hex (10px glass outer around a 6px white window), Loops (`#F1F0EF` shell with `inset 0 0 0 1px #DAD9D6`), Dub (20px outer border, 13px gap, 12px inner, plus two copies 24px lower), Cal.com (22px article, 8px gap, 18px grey screen), Warp (lavender figure frame, 16px gutter, white well), Retool (a 24px-radius ring 10px outside the prompt box), Granola (an 8px halo ring `0 0 0 8px rgba(71,67,42,.05)`).

### 1.10 to 1.13 Shadows, highlights, glows, edges

Covered with values in section 2. The pattern-level points:

- Shadows on the best light pages are tinted and negative-spread. On the best dark pages there are either no shadows (Linear, Framer, Neon) or a heavy black stack on the one floating window (Raycast).
- Highlights are almost always a thin inset line at the top edge, never a gloss gradient.
- The best glows are status lights: Resend's green glow behind "98%" Deliverability (resend-com s07), ClickUp's halo that spills only from under the Memory card (clickup-com s08), Railway's blue glow that lifts the tab bar (railway-com s01), Raycast's red bloom on the lit Command key, Mercury's glowing white bar for "20x the coverage" (mercury-com s12).
- Stage edges fade: incident.io masks its wallpaper, Railway melts the painting into a logo strip with a 300px gradient, Slash and Retool fade video into the page, Mercury multiplies two masks so the hero film has no edge at all.

### Light pages vs dark pages

| | Light pages | Dark pages |
|---|---|---|
| Ground | Warm off-white or paper (Hex, Zed, Loops, Cursor `rgb(247,247,244)`, incident.io), cool blue-grey (Stripe `#f6f9fc`), or `#fafafa` (Vercel, Dub, Amie) | Near-black with a hint of hue: `#08090A` Linear, `rgb(4,4,6)` Slash, `#0B0C14` Better Stack, `#121317` Trigger.dev, navy `#0D1738` Stripe, `rgb(27,33,50)` Railway |
| Depth | Tray step, tinted negative-spread shadow, double frame | Value ladder (Framer `#000` / `#111` / `#171717` / `#1F1F1F`), hairline rings at 5 to 14 percent white, dimming of back layers |
| Light | Gradient washes, photos, paintings, colour fields | One top spotlight per card, one coloured glow per mock, lit floors |
| Texture | Grain at .03 to .06, faint dot grids | Line grids a few units above the ground, dot grids at low opacity with masks |
| Glass | Over gradients and photos | Over dimmed hero art, with `plus-lighter` pills |

### By product type

- **Payments and fintech:** Stripe's family uses one warm gradient world (orange, pink, violet, indigo) on light and navy with dot grids on dark. Ramp uses a warm grey tray and almost no shadow. Mercury uses rendered light objects on flat tiles. Polar uses one photo. All keep one look across the page.
- **Dev tools and infra:** dark ground, line or dot grids, hairlines, dimming (Linear, Raycast, Resend, Trigger.dev, Framer, Neon). Railway and Polar add a painted or photographic stage to give a cold product some warmth.
- **AI agents and productivity:** paintings and photos (Cursor, Windsurf, Granola, Amie, Superhuman) or flat warm fields (Notion AI, Plain). The mood is calm and human, so the stage is soft and the light is daylight.
- **Incident, security, ops:** warm brand wallpapers (incident.io), navy grids with one glow (Radar), light objects (Mercury's security trio).

---

## 2. The techniques, with real values

### 2.1 Grounds and trays

| Page | Value |
|---|---|
| Loops page | `linear-gradient(rgb(253,253,252) 0%, rgb(249,249,248) 100%)` |
| Cursor page / stage | page `rgb(247,247,244)`, stage `rgb(242,241,237)` tinted `rgba(38,37,30,.05)` |
| Ramp tray | `lab(95.604 0.426 1.204)`, `1px solid rgba(33,33,33,.1)`, radius 12px, `overflow:hidden`, no shadow |
| incident.io | card `#F8F5F0`, stage `#F1EBE2`, panel radius 8px |
| Plain | `#f5f4f2` stage, cards ringed `0 0 0 1.62px #e8e6e1`, radius 16px |
| Notion | `#F6F5F4` tile, 2px border same colour, radius 12px |
| Cal.com | `oklab(0.265 -0.01 -0.078 / 0.045)` panel, radius 28px, `inset 0 0 0 1px rgba(15,35,75,.05)` |
| Stripe cells | `#F8FAFD`, `1px #E5EDF5`, radius 6px |
| Neon light stack | stage `#d4e4dc` > panel `#e4efea` > node `#cae6dc` |
| Linear dark | page `#08090A`, frame `#101112`, panel `rgb(15,16,17)` with `inset 0 0 0 1px rgb(35,37,42)` |
| Framer ladder | `#000` > `#111` > `#171717` > `#1F1F1F`, radii 25px card / 15px inner |
| Polar | page `#090909`, shell `rgb(9,9,9)`, panel `rgb(17,17,17)`, border `rgb(24,24,24)` |
| Clerk dark | section `#131316`, cards `rgb(33,33,38)` radius 16px |
| Raycast Pro card | `linear-gradient(137deg, rgb(17,18,20) 4.87%, rgb(12,13,15) 75.88%)`, `1px rgba(255,255,255,.06)`, `inset 0 1px 0 rgba(255,255,255,.1)` |
| Slash tile | `linear-gradient(201deg, #121317 13.96%, #0b0c0e)`, radius 10px, no shadow |

### 2.2 Gradient fields

**Stripe sunrise from four blobs** (stripe-com s01, Billing card). Each blob: `border-radius:100%; filter:blur(10px); opacity:.85; transform:scale(2)`.
- indigo `radial-gradient(50% 50%, rgba(83,58,253,.8) 62.5%, transparent)`
- pink `radial-gradient(50% 50%, rgba(243,99,243,.8) 53.85%, transparent)`
- yellow `radial-gradient(50% 50%, rgb(255,207,94) 41.35%, transparent)`
- top layer `linear-gradient(#fff 41.35%, transparent)` with `blur(15px)`

**Stripe disc glow behind cards:** 550 to 750px, `radial-gradient(circle, rgb(127,125,252), rgb(244,75,204) 33%, rgb(229,237,245) 66%)`, opacity .5, moved on hover by `transition: transform`.

**incident.io wallpaper** (incident-io s01), box 1305x788, radius 24px:
- base `#F1EBE2`
- `radial-gradient(92% 74% at 40% 104%, #F25533 0, #F25533 44%, rgba(242,85,51,.55) 78%, transparent 104%)` (orange rising from below)
- `radial-gradient(100% 106% at 50% -10%, rgba(254,228,209,.99), rgba(254,228,209,.7) 47%, transparent 80%)` (peach pouring from above)
- five discs `radial-gradient(circle, rgba(245,205,140,.9), transparent 70%)`, `blur(50px)`, opacity .25 to .73, 730 to 1175px wide, drifting by small translates
- a tint under the window cluster: `radial-gradient(98.5% 85% at 46% 18.7%, rgba(241,205,152,.3) 10%, rgba(242,85,51,.4) 70%, #F25533)`, `blur(35px)`, `mix-blend-mode: multiply`, opacity .3

**Linear lit floor** (linear-app s00, s01), 1416x768, radius 6px:
- `linear-gradient(rgb(8,9,10) 10%, rgb(208,214,224) 100%)`
- overlay `radial-gradient(52.53% 57.5% at 50% 100%, rgba(8,9,10,0) 0%, rgba(8,9,10,.5) 100%)`
- corner sheen 400x400 `radial-gradient(50% 50%, rgba(255,255,255,.04) 0%, rgba(255,255,255,0) 90%)`

**Attio wash** (attio-com s00): `radial-gradient(90% 80% at 50% 100%, rgb(230,236,255) 0%, rgb(188,203,255) 45%, rgb(134,160,238) 100%)` at opacity .4 over white, a white radial `radial-gradient(70% 106% at 50% 0, white 32%, transparent 64%)` over the top so the headline sits on clean white, and a fine line texture `repeating-linear-gradient(90deg, rgba(255,255,255,.78) 0 1px, transparent 1px 8px)` at .4. In the screen the blue is so faint it reads as cool air, not colour.

**Mixpanel ribbed glass** (mixpanel-com s00): 130px columns each `linear-gradient(-90deg, rgba(255,255,255,.3) 0%, rgba(0,0,0,0) 79.5%)` over a violet-pink-peach glow, all under `backdrop-filter: blur(60px)`. Light looks like it passes through fluted glass.

**Dub atmosphere:** `conic-gradient(from -80deg, red, #eab308 99deg, #5cff80 162deg, #00fff9 216deg, #3a8bfd 288deg, #855afc)` blurred 200px, `mix-blend-mode: overlay`, opacity .08. A rainbow you only feel. A tighter copy at blur 50px, opacity .8, masked `radial-gradient(at 50% 30%, transparent 30%, black)` rings the funnel.

**Tuple halo:** `radial-gradient(closest-corner, rgb(237,239,242) 0%, rgba(0,0,0,0) 50%)` on a 3000x1200 element. On white it is barely a shade.

**Cloudflare sunrise:** flat `rgb(255,94,31)` card radius 16px, a 1139x1152 circle at 30 percent of the accent with `blur(64px)` behind the text, and a video plus poster at the bottom with a five-layer mask so a cream glow rises out of the base (www-cloudflare-com s00).

**Render corner glow:** `radial-gradient(40% 70% at 92% 100%, rgb(108 53 245 / .16), transparent)` behind a chart.

**Retool video darkening:** `rgba(0,0,0,.45)` plus `radial-gradient(at 0% 100%, rgb(45 76 113 / .75), transparent 55%)` and `radial-gradient(at 100% 100%, rgb(121 51 37 / .65), transparent 50%)`, with the top 549px fading from `rgb(21,21,21)`.

**Superhuman video tint:** `linear-gradient(to left bottom, rgba(168,164,216,.5), rgba(107,165,232,.5), rgba(176,112,192,.6), rgba(144,136,208,.5)), linear-gradient(rgb(124,154,211), rgb(49,70,130))`.

**Weavy plate that dissolves into the page:** `linear-gradient(rgba(249,249,244,0), rgb(243,243,238) 40%, rgb(227,227,231) 77%, rgb(200,215,204))`, radius 10px, no border or shadow.

### 2.3 Glows

| Page | Recipe | Job |
|---|---|---|
| Stripe Radar hero | 353x463 `radial-gradient(104.7% 105% at 57% -4.5%, rgba(83,58,253,.78), rgba(244,75,204,.78) 48%, rgba(83,58,253,.78))`, `filter: blur(200px)`, opacity .5 | Lifts the one white card off the navy grid without a shadow |
| ClickUp halo | `conic-gradient(from -39deg, #0091ff 0, #fa24ce 135deg, #fc6d7b 187deg, #fd9a46 210deg, #f687c6 234deg, #4fb9fa 342deg)`, blur 42.9px on a 204x40 strip, blur 28px on a 40px disc, blur 19px at .6 | Placed under the card so only a coloured rim spills out |
| ClickUp icon light | 32px `conic-gradient(from 90deg, #0091ff, #ff02f0 37%, #ed5f00 52%, #b38cff 75%)`, `blur(5.85px)` behind the Home icon | The only chroma in a flat hero, pulls the eye to Brain |
| Stripe Billing | 556px `rgb(255,151,68)` circle, `blur(30px)`, `translate(100px,-100px)` | Brand-colour glow behind an invoice |
| Clerk pill | 80x24 `linear-gradient(to right, #6c47ff 25%, #5de3ff 75%)`, `blur(8px)`, opacity .25, under the pill | A tiny accent light, not a halo |
| Resend status | large blurred green radial behind "98%" | A status light, not decoration |
| Resend preview | `radial-gradient(100% 50% at 50% 0, rgba(0,163,255,.13), transparent 50%)` | The one coloured light on the email preview |
| Railway tab bar | `0 -12px 127px rgba(65,78,166,.1), 0 -4.4px 46px rgba(65,78,166,.07), 0 -2px 22px rgba(65,78,166,.06), 0 -1px 11px rgba(65,78,166,.04), 0 -.4px 4.4px rgba(65,78,166,.03)` | Five-layer glow cast upward, so the bar hovers over the window |
| Railway CTA | button `radial-gradient(73% 138% at 50% 0%, rgb(170,10,170) 50%, rgb(109,29,189) 75%, rgb(56,29,189))`, glow `0 0 6px rgba(180,40,180,.25), 0 0 16px rgba(102,43,223,.25)` | A lit button |
| Cloudflare card halo | `0 4px 60px rgba(255,80,10,.06), 0 2px 12px rgba(0,0,0,.03)`; prompt box `0 4px 100px rgba(255,80,10,.1)` | White cards separate from a white page with no grey |
| Plaid panel (weak) | `rgba(139,139,249,.7) 0 0 70px` on a navy panel, plus a 150px cyan halo under code | Glow as decoration; see section 4 |

### 2.4 Photo, painting and video treatments

| Page | Treatment |
|---|---|
| Railway | 1400x1700 painted sky, overlay `linear-gradient(rgba(0,0,0,.3), rgba(0,0,0,.05))` (darker at the top where the serif headline sits), stage radius 16px, `inset 0 0 0 1.5px rgba(255,255,255,.2)`, bottom fade `linear-gradient(to top, rgb(49,60,60), rgba(40,52,52,0))` 300px into a teal-grey logo strip |
| Cursor | 1300x720 media box, radius 4px, `object-fit: cover`, painting image larger than its box (924x715 in 840x650) so it bleeds; muted paintings so they recede; one painting per section |
| Polar | 924x537 panel, `1px rgb(24,24,24)`, radius 7.6px, window inset about 49px all round and cropped by the stage; the photo darkens at its edges like a vignette |
| Windsurf | 1248x675 photo, window inset 35px left and right, 50px from the top, bleeding off the bottom; half tiles 607x455 with the window inset 48px from the left; feature tiles inset 16px (`inset-x-4 top-4`) with radius `12px 0 0 0` |
| Granola | note card inset 24 to 40px on a full-bleed photo, action card overlapping its bottom edge |
| Slash | `linear-gradient(to top, rgb(4,4,6), rgba(4,4,6,.2), rgba(0,0,0,0))` over the hero video, `object-position: 80% center` so the subject sits right of the text |
| Mercury | two multiplied linear masks (vertical 10%/14% and 86%/90%, horizontal 22 to 29 percent in), so the film melts into the navy page |
| Clerk portraits | `radial-gradient(241% 160% at 49% -9.5%, rgba(108,71,255,.3), rgba(255,249,99,.24) 41%, rgba(56,218,253,.18) 62%, transparent 92%)` with `mix-blend-mode: luminosity` at .7, so mixed photos read as one set |
| Cal.com | a grayscale out-of-focus room photo turned into a halftone dither, with a frosted menu bar over it |

### 2.5 Textures

| Texture | Page | Value |
|---|---|---|
| Paper noise | Hex | `background-image: url(light-bkg-noise.webp)` over the page wrapper, opacity .06 |
| Paper noise | Zed | fixed `noise.webp`, opacity .03, `z-index:-1`, 1440x900 |
| Dot grid on navy | Stripe s13 | 10px SVG tile with a 2px `#30437F` square, opacity .46, `mask-image: linear-gradient(transparent, #737373 50%, transparent)` |
| Dot grid on near-white | Warp | `radial-gradient(circle at 1px 1px, rgba(26,21,34,.07) 1px, transparent 0)`, masked `linear-gradient(#000 0, #000 60vh, transparent 200vh)`, plus `linear-gradient(#fff 0, transparent 420px)` over the top of the hero |
| Dot grid canvas | Loops | `radial-gradient(#E9E8E6 .85px, transparent .85px)` |
| Dot grid canvas | Stripe Connect | `radial-gradient(rgba(203,214,224,.35) 18.75%, rgba(0,0,0,0) 0)` |
| Dot grid as mask | Hex | `mask: radial-gradient(#fff, #fff 1px, transparent 1px, transparent)` on a 588x256 area |
| Dot pitch | Dub 12px, Shopify 16px, Ramp about 28px | |
| Line grid on navy | Stripe Radar | `linear-gradient(rgb(24,38,89) 1px, transparent 1px), linear-gradient(to right, rgb(24,38,89) 1px, transparent 1px)` on about `#0A0F3C`, cells about 40px |
| Graph paper pool | Render | `linear-gradient(to right, rgb(13 13 13/.08) 1px, transparent 1px)` plus a vertical twin, masked `radial-gradient(54% 330px at 50% 100%, #000 0%, rgb(0 0 0/.7) 38%, rgb(0 0 0/.25) ...)` |
| Hairline grid fade | Dub | 60x60 cells, 1px lines, `mask: linear-gradient(90deg, transparent, black 70%, transparent)` |
| Blue grid slab | Vercel | `1px rgba(255,255,255,.16)` lines over `linear-gradient(#52aeff, #0072f5 160%)` |
| Vertical line texture | Attio | `repeating-linear-gradient(to right, rgba(255,255,255,.035) 0 1px, transparent 1px 8px)` on near-black |
| Radar rings | Tuple | circles 400, 550, 700, 850, 1000, 1150px, `1px solid rgba(255,255,255,x)` with x .06, .05, .04, .03, .02, .01 |
| Cross pattern | Trigger.dev | 64px "+" pattern, masked `linear-gradient(90deg, rgba(18,19,23,0), rgb(18,19,23) 25%, rgb(18,19,23) 75%, rgba(18,19,23,0))` so it shows only at the ends |
| Vignette melt | Tuple | `radial-gradient(closest-side, rgba(39,39,42,0) 75%, rgb(39,39,42) 100%)` over dark windows and grids |

### 2.6 Glass

| Page | Recipe |
|---|---|
| Stripe frosted frame | `background: rgba(248,250,253,.45); backdrop-filter: blur(12px); border-radius: 6px; box-shadow: rgba(23,23,23,.08) 0 15px 35px`; inner page `#fff`, radius 6px, `rgba(23,23,23,.06) 0 3px 6px`; rim about 6px; chrome row with three grey dots and a URL pill in the frosted part |
| Mixpanel rim | outer `rgba(250,250,250,.5)` radius 16px, 4px padding, inner white radius 12px; `inset 2px 2px 2px #fff, inset -2px -2px 4px rgba(0,0,0,.05), inset 0 0 0 .5px rgba(255,255,255,.2), 0 8px 40px rgba(0,0,0,.1)` |
| Hex glass frame | `linear-gradient(rgba(254,249,249,.55), rgba(242,241,243,.5))`, 10px outer radius around a 6px white window |
| Attio window | fill at 80 percent alpha, `backdrop-filter: blur(12px)`, radius 16px |
| Tines window | radius 21.8px, `backdrop-filter: blur(16px) saturate(1.3)` over flowers placed behind |
| Superhuman card | `backdrop-filter: blur(12px)`, `linear-gradient(210deg, rgba(255,255,255,.15) 0, transparent 30%)` over `linear-gradient(rgba(40,22,71,.3), rgba(40,22,71,.2))`, radius 16px (24px pills), no drop shadow |
| Raycast outer frame | `rgba(0,0,0,.44)` plus `radial-gradient(85.77% 49.97% at 51% 5.12%, rgba(255,150,150,.11), rgba(222,226,255,.08) 45.83%, rgba(241,242,255,.02))`, `1px rgba(255,255,255,.08)`, radius 19px, `backdrop-filter: blur(2px)`, `box-shadow: rgba(255,255,255,.03) 0 0 40px 20px, inset 0 .5px 0 rgba(255,255,255,.3)`; a separate backdrop layer with `blur(20px)` spills a halo past the frame |
| Raycast glass pill | `linear-gradient(rgba(255,255,255,.15), rgba(255,255,255,.12) 20%, rgba(255,255,255,.12) 80%, rgba(255,255,255,.15))`, `backdrop-filter: blur(24px) saturate(1.5)`, `mix-blend-mode: plus-lighter`, `0 0 0 .5px rgba(0,0,0,.25)`, radius 18px |
| Cal.com menu bar | `rgba(255,255,255,.52)`, `backdrop-filter: blur(30px) saturate(1.8)`, inset bottom line |
| GitBook rim | `rgba(28,25,23,.06)`, radius 16px, `0 4px 12px rgba(0,0,0,.15)`, `blur(5px)` |
| ClickUp icon pill (dark) | `rgba(226,232,255,.04)`, `1px rgba(226,232,255,.1)`, `blur(5px)`, 40px circle |
| Ramp pill on video | `rgba(33,33,33,.2)`, `1px rgba(255,255,255,.2)`, `blur(12px)` |
| Mercury pause button | `rgba(175,178,206,.2)`, `1px rgba(175,178,206,.36)`, `blur(20px)`, full radius |

### 2.7 Shadow stacks

**Two-layer, negative spread (the Stripe family):**
- Stripe: `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)`
- Stripe Tax elevation scale: small `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)`; node `0 6px 12px -2px rgba(50,50,93,.25), 0 3px 7px -3px rgba(0,0,0,.3)`; medium `0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3)`; XL `0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)`
- Stripe Connect phone: `0 44px 89px -18px rgba(50,50,93,.25), 0 26px 54px -26px rgba(0,0,0,.3), inset 0 -2px 4px rgba(10,37,64,.35)` (the inset is the rim's thickness)
- Stripe Connect active card: a second layer `0 60px 100px rgba(50,50,93,.15)` fades in, card scales to 1.018
- Stripe Radar floating: `0 15px 40px -2px rgba(0,55,112,.1), 0 5px 20px -2px rgba(0,59,137,.04)`
- Loops hero window: `0 24px 48px -24px rgba(33,32,28,.22)` plus `inset 0 0 0 1px #DAD9D6`
- incident.io: `0 20px 50px -12px rgba(22,22,24,.16), 0 4px 6px rgba(22,22,24,.04)`; lighter cards `0 16px 25px -5px rgba(22,22,24,.06), 0 10px 10px -5px rgba(22,22,24,.04)`
- Windsurf window: `0 18px 40px -16px rgba(0,0,0,.18)` plus `1px rgba(0,0,0,.08)`; popover `0 12px 28px -8px rgba(0,0,0,.18), 0 2px 6px rgba(0,0,0,.06)`
- Zed window: `0 0 0 1px rgba(205,208,213,.6), 0 20px 25px -5px rgba(110,115,125,.2)`
- Warp: `0 12px 32px -8px rgba(0,0,0,.28), 0 2px 8px rgba(0,0,0,.1)` on a `#ddd` field
- Polar on dark: `0 16px 40px -12px rgba(0,0,0,.75)`
- Tuple dark windows: `0 25px 50px -12px rgba(0,0,0,.25)`
- Mixpanel cards: `0 6px 20px -8px rgba(31,32,35,.16)`

**Many-layer ladders at very low alpha:**
- Attio: `0 0 0 1px rgba(11,13,24,.06), 0 1px 2px, 0 3px 6px, 0 8px 14px, 0 16px 28px`, each at 2.4 to 4 percent
- Clerk: `0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px, 0 3px 3px -1.5px, 0 6px 6px -3px, 0 12px 12px -6px, 0 24px 24px -12px`, all at .05 (offsets double, spread is minus half)
- ReadMe: `0 0 0 1px rgba(0,0,0,.04), 0 1px 2px rgba(0,0,0,.02), 0 2px 4px rgba(0,0,0,.02), 0 8px 16px rgba(0,0,0,.02), 0 16px 32px rgba(0,0,0,.02)`
- Campsite: `0 3px 6px -3px, 0 2px 4px -2px, 0 1px 2px -1px, 0 1px 1px -1px, 0 1px 0 -1px`, all `rgba(0,0,0,.05)`, plus `1px solid rgba(0,0,0,.1)`
- Notion: `0 4px 18px rgba(0,0,0,.04), 0 2px 7.8px rgba(0,0,0,.027), 0 .8px 2.9px rgba(0,0,0,.02), 0 .175px 1px rgba(0,0,0,.01)` plus `0 0 1px rgba(255,255,255,.6)` edge
- Loops card shell: `rgba(0,0,0,.024) 0 1px 2px, rgba(0,0,0,.055) 0 18px 44px, inset 0 1px 0 rgba(253,253,252,.9)`, `1px #E9E8E6`, radius 14px
- Hex window: `0 0 0 1px rgba(49,38,59,.32), 0 103px 103px rgba(49,38,59,.12), 0 26px 57px rgba(49,38,59,.15)`, with the alphas dropping on windows further back
- Cursor window: `0 0 0 1px oklab(text / .1), 0 28px 70px rgba(0,0,0,.14), 0 14px 32px rgba(0,0,0,.1)`, the same on every window so overlaps read by occlusion alone

**Dark window stacks:**
- Raycast: `0 16px 48px 8px rgba(0,0,0,.2), 0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8)` on `linear-gradient(rgba(17,18,23,.96), rgba(17,18,23,.98))`, radius 26px
- Retool prompt box on video: `0 68px 116px rgba(0,0,0,.35)`
- Framer tilted image cards: `0 40px 64px rgba(0,0,0,.2)` with a 3 degree `matrix3d` Y tilt
- Linear floating window: `border 1px rgba(255,255,255,.12)` plus `0 2px 32px rgba(0,0,0,.25)`

**Page-colour shadows (cut a pool out of what is behind):**
- Linear Customer Requests menu: `rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px`, `1px rgba(255,255,255,.05)`, radius 8px
- Vercel bubble: `0 0 0 1px rgba(0,0,0,.08), 0 2px 2px rgba(0,0,0,.04), 0 0 0 1px #fafafa` (a page-colour outer ring)

**Ring only:**
- Linear `inset 0 0 0 1px #23252A`; Neon `0 0 0 1px lab(100 0 0 / 0.05)` on `#111315`; Plain `0 0 0 1.62px #e8e6e1`; Vercel `1px #ebebeb`; Resend `1px solid rgba(214,235,253,.19)` on black, radii 16 to 24px

### 2.8 Highlights and rim light

| Page | Value |
|---|---|
| Raycast glass frame | `inset 0 .5px 0 rgba(255,255,255,.3)` |
| Raycast Pro card / table | `inset 0 1px 0 rgba(255,255,255,.1)`, top spotlight `radial-gradient(49% 65% at 49% 0, rgba(255,255,255,.03), transparent)` |
| Resend card spotlight | `radial-gradient(70% 80% at 50% 0%, rgba(255,255,255,.06) 3%, transparent 70%)` |
| Resend glassy strip | `linear-gradient(rgba(255,255,255,.12), rgba(255,255,255,0))` with `1px rgba(214,235,253,.19)` |
| Clerk spotlight | `radial-gradient(98% 104% at 50% -4%, rgba(255,255,255,.05) 6%, transparent 55%)`, `backdrop-filter: blur(3px)`; pills `rgb(47,48,55)` plus `linear-gradient(rgba(255,255,255,.1), transparent)` and `inset 0 1px 1px rgba(255,255,255,.07)` |
| Clerk dark card | inset top and side highlight at `rgba(255,255,255,.025)` |
| Cal.com raised tile | `inset 0 1px 0 #fff, 0 0 0 1px rgba(15,35,75,.07), 0 1px 2px rgba(15,35,75,.04)`; pressed code block `inset 0 1px 3px rgba(15,35,75,.16)` on `#e5e7eb` |
| Arc window | `0 20px 50px rgba(0,0,0,.27), inset 0 1.5px 0 rgba(255,255,255,.5)` |
| ClickUp gradient CTA | `rgba(255,255,255,.8) 0 1.7px 1.7px` inner top line on a 32px-radius grainy gradient |
| Slash gradient hairline | `1px solid rgba(255,255,255,.6)`, masked `linear-gradient(#fff, rgba(0,0,0,0))`, `mix-blend-mode: overlay`: the top edge glows and fades |
| Cloudflare orange slab lip | `inset 1px 6px 6px rgba(255,255,255,.2), 0 4px rgba(0,0,0,.02)` |
| Raycast keycap | `radial-gradient(75% 75% at 50% 91.9%, #121212, #0d0d0d)`, `0 1.5px .5px 2.5px rgba(0,0,0,.4), 0 0 .5px 1px #000, inset 0 2px 1px 1px rgba(0,0,0,.25), inset 0 1px 1px 1px rgba(255,255,255,.2)` |
| Zed keys | `inset 0 -2px 0` darker shade plus `0 1px 3px` pale shadow, 34px, radius 4px |
| Railway stage | `inset 0 0 0 1.5px rgba(255,255,255,.2)` on 16px radius |

**Light on a border (moves or follows the cursor):**
- ClickUp beam: 620px square `conic-gradient(#fc6d7b 0deg, #fd9a46 7deg, #f687c6 16deg, transparent 36deg ... #0091ff 340deg, #fa24ce 352deg)`, clipped to a 1px ring by a double mask with `mask-composite: exclude`, rotated by a keyframe.
- Stripe Billing toast: 495px `conic-gradient(rgb(83,58,253) 0deg, rgb(247,45,243) 33%, rgb(229,237,245) 50%, rgb(229,237,245) 75%, rgb(83,58,253) 100%)`, rotated, masked to 1px.
- Stripe Radar cells: 1224px `radial-gradient(circle, #533AFD 0%, rgba(247,45,243,.87) 30%, #FF6118 50%, transparent 70%)` follows the cursor under a clip-path border.
- Framer selection: `1px rgb(0,153,255)` border, `mix-blend-mode: plus-lighter`, masked by a 235px `radial-gradient` (black at 0, .72 at 34%, 0 at 66%), so the outline is bright at one point and dies away.
- Linear pointer shine: a 1px border revealed only through a 200px radial mask.

### 2.9 Edge dissolves and stage-to-page joins

- Railway: `linear-gradient(to top, rgb(49,60,60), rgba(40,52,52,0))`, 300px, melts the painting into the logo strip below.
- Slash: `linear-gradient(to top, rgb(4,4,6), rgba(4,4,6,.2), transparent)` on the hero video.
- Weavy: `box-shadow: inset 0 -129.6px 60px -57.6px #fff` whitens a section bottom.
- Clerk hero: `mask: radial-gradient(652px 340px at 50% calc(50% - 32px), #000 32.7%, transparent)` so side states ghost out around one crisp card.
- Clerk dark cards: `radial-gradient(97% 100% at 50% 0, transparent 42%, rgb(33,33,38) 90%)` over scenes so they fade into the card colour.
- Ramp: `mask: linear-gradient(transparent 0%, rgba(0,0,0,.35) 18%, #000 45%)` on the hero dot-ring canvas.
- Vercel and Vercel Observability: 160px `linear-gradient(to top in oklab, #fafafa 0%, transparent 100%)` bottom strips.

### 2.10 Colour that flows from the stage into the UI

The best pages make the UI look lit by the stage:
- Stripe's usage meter re-uses the wash colours: `linear-gradient(90deg, #7232f1, #fb76fa 143%, #ffcf5e 287%)`. The gradient runs past the bar so only violet to pink shows, then yellow enters as it slides.
- Stripe Billing cards use a lavender `1px rgb(229,216,255)` border, not grey, so they belong to the purple field.
- Orb's black hub has its label in pale aqua, the colour of the striped field behind it.
- incident.io tints its white window with a multiply orange glow at .3.
- Retool and Mixpanel change the stage colour per feature (peach, ice blue, lilac, mint; violet, blue, green, orange), so the stage colour codes the idea.

### 2.11 Timing of light

Light rarely moves, and when it does it is slow or tied to state:
- Stripe discs move by `transition: transform` on hover. incident.io's discs drift by small translates. Stripe's blobs scale on scroll.
- Shopify's hidden side glow (400x900, `rgb(229,229,229)`, radius 50%, `blur(64px)`) fades `opacity 0 to 1` over 700ms when a sleeve opens. Vercel keeps a `blur(120px)` dark glow at opacity 0 until interaction.
- incident.io fades in a dark red strip `radial-gradient(32% 100% at 50% 0, rgba(168,44,12,.85), transparent)` behind the menu notch on alert. A glow as an event.
- Border lights rotate on a loop (ClickUp, Stripe Billing) or follow the pointer (Radar, Linear).

---

## 3. What separates the best pages from the rest

### 3.1 They choose one light source and give it a reason

- Linear lights the floor under the window, so a black window on a black page reads as an object standing on a lit surface (linear-app s01). That one gradient replaces every shadow.
- Railway's tab bar glows upward in five blue layers, so it hovers over the window while the warm painted sky sits behind (railway-com s01).
- Resend's green glow sits behind "98%" and works as a status light (resend-com s07). The Engagement card next to it has no glow and is dimmed.
- ClickUp hides its conic glow under each Brain card so only a rim spills out; colour appears only where meaning is (clickup-com s08).
- Mercury makes light the object: a white bar with a 10px bloom is "20x the coverage"; the lit toggle is the one that is on (mercury-com s12).

The rest use glow as atmosphere. Plaid wraps a navy panel in a 70px lavender glow and adds a 150px cyan halo under the code, on a page that is already pastel (plaid-com s07). Better Stack puts a coloured glow behind every carousel card.

### 3.2 They keep the product readable against the stage, in the stage's own colours

> **Read this section with our rule.** The studies below measured a value step between stage and
> product. In our own test, agents took "a white card on a navy grid" as a licence to put white panels on
> dark pages and on photos, and the reviewer rejected every one: "it sticks out like a sore thumb… my eyes
> immediately go to it." What was praised was UI made from the page's colour: dark panels one step off a
> dark page (Linear, and Patchwork's rules section), light panels one step off a light page. Take the
> readable edge from these examples, not the opposite value.

- Polar puts a bright, gritty dune photo behind a near-black window, the maximum luminance contrast right at the window edge (polar-sh s00). The window is dark like the page it sits on.
- Railway puts a flat dark panel `#13111c` on a colourful painting (railway-com s00). The panel is in the painting's night tones.
- Radar puts one white card on a navy grid (stripe-com-radar s00). Don't copy this on a dark page: it makes the card the loudest thing on screen.
- Cursor does the opposite on light: a soft low-contrast painting behind a crisp warm-white window (cursor-com s00).

Plaid puts translucent white sheets on lavender-cyan tiles and washes the sheet to about 50 percent at its base (plaid-com s02). The UI and the stage are the same value, so neither reads.

### 3.3 They build the stage and own it

Stripe, incident.io, Linear, Radar, ClickUp and Attio build their light in CSS. Railway commissioned a painting. Tines draws its own flowers and puts them behind the glass. Cursor picks public-domain paintings but tints them into one muted family and gives each section its own. Polar uses one photo everywhere.

The weaker pages borrow: Amie uses the macOS Sonoma wallpaper (amie-so s10). Customer.io uses a generic room photo (customer-io s01). Lemon Squeezy, Things and Better Stack bake the stage, the UI and the shadow into one JPG or PNG (www-lemonsqueezy-com s00, culturedcode-com-things s02, betterstack-com s00), so the light can never respond and the text is soft at 2x.

### 3.4 They tint shadows and scale them with importance

- Stripe Tax has four shadow steps, from price pill to hero card, all in navy `rgba(50,50,93,.25)` with negative spread. Elevation says which thing matters.
- Hex tints shadows with its violet ink `rgba(49,38,59)` and drops the alphas on windows further back (hex-tech s02).
- incident.io gives the phone and window a 50px blur and the thread card a lighter 25px, so the layers sit at different heights over one warm wallpaper (incident-io s01).
- Cloudflare separates white boxes from a white page with an orange-tinted halo, no grey at all.

Things gives every device the same `rgba(0,0,0,.1) 0 2px 8px` family. Lemon Squeezy bakes one shadow into the image. Neither has an elevation system.

### 3.5 They keep texture and grids at the edge of perception

- Hex noise .06, Zed .03 (hex-tech s02 at 2x: visible as paper tooth, invisible at 1x).
- Radar's grid is `rgb(24,38,89)` on about `#0A0F3C`: barely lighter than the ground.
- Stripe's navy dot grid is at .46 and masked away at top and bottom (stripe-com s13).
- Warp's dots are 7 percent ink and fade out after 60vh.
- Tuple's rings run from 6 percent to 1 percent white.

### 3.6 They put glass only where there is something behind it

Stripe (wash behind the frosted rim, stripe-com s01), Raycast (dimmed ribbons behind the frame, www-raycast-com s02), Tines (flowers behind the window top), Superhuman (sky behind the cards, superhuman-com s00), Mixpanel (mesh behind the rim, mixpanel-com s04). Arc puts glass on a white page (arc-net s05) and it shows nothing.

### 3.7 They dissolve the stage edge

incident.io masks its wallpaper edges. Railway fades the painting into the next section over 300px. Mercury multiplies two masks so its film has no edge. Clerk fades the hero panel with a radial mask so neighbour states ghost out around one crisp card. Customer.io lets a logo strip slice straight through its hero photo.

### 3.8 They let the stage colour enter the UI

Stripe's meter, Stripe Billing's lavender borders, Orb's aqua label, incident.io's multiply tint (section 2.10). Pages that score lower keep the UI grey and neutral while the stage is loud, so the two look composited rather than lit together.

### 3.9 On dark pages they dim instead of glowing

Linear (back panels at 30 to 60 percent), Linear Customer Requests (toast stack 1, .7, .4, .1, 0, rear card at about 55 percent), Linear Agents (only the first window at full brightness, others at .35 to .5). They have no coloured glows at all (Linear's only glow is a 4 percent white corner sheen) and score 7 to 8. Depth on dark comes from value, and glow is saved for one meaning.

---

## 4. Mistakes that make it look flat, cheap, generic or AI-made

1. **A centred purple-blue blob behind the hero.** The default AI stage. It has no source and no meaning. If you use a glow, make it tight and tied to one object (Radar: 353x463 behind one card), or so faint it is felt, not seen (Dub: opacity .08 in overlay blend).
2. **A glow on everything.** Plaid s07 glows the panel, the code and the buttons. Each extra glow halves the effect of the others. One glow per illustration, and only if it means something.
3. **Glass with nothing behind it.** `backdrop-filter` over a flat page does nothing (arc-net s05). Put colour, a photo or a drawing directly behind any glass.
4. **Grey or black shadows on a coloured or warm stage.** They read as dirt. Tint from the ink (`rgba(49,38,59,…)` Hex, `rgba(22,22,24,…)` incident.io, `rgba(33,32,28,…)` Loops) or the brand (`rgba(50,50,93,…)` Stripe, `rgba(255,80,10,…)` Cloudflare).
5. **Shadows with no negative spread.** A 0-offset blur makes a grey halo on all four sides. Light from above casts down. Use `0 30px 45px -30px` style pairs.
6. **One shadow for every layer.** Everything at the same height is flat. Scale shadow with importance (Stripe Tax).
7. **Stage and product at the same value.** Pastel UI on pastel tiles (plaid-com s02). Keep one clear step between them, with a hairline or ring at the edge.
8. **Borrowed backgrounds.** Stock OS wallpapers (amie-so s10) and generic lifestyle photos (customer-io s01). They say "template". Build the light or art-direct the image: tint it, choose a family, reuse one across the page.
9. **A full-strength photo.** A busy, saturated photo competes with the UI. Darken (Railway `rgba(0,0,0,.3)` to `.05`), tint (Superhuman four-stop at .5 to .6), pick muted art (Cursor), or blur (Windsurf).
10. **Visible texture.** Grain above about .06, dot grids at full ink, or grids that run hard to the panel edge. Mask grids so they fade; keep grain at .03 to .06.
11. **Hard stage edges.** A stage rectangle that just stops, or is cut by the next element (customer-io s01). Fade the stage into the page with a mask or a long gradient.
12. **Baked rasters for the whole scene.** Stage, UI, tilt, vignette and shadow in one JPG (www-lemonsqueezy-com s00, betterstack-com s00). Text goes soft, the light cannot react, and it cannot theme. Build the UI live and keep the stage as its own layer.
13. **Rainbow gradients at full saturation.** The best use one family: Stripe stays in orange, pink, violet, indigo. incident.io stays in orange and peach. Dub's full rainbow only works at opacity .08.
14. **Gloss gradients on UI.** None of the top pages put a glossy gradient on a card. Light on UI is a 0.5 to 1.7px inset line at the top edge, or a faint top spotlight inside a dark card.
15. **Conflicting light directions.** If one popover throws its shadow up-left (Raycast Pro `-16px -6px 32px -10px`) while every other shadow falls down, the scene has two suns. Keep one direction: light from above, shadows fall down.
16. **A neutral UI under a loud stage.** If the stage is orange and violet and the UI is grey, they look pasted together. Pull one stage colour into the UI: a border, a meter, a label.
17. **Glow on dark instead of dimming.** Adding halos to every dark card to make them "pop". Dim the layers behind instead (Linear).
18. **The opposite value.** A white card on a dark page or on a photograph. It becomes the loudest thing on screen and the eye goes there before the headline. Build the UI from the page's colour instead.

---

## 5. Rules and recipes

### 5.1 Rules

**Choose the stage**
1. Decide the page's ground first: light or dark, warm or cool. Every stage must be a step off that ground, not a new world.
2. For a bento cell, use a tonal tray. Light: a warm grey one or two percent darker than the page with a 1px border of the same family. Dark: a few percent lighter than the page.
3. For a hero, pick one of four: a built gradient wallpaper, a lit floor, a tinted painting or photo, or a saturated flat field with one light rising from it. Do not stack two.
4. Reuse one stage family across the page. One photo (Polar), one painting component (Cursor), one gradient world (Stripe), one tray colour (Ramp).
5. Make the product from the page's colour, one step from its ground: a lighter dark on a dark page, a lighter light on a light page. Keep the edge visible with a hairline or a ring. Never the opposite value (no white card on a dark page or a photo).
6. If you use a photo or painting, give the UI the image's tones (a dark, slightly translucent surface with a hairline over a dark image) and darken, tint or blur the area behind it until it reads. The UI should belong to the picture, not be its brightest thing. Inset the window 24 to 50px from the stage edges and let it bleed off one edge.
7. Never use a stock OS wallpaper or a generic lifestyle photo as the stage.

**Make light**
8. Name the light source before you draw. Above the card, below the window, behind one element. Everything else agrees with it.
9. Use at most one coloured glow per illustration. Tie it to the element that matters: a status, the selected item, the feature being explained.
10. Put glows under or behind the object so only a rim spills out. Use blur 20 to 200px and opacity .25 to .8. Never centre a large blob behind a whole hero for its own sake.
11. Light a dark card with a top spotlight: a radial at `50% 0` with white at .03 to .06, plus a 0.5 to 1px inset top line at .1 to .3.
12. Light a light card with nothing more than an inset `0 1px 0` white line on raised tiles and an inset shadow on pressed ones.
13. Pull one stage colour into the UI: a border, a meter fill, a label, a multiply tint.

**Make depth**
14. On light pages use a two-layer shadow with negative spread, tinted from the ink or brand. Make an elevation scale of three or four steps and give the strongest to the most important object.
15. On dark pages use tone steps and dimming first. Use a heavy black shadow stack only for the one floating window.
16. Give every raised object a 0.5 to 1px ring (inset box-shadow or border) at 5 to 32 percent of the ink. The ring defines the edge; the shadow defines the height.
17. Use a double frame for the hero window: a shell (glass, grey or tinted) 4 to 13px around the window.
18. Use glass only over colour. Blur 12 to 24px, fill alpha .45 to .8, optional `saturate(1.3 to 1.8)`.

**Texture and edges**
19. Grain: opacity .03 to .06 over the page or inside the stage. Check at 2x. If you can see it at 1x, halve it.
20. Dot grids: 1 to 2px dots, 10 to 28px pitch, ink at 7 to 35 percent, and a mask so they fade at the edges.
21. Line grids: 1px lines a few RGB units above the ground on dark, or ink at 8 percent on light. Mask them to a pool or a band.
22. Fade every stage edge into the page: a mask on the stage, or a 160 to 300px gradient to the next section's colour.
23. Keep light still or slow. If it moves, move it by transform on hover or scroll, or let it change with state (700ms fade-in on open, a strip that lights on alert).

### 5.2 Which stage for which page

| Page and product | Stage | Light | Depth |
|---|---|---|---|
| Dark dev tool, one hero window | Lit floor (Linear) or tinted painting (Railway) | Floor gradient, or one upward glow on a floating bar | Black stack on the window, dim the rest |
| Dark bento | Dark tray, 137 to 201deg faint gradient | Top spotlight per card, one status glow per mock | Hairline ring, inset top line, dimming |
| Light fintech or payments | Built gradient wash or painted wave | The wash itself, seen through a frosted frame | Navy-tinted negative-spread scale |
| Light ops or finance bento | Warm grey tray | None | Ring only or a very low ladder |
| Warm brand hero | Built wallpaper (radials plus blurred discs) | Pour from above, rise from below | Ink-tinted shadows of different weights per layer |
| AI or productivity, calm | Muted painting or soft photo | Daylight from the image | One shared window shadow, overlap |
| Brand-colour section | Saturated flat field with grain or a rising light | One light from the base | Soft baked-feel shadow or none, white UI |
| Diagram or node canvas | Tray plus masked dot grid | None or one glow at the hub | Small shadows on nodes, selected node gets a ring |
| Developer feature cells | Line grid or blueprint, masked | None | Lines and tone only |

### 5.3 Recipes

All values come from the pages named. Sizes and positions that the studies did not record are marked as starting points.

#### Recipe A: Frosted double frame over a gradient sunrise (Stripe)

```html
<div class="sun-stage">
  <i class="blob b-indigo"></i><i class="blob b-pink"></i><i class="blob b-yellow"></i><i class="blob b-white"></i>
  <div class="frost">
    <div class="frost-chrome"><span></span><span></span><span></span><div class="url">roastery.com/checkout</div></div>
    <div class="frost-page"><!-- real UI with real data --></div>
  </div>
</div>
```

```css
.sun-stage{position:relative;overflow:hidden;border-radius:6px;background:#fff;padding:64px 48px 0;
  border:1px solid #E5EDF5;}
.blob{position:absolute;border-radius:100%;filter:blur(10px);opacity:.85;transform:scale(2);pointer-events:none}
/* positions are a starting point: indigo lowest, white on top */
.b-indigo{left:10%;right:10%;top:60%;bottom:-40%;background:radial-gradient(50% 50%,rgba(83,58,253,.8) 62.5%,transparent)}
.b-pink  {left:15%;right:15%;top:45%;bottom:-20%;background:radial-gradient(50% 50%,rgba(243,99,243,.8) 53.85%,transparent)}
.b-yellow{left:20%;right:20%;top:35%;bottom:0;   background:radial-gradient(50% 50%,rgb(255,207,94) 41.35%,transparent)}
.b-white {inset:0 0 40% 0;transform:none;opacity:1;filter:blur(15px);background:linear-gradient(#fff 41.35%,transparent)}

.frost{position:relative;border-radius:6px;padding:0 6px 6px;
  background:rgba(248,250,253,.45);
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  box-shadow:rgba(23,23,23,.08) 0 15px 35px;}
.frost-chrome{height:36px;display:flex;align-items:center;gap:6px;padding:0 8px}
.frost-chrome span{width:8px;height:8px;border-radius:50%;background:#d5dbe3}
.frost-chrome .url{margin:0 auto;padding:4px 24px;border-radius:999px;background:rgba(255,255,255,.6);font:12px/1 system-ui;color:#425466}
.frost-page{background:#fff;border-radius:6px;box-shadow:rgba(23,23,23,.06) 0 3px 6px;min-height:320px}

/* pull the stage colours into the UI */
.meter{height:12px;border-radius:2px;background:linear-gradient(90deg,#7232f1 -0.95%,#fb76fa 143%,#ffcf5e 287%)}
```

#### Recipe B: Built warm wallpaper (incident.io)

```html
<div class="wall">
  <i class="disc" style="width:1175px;height:1175px;left:420px;top:40px;opacity:.7"></i>
  <i class="disc" style="width:900px;height:900px;left:-200px;top:200px;opacity:.4"></i>
  <div class="wall-window"><div class="wall-body"></div></div>
</div>
```

```css
.wall{position:relative;overflow:hidden;border-radius:24px;aspect-ratio:1305/788;
  background:
    radial-gradient(100% 106% at 50% -10%,rgba(254,228,209,.99),rgba(254,228,209,.7) 47%,transparent 80%),
    radial-gradient(92% 74% at 40% 104%,#F25533 0,#F25533 44%,rgba(242,85,51,.55) 78%,transparent 104%),
    #F1EBE2;}
.disc{position:absolute;border-radius:50%;filter:blur(50px);pointer-events:none;
  background:radial-gradient(circle,rgba(245,205,140,.9),transparent 70%)}
.wall-window{position:absolute;left:18%;top:10%;width:64%;height:72%;border-radius:15px;
  background:#F1EBE2;border:1px solid rgba(22,22,24,.08);
  box-shadow:0 20px 50px -12px rgba(22,22,24,.16),0 4px 6px rgba(22,22,24,.04)}
.wall-body{position:absolute;inset:18px 0 0;background:#fff;border-radius:0 0 15px 15px}
/* lighter layers get a lighter shadow */
.wall-card{box-shadow:0 16px 25px -5px rgba(22,22,24,.06),0 10px 10px -5px rgba(22,22,24,.04)}
```

Let objects cross the window edges (phone left, card bottom, terminal right) so nothing sits inside one box.

#### Recipe C: Lit floor for a dark window (Linear)

```html
<div class="floor"><i class="floor-sheen"></i><div class="dark-window"><!-- UI --></div></div>
```

```css
.floor{position:relative;overflow:hidden;border-radius:6px;padding:48px 48px 0;
  background:
    radial-gradient(52.53% 57.5% at 50% 100%,rgba(8,9,10,0) 0%,rgba(8,9,10,.5) 100%),
    linear-gradient(rgb(8,9,10) 10%,rgb(208,214,224) 100%);}
.floor-sheen{position:absolute;width:400px;height:400px;left:-100px;top:-100px;pointer-events:none;
  background:radial-gradient(50% 50%,rgba(255,255,255,.04) 0%,rgba(255,255,255,0) 90%)}
.dark-window{position:relative;border-radius:12px;background:#101112;
  box-shadow:inset 0 0 0 1px #23252A;min-height:480px}
/* depth inside the window by dimming, not glow */
.dark-window .behind{opacity:.4}
```

#### Recipe D: Dark card with a top spotlight, hairline and one status glow (Resend, Clerk, Raycast Pro)

```html
<div class="dark-card">
  <i class="status-glow"></i>
  <div class="metric"><span>DELIVERABILITY</span><b>98%</b></div>
</div>
```

```css
.dark-card{position:relative;overflow:hidden;border-radius:20px;background:#000;
  border:1px solid rgba(214,235,253,.19);
  background-image:radial-gradient(70% 80% at 50% 0%,rgba(255,255,255,.06) 3%,transparent 70%);}
.status-glow{position:absolute;width:280px;height:280px;right:10%;top:-40px;border-radius:50%;
  background:radial-gradient(circle,rgba(16,185,99,.55),transparent 70%);filter:blur(40px);pointer-events:none}
.metric{position:relative}
/* bottom dissolve so the card has no bottom edge (Resend); keep key content in the top half */
.dark-card::after{content:"";position:absolute;inset:auto 0 0 0;height:50%;pointer-events:none;
  background:linear-gradient(transparent 0%,#000 50%,#000 100%)}
/* graphite variant (Raycast Pro) */
.graphite{background:linear-gradient(137deg,rgb(17,18,20) 4.87%,rgb(12,13,15) 75.88%);
  border:1px solid rgba(255,255,255,.06);box-shadow:inset 0 1px 0 rgba(255,255,255,.1);border-radius:12px}
```

The glow size and colour above are a starting point; Resend's study records the glow as a large blurred green radial behind the number.

#### Recipe E: Halo under a card on black (ClickUp)

```html
<div class="halo-wrap"><i class="halo"></i><div class="halo-card">Memory Updated</div></div>
```

```css
.halo-wrap{position:relative;display:inline-block}
.halo{position:absolute;left:8%;right:8%;bottom:-6px;height:40px;z-index:0;pointer-events:none;
  background:conic-gradient(from -39deg,#0091ff 0,#fa24ce 135deg,#fc6d7b 187deg,#fd9a46 210deg,#f687c6 234deg,#4fb9fa 342deg);
  filter:blur(42.9px)}
.halo-card{position:relative;z-index:1;border-radius:12px;padding:16px;color:#fff;
  background:linear-gradient(#111 24%,#000);border:1px solid #2a2a2a;
  box-shadow:-34px -13px 37px rgba(0,0,0,.17),-9px -3px 20px rgba(0,0,0,.2)}
```

The card hides the middle of the glow, so only a coloured rim spills below and to the sides.

#### Recipe F: Paper grain (Hex, Zed)

```css
.paper{position:relative;isolation:isolate;background:#f4f1ef} /* isolation keeps the z-index:-1 grain above this background */
.paper::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.06; /* Zed uses .03 */
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 0 1'/%3E%3CfeComponentTransfer%3E%3CfeFuncR type='linear' slope='5' intercept='-2'/%3E%3CfeFuncG type='linear' slope='5' intercept='-2'/%3E%3CfeFuncB type='linear' slope='5' intercept='-2'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");}
```

Hex and Zed use a noise image file. The inline SVG above is a self-contained stand-in, tuned so that at opacity .06 it matches Hex's grain. Measured on 2x screens: Hex's paper has a luminance standard deviation of about 4.3 levels, Zed's about 2.1. This SVG gives about 4.0 at .06. Grain darkens the ground by about 4 levels, so set the ground a touch lighter. Check at 2x: you should see paper tooth only up close.

#### Recipe G: Masked dot grid and masked line grid

```css
/* light page dot grid (Warp) */
.dotgrid{position:absolute;inset:0;pointer-events:none;
  background-image:radial-gradient(circle at 1px 1px,rgba(26,21,34,.07) 1px,transparent 0);
  background-size:20px 20px; /* pitch not recorded for Warp; Dub 12px, Shopify 16px, Ramp ~28px */
  -webkit-mask-image:linear-gradient(#000 0,#000 60vh,transparent 200vh);
          mask-image:linear-gradient(#000 0,#000 60vh,transparent 200vh);}

/* node canvas dots (Loops) */
.canvas{background-image:radial-gradient(#E9E8E6 .85px,transparent .85px);background-size:16px 16px}

/* dark dot grid, fades top and bottom (Stripe s13) */
.navy-dots{position:absolute;inset:0;opacity:.46;pointer-events:none;
  background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Crect width='2' height='2' fill='%2330437F'/%3E%3C/svg%3E");
  -webkit-mask-image:linear-gradient(transparent,#737373 50%,transparent);
          mask-image:linear-gradient(transparent,#737373 50%,transparent);}

/* dark line grid barely above the ground (Stripe Radar) */
.navy-grid{background-color:#0A0F3C;
  background-image:linear-gradient(rgb(24,38,89) 1px,transparent 1px),
                   linear-gradient(to right,rgb(24,38,89) 1px,transparent 1px);
  background-size:40px 40px;}

/* graph paper that pools at the bottom (Render) */
.graph-pool{position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:linear-gradient(to right,rgb(13 13 13/.08) 1px,transparent 1px),
                   linear-gradient(rgb(13 13 13/.08) 1px,transparent 1px);
  background-size:24px 24px;
  -webkit-mask-image:radial-gradient(54% 330px at 50% 100%,#000 0%,rgb(0 0 0/.7) 38%,rgb(0 0 0/.25) 70%,transparent 100%);
          mask-image:radial-gradient(54% 330px at 50% 100%,#000 0%,rgb(0 0 0/.7) 38%,rgb(0 0 0/.25) 70%,transparent 100%);}
```

#### Recipe H: Painting or photo stage (Cursor, Railway, Polar, Windsurf)

```html
<figure class="photo-stage">
  <img src="painting.jpg" alt="">
  <div class="photo-window"><!-- real UI --></div>
</figure>
```

```css
.photo-stage{position:relative;overflow:hidden;border-radius:4px;aspect-ratio:1300/720;
  background:linear-gradient(rgba(38,37,30,.05),rgba(38,37,30,.05)),rgb(242,241,237);}
.photo-stage img{position:absolute;inset:-6%;width:112%;height:112%;object-fit:cover} /* bigger than the box so it bleeds */
.photo-window{position:absolute;left:8%;right:8%;top:7%;bottom:-6%; /* inset 35 to 50px, bleeds off the bottom */
  border-radius:10px;background:#fcfbf8;
  box-shadow:0 0 0 1px rgba(38,37,30,.1),0 28px 70px rgba(0,0,0,.14),0 14px 32px rgba(0,0,0,.1)}

/* dark variant for a colourful painting (Railway) */
.photo-stage.dark::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;
  background:linear-gradient(rgba(0,0,0,.3),rgba(0,0,0,.05))}
.photo-stage.dark{border-radius:16px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)}
.photo-stage.dark .photo-window{z-index:2;background:#13111c;border-radius:16px}

/* melt the stage into the next section (Railway) */
.photo-stage.dark::after{content:"";position:absolute;inset:auto 0 0 0;height:300px;z-index:1;
  background:linear-gradient(to top,rgb(49,60,60),rgba(40,52,52,0))}
```

#### Recipe I: Shadow tokens

```css
:root{
  /* light, Stripe family: navy-tinted, negative spread, scaled by importance */
  --lift-1:0 2px 5px -1px rgba(50,50,93,.25),0 1px 3px -1px rgba(0,0,0,.3);
  --lift-2:0 6px 12px -2px rgba(50,50,93,.25),0 3px 7px -3px rgba(0,0,0,.3);
  --lift-3:0 13px 27px -5px rgba(50,50,93,.25),0 8px 16px -8px rgba(0,0,0,.3);
  --lift-4:0 50px 100px -20px rgba(50,50,93,.25),0 30px 60px -30px rgba(0,0,0,.3);

  /* light, quiet ladder (Clerk): ring plus doubling offsets, minus-half spread */
  --ladder:0 0 0 1px rgba(19,19,22,.05),0 1px 1px -.5px rgba(19,19,22,.05),0 3px 3px -1.5px rgba(19,19,22,.05),
           0 6px 6px -3px rgba(19,19,22,.05),0 12px 12px -6px rgba(19,19,22,.05),0 24px 24px -12px rgba(19,19,22,.05);

  /* light, ink-tinted window (Hex); drop the alphas for windows further back */
  --window-ink:0 0 0 1px rgba(49,38,59,.32),0 103px 103px rgba(49,38,59,.12),0 26px 57px rgba(49,38,59,.15);

  /* light, warm card shell with a lit top edge (Loops) */
  --card-warm:rgba(0,0,0,.024) 0 1px 2px,rgba(0,0,0,.055) 0 18px 44px,inset 0 1px 0 rgba(253,253,252,.9);

  /* dark, one floating window (Raycast) */
  --window-dark:0 16px 48px 8px rgba(0,0,0,.2),0 0 0 .5px rgba(0,0,0,.75),0 4px 8px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.8);

  /* dark, menu that cuts a pool in page colour (Linear) */
  --menu-dark:rgb(8,9,10) 0 8px 12px,rgb(8,9,10) 0 0 64px;

  /* brand-tinted halo instead of grey (Cloudflare) */
  --halo-brand:0 4px 60px rgba(255,80,10,.06),0 2px 12px rgba(0,0,0,.03);
}
```

#### Recipe J: Glass pill and glass rim

```css
/* dark glass pill that brightens what is behind it (Raycast) */
.glass-pill{height:36px;padding:0 14px;border-radius:18px;display:inline-flex;align-items:center;color:#fff;
  background:linear-gradient(rgba(255,255,255,.15),rgba(255,255,255,.12) 20%,rgba(255,255,255,.12) 80%,rgba(255,255,255,.15));
  -webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);
  mix-blend-mode:plus-lighter;box-shadow:0 0 0 .5px rgba(0,0,0,.25);}

/* light glass rim around a white card on a saturated stage (Mixpanel) */
.glass-rim{padding:4px;border-radius:16px;background:rgba(250,250,250,.5);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
  box-shadow:inset 2px 2px 2px #fff,inset -2px -2px 4px rgba(0,0,0,.05),inset 0 0 0 .5px rgba(255,255,255,.2),0 8px 40px rgba(0,0,0,.1);}
.glass-rim > .card{background:#fff;border-radius:12px}

/* glass card over a photo with a corner sheen (Superhuman) */
.glass-sheen{border-radius:16px;color:#fff;
  background:linear-gradient(210deg,rgba(255,255,255,.15) 0,transparent 30%),linear-gradient(rgba(40,22,71,.3),rgba(40,22,71,.2));
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);}
```

Mixpanel's rim blur value was not recorded; 10px is a starting point.

#### Recipe K: Light travelling round a border (ClickUp, Stripe Billing)

```html
<div class="beam-card"><i class="beam"></i><!-- content --></div>
```

```css
.beam-card{position:relative;border-radius:12px;background:#0b0b0b}
.beam{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
          mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);}
.beam::before{content:"";position:absolute;left:50%;top:50%;width:620px;height:620px;
  transform:translate(-50%,-50%) rotate(0deg);animation:beam 6s linear infinite;
  background:conic-gradient(rgb(83,58,253) 0deg,rgb(247,45,243) 33%,rgb(229,237,245) 50%,rgb(229,237,245) 75%,rgb(83,58,253) 100%);}
@keyframes beam{to{transform:translate(-50%,-50%) rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.beam::before{animation:none}}
```

The 6s duration is a starting point; the studies record the keyframes but not their length. Use it on one element per section.

#### Recipe L: Radar rings and vignette melt (Tuple)

```css
.rings{position:relative;overflow:hidden;border-radius:24px;background:#27272a}
.rings i{position:absolute;left:30%;top:60%;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}
.rings i:nth-child(1){width:400px;height:400px;border:1px solid rgba(255,255,255,.06)}
.rings i:nth-child(2){width:550px;height:550px;border:1px solid rgba(255,255,255,.05)}
.rings i:nth-child(3){width:700px;height:700px;border:1px solid rgba(255,255,255,.04)}
.rings i:nth-child(4){width:850px;height:850px;border:1px solid rgba(255,255,255,.03)}
.rings i:nth-child(5){width:1000px;height:1000px;border:1px solid rgba(255,255,255,.02)}
.rings i:nth-child(6){width:1150px;height:1150px;border:1px solid rgba(255,255,255,.01)}
/* melt windows into the panel at their edges */
.melt{position:relative}
.melt::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(closest-side,rgba(39,39,42,0) 75%,rgb(39,39,42) 100%)}
```

#### Recipe M: Tonal tray for a light bento (Ramp, Plain, Notion)

```css
.tray{border-radius:12px;overflow:hidden;background:lab(95.604 0.426 1.204);border:1px solid rgba(33,33,33,.1)}
/* fallback if lab() is unsupported */
@supports not (color:lab(0 0 0)){.tray{background:#f4f2f0}}
.tray .ui{background:#fff;border-radius:10px;box-shadow:0 0 0 1px rgba(33,33,33,.06)} /* Ramp keeps big objects flat */
.tray .floating{box-shadow:0 6px 24px rgba(0,0,0,.1)} /* only floating items get a soft shadow */
/* dissolve into the tray instead of a hard crop */
.tray .fade-right{position:absolute;inset:0 0 0 auto;width:20%;
  background:linear-gradient(to right,rgba(244,242,240,0),rgb(244,242,240))}
```

### 5.4 Checklist before you ship an illustration

- Can you say where the light comes from in one sentence?
- Is there exactly one coloured glow, and does it mean something?
- Is the product clearly lighter or darker than its stage?
- Are shadows tinted, negative-spread and scaled by importance? Do they all fall the same way?
- Is anything glass? Is there colour right behind it?
- Is grain at .06 or below and are grids masked?
- Does the stage edge fade into the page?
- Does one stage colour appear in the UI?
- Is the stage built or art-directed, not a stock wallpaper or a baked JPG?
