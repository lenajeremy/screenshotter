# Brutalist

Brutalist, as the best current sites use it, is not ugliness. None of the twenty studied is raw HTML with clashing colours. It is a page that shows its structure and its material instead of dressing them: hairline rules, numbered rows, file names, coordinates, one giant word next to a 10px label, flat colour, square corners, and almost no shadow, gradient or icon set. Every good example is made of one thing. re_ is one red ink on cream. Hermes Agent is one blue and white halftone. Aino is characters. Nite Riot is a camera. Cassette is a photocopied mixtape. The visitor should feel confidence and a slight dare: a gallery, a print shop or a record store, not a SaaS page that wants to reassure them. Someone made decisions and is not apologising. The voice is blunt: a joke, a dare or a plain fact ("YOUR BANK WON'T DO THIS", "We don't 'generate.'"). Hairlines and mono labels alone are now a template. The idea behind them is what makes it work.

## When it fits

It suits things with a point of view and a physical or cultural world to borrow from: studios and agencies (Mother Design, Büro, Aino, Nite Riot), independent food and drink (Graza, re_, Escape Cafe), music and culture (Cassette), consumer finance with attitude (UGLYCASH, Cash App), developer tools sold by a person who wants to look like one (The Content Architecture, Hermes Agent), and waitlists or reports where the page is the product (Telescope, AI in Design Report). It rewards a brand with a name that can become a material (re_, Cassette, Telescope) or a maker whose working tools can become the interface.

It hurts where the page's job is to reassure or to convert a cold buyer: B2B sign-up flows, healthcare, enterprise security, anything where a procurement officer must find pricing and a button in five seconds. Cassette has no real call to action until the end, Mother takes 33 seconds to say what it does, Aino 17. That is acceptable for studios who win work on reputation and fatal for a free-trial funnel.

How far to push:
- **Studio, label, agency, drop:** full commitment. Take one big risk (an opening with no copy, a headline bigger than the fold) and keep everything else clear.
- **Consumer product:** commit to the material and the voice, but keep a visible primary action on the first screen and in the footer, as Cash App does with its QR code and Graza does with its pill button.
- **B2B or developer tool:** borrow the structure (hairlines, mono labels, one ink, numbered lists, plain copy) and the voice, skip the long scroll film. Content Architecture is the ceiling: one price, a numbered licence list, a real file tree.
- **Regulated or sensitive:** do not use it, or use only the type and the grid.

## Flavours

**1. One ink, one paper.** A single colour pair and a single image treatment make unlike material belong together. Samples: re_ (folder `re`), Hermes Agent (`hermes-agent`), Cassette (`cassette`). Tools: CSS tokens (`--ink`, `--paper`), Python imaging or ffmpeg for threshold, halftone and duotone on every image, GPT Image or Nano Banana for source engravings and cut-outs, GSAP for marquees and hard flips.

**2. The maker's tools as the interface.** The page looks like the instrument that makes the product: terminal, repo, viewfinder, call sheet, ASCII. Samples: The Content Architecture (`the-content-architecture`), Aino Agency (`aino-agency`), Nite Riot (`nite-riot`). Tools: canvas or `<pre>` ASCII conversion of three.js or Blender renders, GSAP for typing, scramble and FLIP match cuts, Intl for live clocks, stock or generated photography for the work.

**3. Made objects, loud and literal.** The page is quiet; the colour and joke live in specific, commissioned-looking objects on flat tiles or cards. Samples: UGLYCASH (`uglycash`), Berd (`berd`), Graza (`graza`). Tools: Blender headless for clay or tufted objects and transparent PNGs, GPT Image or Nano Banana with image editing to keep a cast consistent, Veo or Sora for short loops, CSS for sticker buttons and tiles.

