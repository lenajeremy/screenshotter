# Photography

The label says photography, but these pages are not galleries. A photograph or a film is the argument. Where a default page writes a claim and decorates it, these pages show a real person, place or material and trust it to carry the claim. Joby shows a commuter looking out of a cabin window at a golden-hour skyline, not a spec list. Savor cuts from butter to oil to wood to moss to honey instead of quoting a sustainability figure. The visitor should feel calm, appetite and a slightly cinematic pace: few words, long holds on one image, a sense that this is a real thing in a real world made by people with taste. The risk is making the visitor wait and feel a lot before they learn the price or what to click. Folder names below are in `_research/styles/sites/`.

## When it fits

- **Fits well:** products people hesitate over and need to feel warmly (robotaxis, air taxis, home robots, solar, telehealth, EV trailers: zoox, joby-aviation, sunday, daylight, hims, lightship). Physical or sensory products sold on texture, taste, skin or weather (oura-ring, koppen, savor, rains, telepathic-instruments). Studios, where the page is a film reel (tiny-wins, nite-riot, aino-agency). Even a software brand can borrow it if it commits (sana, fourmula-ai).
- **Hurts:** a page whose one job is a sign-up or demo booking for a B2B tool, where the visitor wants price, integrations and a form within a minute. Also content-heavy or docs-led sites, and anything where the team cannot afford real footage or a consistent grade. Weak photography is worse than none.
- **How far to push:**
  - Studio or brand film (nite-riot, tiny-wins, rains): go all the way. Full-bleed film, pinned scenes, loaders that are the first shot. 60 to 120 seconds of scroll.
  - Consumer product with a shop (hims, rivian, oura-ring, koppen): photography sets the mood, but price, legal text and a clear action survive in the first two screens. Rivian leads with a lease offer; Hims designs its compliance lines in.
  - Early-stage or B2B: one hero photograph or film, one scrubbed proof piece, then a calm normal layout with a visible button. Sana is the cautionary example: strong taste, but only three screens deep.
  - Always: a poster image for every video, a static fallback per pinned scene, a reduced-motion path, and a pause control on looping video (zoox, sunday, seed have one).

## Flavours

1. **The film.** Full-bleed or inset video carries the page; type is a title card. Each section is one shot. Sites: rains, savor, lightship, koppen. Tools: stock video or Veo/Sora clips, ffmpeg for grade and loops, GSAP ScrollTrigger and Lenis, a board to storyboard.
2. **The colour script.** The page is a day or a journey, and the ground colour changes act by act while photos stay held. Sites: joby-aviation, daylight, daylight-ecfe, zoox, rivian. Tools: image generation with a locked grade, CSS variables driven by scroll progress, GSAP, grain overlay, ffmpeg.
3. **Photograph plus a proof mechanism.** Real images, but one scrubbed piece proves the claim: a capsule opening, a counter and chart, an unedited clip. Sites: seed, daylight, sunday, fourmula-ai. Tools: Blender headless for rendered frames or alpha PNGs, canvas image sequences, SVG stroke-dashoffset, three.js for live pieces, Nano Banana or GPT Image for consistent sets.
4. **The borrowed format.** Photography dressed as film credits, a viewfinder, a catalogue or a magazine spread. Sites: nite-riot, telepathic-instruments, aino-agency, sana. Tools: HTML/CSS grids, mono and serif type, image generation for mood photos, Python imaging for grain and grade, Lottie or small JS for clocks and counters.

## Decisions

Make each one yourself, in order, from the brief and the product, and write it with its reason in the
plan's Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`rains/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **What kind of page is it?** (a) A short film in sections: for a studio, a brand film, or a product
   sold on texture, when there is footage to carry it; see rains/frames/0003.jpg and
   savor/frames/0005.jpg. (b) A day or journey with changing colour: when the product is a journey or a
   change of light; see joby-aviation/frames/0010.jpg and daylight-ecfe/frames/0030.jpg. (c) A photo page
   with one thing that proves the claim: for a product people hesitate over that has one claim to prove,
   and the route for an early-stage or B2B page; see seed/frames/0020.jpg and sunday/frames/0030.jpg.
   (d) A page dressed as a format (credits, viewfinder, catalogue): for a studio or a maker of
   instruments and objects; see nite-riot/frames/0003.jpg and aino-agency/frames/0030.jpg.
