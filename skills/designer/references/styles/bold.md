# Bold

Bold is not heavy fonts. Cash App sets its headline in regular weight, Metalab and re_ in light serifs. Bold is commitment: one decision pushed further than a cautious team would push it, then left alone. The decision is a scale (re_ and Instrument set the name as the layout, Shopify Design makes one number 500 px tall), a colour (Yellowbird floods the page yellow, re_ prints everything in one red with no black), a world (Air is one continuous sky, CTRL is a toy box) or a voice ("YOUR BANK WON'T DO THIS."). The visitor should feel that someone is in charge and knows exactly what this is. Most of these pages are quiet over most of their area, and the loud thing is allowed to be loud because the rest is calm. About half have a sense of humour, often in a serious category: money, wallets, government health advice. Play is part of the feeling.

## When it fits

It suits brands whose name, mark, material or attitude can carry a whole page: consumer money apps (UGLYCASH, Cash App, CTRL, Fluz), food and drink with a character (Yellowbird, Impossible Foods, re_), studios and tool makers that are their own proof (Instrument, Metalab, GSAP, Jitter, Affinity), launches, events and campaigns (Nike After Dark Tour), public-interest pages with a message (Eat Real Food). It also suits a creative-tools product that wants to feel made by people (Air).

It hurts where the page's one job is a sign-up or a demo booking for a B2B tool, or where visitors arrive with a task (docs, pricing, comparing vendors). In the studies, about 11 of 20 sites have no primary button on the first screen, and that is the style's most consistent cost.

How far to push: for a campaign, studio or character brand, go all the way (Nike, Yellowbird, KODE Immersive). For a consumer product that must convert, push the type, colour and one set piece but keep a button on screen (CTRL's lime pill follows the scroll and grows into the full button at the end; Cash App's QR code is the hero). For B2B, borrow the discipline (one idea, one rule, honest content) and cut the long holds. The best of the set are Air, Zipline, CTRL, Eat Real Food, re_, Shopify Design, GSAP and Affinity. Each combines one idea, a rule system and one or two unreasonable set pieces.

## Flavours

**1. Poster and wordmark.** The name or one line, set so large it is the layout, in one or two colours, with almost no imagery. Sites: re_ (`re`), Yellowbird (`yellowbird`), Instrument (`instrument`), Nike After Dark Tour (`nike-after-dark-tour`). Tools: CSS, SVG, GSAP, ffmpeg for graded footage. The cheapest flavour and the safest if you have no art.

**2. Rendered objects.** Glossy 3D things or a character cast sit on flat colour, around or over the type, pre-rendered and played as images or transparent video. Sites: UGLYCASH (`uglycash`), Fluz (`fluz`), Coda (`coda`), Cash App (`cash-app`). Tools: Blender headless, GPT Image or Nano Banana for sticker-style objects, transparent PNG/WebP, GSAP.

**3. A whole world.** One metaphor decides the background, material, motion and footer. Sites: Air (`air`, a sky), Zipline (`zipline`, the logo as a window onto footage), Eat Real Food (`eat-real-food`, a dark room and a cream room), CTRL (`ctrl`, a toy box). Tools: Blender or image generation for the hero asset, photography or Veo/Sora footage, GSAP ScrollTrigger pins, Lenis.

**4. The page performs the product.** The headline, footer or demo is made with the product's own method. Sites: GSAP (`gsap`), Jitter (`jitter`), Affinity (`affinity`), Shopify Design (`shopify-design`, a stat as a clock). Tools: GSAP with SplitText-style splitting, Lottie, three.js for a shader transition, ScrollTrigger scrub.