**4. An authored scroll film.** Scroll or time is a directed sequence of cuts, zooms and wipes that acts out the name. Samples: Telescope (`telescope`), Mother Design (`mother-design`), Büro (`buro`). Tools: GSAP ScrollTrigger (pin, scrub, `clip-path`), Lenis, video from Veo or stock for scenes, ffmpeg for grade and cuts, a design board for storyboard frames.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`re/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **What is the page made of?** (a) One ink on paper, printed and stamped: for food and drink, culture
   and any brand whose name can become a material; see `re/frames/0003.jpg` and
   `hermes-agent/frames/0009.jpg`. (b) The tools of the trade, code or camera: for a studio or a
   developer tool sold by a maker whose working tools can become the interface; see
   `the-content-architecture/frames/0003.jpg` and `nite-riot/frames/0010.jpg`. (c) Objects and
   characters made for the brand: for consumer finance with attitude, and any serious content a joke
   object can carry; see `uglycash/frames/0003.jpg` and `berd/frames/0010.jpg`. (d) A film that plays as
   you scroll: only for a studio, label, agency or drop that wins work on reputation; see
   `telescope/frames/0020.jpg` and `mother-design/frames/0003.jpg`. For a B2B or developer tool, take
   (a) or (b) and skip the film.
2. **Where does the idea come from?** (a) The name (blank, mixtape, zoom): when the name can become a
   material; see `re/frames/0003.jpg`, `cassette/frames/0003.jpg`. (b) The product's own material: when
   the maker's workbench is the most specific thing about it; see `aino-agency/frames/0005.jpg`. (c) A
   joke or an enemy, such as the bank or AI music: when the brand stands against something and can say
   so bluntly; see `uglycash/frames/0020.jpg`, `cassette/frames/0030.jpg`. Write the idea as one
   sentence; if none comes, work up three and keep the one that names a physical or cultural object.
3. **How loud is the opening?** (a) Nothing but a wordmark: for a label or culture brand whose name is
   already known; see `cassette/frames/0003.jpg`. (b) A headline bigger than the screen: the one big
   risk for a studio, cafe or drop, with everything else kept clear; see `escape-cafe/frames/0003.jpg`.
   (c) A timed sequence with no copy: for a studio that wins work on reputation, with a skip; see
   `mother-design/frames/0004.jpg`, `buro/frames/0003.jpg`. (d) A plain headline and a button: for a
   consumer product, a B2B or developer tool, and anything that must convert a cold buyer; see
   `cash-app/frames/0003.jpg`. This sets how much the first seconds cost the visitor: the colder the
   buyer, the closer to (d).
4. **How much motion?** (a) Static with one hover trick: for a consumer product or a B2B tool, with a
   tap state for touch; see `re/frames/0020.jpg`. (b) A few set pieces, hard cuts: the default, three or
   four moments and everything else plain; see `cassette/frames/0020.jpg`. (c) A pinned scroll film:
   only with the film flavour, each scene capped at about 5 seconds of scroll; see
   `telescope/frames/0030.jpg`. (d) Live and generative (particles, ASCII, canvas): when the maker's
   tool is code, pre-rendered where it can be and with a static fallback for phones; see
   `the-content-architecture/frames/0060.jpg`.
5. **What assets exist, and what should be made?** (a) Real photography or footage the product already
   has: use it first; see `nite-riot/frames/0008.jpg`. (b) Generated and treated images (halftone,
   threshold): for one ink on paper when nothing exists, made with `board_generate_image` and run
   through one treatment; see `hermes-agent/frames/0015.jpg`. (c) Rendered 3D objects or characters: for
   made objects and a cast, in Blender when it's installed, otherwise generated on flat tiles; see
   `berd/frames/0020.jpg`. (d) Product UI in context: when the product has a screen worth showing,
   forced into the page's palette; see `aino-agency/frames/0021.jpg`.
6. **What is the one action?** Take it from the brief: waitlist, buy, book, install or hire. It must be
   visible on the first screen and in the footer whatever flavour is chosen.

## Creative plan

Plan before making anything, in this order.

**Concept.** Find the material outside the web: the name, the maker's workbench, the customer's world, the enemy. Write it as one sentence ("a refill shop whose name is a prefix with a blank"; "a studio whose raw material is characters"). If it does not name a physical or cultural object, keep looking.

**The one rule.** State a rule that can be checked on the smallest element: one ink; one image treatment; one unit (a pixel, a character); one voice. Then test it on the hardest content (legal text, pricing, a screenshot of the product). UGLYCASH puts regulation on joke objects; Hermes forces a pale app screenshot into the blue palette. The rule that survives the dull parts is the right one.

**Set pieces.** Choose three or four moments, not twelve. One opening, one held scene, one hand-off, one ending. Everything else is plain: hairline rows, a mono label, one sentence per block.

**Storyboard of the scroll.**
- *Opening (0 to 5 s):* the loader or hero does a job other than explain. Aino shows ASCII, Nite Riot credits, Büro a 12px "Hello". Say within ten seconds what the product is, or have the work explain it. Give a skip.
- *Held scenes:* one scene per idea, with a hard colour flip between (re_, Cassette, AI in Design). Pin only what earns it.
- *Hand-off:* one transition that carries the metaphor, such as Telescope's zoom-through or Nite Riot's tile becoming the hero.
- *Dull middle:* pricing, proof, FAQ and legal in the same material. Content Architecture's numbered licence list is the model.
- *Ending:* a giant name or one object as the last poster, with the action and a business-card footer (address, coordinates, clock).

**Asset list.** Before building, list every image, render, loop and sound with its size, treatment and who makes it. Include the hero object, the cast or set, the textures (grain, paper), the video, and the fallbacks for touch and reduced motion. Use the board to lay out the opening, two held scenes and the ending as static frames first.

## Production

**Type.** Two or three voices: a display face (ultra-condensed sans, Didone, or Art Deco condensed) for the giant word, a plain grotesque or serif for reading, and a mono for labels. Body copy at 16px or more, even if labels are 11 to 13px. Giant words in `vw` (15 to 17vw for footers, 120 to 260px headlines), `letter-spacing` -0.03 to -0.04em, `line-height` 0.8 to 1. Mono labels uppercase, `.04em`. Keep the size ratio between largest and smallest at 15:1 or more, with almost nothing in between.

**Colour.** Warm paper (#F4F1ED, #F5F5F0) or charcoal, one signal colour as a flat fill, never a gradient. For one-ink pages define `--ink` and `--paper` only and use 35 percent opacity for inactive states. Check contrast: red on cream and grey on black are the common failures.

**Structure.** CSS Grid with explicit placement and a few deliberate holes. Hairline grid by `gap:1px` over a coloured parent or `border-top: 1px solid` per row. Radius 0, or one confident radius used everywhere. Sticky stacking panels (`position: sticky; top: 0; height: 100vh`) for chapters.

**Rendered objects (Blender 5, headless Python).**
- Set up: one object on a flat seamless backdrop in the page's colour, a large soft area light front-left, a weak fill, orthographic or 50 to 85mm lens, Filmic or AgX, 2048px square, transparent film for cut-outs.
- Materials: choose the one that matches the idea (clay, tufted felt, brushed steel, matte vinyl). Berd's toys are deliberately ugly, UGLYCASH's objects are photographic and specific.
- Output: PNG with alpha, a 120-frame turntable for video, or glTF for three.js if the visitor should drag it. Render every object from the same script with the same camera and light so the set matches.

**Generated images (GPT Image, Nano Banana).** Write a style sentence once and reuse it for every call: subject, flat backdrop colour, light direction, lens, material, "no text". Generate one hero, then use image editing with that hero as reference to make the rest, so the cast, grade and framing stay consistent. For ink pages, generate engravings, cut-outs or photographs, then treat them. For joke objects (UGLYCASH), prompt literal, specific, slightly absurd objects photographed on a coloured tile, one per message, with a plain caption.

**Video (Veo, Sora, stock).** Short, 3 to 8 seconds, loopable, one subject. Graza's montage and Nite Riot's fan card use video as a texture, not a story. Cut at 1 second for reels (Büro, Mother). Grade every clip with the same ffmpeg LUT, and compress to under 2MB per loop for mobile.

**Treatments (ffmpeg, Python imaging).** Threshold, halftone (line screen at 45 degrees), duotone (map shadows to ink, highlights to paper), grain (tiled noise PNG at `mix-blend-mode: multiply` or `overlay`, 4 to 8 percent), torn edge and crumple for paper (Cassette). Run the same script on every image. ASCII conversion: map luminance to a ramp such as ` .:-=+*#%@` and draw in a mono font.