2. **Where does the idea come from?** (a) The name: when it has a picture in it; see
   daylight/frames/0003.jpg (Daylight) and sunday/frames/0003.jpg (hats). (b) What the product physically
   does, light or speed or ritual: when that behaviour can be shown; see daylight-ecfe/frames/0040.jpg.
   (c) A film or print format: for a studio, or a brand with a catalogue voice; see
   nite-riot/frames/0010.jpg and koppen/frames/0020.jpg. (d) None stands out: draft three, from the name,
   the product's material and its one claim, with a board sample of each, and take the one a stranger
   would repeat.
3. **How much motion?** (a) Almost none, film and copy do the work: when the photographs or footage hold
   alone; see telepathic-instruments/frames/0003.jpg. (b) Held scenes with a few scrubbed pieces: the
   default, two or three pieces that prove the claim and long holds elsewhere; see seed/frames/0020.jpg
   and zoox/frames/0030.jpg. (c) A pinned film with drawn lines and scroll-stepped text: for a studio or
   brand film that goes all the way, with a scrim so the text stays legible; see savor/frames/0030.jpg.
4. **Light or dark, warm or cool?** (a) Cream ground, warm photos: for physical or sensory products sold
   on texture, taste or skin; see oura-ring/frames/0003.jpg and koppen/frames/0003.jpg. (b) One saturated
   stage colour: when the product has a colour you can sample for the whole ground; see
   joby-aviation/frames/0003.jpg and zoox/frames/0003.jpg. (c) Black and photographs only: for a film
   page where the footage carries all the colour; see rains/frames/0010.jpg and
   lightship/frames/0003.jpg. Whichever, sample the ground from the hero image.
5. **Which pictures?** (a) Real photos or film the product already has: use them and grade the rest to
   match; see seed/frames/0010.jpg as the one-grade standard. (b) Product shots only: generate scenes
   around them with `board_generate_image`; see sana/frames/0003.jpg (product in a styled scene).
   (c) Nothing: stock for people and places when the licence allows, and generate photographs
   (`board_generate_image`) and short clips if you can make video. This is the riskiest route: say so in
   the plan and set a stricter consistency process.
6. **How much commerce?** From the brief's main action: (a) a real shop, price visible: for a product
   sold online, with price, legal text and a clear action in the first two screens; see
   rivian/frames/0003.jpg and hims/frames/0020.jpg. (b) A brand page with one email goal: for a product
   not yet on sale; see sunday/frames/0090.jpg (the hat vote). (c) A studio showreel: for a studio; see
   tiny-wins/frames/0030.jpg.

## Creative plan

Plan before generating anything.

