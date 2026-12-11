# Motion

The label says "Motion", but on the best sites in this style motion is never decoration. It sits in the one or two places where it does a job: the product acting (an amount counts up, a chat types itself), the idea made visible (scattered dots settle into an ordered graph), the pacing of a long page (pinned scenes, stacked sheets), or the brand's personality (a sticker trail that runs once). Nearly all of these sites sell something the visitor cannot see, such as infrastructure, data, voice or a blockchain, and motion is how they make it visible. Each also picks one non-default material (warm paper and serif, pixel art, pen drawings, wireframe, glass render, still-life photography) and brings that material to life. The visitor should feel calm confidence with a few moments of delight: a long still frame, then a short change, about one new idea every 4 to 5 seconds of scrolling. The page reads like a film in acts, not a stack of blocks that fade up.

## When it fits

- **Fits well:** products with an invisible job that one animation can explain (Antimetal, Spade, Wispr Flow, Mercury). Brands whose name gives a picture (Base's square, Seed's dot, Tines' garden, Fiasco's joke). Studios and agencies whose page is the portfolio (Phantom Studios, Fiasco). Consumer products that want to leave the category grey (UGLYCASH, Cosmos).
- **Hurts:** a page whose one job is a sign-up or demo booking for a B2B tool, where the visitor wants price, integrations and a form in under a minute. Pinned scenes, 3D and long holds also hurt content-heavy sites, docs, pricing-led pages and audiences on slow phones.
- **How far to push it:** sign-up-led B2B, keep one hero set piece and one proof moment, and let everything else be still (Base and Sana barely animate and still feel designed). Brand sites for consumers, push to 3 or 4 set pieces. Studios and launches, the page can be the experience itself (Phantom Studios, Shopify Editions). Whatever the case, the form, price and main claim stay readable and reachable without waiting for an animation.

## Flavours

**1. The product at work.** Real UI built as DOM, looping or scrubbed, with one set of fake data used everywhere. Sites: mercury, spade, eleven-labs (also wispr-flow). Tools: HTML/CSS, GSAP, one JSON fixture; a screenshot is never enough.

**2. Order from noise.** An abstract or data-driven object that assembles itself and returns at the end. Sites: antimetal, tempo, cosmos. Tools: canvas or three.js, GSAP ScrollTrigger, Lenis; Blender if the object is pre-rendered.

**3. A rendered object scrubbed by scroll.** One expensive pre-rendered hero (capsule, glass slab, mascot) played as frames or alpha video while copy changes. Sites: seed, integrated-bio, phantom-studios. Tools: Blender 5 headless, ffmpeg, GSAP, canvas image sequence; GPT Image or Nano Banana for stills.

