# Grid

"Grid" names how the page is organised, but in the 13 sites studied the grid is rarely the point. It is the quiet frame that lets one thing be loud: a client's red tile (MOUTHWASH Studio), a lens on an LED wall (SIGMA), a tarp bag in cobalt (FREITAG), a mascot that changes material (Phantom Studios). The interface stays plain: black, white, grey, one grotesque, 10 px labels, hairlines or square tiles. The page behaves like a gallery wall, a catalogue or a printed spread, and the wall is neutral so the objects can be anything. The visitor should feel precision first (everything sits on a line), then confidence (the page shows the thing and does not explain itself; 8 of 13 have no headline in the first view), then a specific personality that comes from the maker's own material, not from the template. Hairline grids feel like a spec sheet or archive, bento grids like friendly product panels, invisible column systems like an art book.

## When it fits

- **Fits well:** studios and agencies whose page is the portfolio (Aino Agency, Mother Design, Büro, MOUTHWASH Studio); physical products with a strong look (FREITAG bags, Robot.com robots, Kalstore calendars, Waka Waka chairs); photographers, magazines and cultural bodies (Faculty Department, SIGMA); brands with a catalogue of many near-identical items, where the grid is the honest layout.
- **Needs care:** a brand with unremarkable imagery. The neutral frame only works if the work supplies colour and character; with stock photos it reads empty. All 13 sites have strong content, and the studies cannot say how the style survives without it.
- **Hurts:** a page whose one job is a sign-up or demo booking for a B2B tool, where the visitor wants the pitch, price and form in under a minute. Also docs and pricing-led sites. Long silent intros (Aino 17 s, Büro 15 s) cost orientation.
- **How far to push it:** portfolio or object brand, go all the way (an intro, a held scene, an oversized footer). Shop, keep the grid honest and put the one surprise in the hero and one hover (FREITAG). Product with a conversion goal, use the grid for the lower sections only, keep a one-line statement in the first view, and cap intros at 2 s.

## Flavours