A fifth, for ambitious teams: type colliding with live 3D (KODE Immersive, `kode-immersive`), using three.js behind or in front of DOM text.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`yellowbird/frames/0002.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which kind of bold?** (a) A name or line as a poster, one colour: when the name can be the layout,
   and always when there is no art; the cheapest and safest; see yellowbird/frames/0002.jpg,
   re/frames/0003.jpg. (b) Rendered objects on flat colour: for consumer money apps and brands that can
   carry a joke in objects or a cast; see uglycash/frames/0003.jpg. (c) One world with a metaphor: when
   the name, mark or material can become a place (a sky, a toy box, a window); see air/frames/0003.jpg,
   zipline/frames/0002.jpg. (d) The page performs the product: for studios and tool makers that are
   their own proof; see gsap/frames/0003.jpg, shopify-design/frames/0003.jpg.
2. **Where does the idea come from?** (a) The name or logo (Air, CTRL): when it can become a place or an
   object; see ctrl/frames/0002.jpg. (b) A single fact or number (Shopify Design): when one number makes
   the whole case; see shopify-design/frames/0034.jpg. (c) The product's own method: when the product
   makes the kind of thing the page is made of (animation, design); see gsap/frames/0003.jpg. (d) A
   before and after or a stance (Eat Real Food): for a page with a message or a brand with a position;
   see eat-real-food/frames/0001.jpg. If none is clear, work up three from the name and the brief, and
   keep the one whose "this page is a ___" sentence names a thing.
3. **What does the first screen do?** (a) Pure brand moment, no button: for a campaign, studio or
   character brand; see kode-immersive/frames/0004.jpg, yellowbird/frames/0002.jpg. (b) Brand plus one
   clear way in: the default, and the one for a consumer product that must convert; see
   ctrl/frames/0002.jpg. (c) A short opening beat, then content in under 4 seconds: when the opening is
   a brand object worth a second or two (Zipline's logo growing into footage); see
   zipline/frames/0002.jpg. For B2B, never (a).
4. **How much motion?** (a) Ambient loops only, normal scroll (cash-app, re): for B2B, and for visitors
   who arrive with a task. (b) One opening beat plus a few pinned scenes: the default for a consumer
   product or a world; see air/frames/0003.jpg, ctrl/frames/0030.jpg. (c) A film paced by scroll with
   long holds: for a campaign, launch or studio only, since it costs 10 to 20 seconds of scroll per
   idea; see zipline/frames/0015.jpg, shopify-design/frames/0034.jpg.
5. **Which assets?** (a) Photos, footage, a mascot or a logo file the product already has: use them as
   the base. (b) Nothing: choose flavour 1 or generate a single art language, never placeholder icons or
   stock photos. (c) Generated art, when the page is built around one object, character or material:
   decide which one, then make it with `board_generate_image` (or render it in Blender when it's
   installed); see uglycash/frames/0003.jpg or fluz/frames/0003.jpg.
6. **How loud is the voice?** (a) Dry and declarative (Nike): for a campaign, an event or a launch.
   (b) A dare or joke (UGLYCASH, Impossible Foods): for a serious category such as money or food, and
   only if the brand can back the joke with honest content; see impossible-foods/frames/0003.jpg.
   (c) Sincere with a position (Eat Real Food): for a page with a message to carry.

## Creative plan

Plan before making anything, in this order.

**Concept.** Work out what the product's name, mark, material or attitude would look like as a place. Write one sentence, "this page is a ___", then test it against Air (a sky), CTRL (a key), re_ (a blank to fill), Zipline (a window). If the sentence is "a modern, bold landing page", stop and find another.

**The one rule, held to the smallest part.** Choose one rule and apply it to buttons, inputs, captions and footer: one ink (re_), one line weight (CTRL and Yellowbird use 2 px), one shape (Zipline's lens, Coda's squircle), one light source (Nike's red on black), or colour only inside tiles (UGLYCASH). Write it as tokens before any layout.

**Set pieces.** Pick two or three unreasonable things and budget the assets for them: a mushroom meadow on a file tool (Air), a hot dog on a keychain (UGLYCASH), a clock with eyes (Cash App), a stat as a countdown (Shopify Design). Everything else stays calm and small.

**Scroll storyboard.** Write it as a film.
- Opening (0 to 4 s): one beat that is a brand object, such as Zipline's logo growing into footage in about 1 s or Air's ribbon drawing itself over 3 s. Keep a way in visible.
- Held scenes: one sentence or one object per screen, each pinned 1 to 3 viewports, with empty beats on purpose (Eat Real Food).
- Hand-off: a hard cut, a covering sheet (Zipline) or a colour flip (Eat Real Food's dark room to cream room) at the moment the message turns.
- Ending: echo the opening (Zipline closes on people looking up, CTRL says "Take Ctrl." twice, Air brings the glass word back over a meadow) and end on the call to action, not a link farm.

**Asset list.** Name every asset by what it is and where it appears: hero object, character poses, 4 to 8 tile objects, textures, footage, 3 to 4 clip shapes, wordmark SVG. Make the hero asset first. Layout is a display case for the art.

## Production

**Hero object (Blender 5, headless).** Script it in Python: import or model the object (a bevelled slab, a squircle, a tube following a curve for glass lettering), assign a Principled BSDF (glass with transmission 1, IOR 1.45, thin rim highlight; or chrome; or black rubber), light with one large softbox plus one rim light and an HDRI for reflections, camera 50 to 85 mm, film transparent, Cycles with denoise, 2048 to 3000 px. Render a still as PNG with alpha and a 4 to 6 second turntable or loop as image sequence, encode with ffmpeg to WebM (VP9 alpha) and HEVC for Safari. Export glTF only if the visitor must drag it (three.js).

**Generated objects, characters and tiles.** Use GPT Image or Nano Banana. Write a style sheet first: one lighting direction, one material, one background colour, one camera height. Then generate every asset from the same sheet, and use image editing with the first image you keep as reference to keep a set consistent (same character, new pose; same object, new colour). Prompt outline: subject, material, light, camera, flat solid backdrop for cut-out, "no text". Remove backgrounds with Python imaging, trim, export WebP with alpha. Never mix airbrush, CGI, photo composite and flat art, as Fluz does.

**Photography and footage.** Warm, specific, graded, not stock (Zipline's people looking up). Use Veo or Sora for 4 to 8 second loops, stock video for texture. Grade in ffmpeg: one LUT or curve across the set, grain, optional grayscale plus a single hue overlay (Nike cuts grayscale footage every half second and flashes it red). Cut every clip to the same aspect ratio.

**Type.** One heavy condensed or extended display face, a neutral grotesque, optionally a 9 to 12 px mono label. Display: `font-size: clamp(80px, 10vw, 190px); line-height: .85 to .95; letter-spacing: -0.04em`. Wordmarks: inline SVG or 20 to 28vw with `overflow: hidden`. Size ratio from display to body of 9:1 up to 60:1 with nothing in between.

**Colour.** Define `--paper`, `--ink`, `--accent` and per-section `--accent` as data. Tint black toward the hue (Eat Real Food #0D0002, Fluz #1A0F10). Keep fills flat. Colour is a ground or a fill, rarely a text colour.

**Interface layer.** Pill buttons about 16 of 20; a floating or glass nav with a vignette so white text holds on any ground (Air); small caps or mono eyebrows with hairlines (Instrument); tile grid with 12 to 16 px gap, 14 to 24 px radius, `overflow: hidden`, the same caption position everywhere, wild content inside; phones cropped by the tile edge. Glass in small doses only: `rgba(255,255,255,.1)`, `backdrop-filter: blur(12px)`, 1px border at .25.

**Motion and scroll.** Lenis for smooth scroll, GSAP ScrollTrigger for pins (`pin: true; scrub: 1`, or sticky inside a 300 to 400 vh wrapper). Opening beat 0.9 to 1 s with `expo.out`, over by 4 to 5 s. Letter-by-letter headline: stagger 0.06 s, `back.out`. Grey-to-dark word reveal mapped to scroll. Counters 2 s ease-out. Marquees are linear CSS loops. Ambient float 6 to 8 px over about 5 s. Stepped mascot faces use `steps()`, 6 to 8 poses. Pre-rendered videos scrubbed by `currentTime` for the hero object. Provide `prefers-reduced-motion` (no study shows one) and a poster for every video.

**Check.** Screenshot at 1440 and 390 wide at each storyboard beat. Body text at least 4.5:1 on its ground (the studies fail on red on burgundy, pale grey on blue). No held screen empty for more than about 3 seconds. Mobile: replace pins with plain stacks, drop WebGL gates. Is the one rule visible in the footer, the FAQ and the buttons? Is the first button reachable?

## Moves

**Name as world** (Air): the page is one fixed gradient sky with 4 to 6 transparent cloud layers drifting at different speeds, glass cards, and the hero glass word shrinking into the nav logo after about 3 s, returning over a meadow in the footer. Works because one metaphor decides everything. Build with a rendered ribbon on alpha, parallax layers, `backdrop-filter` cards.

**Quiet page, one shout** (Air): a 245 px, three-line condensed manifesto pinned for a few seconds in otherwise small type. Sticky container, `line-height: .85`.

**Logo as window** (Zipline): the mark opens from a 0.6 s cream screen into footage, masks photos later, is drawn as a halo, and closes the page. SVG path as `clip-path`, scaled over about 1 s with ease-out.

**One outline for everything** (CTRL, Yellowbird): `--line: 2px solid #0a0a0a` on buttons, FAQ rows, inputs, coins, phone frames. Unrelated parts become one family.

