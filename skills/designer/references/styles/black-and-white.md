# Black & White

Black & White is not "no colour". It is a decision that the interface steps back so one thing can carry the page. That one thing differs by site: the client's work (vucko, mother-design, studio-freight, a-24, dice, squarespace), one invented object (Tempo's line sculpture, X Money's black folder, Titan's engravings), the product's own UI (Midday, Mora), or text itself (The Content Architecture, Speakeasy). Black, white and grey are the neutral room; the room exists to make the performer look good. Almost no site here is pure: eleven of fifteen use a warm or grey off-white (#F3F3F3, #F0EDE7, #FDFCFA) and charcoal (#111, #1E1E1E, #222) instead of #FFF and #000, and colour is rationed to a few pixels of accent or a region that belongs to someone else. The visitor should feel quiet confidence: an emptier, slower first screen, nothing shouting, one thing on screen that feels chosen, then a surprise that rewards patience (a folder opens, a thumbnail resolves from ASCII into colour, a swipe game). Done badly it feels faint, cold and unfinished.

## When it fits

Best fits:
- **Studios, agencies, film and culture brands** whose work brings the colour (a-24, mother-design, vucko, studio-freight). Push it all the way: no headline is fine, the page is a gallery wall.
- **Platforms whose customers are the proof** (squarespace). Neutral shell, customers' colour. Push far, with one big set piece.
- **Money, infrastructure and trust products** where colour reads as hype (tempo, titan, midday, x-money). Push medium: calm type, hairlines, one object, honest numbers.
- **Developer and editorial brands** selling taste (the-content-architecture, speakeasy, taste-labs). Push far in texture (ASCII, mono, dither) only if the product lives in a terminal or print world.
- **Characters and nightlife** (dice): black and white as a poster frame for posters, with a mascot.

Where it hurts:
- A **B2B tool whose page job is sign-ups** and whose buyers want to see the product and price at once. Mora is the ceiling: black and white UI, real product cells, a plain CTA. Use the style as tone only (off-white, one ink, hairlines), keep a headline that says what it is, and never hide the sign-up behind a riddle.
- **Consumer, kids, food, wellness, anything whose product is colour or warmth.** uxcel shows the failure: ten hues and violet CTAs under a black footer is not the style.
- A **first-time brand nobody knows**: mother-design waits 33 seconds before saying what it does and studio-freight, vucko and speakeasy also stay vague. That only works when the opener is itself the pitch.

Rule of thumb: the less the audience already knows you, the more the first screen must say in plain words; the style then lives in the ground, type and one object.

## Flavours

**1. Gallery wall.** The site is a neutral room and the work is the colour. Sites: a-24, studio-freight, mother-design (also vucko, squarespace). Tools: HTML/CSS grid, GSAP and ScrollTrigger, Lenis, the client's own stills and video, ffmpeg for dimming and loops.

**2. Calm ledger.** Serif voice, hairlines, one warm grey, one precise object, honest numbers; money that wants to look boring. Sites: titan, midday, tempo. Tools: CSS, SVG or three.js line art, GPT Image or Nano Banana for an engraving or greyscale photo set, Python imaging for grain.

**3. Terminal and print texture.** The page is made of text: mono labels, ASCII, halftone, dither, file trees. Sites: the-content-architecture, speakeasy, taste-labs. Tools: canvas or three.js shader that turns luminance into characters, GSAP, Python imaging for dither and halftone, Blender for a shape to convert.

