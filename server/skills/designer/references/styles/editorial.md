# Editorial

Editorial is not "a magazine look". Most of the best editorial sites sell toothpaste, lamps, hotel stays, coffee, furniture or an AI assistant. What they share is that the page is an edited object: someone decided what goes in, in what order, at what size, and what stays out. The unit of design is a picture and its caption, and the page is a pacing problem (big and small, loud and quiet, light and dark), not a stack of components. The brand sells taste, so the page proves taste by restraint, using print devices: captions with credits, kickers, numbered entries, hairline rules, pull quotes with a named source. The visitor should feel calm, slightly slow and trusted, with room to look and nothing shouting for a click. Colour comes from the photographs, not the interface.

## When it fits

- Fits: objects and places bought partly for the seller's sensibility (KÖPPEN, In Common With, KOBU, Assembly Coffee, Waka Waka), publications and podcasts (Kinfolk, Acquired), studios (Pentagram, Faculty Department), and campaigns where personality is the product (Museum of the Human Web, Town, Creative Intelligence Company).
- Push it fully (no headline, tiny nav, one gesture, long holds) when the brand has real photography or a real character and the job is desire, not conversion.
- Push it halfway for shops and booking: keep captions, hairlines, two voices and one flat card, but give the page a visible action (SSENSE's caps headline that is the button, Köppen's add-to-cart strip).
- It hurts on B2B sign-up pages, pricing pages and dashboards, where a stranger must understand the product in five seconds. Town's tiny UI screenshots are its weakest part. If the person asks for it anyway, keep editorial in voice, type and imagery, and add a plain headline, a real button and large legible product shots.

## Flavours

**1. The photographed world.** Rooms, people and places shot as one graded set; the page is a quiet frame. Sites: in-common-with, kobu, faculty-department. Tools: GPT Image or Nano Banana with editing for a consistent set (or stock), ffmpeg and Python grade, Veo for one slow loop, GSAP and Lenis.

**2. The specimen catalogue.** The product is a lab plate, an index card or a museum object: figure keys, cut-outs, doubled crops. Sites: koppen, waka-waka, museum-of-the-human-web. Tools: Blender headless for cut-outs and glass, Nano Banana cut-outs, ffmpeg threshold and grain, GSAP.

**3. The cast of characters.** Drawn, clay or puppet characters placed in real photographs, features told as one-sentence stories. Sites: town, creative-intelligence-company. Tools: image generation and editing for a consistent cast, transparent WebP, Blender clay renders, canvas, GSAP theme swaps.

**4. The collection as the object.** The product's own artefacts (covers, packaging, releases) are the picture, each with its own colour world. Sites: acquired, assembly-coffee, the-new-yorker. Tools: Blender for a vinyl or box, image generation for covers and still lifes, GSAP.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`in-common-with/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) Photographed world: for objects, places and stays bought partly for the
   seller's sensibility, when rooms, people and places can be one graded set; see
   in-common-with/frames/0003.jpg. (b) Specimen catalogue: when the product can be read as a lab plate,
   an index card or a museum object (oral care as apothecary); see koppen/frames/0002.jpg. (c) Cast of
   characters: for campaigns where personality is the product, and software with no object to
   photograph; see town/frames/0003.jpg. (d) Collection as object: when the product's own artefacts
   (covers, packaging, releases) are the picture, as for publications, podcasts and coffee; see
   acquired/frames/0003.jpg.
2. **Where does the idea come from?** Work out what the product physically is and what its world holds,
   then take the form that world already has: (a) Lab language, for a product with ingredients; see
   koppen/frames/0002.jpg. (b) "Episodes are records", for a series; see acquired/frames/0010.jpg.
   (c) "A museum of the web", for a subject with a history; see museum-of-the-human-web/frames/0018.jpg.
   If none fits, work up three from the product and drop any that another brand in the category could
   use.
3. **How loud is the first second?** (a) Still picture and a name: the default when the photography is
   strong; see in-common-with/frames/0001.jpg. (b) A short gesture, curtain or zoom: to imprint the name
   first, once per visitor and under 2 seconds; see kobu/frames/0001.jpg or waka-waka/frames/0001.jpg.
   (c) A moving wall or film: when a collection or a film is the product's strongest picture; see
   acquired/frames/0003.jpg.
