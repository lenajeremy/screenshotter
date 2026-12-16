# Fun

Fun, in the 15 Mobbin sites studied, is not confetti. It is a decision about what the product is, followed by a decision to make that thing physical, characterful and a little silly. Every site sells something normally cold: AI agents (Cloudstudio, Parker AI), crypto (Slush, MetaMask), a robot (Fauna Robotics), therapy (Maxima Therapy), market research (MindMarket), payments (Cash App Design), data (Navigate). The fun is how the page makes that thing approachable, and it is also how the page explains the offer: Cloudstudio sells AI that works, so the page has a mascot with a job; Clipo sells a canvas, so everything on it has selection handles. The visitor should feel permission first ("this will not be a corporate experience"), then the sense of being met by someone (a character, a cast, a recurring object), then trust, which the page has to earn by saying plainly what it does. Delight comes first and trust follows; a page that only delivers delight is a poster.

## When it fits

It fits products with a category habit to break and a person to win over: consumer apps, creative tools and studios, crypto and fintech aimed at beginners, kids' and family products, food and craft brands, AI tools that need a face, hardware that needs to feel safe (Fauna), services for people who dread the serious version (Maxima, Superr). It fits any brief where the name, the logo or the product's own mechanics already suggest a form: a bee (Busy Bee Honey), slush (Slush), a clip (Clipo), a tag (Navigate).

It hurts where the page's one job is a fast, trusted decision: a B2B tool whose goal is sign-ups, a bank, a clinical or legal product, a store with a cart. Slush and MetaMask already show the cost: a toy tone and little proof on a product that holds money. For those cases push it a notch or two: keep the palette, the type and one small character or device, keep the layout calm and conventional, and put proof (prices, numbers, logos, security facts) in a plain, quiet area. For a studio, a consumer brand or a launch page, push it fully. Choose a loud version only if the visitor will give the page 10 seconds; choose a quiet version (Superr, Fauna, Unseen Studio, Cash App Design, Dropbox Brand Guidelines) when they will not.

## Flavours

**1. Character-led.** A recurring creature or cast carries the pitch, speaks in its own voice and does a job. Sites: Cloudstudio (cloudstudio), Parker AI (parker-ai), Clipo (clipo). Tools: SVG or Lottie character with pupil tracking, GSAP, image generation for a consistent cast, Lottie, a real chat endpoint if the mascot talks.

**2. Sticker and toy world.** Flat, thick-outlined or clay objects on bold colour fields, one rule for every object. Sites: Slush (slush), MetaMask (meta-mask), Raw Materials (raw-materials). Tools: Blender renders with transparent PNG or WebP, GPT Image or Nano Banana for a sticker cast, SVG, CSS grids, GSAP.

**3. Storybook and picture-book world.** Painted or illustrated scenes the visitor scrolls through, one accent colour per scene. Sites: Superr (superr), Maxima Therapy (maxima-therapy), Busy Bee Honey (busy-bee-honey), MindMarket (mind-market). Tools: image generation with editing for a consistent series, ffmpeg grain and grade, pinned GSAP scenes, optional Veo or Sora for one film.

**4. Shape kit and type play.** Almost no illustration: a proprietary kit of flat shapes, a tag, a grid, or the headline itself is the toy. Sites: Fauna Robotics (fauna-robotics), Navigate (navigate), Dropbox Brand Guidelines (dropbox-brand-guidelines), Cash App Design (cash-app-design). Tools: SVG, CSS clip-path, GSAP ScrollTrigger, Lenis; for Cash App-style work, many Blender renders.