**Serious topic, silly objects, literal caption** (UGLYCASH): a rendered RISK sign and a "WE ARE NOT A BANK" newspaper stack, each with a plain one-line caption in the same place. Trust comes from the caption.

**Number as scene** (Shopify Design): "every 26 seconds" becomes a 500 px numeral counting 26 to 17 with an orange second hand, pinned 2 to 3 viewports. One transition (pixel blocks, RGB split) reused at every scene change.

**Two rooms** (Eat Real Food): tinted black for the problem, cream for the answer, a hard edge at the moment the message turns, accent colours in only one room. Reuse one illustration set at three scales.

**Headline performs** (GSAP): letters fall in with random offsets, rotation, `back.out` and a stray character, settling into live text in about 3 s.

**One ink on paper** (re_): every line and word in the same red on cream, secondary states at about 35 percent, a 17-item category list at 72 px with cut-outs overlapping the words. Build with two tokens and transparent food cut-outs.

**Type behind, object in front** (KODE Immersive): DOM headline under a transparent WebGL canvas, glossy object covering part of a word. Keep the type large enough to survive the cover.

## Pitfalls

- Big type, saturated colour and a gradient are not the style. Without an idea from the name or product, you have a big headline on a template. Fluz's dark middle, Jitter's back half and Coda's hero lose the idea and fall back to centred text and line icons.
- Even, safe layout: equal cards, one radius, centred hero with two buttons, three icon columns. Something should always be cropped, overlapped, off-axis or oversized.
- The purple-blue glow, a gradient on every card, five accents. These sites use flat, ruled colour.
- A great hero followed by a stock kit: tiles, release-note cards, pricing cards in a different layout system each (Jitter). Apply the one rule to every section, including the footer.
- Generated assets give themselves away by mixed lighting and style across a set, glossy blobs with no object logic, melted or invented text on objects, the same shiny gem on every card, and plastic skin. Fix with one style sheet, reference edits, no text in images, and a grain and colour grade over everything.
- No assets: placeholder icons and stock photos flatten the page at once. With no art, choose flavour 1.
- Over-pinned scroll and dead black or white gaps (Coda, Leonardo, Affinity's ten seconds of wordmark) read as a failed load.
- Hiding the action and the nav (Metalab, Nike, Shopify Design). Decide it on purpose.
- Accidental illegibility: red on burgundy, 9 px mono on colour, faded Nike cities below 2:1.
- A signature effect used once is a gimmick. Repeat it (Shopify's portal, Zipline's lens).
- Limp copy under a bold look ("Elevate your experience"). Write one sentence with a position.

## Look at

- **air** (`air/frames/0001.jpg` to `0004.jpg`): the ribbon drawing and shrinking into the nav; `0057.jpg`: the night meadow footer.
- **zipline** (`zipline/frames/0001.jpg` to `0003.jpg`): the logo opening into footage; `0015.jpg`: the drone placing words on the pinned line.
- **ctrl** (`ctrl/frames/0002.jpg`, `0062.jpg`): the 2 px outline system, the lime pill, and the ending that echoes the headline.
- **eat-real-food** (`eat-real-food/frames/0000.jpg` to `0002.jpg`): the green curtain; later frames for the room flip.
- **shopify-design** (`shopify-design/frames/0002.jpg` to `0003.jpg`, `0034.jpg`): the glitch headline and the tunnel dive.
- **re** (`re/frames/0030.jpg`): the giant category list with cut-outs; **yellowbird** (`yellowbird/frames/0002.jpg`): the wordmark with mascot.