**4. One object, rendered.** A single physical thing on plain ground, opened, turned or morphed. Sites: x-money, tempo, squarespace (its 3D room). Tools: Blender 5 headless (turntable, frame sequence, glTF), three.js, GSAP scrubbing a canvas.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`a-24/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which room?** (a) The work is the colour (gallery wall): for studios, agencies, film and culture
   brands, and platforms whose customers are the proof; see a-24/frames/0003.jpg,
   studio-freight/frames/0004.jpg. (b) Calm and serious (ledger): for money, infrastructure and trust
   products where colour reads as hype; see titan/frames/0003.jpg, midday/frames/0003.jpg. (c) Made of
   text (terminal): only for developer and editorial brands whose product lives in a terminal or print
   world; see the-content-architecture/frames/0003.jpg, speakeasy/frames/0003.jpg. (d) One object: when
   one physical thing can stand for the product and be opened, turned or morphed; see
   x-money/frames/0004.jpg, tempo/frames/0005.jpg. For a B2B tool whose page job is sign-ups, use the
   room as tone only (off-white, one ink, hairlines) and keep a headline that says what it is.
2. **Where does the idea come from?** Take it from the product's own world: (a) The name as joke, when
   the name already is one (Mother, DICE, Titan); see mother-design/frames/0005.jpg. (b) The working
   tool reproduced, when the product lives in a tool its buyers know ("The site is the repo it sells");
   see the-content-architecture/frames/0010.jpg. (c) The physical product opened, when there is a real
   object to show; see x-money/frames/0004.jpg. (d) A period look like engraving, when the medium can be
   the reason there is no colour ("black ink is engraving ink"); see titan/frames/0003.jpg. Keep the one
   a visitor could repeat in one sentence.
3. **How much motion?** (a) Still and held, motion only in media: the default, since nothing animates
   until it matters; see titan/frames/0010.jpg, a-24/frames/0006.jpg. (b) Scroll-driven stage, one
   object morphing: for the one-object room, and to give a long page continuity; see
   tempo/frames/0010.jpg, vucko/frames/0010.jpg. (c) The whole scroll is a performance: for a platform
   with one big set piece, or a page made of text; see squarespace/frames/0030.jpg,
   the-content-architecture/frames/0040.jpg.
4. **How much headline?** (a) Name or work only, no sentence: only for a known studio or culture brand
   whose opener is itself the pitch; see vucko/frames/0003.jpg, a-24/frames/0003.jpg. (b) One quiet
   sentence, small and confident: the default, and the only one for a brand nobody knows yet or a B2B
   tool; see studio-freight/frames/0006.jpg, midday/frames/0003.jpg. (c) Loud poster type: for
   characters, nightlife and posters; see dice/frames/0003.jpg, vucko/frames/0004.jpg. The less the
   audience already knows the brand, the more the first screen must say in plain words.
5. **Which assets?** (a) Real work, product shots or screens: use them whenever they exist, and never
   generate a fake dashboard; see squarespace/frames/0010.jpg. (b) Nothing yet, generate one
   illustration language: for the ledger or a period idea, one master made with `board_generate_image`
   and edited for the rest; see titan/frames/0003.jpg (engraving). (c) Nothing yet, render one object:
   for the one-object room, in Blender when it's installed (line art like Tempo's is three.js); see
   x-money/frames/0004.jpg. (d) Footage to treat in greyscale and grain: when the product has film of
   its own; see midday/frames/0005.jpg.
6. **Where does colour live?** (a) Nowhere but a 3 px accent: for a page made of text or a calm ledger;
   see speakeasy/frames/0003.jpg. (b) Only inside the work: for the gallery wall, where the work or the
   customers' sites bring the colour; see mother-design/frames/0020.jpg. (c) A single colour photograph
   as the ending: for the ledger or one object, so the ending carries the only colour and the action;
   see tempo/frames/0034.jpg.

## Creative plan

Plan before touching a tool. Write it as a short brief on the board, then build.

**Concept.** Find the idea in the subject's own world (14 of 15 sites do): a code editor, a die, an engraving, a gift box, a gallery wall, a desk. If the name is a joke, use it (Mother, DICE, Titan). Test: could the idea be stated in one sentence a visitor would repeat? "The site is the repo it sells" works. "Minimal and elegant" does not. Also state why there is no colour: "the interface is neutral so customers' sites glow" (squarespace) or "black ink is engraving ink" (titan). The reason decides every later choice.

**The one rule.** Pick one rule and hold it to the smallest part: every image is an engraving; every image is made of text; every frame is a hexagon (taste-labs); every fill is one warm grey (midday); every button is a keycap. Hold it in the nav, footer, favicon, thumbnails, avatars and 404.

**Set pieces.** Spend the budget on one expensive thing, two at most: the object, the game, the room, the logo reel. Everything else stays quiet.

**Storyboard of the scroll.**
- Opening: the held first screen. Empty on purpose, one thing, something moves in the first two seconds or it holds still as a stance.
- Held scenes: three to five scenes where one thing is pinned and text or state changes (a sticky object, a pinned word list).
- Hand-off: one hard edge, light to dark, used for proof (customers, awards, security).
- Ending: a giant cropped wordmark or one colour photograph with the form; the ending must contain the action.

**Asset list.** Name each file before making it: hero object or illustration set, thumbnails, product UI replicas, logos flattened to one colour, one video loop, mascot or marks, favicon. For each, say who makes it (render, generate, film, code) and which colour exception it carries.

## Production

**Tokens first.** Off-white ground (#F3F3F3 or warm #F0EDE7), ink #111, charcoal #1E1E1E or #222 for the dark section, secondary text #555 or darker, hairline #E3E3E3 (on dark #3A3A3A), optionally one warm grey #E6E1DE for every fill. No brand colour. Not #000 on #FFF. Body text 15 to 16 px, never pale grey 11 px.

**Type.** One neutral grotesque (Inter-class, Geist, Suisse) at regular or medium; hierarchy from tone, size and face, not bold. Display tracking -0.02 to -0.04em, line-height 0.95 to 1.1, `clamp()` sizes. Optional light serif headline (weight 300 to 400, -0.03em). Optional uppercase mono at 11 to 14 px, +0.04em, for labels, numbering and buttons. Headline size is a decision: 36 to 43 px reads confident (midday, studio-freight), 115 to 240 px reads poster (dice, vucko).

**Rendered object (Blender 5 headless).** Matte black or satin material on a white or #F3F3F3 world, one large soft area light from upper left, a weak fill, no floor, no hard shadow (x-money). Render a 90-frame turntable or open/close sequence at 2x, export WebP or WebM, or a glTF for three.js. Chrome only as a one-off jewel (mora's "m", x-money's card): use an HDRI of a plain studio, roughness 0.1 to 0.2. For line art (tempo), build in three.js: about 30 rounded-rectangle line loops, 1 px strokes, alpha by depth, parameters keyed to scroll progress.

**Generated illustration (GPT Image or Nano Banana).** One art language: "19th-century steel engraving, black ink on pure white, cross-hatching, no colour, centred subject, transparent-ready" (titan). First make one master image, then edit it for the rest so line weight, hatch density and paper stay constant; generate each subject (street, bust, lyre, building) as an edit of the master with the same style sentence. Cut backgrounds with Python imaging, then threshold to pure black so no grey fringe or AI softness remains. For stickers (dice): black keyline, white fill, flat.

**Photography and footage.** Greyscale, grain, dimmed 40 to 60% where type sits on it (squarespace, midday). Use ffmpeg: `hue=s=0`, `noise=alls=12:allf=t`, curve to lift blacks; or a motion-blurred long exposure for the single colour photograph (tempo). Stock or Veo/Sora clips: keep one grade across all clips, one lens look, no AI morph in hands or text; loop with a crossfade. Photograph the real product or screens; do not generate fake dashboards.

**Text-made images.** ASCII or halftone: render a shape in three.js to an offscreen target, read luminance, draw characters from a ramp (` .:-=+*#%@`) at a 6 to 8 px cell, slow rotation, pointer proximity scatters particles that spring back (speakeasy, the-content-architecture). Dither and halftone for stills: Python imaging (Floyd-Steinberg, 8 to 12 px dots).

