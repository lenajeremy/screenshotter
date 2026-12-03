# Frames, chrome and materials

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product pages build the containers their illustrations live in: windows, cards, phones and bezels. This covers OS and app chrome, radii, inner and double borders, edge highlights, glass, shadows, and how all of it changes between light and dark pages.

Source: 59 page studies (scores 5 to 9). A screen reference like `loops-so s02` means `sites/loops-so/screens/s02.jpg`. Values are computed CSS from the pages unless marked "about". Recipes R2 to R15 in section 5 were extracted from this file and rendered in headless Chrome to check them.

## The short version

- The frame is a system, not a one-off. The best pages define one window or card shell and reuse it in every illustration (Loops, Cursor, Polar, Stripe).
- On light pages, draw the edge with a 1px **ring** in the page's ink colour at 6 to 10%. Lift with a **long, soft, tinted shadow with negative spread**. Never use a single black blur.
- On dark pages, shadows mostly vanish. Draw the edge with **light**: a 5 to 12% white hairline, a top inner highlight, and a surface one step lighter than the page. Use black shadows only to separate overlapping layers.
- The most common frame idea in the set is the **double frame**: a rim or shell around an inner sheet (29 of 59 pages).
- **Glass only works with something behind it.** Stripe, Tines, Mixpanel and ClickUp put frosted rims over colour. Glass over a flat page reads as plain grey.
- Keep **chrome quiet or meaningful**. Grey dots at 10 to 15%, or no chrome, or chrome that carries a label. Saturated traffic lights on every window are the template look.
- Shadow weight is **hierarchy**. Use a ladder of 2 or 3 elevations and give the strongest one to the single floating focal element.

---

## 1. The patterns

Counts are pages where the pattern is clearly used in an illustration. Pages overlap between patterns.

### Ground: which pages are light and which are dark

- **Dark-led (14):** linear-app, linear-app-customer-requests, linear-app-agents, railway-com, www-raycast-com, www-raycast-com-pro, polar-sh, resend-com, www-framer-com, www-slash-com, betterstack-com, trigger-dev, neon-com, mercury-com.
- **Mixed, with a dark and a light world (8):** clickup-com, clerk-com, stripe-com, stripe-com-radar, attio-com, readme-com, tuple-app, retool-com.
- **Light (37):** everything else.

Dark pages are mostly dev tools and fintech. Light pages cover everything, with warm paper grounds for notes and email products (Loops, Granola, Cursor, Plain, incident.io).

### P1. Hairline ring plus layered soft shadow (27 pages, light)

A 1px ring, usually a `0 0 0 1px` spread shadow rather than a `border`, then 1 to 5 soft drop layers at low alpha.
Pages: attio-com, cal-com, clerk-com, cursor-com, dub-co, hex-tech, incident-io, loops-so, mixpanel-com, www-notion-com-product-ai, www-notion-com-product-calendar, plaid-com, readme-com, render-com, superhuman-com, tuple-app, vercel-com-products-observability, windsurf-com, www-campsite-com, www-granola-ai, www-withorb-com, www-shopify-com-editions, x-ai, zed-dev, amie-so, culturedcode-com-things, arc-net.
Best on: light product windows and cards. It is the default light frame.

### P2. The negative-spread shadow ladder (6 Stripe pages, about 16 overall)

Two layers, both with negative spread, so the shadow shows under the object and not as a halo round it. Stripe scales one recipe through three sizes.
Stripe pages: stripe-com, stripe-com-connect, stripe-com-tax, stripe-com-payments, stripe-com-billing, stripe-com-radar.
Negative spread elsewhere: incident-io, polar-sh, windsurf-com, tuple-app, cursor-com, mixpanel-com, www-campsite-com, loops-so, clerk-com, render-com.
Best on: light fintech and SaaS pages with white cards on pale grounds.

### P3. Flat: hairline only, no blur shadow (17 pages)

Edges come from a 1px line and from tone changes. Depth comes from overlap, dimming or masks.
Pages: www-plain-com, www-warp-dev, vercel-com, neon-com, linear-app, linear-app-customer-requests, ramp-com, www-weavy-ai, www-tines-com, customer-io, trigger-dev, betterstack-com, www-framer-com, retool-com, mercury-com, www-slash-com, resend-com.
Best on: dark pages (where shadows do not read anyway) and "technical figure" brands (Warp, Neon). Ramp shows it also works on light pages when only floating items get a shadow.

### P4. The double frame (29 pages, the most common idea)

A rim, shell or gutter around an inner sheet. It says "this is a product in a window" without drawing hardware. Five kinds:

1. **Tinted shell around a white sheet:** loops-so (grey `#F1F0EF` shell), incident-io (beige `rgb(241,235,226)` window), www-warp-dev (lavender figure, 16px gutter), cal-com (22px card, 8px gap, 18px screen), zed-dev (16px padding, grey pane gaps), dub-co (13px gap), amie-so, www-weavy-ai (photo inset 14px).
2. **Glass rim around an opaque sheet:** stripe-com, stripe-com-billing, stripe-com-radar (5 to 6px frosted rim), mixpanel-com (4px), www-gitbook-com (about 8px), hex-tech (glass 10px radius around a 6px window), clickup-com (CTA bezel), plaid-com.
3. **Dark shell around lighter panels:** polar-sh, linear-app, railway-com, trigger-dev, www-framer-com, resend-com (card inside card), betterstack-com.
4. **Halo ring, no second element:** www-granola-ai (8px), retool-com (ring 10px outside), hex-tech (5px halo on the prompt pill), mixpanel-com (4px halo on the selected card).
5. **Stepped or stacked sheets:** www-tines-com (44px bar behind the window top), dub-co (two copies of the frame `translateY(24px)` underneath), railway-com (docked second strip), readme-com (ghost cards behind), stripe-com-connect (code panel in a card with a white gutter), www-raycast-com (glass frame around the app window), superhuman-com (inset off-white panel).

Best on: hero windows on both light and dark pages.

### P5. Frosted glass (13 pages at window scale, 11 more for chips and pills)

`backdrop-filter: blur()` on a translucent fill.
Window scale: stripe-com, stripe-com-billing, stripe-com-radar, mixpanel-com, clickup-com, www-tines-com, www-raycast-com, www-raycast-com-pro, hex-tech, attio-com, www-gitbook-com, superhuman-com, arc-net (glass gradient, no blur).
Chips, pills, bars only: cal-com (menu bar), retool-com, amie-so, ramp-com, mercury-com, www-withorb-com, www-cloudflare-com, clerk-com, tuple-app, www-shopify-com-editions, linear-app (header).
Best on: anything with colour, a photo or art behind it. It fails on flat white.

### P6. Edge highlight: light catching the top edge (19 pages)

An inset white line on the top edge, a hairline that fades from top to bottom, or a radial spotlight at the top.
Pages: loops-so, cal-com, www-raycast-com, www-raycast-com-pro, clerk-com, www-slash-com, resend-com, arc-net, mixpanel-com, clickup-com, www-cloudflare-com, www-gitbook-com, linear-app-agents, www-withorb-com, betterstack-com, mercury-com, railway-com, www-notion-com-product-calendar, zed-dev.
Best on: dark pages (it is the main way to show an edge there) and warm light pages (a white top line makes paper feel lit).

### P7. The dark surface ladder (18 pages)

Three or four near-blacks a few steps apart, with hairlines between them.
Pages: linear-app, linear-app-customer-requests, linear-app-agents, railway-com, www-raycast-com, www-raycast-com-pro, polar-sh, resend-com, www-framer-com, www-slash-com, betterstack-com, trigger-dev, neon-com, clerk-com, clickup-com, tuple-app, readme-com, mercury-com.

### P8. Coloured light as a material (14 pages)

A glow under or behind a frame, or a shadow tinted with the brand colour.
Pages: clickup-com, railway-com, resend-com, stripe-com-radar, stripe-com, stripe-com-billing, www-cloudflare-com, plaid-com, incident-io, clerk-com, www-raycast-com, dub-co, render-com, www-tines-com.
Best on: dark pages, where a glow is the only way to add colour without filling a surface.

### P9. OS chrome, three levels