1. **Hairline catalogue.** Drawn 1 px cells, zero gap, mono captions, products cut out on white or black; feels like inventory. Sites: freitag, face-formula, mother-design. Tools: CSS grid, Python imaging or Blender for consistent cut-outs, GPT Image or Nano Banana for product shots, GSAP for pinned lists.
2. **Quiet gallery wall.** Invisible columns, uneven tiles, deliberate holes, grey-means-link; feels like an art book. Sites: aino-agency, mouthwash-studio, faculty-department (also sigma, waka-waka). Tools: CSS grid, a single graded photo or video world (ffmpeg, grain, colour grade), Lenis.
3. **Bento product panels.** Rounded modular cards that slide over each other, with the product's own feature as the graphic language; friendly and warm. Sites: robot-com, kalstore. Tools: sticky sections, GSAP ScrollTrigger, video, SVG or canvas for the dot or sheet motif.
4. **Poster sheets and 3D wall.** Flat colour sheets tilted 2 to 3 degrees, or a curved wall of tiles in three.js; loudest and most app-like. Sites: follow-art, phantom-studios, buro. Tools: three.js or CSS perspective, Blender renders of a mascot or objects, GSAP, ASCII or canvas for the loader.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`freitag/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) Hairline catalogue: for a catalogue of many near-identical items or physical
   products with a strong look, where the grid is the honest layout; see freitag/frames/0003.jpg.
   (b) Quiet gallery wall: for studios, photographers, magazines and cultural bodies whose own work
   supplies the colour; see aino-agency/frames/0030.jpg or mouthwash-studio/frames/0010.jpg. (c) Bento
   panels: for a physical product with a feature that can become the graphic language (dot eyes, a
   calendar sheet), when it should feel friendly; see robot-com/frames/0010.jpg. (d) Poster sheets or 3D
   wall: the loudest, for a studio or portfolio that goes all the way, often with a mascot; see
   follow-art/frames/0008.jpg and phantom-studios/frames/0010.jpg. If two fit, take the one the content
   fills best: the neutral frame only works when the work supplies colour and character.
2. **Where does the idea come from?** (a) A physical trait of the product (barcodes, dot eyes, a calendar
   sheet): when the product has one you can see; see robot-com/frames/0040.jpg. (b) The name (a joke or a
   literal): when the name has a joke or a picture in it; see face-formula/frames/0003.jpg,
   mother-design/frames/0002.jpg. (c) The studio's material (text, code, a mascot): for a studio or maker
   whose working material can be shown; see aino-agency/frames/0006.jpg. (d) A print or gallery format:
   for photographers, magazines and cultural bodies; see faculty-department/frames/0008.jpg. Take the one
   that can appear in the loader, the grid, the captions and the footer: Robot.com's dot eyes do all
   four, SIGMA's "gallery wall" does one.
3. **How much opening?** (a) No intro, the grid is the hero: for a shop, and for a product with a
   conversion goal, where intros stay under 2 s; see mouthwash-studio/frames/0003.jpg. (b) A 2 to 4 s
   designed loader that is the brand idea: for a portfolio or object brand that goes all the way; see
   waka-waka/frames/0003.jpg, mother-design/frames/0003.jpg. (c) A long, strange opening for an awards
   audience: only for a studio judged by other designers, and with a skip, since long silent intros cost
   orientation; see buro/frames/0010.jpg.
4. **How much motion on scroll?** (a) Native scroll, motion only inside media: for a shop or a product
   with a conversion goal, and when the media already moves; see sigma/frames/0020.jpg. (b) One repeated
   gesture (tilted sheets, sliding cards): the default, since the best sites repeat one gesture instead
   of a new effect per section; see follow-art/frames/0025.jpg. (c) Held scenes with lists scrubbed by
   scroll: for a portfolio or object brand that goes all the way, when there is footage to hold a list
   over; see face-formula/frames/0020.jpg.
5. **Which pictures?** (a) Real photos, film or product shots the product already has: grade them into
   one world. (b) Some: use them and generate the rest with `board_generate_image` (GPT Image or Nano
   Banana). (c) Nothing: generate everything with `board_generate_image`, render cut-outs in Blender when
   it's installed, and add Veo or Sora loops if you can make video. Whichever,
   faculty-department/frames/0012.jpg is the graded-photo bar to hit. If what exists is weak or stock, it
   reads empty in this frame: generate or render instead.
6. **Sharp or rounded?** (a) 0 px, archival: for a hairline catalogue, a gallery wall or a spec-sheet
   voice; see mother-design/frames/0030.jpg. (b) 10 to 20 px, friendly: for bento panels; see
   kalstore/frames/0010.jpg. Also decide whether one accent is allowed or all colour comes from the
   content: one accent used once, or none, since a house accent is one of the fastest tells of a
   generated page.

## Creative plan

1. **Find the idea.** Write one sentence naming a concrete thing: a trait of the product, the name, the working material or a print format. The sentence must be able to appear in the loader, the grid, the captions and the footer (Robot.com's dot eyes do all four; SIGMA's "gallery wall" does one).
2. **Set the one rule and hold it to the smallest part.** Examples: every caption is a catalogue code (Aino); every section is a tilted sheet (FOLLOW.ART); every colour comes from the content. Write the rule, then check nav, buttons, labels, forms and the 404 against it.
3. **Pick the neutrals and the supply of colour.** Decide the chrome (black, white, a grey ramp, or one paper tone such as Faculty's #FCF8EA) and list where colour will come from. If it comes from nothing, plan the assets before the layout.
4. **Choose set pieces (two to four).** From: an opening, a held list over footage, a window or wall, a demonstrated mechanic, an oversized wordmark. Everything else is plain grid.
5. **Storyboard the scroll.**
   - Opening (0 to 3 s): media or a designed loader; one 10 px orientation line at an edge.
   - Statement: one sentence at 27 to 62 px, names or keywords in grey.
   - Held scenes: one or two, each 150 to 300vh, each readable at every state.
   - Hand-off: a hard cut, a sheet sliding over, or a mask wipe, the same one each time.
   - Ending: oversized wordmark at 15 to 33vw, three small columns, one line of contact.
6. **Asset list.** Per tile: what image or clip, its crop, its caption text (invented specifics: codes, places, prices, names). Plus the loader frames, the mascot or motif renders, the hover alternates, and a poster frame for every video. Mark each as supplied, shot, generated or rendered.
7. **Design it on a board** as static frames (opening, statement, grid, held scene, footer) and review the unevenness: a hole, a wide tile, a break, before any code.

## Production

**Photography and film world.** Pick one grade and apply it to everything: Faculty's 35 mm film look, Face Formula's cool grain over #F2F4F8, SIGMA's studio light. Use ffmpeg (`eq`, `colorbalance`, `noise=alls=12`) or Python imaging for a shared LUT, grain and crop ratio; mismatched grades break the look quickly. Generate stills with GPT Image or Nano Banana using one fixed paragraph of light, lens, film stock and palette in every prompt, and edit from a reference image to keep sets consistent. Ask for real, specific people (age, trade, place), not "a happy team".

**Product cut-outs (hairline catalogue).** Render in Blender 5 headless: one fixed camera, a white or black ground, soft three-point light, 2048 px square, transparent PNG, a slight turn per variant. Or generate product shots, then remove the ground and normalise scale and shadow with Python. Four versions of one model in a row (FREITAG) shows variation.

**Mascot or motif (Phantom, Robot.com).** Model one simple form, then render it in 6 to 10 very different materials (clay, denim, chrome, jelly) with the same camera, as PNGs or a short loop. Alternatively build the motif in SVG or canvas: a 47 by 15 boolean array of dots with several expressions (Robot.com).

**Video.** 6 to 15 s loops, muted, 1280 to 1920 px wide, H.264 and a WebM, plus a poster. Veo or Sora for atmosphere and objects in motion; stock for people only when graded to match. Window-on-mood-photo (Aino): record the client's page for 12 to 20 s, place it in a 6 to 8 px frame at 40 to 60% of a pre-blurred, grainy backdrop.

**Interface layer.** CSS grid, 12 to 20 px outer margin, 10 to 18 px gutters, tiles choose their own `grid-column` span, empty cells stay empty. Hairlines: `border-right/bottom: 1px` on cells, zero gap. One grotesque (Helvetica Now or Suisse-like, tracking -0.02 to -0.04em), display 52 px/1.0, labels 10 to 12 px uppercase, tracking 0.04 to 0.18em, in mono if the idea is technical. Link colour: #777 turning #000 on hover (keep 4.5:1; use #6b6b6b on white). Wordmark: `font-size` 15 to 33vw, `line-height: .8`, crop with `overflow: hidden`. Glass only on small pills: `backdrop-filter: blur(12 to 20px)`. No gradients, no shadows on a hairline layout.

**Motion and scroll.** Lenis for scroll, GSAP ScrollTrigger for the rest. Easing power3.out or expo.out at 0.5 to 1 s; hard cuts (no easing) where the voice is dry. Held list: a 300vh container with a sticky 100vh child, progress picks the index, stacked videos cross-fade over 0.4 s. Scroll-filled statement: split into words, map progress to colour #555 to #fff or grey to dark. Tilted sheet: `rotate(3deg)` to 0 across the first 40% of entry. Preloader zoom: page at `scale(.2)`, power3.inOut over 1.2 s. Live clocks: `Intl.DateTimeFormat` with a `timeZone`, updated each second. Add `prefers-reduced-motion` fallbacks and a skip for any intro over 2 s.

**Check.** Squint test: is there a hole, a wide tile, a break? Does the idea show in the nav, a caption and the footer? Any gradient or shadow? Contrast of the smallest text, nav over photos (add a pill or solid ground), 390 px width (wordmarks, hairlines and sticky sections change), the first-time visitor's answer to "what is this" within 5 s, video weight under about 3 MB per tile.

## Moves

- **Material-changing mascot** (Phantom Studios, Mother Design): one element cycles through very different looks every 0.3 to 1 s on black; it shows range with no copy and is the loader. Build: pre-rendered frames swapped with hard cuts, a pixel-mosaic reveal, a dissolve into the page; skippable.
- **Loader in the studio's own material** (Aino Agency): the hero is ASCII and resolves into the real photo, and labels scramble on hover. Build: render a shape to an offscreen canvas, map luminance to a 30-character ramp in mono, cross-fade over 1 s; scramble text 400 to 800 ms.
- **Product feature as identity** (Robot.com): dot eyes become the tile art, the section mask and a blinking footer face. Build: one dot-grid component at three sizes; `mask-image: radial-gradient(circle, #000 0 28px, transparent 29px)` at 75 px pitch.
- **Tilted sheets** (FOLLOW.ART): flat colour sections rise at 2 to 3 degrees and level out under one giant condensed word. Build: sticky stack, scroll-driven rotate, hard colour edges, headline in `vw`.
- **Held list over footage** (Face Formula, Mother Design): the active item is white or in parentheses while video behind it changes. Build: sticky 100vh, three screens of scroll, stacked videos on opacity.
- **Catalogue captions** (FREITAG, Aino Agency, Waka Waka): "F260 MIAMI WIDE / 129.50 CHF", "Object / CYLINDER BACK". Facts as design. Build: one 10 to 11 px uppercase class hung from the same corner under every image.
- **Oversized wordmark** (Waka Waka, Mother Design, Kalstore): the name edge to edge as hero or footer. Build: `vw` sizing, `line-height: .8`, cropped bottom, three small info columns beneath.
- **A nav that talks** (Büro): a floating pill whose one-liner changes per section. Build: IntersectionObserver, 0.3 s vertical slide of text.
- **Demonstrate the mechanic** (Kalstore): show Dec swapping for Jan instead of writing "refillable". Build: two rotated images on a short timeline.
- **Page-in-miniature preloader** (Waka Waka): the page at 20% scale, then zoom to full. Build: GSAP power3.inOut 1.2 s.

## Pitfalls

- **Cards in rows.** Equal rounded cards with shadows in a 3-up grid is the one thing none of the 13 do. Break one row, leave one hole, or draw the lines.
- **No idea behind the grid.** SIGMA and Kalstore are tidy and forgettable. Name the physical trait, the name or the format before laying anything out.
- **Falling back to a template after the hero.** Great openings followed by logo strip, three icon features, star testimonials and a four-column footer. Every later section needs the same rule and caption system as the first.
- **A house accent, gradients, glows, soft shadows.** The fastest tells of a generated page. Use one accent once, or none.
- **Everything equal and every cell filled.** Evenness reads as unedited.
- **A new effect per section.** The best sites repeat one gesture.
- **Generated assets that give themselves away:** AI people with the same smooth skin and impossible hands; mixed lighting and grades across a set; garbled text on products and signs; "3D-looking" renders with glossy, over-smooth plastic and default centred composition; gradient glow backdrops; identical cutesy icons. Fix with a fixed style paragraph, reference edits, grain, a shared grade, hand-cropped framing, and replacing any in-image text with real type.
- **Agent copy.** "We craft digital experiences" undoes dry captions. Write specifics: names, places, codes, prices, one joke.
- **Illegible small type.** Grey #777 on #F6F6F6 is 4.2:1; Faculty's faint label is 2.4:1. Keep one readable statement.
- **Long intros with no orientation or skip**, and scroll-held sections too long on a trackpad.

## Look at

- **phantom-studios**: the material-changing creature at 0003 to 0008 s, the dissolve into the curved wall, the frosted pills and drawer later in the frames.
- **aino-agency**: the ASCII sequence 0001 to 0017 s and the catalogue-coded tile grid after it, with holes left on purpose.
- **robot-com**: the opening film, then the sliding rounded cards and the perforated yellow sheet (middle frames), and the dot-face footer in the last frames.
- **mother-design**: the logo flip book at 0001 to 0004 s, then the keyword scenes and the 2 by 2 hairline window.
- **follow-art**: the giant condensed word and card ring at 0002 to 0005 s, then each tilted sheet as it rises.
- **freitag**: the price-tag hero at 0001 to 0004 s and the zero-gap product grid with two-line captions below it.