**Product UI.** Build real HTML and SVG, not screenshots: typed prompts with `setInterval` slicing and a blinking caret, counters via `requestAnimationFrame` (mora), real file names and error lines. Use believable mock data (a paycheck, a named pot, "Morning Viktor").

**Interface layer.** Hairlines as `border-top` rows and 1 px grid cells; crosshair `+` pseudo-elements at intersections if the page is blueprint. Square corners for editorial, pill buttons for product; pick one. A single solid black button or a text link with an arrow. Logos recoloured to one near-black. Nav may be part of the idea: comma-separated mono text (studio-freight), toolbar cells (mother-design), keycaps (the-content-architecture). Live clock with `Intl.DateTimeFormat`.

**Motion and scroll.** Lenis for smooth scroll, GSAP ScrollTrigger for `pin` and `scrub`. Entrance: nothing animates until it matters; where something does, 600 to 900 ms `power3.out`, one property. Hero name or mark builds in about 1 s (vucko). Scroll-lit manifesto: per-word opacity 0.4 to 1 with scrub. Blur dissolve between clips: `filter: blur(24px)` to 0 over about 600 ms, 4 to 5 s hold (a-24). Colour on arrival: IntersectionObserver cross-fades ASCII to image in 0.4 s. Section edges are hard flips with no gradient. Provide `prefers-reduced-motion` (show the final frame) and a touch version of every hover or drag moment.

**Check.** Take screenshots at every transition frame, 1440 and 390 px wide; read text contrast (3:1 minimum on inactive states, 4.5:1 body); confirm the hero says what the thing is; check that colour appears only where planned; check mobile load of WebGL and frame sequences (under 2 MB hero, poster fallback).

## Moves

**One sticky sculpture that morphs (Tempo):** a sticky three.js canvas on one side with text scrolling on the other. It gives a long page continuity. Build line loops keyed to scroll progress on #F3F3F3, and make each shape say something the section says.