**Interface layer.** Few components, repeated: a button (empty outline shape, hatched sticker pill, or black rectangle), a hairline row, a mono label, a tile with a one-line caption. Nav is a small object, not a bar: a bottom pill (Büro), a bottom bar (Telescope), a vertical rail 56px wide (Escape), a toolbar (Mother). Footer: giant name, address, coordinates, live clock via `Intl.DateTimeFormat`.

**Motion and scroll.** Hard cuts over eased fades. Typical timings: loader 3 to 5 seconds with a skip; reel steps 1s each with no transition; typed lines 80ms per character; scramble 400 to 800ms; section sliding up 700ms (`power3.out`); colour on arrival 0.4s. GSAP ScrollTrigger with `pin: true` and `scrub: true` for films, Lenis for smooth scroll, `clip-path: polygon()` for diagonal wipes, FLIP for match cuts. Cap pinned sections at about 5 seconds of scroll each. Honour `prefers-reduced-motion` by showing the final state.

**Check.** Look at it at 375px width, with no hover, with reduced motion, and with a 4x CPU slowdown. Squint test: one giant thing, a few tiny things, and nothing in between. Read the first screen aloud: does it say what this is within ten seconds? Is the primary action visible? Does the rule hold in the footer, the pricing and the legal text? Is any body text below 14px or below 4.5:1 contrast?

## Moves

**Loader as brand** (Aino): a rendered shape drawn in characters, then collapsing into the real work. Why: the wait shows the craft. Build: render a Blender or three.js form to an offscreen canvas, map luminance to a ramp, draw at 13px mono, cross-fade to the photo over 1s, add a skip.

**Credits into match cut** (Nite Riot): a credits table with a 3x3 contact sheet collapsing to one red tile that becomes the hero card. Why: real names prove credibility and two screens feel like one gesture. Build: staggered rows with `mask-image` fade, FLIP the last tile to the hero rect, swap the background as it scales.

