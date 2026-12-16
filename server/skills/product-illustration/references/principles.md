# What makes a product illustration outstanding

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


A synthesis of the "outstanding" and "weaknesses" notes from 59 page studies. 57 pages were scored (2 were not: amie-so, linear-app-agents). Together they hold 407 illustrations, and 281 of them are built in code.

Score tiers: 9 (1 page), 8 (12), 7 (30), 6 (12), 5 (2).

Screen references are `slug sNN`, 2880 x 1800 screens read with `board_design_guide`. Screens marked "checked" are ones I opened myself to confirm the claim. The rest come from the page studies. The recipes in section 7 were rendered in Chrome to confirm they work.

"Stripe family" means the six Stripe pages (stripe-com, -billing, -connect, -payments, -radar, -tax).

How the counts work: I searched each page's notes and index entry for each pattern. The counts are close, not exact. Treat them as plus or minus 3.

---

## The short version

1. Show the real product. Invent one customer, and make the numbers add up.
2. Build it in HTML, CSS and SVG, not as a screenshot.
3. Put one idea in each picture. Draw the relation (a connector, a pill, a callout). Do not leave it to the caption.
4. Make one thing the brightest, sharpest and nearest in the illustration (never louder than the section's headline). Push the rest back with dimming, fades and smaller shadows.
5. Let the picture leave its frame. Crop it at an edge and fade it with a mask.
6. Use one house recipe: one shell, one shadow scale, one radius family, one accent.
7. Tint shadows with the page ink or the brand hue. Pull them in with negative spread.
8. Light the stage with the brand colour, and let the UI borrow that colour once.
9. The still frame must be finished. No empty box waits for a scroll trigger.
10. Make one thing readable at 1x in every scene. Real UI sizes (11 to 13px) are fine as texture, but the number that matters must be read without zooming.

---

## 1. The patterns

"8+" is the share of the 13 pages scoring 8 or 9. "Rest" is the share of the other 46 (44 scored, plus the 2 unscored).

| Pattern | Pages | 8+ / rest | Who does it best | Works best on |
|---|---|---|---|---|
| Real product UI with specific, believable data (named people, odd numbers, real states) | all 59 | all / all | stripe-com, hex-tech, incident-io, linear-app, ramp-com, stripe-com-connect | Every page and product type. It is the baseline, not the edge. |
| Built in live HTML/CSS/SVG, not raster | 281 of 407 illustrations | 90% / 63% of illustrations | stripe-com-tax, loops-so, linear-app, railway-com, www-raycast-com | Both modes. Matters most where text is dense (dev tools, finance). |
| Cropped off an edge (the UI runs past the card or viewport) | ~52 | 92% / 87% | hex-tech, www-lemonsqueezy-com, stripe-com, cursor-com | Both. Universal. |
| Faded by a mask instead of ending in a box | ~48 (37 with an explicit `mask-image`) | 92% / 78% | linear-app, clickup-com, resend-com, ramp-com, www-raycast-com | Dark pages most (fade to page black hides every edge). |
| A hairline ring for the edge (`0 0 0 1px` or inset), not a border plus blur | ~52 | 92% / 87% | cal-com, linear-app, hex-tech, vercel-com | Both. On dark it becomes an inset 1px line or a top highlight. |
| Multi-layer shadow stacks (3 to 6 layers) | ~25 | 62% / 37% | clerk-com, attio-com, readme-com, www-raycast-com, plaid-com | Light pages, white cards. |
| Negative-spread drop shadows (lift only at the sides and bottom) | ~21 | 54% / 30% | stripe family, incident-io, windsurf-com, polar-sh | Light pages, fintech and SaaS. |
| Shadows tinted with the page ink or brand hue, never pure black | ~26 | 77% / 35% | stripe family (navy), hex-tech (violet ink), incident-io (warm ink), www-cloudflare-com (orange), linear-app-customer-requests (page colour) | Light warm pages; on dark, "page-colour" shadows. |
| Double or glass frame (a translucent rim around an opaque page) | ~22; ~32 use backdrop blur | 54% / 33% | stripe-com, mixpanel-com, www-raycast-com, dub-co, cal-com | Over a coloured stage. Glass needs something behind it. |
| One element breaks out of its card (chip, toast, popover, phone) | ~26 | 54% / 41% | stripe-com-billing, stripe-com-tax, hex-tech, incident-io, mixpanel-com | Bento cards on both modes. |
| Depth by dimming and ghost layers (opacity steps, washed text) | ~22 | 31% / 39% | linear-app, linear-app-customer-requests, clickup-com, vercel-com | Dark pages and monochrome UIs. |
| A lit gradient or glow stage | ~37 | 77% / 59% | stripe-com, incident-io, stripe-com-radar, clickup-com | Light for washes; dark for a single status glow. |
| A photo or painting stage behind neutral UI | ~21 | 46% / 33% | railway-com, cursor-com, polar-sh, www-granola-ai, www-tines-com | Dev tools that want warmth; human products (meetings, mail). |
| A loud colour field per tile or section | ~18 | 8% / 37% | www-lemonsqueezy-com, mixpanel-com, www-notion-com-product-ai, retool-com | Marketing-led pages. Risky: it reads as generic mesh. |
| Texture: grain, noise, dither, halftone, hatching | ~15 | 31% / 24% | hex-tech, zed-dev, neon-com, trigger-dev, mercury-com | Paper-feel light pages; engineered dark pages. |
| Dot grid or blueprint grid surface | ~20 | 54% / 28% | loops-so, www-warp-dev, readme-com, stripe-com (dark), stripe-com-connect | Diagrams and workflow canvases; dev tools. |
| Annotation inside the picture (connectors, pills, callouts, arrows, figure captions) | ~29 | 77% / 41% | stripe-com-tax, stripe-com-connect, stripe-com-radar, ramp-com, neon-com, incident-io | Any page. The strongest single separator. |
| A frozen moment (caret, cursor, tooltip mid-hover, toast) | ~25 | 31% / 46% | hex-tech, x-ai, www-notion-com-product-ai, cursor-com | Light pages; agent and chat products. |
| Motion that explains (staged build, connectors that draw, state swaps) | ~40 | 85% / 63% | stripe-com-radar, stripe-com-connect, ramp-com, www-plain-com, www-granola-ai | Both. |
| Type mixing (mono for machine values, serif for one number) | ~27 | 46% / 46% | loops-so, x-ai, cursor-com, neon-com | Dev tools (mono) and warm SaaS (serif). |
| A second visual language (isometric line art, botanical, mascot, objects) | ~23 | 31% / 41% | linear-app, www-tines-com, clerk-com, www-notion-com-product-ai | Abstract claims (security, scale, "batteries included"). |
| Tilt (2 to 8 degrees) | ~17 | 23% / 30% | www-campsite-com, x-ai, attio-com, incident-io | Light, paper-like pages. |

### Light versus dark

About 37 pages are mainly light, 14 mainly dark, 8 split. All three reach the top tier (7 light, 3 dark, 3 split pages score 8+).

- **On light pages**, depth comes from shadows. The best use tinted, negative-spread, multi-layer shadows over a lit wash (stripe family, hex-tech, incident-io). Paper grounds (`#FDFDFC`, `#F8F5F0`, `#F6F5F4`) with noise at 3 to 6% make the UI look printed (hex-tech, zed-dev).
- **On dark pages**, black drop shadows disappear. Depth comes from inset hairlines, a 1px top highlight, opacity steps and masks into the page black (linear-app, www-raycast-com-pro, resend-com). Colour is a single glow that means something (resend-com's green behind 98%).
- **Split pages** switch language between halves. clickup-com shows full product on white, then mini-UIs on black. attio-com and clerk-com turn to line art and objects in the dark half.

### By product type

- **Money (the six Stripe pages, ramp-com, polar-sh, mercury-com, www-lemonsqueezy-com, www-slash-com, plaid-com):** arithmetic that checks is the strongest tool. Receipts, checkouts, splits. Navy-tinted shadows and one gradient stage.
- **Developer infrastructure (railway-com, render-com, vercel-com, neon-com, www-warp-dev, trigger-dev, resend-com, www-cloudflare-com, zed-dev, cursor-com):** logs, commands, timestamps, mono type, hairline cells, figure systems with captions. Square or 4px corners look engineered (render-com, neon-com, www-warp-dev).
- **Team and workflow tools (linear-app, loops-so, attio-com, clickup-com, www-notion-com-product-ai, www-plain-com, www-campsite-com, www-granola-ai, incident-io, hex-tech):** named people in a thread, one invented project across the page, warm paper or photo stages.

---

## 2. The techniques, with real values

### 2.1 Content

- One invented world, reused: linear-app runs "Faster app launch", ENG IDs and `vehicle_state` across every panel. incident-io reuses INC-22189 in the hero, phone, thread and checklist. hex-tech uses NexaCorp in chat, Slack and CLI. railway-com repeats postgres, pg-data and backend.
- Numbers that compute. stripe-com s01: Mocha Latte US$5.50, Loyalty -US$0.55, Tax US$0.51, Total US$5.46 (checked: it adds up). stripe-com-tax s00: US$2.05 on US$20.00 at 10.25% (checked). stripe-com-connect: 430 + 280 + 90 + ... = 1,130 with EUR20 to the platform. www-lemonsqueezy-com: payout $46.50 below a $49.00 sale.
- One awkward truth. resend-com shows `jackson@xerox.com` bounced as Spam and "Engagement: Poor 0%". polar-sh shows a red -27%. www-lemonsqueezy-com's tooltip says "100 successful / 1 failed". vercel-com-products-observability has a failing row and uneven bars. ramp-com's card form says "details entered to not match". About 10 pages do this, and all but one (www-lemonsqueezy-com, 6) score 7 or above.
- Masked identifiers: "Mastercard ....1234", "Visa 4242", "JPMORGAN **** 3145", `+1 (415) 555-0132` (x-ai).
- Real UI states: a tooltip mid-hover, a typing caret, "Thought for 11 seconds" (hex-tech s02), a "Working..." shimmer (cursor-com, windsurf-com), "Run waiting 01:41:21" (trigger-dev s05).

### 2.2 Edges

- Ring as a spread shadow: `0 0 0 1px rgba(0,0,0,.08)` (vercel-com, windsurf-com). cursor-com uses the text colour at 10%.
- Cal.com raised ring: `inset 0 1px 0 #fff, 0 0 0 1px rgba(15,35,75,.07), 0 1px 2px rgba(15,35,75,.04)`. Pressed: `inset 0 1px 3px rgba(15,35,75,.16)`.
- Plain ring only, no blur: `0 0 0 1.62px #e8e6e1` on white over `#f5f4f2`.
- Hairline borders on dark: resend-com uses one colour everywhere, `1px solid rgba(214,235,253,.19)`. linear-app uses `inset 0 0 0 1px #23252A`.
- Top-lit hairline on dark (www-slash-com): a `1px solid rgba(255,255,255,.6)` border masked `linear-gradient(#fff, transparent)` with `mix-blend-mode: overlay`. It replaces box-shadow.
- 0.5px rings for small Apple-like detail: arc-net (0.5px inset on every surface), www-raycast-com (`0 0 0 .5px rgba(0,0,0,.75)`).

### 2.3 Shadow recipes for light pages

| Page | Shadow | Use |
|---|---|---|
| stripe-com, stripe-com-payments | `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` | Cards. No shadow at the top. |
| stripe-com-tax (scale) | S `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)`; M `0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3)`; XL `0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)` | Bigger card, bigger shadow: elevation shows importance. |
| stripe-com-connect | phone `0 44px 89px -18px` plus a rim `inset 0 -2px 4px rgba(10,37,64,.35)`; active card adds `0 60px 100px rgba(50,50,93,.15)` and scales to 1.018 | Same sun for pills and phone. |
| stripe-com-radar | `0 15px 40px -2px rgba(0,55,112,.1), 0 5px 20px -2px rgba(0,59,137,.04)` | Blue, never black. |
| hex-tech | `0 0 0 1px rgba(49,38,59,.32), 0 26px 57px rgba(49,38,59,.15), 0 103px 103px rgba(49,38,59,.12)`; alphas drop on windows further back | Windows on warm paper. |
| incident-io | `0 20px 50px -12px rgba(22,22,24,.16), 0 4px 6px rgba(22,22,24,.04)` | Ink-tinted, paper feel. |
| loops-so | `0 1px 2px rgba(0,0,0,.024), 0 18px 44px rgba(0,0,0,.055), inset 0 1px 0 rgba(253,253,252,.9)`, border `1px #E9E8E6`, radius 14px | One shell for six products. |
| clerk-com | `0 0 0 1px rgba(19,19,22,.05)` then `0 1px 1px -.5px`, `0 3px 3px -1.5px`, `0 6px 6px -3px`, `0 12px 12px -6px`, `0 24px 24px -12px`, all at .05 | A doubling ramp. Soft, never muddy. |
| attio-com | `0 0 0 1px rgba(11,13,24,.06)` plus 1/2, 3/6, 8/14, 16/28px blurs at 2.4 to 4% | Lift without a dark edge. |
| readme-com | ring .04, then 1/2, 2/4, 8/16, 16/32px at .02 each | "Looks expensive." |
| www-campsite-com | `0 3px 6px -3px, 0 2px 4px -2px, 0 1px 2px -1px, 0 1px 1px -1px, 0 1px 0 -1px` all `rgba(0,0,0,.05)` plus `1px solid rgba(0,0,0,.1)` | Paper cards. |
| www-notion-com-product-ai, www-notion-com-product-calendar | `0 4px 18px rgba(0,0,0,.04), 0 2px 7.8px rgba(0,0,0,.027), 0 .8px 2.9px rgba(0,0,0,.02)` plus `1px rgba(0,0,0,.08)` | Felt, not seen. Too weak on white-on-white (see 4.3). |
| zed-dev | `0 0 0 1px rgba(205,208,213,.6), 0 20px 25px -5px rgba(110,115,125,.2)` | A live window on noisy paper. |
| windsurf-com | `0 18px 40px -16px rgba(0,0,0,.18)` plus `1px rgba(0,0,0,.08)` | Window on a photo tile. |
| www-cloudflare-com | `0 4px 60px rgba(255,80,10,.06), 0 2px 12px rgba(0,0,0,.03)` | White card glows in the brand hue. |
| www-granola-ai | halo ring `0 0 0 8px rgba(71,67,42,.05)` on 28px cards | A soft outer ring instead of a shadow. |

### 2.4 Depth on dark pages

- linear-app: panels `rgb(15,16,17)` with `inset 0 0 0 1px #23252A` and a 1 to 3% white wash. Floating windows get `border: 1px solid rgba(255,255,255,.12)` and `0 2px 32px rgba(0,0,0,.25)`. The foreground card is at full strength; the rest sit at 30 to 60% opacity.
- linear-app-customer-requests: shadows in the page colour, `rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px`, so overlays look cut out, not glowing. Rear panel dimmed to about 55% with a smaller radius.
- Toast deck (linear-app-customer-requests s05): widths 453 / 431 / 409 / 388 / 366px, 18px steps down, opacity 1 / .7 / .4 / .1 / 0, background `rgb(25,26,27)`, border `rgb(35,37,42)`, radius 12px.
- clickup-com: ghost windows offset about 37px with opacities 0 / .5 / .8 / 1. Card `linear-gradient(#111 24%, #000)`, `1px #2a2a2a`.
- www-raycast-com-pro: cards `linear-gradient(137deg, #111214, #0c0d0f)`, `1px rgba(255,255,255,.06)`, `inset 0 1px 0 rgba(255,255,255,.1)`.
- www-raycast-com window: `0 16px 48px 8px rgba(0,0,0,.2), 0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8)`, radius 26px, `linear-gradient(rgba(17,18,23,.96), rgba(17,18,23,.98))`, `backdrop-filter: blur(30px)`.
- polar-sh: three blacks do all the depth. Page, shell `rgb(9,9,9)` with `1px rgb(24,24,24)`, inset panel `rgb(17,17,17)`. One shadow: `0 16px 40px -12px rgba(0,0,0,.75)`.
- www-framer-com: a grey ladder `#000 / #111 / #171717 / #1F1F1F`, nested radius 25px to 15px across 10px padding.
- resend-com: top spotlight per card, `radial-gradient(70% 80% at 50% 0, rgba(255,255,255,.06) 3%, transparent 70%)`.
- clerk-com: `rgb(33,33,38)` cards, radius 16px, inset highlight `rgba(255,255,255,.025)`.
- neon-com: `0 0 0 1px lab(100 0 0 / .05)` on `#111315`. No glow at all.

### 2.5 Frames

- Frosted double frame (stripe-com, stripe-com-billing, stripe-com-radar): rim `rgba(248,250,253,.45)`, `backdrop-filter: blur(12px)`, radius 6px, `0 15px 35px rgba(23,23,23,.08)`. Inside, a white page with `0 3px 6px rgba(23,23,23,.06)`. The rim is about 6px wide.
- mixpanel-com glass: outer `rgba(250,250,250,.5)`, radius 16px, 4px padding; inner white, radius 12px. Rim stack: `inset 2px 2px 2px #fff, inset -2px -2px 4px rgba(0,0,0,.05), inset 0 0 0 .5px rgba(255,255,255,.2), 0 8px 40px rgba(0,0,0,.1)`.
- hex-tech glass: `linear-gradient(rgba(254,249,249,.55), rgba(242,241,243,.5))`, 10px outer radius around a 6px window.
- cal-com bezel without chrome: 22px card, 8px gap, 18px screen, rings only.
- dub-co: outer 20px radius `1px #e5e5e5`, 13px gap, inner 12px `1px #d4d4d4`, and two copies `translateY(24px)` underneath as offset sheets.
- www-warp-dev figure frame: `rgb(246,245,251)` with `1px rgba(26,21,34,.12)`, a 16px gutter, a white well, caption bar "[ fig. N · title ]" in 11px Azeret Semi Mono at `rgba(26,21,34,.45)`. Square corners, no shadow.
- www-gitbook-com rim: `rgba(28,25,23,.06)`, radius 16px, `0 4px 12px rgba(0,0,0,.15)`, `blur(5px)`.
- www-tines-com glass: radius 21.8px, `blur(16px) saturate(1.3)` over a flower bed.
- www-raycast-com outer frame: `radial-gradient(85% 50% at 51% 5%, rgba(255,150,150,.11), rgba(222,226,255,.08) 46%, rgba(241,242,255,.02)), rgba(0,0,0,.44)`, `1px rgba(255,255,255,.08)`, radius 19px, `inset 0 .5px 0 rgba(255,255,255,.3)`.
- OS context: cal-com's frosted menu bar `rgba(255,255,255,.52)` with `blur(30px) saturate(1.8)`. www-raycast-com rises from a fake Mac menu bar. It sells "this runs on a machine".

### 2.6 Masks, fades and crops

Fades (bottom unless noted):

| Page | Mask |
|---|---|
| clickup-com | `linear-gradient(#000 52%, transparent 92%)` |
| resend-com, linear-app-customer-requests | `linear-gradient(#000 40%, transparent 100%)` |
| dub-co | `linear-gradient(black 50%, transparent 90%)` |
| www-framer-com | `#000 44%` to `transparent 95%` |
| www-raycast-com | `linear-gradient(#000 calc(100% - 72px), rgba(0,0,0,.25) calc(100% - 36px), transparent)` (fades under floating pills) |
| linear-app | stacked fades (to top 300px, to left 560px, to right 448px) with `mask-composite: intersect` |
| ramp-com | 20%-wide side gradient to the tray colour, 105px bottom gradient; outer logos ghosted with `radial-gradient(60% 55% at 50% 53%, #000 50%, rgba(0,0,0,.9) 50%, rgba(0,0,0,.15) 80%, transparent 100%)` |
| clerk-com | `radial-gradient(652px 340px at 50% calc(50% - 32px), #000 32.7%, transparent)` so neighbours ghost round one crisp card |
| mercury-com | all four sides: vertical 10 to 14%, horizontal 22 to 29% |
| vercel-com | 160px `linear-gradient(to top in oklab, #fafafa, transparent)` |
| trigger-dev | 80px `linear-gradient(to top, #121317, transparent)` |
| tuple-app | vignette `radial-gradient(closest-side, rgba(39,39,42,0) 75%, #27272a 100%)` |
| zed-dev (text, not ellipsis) | `linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px))` |
| stripe-com-payments (tabs, code) | `linear-gradient(90deg, transparent, #000 16px, #000 calc(100% - 16px), transparent)` |

Crops:

- hex-tech places windows at `x = -67px` so text cuts at the viewport.
- www-lemonsqueezy-com places art at `left: -360px; top: -313px; width: 1080px`, bleeding on three sides.
- windsurf-com clips a window with `border-radius: 12px 0 0 0` so it leaves at the bottom and right.
- www-campsite-com puts 700px-wide fragments in a 292 x 164 tray with `border-radius: 8px 0 0 0`.
- www-notion-com-product-calendar anchors screenshots bottom-centre with `12px 12px 0 0`.

### 2.7 Stage and light

- stripe-com sunrise: four stacked blobs, each `radial-gradient(50% 50%, <colour> 40-60%, transparent)`, `border-radius: 100%`, `filter: blur(10px)`, opacity .85, `scale(2)`, topped by a white fade with `blur(15px)`. Disc glow behind cards: 550 to 750px `radial-gradient(circle, #7F7DFC, #F44BCC 33%, #E5EDF5 66%)` at opacity .5.
- incident-io wallpaper: `radial-gradient(92% 74% at 40% 104%, #F25533 0, #F25533 44%, rgba(242,85,51,.55) 78%, transparent 104%)` plus a peach top layer. Five glow discs `radial-gradient(circle, rgba(245,205,140,.9), transparent 70%)`, `blur(50px)`, opacity .25 to .73. A multiply glow (`blur(35px)`, opacity .3) tints the window orange.
- stripe-com-radar: one glow behind the only white card, `filter: blur(200px); opacity: .5`. A grid of 1px `#182659` lines barely lighter than the navy.
- clickup-com: one conic halo, `conic-gradient(from -39deg, #0091ff, #fa24ce 135deg, #fc6d7b, #fd9a46, #f687c6, #4fb9fa)`, `blur(19-43px)`, under dark cards. It is the only colour source.
- dub-co atmosphere: a rainbow conic, `blur(200px)`, `mix-blend-mode: overlay`, opacity .08.
- linear-app lit floor: `linear-gradient(#08090A 10%, #D0D6E0 100%)` plus a radial vignette, under the hero window only.
- attio-com: `radial-gradient(90% 80% at 50% 100%, #e6ecff, #bccbff 45%, #86a0ee)` at .4, with fine lines `repeating-linear-gradient(90deg, rgba(255,255,255,.78) 0 1px, transparent 1px 8px)` at .4.
- railway-com: a painted sky raster under `linear-gradient(rgba(0,0,0,.3), rgba(0,0,0,.05))`. A five-layer upward glow on the pill bar, from `rgba(65,78,166,.1) 0 -12px 127px` down to `.03 0 -.4px 4.4px`.
- cursor-com: a painting in a 4px-radius box, tinted `rgba(38,37,30,.05)` over `#f2f1ed`.
- render-com corner glow: `radial-gradient(40% 70% at 92% 100%, rgb(108 53 245 / .16), transparent)`.
- superhuman-com glass over a portrait: `blur(12px)`, a `linear-gradient(210deg, rgba(255,255,255,.15), transparent 30%)` sheen, over a violet veil `rgba(40,22,71,.3)` to `.2`.

### 2.8 Colour

- One accent, spent on meaning. stripe-com-tax: purple `#9966ff` / `#635bff` only on the tax line, toggle and active tab. stripe-com-radar: indigo, plus pink only for risk. vercel-com-products-observability: grey UI, red for the incident, pink for the error row, green for the good metric. incident-io: one orange `#F25533` and two paper neutrals.
- The UI borrows the stage colour once. stripe-com s01's usage meter uses the stage gradient (checked). stripe-com-billing's meter is `linear-gradient(90deg, #7232f1, #fb76fa 143%, #ffcf5e 287%)`, and its card borders are lavender `rgb(229,216,255)` to match the field.
- Colour as status light, not decoration: resend-com s07's green glow sits behind "98%" (checked).
- Logos made monochrome: cal-com masks brand marks onto `#242424`. www-slash-com uses `brightness(0) invert(.4)`. neon-com uses `brightness(0) invert(1)`.
- Photos matched to the UI: clerk-com tints portraits with a gradient in `mix-blend-mode: luminosity` at .7. cal-com halftones them.

### 2.9 Texture and grids

- Paper noise: hex-tech `.06`, zed-dev `.03` over a warm off-white page. Visible at 2x as a fine tooth (hex-tech s02, checked).
- Dot grids: loops-so `radial-gradient(#E9E8E6 .85px, transparent .85px)`; www-warp-dev `radial-gradient(circle at 1px 1px, rgba(26,21,34,.07) 1px, transparent 0)`, faded out after 60vh; mixpanel-com `radial-gradient(#e4e4e7 1px, transparent 1px)`; stripe-com dark: a 10px SVG tile with 2px `#30437F` dots at .46, masked at top and bottom.
- Graph paper masked from the bottom (render-com): `radial-gradient(54% 330px at 50% 100%, #000, transparent)`.
- Hatching for time and work (trigger-dev s05: a hatched blue $0.06 bar beside a free $0.00 line, checked).
- Vertical line texture on dark (attio-com): `rgba(255,255,255,.035)` every 8px.

### 2.10 Annotation

- Callout that escapes the card (stripe-com-tax s00, checked): an 8px purple dot with a 1px white border, a 1px line, a 22px white pill "US$2.05", a dashed line, then a node "Postcode: 99999" outside the card. The unknown value is a placeholder `linear-gradient(#fafafa, #ededed 90%)`.
- Role and price pills (stripe-com-connect s00, checked): role pills with a solid fill and a `1px dashed #cfd7df` outer ring, 14px/500 white text. Price pills white, 11px/500, letter-spacing .18px. Connectors 1px with 8px dot ends.
- Plus icon from shadows (stripe-com-tax): `inset 0 0 0 2px #fff, inset 0 0 0 8px #abb5c5, 0 0 0 1px #abb5c5`.
- Prompt pill hanging off a card (hex-tech s05): `0 0 0 1px #cea1a5, 0 0 0 5px rgba(49,38,59,.03)`.
- Dashed mono caption tab (hex-tech s02): `1px dashed #afa9b1`, `blur(15px)`, mask `linear-gradient(#000 90%, transparent)`.
- Diagram connectors (dub-co): hollow start circle, arrowhead end, dashed for fan-out. vercel-com-products-observability: a dashed pill for the source, solid pills for destinations.
- One callout per diagram (neon-com s09, checked): a black card with a 1px leader line to a black square marker, plus 12px orange "+" hotspots.
- Hand-made voice: incident-io's tilted chips with hand-drawn arrows; www-campsite-com's script captions and sketched arrows; ramp-com's unlabelled dotted curved arrows (s06, checked).
- Figure labels: www-warp-dev "[ fig. N ]", readme-com "FEA. [02]", linear-app "FIG 0.x", www-raycast-com "FIG_0N".

### 2.11 Motion, with timings

Most values come from the studies' CSS. A few come from the study's recipes and are marked.

- Entry: polar-sh `rise 700ms cubic-bezier(0.2,0.8,0.2,1) 150ms`.
- Tab and tile swaps: retool-com `transition-opacity 500ms`, inactive tiles at .2. cal-com crossfades with `blur(2px)` and `scale(.985)`. mercury-com `fadeOutBlur` to `blur(4px)` and opacity 0. arc-net `scale(.98)` to 1.
- Pop-ins: stripe-com-connect pills `scale(.8)` to 1 with opacity, staggered. mixpanel-com tooltip `scale(.94)` and `translateY(8px)` to rest.
- Text: linear-app `blur(8px)` to 0 with opacity, staggered. www-plain-com blurs in word by word. www-granola-ai's gradient wipe `bg-slide 1.2s ease-out` (recipe value).
- Live work: www-warp-dev flips about 17 of 224 glyph cells to blue every 250ms, `color .3s`; hover `translateY(-2px)` at .15s. Shimmer on "Working...": a text-clip gradient at `.36 / .7 / .36` alpha, `2s linear infinite` (recipe value, cursor-com, windsurf-com).
- Lines that explain: stripe-com-radar draws dashed pink connectors from field to score (`stroke-dasharray: 4 4`, recipe 1.2s). Its gauge knob slides on `offset-distance`.
- Fills without stretching: stripe-com-billing translates the meter's indicator and fill in opposite directions (-70px / +70px). Its plan morph cascades opacity .88 / .77 / .57 / .15 with `translateX` 4.8 / 9 / 16.7 / 33px.
- Scroll: incident-io scales the hero window to .906 from top-left with per-layer translates. linear-app lifts isometric slabs by 31.667px with staggered delays.
- Stagger steps: www-withorb-com 60ms, customer-io 40ms per word after a 400ms bubble (recipe values).

### 2.12 Type

- loops-so: serif for the one big number or word ("Healthy", "124", "1,240"), Inter for labels, mono for values.
- x-ai: mono for anything a developer would see (tool names, timestamps, file formats), grotesk for human speech.
- stripe-com s14: gradient numerals, `background-clip: text`, 68deg coral to violet, 48px, weight 300, -0.96px tracking.
- www-withorb-com: uppercase mono with about .12em tracking reads as an instrument.
- ramp-com: chat bubbles at about 20px over 10px documents, so there is always a human voice to read first.
- Real product scale: 11 to 13px inside windows (linear-app, hex-tech). It reads as true, but see 3.9.

---

## 3. What separates the best pages from the rest

The 13 pages at 8 or 9: stripe-com (9), clickup-com, hex-tech, incident-io, linear-app, loops-so, railway-com, ramp-com, stripe-com-connect, stripe-com-radar, stripe-com-tax, www-raycast-com, www-tines-com.

### 3.1 They are built in code

| Score | Pages | Illustrations built in code |
|---|---|---|
| 9 | 1 | 8 of 12 (67%) |
| 8 | 12 | 78 of 87 (90%) |
| 7 | 30 | 145 of 213 (68%) |
| 6 | 12 | 47 of 87 (54%) |
| 5 | 2 | 3 of 8 (38%) |

Every page at 8 or above builds at least 60% of its illustrations in code. 15 pages build less than half in code, and none of them scores above 7 (mercury-com 0/9, www-lemonsqueezy-com 0/7, www-notion-com-product-calendar 1/9, retool-com 1/5). The study rewards code on purpose, so read this with care. But the reasons are real: live text stays sharp at 2x, states can change, and the art can be re-themed. Raster UI was flagged as soft or frozen on retool-com (`w=828&q=75`), culturedcode-com-things (a 1000 x 1000 PNG shown at about 1100px) and dub-co (an integration sprite).

### 3.2 The picture explains itself

Annotation shows up on 10 of the 13 top pages (77%) and on about 41% of the rest. It is the clearest separator.

- stripe-com-tax s00 (checked): the tax line is blurred. A dotted connector runs out of the card to a pill and a "Postcode" node that fills purple. A static checkout becomes an explanation.
- stripe-com-radar s00 (checked): one white sign-up card on a navy grid. Dashed connectors draw to a fraud checklist and a risk readout. "The connector is the explanation."
- stripe-com-connect s00 (checked): "Shopify" and "Customer" role pills and a EUR10.00 price pill sit on hairlines into the phone. The numbers carry the money-splitting idea.
- hex-tech s05: prompt pills hang off each dashboard card, showing cause and effect in one frame.
- ramp-com s06 (checked): "Systems that never spoke". A receipt, a burning Receipts folder, a card form with errors and a company policy PDF, joined by dotted arrows.

The weak pages leave the job to the caption. "No callouts; the viewer must infer what to look at" was written about cursor-com, www-framer-com, zed-dev, windsurf-com, stripe-com-payments, www-lemonsqueezy-com, www-raycast-com-pro, resend-com and others (19 pages).

### 3.3 One story, not a feature grid

The top pages invent one world and keep it. linear-app reads "as a day of work, not a feature grid". incident-io's INC-22189 runs from hero to phone to Slack thread to agent checklist (s01, checked: the lock screen shows "You've been paged for INC-22189" and the window title is `#inc-22189-checkout-service-returning-5-server-errors`). hex-tech's NexaCorp appears in the chat, the Claude MCP window, Slack and the CLI (s02, checked). stripe-com s01 shows the same order (Mocha Latte, US$5.46) on the terminal and the checkout.

The rest repeat a layout without a story. "Samey" or "repetition" was flagged on 1 of 13 top pages and on 5 of 12 pages scoring 6: windsurf-com ("all tiles are the same shape and tone"), www-framer-com (three agent cards in the same layout), amie-so (repeated "Week Kickoff" frames), polar-sh ("after the third window they blur together").

### 3.4 The numbers check

AI-looking mocks use round, happy numbers. The top pages use numbers you can verify: stripe-com s01 (5.50 - 0.55 + 0.51 = 5.46), stripe-com-tax s00 (10.25% of 20.00 = 2.05), stripe-com-radar (scores 28 Low and 70 High in pink, matching their labels), stripe-com-connect (splits that sum to 1,130).

Slips break the spell, and in a raster they are permanent: "21,0124" on vercel-com-products-observability, a baked typo "PROPMT" on www-weavy-ai, "$0" under every bank in www-slash-com s09.

### 3.5 Depth falls off with distance

The top pages use several depth cues and grade them. hex-tech drops shadow alphas on windows further back. linear-app keeps the foreground card at full strength and the rest at 30 to 60%. clickup-com steps ghost windows 0 / .5 / .8 / 1. incident-io gives the phone, chat card and terminal different shadow weights as they cross the Mac window edge (s01, checked). stripe-com-tax sizes shadows by importance (S, M, XL).

On the numbers: tinted shadows appear on 77% of top pages and 35% of the rest; multi-layer stacks on 62% and 37%; negative spread on 54% and 30%. "Flat" or "no depth" was flagged on 38% of top pages, 58% of the 6s and both 5s.

### 3.6 One colour world, borrowed by the UI

The top pages light one world and let the UI take its colour once. stripe-com s01 (checked): an orange-to-violet wash behind the window, and the usage meter in the next card uses the same gradient. clickup-com s08 (checked): one blurred conic halo under the "Memory Updated" card; the rest is black and white. incident-io: the wallpaper is the brand orange, and orange appears in the UI only on the alert pill and fields. railway-com is the one top page with a tint per chapter, and it ties them with a train on a rail.

A new loud colour field per tile appears on 1 of 13 top pages and on 17 of the other 46. On mixpanel-com s04 (checked) it reads as a generic mesh gradient: a violet field with a small white card and a bare line chart.

### 3.7 Motion that is the explanation

Meaningful motion shows on 85% of top pages and about 63% of the rest. The best motion carries the claim: Radar's connectors draw from input to score; Connect's price pills pop in money order and the phone changes scene from Shopify to DoorDash to Lyft; ramp-com resolves chaos into order on scroll; www-tines-com wraps its product in a video scrubber with chapter pills ("YOUR WORKSPACE", "ASK 3B", 0:01 / 2:25; s00, checked); stripe-com uses dashed pink placeholders and a conic sweep before content fills in.

Pages that do not move feel like screenshots: www-lemonsqueezy-com ("a page about live payments feels still"), www-campsite-com, vercel-com-products-observability.

### 3.8 A hero object in every scene

The best scenes have one bright, sharp, near thing. www-raycast-com s02 (checked): the clipboard window floats over a dimmed red ribbon, with a lit dock key below. stripe-com-radar s00: "one white card is the lone bright object on a dark ground". resend-com s07: the white email body and one blue button are always the brightest things. www-notion-com-product-ai s04 (checked): one ringed row with a cursor over a table that fades by row.

Pages without a hero scan as a tidy list: x-ai ("no one card is the hero"), polar-sh (all grey windows the same size), and even loops-so at 8 ("none is a clear hero").

### 3.9 What the best get wrong too

These faults are as common at the top as anywhere. They do not separate tiers, so they are where an agent can beat the best.

- **Tiny text:** flagged on 11 of 13 top pages. railway-com s10 uses 6px text. stripe-com mocks are 9 to 12px. hex-tech windows are 11 to 13px and cut mid-word.
- **Low contrast:** 11 of 13. loops-so's hairlines are `#E9E8E6` on `#FDFDFC`. linear-app's dimmed panels are unreadable in a still.
- **Empty at rest:** 9 of 13. Content waits for a scroll trigger, so stills show blank boxes. linear-app's hero is empty for 2 to 3 seconds. www-raycast-com s03, s08, s14, s18 are mostly empty while things animate in.
- **Crops that cut words:** 5 of 13, more than lower tiers, because the top pages crop harder. ramp-com's policy card and www-raycast-com's Translate rows "read as a bug".

---

## 4. The mistakes

### 4.1 It looks AI-made or generic

- **A mesh gradient with a lonely card.** mixpanel-com s04 (checked): a violet field, a small white card, and a line chart with no title, legend or labels beyond the axis. The notes call the stages "generic mesh gradients".
- **Hero art that says nothing about the product.** www-raycast-com s00 (a red ribbon), www-raycast-com-pro (a raster 3D ribbon), resend-com (a glossy cube "unrelated to the later UI"), stripe-com's starburst and silk ribbon ("decoration only").
- **A photoreal scene with no link to the product.** mercury-com s00: a desk and chair in the mountains. The notes call it "AI-looking", and the dashboard on the laptop is too small to read.
- **Abstract metaphors that need a caption.** mercury-com s10 "Guidance" as three dots; www-withorb-com's dither tiles "say nothing specific"; www-raycast-com-pro's dot grid for "Window Management"; www-raycast-com's floppy disks for "Publish" and batteries for "Batteries included".
- **Generic line icons.** clickup-com's feature wall, neon-com s13's dot icons, customer-io's "blue pill in a grid" for support.
- **Skeleton bars with nothing real.** www-campsite-com s03 and s05 "say little about the product beyond their labels"; mixpanel-com's grey skeleton blocks "carry little meaning"; readme-com's "Metrics" and "Guides" cells.
- **A logo grid posing as an integration.** stripe-com-tax s15's logo river "reads as a logo grid rather than a data flow"; customer-io's grid "says logos, not how data moves"; www-plain-com s07's fan has no connectors to the hub.
- **Stock photos and 3D renders on a code-built page.** clickup-com s05, s06, s13; render-com s06 ("a blurry photo with a logo"); cursor-com's third card; retool-com s10 (a glass-and-hand render); plaid-com's engraved portrait.
- **Placeholder objects.** stripe-com's issuing Visa has no name or number, "so it reads as a placeholder".

### 4.2 It looks cheap

- **A phone that is a rounded rectangle.** stripe-com-connect s00: "no notch, no real bezel". cursor-com's phone is flat with no side buttons. If you draw a device, draw its hardware or use the maker's art.
- **Shadows too soft for a pale stage, and no ring.** cursor-com s03 and s04 (`.14` and `.1` on a pale painting), www-campsite-com (5% shadows that "vanish on weaker displays"), www-cloudflare-com (`rgba(0,0,0,.02)`), www-notion-com-product-ai s05 and s10 (white on white).
- **Mixed radii and stroke weights.** www-granola-ai s10 puts square photo tiles next to 24 to 28px windows. www-notion-com-product-ai's 3px black mascot outline "clashes with the hairline UI".
- **Soft raster UI.** retool-com at `w=828&q=75`, culturedcode-com-things at 1000 x 1000, dub-co's PNG sprite.
- **Chrome on top of content.** mercury-com's pause buttons sit on the permissions card. www-shopify-com-editions' play button covers the insight text.
- **Pills that cover what they point at.** hex-tech s05: axis labels peek out behind the prompt pills, which "reads as accidental overlap".

### 4.3 It looks flat

- **Everything on one plane.** stripe-com-tax s12 to s14 ("no dimming of background layers or depth of field"), polar-sh (uniform grey windows), x-ai, cal-com ("uniform grey; bento cards blend into each other").
- **No edge on a mid-tone stage.** railway-com's windows on teal and navy "sit flat with almost no shadow". mercury-com's hero panel is `#272735` on `#171721`.
- **No elevation at all on a pale ground.** www-tines-com's cards on cream, www-warp-dev ("no shadow or depth anywhere"), trigger-dev ("no depth system").
- **A hub with no focus.** cal-com s08's integration hub "has no glow, so it feels flat for the centre-piece".

### 4.4 It looks unfinished or broken

- **Empty at rest.** vercel-com s05 (checked): the Backends card is a huge empty box with a tiny blue corner. attio-com s07 (checked): a card that says only "Thinking >". clerk-com s05 (checked): an empty dashed box for "Organization UI Components" and five blank seats in the roles grid. mixpanel-com s04, s06, s07 show blank white cards on entry. www-plain-com s05 and s06 show empty grey stages. www-cloudflare-com s04 and s06 have blank bento cells.
- **Dead whitespace.** www-warp-dev s03 (checked): a large flat `#ddd` box with a small white card in the middle. stripe-com-connect s10: "three small circles in a big empty dotted cell". stripe-com's bento titles "sit alone in large empty areas above the art". incident-io s07: "mostly blank white space with a tiny icon".
- **Over-dimming.** linear-app's Gantt is unreadable before it brightens. ramp-com s08's Lottie at 20% opacity "looks washed out and almost blank". retool-com s03 and s04 tiles at .2 "look like dead grey boxes".
- **Crops that read as bugs.** ramp-com's policy card cuts text mid-word. mercury-com's invoice form is cut mid-word. www-framer-com's SEO card loses its right half. cal-com s00 shows only a strip of the window.
- **Wires that go nowhere.** clerk-com's fraud card has a vertical line ending in empty nodes. incident-io s04's connectors "cross in a way that looks accidental".
- **Mid-animation glitches.** loops-so s01: "Created the" with a gap and a clipped dark bubble.

### 4.5 Capture artefacts (not design, but check for them)

Cookie banners, chat widgets and sticky bars cover parts of the art on 20 pages (all six Stripe pages, ramp-com, incident-io, zed-dev, cursor-com, attio-com, clerk-com and others). It is not a design fault, but it hides the best part of many heroes. When you check your own work, screenshot it with overlays closed, and do not park the key detail in the bottom-right corner where chat widgets live.

---

## 5. Rules

Write these as instructions to yourself.

### Content

1. Before drawing, write the scenario: one invented company, one or two named people, a date, and 3 to 5 numbers that compute. Reuse it in every illustration on the page.
2. Never use lorem ipsum, "Feature 1", "User", or round numbers. Use odd values: US$5.46, 3.75 req/s, 1,240, 13:39:24.59.
3. Check the arithmetic. Totals must add up. Percentages must match their parts. Labels must match their values (Low 28, High 70).
4. Include one awkward truth: a bounce, a failed row, a red -27%, "1 failed".
5. Mask identifiers the way the real product does: "Visa 4242", "•••• 1234".
6. Show a live state: a caret, a cursor, a tooltip, a "Working..." shimmer, a toast.
7. Proofread every string. A typo in a mock destroys trust.

### Composition and focus

8. One idea per picture. If the picture needs its caption to make sense, redraw it.
9. Pick the hero object. Make it the brightest, sharpest, nearest and biggest-shadowed thing in the illustration. Everything else gets less. The illustration itself stays at its place in the section's reading order.
10. Let one element break the frame: a chip, toast, popover or phone that crosses the card edge with a stronger shadow.
11. Crop through rows, not through words. Fade text with a mask instead of cutting it. Never cut the number that carries the point.
12. Fill the cell. The art should take at least 60% of its card. Do not leave a title alone above a large empty area.
13. Give each scene one readable element at 1x: a 16 to 20px number, a 20px chat bubble, a big serif numeral. Dense 11 to 13px UI around it is texture.

### Depth and edges

14. Define edges with a ring (`0 0 0 1px` at 5 to 10% of the ink colour), not a grey border.
15. On light pages, tint shadows with the page ink or brand hue. Use two layers or more. Pull them in with negative spread so there is no halo at the top.
16. Make shadows a scale. Small for pills, medium for cards, large for the hero. The size tells importance.
17. Grade depth with distance. Rear layers get lower shadow alpha, lower opacity (30 to 60%) or a smaller radius.
18. On dark pages, use inset 1px hairlines, a 1px top highlight (`rgba(255,255,255,.06-.1)`), grey steps and masks. Do not rely on black drop shadows.
19. Keep one radius family. Nest radii: outer radius = inner radius + gap (www-framer-com: 25px outer, 15px inner, 10px gap).

### Colour and stage

20. One accent colour, used only on the thing being explained. The rest is a grey ramp.
21. Build the stage from the brand colour: a blurred gradient wash, a conic halo under a dark card, a painting or photo. Keep the UI neutral on it.
22. Let the UI borrow the stage colour once (a meter, a selected border, a glow behind the key number).
23. On dark, spend colour as a status light. A glow must mean something.
24. Use one colour world for the page. Do not put a new loud mesh gradient behind every tile.
25. Add texture where flat colour looks digital: paper noise at 3 to 6%, a dot grid, hatching for time and work.

### Annotation

26. Draw the relation. Use a connector with end dots, a pill with the value, a dashed outline on the inspected field, one callout with a leader line.
27. Annotate once per scene. One callout, not five.
28. End every wire on something. Route connectors so they never cross by accident.
29. Pills must not hide the content they point at.

### Motion

30. Make motion carry the claim: draw the connector, pop the values in order, swap the state.
31. The resting state is the finished state. A still screenshot, a reduced-motion user and a slow scroller must all see a complete picture.
32. Loops start and end on a full frame, not an empty one.
33. Keep entries short: 300 to 700ms, ease-out like `cubic-bezier(.2,.8,.2,1)`, 40 to 90ms staggers.
34. Do not dim a panel so far that it is blank in a still.

### Build

35. Build UI in HTML, CSS and SVG. Use raster only for photos and paintings that form the stage.
36. Use one shell component for every window and card on the page.
37. If you draw a device, give it real hardware detail, or use the maker's own art.
38. Treat photos so they match the UI: tint, halftone or desaturate them.

---

## 6. Checklist

Run this on your own render, at 1x and 2x, with animation off and overlays closed.

**Content**
- [ ] One invented company and person, reused across the page.
- [ ] Every number is odd and specific, and the arithmetic checks.
- [ ] There is one awkward truth (a failure, a negative, a bounce).
- [ ] No lorem, no "Feature 1", no typos.
- [ ] There is a live state (caret, cursor, tooltip, toast).

**Focus**
- [ ] I can name the hero object in each scene, and it is the brightest and nearest thing in the illustration. The illustration as a whole doesn't out-shout the section's headline (blur the screenshot: the headline still reads first).
- [ ] The point is readable at 1x without zooming.
- [ ] The picture makes sense with the caption covered.
- [ ] One element breaks the card edge.

**Depth**
- [ ] Edges are rings, not grey borders.
- [ ] Shadows are tinted, layered and pulled in (light), or replaced by hairlines and highlights (dark).
- [ ] Rear layers are weaker than front layers.
- [ ] The panel is one step off the stage, in the page's own colours: a hairline keeps dark-on-dark readable, a ring keeps white-on-white readable, and nothing is the opposite value (no white card on a dark page or a photo).

**Edges and space**
- [ ] The UI leaves the frame at least once (crop plus mask fade).
- [ ] No crop cuts the key number or a word you need.
- [ ] The art fills its cell; no title floats over a big empty area.

**Colour and stage**
- [ ] One accent, used only for meaning.
- [ ] The stage colour comes from the brand and shows up once in the UI.
- [ ] No generic mesh gradient behind a lonely card.

**Annotation**
- [ ] The relation is drawn (connector, pill or callout), at most one per scene.
- [ ] Every wire ends on a node; none cross by accident.

**Motion and stills**
- [ ] The still frame is complete; nothing waits for a scroll trigger to exist.
- [ ] Motion explains something; loops start on a full frame.
- [ ] `prefers-reduced-motion` shows the finished state.

**Build**
- [ ] UI is live HTML/CSS/SVG and sharp at 2x.
- [ ] One shell, one radius family, one shadow scale.
- [ ] Devices have hardware, or there are no devices.

---

## 7. Recipes

All recipes are plain HTML and CSS. Swap the colours for the brand's. Values come from the pages named in each comment.

### 7.1 Shadow and edge tokens

```css
:root{
  /* Light: navy-tinted layer + neutral layer, both pulled in (stripe-com-tax scale) */
  --lift-1: 0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3);
  --lift-2: 0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3);
  --lift-3: 0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1);
  --lift-4: 0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3);

  /* Light: ring + doubling ramp at 5% (clerk-com) */
  --ramp: 0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px rgba(19,19,22,.05),
          0 3px 3px -1.5px rgba(19,19,22,.05), 0 6px 6px -3px rgba(19,19,22,.05),
          0 12px 12px -6px rgba(19,19,22,.05), 0 24px 24px -12px rgba(19,19,22,.05);

  /* Light, warm paper: ring + two long shadows in the page ink (hex-tech).
     The back value is a halved example of "alphas drop further back". */
  --ink: 49,38,59;
  --win-front: 0 0 0 1px rgba(var(--ink),.32), 0 26px 57px rgba(var(--ink),.15), 0 103px 103px rgba(var(--ink),.12);
  --win-back:  0 0 0 1px rgba(var(--ink),.2),  0 26px 57px rgba(var(--ink),.08), 0 103px 103px rgba(var(--ink),.05);

  /* Light, crisp ring with a lit top edge (cal-com) */
  --ring-raised: inset 0 1px 0 #fff, 0 0 0 1px rgba(15,35,75,.07), 0 1px 2px rgba(15,35,75,.04);
  --ring-pressed: inset 0 1px 3px rgba(15,35,75,.16);
}
```

### 7.2 Light product window on a lit stage, cropped by its card

stripe-com s01: a warm wash, a frosted rim, a white page, and a window that runs off the right edge. The rim only reads as glass because colour sits behind it.

```html
<div class="st-card">
  <h3 class="st-title">Accept payments online and in person</h3>
  <div class="st-wash"></div>
  <div class="st-glass">
    <div class="st-page">
      <!-- real UI: line items that add up, one selected row, one accent -->
    </div>
  </div>
</div>
<style>
.st-card{position:relative;overflow:hidden;height:540px;border:1px solid #E5EDF5;border-radius:8px;background:#fff}
.st-title{position:relative;z-index:2;margin:0;padding:28px 28px 0;font:500 20px/1.3 system-ui;color:#0A2540}
/* The warm world: orange top right, pink, violet bottom left (stripe-com palette), blurred and soft */
.st-wash{position:absolute;inset:0;opacity:.85;filter:blur(16px);pointer-events:none;
  background:radial-gradient(320px 150px at 84% 16%,#FFCF5E,transparent 70%),
             radial-gradient(360px 160px at 50% 20%,#F363F3,transparent 70%),
             radial-gradient(300px 320px at 12% 88%,#7232F1,transparent 70%)}
.st-glass{position:absolute;left:28%;top:120px;width:640px;padding:6px;border-radius:6px;
  background:rgba(248,250,253,.45);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  box-shadow:0 15px 35px rgba(23,23,23,.08)}
.st-page{min-height:460px;border-radius:6px;background:#fff;box-shadow:0 3px 6px rgba(23,23,23,.06);
  font:12px/1.45 system-ui;color:#0A2540}
</style>
```

The window starts at 28% and is 640px wide, so in a card narrower than about 890px it leaves at the right and bottom. That crop is the point.

### 7.3 Dark surfaces without drop shadows

linear-app, linear-app-customer-requests and www-raycast-com-pro.

```css
.dk-page{background:#08090A;color:#F7F8F8}
.dk-panel{background:rgb(15,16,17);border-radius:12px;box-shadow:inset 0 0 0 1px #23252A}
.dk-float{background:rgb(15,16,17);border:1px solid rgba(255,255,255,.12);border-radius:12px;
  box-shadow:0 2px 32px rgba(0,0,0,.25)}
.dk-card{background:linear-gradient(137deg,#111214,#0c0d0f);border:1px solid rgba(255,255,255,.06);
  border-radius:16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
.dk-cutout{box-shadow:rgb(8,9,10) 0 8px 12px, rgb(8,9,10) 0 0 64px;border:1px solid rgba(255,255,255,.05)}
.dk-back{opacity:.45}   /* rear panels: 30 to 60% */

/* Dissolve a board into the page on two sides at once (linear-app) */
.dk-dissolve{
  -webkit-mask-image:linear-gradient(to top,transparent,#000 300px),linear-gradient(to left,transparent,#000 448px);
  -webkit-mask-composite:source-in;
  mask-image:linear-gradient(to top,transparent,#000 300px),linear-gradient(to left,transparent,#000 448px);
  mask-composite:intersect}
```

### 7.4 Dark glass window (launcher style)

www-raycast-com s02. The colour must be the last background layer.

```html
<div class="rc-frame"><div class="rc-win">
  <div class="rc-content"><!-- list + preview --></div>
  <div class="rc-pill">Copy to Clipboard ↵</div>
</div></div>
<style>
.rc-frame{padding:28px;border-radius:19px;
  background:radial-gradient(85% 50% at 51% 5%,rgba(255,150,150,.11),rgba(222,226,255,.08) 46%,rgba(241,242,255,.02)),rgba(0,0,0,.44);
  border:1px solid rgba(255,255,255,.08);
  box-shadow:0 0 40px 20px rgba(255,255,255,.03),inset 0 .5px 0 rgba(255,255,255,.3)}
.rc-win{position:relative;height:475px;border-radius:26px;
  background:linear-gradient(rgba(17,18,23,.96),rgba(17,18,23,.98));
  -webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px);
  box-shadow:0 16px 48px 8px rgba(0,0,0,.2),0 0 0 .5px rgba(0,0,0,.75),0 4px 8px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.8)}
.rc-content{height:100%;
  -webkit-mask-image:linear-gradient(#000 calc(100% - 72px),rgba(0,0,0,.25) calc(100% - 36px),transparent);
  mask-image:linear-gradient(#000 calc(100% - 72px),rgba(0,0,0,.25) calc(100% - 36px),transparent)}
.rc-pill{position:absolute;right:12px;bottom:12px;height:36px;padding:0 14px;border-radius:18px;
  font:500 13px/36px system-ui;color:#fff;
  background:linear-gradient(rgba(255,255,255,.15),rgba(255,255,255,.12) 20%,rgba(255,255,255,.12) 80%,rgba(255,255,255,.15));
  -webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);
  mix-blend-mode:plus-lighter;box-shadow:0 0 0 .5px rgba(0,0,0,.25)}
</style>
```

### 7.5 A callout that escapes the card

stripe-com-tax s00. The dot, line, pill and node start inside the row and leave the card.

```html
<div class="tx-card">
  <div class="tx-row"><span>Subtotal</span><span>US$20.00</span></div>
  <div class="tx-row tx-on">
    <span>Sales tax (10.25%)</span><span class="tx-val">US$2.05</span>
    <!-- Stripe shows a blurred placeholder here (<span class="tx-blur"></span>) while the callout works.
         If you show the placeholder, keep the total pending too, or the numbers stop agreeing. -->
    <div class="tx-callout">
      <i class="tx-dot"></i><i class="tx-line"></i><b class="tx-pill">US$2.05</b>
      <i class="tx-line tx-dash"></i><span class="tx-node"><i class="tx-check"></i>Postcode: 99999</span>
    </div>
  </div>
  <div class="tx-row"><b>Total due today</b><b>US$22.05</b></div>
</div>
<style>
.tx-card{position:relative;width:380px;padding:8px 24px;border-radius:8px;background:#fff;
  box-shadow:var(--lift-2);font:13px/1.4 system-ui;color:#0A2540}
.tx-row{position:relative;display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-top:1px solid #E6EBF1}
.tx-row:first-child{border-top:0}
.tx-on>span:first-child,.tx-val{color:#9966FF}
.tx-blur{width:56px;height:22px;border-radius:4px;background:linear-gradient(#FAFAFA,#EDEDED 90%)}
.tx-callout{position:absolute;left:calc(100% + 6px);top:50%;transform:translateY(-50%);display:flex;align-items:center;white-space:nowrap}
.tx-dot{width:8px;height:8px;border-radius:50%;background:#9966FF;box-shadow:0 0 0 1px #fff}
.tx-line{width:24px;height:1px;background:#9966FF}
.tx-dash{background:none;border-top:1px dashed #9966FF}
.tx-pill{height:22px;padding:0 8px;border-radius:11px;background:#fff;font:500 11px/22px system-ui;letter-spacing:.18px;box-shadow:var(--lift-1)}
.tx-node{display:flex;gap:8px;align-items:center;padding:10px 14px;border-radius:8px;background:#fff;box-shadow:var(--lift-2)}
.tx-check{width:16px;height:16px;border-radius:50%;background:#9966FF}
/* Optional: pop in order when .play is added (rest state stays complete) */
.play .tx-callout>*{animation:tx-pop .32s cubic-bezier(.2,.8,.2,1) both}
.play .tx-callout>*:nth-child(2){animation-delay:.08s}
.play .tx-callout>*:nth-child(3){animation-delay:.16s}
.play .tx-callout>*:nth-child(4){animation-delay:.24s}
.play .tx-callout>*:nth-child(5){animation-delay:.32s}
@keyframes tx-pop{from{opacity:0;transform:scale(.8)}}
</style>
```

The card's parent needs room on the right (or `overflow: visible`) so the node can sit outside.

### 7.6 Crop and fade inside a tray

ramp-com tray, clickup-com fade, zed-dev text fade.

```css
.tray{position:relative;overflow:hidden;height:340px;border-radius:12px;
  background:#F4F2F0;border:1px solid rgba(33,33,33,.1)}
.tray .ui{position:absolute;left:40px;top:48px;width:680px;      /* wider than the tray: it leaves at the right */
  border-radius:12px 0 0 0;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.08);
  -webkit-mask-image:linear-gradient(#000 52%,transparent 92%);mask-image:linear-gradient(#000 52%,transparent 92%)}
.tray::after{content:"";position:absolute;top:0;right:0;bottom:0;width:20%;pointer-events:none;
  background:linear-gradient(to right,rgba(244,242,240,0),#F4F2F0)}
.fade-line{white-space:nowrap;overflow:hidden;
  -webkit-mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent calc(100% - 4px));
  mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent calc(100% - 4px))}
```

### 7.7 Light that means something

clickup-com halo under a dark card, and resend-com status glow and top spotlight.

```css
/* A blurred conic halo that spills only round the card's edges */
.halo{position:relative;isolation:isolate}
.halo::before{content:"";position:absolute;left:12%;right:12%;bottom:-10px;height:55%;z-index:-1;border-radius:50%;
  background:conic-gradient(from -39deg,#0091ff,#fa24ce 135deg,#fc6d7b,#fd9a46,#f687c6,#4fb9fa);
  filter:blur(28px);opacity:.75}
.halo>.mini{background:linear-gradient(#111 24%,#000);border:1px solid #2a2a2a;border-radius:8px}

/* A dark card lit from above, with one glow behind the key number */
.rs-card{position:relative;overflow:hidden;border:1px solid rgba(214,235,253,.19);border-radius:16px;background:#0A0A0A}
.rs-card::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(70% 80% at 50% 0,rgba(255,255,255,.06) 3%,transparent 70%)}
.rs-status{position:absolute;width:220px;height:220px;right:12%;top:-30px;border-radius:50%;pointer-events:none;
  background:radial-gradient(closest-side,rgba(34,197,94,.45),transparent);filter:blur(24px)} /* alpha picked for this recipe */
```

Put `.rs-status` behind the "98%" and nowhere else.

### 7.8 A receding deck

linear-app-customer-requests s05. Depth from width, offset and opacity, with page-colour shadows.

```html
<div class="deck"><div class="toast"></div><div class="toast"></div><div class="toast"></div><div class="toast"></div><div class="toast"></div></div>
<style>
.deck{position:relative;height:150px}
.toast{position:absolute;left:50%;height:64px;transform:translateX(-50%);border-radius:12px;
  background:rgb(25,26,27);border:1px solid rgb(35,37,42);box-shadow:rgb(8,9,10) 0 8px 12px,rgb(8,9,10) 0 0 64px}
.toast:nth-child(1){width:453px;top:0;   z-index:5}
.toast:nth-child(2){width:431px;top:18px;z-index:4;opacity:.7}
.toast:nth-child(3){width:409px;top:36px;z-index:3;opacity:.4}
.toast:nth-child(4){width:388px;top:54px;z-index:2;opacity:.1}
.toast:nth-child(5){width:366px;top:72px;z-index:1;opacity:0}
</style>
```

Put the real content (icon, title, "now") in the first toast only.

### 7.9 Paper, dot grid and grain

www-warp-dev dot grid, hex-tech and zed-dev noise. The noise is an inline SVG, so nothing is downloaded.

```css
.paper{position:relative;background:#FDFDFC;isolation:isolate}
.paper::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:radial-gradient(circle at 1px 1px,rgba(26,21,34,.07) 1px,transparent 0);background-size:16px 16px;
  -webkit-mask-image:linear-gradient(#000 40%,transparent);mask-image:linear-gradient(#000 40%,transparent)}
.paper::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.05;   /* 3 to 6% */
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
```

### 7.10 Motion that leaves a finished still

A scroll-linked build that is always complete once the element is in view. A full-page screenshot shows everything finished. Browsers without support, and reduced-motion users, get no animation and the finished state.

```css
@keyframes rise{from{opacity:0;transform:translateY(12px);filter:blur(4px)}}
@supports (animation-timeline: view()){
  @media (prefers-reduced-motion: no-preference){
    [data-step]{animation:rise linear both;animation-timeline:view();animation-range:entry 10% entry 70%}
  }
}
```

Each row has its own view timeline, so rows lower in a card finish later. That gives a natural stagger.

A connector that draws, then stays drawn (stripe-com-radar). The dashed line sits under a solid mask path that is drawn with `pathLength`.

```html
<svg viewBox="0 0 240 80" width="240" height="80" fill="none" class="wire">
  <defs><mask id="wire-m"><path class="draw" d="M8 16H120q16 0 16 16v16q0 16 16 16h80" stroke="#fff" stroke-width="4" pathLength="1"/></mask></defs>
  <path d="M8 16H120q16 0 16 16v16q0 16 16 16h80" stroke="#F44BCC" stroke-dasharray="4 4" mask="url(#wire-m)"/>
  <circle cx="8" cy="16" r="4" fill="#F44BCC" stroke="#fff"/>
  <circle cx="232" cy="64" r="4" fill="#F44BCC" stroke="#fff"/>
</svg>
<style>
.wire .draw{stroke-dasharray:1;stroke-dashoffset:0}           /* rest state: fully drawn */
.wire.play .draw{animation:draw 1.2s cubic-bezier(.4,0,.2,1) both}
@keyframes draw{from{stroke-dashoffset:1}}
</style>
```

Give each mask a unique id on the page. Add `.play` with an IntersectionObserver.

A "Working..." shimmer (cursor-com, windsurf-com):

```css
.working{background:linear-gradient(90deg,rgba(0,0,0,.36) 40%,rgba(0,0,0,.7) 50%,rgba(0,0,0,.36) 60%);
  background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;
  animation:shimmer 2s linear infinite}
@keyframes shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
@media (prefers-reduced-motion: reduce){.working{animation:none;color:rgba(0,0,0,.6);background:none}}
```

### 7.11 The scenario card (write this before any code)

This is not code. It stops the "AI mock" look before it starts. Example, from stripe-com s01:

```
Company:  Roastery (coffee shop). Domain roastery.com.
Person:   jane.diaz@... paying in store, 9:41.
Numbers:  Mocha Latte 5.50, Loyalty (10% off) -0.55, Tax 0.51  ->  Total US$5.46 (shown big).
Bad news: one declined method, or "Pay in 4 interest-free payments of US$40.73".
Reuse:    the same order on the terminal and in the web checkout.
Hero:     the US$5.46 figure. One accent: the selected payment row.
Relation: the terminal overlaps the browser's left edge: one system, two channels.
```