- **Full-colour traffic lights (about 17):** attio-com, cal-com, www-raycast-com, www-raycast-com-pro, incident-io, www-gitbook-com, zed-dev, arc-net, windsurf-com, resend-com, www-framer-com, superhuman-com, www-granola-ai, amie-so, www-plain-com, hex-tech, www-campsite-com.
- **Muted grey or hollow dots (about 14):** stripe-com, stripe-com-billing, stripe-com-radar, loops-so, cursor-com, ramp-com, tuple-app, trigger-dev, render-com, vercel-com, x-ai, culturedcode-com-things, www-notion-com-product-calendar, neon-com.
- **No OS chrome (about 22):** linear-app (all three Linear pages), railway-com (the app's own top bar), www-tines-com (a scrubber instead), dub-co, readme-com, polar-sh, stripe-com-connect, stripe-com-tax, stripe-com-payments, retool-com, www-weavy-ai, www-framer-com (editor), mixpanel-com (tab strip instead), www-warp-dev, clerk-com, mercury-com, www-slash-com, betterstack-com.

Of the 13 pages scoring 8 or 9, nine use muted dots or no chrome. The three that use coloured lights (Hex, incident.io, Raycast) do it because the window really is a Mac app or the scene is a whole desktop. Zed, Arc and Cal.com follow the same logic.

### P10. Chrome that carries meaning (10 pages)

The title bar or frame edge holds a label, a story beat or the real app's identity.
- www-warp-dev s00: OS chrome replaced by a caption bar `[ fig. 1 — the factory ]` in 11px mono.
- hex-tech s02: a dashed mono tab "Chat with the Hex Agent" sits on the window's top edge. Third-party windows are titled "Slack" and "Hex CLI".
- www-tines-com s00: a video scrubber bar (`0:01 / 2:25`, "YOUR WORKSPACE" pill) sits behind the window top.
- ramp-com s06 to s08: each artefact keeps its native chrome (Gmail compose bar, green Excel title bars, grey PDF viewer, browser dots).
- neon-com s05: 28px mono title bars with the domain "anything.com" and a boxed X.
- incident-io s01 and cal-com s00: a full macOS desktop with menu bar, notch and dock.
- cursor-com s00: titles "Cursor Desktop" and "Cursor CLI" plus a grey "Get Cursor" link.
- linear-app-agents s00: a title bar with an "Opus 5.5" model chip.
- www-notion-com-product-calendar s02: a real menu bar over a blurred wallpaper.

### P11. Device frames

- **Built in code (6):** stripe-com-connect (soft pale rim, no notch), cursor-com (dark bezel divs with an island), incident-io (rounded body with shadow, thin black bezel in s08), clickup-com (glass rim, open at the bottom), plaid-com (thick brand-colour border), clerk-com (grey phone object).
- **Raster renders (7):** www-lemonsqueezy-com, culturedcode-com-things, www-granola-ai, www-notion-com-product-calendar, mercury-com, www-slash-com, stripe-com (terminal PNG).

Pages that draw a phone in code keep it simple: rim, radius, maybe an island. None draws side buttons.

### P12. Borders that move or carry a gradient (11 pages)

stripe-com-radar (travelling gradient ring), stripe-com-billing (rotating conic toast border, hover-lit border), clickup-com (border beam, gradient Memory card edge), superhuman-com (2px gradient focus ring), attio-com (conic sweep on a pill), plaid-com (rainbow ring button), www-raycast-com-pro (gradient-border pill), linear-app (border revealed only near the pointer), www-framer-com (radial-masked blue border with `plus-lighter`), trigger-dev (partial border fading along its length), www-slash-com (top-lit hairline).
Each page uses it on one or two elements, never on every card.

### P13. Frames that do not close (about 18 pages)

Radius only on the visible corners (`12px 12px 0 0`, or `12px 0 0 0`), with the frame cut by its tile, or the bottom dissolved by a mask.
Pages: vercel-com-products-observability, windsurf-com, www-notion-com-product-ai, www-notion-com-product-calendar, www-campsite-com, stripe-com-billing, linear-app, www-raycast-com-pro, www-lemonsqueezy-com, plaid-com, clickup-com, dub-co, betterstack-com, attio-com, mercury-com, www-plain-com, www-weavy-ai, superhuman-com.

### P14. Tactile bevels: keys, buttons, wells (8 pages)

Raised things get a dark bottom inset; pressed things get an inner shadow at the top.
Pages: zed-dev (buttons, pressed code cards), www-raycast-com (keycaps), arc-net (keycaps, recessed tiles), tuple-app (keycaps), cal-com (pressed code block), mercury-com (debossed versus raised toggles), betterstack-com (CTA), www-cloudflare-com (white inset lip on orange slabs).

### P15. Radius families

- **Small, 4 to 8px:** the Stripe pages (6 and 8), hex-tech (6), render-com (4), zed-dev (6), amie-so (6), vercel-com (6 to 8), ramp-com (4 to 6), www-lemonsqueezy-com (4). Fintech and precise dev tools.
- **Medium, 10 to 16px:** cursor-com (10), windsurf-com (10 to 12), linear-app (12), tuple-app (12), loops-so (14), attio-com, polar-sh, clerk-com, www-gitbook-com, betterstack-com (16).
- **Large, 18 to 28px:** www-raycast-com (19 frame, 26 window), www-granola-ai (24 and 28), resend-com (16 to 24), www-notion-com-product-ai (about 24 to 28), readme-com (26.4), www-tines-com (21.8), www-framer-com (18 and 25), cal-com (22 and 28). Consumer feel, AI and notes.
- **Square:** www-warp-dev, neon-com, customer-io. Engineering-figure brands.

---

## 2. The techniques, with real values

### 2.1 Rings (the edge)

| Page | Ring | Notes |
|---|---|---|
| cursor-com s00 | `0 0 0 1px oklab(text / .1)` | Ring as spread shadow, in the text colour |
| hex-tech s02 | `0 0 0 1px rgba(49,38,59,.32)` front, `.22` behind | Strong violet-ink ring; reads crisp on noisy paper |
| attio-com s00 | `0 0 0 1px rgba(11,13,24,.06)` | First layer of a five-layer stack |
| windsurf-com s05 | `0 0 0 1px rgba(0,0,0,.08)` | Ring instead of border |
| zed-dev s00 | `0 0 0 1px rgba(205,208,213,.6)` | Light cool grey |
| www-plain-com s06 | `0 0 0 1.62px #e8e6e1` | Ring alone, no blur at all |
| vercel-com s05 | `0 0 0 1px rgba(0,0,0,.08), 0 2px 2px rgba(0,0,0,.04), 0 0 0 1px #fafafa` | Last ring is page colour: it separates the bubble from neighbours |
| mixpanel-com s00 | `inset 0 0 0 1px #eaeaea` | Inset hairline on chart cards |
| linear-app s09 | `inset 0 0 0 1px rgb(35,37,42)` | Dark inset hairline |
| neon-com s01 | `0 0 0 1px lab(100 0 0 / .05)` | 5% white ring on `#111315`, square corners |
| amie-so s04 | absolute overlay with `inset 0 0 0 1px rgba(0,0,0,.1)` | Ring sits **above** the image so screenshots never cover it |
| dub-co s06 | inner 1px `rgba(0,0,0,.2)` border masked `linear-gradient(rgba(0,0,0,.667), #000)` | Rim stronger at the bottom than the top |

Why a spread-shadow ring and not a border: it adds no layout size, stacks with drop layers in one property, and follows the radius exactly.

### 2.2 Shadow stacks (the lift)

| Page | Stack | Use |
|---|---|---|
| stripe-com-tax (XL) | `0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)` | Largest card on the page (s00, s10, s11) |
| stripe-com-tax (medium) | `0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3)` | Paired cards (s08) |
| stripe-com-tax (small) | `0 2px 5px -1px` at the same colours | Connector beads, pills |
| stripe-com-payments s00 | `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` | Lift on sides and bottom only |
| stripe-com-radar s00 | `0 15px 40px -2px rgba(0,55,112,.1), 0 5px 20px -2px rgba(0,59,137,.04)` | Blue-tinted float |
| stripe-com s01 | glass window `0 15px 35px rgba(23,23,23,.08)`, inner page `0 3px 6px rgba(23,23,23,.06)` | Two levels inside one frame |
| hex-tech s02 | `0 0 0 1px rgba(49,38,59,.32), 0 103px 103px rgba(49,38,59,.12), 0 26px 57px rgba(49,38,59,.15)` | Back windows drop to `.03–.09` and `.05–.10` |
| cursor-com s00 | `0 0 0 1px oklab(… / .1), 0 28px 70px rgba(0,0,0,.14), 0 14px 32px rgba(0,0,0,.1)` | Same on every window |
| cursor-com s03 | `0 22px 70px 4px rgba(0,0,0,.3), 0 0 0 .5px rgba(0,0,0,.15)` | The one window that should feel nearest |
| loops-so s00 | `inset 0 0 0 1px #DAD9D6, 0 1px 2px -1px rgba(33,32,28,.05), 0 24px 48px -24px rgba(33,32,28,.22)` | Hero shell |
| loops-so s02 | `0 1px 2px rgba(0,0,0,.024), 0 18px 44px rgba(0,0,0,.055), inset 0 1px 0 rgba(253,253,252,.9)` | Card shell, with a top highlight |
| incident-io s01 | `0 20px 50px -12px rgba(22,22,24,.16), 0 4px 6px rgba(22,22,24,.04)` | Window and phone; the chat card gets the lighter `0 16px 25px -5px .06` |
| attio-com s00 | `0 0 0 1px rgba(11,13,24,.06), 0 1px 2px .024, 0 3px 6px .03, 0 8px 14px .035, 0 16px 28px .04` | Five layers, alphas 2.4 to 4% |
| clerk-com | `0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px, 0 3px 3px -1.5px, 0 6px 6px -3px, 0 12px 12px -6px, 0 24px 24px -12px` all `.05` | Geometric ramp: each layer doubles |
| www-campsite-com s03 | `0 3px 6px -3px, 0 2px 4px -2px, 0 1px 2px -1px, 0 1px 1px -1px, 0 1px 0 -1px` all `rgba(0,0,0,.05)` plus `1px solid rgba(0,0,0,.1)` | Micro stack that hugs the bottom edge |
| www-notion-com-product-ai | `0 4px 18px .04, 0 2px 7.8px .027, 0 .8px 2.9px .02, 0 .175px 1px .01` plus `1px rgba(0,0,0,.08)` | Barely there |
| windsurf-com s02 | `0 18px 40px -16px rgba(0,0,0,.18)` plus `1px rgba(0,0,0,.08)` | Popover: `0 12px 28px -8px .18, 0 2px 6px .06` |
| polar-sh s00 | `0 16px 40px -12px rgba(0,0,0,.75)` | Dark window on a photo |
| www-raycast-com s02 | `0 16px 48px 8px rgba(0,0,0,.2), 0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8)` | Dark window: tight contact plus long throw |
| linear-app s07 | `0 2px 32px rgba(0,0,0,.25)` with a 12% white border | Floating dark panel |
| linear-app s09 | `0 0 32px rgba(8,9,10,.8)` | A dark halo, in page colour, to separate the front panel from the one behind |
| linear-app-customer-requests s05 | `rgba(8,9,10,.8) 0 8.576px 12.863px, rgba(8,9,10,.7) 0 0 68.604px` | Page-coloured toast shadow |
| www-cloudflare-com s07 | `0 4px 60px rgba(255,80,10,.06), 0 2px 12px rgba(0,0,0,.03)`; prompt box `0 4px 100px rgba(255,80,10,.1)` | Orange glow instead of grey |
| zed-dev s00 | `6px 6px 0 rgba(7,77,207,.04)` | A hard offset shadow, once, on a cookie card |

Shadow colour follows the page ink in 15 pages: Stripe `50,50,93`, Radar `0,55,112`, Hex `49,38,59`, incident.io `22,22,24`, Loops `33,32,28`, Attio `11,13,24`, Cal.com `15,35,75`, Superhuman `71,69,67`, Granola `71,67,42`, Mixpanel `21,0,64` and `31,32,35`, Clerk `34,42,53`, Arc `120,0,20`, Zed `110,115,125`, Cloudflare orange, Render purple.

### 2.3 Double frames

| Page | Outer | Gap | Inner |
|---|---|---|---|
| stripe-com s01, stripe-com-radar s06 | `rgba(248,250,253,.45)`, `blur(12px)`, radius 6px | about 5px (Radar: 983 wide window, 971 page) | white, radius 6px, `0 3px 6px rgba(23,23,23,.06)` |
| mixpanel-com s04 | `rgba(250,250,250,.5)`, radius 16px | 4px | white, radius 12px |
| loops-so s00 | `#F1F0EF`, radius 19.98px, inset `#DAD9D6` ring | about 8px | `#FDFDFC`, `1px #E9E8E6`, radius 12px, `0 1px 2px rgba(33,32,28,.04)` |
| incident-io s01 | `rgb(241,235,226)`, radius 15.4px, `1px rgba(22,22,24,.08)` | title bar plus a few px | white pane |
| www-warp-dev s00 | `rgb(246,245,251)`, `1px rgba(26,21,34,.12)`, square, 38px caption bar | 16px | white well, same border, square |
| cal-com s05 | radius 22px | 8px | `#f3f4f6`, radius 18px, inset 1px ring |
| dub-co s00 | `1px rgb(229,229,229)`, radius `20px 20px 0 0` | 13px | white, `1px rgb(212,212,212)`, radius 12px, `drop-shadow(0 1px 1px rgba(0,0,0,.05))` |
| www-gitbook-com s00 | `rgba(28,25,23,.06)`, `blur(5px)`, radius 16px, `0 4px 12px rgba(0,0,0,.15)` | about 8px | white sheet |
| linear-app s00 | `rgb(16,17,18)`, `1px rgba(255,255,255,.08)`, radius 12px | about 4px | radius 8px, `rgba(255,255,255,.01)`, `1px rgba(255,255,255,.05)`, `0 0 0 2px rgba(0,0,0,.2)` |
| polar-sh s00 | `rgb(9,9,9)`, `1px rgb(24,24,24)`, radius 16px | 6 to 8px | `rgb(17,17,17)` panels, radius about 12px |
| retool-com s00 | prompt `#E9EBDF`, radius 20px, `0 68px 116px rgba(0,0,0,.35)` | 10px | (ring outside) radius 24px |
| www-granola-ai s07 | white, radius 28px | 8px | (halo) `0 0 0 8px rgba(71,67,42,.05)` |

**Radius nesting.** When the gap is under about 10px, set inner radius = outer radius − gap. Mixpanel 16/12 with 4px, Framer 25/15 with 10px padding, Cursor's phone 44/40 with a 4px bezel, Linear 12/8 with about 4px. With a wide gap (Dub 13px, Warp 16px) the two frames read as separate objects and the rule matters less. Stripe keeps 6/6 at small sizes, where the mismatch is too small to see.

### 2.4 Glass

| Page | Fill | Blur | Edge and shadow |
|---|---|---|---|
| stripe-com s01 | `rgba(248,250,253,.45)` | `blur(12px)` | `0 15px 35px rgba(23,23,23,.08)`; URL pill `rgba(255,255,255,.38)`, radius 16px |
| mixpanel-com s04 | `rgba(250,250,250,.5)` | none needed | `inset 0 0 0 .5px rgba(255,255,255,.2), 0 0 0 .5px rgba(255,255,255,.2), inset -2px -2px 4px rgba(0,0,0,.05), inset 2px 2px 2px #fff, 0 8px 40px rgba(0,0,0,.1)` |
| clickup-com s16 | `rgba(238,239,241,.2)` | `blur(2px)` | `1px rgba(238,239,241,.4)`, radius `18px 18px 0 0`, 1.7px white inner top line |
| www-tines-com s00 | (SVG window) | `blur(16px) saturate(1.3)` | radius 21.8px, hairline lilac borders |
| attio-com s00 | `oklab(0.967 … / 0.8)` | `blur(12px)` | the five-layer stack |
| hex-tech s02 | `linear-gradient(rgba(254,249,249,.55), rgba(242,241,243,.5))` | | 10px radius around a 6px white window |
| superhuman-com s00 | `linear-gradient(210deg, rgba(255,255,255,.15), transparent 30%)` over `linear-gradient(rgba(40,22,71,.3), rgba(40,22,71,.2))` | `blur(12px)` | radius 16px, 24px for pills |
| cal-com s00 | white at `.52` | `blur(30px) saturate(1.8)` | `inset 0 -1px 0 rgb(222,225,230)` (menu bar) |
| arc-net s05 | `linear-gradient(rgba(245,245,245,.84), …), linear-gradient(#fff 80px, transparent 200px)` | | `1px rgba(60,60,67,.29)`, `0 20px 50px rgba(0,0,0,.27), inset 0 1.5px 0 rgba(255,255,255,.5)` |
| www-raycast-com s02 (frame) | `rgba(0,0,0,.44)` plus `radial-gradient(85.77% 49.97% at 51% 5.12%, rgba(255,150,150,.11), rgba(222,226,255,.08) 45.83%, rgba(241,242,255,.02))` | `blur(2px)` | `1px rgba(255,255,255,.08)`, radius 19px, `0 0 40px 20px rgba(255,255,255,.03), inset 0 .5px 0 rgba(255,255,255,.3)` |
| www-raycast-com s02 (window) | `linear-gradient(rgba(17,18,23,.96), rgba(17,18,23,.98))` | `blur(30px)` | the four-shadow stack, radius 26px |
| www-raycast-com s02 (pills) | `linear-gradient(rgba(255,255,255,.15), .12 20%, .12 80%, .15)` | `blur(24px) saturate(1.5)` | `mix-blend-mode: plus-lighter`, `0 0 0 .5px rgba(0,0,0,.25)`, radius 18px |
| hex-tech s01 (bubbles) | `rgba(253,253,253,.4)` | `blur(7.5px)` | `inset 0 0 11px rgba(0,0,0,.05), 0 0 0 1px rgba(0,0,0,.06)` plus three small drops |
| clickup-com s08 (dark pills) | `rgba(226,232,255,.04)` | `blur(5px)` | `1px rgba(226,232,255,.1)`, 40px circle |
| ramp-com (pill on video) | `rgba(33,33,33,.2)` | `blur(12px)` | `1px rgba(255,255,255,.2)` |
| mercury-com (pause button) | `rgba(175,178,206,.2)` | `blur(20px)` | `1px rgba(175,178,206,.36)` |

What makes glass read: a visible colour field behind it (Stripe's blurred blobs, Tines' flowers, Mixpanel's mesh, Superhuman's video, Raycast's red ribbons), a thin rim rather than a whole glass card, an inner highlight, and an opaque sheet inside so the content stays sharp.

### 2.5 Edge highlights

- **Inset top line, light pages:** loops-so `inset 0 1px 0 rgba(253,253,252,.9)`; cal-com `inset 0 1px 0 #fff` on every raised item; arc-net `inset 0 1.5px 0 rgba(255,255,255,.5)`; mixpanel-com `inset 2px 2px 2px #fff` with `inset -2px -2px 4px rgba(0,0,0,.05)` (light top-left, dark bottom-right).
- **Inset top line, dark pages:** www-raycast-com-pro `inset 0 1px 0 rgba(255,255,255,.1)`; www-raycast-com navbar `inset 0 1px 1px rgba(255,255,255,.15)`; clerk-com `inset 0 1px 0 rgba(255,255,255,.025)` (barely visible, still felt); railway-com `1.5px` inset ring `rgba(255,255,255,.2)` on the 16px stage.
- **Hairline that fades down:** www-slash-com: child `div` with `1px solid rgba(255,255,255,.6)`, `mask: linear-gradient(#fff, transparent)`, `mix-blend-mode: overlay`, on a `linear-gradient(201deg, #121317 13.96%, #0b0c0e)` tile, radius 10px, no box-shadow.
- **Top spotlight:** resend-com `radial-gradient(70% 80% at 50% 0, rgba(255,255,255,.06) 3%, transparent 70%)` on every card, plus a brighter hairline at the top centre; the editor window adds `radial-gradient(41% 8.3% at 50% 0, rgba(255,255,255,.1), transparent)`.
- **Top-lit fill:** clickup-com `linear-gradient(rgba(226,232,255,.02), transparent 40%)` on a `rgb(3,3,3)` pill.
- **Lip on a coloured slab:** www-cloudflare-com `inset 1px 6px 6px rgba(255,255,255,.2), 0 4px rgba(0,0,0,.02)`.
- **Light object on dark:** www-raycast-com Download button `rgb(230,230,230)`, `0 0 0 2px rgba(0,0,0,.5), 0 0 14px rgba(255,255,255,.19), inset 0 1px .4px #fff, inset 0 -1px .4px rgba(0,0,0,.2)`.

### 2.6 Dark ladders

| Page | Page | Surface | Raised | Edge |
|---|---|---|---|---|
| linear-app | `#08090A` | `rgb(15,16,17)` / `#0F1011` | `rgb(25,26,27)` toasts | `rgb(35,37,42)` inset, or white at 5 / 8 / 12% |
| polar-sh | black | `rgb(9,9,9)` shell | `rgb(17,17,17)` panels | `1px rgb(24,24,24)` |
| www-framer-com | `#000` | `rgb(17,17,17)` | `rgb(31,31,31)` bubbles | contrast only, no outer shadow |
| www-raycast-com-pro | near black | `linear-gradient(137deg, #111214, #0c0d0f)` | glass window `#111217` at 96–98% | `1px rgba(255,255,255,.06)` + top inset `.1` |
| clerk-com s02 | dark | `rgb(33,33,38)` cards | `rgb(47,48,55)` objects | inset `.025` white |
| railway-com | dark field | `#13111c` window | `rgb(38,38,52)` cards | `1px rgb(51,50,62)` |
| betterstack-com | `#0B0C14` | `#0F101A` | `#171926` inner windows | `1px rgba(147,157,184,.1)` |
| resend-com | `#000` | `#101010` to `rgba(0,0,0,.8)` | | `1px rgba(214,235,253,.19)` |
| clickup-com s07 | `#000` | `linear-gradient(#111 24%, #000)` | | `1px #2a2a2a` or `#191919` |
| trigger-dev | `#121317` | `#1e2128` tooltip | `#202226` inner card | `1px #1c1e21` / `#2a2c31` |
| tuple-app s07 | `#27272a` | `#35353b` | `#3f3f46` keys | `1px #52525b` |

Steps between page and surface are small: 1 to 4% luminance. The edge does most of the work.

### 2.7 Chrome values

- **Coloured traffic lights:** zed-dev 10px circles, 6px gaps, `#ff5c57 #ffbb2e #38c149`. arc-net 13px, 20px apart, `#ff5f57 #febc2e #28c840`, each with `inset 0 0 0 .5px rgba(0,0,0,.12)`. windsurf-com 12px, `#FF544E #FFBB00 #00C926`. www-raycast-com 12px, `#ff5f57 #febc2e #28c840`. resend-com 12px. www-framer-com 14px. hex-tech an SVG strip 44x12.
- **Muted dots:** cursor-com three 10px dots in the text colour at 10% (20% on the CLI window). stripe-com three grey dots plus a URL pill with a lock and a real domain ("roastery.com/checkout", "dashboard.stripe.com"). loops-so three faint dots, back and forward, breadcrumb "Home / Loops". x-ai pale grey dots, centred grey title, a grey "Draft" pill. culturedcode-com-things and www-notion-com-product-calendar hollow outline dots.
- **Bars:** neon-com 28px mono title bar `#2a2a2a`. www-warp-dev 38px caption bar, padding 8px 16px, 22x22 control square. www-tines-com 44px transport bar, radius `22px 22px 0 0`, behind the window. cal-com menu bar 30px tall.
- **No chrome:** linear-app (no dots, no title bar; the app's own sidebar and header are the frame), dub-co, polar-sh (a slim header with the logo), stripe-com-tax and stripe-com-payments (a plain white card).

### 2.8 Phones

| Page | Body | Screen | Shadow | Notes |
|---|---|---|---|---|
| stripe-com-connect s00 | 271x541, `#f6f9fc`, radius 37px | 255x525, radius 32px | `rgba(50,50,93,.25) 0 44px 89px -18px, rgba(0,0,0,.3) 0 26px 54px -26px, rgba(10,37,64,.35) 0 -2px 4px inset` | No notch; the inset bottom line gives the rim thickness |
| cursor-com s07 | 300x650, `rgb(58,58,60)`, radius 44px | 292x642, radius 40px, 1px ring | none | Black pill island; cut off by the card bottom |
| incident-io s01 | 203x441, radius 23px | gradient lock screen | `0 20px 50px -12px rgba(22,22,24,.16)` | In s08: black 2–3px bezel, radius about 30px |
| clickup-com s16 | radius `45px 45px 0 0` | dark app UI | `rgb(79,79,79) 0 8px 20px` | Glass rim `rgba(238,239,241,.2)`, `1px rgba(238,239,241,.4)`; overlaps the desktop's right edge |
| plaid-com s03 | thick deep purple or green border | white sheet | | Cropped by the tile bottom; white cards overlap the bezel |

Scene cards that enter from a phone's lower edge match its corners: stripe-com-connect uses radius `8px 8px 27px 27px`.

### 2.9 Borders that move

- **Travelling ring:** stripe-com-radar s01: a 1512x1512 `linear-gradient(to right, #533AFD, #B9B9F9 50%)` rotates behind a 1008x408 box (radius 6px), masked to a 1px ring with two `linear-gradient` mask layers and `mask-composite: exclude`. A white title chip breaks the top edge.
- **Border beam:** clickup-com: a 620px `conic-gradient` square clipped to a 1px ring by the same double mask, rotated by animation. Colours from its glow: `conic-gradient(from -39deg, #0091ff, #fa24ce 135deg, #fc6d7b, #fd9a46, #f687c6, #4fb9fa)`.
- **Rotating toast border:** stripe-com-billing s02: `conic-gradient(#533afd 0, #f72df3 33%, #e5edf5 50%, #e5edf5 75%, #533afd)` animated by keyframes.
- **Hover-lit border:** stripe-com-billing: a 522px radial gradient (indigo, magenta, orange) behind an inset `#f8fafd` div, so only the 1px edge shows, and it moves on hover.
- **Pointer shine:** linear-app s09: a 1px 8% white border with `mask: radial-gradient(200px 200px at 0% 51.4%, #000 0%, rgba(0,0,0,.6) 30%, rgba(0,0,0,.2) 50%, transparent 70%)`; the mask centre follows the pointer.
- **Selection glow:** www-framer-com: a 1px blue border with a radial mask and `mix-blend-mode: plus-lighter`, so it glows in one spot.

### 2.10 Halo rings and selected states

- www-granola-ai s07: `0 0 0 8px rgba(71,67,42,.05)` on a white 28px card.
- hex-tech s05: prompt pill `0 0 0 1px rgb(206,161,166), 0 0 0 5px rgba(49,38,59,.03), 0 4px 7px rgba(49,38,59,.05)`.
- mixpanel-com s07: selected KPI card `inset 0 0 0 1.5px #7856ff, 0 0 0 4px rgba(120,86,255,.14)`; unselected `inset 0 0 0 1px #e9e9e9, 0 6px 20px -8px rgba(31,32,35,.16)`.
- render-com s00: active node `0 0 0 3px rgb(108 53 245 / .14)` plus `1px #6c35f5` border.
- www-plain-com s07: satellite tiles `0 0 0 4px rgb(232,230,225)`.
- customer-io: CTA `0 0 0 4px oklch(0.9263 0.136 145.2)` round a teal pill.

### 2.11 Motion on frames

- polar-sh: entry rise 700ms `cubic-bezier(0.2,0.8,0.2,1)`, 150ms delay.
- stripe-com-connect s05: the active card scales to 1.018 while a second layer `0 60px 100px rgba(50,50,93,.15)` fades in.
- arc-net s05: windows crossfade from scale .98 to 1.
- mixpanel-com: tooltips pop from scale .94 and `translateY(8px)`.
- www-warp-dev: hover is `translateY(-2px)` plus a blue border at .15s.
- www-slash-com: hover `scale(1.02)`, and the other cards get a `rgba(0,0,0,.2)` dimmer.
- linear-app-customer-requests: hover `filter: brightness(1.5)`.
- www-withorb-com: hover raises the shadow to `0 4px 16px rgba(0,0,0,.15)`.
- hex-tech s13 and loops-so: hover changes only the ring and shadow (`transition: box-shadow`).
- cal-com: step crossfades use `blur(2px)` and scale .985.

### 2.12 Light versus dark

| | Light pages | Dark pages |
|---|---|---|
| Page colour | off-white: `#F6F9FC` (Stripe), `#F8FAFD` (Radar), `#F9F9F8` / `#FDFDFC` (Loops), `#F2F1ED` (Cursor), `#F5F4F2` (Plain), `#FAFAFA` (Vercel, Dub) | `#08090A` (Linear), `#040406` (Slash), `#000` (Resend, ClickUp), `#0B0C14` (Better Stack), `#121317` (Trigger.dev) |
| Frame surface | `#FFF` or warm `#FDFDFC`, `#F7F7F2` | 1 to 4 steps lighter: `#0F1011`, `rgb(17,17,17)`, `#111217`, `rgb(33,33,38)` |
| Edge | ink ring 6 to 10% (`0 0 0 1px rgba(ink,.06–.10)`); up to 32% on noisy paper (Hex) | white hairline 5 to 12%, or tinted (`rgba(214,235,253,.19)` Resend), or a 0.5px black ring outside (Raycast) |
| Lift | long tinted negative-spread shadow, 12 to 25% alpha | lighter surface plus top highlight; black or page-colour shadow at 70 to 80% only where layers overlap |
| Highlight | `inset 0 1px 0 #fff` at 90 to 100% | `inset 0 1px 0 rgba(255,255,255,.1)`, `.025` on Clerk, masked `.6` overlay on Slash, `.06` radial spotlight on Resend |
| Glass | `rgba(248,250,253,.45)` + `blur(12px)` over colour | `rgba(0,0,0,.44)` + faint pink-lavender radial; white `.12–.15` pills with `plus-lighter` |
| Colour | in the shadow tint (Cloudflare orange halo) | in glows: ClickUp conic `blur(19–43px)`, Railway five-layer blue, Resend green radial |
| Stage | gradient, photo, paper noise | must be lit: a lit floor (Linear), a photo (Polar), a painted sky (Railway), a ribbon (Raycast), a spotlight (Resend) |

---

## 3. What separates the best pages from the rest

**1. One frame system, reused everywhere.**
Loops puts every illustration in one shell: 14px radius, `1px #E9E8E6`, the same three-layer shadow with a top highlight, and a Human/Agent header (loops-so s02 to s06). Cursor uses one window component on every scene: 10px radius, three 10% dots, centred title, grey action link (cursor-com s00 to s05). Polar reuses one dark shell on four illustrations (polar-sh s00, s06, s08, s09). Stripe uses the same frosted browser window across the family (stripe-com s01 and s11, stripe-com-radar s06, stripe-com-billing s00). The page reads as one product, lit by one sun.

**2. Shadow weight means something.**
Stripe Tax gives the XL shadow to the largest card and the medium one to paired cards (stripe-com-tax s00, s08, s10). Hex lowers the shadow alpha on windows further back (hex-tech s02). incident.io gives the window and phone a 50px blur and the chat card a 25px one (incident-io s01). Ramp leaves big documents flat and shadows only the floating bubbles (ramp-com s06 to s08). Linear skips shadows and dims the rear layers to 30 to 60% opacity (linear-app s04). Weaker pages give every card the same lift.

**3. Material carries meaning.**
Hex makes its own window opaque white and the third-party Slack and CLI windows glass (hex-tech s02), so the material says whose app it is. Mercury debosses the off toggles and raises the on toggle (mercury-com s12). ClickUp puts a coloured glow only under the card that matters (clickup-com s08). Ramp keeps each artefact's native chrome so you know at a glance which app it came from (ramp-com s06).

**4. Glass sits on colour.**
Stripe's rim shows the orange gradient through it (stripe-com s01). Tines blurs real flowers (www-tines-com s00). Mixpanel's 4px rim picks up the purple mesh (mixpanel-com s04). ClickUp's phone and desktop rims show the pink-blue gradient (clickup-com s16). In each case the glass is a thin rim and the content sits on an opaque sheet. Arc builds a very careful glass window (arc-net s05), but on a flat white page it reads as light grey.

**5. Dark frames are drawn with light.**
Linear uses a 1px 8% white border, an inner view with a 5% border, and a 2px dark ring between them (linear-app s00). Raycast uses a 0.5px black ring and a 30% white top inset (www-raycast-com s02). Slash uses a hairline that fades from the top (www-slash-com s03). Resend lights each card from above (resend-com s07). Each also gives the dark window a lit stage: Linear's lit floor, Polar's grey dune photo (polar-sh s00), Railway's painted sky (railway-com s01), Raycast's red ribbon. Better Stack, by contrast, puts identical hairline cards with baked JPG pictures on flat navy (betterstack-com s02), and nothing lifts them.

**6. Chrome is quiet, or it carries a label.**
Cursor's dots are 10% of the text colour (cursor-com s00). Stripe's are grey and the URL pill holds a real domain (stripe-com s01). Linear has no chrome at all (linear-app s00). Warp turns the title bar into a figure caption (www-warp-dev s00). Hex hangs a dashed mono tab on the window (hex-tech s02). Tines puts a video scrubber where the title bar would be (www-tines-com s00). Of the 13 pages scoring 8 or 9, nine use muted dots or no chrome. Windsurf (score 6) shows the opposite: a generic white window with full-colour lights on a blurred photo tile (windsurf-com s02), well finished but interchangeable.

**7. Frames do not close.**
Windsurf rounds only the top-left corner (`12px 0 0 0`) and lets the window run off the tile (windsurf-com s02). Notion Calendar rounds only the top (`12px 12px 0 0`, www-notion-com-product-calendar s07). Railway's window runs off the viewport bottom (railway-com s00). Resend and Raycast dissolve window bottoms with masks (resend-com s07, www-raycast-com s02). A frame that closes on all four sides in the middle of a stage looks like a sticker.

**8. The finish is in small numbers.**
0.5px rings (Raycast), 1.62px rings (Plain), alphas of .024 and .055 (Loops), spreads of -24px and -30px (Loops, Stripe), 103px shadows at 12% (Hex). An agent's defaults (`1px solid #ddd`, `0 10px 30px rgba(0,0,0,.2)`) never land on these.

**Frames are necessary, not sufficient.**
Stripe Payments uses Stripe Tax's exact shadow and scores 6 (stripe-com-payments s00): a plain card, no rim, no stage. Arc has one of the best glass recipes and scores 5. Better Stack has a clean shell and scores 6. The frame finishes an illustration; it cannot carry a thin one.

---

## 4. Mistakes that make frames look flat, cheap, generic or AI-made

1. **One black blur shadow** like `0 10px 30px rgba(0,0,0,.3)`, with no ring. It makes a grey smudge on all four sides. Use a ring plus a tinted, negative-spread stack.
2. **A solid grey border and a big shadow together**, both strong. Two competing edges look muddy. Pick a ring at low alpha, then a soft lift.
3. **Pure black shadows on warm paper.** Loops, Granola and Superhuman tint theirs with the page ink (`33,32,28`, `71,67,42`, `71,69,67`). Black looks dirty on cream.
4. **Saturated traffic lights and a full title bar on every window.** The chrome gets louder than the content. Use grey dots at 10 to 15%, or none, unless the window really is a Mac app.
5. **Placeholder titles** like "Untitled" or "App". Use the real app or file name: "Cursor Desktop", "Slack", "Hex CLI", "roastery.com/checkout".
6. **Glass over a flat background.** `backdrop-filter` has nothing to blur, so the card just looks grey.
7. **The glassmorphism template:** a whole card of `rgba(255,255,255,.1)` with heavy blur and a white 1px border on every side. The best glass is a 4 to 6px rim round an opaque sheet.
8. **Same radius inside and outside a small gap.** The corners look swollen. Use inner = outer − gap.
9. **Light-mode frames pasted onto a dark page.** Grey shadows vanish and solid `#333` borders look muddy. Use white-alpha hairlines, a top highlight and a one-step lighter surface.
10. **A dark window on plain black with nothing behind it.** It floats in a void. Add a lit floor, a photo, a glow or a top spotlight.
11. **Every element at the same elevation.** Chips, cards and popovers with one shadow read as flat. Use a ladder and save the strongest lift for one thing.
12. **Gradient borders on many cards.** Rainbow rings everywhere look cheap. Use one moving border per page, on the AI or active element.
13. **Hardware drawn in detail at small size:** notch, speaker, side buttons. It turns into a toy. Things' flat dark bezels with no edge also look like clip art (culturedcode-com-things s02). Keep a phone to rim, radius and maybe an island.
14. **Screenshots inside a frame with the ring underneath.** The image covers the edge. Draw the ring as an overlay on top (amie-so s04).
15. **Only `#000` and `#fff` on dark pages.** Without a ladder (`#08090A`, `#0F1011`, `#191A1B`, `#23252A`) panels merge.
16. **Closed rectangles centred on the stage.** Round only the visible corners and let the frame be cut by its tile or faded by a mask.
17. **Raster device renders and baked screenshots as the whole illustration** (www-lemonsqueezy-com s00, betterstack-com s02). They look finished but cannot match the page's type, data or theme, and cannot animate.

---

## 5. Rules and recipes

### Rules

**Choosing a frame**
1. Pick one frame recipe per page and reuse it in every illustration. Vary content, not chrome.
2. For a hero product window, use a double frame: a rim or shell, a 4 to 16px gap, and an opaque inner sheet.
3. Use glass only when colour, a photo or art sits behind the frame. Otherwise use an opaque tinted shell.
4. Make glass a thin rim (4 to 8px) round an opaque sheet. Do not put text straight on glass unless it is a pill or label.
5. Choose a radius family and keep to it: 4 to 8px for fintech and precise tools, 10 to 16px for most SaaS, 18 to 28px for consumer and AI, square for "technical figure" brands.
6. When the gap is under 10px, set inner radius = outer radius − gap.
7. Round only the corners that are visible. If the frame is cut at the bottom, use `border-radius: R R 0 0`.

**Edges and lift on light pages**
8. Draw the edge as `box-shadow: 0 0 0 1px rgba(INK, .06–.10)`, where INK is the page's text colour. Go up to .2 to .32 only on noisy or textured paper.
9. Lift with two or three layers, the long ones with negative spread: `0 24px 48px -24px`, `0 30px 60px -30px`, `0 20px 50px -12px`.
10. Tint shadows with the page ink or brand navy, never pure black above 20%.
11. Give warm or cream cards a white top line: `inset 0 1px 0 rgba(255,255,255,.9)`.
12. Use a three-step shadow ladder (small, medium, XL). The largest or nearest object gets the XL shadow. Back layers get lower alpha.

**Edges and lift on dark pages**
13. Build three or four near-blacks 1 to 4% apart: page, surface, raised, edge.
14. Draw the edge with a 5 to 12% white hairline (5% for inner panels, 8% for frames, 12% for floating panels).
15. Add a top highlight: `inset 0 1px 0 rgba(255,255,255,.06–.1)`, or a hairline masked to fade downwards.
16. Use black or page-colour shadows (`rgba(8,9,10,.8)`) only to separate a front layer from one behind it.
17. Put colour in light, not surfaces: a blurred glow under the focal card, or a tinted top spotlight.
18. Never leave a dark window on a flat black field. Give it a lit floor, a photo, a glow or a spotlight.

**Chrome**
19. Default to three grey dots at 10 to 15% of the text colour, 10 to 12px, with a centred real title.
20. Use full-colour traffic lights (`#ff5f57 #febc2e #28c840`, 12 to 13px, with an `inset 0 0 0 .5px rgba(0,0,0,.12)` ring) only for a real Mac app or a whole-desktop scene.
21. Or drop OS chrome and let the app's own header be the frame. Or make the bar a label: a figure caption, a mono tab, a scrubber.
22. Put a real domain or file name in the URL pill or title.
23. When showing several apps, give each its own native chrome so the viewer knows which app it is.

**Devices**
24. Draw phones in code with a body, a 4 to 8px rim and a concentric screen radius. Add an island only if the phone is large. Skip buttons and speakers.
25. Crop the phone by its tile, and lift it with the same shadow family as the cards.

**Borders and states**
26. Use at most one moving or gradient border per page, on the element the page is about.
27. Show a selected state with an inset 1.5px brand ring plus a 4px halo at 14%.
28. When an image fills a frame, draw the ring as an overlay above it.

**Motion**
29. Animate elevation, not size: on hover add a shadow layer or raise by 2px, over 150 to 300ms. Lift the active card to scale 1.018 at most.
30. Enter frames with a short rise: 700ms, `cubic-bezier(0.2,0.8,0.2,1)`.

### Recipes

All recipes are plain HTML and CSS. Values come from the pages named; anything we added is marked in a comment. R2 to R15 were rendered in headless Chrome to check them.

#### R1. Frame tokens, light and dark

```css
:root{
  /* light: change INK to the page's text colour */
  --ink: 33,32,28;                  /* Loops warm ink; Stripe uses 50,50,93 */
  --page: #f9f9f8;
  --surface: #fdfdfc;
  --ring: 0 0 0 1px rgba(var(--ink),.10);
  --lift-sm: 0 1px 2px rgba(var(--ink),.04);
  --lift-md: 0 14px 32px rgba(var(--ink),.08), 0 28px 70px -12px rgba(var(--ink),.16);
  --lift-xl: 0 50px 100px -20px rgba(var(--ink),.25), 0 30px 60px -30px rgba(0,0,0,.3);
  --hi-top: inset 0 1px 0 rgba(255,255,255,.9);
}
@media (prefers-color-scheme: dark){
  :root{
    --page: #08090a;                /* Linear ladder */
    --surface: #0f1011;
    --raised: #191a1b;
    --edge-inner: rgba(255,255,255,.05);
    --edge-frame: rgba(255,255,255,.08);
    --edge-float: rgba(255,255,255,.12);
    --hi-top: inset 0 1px 0 rgba(255,255,255,.08);
    --sep: 0 0 32px rgba(8,9,10,.8);   /* only where layers overlap */
  }
}
```

#### R2. Light app window (Cursor, Hex, Windsurf)

```html
<div class="win">
  <div class="win-bar"><i></i><i></i><i></i><b>Cursor Desktop</b></div>
  <!-- real app UI here -->
</div>
```
```css
.win{--ink:33,32,28;background:#fdfdfc;border-radius:10px;overflow:hidden;
  box-shadow:0 0 0 1px rgba(var(--ink),.10),
             0 14px 32px rgba(var(--ink),.08),
             0 28px 70px -12px rgba(var(--ink),.16)}
.win-bar{height:32px;display:flex;align-items:center;gap:6px;padding:0 12px;
  border-bottom:1px solid rgba(var(--ink),.08);font-size:11px;color:rgba(var(--ink),.5)}
.win-bar i{width:10px;height:10px;border-radius:50%;background:rgba(var(--ink),.12)}
.win-bar b{flex:1;text-align:center;font-weight:500;margin-right:46px}
```
For a back window, lower the drop alphas by about half and keep the ring (Hex s02).

#### R3. Light double frame: shell and sheet (Loops)

```html
<div class="shell">
  <div class="shell-bar"><i></i><i></i><i></i><span>Home / Loops</span></div>
  <div class="sheet"><!-- app --></div>
</div>
```
```css
.shell{background:#f1f0ef;border-radius:20px;padding:0 8px 8px;
  box-shadow:inset 0 0 0 1px #dad9d6,
             0 1px 2px -1px rgba(33,32,28,.05),
             0 24px 48px -24px rgba(33,32,28,.22)}
.shell-bar{height:34px;display:flex;align-items:center;gap:6px;padding:0 8px;font-size:12px}
.shell-bar i{width:8px;height:8px;border-radius:50%;background:#d6d5d2}
.sheet{background:#fdfdfc;border:1px solid #e9e8e6;border-radius:12px;   /* 20 - 8 */
  box-shadow:0 1px 2px rgba(33,32,28,.04), inset 0 1px 0 rgba(253,253,252,.9)}
```

#### R4. Frosted double frame over a colour stage (Stripe)

Put it over blurred colour blobs, a gradient or a photo. Without them the glass is wasted.

```html
<div class="stage">
  <div class="blob a"></div><div class="blob b"></div>
  <div class="glass">
    <div class="glass-bar"><i></i><i></i><i></i><div class="url">roastery.com/checkout</div></div>
    <div class="page"><!-- app --></div>
  </div>
</div>
```
```css
.stage{position:relative;overflow:hidden;background:#f6f9fc;padding:32px}
.blob{position:absolute;border-radius:50%;filter:blur(10px)}
.blob.a{width:380px;height:380px;right:-140px;top:-60px;background:radial-gradient(50% 50%,#ff9f43 40%,transparent)}
.blob.b{width:300px;height:300px;left:-120px;bottom:-140px;background:radial-gradient(50% 50%,#f44bcc 40%,transparent)}
.glass{position:relative;border-radius:8px;padding:0 6px 6px;
  background:rgba(248,250,253,.45);
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  box-shadow:0 15px 35px rgba(23,23,23,.08)}
.glass-bar{height:32px;display:flex;align-items:center;gap:5px;padding:0 6px}
.glass-bar i{width:7px;height:7px;border-radius:50%;background:rgba(10,37,64,.15)}
.url{margin:0 auto;width:55%;height:18px;line-height:18px;border-radius:9px;text-align:center;
  font-size:10px;color:#425466;background:rgba(255,255,255,.38)}
.page{background:#fff;border-radius:6px;box-shadow:0 3px 6px rgba(23,23,23,.06)}
```

#### R5. Glass bezel for a card on a loud gradient (Mixpanel)

```html
<div class="bezel"><div class="bezel-in"><!-- chart --></div></div>
```
```css
.bezel{border-radius:16px;padding:4px;background:rgba(250,250,250,.5);
  box-shadow:inset 0 0 0 .5px rgba(255,255,255,.2), 0 0 0 .5px rgba(255,255,255,.2),
             inset -2px -2px 4px rgba(0,0,0,.05), inset 2px 2px 2px #fff,
             0 8px 40px rgba(0,0,0,.1)}
.bezel-in{background:#fff;border-radius:12px}   /* 16 - 4 */
```

#### R6. Dark app frame with a floating panel (Linear)

```html
<div class="lit-floor">
  <div class="lframe"><aside class="lside"></aside><main class="lview"></main></div>
  <div class="lfloat"><!-- chat card --></div>
</div>
```
```css
.lit-floor{position:relative;background:linear-gradient(#08090a 10%,#d0d6e0 100%)}  /* Linear hero floor; Linear adds a radial vignette on top */
.lframe{background:rgb(16,17,18);border:1px solid rgba(255,255,255,.08);border-radius:12px;
  padding:4px;display:flex;gap:4px}
.lside{width:220px}
.lview{flex:1;border-radius:8px;background:rgba(255,255,255,.01);    /* 12 - 4 */
  border:1px solid rgba(255,255,255,.05);box-shadow:0 0 0 2px rgba(0,0,0,.2)}
.lfloat{position:absolute;width:400px;background:#0f1011;border:1px solid rgba(255,255,255,.12);
  border-radius:12px;box-shadow:0 2px 32px rgba(0,0,0,.25), 0 0 32px rgba(8,9,10,.8)}
```
Dim the layers behind the floating panel to 30 to 60% opacity instead of adding more shadow.

#### R7. Dark glass window with glass pills (Raycast)

```html
<div class="rframe">
  <div class="rwin"><!-- app --><div class="rpill">Clipboard History</div></div>
</div>
```
```css
.rframe{border-radius:19px;padding:20px;border:1px solid rgba(255,255,255,.08);
  background:radial-gradient(85.77% 49.97% at 51% 5.12%,
             rgba(255,150,150,.11) 0%, rgba(222,226,255,.08) 45.83%, rgba(241,242,255,.02) 100%),
             rgba(0,0,0,.44);
  -webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);
  box-shadow:0 0 40px 20px rgba(255,255,255,.03), inset 0 .5px 0 rgba(255,255,255,.3)}
.rwin{position:relative;border-radius:26px;
  background:linear-gradient(rgba(17,18,23,.96),rgba(17,18,23,.98));
  -webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px);
  box-shadow:0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4),
             0 12px 32px rgba(0,0,0,.8), 0 16px 48px 8px rgba(0,0,0,.2)}
.rpill{position:absolute;left:12px;bottom:12px;height:36px;line-height:36px;padding:0 14px;
  border-radius:18px;color:#fff;font-size:13px;
  background:linear-gradient(rgba(255,255,255,.15),rgba(255,255,255,.12) 20%,rgba(255,255,255,.12) 80%,rgba(255,255,255,.15));
  -webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);
  mix-blend-mode:plus-lighter;box-shadow:0 0 0 .5px rgba(0,0,0,.25)}
```
Set the frame on something lit, such as a red or brand-colour ribbon behind it.

#### R8. Dark card lit from the top (Slash and Resend)

```html
<div class="dcard"><!-- content --></div>
```
```css
.dcard{position:relative;border-radius:16px;
  background:radial-gradient(70% 80% at 50% 0, rgba(255,255,255,.06) 3%, transparent 70%),
             linear-gradient(201deg,#121317 14%,#0b0c0e)}
.dcard::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  border:1px solid rgba(255,255,255,.6);
  -webkit-mask:linear-gradient(#fff,transparent);mask:linear-gradient(#fff,transparent);
  mix-blend-mode:overlay}
```
No box-shadow. The top edge glows and fades out by the bottom.

#### R9. Phones

Soft rim, no notch (Stripe Connect):
```css
.phone-soft{width:271px;height:541px;border-radius:37px;background:#f6f9fc;padding:8px;
  box-shadow:0 44px 89px -18px rgba(50,50,93,.25), 0 26px 54px -26px rgba(0,0,0,.3),
             inset 0 -2px 4px rgba(10,37,64,.35)}
.phone-soft > .screen{height:100%;border-radius:32px;background:#fff;overflow:hidden;   /* Stripe's value; 29 is exactly concentric */
  -webkit-mask-image:-webkit-radial-gradient(center,#fff,#000)}  /* Safari clip fix */
```
Dark bezel with an island (Cursor):
```css
.phone-dark{position:relative;width:300px;height:650px;border-radius:44px;background:#3a3a3c;padding:4px}
.phone-dark > .screen{height:100%;border-radius:40px;background:#fff;overflow:hidden;
  box-shadow:0 0 0 1px rgba(0,0,0,.4)}
.phone-dark::after{content:"";position:absolute;top:18px;left:50%;width:96px;height:28px;  /* island size is ours; Cursor gives none */
  margin-left:-48px;border-radius:14px;background:#000}
```
Crop either by its tile. For a sheet entering from the bottom, match the corners: `border-radius: 8px 8px 27px 27px`.

#### R10. Shadow ladders

Stripe, three steps:
```css
.lift-sm{box-shadow:0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)}
.lift-md{box-shadow:0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3)}
.lift-xl{box-shadow:0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)}
```
Clerk's soft ramp, each layer doubling:
```css
.ramp{box-shadow:0 0 0 1px rgba(19,19,22,.05),
  0 1px 1px -.5px rgba(19,19,22,.05), 0 3px 3px -1.5px rgba(19,19,22,.05),
  0 6px 6px -3px rgba(19,19,22,.05), 0 12px 12px -6px rgba(19,19,22,.05),
  0 24px 24px -12px rgba(19,19,22,.05)}
```

#### R11. Halo ring and selected state (Granola, Mixpanel)

```css
.halo{background:#fff;border-radius:28px;box-shadow:0 0 0 8px rgba(71,67,42,.05)}
.kpi{background:#fff;border-radius:7px;
  box-shadow:inset 0 0 0 1px #e9e9e9, 0 6px 20px -8px rgba(31,32,35,.16)}
.kpi.is-selected{box-shadow:inset 0 0 0 1.5px #7856ff, 0 0 0 4px rgba(120,86,255,.14)}
```

#### R12. Border beam and pointer shine (ClickUp, Linear)

Use once per page.
```html
<div class="beam-card"><div class="beam-ring"><div class="beam-spin"></div></div><!-- content --></div>
```
```css
.beam-card{position:relative;border-radius:12px;background:linear-gradient(#111 24%,#000)}
.beam-ring{position:absolute;inset:0;border-radius:inherit;padding:1px;overflow:hidden;pointer-events:none;
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)}
.beam-spin{position:absolute;left:50%;top:50%;width:620px;height:620px;margin:-310px 0 0 -310px; /* larger than the card's diagonal */
  background:conic-gradient(from 0deg, transparent 0 70%, #0091ff 80%, #fa24ce 88%, #fd9a46 95%, transparent);
  animation:beam 6s linear infinite}
@keyframes beam{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.beam-spin{animation:none;transform:rotate(200deg)}}
```
Pointer shine on a dark panel:
```css
.shine{position:relative;border-radius:12px;background:#0f1011;box-shadow:inset 0 0 0 1px #23252a}
.shine::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  border:1px solid rgba(255,255,255,.08);   /* Linear's value: barely there on purpose */
  -webkit-mask:radial-gradient(200px 200px at var(--x,0%) var(--y,50%),#000 0%,rgba(0,0,0,.6) 30%,rgba(0,0,0,.2) 50%,transparent 70%);
  mask:radial-gradient(200px 200px at var(--x,0%) var(--y,50%),#000 0%,rgba(0,0,0,.6) 30%,rgba(0,0,0,.2) 50%,transparent 70%)}
```
Set `--x` and `--y` from `pointermove`.

#### R13. Open frame with a ring above the image (Notion Calendar, Amie)

```css
.open{position:relative;border-radius:12px 12px 0 0;background:#fff;overflow:hidden;
  box-shadow:0 4px 18px rgba(0,0,0,.04), 0 2px 7.8px rgba(0,0,0,.027), 0 .8px 2.9px rgba(0,0,0,.02);
  -webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
.open::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}   /* drawn over the screenshot */
```
Anchor it to the bottom of its tile so the cut edge sits on the tile edge, or let the mask do the ending.

#### R14. Bevels: raised, keycap, pressed (Zed, Raycast, Cal.com)

```css
.btn-raised{height:34px;padding:0 14px;border-radius:4px;color:#fff;background:rgb(191,60,39);
  border:1px solid rgba(190,59,39,.6);box-shadow:inset 0 -2px 0 rgb(127,39,26), 0 1px 3px rgb(251,236,234)}
.keycap{width:64px;height:64px;border-radius:12px;color:#e4e4e7;
  background:radial-gradient(75% 75% at 50% 91.9%,#121212,#0d0d0d);
  box-shadow:inset 1px 1px 0 rgba(255,255,255,.2), inset 0 -2px 0 #000, 0 2px 6px rgba(0,0,0,.35)}
.well{border-radius:8px;background:#e5e7eb;box-shadow:inset 0 1px 3px rgba(15,35,75,.16)}
```

#### R15. Depth by stacking on dark (Linear Customer Requests)

Widths step down, each card sits 18px lower, opacity falls.
```css
.toast{position:absolute;left:50%;height:85px;border-radius:12px;background:rgb(25,26,27);
  border:1px solid rgb(35,37,42);
  box-shadow:rgba(8,9,10,.8) 0 8.576px 12.863px, rgba(8,9,10,.7) 0 0 68.604px}
.toast:nth-child(1){width:366px;margin-left:-183px;top:72px;opacity:0}   /* waiting to come in */
.toast:nth-child(2){width:388px;margin-left:-194px;top:54px;opacity:.1}
.toast:nth-child(3){width:409px;margin-left:-204px;top:36px;opacity:.4}
.toast:nth-child(4){width:431px;margin-left:-215px;top:18px;opacity:.7}
.toast:nth-child(5){width:453px;margin-left:-226px;top:0}               /* front, last in the DOM */
```
To animate a new toast in, shift every card one step (width, top, opacity) with a transition. Depth comes from opacity and width, not from more shadow.