**4. A drawn world.** Pixel art, pen drawings, botanical line art or collage stickers carry the colour; the interface stays quiet. Sites: cofounder, tines, uglycash (also amplemarket). Tools: GPT Image or Nano Banana with image editing for a consistent set, Python imaging for pixel and cut-out treatments, GSAP MotionPath, Lottie.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`spade/frames/0002.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) The product at work: for a product with an invisible job that its own interface
   can show acting; see spade/frames/0002.jpg. (b) Order from noise: when the product's job is an idea,
   such as infrastructure or data, that an object can show assembling; see antimetal/frames/0005.jpg.
   (c) A rendered object on scroll: when the product or brand has one object worth an expensive render (a
   capsule, a glass slab, a mascot), made in Blender when it's installed; see
   integrated-bio/frames/0008.jpg. (d) A drawn world: for a brand whose name gives a picture, or a
   consumer product leaving the category grey; see cofounder/frames/0003.jpg.
2. **Where does the idea come from?** (a) The name or main noun: when it gives a picture; see
   base/frames/0003.jpg, a square used everywhere. (b) What the product does to its material: when its
   job can be drawn as one movement; see wispr-flow/frames/0003.jpg, a line of speech. (c) The opposite
   of the category: when the category has a default look to leave (a dark page with purple glow for AI);
   see mercury/frames/0003.jpg, warm paper for a bank. When none is clear, draft one of each from the
   brand and take the one that best shows what the product does.
3. **How much motion?** (a) A calm page with one hero set piece and one proof moment: for a sign-up-led
   B2B page, and the only one for a Quiet page; see base/frames/0010.jpg. (b) Scenes with 2 to 3 pinned
   moments: the default, and for consumer brand sites; see seed/frames/0020.jpg. (c) The page is the
   experience, nearly an app: for studios and launches; see phantom-studios/frames/0010.jpg.
4. **Which ground and type voice?** (a) Warm paper with a serif: for infrastructure, finance or research
   that should read as considered, the opposite of the dark AI page; see antimetal/frames/0003.jpg.
   (b) Pale tinted ground with heavy condensed caps: for a loud consumer product; see
   uglycash/frames/0003.jpg. (c) Near-black with cream text: for a developer tool with a dark product
   interface, kept clear of purple glow; see retool/frames/0003.jpg. (d) Flat saturated colour per
   chapter: for a launch or edition told in chapters; see shopify-editions/frames/0010.jpg.
5. **Which assets?** (a) Real product UI or screenshots the product has: rebuild them as DOM
   (mercury/frames/0010.jpg shows how they become looped panels). (b) A logo or mascot to build from; see
   phantom-studios/frames/0004.jpg. (c) Nothing yet, so generate everything: paintings and pixel scenes
   with `board_generate_image`, renders in Blender when it's installed; see cofounder/frames/0020.jpg.
6. **What is the one action?** From the brief's main action: (a) sign up, (b) book a demo, (c) download,
   or (d) just look. This decides how much room the set pieces get. Whichever, the form, price and main
   claim stay readable and reachable without waiting for an animation.

## Creative plan

Plan on paper, or as frames on a board, before making anything.

1. **Concept.** Write one sentence: "the page is a ___ that ___." It comes from the product's name, its material or the opposite of its category. Examples: a research journal for production infrastructure (antimetal), a record collection for a release page (shopify-editions), a garden growing out of old machines (tines).
2. **One rule held to the smallest part.** Choose a single device and use it everywhere: blur-to-sharp on every line (cosmos), a block that slides off every headline (integrated-bio), one line of speech returning seven times (wispr-flow), 1 px brackets and mono labels (antimetal, spade). The rule must reach the nav, the buttons, the footer and the form fields.
3. **Set pieces.** Pick 2 or 3 and make them excellent. A hero object, one pinned scrubbed scene, one product loop. Everything else is calm type on a tinted ground. Spend the budget on assets no icon library can supply.
4. **Scroll storyboard.** Opening (0 to 4 s: the brand gesture and the claim, product already working or one strong object); held scenes (each one idea, 3 to 6 s of scroll, with a visible progress cue); hand-off (the ground changes, a sheet slides over, the object morphs, so the reader knows a chapter ended); ending (the opening image returns, simplified or inverted, then a giant wordmark and one action). Plan at least one dark or inverted chapter and one breath of plain content.
5. **Asset list.** For every scene: what is shown, how it is made (render, generate, film, DOM), file type and size, mobile version, still poster. Count the hero object, 3 to 5 supporting renders, textures, any video loops, the mock UI data fixture, and the type files.

## Production

**Pre-rendered 3D (Blender 5, headless).** Script it in Python. One key light plus a large soft fill, a tinted world colour matching the page ground, 128+ samples with denoise, filmic or AgX. Frame the object with generous empty space on the side where type sits. Render a 120 to 240 frame turntable or open-close at 1600 px high, transparent (PNG sequence), then encode with ffmpeg to WebM (VP9 alpha) and MP4 for Safari, plus a poster. Keep materials to one or two (glass and copper, clay, chrome); that is what makes the set look designed (integrated-bio, seed). Export glTF only when the visitor needs to orbit it in three.js (tempo, phantom-studios).

**Generated stills (GPT Image, Nano Banana).** Write the world once, then reuse it: "still life, one object on a [colour] seamless ground, soft window light from the left, 85 mm, shallow depth of field, matte, no text". Generate one hero, then use image editing to produce the rest from it so palette, light and lens match. Use for photographs (sana, seed), painted scenes, textures, characters (amplemarket) and glass-looking objects. Always generate at 2x, then crop, regrade and add grain.

**Video (Veo, Sora, stock).** Short loops of 4 to 8 s: slow macro, motion-blurred landscape as a breath (tempo, wispr-flow). Generate 3 takes, choose the one with no morphing or text. Cut with ffmpeg, loop with a crossfade, no audio, 1080p, under 3 MB where possible.

**Pixel and drawn art.** Author at about 240 x 150, scale with `image-rendering: pixelated`; build dissolve edges from squares of the same block size (cofounder). For pen or botanical art, generate on white, then use Python imaging to threshold, cut out and recolour to the palette (tines, amplemarket).

**Treatments (ffmpeg, Python imaging).** Grain at about 8 percent, one colour grade per set, duotone or threshold for the "second visual language", and one transparent PNG per cut-out. Apply the same treatment to every asset or none.

**Interface layer.** Build mock UI as real DOM at small scale from one JSON fixture (same merchant, same amount, same timestamp in hero, JSON and phone, as in spade). Tinted ground (paper #D8D8D0 to cream), one action colour used only for action, two or three type voices (light display, a serif or grotesque, small mono caps at 11 px or larger), hairlines at 1 px. Headlines 54 to 140 px, leading 1.0 to 1.1, tracking -0.02 to -0.04 em. Body at 16 px or more with at least 4.5:1 contrast.

**Motion and scroll.**
- Lenis for smooth scroll; GSAP ScrollTrigger for scrubs. Pinned sections 300 to 500 vh tall (`position: sticky` or `pin: true`), one `progress` value driving canvas frame, video `currentTime`, SVG dash offset and text opacity.
- Fades 300 to 600 ms, soft ease-out; big moves expo-out, 0.8 to 1.2 s; scrubs linear. No bounce.
- Text reveals: pick one. Blur(8px) to sharp, 40 ms stagger per word; or opacity 0.3 to 1 scrubbed per word; or a block `scaleX` to 0, origin right, 60 ms stagger.
- Sheets: top radius 40 to 90 px, each sliding over the last. Ground change: CSS variable set by IntersectionObserver, 200 to 500 ms transition.
- Loops in panels: 4 to 5 s per state, 400 ms cross-fade with 10 px translate, start at 60 percent in view, pause off screen.
- Pinned scenes hold no more than 6 s of scroll for 20 words.

**What to check.** Screenshot the board frame by frame; scroll the page at normal speed and fast; check the headline and the main claim are sharp over every image; test at 390 px width (pins become stacked still scenes); `prefers-reduced-motion` shows posters; each video and canvas has a poster and a pause control; total page weight; no half-covered headlines or grey placeholders during a state change; the opening image returns at the end.

## Moves

- **Order emerging from noise** (antimetal): about 90 black dots jitter, then turn orange and olive and pull into a spoked graph in about 2 s. It shows the product's job without a screenshot. Build: canvas with d3-force, add a link force at 3 s, tween colour, keep ambient drift.
- **Copy-scrub on a moving image** (integrated-bio): pin the frame, scrub three sentences from dim to full while the render changes angle, with a "01 / 03" counter. Build: ScrollTrigger pin, SplitText words, video time from progress; keep each statement short.
- **Scrubbed proof** (seed): a pinned capsule opens while "4.2x" counts to "4.6x" with the sample size beside it. A claim shown as a mechanism. Build: frames on canvas, number interpolated from the same progress.
- **Data object as hero** (spade): a receipt whose amount counts from $0.62 to $14.00 while a line-art coin draws in. Input and output in two seconds. Build: tabular mono figures tweened over 1.5 s, SVG or alpha WebM coin.
- **Blur-to-sharp type rule** (cosmos): every heading enters out of blur, word by word. One rule makes the page feel like a lens. Build: spans with blur(8px) and opacity 0, 40 ms stagger, on scroll.
- **Content as decoration** (cosmos): 30 to 50 tiny rotated, depth-blurred tiles fall into the hero and return around the final button. Build: absolute cards with random 3D rotation, a clear circle for text, a bottom mask.
- **Text on a line** (wispr-flow): real words running on a curve through a waveform pill, with a live "Removed repetition" chip. Build: SVG textPath with animated `startOffset`; reuse the line in the CTA and the logo.
- **Title card that becomes the page** (fiasco): one word on a flat yellow card, a black shape swallows it and becomes the first block. A loader that tells the story in 1.5 s. Build: GSAP SVG path morph with content already loaded underneath.
- **One sticky sculpture that morphs** (tempo): a thin-line 3D object on one side changes shape per chapter. Build: sticky three.js canvas, shared line loops, parameters keyed to section progress, depth-based alpha.
- **Mascot as loader** (phantom-studios): a character changing material every half second, resolving from pixel blocks, dissolving into the app. Build: pre-rendered frames on canvas, a mosaic shader stepping 12 px to 1 px.

## Pitfalls

- **Effects without an idea.** Fade-up on every block, a gradient orb, a glowing particle field. Every effect here traces back to what the product does or what the name says.
- **Template after the hero.** A strong top, then logo wall, three icon cards, stat strip, testimonial cards, gradient CTA (amplemarket's lower half, stripe's ten competing ideas, eleven-labs' bento repeated three times). Carry the rule and the material down to the footer.
- **Category default.** Dark page with purple glow for AI or developer tools. The best sites here do the opposite of their field.
- **Generated assets that give themselves away.** Plastic, over-smooth renders with no scale; the same lighting in nothing matching; floating objects with no contact shadow; nonsense text and extra fingers; gradients with no grain; a set where each image has a different lens and palette. Fix with one world prompt, image editing for the set, a shared grade and grain, and a check of every asset side by side.
- **Pinned scenes that outlast the content** (integrated-bio's 19 s, antimetal's 12 s). Give each a job, a progress cue and an end.
- **Low contrast and tiny type.** 9 px mono (phantom-studios), grey captions at 3:1 (cosmos, base), unlit scrub text, washed mock UI (cofounder). Keep the claim sharp.
- **Reveals that look broken.** Half-covered headlines, grey placeholder tiles, a black empty video box. Finish the state before showing it.
- **Style drift.** A second visual language is fine if deliberate (eleven-labs' line drawings for safety), not by accident.
- **Heavy build, no fallback.** WebGL and video need posters, a pause control, reduced-motion handling and a phone plan.
- **Repeating the call to action** five times in the same form.

## Look at

- **antimetal** (frames 0003 to 0008): the dot cloud turning into a graph, then 0013 to 0018 the self-drawing chart.
- **spade** (0001 to 0003): receipt count-up and coin; 0013 to 0020 the problem panel dissolving to the grid page.
- **cosmos** (0002 to 0010): empty page, falling tiles, blur type; the growing video card later.
- **integrated-bio** (0001 to 0004): dot to inset frame; then the pinned copy scrub and the block reveal on headlines.
- **wispr-flow** (0001 to 0005): the text ribbon through the pill; find the same line returning near the end.
- **seed** (pinned capsule section): number counting beside the opening capsule, then the footer.
