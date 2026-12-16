# Glass

"Glass" is Mobbin's label, but on most of the 20 studied sites the frosted panel is a small supporting material: a floating nav pill, a card carrying text over a photograph. The real pattern is this: software is placed inside a world, and a thin, light, translucent layer is the only thing between the visitor and that world. The world is a dusk sky (Origin, Superhuman), pixel-art Manhattan (General Intelligence Company), a film of lawyers in a city (Legora), a vineyard seen from a drone (Voiceflow), a pink coin universe (Jeton). The interface is small and crisp and floats on top, and the frosted panel is what makes the float believable. The visitor should feel calm, premium and slightly cinematic: a campaign or a short film first, a software page second. Trust comes from atmosphere, specific details and restraint, not from claims. Glass is not a colour scheme and not "blur on cards". It is a way of letting an interface and an image share one space.

## When it fits

- **Fits well:** products with no visible body that can borrow a place (money: Origin; infrastructure: Antimetal; support, health, law: Giga, Lassie, Legora); brands whose name is an object or element (Air, Jeton, Craft, Oura); studios where the page is the portfolio (Metalab, Analogue Agency, Phantom Studios); consumer apps that want to leave "finance grey" or "SaaS blue".
- **Hurts:** a page whose one job is a sign-up or demo booking for a B2B tool, where the visitor wants price, integrations and a form quickly. Also content-heavy pages (docs, pricing-led), and audiences on weak phones, because backdrop-filter over video and large media are the usual casualties. Only 2 of the 20 studied pages have pricing at all.
- **How far to push:**
  - Studio or concept piece: go all the way. A world, a hero with no headline for a few seconds if the picture holds the screen (Air, Phantom Studios).
  - Consumer app: a full-bleed world in the hero, glass on the nav and on the product cards, 8 to 12 held scenes, a bookended ending (Lassie, Oura, Origin).
  - B2B or regulated product: keep the world in the hero and one or two set pieces, then a calm layout with a normal call to action in the first screen. Linear and Antimetal show the restrained route: glass only on the nav and the product window. Regulated products keep honest disclosure (Origin, UGLYCASH).
  - Always: a poster image per video, a solid-colour fallback where blur is unsupported, and a reduced-motion path.

## Flavours

