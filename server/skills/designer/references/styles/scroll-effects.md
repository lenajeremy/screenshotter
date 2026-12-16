# Scroll Effects

The label sounds like parallax and fade-ups. The sites behind it do something else: they treat the page as a short film and the scroll wheel as the playhead. A section is a scene. Something stays on screen while the visitor scrolls, and the thing on screen changes: a chart draws (Antimetal), a video shrinks into a card (Square, Lassie), a sentence brightens word by word (IntegratedBio), a line-art sculpture becomes another shape (Tempo). The visitor should feel led. The argument arrives in the order the designer chose, one beat per scroll step, and nothing has to be hunted for. 17 of the 20 studied sites hold at least one pinned scene, but the best spend scroll in only one to four places and make each place carry meaning. If the effect could be removed without losing the point, it was decoration.

## When it fits

- **Fits well:** products whose job is hard to show in one picture, where a process or an argument builds in stages (Antimetal's stack, General Intelligence Company's four-state figure, Spade's messy record turning clean). Brands with one strong material or object (Jeton's coin, Tempo's sculpture). Consumer and health brands that sell a feeling through film (Superpower, Zoox, Lassie, Square). Studios, labs and launch or "edition" pages, where the page is the event (Shopify Editions, Fiasco).
- **Hurts:** a page whose one job is a demo booking or sign-up for a B2B tool, where the visitor wants price, integrations and a form in under a minute. Also docs, pricing-led pages, and audiences on weak phones. A pinned scene that holds a visitor for 20 seconds and says little (Lattice, Giga's 28-second tour) costs more than it gives.
- **How far to push:**
  - Studio, launch or concept page: a full film with acts, 2 to 3 minutes of scroll, a designed opening and ending (Shopify Editions, General Intelligence Company).
  - Consumer brand: one pinned film section and a hero that becomes the next scene; the rest plain scroll (Superpower, Square).
  - Serious software or finance: two or three set pieces that show the product's mechanism, a calm page around them, a normal call to action in the first screen (Antimetal, Tempo, Mercury).
  - Always: a stacked, unpinned fallback for each scene, a reduced-motion mode, a poster for every video, and a way to scroll past.

## Flavours

1. **The argument drawn as you scroll.** Diagrams, charts and figures that build in stages while a caption steps along; the scroll is the explanation. Sites: antimetal, general-intelligence-company, spade. Tools: inline SVG, GSAP ScrollTrigger (pin, scrub), Lenis, CSS 3D for tilts, a board to storyboard the states.
2. **The film you scrub.** A pinned stage of footage or rendered video where chapters, words and a counter change with progress, and the hero shrinks into the next scene. Sites: superpower, integrated-bio, lassie, square. Tools: Veo or Sora clips or stock footage, ffmpeg for grade and re-encoding, GSAP, Lenis, Blender or image generation for stills and posters.
3. **One object that changes with the chapters.** A single sculpture, coin or token fixed on screen, morphing or turning as the page moves. Sites: tempo, jeton, shopify-editions. Tools: Blender (renders, turntables, glTF), three.js or react-three-fiber, GSAP, alpha video via ffmpeg.
4. **Colour, sheets and type as the scenes.** No 3D or film: a flat palette of full-screen colour changes, rounded sheets that slide over each other, giant type and counters. Sites: ada, fiasco, mercury. Tools: HTML, CSS (sticky, clip-path), GSAP, SVG, image generation for a few illustrations.

## Decisions

Make each one yourself, in order, from the brief and the product, and write it with its reason in the
plan's Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`antimetal/frames/0030.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **What kind of scroll story is this?** (a) Explaining how something works, step by step: for a product
   whose job is hard to show in one picture, where a process or an argument builds in stages; see
   antimetal/frames/0030.jpg and general-intelligence-company/frames/0030.jpg. (b) A film that plays as
   you scroll: for consumer and health brands that sell a feeling through film; see
   superpower/frames/0030.jpg and lassie/frames/0020.jpg. (c) One object that changes: for a brand with
   one strong material or object; see tempo/frames/0020.jpg and jeton/frames/0027.jpg. (d) Colour blocks,
   sheets and big type: when there is no 3D or film to make, and for launch or edition pages; see
   ada/frames/0030.jpg and fiasco/frames/0020.jpg.
2. **Where does the idea come from?** (a) The name or logo made physical (a disc, a flower, a hand): when
   the name or logo is an object; see jeton/frames/0003.jpg and lassie/frames/0040.jpg. (b) The product's
   own mechanism made visible: when the product does something you can show in steps; see
   spade/frames/0010.jpg and antimetal/frames/0030.jpg. (c) A place and a feeling: when the product can
   live in a place that changes with the time of day; see general-intelligence-company/frames/0004.jpg
   (day) and general-intelligence-company/frames/0007.jpg (sunset). (d) None stands out: draft three,
   from the product's name, its material and its one claim, with a board sample of each, and take the
   strongest.
3. **How much motion?** (a) One big set piece, the rest plain: for a consumer brand, one pinned film and
   a hero that becomes the next scene; see superpower/frames/0030.jpg. (b) Three or four set pieces: for
   serious software or finance, each showing the mechanism, with a calm page around them; see
   antimetal/frames/0030.jpg and antimetal/frames/0045.jpg. (c) A full film with acts: for a studio,
   launch or concept page; see shopify-editions/frames/0040.jpg and shopify-editions/frames/0110.jpg.
   (d) Quiet touches only: for a page whose one job is a demo booking or sign-up; see
   mercury/frames/0030.jpg.
4. **Light or dark ground?** (a) Warm paper, mostly light: the default, and the ground for diagrams and
   figures; see antimetal/frames/0010.jpg and integrated-bio/frames/0008.jpg. (b) Full-screen colour per
   chapter: when colour, sheets and type are the scenes, and for launch pages in chapters; see
   shopify-editions/frames/0060.jpg and ada/frames/0030.jpg. (c) Dark bookends with light between: when
   the ending echoes a dark opening; see square/frames/0050.jpg. (d) Dark throughout: for a product whose
   own interface is dark; see giga/frames/0010.jpg.
5. **Which assets?** (a) Real footage or product photos the product already has: use them, graded to one
   look; see zoox/frames/0030.jpg and sana/frames/0005.jpg. (b) Nothing yet, for a film: generate stills
   with `board_generate_image`, and the film if you can make video; see lassie/frames/0001.jpg and
   superpower/frames/0003.jpg. (c) Nothing yet, for one object: render it in Blender when it's installed,
   or build it in three.js; see jeton/frames/0003.jpg. (d) Line art and diagrams only, drawn in SVG: for
   the argument drawn as you scroll; see tempo/frames/0003.jpg and spade/frames/0010.jpg.
6. **How tall should the page be?** (a) Short, every screen a scene (about 6 to 9 screens): for a page
   whose job is a fast decision; see sana/frames/0005.jpg. (b) Medium, one hero scene and 3 held scenes:
   the default for a consumer brand or serious software; see integrated-bio/frames/0020.jpg. (c) Long, a
   full show: for a studio, launch or concept page, 2 to 3 minutes of scroll; see
   shopify-editions/frames/0100.jpg.

## Creative plan

Plan on paper, then on a board, before building anything.

1. **Find the idea.** Take it from the product's own world: the name (Jeton is a token, so everything is a disc), the material (Spade slices a coin like a scan), the product's behaviour (Giga's KPI line is the hero), or a denial (Zoox: "It's not a car"). Write one sentence that says what the page will never show. Zoox shows no specs; Portrait hides the blockchain.
2. **Set one rule and hold it to the smallest part.** One material, one reveal device, one accent. IntegratedBio uses blocks sliding off words three times so it becomes a signature; General Intelligence Company is pixel art down to the type edges. Write the rule down and test every asset against it.
3. **Pick the set pieces.** Two to four. Each must show the product's mechanism and add a fact that no other scene adds. If a scene repeats the headline, cut it.
4. **Storyboard the scroll** as frames on a board, with a scroll length beside each:
   - **Opening (0 to 3 s, no scroll):** a designed first frame that already moves (IntegratedBio's dot growing into a frame, Fiasco's wave, Giga's text decode, Tempo's lines gathering into a sphere). It must be the first frame of the next scene.
   - **Hand-off (first 100 to 150 vh):** the hero becomes the second scene: it scales to about 0.45, gains a 20 to 40 px radius, and tiles arrive around it (Square, Lassie); or a dashboard grows while the ground turns indigo (Mixpanel).
   - **Held scenes (200 to 400 vh each):** one idea, 3 to 5 steps, with plain scroll of 100 to 200 vh between them (Superpower holds one scene of about 18 of 66 seconds).
   - **Ending:** echo the opening (General Intelligence Company returns to the park at night; Superpower returns to its orange disc), then a sheet uncovers the footer or a giant cropped wordmark (Jeton, Fiasco, Lassie). Give a real call to action, not only a link map.
5. **List assets.** For each scene: footage or render, poster image, still fallback, copy (one sentence, 100 to 120 px for held scenes), data fixture (one invented transaction, one coffee shop, used everywhere, as in Spade and Retool). Mark which are generated, which filmed, which drawn in SVG.

## Production

**Scroll engine.**
- Lenis for smoothing, connected to ScrollTrigger (`lenis.on('scroll', ScrollTrigger.update)` and the GSAP ticker).
- Pattern: a wrapper of 200 to 500 vh, an inner `position: sticky; top: 0; height: 100vh` stage, one scrubbed GSAP timeline per scene with `scrub: 0.5` to `1`. Split progress into ranges and set state from it.
- Fades and entrances: 300 to 800 ms, `power3.out`. Scrubbed parts: linear. No bounce.

**Footage (Veo, Sora, stock).**
- Prompt in outline: subject, one camera move, light (warm window light, dusk, a single orange disc), lens, grade, "no text, no logos". Ask for 5 to 8 s clips, loop-friendly.
- Keep one grade across all clips (Superpower's copper and gold). Do the grade in ffmpeg (`curves`, `colorbalance`, light grain) so generated and stock clips match.
- Encode for scrubbing: H.264, a keyframe every frame (`-g 1`), 1280 to 1920 px wide, no audio, plus a WebM or HEVC for size; poster JPG. For a stepped film, stack one `<video>` per chapter and cross-fade rather than seeking.
- Avoid faces with bad hands or garbled signs; frame the people from behind or in close-up crops, then check frame by frame.

**Rendered objects (Blender 5 headless, Cycles).**
- Outline: Python script builds the object (bevelled discs, ribbed cylinders, thin-line loops), a three-point softbox light, a plain world, 1:1 or 16:9, 2048 px, transparent film (`film_transparent = True`), 128 to 256 samples with denoise.
- Turntable or morph: 60 to 120 frames, export PNG sequence, then ffmpeg to alpha WebM and HEVC with alpha; a still PNG per state as fallback.
- Material: one finish across the set (Jeton's matte clay discs in one red #E52421; IntegratedBio's green glass and copper). For three.js, export glTF, keep under 2 MB, use a draw-range or line material for hairline sculptures like Tempo's (about 30 rounded-rectangle loops on #F3F3F3, depth-faded alpha).

**Stills and illustration (GPT Image, Nano Banana).**
- One locked style paragraph repeated in every prompt (medium, palette with hex values, light direction, background). Generate one hero, then use image editing with that hero as the reference to produce the rest of the set.
- Product shots like Sana's: one saturated object per frame, product screen shown inside the photo.
- Treat in Python imaging: one grade, grain at about 4 to 8 percent, duotone or threshold if the world is graphic, cut-outs for collage. Painterly motion-blurred backdrops (Lassie, Ada) hide generator flaws and make small UI cards pop.

**Diagrams and figures (SVG).**
- Draw in SVG with `stroke-dasharray`/`stroke-dashoffset` bound to progress; hairlines 1 px, labels in mono 11 to 13 px uppercase ("FIG. 3"). Isometric tilt with CSS `perspective`, `rotateX(55deg) rotateZ(-35deg)`, `preserve-3d`.
- State positions as CSS variables interpolated by progress (General Intelligence Company). Keep strokes at no less than 40 percent contrast; faint lines vanish.

**Interface layer.**
- Headlines light or regular, tracking -0.02 to -0.03 em, line-height 1.0 to 1.1; scene headlines 100 to 120 px; footer wordmark 190 to 300 px, cropped. One serif or italic voice for the story, a plain grotesque for facts, mono for labels and counters.
- Grounds: warm, not pure white (#F3F3F3, #F4F2EE, #F6F6F2, #D8D8D0); one action colour. Rounded sheets 30 to 48 px. Glass only on the nav pill.
- Product UI as HTML at readable sizes (14 px or more), with tabular mono numbers.

**Check.** Scroll slowly and quickly through every scene; screenshot mid-transition frames (no overlapping titles); run on a phone width with pinning replaced by stacked blocks; test `prefers-reduced-motion`; confirm tiny text, contrast of unlit words (above 35 percent alpha is not enough over bright footage), total weight, and that the headline and call to action are never covered.

## Moves

1. **Pinned chapter stage with an index** (Superpower): a rounded video panel stays fixed while a list 01 to 04 switches the chapter. It replaces a feature grid with a story. Build: 400 vh wrapper, sticky stage, four stacked videos cross-faded, text swapped with opacity and `blur(8px)` over 500 ms, active item white, others 50 percent.
2. **Draw the problem** (Antimetal): a chart draws two curves and the gap between them is the claim. Build: SVG paths with dashoffset on scrub, labels fade in last, section pinned for the draw.
3. **A hero that becomes the next scene** (Square, Lassie): the full-bleed video shrinks into a rounded card among tiles. Build: pin; `scale` 1 to 0.45, radius 0 to 40 px, headline blur and fade; tiles rise in the same pin.
4. **Dot to frame opening** (IntegratedBio): a dot grows into a pill, a rectangle and an inset frame, then the headline rises. Build: fixed element animated in width, height, radius in about 0.8 s with a GSAP timeline, then line-masked text.
5. **Word-by-word brighten over a moving image** (IntegratedBio): three sentences light up while the background changes camera, with a "01 / 03" counter. Build: SplitText words at opacity 0.3 to 1 on scrub, video `currentTime` mapped to progress.
6. **One sculpture, many chapters** (Tempo): a thin-line object fixed on one side morphs from sphere to coil to plates. Build: sticky three.js canvas, loop transforms as functions of progress, ground #F3F3F3.
7. **Colour per chapter with a rail** (Shopify Editions, Giga): one flat background per chapter and a mono rail of chapter names. Build: a CSS variable set by IntersectionObserver, 1 to 1.5 s cross-fade.
8. **Stacking sticky bands** (Ada): colour bands slide over each other, each leaving a strip of the last. Build: `position: sticky` with stepped `top`, equal heights, CSS only.
9. **Scramble to clean** (Spade, Giga): "7PPLE, INC." resolves into the right name, and a receipt counts up. Build: glyph swap settling in about 600 ms, a number tween in 1.5 s, tabular mono, one JSON fixture.
10. **Footer uncover and living wordmark** (Fiasco, Zoox, Jeton): a rounded sheet lifts to reveal a fixed photo; a giant cropped wordmark, in Fiasco with one letter that changes shape. Build: sheet with bottom radius over a sticky layer; SVG wordmark with timed glyph variants.

## Pitfalls

- **Fade-up on every block.** This is the agent default. If every block rises at the same speed, none is special. Leave long stretches of plain scroll.
- **The template after the hero.** A strong first scene followed by three icon cards, a logo row, three testimonials and a pricing table (Lattice's middle, Retool's middle, Mixpanel's icons). Keep the same material and reveal device to the footer, or end the effects and let the type carry.
- **A pinned scene with nothing to say.** Ticking lists, tiny screenshots, long diagrams with no payoff per step. Each step adds one fact.
- **The technique without the idea.** A sticky stage that steps three generic cards, a particle field behind a headline, a glow on dark. Check that the scene shows the product's own mechanism.
- **Generated assets that give themselves away.** Smooth plastic skin, garbled signs and logos, hands, identical lighting with no motivation, a purple-blue gradient world, 3D-looking icons in pastel (Mixpanel's feel stock). Fix with one locked style, a grade, grain, blur as texture, cropping and a human check of every frame.
- **Two visual languages.** Stock blog photos (Ada), a stock-looking outlier photo (Spade), an abrupt new section colour (Zoox). Check every asset against the rule.
- **Effects that cost clarity.** Cards covering a headline (Jeton), old and new titles overlapping (Superpower), words left covered (IntegratedBio), half-faded logos read as a bug.
- **Tiny, low-contrast text** in staged UI (Giga at 8 to 10 px) and faint strokes.
- **Empty bands and hidden ends.** 200 to 400 px of nothing; scroll holds that cannot be skipped; a missing footer (Shopify Editions).
- **Heavy media everywhere.** Many autoplay videos and WebGL on phones. One hero video, posters, static fallbacks.
- **A hero that disappears** before it says what you sell (Mercury's headline leaves after about 2 seconds).

## Look at

- **antimetal** (frames 0005 to 0015 for the dot cloud becoming a graph, 0030 to 0050 for the chart, the tilting stack and the sphere): the best use of scroll as an explanation.
- **superpower** (frames 0020 to 0045): one pinned film with a numbered index and blurred title swaps; also 0003 and 0061 for the matching bookend banners.
- **integrated-bio** (frames 0001 to 0008 for the dot-to-frame opening; 0020 to 0040 for the brightening sentences and the counter).
- **square** (frames 0005 to 0015 for the video shrinking into a tile among doodles; 0050 onward for the black final third).
- **tempo** (frames 0001 to 0003 for lines becoming a sphere; 0020 and 0035 for later shapes): how little one object needs.
- **general-intelligence-company** (frames 0003 to 0008 for the sky cycle and the clock; 0020 to 0035 for the four-state figure; the last frames for the return to night).