**Unboxing hero (X Money):** a matte object rotates, opens and reveals the product on white. It shows the thing and creates desire. Render a frame sequence in Blender, play once on load, hold; headline arrives word by word from grey to black.

**One illustration language (Titan):** every image, avatar and thumbnail is the same engraving hand. A stock-free page feels owned. Generate a master, edit for the set, threshold to black, place on a hairline ledger with mono tabular numbers.

**Comparison by omission (Titan):** your price in a warm card; the competitor as the same layout with no container and crossed-out rows. Cheap and clear. Build with identical markup, one class removed.

**Make the hero from the brand name (The Content Architecture):** letters on rotating rings, flying in at load. Unique, no assets. Canvas `fillText` per glyph on concentric radii, per-ring slow rotation.

**Colour on arrival (The Content Architecture):** thumbnails start as ASCII and resolve into colour when they reach mid-viewport. The page stays grey and the work feels earned. IntersectionObserver plus a 0.4 s cross-fade.

**Evidence as hero (A24, Taste Labs, Studio Freight):** no slogan; a stack of film titles at 46 px, active at full opacity and others at 55%, footage swapping through blur; or a wall of work with deliberate holes where a 43 px sentence types itself. Build with CSS Grid placements per state.

**Pinned word list (Vucko):** three heavy words, the active one black, others #A8A8A8, with a swapping image as scroll advances. Catalogue feel with no icons. ScrollTrigger scrub on a pinned section.

**Logo flip-book opener (Mother Design):** ten wordmarks swapped on a 1 s interval with no easing, then flips to white. Proves range without copy. SVG class toggles, skippable, and only if range is the pitch.

**Giant wordmark ending (Midday, Speakeasy, X Money):** 14 to 26vw, cropped on three sides, outlined or in a near-background grey. It replaces the closing band. Put the action just above it.

## Pitfalls

- **Treating it as a theme, not a stage.** A white page with a black footer and ten hues is uxcel. Decide who the performer is.
- **Falling back to a template after the hero.** x-money has a wonderful unboxing, then a standard fintech bento; mora's three 2x3 grids repeat. After the hero, keep the one rule: same art language, same object logic, and change the layout shape at least every third section.
- **Pure #000 on #FFF with a purple or gradient button.** Soften, drop the gradient.
- **Dark mode with glow.** The sites use one dark section for proof, not a dark page with orbs.
- **Faint grey text.** Twelve of fifteen sites have 9 to 13 px grey at 3.4 to 4.4:1. Do not copy it.
- **An object that decorates but does not explain.** Tempo's vortex has no stated link to payments. Each state must have a reason a visitor can name.
- **A hero that never says what the thing is.** Speakeasy, vucko and studio-freight get away with it; a new brand does not.
- **Dead whitespace.** Empty space needs one precise occupant.
- **Textures as skin.** ASCII, dither and mono labels on a consumer app with no terminal in its world look generated.
- **Invented proof.** "10x faster", "$2B tracked", ten identical reviews. Use real numbers, names and honest status ("In progress").
- **How generated assets give themselves away.** Soft grey-on-grey renders with no clear light source; engravings whose hatching changes weight or whose text is garbled; chrome with plastic reflections; faces with uneven skin; a set where each image has a different paper tone, crop or line width; stock-looking people in greyscale; video with morphing hands or drifting logos. Fix by editing from one master, thresholding, adding one shared grain, and rejecting any frame with garbled letters.
- **Hidden best moments.** Hover scenes and drag games vanish on touch; add a visible cue and a touch version.
- **Check the seams.** Overlapping cross-fade text (titan), a wordmark hiding its own letter behind a video box (vucko), typos in display type (speakeasy).

## Look at

- **the-content-architecture:** one idea to the last pixel. Frames 0003 to 0010 for the hero rings and chrome; later frames for ASCII thumbnails resolving to colour.
- **titan:** frames 0003 to 0010 for engraving, hairline ledger and mono numbers; around the middle for the dark band and omission comparison.
- **x-money:** frames 0002 to 0006 for the folder opening on white, then compare how the page below drops the idea.
- **squarespace:** frames 0005 to 0015 for the video melting into tilted cards; later frames (about 0030 to 0050) for the 3D room and dot sphere.
- **mother-design:** frames 0001 to 0010 for the logo reel and flip to white; later frames for keyword scenes and the 2x2 grid.
- **studio-freight:** frames 0002 to 0010 for the wall of work, the typed title and recomposed grid; there is no scroll, so study the state changes.