1. **A world behind the product.** One art-directed place (sky, city, landscape) carries the whole page, with frosted UI on top. Sites: origin, air, general-intelligence-company. Tools: image generation or Blender for the plates, video loops, GSAP ScrollTrigger, Lenis, CSS backdrop-filter.
2. **Film that hands over to the product.** Real or generated footage of people and places crossfades into oversized, pale glass UI. Sites: legora, lassie, rox. Tools: Veo or Sora clips, stock video, ffmpeg grade, HTML UI over a gradient scrim.
3. **Rendered glass objects.** The glass is the subject: slabs, ribbons, coins, chrome, built as renders. Sites: legora (slab stack), air (glass ribbon), jeton, metalab. Tools: Blender 5 headless (glass and transmission materials, turntable, transparent PNG or image sequence), canvas scrubbing, three.js for live objects.
4. **The product's own culture as the world.** The page is a believable piece of the product's universe, with glass kept to a few surfaces. Sites: antimetal (research journal), linear (engineering document), to-desktop (a real Mac desktop), flora (node canvas). Tools: HTML, SVG path drawing, scripted demos, mono type, GSAP.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`origin/frames/0002.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) A world behind the product: for a product with no visible body that can
   borrow a place (money, infrastructure, AI); see origin/frames/0002.jpg and air/frames/0020.jpg.
   (b) Film that hands over to the product: when people are the proof (health, support, law, a service);
   see legora/frames/0003.jpg and lassie/frames/0003.jpg. (c) Rendered glass objects: when the name is an
   object or a material (a token, a slab, air); see jeton/frames/0005.jpg and legora/frames/0030.jpg.
   (d) The product's own culture: for a product whose own interface or document is the strongest picture
   (developer and research tools); see antimetal/frames/0012.jpg and linear/frames/0010.jpg. If two fit,
   take the one the product can show most specifically.
2. **Where does the idea come from?** (a) The product's name or an object in it (Air's sky, Jeton's
   disc): when the name has imagery; see air/frames/0002.jpg, jeton/frames/0020.jpg. (b) A place the
   product could live in (General Intelligence Company's New York): when the product works for people
   in a setting you can picture; see general-intelligence-company/frames/0003.jpg. (c) People as proof
   (Rox, Lassie): when the product changes someone's day; see rox/frames/0003.jpg. (d) The product's own
   interface or document: when the product looks good as it is; see linear/frames/0010.jpg. With an
   abstract name and no clear setting, take (d) or (b), not a forced pun.
3. **Mood?** (a) Lit and nocturnal, dark ground, glow as light: for a dark product interface, a product
   that works while people sleep, anything about light; see origin/frames/0030.jpg, giga/frames/0010.jpg.
   (b) Airy and daylit, cream or sky ground: for calm, health, consumer and money products that should
   feel safe; see lassie/frames/0030.jpg, voiceflow/frames/0010.jpg. (c) Both, switching on purpose: only
   when the story is a change of time (day to night, before and after); see superhuman/frames/0003.jpg,
   superhuman/frames/0030.jpg.
4. **How much motion?** (a) Held scenes with a pinned stage, scroll-scrubbed: for a story in steps and an
   ambition setting of Show; see antimetal/frames/0025.jpg and legora/frames/0030.jpg. (b) A living hero
   (typing prompt, drawing line, day-changing sky) and honest scrolling below: the default, and the only
   one for a Quiet page; see origin/frames/0002.jpg, general-intelligence-company/frames/0020.jpg.
   (c) Nearly still, one quiet fade: when the picture is strong enough alone; see craft/frames/0005.jpg.
5. **Which assets?** (a) Footage, photographs or brand art the product already has: use them as the
   world, treated to match. (b) Otherwise generate stills and loops (`board_generate_image`, then video
   if you can make it); see flora/frames/0010.jpg and lassie/frames/0003.jpg. (c) A rendered glass
   object or scene (Blender) when the flavour is (c) and Blender is installed; see air/frames/0010.jpg and
   metalab/frames/0005.jpg. (d) A pixel or illustrated world for a playful product; see
   general-intelligence-company/frames/0030.jpg.
6. **What does the visitor do at the end?** From the brief's main action: (a) book a demo or ask a
   question, for sales-led products, with a modest line like Giga's "Tell us the KPI you want to
   improve"; see giga/frames/0040.jpg. (b) Get the app; see lassie/frames/0050.jpg. (c) Explore the work,
   for a studio; see analogue-agency/frames/0020.jpg.

## Creative plan

**Concept.** Work out what the name is, what object is in it, what place the product would live in, and what its own interface looks like. Write one sentence: "[Product] is [world], and the software is [the thin layer on it]." Jeton: a token, so everything is a disc. Air: air, so one sky. Lassie: a flower, so the map pin is a flower. Origin: horizons, so a landscape per topic.

**The one rule, held to the smallest part.** Pick a rule that can be applied to a nav pill and to a footer: Origin's italic verb plus roman object ("*Own* your wealth"); one landscape per feature; Jeton's single red; Air's one sky from first frame to last. Carry the material to the footer, and bookend (General Intelligence Company returns to the same park at night).

**Set pieces.** Budget 3 to 5 expensive assets, not many small effects: a hero that already does something in the first 5 seconds; one object or world; one held explanatory scene; one shout; one ending echo.

**Storyboard of the scroll.**
- Opening (0 to 8 s): world first, product second. A living hero: typing prompt (Origin), self-drawing line (Giga), sky changing time (General Intelligence Company). Headline quiet, 40 to 70 px.
- Held scenes (the middle): one idea per screen, a pinned stage 150 to 300 vh, each beat changes something visible within about 3 seconds. A list or tab strip drives the stage (Legora's pills, FLORA's words).
- Hand-off: the world gives way to calm ground (Origin's sky fading to near-black, Superhuman turning cream). Keep the type and glass recipe identical.
- Ending: the hero's world returns (echo), a modest ask, a cropped giant wordmark footer.

**Asset list.** Write it before making anything: hero world (loop or still plus poster), 4 to 8 scene plates (one per feature, same palette and light), one hero object if rendered, product UI panels built in HTML with one fictional scenario and specific numbers (Origin's $325,472), type pairing, fallback stills.

## Production

**Worlds and scene plates.** Generate with GPT Image or Nano Banana, or render in Blender. Fix a style sheet first: one time of day, one light direction, one palette of 4 to 5 colours, one lens (about 35 to 50 mm), one amount of grain. Generate the first plate, then use image editing with that plate as reference to make the rest, so the set stays one world. Leave a calm, low-detail zone (usually the lower or left third) for text and the glass panel. Prompt outline: "[place], [time of day], soft [colour] light from [direction], long lens, shallow haze, no people/text/logos, large empty area at [side]". Treat: ffmpeg or Python colour grade to a shared curve, 3 to 5 percent grain, a bottom gradient scrim, then check contrast at the lightest part of the picture, not the average.

**Film and loops.** Veo or Sora for 4 to 8 second loops (drone over a vineyard, a doctor walking away, sky moving). Prompt for slow camera, no cuts, no text, a stable first and last frame. Loop with a crossfade in ffmpeg, export H.264 MP4 plus WebM at 1080p, under 3 MB if possible, muted, with a poster. Motion-blur and soften footage when UI sits on it (Lassie's blurred backdrops under crisp cards).

**Rendered glass (Blender 5, headless).** A slab, ribbon or coin: Principled BSDF with transmission 1, roughness 0.05 to 0.15, IOR 1.45, a thin bevel, a soft HDRI or two area lights (one key, one rim) over a dark or sky ground. Render with Cycles, 1 to 3 s turntable or a 60 to 120 frame camera move, 1920 wide, as PNG sequence with alpha. For three.js export glTF with KHR transmission. Treat: composite over the page ground, add a subtle caustic or bloom in post, keep one hue.

**Product UI.** Build in HTML and CSS, not screenshots. Small, crisp and cropped by the card edge, but make one moment legible (at least 14 px for the text that carries the point). One fictional scenario carried through every demo, with specific numbers.

**The glass recipe.**
```
background: rgba(255,255,255,.12);     /* .10 to .25 over dark or imagery; about .70 on light grounds */
backdrop-filter: blur(16px) saturate(1.2);  /* 12 to 24px */
border: 1px solid rgba(255,255,255,.25);
border-radius: 16px;                   /* 14 to 24px; pick one family per site */
box-shadow: inset 0 1px 0 rgba(255,255,255,.4), 0 8px 30px rgba(0,0,0,.06);
```
Use it on the nav pill, the hero's product card and a few cards that sit over pictures. If nothing interesting is behind it, do not use it.

**Type.** A book serif for display with its italic cut on one human word, a neutral grotesque for explanation, a mono at 10 to 12 px uppercase, letter-spacing .08em, for labels (three voices). Headlines weight 300 to 500, tracking -0.02 to -0.03em, leading 1.05. Palette: interface neutral (near-black #0B0B0E to #0E0F11, or warm #F5EEE5, #FAF7F3), colour from the images, one accent for action only.

**Motion and scroll.** Lenis for inertia. Pinned scenes: a 200 to 400 vh wrapper with a sticky stage, ScrollTrigger scrub 0.5 to 1 mapping progress to index, opacity, translate or SVG dashoffset. Reveals 300 to 800 ms, ease-out, no bounce; text resolves in with blur-to-sharp or a typewriter. Auto-advancing tabs every 3 to 5 s with a thin progress line. Hero shrink: animate inset from 0 to 0 30px and radius to 40px (Lassie, Analogue). Glass nav on scroll shrinks to a pill. Honour prefers-reduced-motion.

**Check.** Contrast on the brightest part of every image; text at least 14 px; mobile layout (stacked scenes, no pinned stage longer than 150 vh, blur reduced to 8 to 12 px); load weight (one hero video, the rest lazy); every held beat visibly changes; typos and broken images; the world still present at the footer.

## Moves

**A living hero** (Origin): the search field types a real question in a loop, or a chat grows. Proves the product in 5 to 7 seconds. Build with a timer array and a 300 ms rise and fade; never submit.

**A sky that keeps time** (General Intelligence Company, Air): the world changes from night to day with a matching live clock. A story with no copy, and the glass inherits the light. Build with 2 or 3 graded versions cross-faded over 20 to 40 s.

**Italic verb, roman object** (Origin): one serif, the first word italic. A voice across 15 sections at no cost. `h2 em {font-style: italic}` and write each headline as a user goal.

**Film hands over to the product** (Legora): footage crossfades into oversized pale glass UI with a typed input and a big "Approve plan" button. Headline stays in HTML over a bottom gradient.

**Stacked architecture** (Legora): a pinned stack of slabs builds layer by layer while a pill list matches. Render the slabs in Blender as a sequence, scrub on a canvas, toggle pills at progress thresholds.

**A chart that draws the argument** (Antimetal, Giga): SVG path with stroke-dashoffset bound to scroll; labels at the end of the range. The problem becomes visible without icons.

**Soft-blur stage, tiny crisp cards** (Lassie): motion-blurred painterly backdrop with a white 16 px card on top. Mood, and the UI is not judged at pixel level.

**One shout in a quiet page** (Air, UGLYCASH): a 240 px condensed manifesto among 16 to 40 px type. Sticky, line-height .85, letter-spacing -0.03em.

**The logo as the system marker** (Lassie, Jeton): one shape reused as map pin, 3D object and wordmark letter, and as the subject of the last photograph.

**Hero shrinks into a card** (Lassie, Analogue): full-bleed video becomes a rounded card as the stage scrolls. Poster first, grid second.

## Pitfalls

- **Blur on everything.** Backdrop-filter on cards over a flat or gradient ground shows nothing and reads as a template.
- **A purple-blue orb instead of a world.** If the backdrop does not come from the name or the place, the glass belongs to nothing.
- **Falling back to a template after the hero.** Legora, Craft, Analogue and Voiceflow open with a world, then drop into three-column icon cards, a stats strip and grey copy. Carry the material through, and end with an echo.
- **Generated assets that give themselves away.** Same smooth, over-glossy surface on every plate; mismatched light direction between scenes; people with off hands; garbled text or logos in the picture; a purple-teal palette; videos that drift or morph in the loop. Fix with a fixed style sheet, reference-image edits, no text in the prompt, a shared grade and grain, and a human check of each frame.
- **Unreadable overlays.** White text on bright sky without a scrim (Analogue, Air at 70 percent white); 12 px glass text (Superhuman).
- **UI so small it is only texture.** 7 to 10 px text (Giga, Voiceflow, Lassie). Make one moment legible.
- **Held sections that feel broken.** 12 to 28 s of pinned scroll or empty sky can look like loading. Change something every 3 seconds.
- **Glass as the subject.** The frosted card is not the point; the place or the working product is.
- **Sloppy finish.** Typos, a broken image, a quote over a logo, a tagline colliding with content.
- **Heavy media.** Several full-screen videos or WebGL walls without posters or fallbacks.

## Look at

- **origin** (Origin): frames 0002 for the sky-to-black hero with the typing field, 0030 onward for a landscape per feature and glass panels with one reused figure.
- **air** (Air): 0002 for the sky with no headline and the glass ribbon, 0020 for the shout, last frames for the meadow ending.
- **general-intelligence-company**: 0003 and 0030 for the day-changing city and the frosted card carrying the pitch; the night return at the end.
- **legora**: 0003 to 0012 for film handing over to oversized glass UI; 0030 for the slab stack.
- **lassie**: 0003 for the blurred film and tiny crisp cards, 0030 for the flower map, the closing poppy field.
- **antimetal** and **jeton**: antimetal 0003 to 0025 for dots organising and a chart drawing with glass used only in the nav; jeton 0005 to 0030 for held coin scenes and one red.
