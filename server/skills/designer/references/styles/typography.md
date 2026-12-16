# Typography

In this style the letters do the work that photographs, icons and boxes do on other pages. A brand name stretched to both screen edges (instrument, ragged-edge, waka-waka), a list of cities as headline, navigation and content (nike-after-dark-tour), a list of project names where the thumbnail appears inside the word on hover (locomotive), fonts shown as clothes on someone else's body (claude-type): the type is the picture. It is not "nice fonts". The page decides that one typeface, set large, tight and on purpose, is a stronger image than a stock photo or a gradient, and then gives the small type the same care. The visitor should feel confidence (a hero that is only a name or a mood), the sense that a person set every line, and a voice (silly, dry, precise, nerdy) before any argument is read.

## When it fits

- Fits: studios, agencies and foundries judged on taste (instrument, locomotive, raw-materials, kode-immersive, claude-type); makers and consumer brands with a character (graza, touchy-coffee, david, oatly, waka-waka); campaigns and events (nike-after-dark-tour). Push these fully: a hero with no button, a staged opening, a custom wordmark, type that collides with something.
- Works for software if used as a voice, not a stunt: hex pairs an italic serif with a heavy grotesque and dresses the page as a canvas; unfair turns pixels into the motif but keeps the product UI sober. Push halfway: two type voices, one motif, a real button and a plain statement of what the product is in the first screen.
- Hurts on pages whose only job is a B2B sign-up, pricing or a dashboard, and on regulated or trust-first products (banks, health). A stranger must understand the product in five seconds. If the person asks for it anyway, keep the typographic voice in headlines and labels, and add a literal headline, a visible action and legible product shots.
- Ten of fourteen sites in the study have no button in the first screen. That is fine for a studio, and costly for a shop. For a shop, copy graza (SHOP button visible, product by screen three).

## Flavours

**1. The fitted wordmark.** The name, set so big it is the hero, then a quiet, exact page. Sites: instrument, ragged-edge, waka-waka. Tools: CSS `vw` sizing or SVG text, a good extended or heavy face, a showreel video or one photograph, GSAP, Lenis.

**2. The hand-made label.** Custom lettering, flat colour sections, mono body, stickers and marker marks; the page feels printed or drawn by one person. Sites: touchy-coffee, graza, unfair. Tools: SVG lettering, image generation for a lettering sheet and mascots, GSAP, a little canvas, Lottie for small loops.

**3. Type meets an object.** Display type hit by a rendered 3D object, a sticker or a statue. Sites: kode-immersive, oatly, david, raw-materials. Tools: Blender headless for transparent renders and glTF, three.js with a transparent canvas, GPT Image for textures (marble, foil), GSAP.