4. **How much motion on scroll?** (a) Almost none: for publications and shops, where the pictures carry
   the page; see the-new-yorker/frames/0010.jpg. (b) One pinned gesture: the default, one scene you
   would remember with the logo hidden; see kinfolk/frames/0030.jpg. (c) Several held scenes: when the
   brand has real photography or a real character and the job is desire, not conversion, each scene in a
   different register; see koppen/frames/0031.jpg.
5. **Which assets?** (a) Own photography or film: grade it and use it. (b) Only logos or packshots: make
   cut-outs or a collection wall; see acquired/frames/0003.jpg. (c) Nothing: generate one set in one art
   direction (`board_generate_image`, one brief and one master), and say in the plan that the images are
   generated.
6. **What does the visitor do?** Take it from the brief: buy, book, subscribe or just look. This fixes
   the one visible action (ssense/frames/0003.jpg for a caps headline as button).

## Creative plan

1. **Concept from the product's own world.** One sentence: "the [product] shown as a [lab / room / record shelf / index / museum]". Test: could another brand in the category use it? Then start again. Köppen reads "oral care" as apothecary; Acquired reads "episodes" as albums.
2. **The one rule, held to the smallest part.** KOBU: a three-part caption (name, place in mono, price right) and two alternating creams. Kinfolk: category, caps title, sentence-case deck at every scale. Town: one creature, one person, one sentence. Fix two typefaces, one caption pattern, one grade, no accent.
3. **Set pieces.** One scene you would remember with the logo hidden (Köppen's grey-to-black list, Acquired's vinyl, Kinfolk's pinned "CALIFORNIA"), plus at most two supporting ones.
4. **Storyboard.** Opening: a picture and a name, or film with one modest line; withhold the pitch. Held scenes: 3 to 5, each a different register (scatter, strict pair, pinned half, full-bleed film, hairline list). Hand-off: one tone-shift band or the set piece (In Common With's single blue band). Ending: echo the opening (KOBU's wordmark at monument size) and give one visible action.
5. **Asset list.** Per frame: type, source (shot, generated, stock), count, ratio, grade. Typical: 12 to 20 stills, 1 or 2 loops of 6 to 10 seconds, a cut-out set, a wordmark SVG, the set-piece asset. Fonts: a sharp serif, a neutral grotesque, optional mono.

## Production

**Tokens.** Paper #FDF9F5, #F4F1EA or #FCF8EA; ink #1A1612, never pure black; tints #F0EFE9, #D7D4C4; hairline #E5E5E3; one off-palette tone sampled from a photo (sage #D9DAD2). Radius 0 on images, 0 to 4px on controls, no shadow, no gradient. Margins 16 to 24px (image-heavy) or 46 to 58px (quiet). Body and captions 12 to 15px; display tracking -0.03 to -0.04em; tiny caps +0.08 to +0.12em. Hierarchy from case, italic and face, not size or bold.

**Photographs and film.** Write one brief first: light (window light, low-key), palette, film stock, framing rule (rooms with objects, people in their own rooms, no packshots). Use it verbatim in every GPT Image or Nano Banana prompt, with "no text, no logos". Generate one master, then edit it (new room, new person, new angle) so grade and objects carry over. Run every image through the same ffmpeg or Pillow treatment: curves, lifted blacks, slight warm shift, 4 to 8% grain, one crop family. Film via Veo or Sora: handheld, out of focus, muted, 6 to 10 seconds, graded identically, crossfaded loop.

**Cut-outs and renders.** Blender headless: one object on a seamless backdrop, a large softbox and a rim light, matte or glass material, 85mm or orthographic lens, transparent PNG at 2x, the same angle for every object. Overlay figure keys "(a) (b)" at 11px and a caption with credit.

**Characters.** Fix a character sheet (line weight, palette, proportions); make one, then edit poses and companions from it. Composite into photographs at matched scale, applying the photo's grade at low strength.

**Collections.** Flat 1:1 covers, each in its own colour (12 to 30 tiles); a Blender vinyl with groove rings and a specular rim.

**Interface.** CSS grid and sticky. Left-gutter labels (`grid-template-columns:240px 1fr; border-top:1px solid`), 1px gutters (`gap:1px; background:#ddd`), monument wordmark as inline SVG at width 100% or `font-size:17vw to 29vw; line-height:.8`. Nav 11 to 14px, transparent over the image.

**Motion.** Lenis plus GSAP ScrollTrigger. Pinned stage: 200 to 500vh container, sticky 100vh child, progress drives colour or transform. Curtain: `translateY(-100%)` over about 0.9s, `cubic-bezier(.76,0,.24,1)`, removed after 2s. Preloader zoom: scale .2 to 1, `power3.inOut`, about 1.2s. Parallax 0.8 to 1.3x. Crossfades 0.6 to 0.8s. Honour reduced motion; skip intros on return visits.

**Check.** Contrast of captions and text over photos; mobile form of every scatter, gutter and split; all images read as one shoot; no two neighbouring sections share a layout; one visible action; the page says what it is without the hero.

## Moves

- **Wordmark curtain** (KOBU): black full-width name inverts to cream and slides away in about 1.1s. It imprints the brand before the page exhales. Fixed overlay, translateY, once per visitor.
- **Film first, product second** (KÖPPEN): out-of-focus handheld film, one serif line at about 54px, product row directly below. Sells ritual before features. Muted `<video>`, cover-fit, grade baked in.
- **Scroll-stepped list with a swapping specimen** (KÖPPEN): 44px names go grey #9B9A97 to ink #222 by progress while a cut-out swaps by `clip-path: inset()`. Fits ingredients, features, places.
- **Enormous word on the photograph** (Kinfolk): one word at about 17vw pinned to a full-bleed photo; the small cover photo returns as this scene. Sticky 200vh.
- **Scroll-scrubbed zoom as an argument** (Creative Intelligence Company): one photo from thumbnail to texture while the caption turns "What we see" into "What they see". Sticky 500vh stage.
- **An object opens the item** (Acquired): a vinyl slides from a tile and the page crossfades to midnight navy in 0.6s. Layered PNG, rotating label.
- **Same text, many skins** (Museum of the Human Web): one content tree, five web eras through a root class. Explains the concept without words.
- **Page-in-miniature preloader** (Waka Waka): the page appears at 20% scale and zooms in, then one black circle wipe. Keep it under 2s.
- **Colour borrowed from photographs** (In Common With, Assembly): sample three tones from the hero as tokens; Assembly swaps the whole screen colour per release and flips nav text with `data-theme`.

## Pitfalls

- **Serif plus beige and nothing else.** A Playfair headline on cream with rounded cards and fade-ups is the generated version. The real thing adds captions, credits, hairlines and one repeated rule.
- **Falling back to a template after the hero.** Assembly Coffee turns into reviews and tabs; SSENSE and Pentagram repeat one grid. If section four could belong to any shop, redo it from the rule.
- **Mixed image languages.** Köppen mixes render, handheld film and cut-outs; Creative Intelligence Company puts glossy AI shots beside documentary ones.
- **Generated assets giving themselves away.** Waxy skin, symmetrical rooms, garbled signs, over-clean light, everything centred and sharp, a different grade per image, characters that drift between images. Fix: one brief, one master, one grade, editor's crops, grain, honest credits.
- **An accent colour, rounded cards, shadows, pill buttons, gradients.**
- **A slogan hero and fade-up on every block.** One gesture, not many.
- **Dead whitespace.** A gap needs a held photograph, a pinned scene or a pull quote.
- **Tiny grey text, no way to act**, intros that replay every visit, invented testimonials.
- **Copying a rule without its reason**: a giant footer wordmark or mono labels that the brand did not earn.

## Look at

- **koppen**: 0002 film first; 0013 to 0024 sticky chapters; 0030 to 0034 the grey-to-black list.
- **kobu**: 0001 to 0002 the curtain; 0005 to 0020 caption and tone alternation; 0039 to 0042 closing wordmark.
- **kinfolk**: 0006 to 0007 first scroll; 0027 to 0032 pinned CALIFORNIA.
- **acquired**: 0003 the wall; 0009 to 0017 vinyl and navy turn.
- **creative-intelligence-company**: 0003 to 0006 split headline and sticker; 0014 to 0020 scrubbed zoom.