A fifth, rarer mix is a whole rendered world you move through (Unseen Studio, unseen-studio): three.js with a pre-rendered still and a ripple shader. It needs the most budget and suits studios only.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`cloudstudio/frames/0012.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which flavour?** (a) Character-led: for AI tools that need a face, and products whose job a mascot
   can act out (agents are workers); see cloudstudio/frames/0012.jpg. (b) Sticker and toy world: for
   consumer apps and for crypto and fintech aimed at beginners, when one rule can draw every object; see
   slush/frames/0003.jpg. (c) Storybook: for kids' and family products, food and craft brands, and
   services for people who dread the serious version; see superr/frames/0006.jpg. (d) Shape kit: for
   hardware that needs to feel safe, data tools, and any page that needs the quiet version; see
   fauna-robotics/frames/0010.jpg. For a page whose job is a fast, trusted decision, take (d) or one
   small character in a calm layout.
2. **Where does the idea come from?** Work out what the product is, whether the name or logo suggests an
   object, and what the category's cold habit is. (a) The name or mark, when it already is an object (a
   bee, a tag); see busy-bee-honey/frames/0004.jpg (Busy Bee) and navigate/frames/0010.jpg (Navigate).
   (b) The product's own mechanics, when how it works can be the toy (a canvas, so everything has
   selection handles); see clipo/frames/0008.jpg (Clipo). (c) The tagline as geometry, when the line can
   become the layout; see maxima-therapy/frames/0006.jpg (Maxima). (d) A metaphor for the customer's
   problem, when the product is abstract and a picture of the problem explains it; see
   parker-ai/frames/0020.jpg (Parker). Keep the one you can explain as "this is how the product works".
3. **How loud?** (a) Quiet world: when the visitor will not give the page 10 seconds; see
   unseen-studio/frames/0020.jpg. (b) Medium, calm page with one loud thing: the default, and the
   furthest a bank, a clinical product or a B2B sign-up page should go; see
   fauna-robotics/frames/0020.jpg. (c) Loud, a colour change every few seconds: for a studio, a consumer
   brand or a launch, when the visitor will give it 10 seconds; see parker-ai/frames/0030.jpg. (d) Full
   gate and mascot: only for a studio or a launch, with the gate under 4 s and a visible skip; see
   cloudstudio/frames/0004.jpg.
4. **How much motion?** (a) Held illustrations with little motion: for storybook scenes and quiet pages;
   see superr/frames/0025.jpg. (b) Pinned scroll scenes: the default, each 3 to 6 s of scroll; see
   maxima-therapy/frames/0030.jpg. (c) A scroll-scrubbed film: when the idea lives in one film (a
   character film like Navigate's), kept well short of Navigate's 90 s; see navigate/frames/0040.jpg.
   (d) Interactive toys (physics, cursor eyes): for a character-led page, one toy only; see
   cloudstudio/frames/0040.jpg and clipo/frames/0070.jpg.
5. **Which assets?** Check what exists before planning. (a) A logo and nothing else: generate the cast
   and kit (`board_generate_image`, every piece from one reference). (b) Photos or product shots: use
   them, raw and honest if the product is physical (Fauna's raw footage, fauna-robotics/frames/0030.jpg)
   or graded as one set (Cash App's graded photography, cash-app-design/frames/0010.jpg). (c) An
   illustrator or existing characters: use them, and extend with image editing. (d) Budget for one film,
   when you can make video: spend it where the idea lives; see busy-bee-honey/frames/0030.jpg.
6. **What does the visitor do?** Take the single action from the brief (buy, install, book, hire), then
   decide how it sits in the fun: (a) A CTA inside the headline, for an app to get; see
   slush/frames/0010.jpg. (b) A poster price, for a product with one price; see clipo/frames/0080.jpg.
   (c) "Hire Parker Today", when the mascot is the worker being hired; see parker-ai/frames/0090.jpg.
   (d) One quiet button after a quiet page, for a quiet flavour or a shop; see
   busy-bee-honey/frames/0020.jpg.

## Creative plan

Plan before making anything. Write the plan as a short document on the board, then build.

**Concept.** Start from the product, not from a layout. Write the product in one sentence, then list what it is physically: parts, names, tools, places, a mascot, a verb. Pick the thing that makes the cold category warm. Agents are workers (Cloudstudio). Money is slush (Slush). A notebook is a school exercise book with a child's name on it (Superr). A robot is a kit of parts (Fauna). A tool is a canvas (Clipo). Test it: if the fun cannot be explained as "this is how the product works", it is decoration, so drop it.

**The one rule.** State one device and hold it down to the smallest part: Parker's 2 px outline with a hard 4 px shadow on the nav pill, cards, tabs, toggles and CTA; Navigate's arrow tag on the nav, buttons, chips and footer; Slush's one colour, one sticker, one pill per card; Maxima's tilt. Write the rule as a recipe (border, shadow, radius, angle, colour list) before designing a section.

**Set pieces.** Choose two or three moments where the budget goes: a character, a rendered object, a film, a pinned scene, a toy the visitor can use. Everything else stays quiet. Keep one calm area (a plain FAQ, a plain footer, plain proof) so the loud parts read as loud.

**Storyboard of the scroll.**
- Opening (0 to 4 s): a short staged moment, under 4 s, with a visible skip. Not Cloudstudio's 11 s gate. The headline is six words or fewer and one plain sentence under it says what the product does.
- Held scenes: each 3 to 6 s of scroll, one idea, one headline, one colour. A colour code means something (a step, a plan, a chapter, a life stage).
- Hand-off: a physical change between scenes: a sheet sliding over, a hard colour edge, a stripe curtain, a wipe. No fade-ups.
- Proof: calm, plain, readable: price, numbers, logos, security facts, an honest admission or two.
- Ending: a finish, not a trail-off: a giant wordmark, a closing composition of the kit (Fauna's re-assembling figures), a poster price or one CTA. Unseen and Maxima end thin; do not.

**Asset list.** Write it out: the character or cast (how many poses), the sticker or shape kit (8 to 12 pieces), 3D objects, scene illustrations, a film or loops, textures, icons, fonts, copy in the product's voice. Mark each as render, generate, film, stock or draw. Plan a mobile and a reduced-motion version now.

## Production

**The kit first.** Make the system before any screen: palette, outline rule, shadow rule, character sheet, shape kit. Show it on the board, then build.

**Palette and ground.** Use a warm paper ground (cream, peach, blush, beige, as in Superr, MetaMask, Fauna, Parker) with flat saturated fills. Five or six colours with meanings, no gradients except inside artwork. Black for outlines, pills and one table. Choose a warm off-white such as #F4EDE0 and keep text at 4.5:1 contrast or better.

**Characters and sticker casts (GPT Image, Nano Banana).** Write a character sheet prompt first: shape, face, colours, outline weight, "flat vector sticker, thick black outline, white die-cut edge, no gradient". Generate the front view, then use image editing with that image as reference for each pose and object, one at a time, never a fresh prompt per asset. Make 10 to 16 pieces. Treat them: pull to the exact palette with Python imaging (quantise to your 5 or 6 colours), cut out on transparent, add the white stroke and a 4 px drop shadow in code, export WebP. Or trace the best ones into SVG so the line weight is exact.

**3D objects (Blender 5 headless).** For a clay or toy object (MetaMask, Slush): matte clay material, roughness 0.6 to 0.8, one soft key light top-left, a large fill, no HDR chrome, a slight bevel on every edge. Keep the camera at one angle and one focal length across the set. Render transparent PNG or WebP at 2x, or a 120-frame turntable to WebM alpha. For a Slush-style fuzzy tube, use a particle hair or a displacement texture and render stills. Export glTF only if the visitor will turn it in three.js.

**Storybook scenes (GPT Image, Nano Banana).** One style prompt, pasted into every call: medium (gouache, riso, children's book), palette hexes, light, texture, framing, "no text". Generate one hero scene, then use it as the reference for the rest. Give each scene one accent colour. Apply grain with ffmpeg or Python imaging (4 to 8 percent), and a shared colour grade, so a set from different calls reads as one. Check hands, faces and any lettering.

**Film (Veo, Sora, stock).** Spend on one film where the idea lives (Busy Bee follows a bottle to the field). Generate 4 to 8 s clips from still reference frames, grade them together, loop short ones, export H.264 and WebM, 720p to 1080p, muted, with pause and mute controls. For a character film like Navigate's, render a sequence and scrub it on a canvas.

**Real media.** If the product is physical, show it honestly (Fauna: raw footage, "8x" chips, ungraded). Do not generate people.

**Interface layer.** One display face at clamp(80px, 11vw, 160px), line-height 0.9, tracking -0.03 to -0.05em, in a condensed, extended or heavy grotesque, or a wobbly serif; one body grotesque at 16 to 18 px; a mono, script or serif for labels. Pill buttons (999px) or the recipe's own shape. Cards 24 px radius, one flat fill. Quiet text never below 14 px. Bracket or caret labels, "( CHOOSE )", "[ ]", for small type. Sections are sheets: sticky, border-radius 40px 40px 0 0, sliding over the last one, the previous scaled to 0.96 and darkened slightly.

**Motion and scroll.** GSAP with ScrollTrigger, Lenis for smoothing. Pin scenes with scrub: 300 to 400vh wrapper, sticky 100vh stage, index from progress. Scenes last 3 to 6 s of reading time. Entrances are assemblies and wipes, 0.6 to 1.5 s: slices dropping in with a spring (Slush), clip-path polygon (MetaMask, Maxima), stripes rising (Busy Bee), pixel dissolve (Parker). Text arrives with a point: typed at about 80 ms a character with a blinking underscore, masked line reveals, word-by-word grey-to-solid. Stickers and cards get a small overshoot (back.out(1.7)). Add one ambient loop (a flying bee, a breathing sphere, a drifting cloud) and a marquee at 30 to 40 s per cycle. Respond to the pointer in one place only: pupils following by a few pixels, or a lerped chip.

**What to check.** Screenshot every scene at 1440 and 390 wide. Read the first screen cold: does it say what the product does in one sentence? Check that no mascot covers text, no label is under 14 px, contrast holds on coloured grounds, a fast scroll never lands on a blank screen, and prefers-reduced-motion gives static scenes. Compare character and kit pieces side by side for outline weight, palette and light. Check the page weight; video and WebGL need a poster and a lazy load. Test in Safari.

## Moves

- **A character that is the product** (Cloudstudio, Parker AI): it explains an agent without text and gives the page a voice. Build an SVG body with pupils tracked to the pointer, a bubble queue, one fixed element moved per section, a click that opens a real chat or a hire flow.
- **A gate that picks the palette** (Cloudstudio): interaction before content builds investment. A CSS variable per option, an iris clip-path, a visible skip, under 4 s.
- **One colour, one sticker, one pill per card** (Slush): scannable and consistent. A 3-column grid, flat fill, huge caps top-left, black pill, sticker bottom-right, all drawn to one outline rule.
- **The action inside the headline** (Slush): the CTA is read, not hunted. An inline-block QR code or button at cap height inside the h1.
- **Personal label on the product** (Superr): the product becomes "yours" and does the testimonial's work. A label component with a handwritten name, class and number, rotated with the object.
- **Staircase headline and colour-per-chapter rail** (Raw Materials): a sentence becomes layout, a rail becomes navigation. Block per line with growing margin-left between hairlines; a sticky rail with animated flex-grow.
- **A proprietary shape kit** (Fauna Robotics): identifies the page without a logo. 8 to 10 SVG primitives in six colours used at 24 px, at 300 px and in a closing composition that rearranges itself.
- **Metaphor as diagram** (Parker AI): a feature understood at a glance. One layered SVG, state swapped at fixed scroll marks, sticker labels.
- **Make the tagline the layout** (Maxima Therapy): the form proves the words. Four fixed rotations (-6, -3, 4, 8 degrees), slanted clip-path edges, a triangle wipe, a theme token per life stage.
- **Product in front of a giant headline** (Busy Bee Honey): depth with no shadow. Headline at z-index 1, transparent cut-out at 2, a stripe curtain to open.
- **Zoom-through** (Cash App Design): continuity between tiles. Scroll progress to scale plus a growing rounded clip-path, expo-out.

## Pitfalls

- **Fun without an idea.** Emoji, bounce animations, confetti and pastel blobs are what an agent adds first, and none of the 15 sites does. If you cannot say how it explains the product, cut it.
- **A template after the hero.** A rich first screen followed by a three-card icon row, a logo cloud, star testimonials and a four-column footer. MindMarket's middle and Fauna's feature grid are the weak parts of otherwise strong pages. Reinvent the FAQ, the testimonials, the pricing and the footer with the rule (Navigate's chat FAQ, Clipo's price poster, Superr's drawn testimonials).
- **The generated look.** Purple-blue glow, a 3D orb, Inter, fade-ups, one accent colour. Also inconsistent assets: characters whose outline weight, eye style or proportions drift, mixed illustration styles (MindMarket's generated photos next to cartoons, Superr's flatter closing mosaic), gibberish text inside images, extra fingers, plastic skin, glossy AI shine on what should be matte. Generate every asset from a reference, quantise to the palette, add the same grain, and look at the set side by side.
- **Colour without a code.** Many colours that mean nothing read as unrelated posters. Tie each to a step, plan or chapter.
- **Too many toys.** Cloudstudio's gate, mascot, bubbles, timer, game, chat and physics compete. Pick one lead idea.
- **Hiding the offer.** Slush's tagline is small and late, Parker's first screen says nothing, Clipo's headline is cryptic. Put one plain sentence early.
- **Tiny, pale text.** Every study found 9 to 12 px labels and low contrast on colour. Keep 14 px or more.
- **Long holds and dead scroll.** Superr's 12 s hero pin, Navigate's 90 s film. Cap holds at 6 s of scroll.
- **Type effects that hurt reading**, overlap that hides content, trust missing where money or data is involved, and a closing that peters out.
- **Copying the surface without the budget.** The tube, avatars, film and painted scenes are assets; without them the same layout is a template.

## Look at

- **cloudstudio:** the gate and iris wipe (frames 0003 to 0012), the mascot in the following section, the physics tags near the end of the toolkit. Note how many corner widgets compete.
- **slush:** the slice-assembled headline (0002 to 0005), then the sticker-and-colour card grid. One rule on every card.
- **superr:** the "Dear grownups," opening, the notebook covers, the painted scene pin (0015 to 0030), and the plain FAQ as the calm area.
- **parker-ai:** the boot sequence (0001 to 0008), colour changes every 6 to 8 s, the brain diagram, the outline-and-shadow recipe on every component.
- **busy-bee-honey:** the stripe curtain (0003 to 0007) and the bottle in front of the headline; one headline and one button per section.
- **fauna-robotics:** the cream ground, the shape kit, the horizontal band and the re-assembling figures at the end (last 10 frames).