1. **Find the idea in the product's own world.** About 16 of the 20 studied sites take it from the name (Daylight, Lightship, Sunday, Little Amps), the product's physical behaviour (Daylight Computer's two lighting modes, Seed's digestion), or a borrowed format (credits, viewfinder, figure plates). Write it as one sentence a stranger repeats. Zoox's is "It's not a car", so the page is the vehicle's mint.
2. **Name the enemy of the category and avoid it.** Sana avoids the purple AI glow; Daylight avoids clean-energy green; Zoox avoids the grille shot. Write the three images and colours your page will not use.
3. **Pick the one rule, held to the smallest part.** Examples: one grade across every image; one caption position (rains); one hairline voice with catalogue codes (aino-agency, koppen); one accent used only for the key action (oura-ring's blue). Decide it now, apply it to footer, forms, error states.
4. **Choose two or three set pieces.** Seed and Daylight spend their effort on two or three scrubbed pieces and leave long holds elsewhere. Pick the ones that prove the claim. Everything else is a held photo and a sentence.
5. **Storyboard the scroll** on a board, one frame per beat:
   - *Opening:* a photo or film, 2 to 8 words, often no button. A loader only if it already shows the idea (fourmula-ai, nite-riot), under 3 seconds and skippable.
   - *Held scenes:* 4 to 8 beats, one image and one sentence each, 3 to 6 seconds of scroll.
   - *Hand-off:* one change of world (colour, light, medium). Break the colour script once (daylight's lilac, joby-aviation's stripes).
   - *Ending:* a statement, not a four-column footer: giant wordmark, one large graphic, a live detail (sunday's weather).
6. **Write the colour script** per act: ground, text, one flash. Sample the ground from the hero image.
7. **Asset list:** hero film (6 to 12 s loop), 10 to 20 stills in one grade, 1 to 3 rendered objects with alpha, one drawn or illustrated finale, poster images, a short copy deck, the honest facts (price, legal, availability) with a place each.

## Production

**Grade first.** Before producing anything, define a look card: light direction and time of day, colour temperature, three palette swatches, lens (35 mm or 50 mm, f/2 depth), grain amount, one-line material notes. Paste it into every prompt and apply the same ffmpeg or Python grade (lift shadows toward the accent hue, 3 to 6 percent grain, slight highlight roll-off) to everything, real or generated. Seed's green, Daylight's orange-brown and Oura's cream and olive make different sources look like one shoot.

**Photographs.** Stock first for people and places when the licence allows; generate with GPT Image or Nano Banana when you need specific scenes. Prompt shape: subject doing something specific, location with one odd real detail, light (low sun, window light, practical lamps), lens, film stock feel, what is out of focus. Candid, turned away, hands, cropped faces; no direct-to-camera smiles. Generate one hero, then use image editing with the hero as reference to make the set, keeping the same room, wardrobe and light. Reject anything with melted hands, text artefacts, or glossy skin. Treat with grain, colour grade, and a slight blur at the edges.

**Film.** Veo or Sora clips of 4 to 8 seconds: slow push-in, handheld macro, a hand doing a task, locked-off interior. Prompt with the look card and a single action. Cut as one reel in ffmpeg (hard cuts at 1.5 to 3 s, as in zoox and savor), grade, then export H.264 MP4 and WebM at 1080p, under 3 MB for a loop, with a poster JPG. Muted, `playsinline`, `loop`, `object-fit: cover`. Lazy-load below the first screen and pause off-screen. Limit to about five playing videos per page.

**Rendered objects.** In Blender 5 headless (Python): one object, a seamless coloured sweep or transparent background, area light from upper left plus a rim light, Cycles 256 samples with denoise, soft contact shadow baked, 3000 px PNG with alpha, exported to WebP at about 200 KB. For a scrubbed opening (seed's capsule), render 90 to 150 frames at 1600 px and play them on a `<canvas>`. Use glTF and three.js only if the visitor must rotate it (sunday's 360 view).

**Drawings.** One late change of voice: grainy sky, isometric line art, ink doodles (joby-aviation, daylight, tiny-wins). Generate with image models and then threshold or duotone in Python so it matches the palette.

**Interface layer.**
- Type: a neo-grotesque at regular or medium weight, tracking about -0.02 to -0.04em, line-height near 1.0; a second serif voice for emotion, optionally an italic on one human word at about 1.05em (oura-ring); optional mono for captions (daylight, aino-agency). Display sizes of 120 to 330 px beside body of 16 px minimum.
- Colour: UI is black, white and a warm neutral. One accent from the product, used for the key action only.
- Components: pill buttons; 14 to 24 px radii on inset frames, or zero radius if the voice is clinical (koppen). Frosted glass only on small overlays: `backdrop-filter: blur(16 to 40px)`, 70 to 80 percent tint, 1px lighter border. Almost no card shadows. No icon grids, no star ratings.
- Nav: a floating pill or hamburger; keep it inside the inset film if the hero is framed.

**Motion and scroll.** Lenis for smooth scroll; GSAP ScrollTrigger for pins. Pinned scenes sit in 300 to 600vh wrappers with `position: sticky`. Soft ease-out (`power2.out` or `power3.out`), 0.4 to 1 s, no bounce. Hero frame that opens: scrub `clip-path: inset()` or width and radius over about 100vh. Background switch: write a CSS custom property from progress, plus a 5 to 10 percent noise overlay. Line reveals: masks with 20 to 40 ms stagger. Sheets: 28 to 40 px top radii sliding over each other. Scrubbed number: `lerp(0, n, progress)` bound to an SVG path with stroke-dashoffset.

**Check.** Run text over the brightest frame of each video, with a scrim if contrast is below 4.5:1 (savor, sunday, rains fail here). Body text at least 16 px. Price or action visible within two screens. Test mobile width: replace pinned sequences with stacked photos. Check total page weight and that every video has a poster. Screenshot each storyboard beat and compare to the board.

## Moves

1. **A loader that is the product's idea** (fourmula-ai, nite-riot, sunday): a counter beside one changing photo, a table of real credits, letters turning into hats. Under 3 seconds; FLIP the last element into its hero position and flip the background at that moment. Why: the wait already tells the story.
2. **Rounded inset hero film with the nav inside** (oura-ring, zoox, joby-aviation): a 14 to 24 px radius, `margin: 0 16px`, nav absolute inside, dark scrim on the text side, pause button. Reads as premium and sets the card language.
3. **Sample the product colour for the whole ground** (zoox, daylight, seed): take the hue from the hero image, derive muted greys from it, keep one saturated action colour.
4. **Page lighting as the demo** (daylight-ecfe): pin one sentence ("When the lights go off, enjoy the amber glow") while scroll writes a variable that moves the ground from cream to peach to orange to black, with linen or noise on top.
5. **Giant name behind the product** (rivian): name at 300 px or more at z 1, transparent PNG at z 2 overlapping the lower third of the letters, baked shadow. Depth without WebGL.
6. **Held photo, rising cards** (hims): sticky photo layer, cards with scrubbed `translateY` over its lower third. Repeat it per chapter for rhythm.
7. **Pinned proof with a counter** (seed, daylight): pin the section, scrub a canvas sequence or SVG path, interpolate one number from the same progress, show the sample caveat.
8. **One caption system for every shot** (rains): same giant translucent word, one sentence, two pills, bottom-left. Ten stories read as one film; add a text shadow so it survives bright frames.
9. **Headline that changes as it crosses media** (sunday): a sticky title turns white over video, and a cut-out glove rises over it. Use `mix-blend-mode` or scrubbed colour, plus an alpha PNG above.
10. **Honest chips and lead capture as play** (sunday): "Autonomous 5x" and "Uncut" labels on clips, and a hat vote that ends in an email field. Trust costs a few pixels.

## Pitfalls

- **Falling back to a template after the hero.** The tell is a photo, a gradient overlay, a centred bold headline and two buttons, then a "trusted by" row, three icon cards, a stats strip, star testimonials, a pricing table and a four-column footer. If the second screen looks like that, the idea was dropped. Keep one idea per screen all the way to the footer.
- **Generated assets give themselves away.** Glossy skin, symmetrical smiles, melted hands, garbled text on signs, a different room in every image, glowing rim light, and a different grade per picture. Fix by one look card, reference-based edits, cropping tight, adding real grain, and using candid angles and details no model volunteers (a stained mug, a crooked cable).
- **Stock-looking faces and generic hero footage.** A style that depends on specifics fails with a handshake or laptop-on-a-desk image.
- **Text on busy footage with no scrim**, and tiny grey type (9 to 13 px at 3.5:1). The 230 px headline with 11 px body is a style, not an excuse.
- **Hiding the buy path.** Lightship, Zoox, Sana and Savor are lovely and leave out price or a visible action.
- **Wasting the first screen.** Aino's 17 seconds of ASCII, a 4-second credits loader, a blank hero. Short and skippable.
- **Too many pins, too many videos.** Tiny-wins has about 35 seconds of pinned services; ten autoplaying clips drain data and battery. Vary beats and lazy-load.
- **Repeating one panel until it is a rhythm failure** (rains).
- **A colour jolt that does not belong** (rivian's primary tiles, oura-ring's hard black footer). Every colour change needs a reason in the story.
- **Style without substance.** A thin page, an ordinary grid with puns, a "0 (0)" rating. The visual layer is not the product.
- **Same radius, fade-up on every block, glow.** Vary the beats and let some things simply sit still.

## Look at

- **seed** (`seed/frames/0010.jpg` to `0030.jpg`): one grade and one accent, the capsule opening beside the counter, scale moving from jar to body to landscape.
- **daylight-ecfe** (`daylight-ecfe/frames/0020.jpg` to `0050.jpg`): the pinned sentence while the ground goes cream, peach, orange, black.
- **joby-aviation** (`joby-aviation/frames/0003.jpg`, `0015.jpg`, `0060.jpg`): the blue stage, the frame opening to full bleed, the flip to cream, the orange stripes as the one surprise.
- **sunday** (`sunday/frames/0003.jpg`, `0030.jpg`, `0090.jpg`): the letter-to-hat loader, the glove over a pinned headline, the hat vote.
- **savor** (`savor/frames/0005.jpg` to `0030.jpg`): the pinned food film with hairlines drawn over it, and the legibility problems to avoid.
- **rains** (`rains/frames/0003.jpg`, `0010.jpg`): the caption system and why it holds together, then where it gets repetitive.
