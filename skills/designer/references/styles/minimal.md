# Minimal

The label says minimal, but almost none of the 19 studied pages are empty. Mercury carries about 1,200 words of footnotes, V7 is full of tables, Ramp's tiles are packed with tiny UI. What is minimal is the interface layer: one typeface or a strict pair, a pill, a tile, a hairline, neutral grounds, one idea per screen, one sentence where a template puts a paragraph. The richness is moved into one place: a painting (Duna), a backlit portrait (Superpower), a photographed invoice (Acctual), a looping scene of the real product (Mercury, Ramp). The visitor should feel calm, unhurried and competent: a company sure enough to say little. The best pages also leave one small surprise behind (a live NYC clock at General Intelligence Company, a burning folder labelled "Receipts" at Ramp), which turns calm into charm. The job of the designer is to decide what the one thing on each screen is and give everything else the volume of a caption.

## When it fits

- **Fits well:** products where trust is the sale (banking, spend, compliance, law, health, data: 13 of the 19 are these; Mercury, Duna, Legora, Superpower, Ease). Hardware and launches where the picture sells (Apple). Brands with a short name that can become a shape (Base, Ease). Small consumer products with one price and one promise (Popcorn).
- **Hurts:** a page whose one job is a B2B sign-up, where the visitor wants integrations, price and a form fast, and a hero with no product in it (V7 shows nothing for nine seconds, Base's hero is faint particles) loses them. It also hurts loud entertainment or creative-tool brands, where calm reads as absence, and content-heavy sites (docs, marketplaces) where "one sentence per cell" cannot hold.
- **How far to push:**
  - Regulated or serious product: keep it plain, put the product working in the first 10 seconds (Mercury, Ramp), show the legal text and honest numbers, spend the effort on one scene.
  - Consumer or health brand: add a world (Superpower's film, Acctual's still lifes) and let one image run from hero to footer.
  - Studio or lab: go as far as General Intelligence Company, a whole place with a day cycle, and let the UI be a single glass card.
  - Always: text that passes 4.5:1, a poster for every video, a reduced-motion path.

## Flavours

1. **Product stage.** A centred column where one object or one product scene is the only decoration. Sites: apple, base, popcorn (also aave). Tools: Blender or image generation for one lit object on transparent PNG, HTML/CSS for the tile template, GSAP for a gentle entrance.
2. **Editorial ledger.** Light or serif type, hairline cells, tables and figures; the page is a document. Sites: mercury, v-7, sequence (also slash). Tools: HTML/CSS grid with 1 px gaps, SVG diagrams, GSAP ScrollTrigger for pinned figures, scripted HTML mock UI.
3. **A quiet interface over one world.** A painted, filmed or pixel-drawn place carries all the colour; the UI is white pills and short sentences. Sites: duna, general-intelligence-company, superpower (also legora, acctual). Tools: image generation or Blender for the world, Veo or stock footage plus ffmpeg grade, GSAP, Lenis, backdrop-filter glass.
4. **Instrument panel or flat colour system.** Mono labels, one hot data colour on dark (dovetail, ramp), or solid paper-cut colour blocks with one italic word (ada, klarna, ease). Tools: SVG line art, CSS tokens per section, GSAP counters and stickies, Lottie for small loops.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`mercury/frames/0030.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **What kind of page?** (a) A calm document with figures and tables: for a product where trust is the
   sale and there are numbers and terms to show (banking, law, data); see mercury/frames/0030.jpg and
   v-7/frames/0020.jpg. (b) One object or one product scene on a quiet page: for hardware and launches
   where the picture sells, and small consumer products with one price and one promise; see
   apple/frames/0005.jpg and popcorn/frames/0005.jpg. (c) A painted or filmed world under a plain
   interface: for a consumer or health brand, and a studio or lab that goes all the way; see
   duna/frames/0003.jpg and general-intelligence-company/frames/0003.jpg. (d) A technical instrument or
   flat colour blocks: for a data or spend tool with one hot data colour, or a brand built from flat
   colour blocks; see dovetail/frames/0020.jpg and ada/frames/0010.jpg. For a regulated or serious
   product, whichever you take, put the product working in the first 10 seconds.
2. **Where does the idea come from?** (a) The product's name as a shape: for a short name that can become
   a shape; see base/frames/0003.jpg and ease/frames/0020.jpg. (b) A place the product lives in: when the
   product can borrow a place, or its object can sit in one; see duna/frames/0003.jpg and
   acctual/frames/0010.jpg. (c) A joke or pun on the pitch: when the pitch has a before and after you can
   stage; see ramp/frames/0030.jpg (the chaos collage). (d) None stands out: draft three, from the name,
   the material and the single claim, with one sample of each, and take the strongest.
3. **Light, warm, or dark?** (a) Warm paper and pastel: when the category look is blue-grey and its
   opposite still feels trustworthy; see mercury/frames/0005.jpg and popcorn/frames/0003.jpg. (b) White
   with one hot colour: when the brand has one strong colour to hold; see ramp/frames/0003.jpg and
   base/frames/0003.jpg. (c) Black with gold or red: for a premium object or a dark data product (a metal
   card, an instrument panel); see slash/frames/0003.jpg and dovetail/frames/0003.jpg. (d) Photographic
   and graded: when a filmed or photographed world carries the colour; see superpower/frames/0003.jpg and
   legora/frames/0003.jpg.
4. **How much motion?** (a) Almost none, the picture holds: for a product stage with one strong object;
   see apple/frames/0010.jpg. (b) Small ambient loops inside tiles: when the product must be seen working
   by second 10; see mercury/frames/0015.jpg and sequence/frames/0020.jpg. (c) One or two pinned set
   pieces: when the idea is a change you can show (chaos to calm, many lines to one), one per idea, never
   five; see ramp/frames/0035.jpg and ease/frames/0035.jpg. Ramp has both (b) and (c).
5. **Which assets?** (a) Product screens or brand art the product has: redraw the UI as HTML scenes; see
   sequence/frames/0020.jpg. (b) Photos or film it has: grade to one look; see
   superpower/frames/0010.jpg. (c) Otherwise generate one world or object with `board_generate_image`, or
   render the object in Blender when it's installed; see duna/frames/0003.jpg (painting) or
   acctual/frames/0010.jpg (rendered still life).
6. **What should the visitor do first?** From the brief's main action: (a) book or sign up (Mercury, Ramp
   fused email field), for banking and business tools; (b) see a price (Popcorn, Superpower), for a
   consumer product with one price; or (c) just remember it (Apple), for a launch. This sets how quiet
   the hero may be.

## Creative plan

1. **Find the idea.** Take it from the product's name, its object or its anxiety: Slash's black metal card, V7's deal document, Duna's dune turned into a painting, Base's square. If the category look is blue-grey, work out what its opposite would be (warm paper, a landscape) and test whether it still feels trustworthy.
2. **Write the one rule.** A single sentence a stranger could check, held down to the smallest part. Examples: "only the centred word is dark" (Klarna's wheel), "grey setup then ink answer" (Ramp, V7), "one italic word per heading" (Slash, Ada), "pink is in every photograph" (Klarna), "gold only in imagery and numbers" (Slash). Pick one colour for action and one for nothing else.
3. **Choose 1 to 3 set pieces.** One per idea, never five. Candidates: chaos to calm (Ramp), many lines to one (Ease), a day passing in a scene (General Intelligence Company), a pinned chapter film (Superpower), a hero that swaps its sentence (Slash). Everything else is quiet.
4. **Storyboard the scroll** (on a board, one frame per beat):
   - Opening: headline 52 to 70 px, one grey sentence, one pill, and something moving or one rich image. Product visible by second 10.
   - Held scenes: one idea per screen, 120 to 200 px between, alternate text and media halves; ground colour changes in a fixed order (Mercury: paper, lavender, white, paper, navy).
   - Hand-off: the set piece, 3 to 8 seconds of pinned scroll.
   - Ending: the idea again, not a link list: the night version of the opening (General Intelligence Company), a giant cropped wordmark (Klarna, Popcorn), or the opening image reused (Superpower).
5. **List the assets.** One hero asset family (a world or an object, 3 to 6 crops or variants of one source), 3 to 6 scripted HTML product scenes, 1 diagram, and one small joke with no function (a clock, a signature, a typo). Decide the type pair and the ground sequence now.

## Production

**The world or hero asset.** One source, reused (Duna crops one painting 4 to 6 ways).
- *Painting or illustration (GPT Image or Nano Banana):* describe medium, light, palette and framing in one paragraph, e.g. "oil painting, dusk, open dunes, low warm sun, quiet small figure on a bench, wide 16:9, soft fade to cream at the bottom". Generate once at the widest ratio, then edit-prompt variants (night, crop) so the set matches. Leave the bottom 25% empty to dissolve into the page colour (Duna).
- *Product object (Blender 5, headless):* one object on a seamless ground, a large softbox key from upper left plus a rim light, a real bevel (0.5 to 1 mm on a 10 cm model), 3 to 4 materials (matte plastic, brushed metal, glass), Cycles 128 to 256 samples with denoiser, 3200 px, film transparent for a PNG with baked shadow. Slash and Apple use gold or chrome against black; keep one material accent.
- *Photograph or film:* generate or shoot with one grade: copper (Superpower), dusk violet (Superhuman), pink cast (Klarna). Veo or Sora for 4 to 8 s loops; then ffmpeg: crop to 16:9, colour grade by LUT, 24 fps, h264 CRF 24 under 3 MB per clip, plus a poster JPEG and a WebM.
- *Consistency:* fix palette hex values, one lens (50 mm), one light direction, one grain level; generate a set in one session from the first image you accept and reuse it as a reference.
- *Treatment:* a light film grain at 3 to 5%, a slight vignette, and one grade applied to everything including stock. Check the set side by side on one contact sheet.

**Product scenes.** Build them as HTML, never screenshots in a browser frame. Use plausible data (INV numbers, real-sounding vendors, timestamps). A scene is a rounded 12 to 24 px tile, a pastel stage, 3 to 7 mini-cards, one raised and the rest at scale 0.92 and 70% opacity. A GSAP timeline types a line, inserts a row, flips a chip, moves an SVG cursor; loop 4 to 8 s, triggered by IntersectionObserver. Fade the bottom with `mask-image: linear-gradient(#000 70%, transparent)`. Make one detail in each scene legible (at least 13 px).

**Interface layer.**
- Tokens: page, tile, hairline (1 px at about 10% contrast), ink, two text greys, one action colour, and a surface token per section that flips ground and text together.
- Type: one grotesque at weight 300 to 500, display at 52 to 70 px, tracking -0.02 to -0.03em, line-height 1.0 to 1.1. If a serif, give it a job (ideas in serif, facts in sans). Mono uppercase 11 px at 0.08em for labels. Two-tone headline: ink then `#777` (check the contrast).
- Layout: column 970 to 1100 px, pills at 999 px, tiles 12 to 24 px radius, no shadow above 6% black.
- Glass only over imagery: `backdrop-filter: blur(20px)`, white at 12 to 18%, 1 px lighter border.

**Motion and scroll.** Let the page scroll normally (Lenis at a low lerp is enough). Entrances: 300 to 800 ms ease-out (`power2.out`), no bounce, blur-to-sharp 8 px to 0 for headlines. Pinned sets: a 300 to 400 vh wrapper with a sticky 100vh child, ScrollTrigger scrub 0.5, 3 to 8 s of story. Grey-to-ink headlines: scrub per word. Counters: 1.2 s ease-out with tabular numbers, 0.4 s apart. Do not auto-advance tabs faster than 6 s.

**Check.** Read every small string at actual size; test contrast of every grey; view on a phone-width board (pinned sections often need a simpler version); check the page without images (does the type still hold?); confirm the idea appears in the footer; weigh the media (hero under 1.5 MB with poster); test `prefers-reduced-motion`.

## Moves

- **Name as a shape** (Base): one blue square is the logo, the button icon, the illustration unit and a footer wordmark. Repetition buys identity cheaply. Build one SVG symbol reused everywhere.
- **Headline on the fade** (Duna): the painting dissolves into the page colour and the headline sits on the clean part, so no scrim. Gradient to the ground colour over the bottom 25%.
- **Time-of-day hero with a live clock** (General Intelligence Company): two or three graded versions of one illustration cross-fade over a loop while a clock string follows. Gives the first 10 seconds a story with no copy.
- **Chaos then calm** (Ramp): a pinned collage of mismatched tools (burning Receipts folder, a security-question form) fades to one panel under "Now sing together". Shows the promise as a feeling. Per-item transforms scrubbed in a 300 to 400 vh pin; end by dropping the pile to 5% opacity.
- **Many lines become one** (Ease): seven strokes merge while the ground goes cream to sage. Shares end points on cubic beziers, `stroke-dashoffset` scrubbed.
- **Two-tone headline** (Ramp, V7): setup in grey, answer in ink or serif. Hierarchy with no weight change. Two spans.
- **One chart is the argument** (Mercury): $5M against $250K as two bars carrying the whole FDIC claim. Widths animate on enter.
- **Hero that swaps its own sentence** (Slash): a gold card tilts 45 degrees into a bolt tile while headline A blurs to B in about 1.2 s. One GSAP timeline.
- **Stat tiles that arrive and count** (Ada): four flat tiles pop in 0.4 s apart and count to target. Staggered observers plus rAF counters.
- **Giant clipped wordmark footer** (Klarna, Popcorn): a wordmark at about 18vw, line-height .8, overflow hidden, ending the page. Pair with a rounded sheet sliding over it.

## Pitfalls

- **Minimal by fashion only.** One grotesque, pastel, 12 to 16 px radius, fade-up on every block and a gradient blob is the default generated page. Every good site here has something a default cannot make: a chosen world, a joke, a drawn argument, an odd component.
- **A great first screen and a template below it.** Duna, Legora, Slash and Dovetail lose the idea after the top third and drop into ordinary corporate sections. Carry the material, the rule and a small detail to the footer.
- **Five identical tiles in a row.** Slash's dark cards, Base's hairline cards, Ramp's mid-page bento, Acctual's four photo blocks. Vary the section type every 4 to 6 seconds of scroll.
- **Grey that is too pale.** 17 of 19 studies flag it (Popcorn's #888 on #F6F6F6, Dovetail's #2A2A2A grid on #0A0A0A). Keep headlines strong; let only small text be quiet, and hold 4.5:1.
- **Mock UI at 8 to 11 px.** It works only as texture; make one line readable.
- **Empty space with no pacing.** Dovetail's and Duna's 300 px gaps read as unfinished. Empty works only when a single sentence or line drawing is held in it (Ease).
- **A hero that says nothing.** V7 for nine seconds, Base, Popcorn at 40% opacity. One thing to look at, at once.
- **Generated assets giving themselves away.** Mismatched lighting between images, plastic skin, warped hands and text inside renders, a 3D object with no contact shadow, stock-feeling blog photos (Ada), a painting unrelated to the claims (Duna's compliance copy). Fix with one grade, one reference image, a contact shadow and a connection to the product through colour or material.
- **Filler content.** "99.9% uptime", anonymous testimonials. Use specific numbers (Superpower's $10,000 against $199, Popcorn's $69).
- **A weak footer.** Five sites end on a clipped wordmark and three on the idea itself; a link list is a missed ending.

## Look at

- **ramp** (Ramp): the hero ticker at 0003, the bento scenes at 0015 to 0025, and the chaos-to-calm pin around 0030 to 0040.
- **duna** (Duna): the painted hero at 0003 and how the same painting returns in tiles and footer.
- **general-intelligence-company** (General Intelligence Company): the sky cycle in the first 10 seconds, the Fig. 3 diagram in the middle, the night park at the end.
- **mercury** (Mercury): the looping interface scenes and background walk from paper to navy; check the footnotes at the end.
- **slash** (Slash): the hero swap at about 7 s, and the black, gold and Didone palette.
- **ease** (Ease): the funnel of lines and the cream-to-sage change at about 0035, plus the empty beat screens.