**Name on rings** (The Content Architecture): the brand name repeated on rotating circles. Why: costs no assets, says the name. Build: 2D canvas, rotate by `angle + t*speed` per ring and `fillText` each glyph.

**One ink, one paper** (re_, Hermes Agent): two colours and one image filter for the whole page. Why: removes colour decisions and makes any imagery cohere. Build: `--ink` and `--paper`, threshold or duotone every image with the same script, flip panels between ink-on-paper and paper-on-ink.

**Giant list as hero** (re_): 17 category names at 72px, centred, food cut-outs overlapping. Why: navigation, content and spectacle at once. Build: links at `line-height: 1`, absolutely placed transparent PNGs with a 20px parallax, a "More +" expander.

**Zoom-through hand-off** (Telescope): text splits and a small photo grows to fill the screen. Why: it acts out the name. Build: pin the section, scrub `clip-path: inset()` or scale from 0.2 to 1 while the two text halves translate outward.

**Joke objects for serious content** (UGLYCASH): regulation shown as a RISK floor sign and a newspaper reading "We are not a bank". Why: the dullest section becomes memorable and still honest. Build: generate or render objects on flat tiles with 14px radius, one literal caption each.

**Hidden manifesto** (Cassette): the long argument sits behind one pill and slides up as a crumpled sheet. Why: copy becomes an event and the page stays short. Build: fixed layer `translateY(100%)` to 0 in 700ms, a close button, a paper texture PNG.

**Hover puts the image in the word** (Locomotive): scrambled letters, then a thumbnail typeset inline at 0.7em. Why: a typographic list that rewards attention. Build: rows with `border-top`, 100px type, 500ms scramble, inline `<img>`. Give touch a tap state.

**Colour on arrival** (The Content Architecture): thumbnails are ASCII until they reach the viewport centre, then turn to colour. Why: a monochrome page where colour feels earned. Build: cross-fade a pre-rendered ASCII layer over 0.4s with IntersectionObserver; show colour at once on touch.

## Pitfalls

- **Furniture without an idea.** Mono labels, hairlines, zero radius and an off-white ground are a template now. SOTF has all of them and nothing specific to a Florence sneaker shop. If you cannot name the material in one sentence, the page is generic.
- **Falling back after the hero.** fal opens with a pixel kit and then slides into grey rounded cards with a left heading and right cards. Cash App's middle repeats slab, text, pill. Carry the rule into every section, including pricing and FAQ.
- **Mono caps for everything.** Keep a reading face. Cassette's 11px grey-on-black body is tiring.
- **Tiny, low-contrast type.** Nite Riot's 10px grey, Berd's 13px grey at 3:1, re_'s red small text on cream. Labels may be small; information may not.
- **Fake rawness.** A random misaligned grid or intentionally ugly type with no system looks like a mistake. Every good site has strict tokens underneath.
- **Hidden function.** No visible action (Cassette, Telescope), hover-only content (Graza, Locomotive), and nothing saying what the thing is (Mother at 33 seconds). Always put the product in one plain sentence and an action in view.
- **Generated assets that give themselves away.** Glossy 3D blobs with purple-blue gradients, stock "quirky" mascots, random emoji, soft-focus hero renders, mismatched lighting between images, garbled text inside images, plastic skin. Fix: one style sentence and one reference image for every call, edit rather than regenerate, run the same treatment (grain, threshold, grade) over all of them, make objects specific (a hot dog on a diamond keychain) rather than generic.
- **Mixing systems.** 16px rounded cards with soft shadows plus hairlines and mono labels is a hybrid. Pick round or square and keep it.
- **Polite copy.** "Elevate your brand" in 11px mono is still generic. Write like a person: dares, jokes, honest detail, real names and coordinates.
- **Heavy and long.** Particle fields, ASCII canvases and 95-second scroll films (Telescope) break on phones. Pre-render, cap scenes, offer a static fallback.

## Look at

- **Hermes Agent** (`hermes-agent`): frames 0001 to 0015 for the one-ink treatment across engravings, helmet and manga; the closing sliced wordmark near the end.
- **re_** (`re`): frames 0003 for the cropped "re_" hero, then around 0015 to 0025 for the giant list and the empty square and circle buttons.
- **Aino Agency** (`aino-agency`): frames 0002 to 0017 for the ASCII loader, 0021 onward for the grid with browser windows and archive captions.
- **The Content Architecture** (`the-content-architecture`): frame 0003 for the rings hero, then the ASCII lens and colour-on-arrival showcase; the pricing list near the end.
- **UGLYCASH** (`uglycash`): 0003 for the headline and sticker ribbon, then the joke-object tiles for regulation.
- **Telescope** (`telescope`): 0010 to 0040 for the zoom-through, diagonal wipes and per-curator colour; note how long it takes.