**4. The typeset index.** The real content (cities, projects, cases, fonts on client work) set as type, with hairlines and tiny caps labels; calm and Swiss. Sites: locomotive, nike-after-dark-tour, claude-type, hex. Tools: HTML and CSS, GSAP and ScrollTrigger, image generation or stock for the few photographs, ffmpeg grade for footage.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`instrument/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) Fitted wordmark: for a studio or brand with a strong name to set edge to edge;
   see instrument/frames/0003.jpg. (b) Hand-made label: for makers and consumer brands with a character;
   see touchy-coffee/frames/0003.jpg. (c) Type meets an object: when the brand has an object, a material
   or a sticker for the type to collide with, rendered in Blender when it's installed; see
   kode-immersive/frames/0010.jpg. (d) Typeset index: when the real content is a list (cities, projects,
   cases, fonts), and for software that uses type as a voice, not a stunt; see
   locomotive/frames/0010.jpg.
2. **Where does the idea come from?** Work out the name, the product's physical form and one thing the
   brand would never say, then choose. (a) A name that became the concept: when the name has a word to
   play with; see touchy-coffee/frames/0003.jpg. (b) A borrowed format: when the product has a form to
   borrow; see oatly/frames/0005.jpg lookbook, david/frames/0005.jpg statue. (c) A typographic term
   turned into the logo: for a studio or foundry; see ragged-edge/frames/0003.jpg. If none fits, draft
   three and take the one that finishes the sentence "This brand is X, so the type behaves like Y."
3. **How loud is the first screen?** (a) Name only, no claim: for a studio, where no button in the first
   screen is fine; see waka-waka/frames/0006.jpg. (b) A staged opening such as a gate or typed logo: for
   a studio, campaign or event, 1 to 5 s at most before the real hero; see kode-immersive/frames/0003.jpg
   or touchy-coffee/frames/0001.jpg. (c) A short line and a button: for a shop and for software, where a
   stranger must understand the product in five seconds; see graza/frames/0004.jpg.
4. **How much motion?** (a) Almost none, hard cuts and one marquee: for a dry, precise voice; see
   ragged-edge/frames/0015.jpg. (b) Type that performs (scramble, typed, word-by-word): for a typeset
   index or a logo that types itself; see locomotive/frames/0012.jpg. (c) Pinned scenes with 3D: only
   when the type meets a rendered object; see kode-immersive/frames/0035.jpg.
5. **Which assets?** (a) Footage or client work the product already has: grade it and put the type over
   it; see nike-after-dark-tour/frames/0002.jpg. (b) Only a logo and packshots: generate a set with
   `board_generate_image`, or render one in Blender when it's installed; see david/frames/0010.jpg.
   (c) Nothing: make custom lettering and one rendered object, and say so up front in the plan; see
   graza/frames/0020.jpg.
6. **What must the visitor do?** From the brief's main action: buy, book, enquire, enter an email, or
   just look. (a) A visible action (unfair/frames/0005.jpg, one input): for anything but just looking.
   (b) None (waka-waka/frames/0012.jpg): only when the visitor just looks, as on a studio page.

## Creative plan

**Concept.** Start from the name and the product's physical world, never from a layout. Graza began with a squeeze bottle and rhyming names, touchy-coffee with the word "touchy", david with a statue. Write one sentence: "This brand is X, so the type behaves like Y." If no sentence comes, do not start.

**The one rule.** Choose a single rule and hold it to the smallest part: a motif (unfair's pixels reach seams, icons, closing scene and a footer game), a constraint (nike: black plus one red; oatly: colour only from photographs; locomotive: no radii, shadows or filled buttons), or a pairing with jobs (david: serif for claims, mono for evidence). Name where it appears in the nav, buttons, scroll bar, captions, footer.

**Voices.** Pick two or three type voices and give each a job before choosing fonts: a loud voice (display), a reading voice, and a small functional voice (mono or plain grotesque). Leave the middle sizes empty; the study shows ratios of 10:1 and up in seven of fourteen sites.

**Set pieces (two or three, not ten).** Examples: a fitted wordmark, a type-meets-object collision, a typeset list that replaces a card grid, a colour seam crossed by giant words, a footer that is a joke or a game. Pay for custom work here (graza's wordmark and mascots, david's foil bar render, kode's 3D objects).

**Storyboard.**
1. Opening: name or mood, 1 to 5 s at most, then the real hero (touchy-coffee types its logo in about 1.2 s; kode's gate is 7 s, which is too long).
2. Held scenes of 3 to 5 s each, hard cuts or wipes between colours (instrument, kode-immersive, david).
3. Hand-off: the opening's big type shrinks into the header or returns as a quiet label (touchy-coffee, waka-waka).
4. Proof: real names and numbers, a client's work inside the page's shell (ragged-edge, claude-type).
5. Ending: the hero's wordmark or line returns, plus an action (graza, waka-waka, david, kode-immersive).

**Asset list.** Write it before building: wordmark SVG, lettering sheet, 1 to 3 rendered or generated hero objects with transparent backgrounds, 6 to 12 photographs or film clips graded as a set, grain or texture, two fonts plus mono (licensed), micro-pictograms, copy for captions and credits.

## Production

**Fonts first.** Set the page in text with two or three faces and no images, and make it look finished. Display: `letter-spacing` -0.02 to -0.04em, `line-height` 0.85 to 1.0, `font-size: clamp(56px, 8vw, 100px)` for sections. Wordmark: about 11.5vw for a long name such as RAGGED EDGE, about 29vw for four letters, `line-height: .8`, uppercase; SVG text at `width: 100%` also works. Small type: no less than 12px for anything that carries information, even though most sites in the study fail this. Use `font-display: swap` plus a metric-matched fallback so the big type does not jump.

**Custom lettering and logos (GPT Image or Nano Banana, then vector).** Prompt for a flat black-on-white lettering sheet of the name and 6 to 10 alternates, in one described style (for example "swollen slab, melting edges, hand-cut" for graza; "lumpy marker lettering" for touchy-coffee); generate several, choose one, trace it to SVG with potrace or a vector tool, and clean by hand. Never ship the raw generation; check that every letter is spelled right.

**Rendered objects (Blender 5 headless).** One object, one material idea (glossy black rubber with studded, quilted or toroidal forms for kode-immersive; gold foil and marble for david). Setup in outline: a Python script that builds or imports the mesh, applies Principled BSDF, sets a big softbox plus a rim light and an HDRI for reflections, camera 50 to 85 mm, `film_transparent = True`, Cycles with denoise at 1500 to 2400 px square, output PNG with alpha, then a turntable at 60 frames if the object moves. Export glTF (Draco) for three.js. Keep a set consistent by reusing the same light rig, camera and colour management for every object.

**Generated imagery.** Define one art direction card (light, palette, material, grain, lens) and reuse it in every prompt; generate one hero frame, then use image editing with that frame as reference for the rest of the set. For product shots use a plain backdrop and ask for transparent or easy cut-outs; for marble, foil, paper or concrete textures, generate flat tileable swatches. Veo or Sora: 4 to 8 s clips for a hero, one idea per clip, locked camera or slow push-in, then loop in ffmpeg.

**Treatments (ffmpeg, Python imaging).** Grade footage to the palette in the file, not with CSS: grayscale plus red wash (nike-after-dark-tour), full red flood (locomotive), palette-shifting zoom blur (ragged-edge). Add 3 to 6 percent grain, duotone or threshold where photos must sit with flat colour. Compress to under 2 MB for stills, under 4 MB per hero loop (H.264 plus WebM), poster frame for each.

**Interface layer.** Hairlines (1px at 15 to 25 percent ink) instead of boxes; tiny caps index labels opening each section; pill or square buttons, one signature detail (graza's hatched offset shadow, hex's four corner handles); a nav that is plain and obviously clickable; credits and captions with real hierarchy; a footer that carries the hero's wordmark or a joke. Flat colour per section, hard edges, no decorative gradients.

**Motion and scroll.** Lenis for smooth scroll tied to GSAP ScrollTrigger via `lenis.on('scroll', ScrollTrigger.update)`. Scenes 3 to 5 s. Typed logo: per-glyph reveal, about 80 ms each, `steps()` ease. Scramble: 0.5 to 1 s of random glyphs resolving left to right. Line reveals: each line in an `overflow: hidden` mask, `yPercent: 100` to 0, 0.8 s `power3.out`, 0.06 s stagger. Word darkening: scrub, `start: "top 80%"`, `end: "bottom 40%"`. Wipes: `clip-path: circle()` 1 s `power2.inOut`. Pinned scenes: `end: "+=150%"` per scene. Put everything under `prefers-reduced-motion` (no scramble, no pin, static final state).

**Check.** At 390 px and 1440 px: no word clipped by the wordmark sizing; contrast at least 4.5:1 on any sentence that carries facts (3:1 only on decorative secondary lines); no hover-only content; the first screen says what the thing is within one line or the second screen does; the page still reads with the 3D or video failed; screenshot every section and check whether the voice is still present in the last one; font files under about 200 KB each.

## Moves

**Name as fitted wordmark** (instrument, ragged-edge, waka-waka): one heavy or extended face spans the grid, tiny nav around it. It is logo, headline and layout at once. Build with `vw` sizing, `line-height: .8`, tracking -0.01 to -0.04em; add one statement of what you do soon after.

**Two-voice headline** (hex): a light italic serif for the human half, a tight heavy grotesque for the other, repeated on every section title. Build with one `h1`, a span in serif weight 300 enlarged about 5 percent, then sans 700 at -0.04em. Do not drop it below the fold.

**Serif for claims, mono for evidence** (david, graza): you can see which lines are voice and which are proof. Two stacks; serif at 72 to 80px, mono at 11 to 14px (raise to 13px or more), slashed zeros for numbers.

**Content as headline** (nike-after-dark-tour): cities set at poster size with small superscript distances, fading to deeper shades away from the centre. Build with a scroll-linked colour from each row's distance to the viewport centre, `<sup>` at 0.33em.

**Names as the portfolio** (locomotive): 100px condensed serif rows between hairlines, scramble and an inline thumbnail on hover. Add a touch fallback (thumbnail visible under the name on small screens).

**Type behind, object in front** (kode-immersive, oatly): a rendered object or a scruffy sticker wordmark hides a few letters. Keep the key word readable; use a transparent canvas above DOM text; spring-return on drag.

**Typed-in logo that becomes the header** (touchy-coffee): flat colour screen, logo steps in, then scales into the header on first scroll. Build with a ScrollTrigger scrub of scale and translate.

**Colour seam crossed by type** (instrument): giant words in mid-grey straddle the boundary between two section colours. Build with an overlap margin and a solid mid-grey that reads on both.

**Pixel or dither seams** (unfair): 8px cells dissolve one section into the next; it also becomes the motif for icons and the closing scene. Build with a canvas threshold or `image-rendering: pixelated`.

**Show the thing on someone else's work** (claude-type): fonts or product appear in real campaigns, cropped to the letters' own curves (arches, circles), captioned with credit. Needs real or convincingly generated client work.

## Pitfalls

- A big serif over a gradient, centred, with two buttons. The serif has no job, the type touches nothing, nothing collides, moves or breaks a boundary.
- One family with weight changes only, default tracking and leading at display size.
- Falling back to a template after the hero: hex and instrument lose their voice in the middle (four screenshot rows, plain footer); ragged-edge goes generic after the case rows; claude-type repeats collages. If the second half could belong to another brand, the system stopped. Carry the one rule into the nav, forms, captions and footer.
- Fade-up on every element. Use scenes, wipes, typing, scrambles and hard cuts, and let some things not animate.
- Fashionable font mimicry (condensed serif plus extra-wide sans) with no jobs assigned.
- Stock photos, "Aa" grids, three icon cards and logo clouds around a typographic hero.
- Generated lettering gives itself away with misspelt or melted letters, uneven stroke weights that are not intentional, and a different style on every generation. Check every letter, and trace and fix by hand.
- Generated and rendered sets give themselves away with different light on each image, plastic over-smooth material, glowing edges, purple-cyan palettes, and perfect symmetric faces and hands. Fix with one art direction card, real grain, a narrower palette and a hand crop.
- 3D objects that float with no contact, shadow or reason to be in this brand's world.
- Legibility lost on the message itself: touchy-coffee at 2.5:1 works only on a manifesto; nike's faded cities below 2:1 only because the name stays clear. 8 to 11px captions carrying facts (waka-waka, graza, ragged-edge).
- A hero with no message for 5 to 7 s (kode-immersive, waka-waka) and nothing on screen that says what the product is.
- Hover-only content, a nav that is not obviously clickable, and a page that is blank when WebGL or video fails.
- A joke that confuses or borrows a third party's character (touchy-coffee's cartoon sticker).

## Look at

- **touchy-coffee**: seconds 0 to 5 (typed logo, shrink to header), 14 to 21 (manifesto on blue, uppercase mono, the contrast trade). frames/0001.jpg to 0005.jpg, 0016.jpg.
- **kode-immersive**: seconds 8 to 13 (3D objects covering the stencil headline), 17 to 24 (justified statements on white), 49 to 53 (footer letters). frames/0010.jpg, 0020.jpg.
- **graza**: frames-sheet.jpg for the three voices and the wordmark returning as a divider; the hero montage in the first 6 s.
- **locomotive**: seconds 5 to 15 for the name rows, scramble and thumbnail; the address footer at the end.
- **nike-after-dark-tour**: seconds 0 to 3 (poster flip cuts), 3 to 20 (the city list fading to deeper reds).
- **claude-type**: seconds 0 to 9 (arch crops, 20px headline), 13 to 29 (the specimen with changing spelling).
