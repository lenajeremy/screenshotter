# Colorful

Colorful does not mean a lot of colour. It means colour that has a job. In the best sites here (Clay, Parker AI, Slush, Daylight, Raw Materials, Shopify Editions) a colour tells you which chapter you are in, which product pillar, which step, which plan. One saturated field per chapter, a hard change at each boundary, and a warm neutral ground between so the colour keeps its force. Colour is always paired with a drawn or rendered world (a clay marble run, a moustached strategist, a foam tube, a day from dusk to dusk), because almost every one of these brands sells something normally grey: data tooling, security, crypto, solar, market research. The world says "this is not the cold version". The visitor should feel permission (it is allowed to be friendly), memory (they could name the page with the logo hidden) and orientation (they always know which part of the story they are in).

## When it fits

It fits products that are abstract, serious or crowded: crypto wallets (CTRL, Slush), B2B data and automation (Clay, Tines), wellbeing (Headspace), fintech (Fluz), consumer apps with a character (Duolingo), small brands with a strong name (Touchy Coffee, Impossible Foods), studios (Raw Materials), release pages (Shopify Editions). It fits best when the name or the product's own artefact gives you a single image.

It hurts where the visitor must do careful work or verify trust fast: a B2B sign-up page with a short form, a bank, a clinic, legal or security-audit pages. There, push it one notch down: keep the neutral ground, use colour for the pillars and one object, and put a plain, honest proof block next to it (Slush, CTRL and MetaMask are criticised for toy tone with no security evidence; Headspace shows named clinicians with licences). For a sign-up-led page, keep the first screen readable: a real headline, one action, and no more than one opening beat that runs once. A hero with no message (Touchy, Parker) only works when the brand name is the idea.

Pushing hard (a world, five to eight hues, pinned scenes) suits consumer brands, launches and studios. Pushing softly (one hot colour, one recurring object, photography graded to match, as in Daylight and Windsurf) suits energy, developer and finance products.

## Flavours

**1. Toy world (rendered or drawn cast).** A recurring set of objects or characters made to one rule, standing on neutral ground. Samples: clay, slush, fluz. Tools: Blender 5 headless (matte or foam material, transparent PNG, loops), GPT Image or Nano Banana with image editing for a consistent set, GSAP, ffmpeg.

**2. Sticker and hard-edge print.** Flat fills, a thick near-black outline, a hard offset shadow, mascots and torn paper. Samples: parker-ai, ctrl, duolingo, passionfroot. Tools: SVG, CSS (one component recipe), Lottie, image generation for illustration, ScrollTrigger.

**3. Chapters as colour fields.** The page is a deck or an edition: full-bleed flat colour per chapter, a rail, empty title cards, giant type. Samples: raw-materials, shopify-editions, impossible-foods, touchy-coffee. Tools: HTML, CSS tokens, GSAP, Lenis, IntersectionObserver, a licensed or free condensed and mono face pairing.

**4. Colour as the product's own format.** The page is written in the interface or artefact of the product, and its categories become the palette. Samples: extra, ditto, daylight. Tools: HTML/CSS mock UI, GSAP ScrollTrigger pins, stock or generated photography with one grade (ffmpeg, Python imaging), SVG chart drawing.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`clay/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which kind of Colorful?** (a) Toy world: for a product that is normally grey (data tooling, crypto,
   fintech) and that a recurring cast can make friendly; see clay/frames/0003.jpg and
   slush/frames/0003.jpg. (b) Sticker and hard edge: for consumer apps and wallets with a character or a
   mascot; see parker-ai/frames/0012.jpg and ctrl/frames/0027.jpg. (c) Chapters as colour: for studios,
   release pages and small brands with a strong name, where the page can be a deck or an edition; see
   raw-materials/frames/0008.jpg and touchy-coffee/frames/0003.jpg. (d) Product's own format: when the
   product's interface or artefact can carry the pitch, and for energy, developer and finance products
   that want colour pushed softly; see extra/frames/0015.jpg and daylight/frames/0040.jpg.
2. **Where does the idea come from?** Work out what the name literally means and what the product does
   in one verb, then take: (a) The name, when it names a material or a thing; see clay/frames/0003.jpg,
   touchy-coffee/frames/0003.jpg. (b) A character or person, when the product acts like someone (a
   strategist, a tutor); see parker-ai/frames/0003.jpg, duolingo/frames/0003.jpg. (c) The product's
   artefact, when the product lives in a format the visitor knows (an email); see extra/frames/0015.jpg,
   ditto/frames/0010.jpg. (d) A story of time, when the product follows the hours or the weather (a day
   from dusk to dusk); see daylight/frames/0003.jpg, daylight/frames/0040.jpg. Keep the one that joins
   the name and the verb in one image.
3. **How loud?** (a) Calm, one hot colour: for energy, developer and finance products; see
   windsurf/frames/0003.jpg, daylight/frames/0003.jpg. (b) Medium, five hues on a neutral ground: the
   default, one hue per pillar, step or chapter; see clay/frames/0030.jpg, ctrl/frames/0010.jpg.
   (c) Loud, a new full-bleed colour every few seconds: for consumer brands, launches and studios; see
   raw-materials/frames/0030.jpg, parker-ai/frames/0012.jpg. For a bank, a clinic, or a legal or
   security page, go one notch down and put a plain, honest proof block next to the colour.
4. **How much motion?** (a) Almost none, colour and art carry it: when the art is strong, and for a
   sign-up-led page; see fluz/frames/0003.jpg, craft/frames/0003.jpg. (b) A few set pieces such as an
   opening beat and one pinned scene: the default; see ctrl/frames/0010.jpg. (c) A film-like scroll: for
   launches and release pages, and only when each step adds information; see
   shopify-editions/frames/0003.jpg, extra/frames/0008.jpg.
5. **Which assets?** (a) Real photos or product shots the product already has: use them, with one grade
   across all; see daylight/frames/0003.jpg, headspace/frames/0003.jpg. (b) A mascot or illustrations:
   build the drawing rule around them; see passionfroot/frames/0003.jpg. (c) Nothing yet, so generate a
   cast as one batch (`board_generate_image`, or Blender when it's installed for 3D); see
   clay/frames/0003.jpg for 3D, ctrl/frames/0027.jpg for flat objects.
6. **How should it end?** (a) A giant cropped wordmark: when the name carries the brand, with an object
   overlapping it; see fluz/frames/0060.jpg, impossible-foods/frames/0060.jpg. (b) A scene that bookends
   the hero: the default, when the hero is a world; see clay/frames/0064.jpg, headspace/frames/0053.jpg.
   (c) The first headline repeated: when the headline is short and holds the action; see
   ctrl/frames/0062.jpg.

## Creative plan

Plan before touching a tool.

**Concept.** Take the name and the product's one verb and find one image that joins them. Clay: name, so clay. Daylight: a day. Extra: the page is an email. Write it as one sentence: "Every image is X, and the page is Y." If you cannot, keep looking.

**The one rule, held to the smallest part.** Choose a drawing or rendering rule (matte clay with grain; 2 px black outline plus 4 px hard shadow; foam-skinned objects with a slab side) and a component recipe (Parker's outline, CTRL's `--line: 2px solid #0a0a0a`, Duolingo's 4 px darker bottom edge). Everything obeys it: buttons, tags, cursors, the 404, the footer.

**Palette with jobs.** A warm neutral ground (cream or off-white), black ink, one thread colour that returns everywhere (Clay's lime button, Windsurf's mint), and four to seven saturated hues, each assigned to a pillar, step or chapter. Write the table: colour, meaning, where it appears. Decide the single deliberate break (Daylight's storm chapter, Passionfroot's one dark section, Impossible's turquoise).

**Set pieces.** Pick three to five, no more: an opening beat that runs once, one pinned scene, one sticky stack of pillars, one dark turn, one ending. Each pillar gets a different structure, not a different tint (Passionfroot and Duolingo repeat one layout and are marked down).

**Scroll storyboard.** Opening (0 to 5 s): the world and a two-to-five word headline, one action. Held scenes: one idea per scene, 3 to 6 seconds of scroll each, long pins only when each step adds information. Hand-off: a hard colour edge or a rounded sheet sliding over, never a cross-fade through two colours. Dark turn at the problem. Proof: a specific block (a real number, an honest comparison table, named people). Ending: bookend the hero.

**Asset list.** For each scene: asset, kind (3D render, illustration, photo, UI mock, text), tool, size, and which palette colour it sits on. Mark the cast (10 to 15 pieces) as one batch to generate together.

## Production

**Prepare the kit first.** Tokens per section: `--bg`, `--ink`, `--accent`, `--tint` set by `data-chapter`. Type: three voices only (a display face, a plain text face, a mono for labels and buttons). Test one card, one button and one sticker in the rule before making more.

**3D cast (Blender 5, headless).** One Python script builds the scene; the objects change, the setup never does. Matte clay or foam: roughness 0.7 to 0.9, a noise bump, soft area light from upper left, ambient occlusion, a bevel of 2 to 4 percent on every edge. Render with transparent film at 2x (for example 1600 px), Cycles at low samples with denoise. Add grain in post (Python imaging or ffmpeg `noise`). Export stills as WebP with alpha, and 5 to 8 s loops (ffmpeg, H.264 and WebM) shown in a 28 px radius `overflow: hidden` box (Clay). For an object the visitor plays with, export glTF and load it in three.js with a matcap or the same roughness; keep it under 1.5 MB.

**Generated cast (GPT Image, Nano Banana).** Write one style paragraph and paste it into every prompt: material, outline weight, palette hex values, light direction, "plain background". Generate one hero object, then use image editing with it as reference for the rest (Slush's rocket, coin and wallet). Ask for flat colour backgrounds, cut out (Python imaging, or generate on pure green and key), then recolour with palette tokens. Check all pieces side by side before use.

**Photography.** Shoot or choose stock with the palette in mind: portraits on flat saturated backdrops (Headspace), greyscale with a multiplied gradient (Passionfroot), or one colour grade across all frames (Daylight, ffmpeg `colorbalance` or a LUT). Never mix grades.

**Hard-edge illustration.** Draw in SVG: stroke 2 px (scaled), flat fills from tokens, a hard offset shadow. Animate small things with Lottie or GSAP (a wave, a blink, a bounce with a small overshoot).

**Product UI.** Build mocks in HTML with believable data (Clay's T1/T2 accounts, Fluz's "Uber 8%, Delta 7%, IKEA 4%"). Crop them on a colour mat or a tile, with one object crossing the edge.

**Interface layer.** Pill buttons (or a hard-edge key if the world is hard-edge), one frosted pill nav at most, tabs carrying the chapter colours, plain FAQ as a quiet zone after the colour. Text on colour: near-black on pastels, white only on deep hues. Keep the main claim large (60 px and up) and small text a clear second layer, at least 14 px.

**Motion and scroll.** GSAP with ScrollTrigger and Lenis. Opening beat 0.8 to 1.5 s, stepped or staggered (Touchy's logo in 1.2 s, Slush's slices in 1.5 s). Pinned scenes: container 300 to 400vh, sticky 100vh child, step index from progress, 0.5 s crossfade between layers. Sticky stack: `position: sticky; top: 60px`, 28 to 40 px top radius. Colour wipe: set the body or nav variable from an IntersectionObserver with a 300 ms transition, or use hard edges. Easing: ease-out with a small overshoot on pops, linear on marquees (30 to 60 px/s), stepped on typing (about 80 ms a character). Carousels dwell at least 5 s. Respect `prefers-reduced-motion`.

**Check.** Every colour has a name and a job. Screenshot at 1440 and 390 px on the design board and look for contrast under 4.5:1 on body text. Count the scenes that are not a white card on a tint. Hide the logo and see if the page is still nameable. Read the page with the cast removed: is the middle still a template?

## Moves

**The name as a material** (Clay): every image is rendered in the substance the name suggests, one kit of light, grain and bevel. It works because each image carries the brand signature. Build: one Blender script for all assets, loops in rounded video boxes.

**One colour per pillar** (Clay, Ditto, Headspace): card tint, label pill, second headline line, button and toy share one hue; the ground stays neutral. Build: per-card CSS variables.

**A colour code that returns** (Parker AI, Ditto): the colours of steps reappear as plan tiers and toggles. Build: five tokens reused in tabs, panels and pricing, with labels beside them.

**Splash that becomes the page's object** (Daylight): a full-screen orange plate shrinks to a rectangle that returns as wallpaper, icon, chart line. Build: fixed element animated to a grid cell in about 600 ms, then reused as a CSS class.

**The pitch in the product's own format** (Extra, Ditto): the hero film shrinks into an "ATTACHED" thumbnail, and the pitch is typed with strike-throughs. Build: a compose-window mock, per-character spans bound to scroll progress.

**Action inside the headline** (CTRL, Slush): a logo tile or QR code sits where a word would be. Build: inline-block, `height: .85em`, `vertical-align: middle`.

**Sticker cast with one drawing rule** (Slush, CTRL, Passionfroot): ten to fifteen pieces pinned to corners of type and cards. Build: generate as one set, export transparent, position with absolute offsets that ignore clipping.

**Chapter rail and empty title cards** (Raw Materials): coloured pills stretch to show where you are; each chapter opens on a nearly empty card with a number and a 200 px word. Build: sticky flex column, `flex-grow` on the active pill.

**A single dark turn** (Daylight, Passionfroot): near-black for the problem, light for the answer. Build: scroll-linked background colour on a sticky section.

**Giant cropped wordmark footer** (Fluz, Impossible Foods, Ditto): 25vw and larger, `line-height: .8`, `overflow: hidden`, an object overlapping.

## Pitfalls

- **A rainbow with no logic.** If a colour cannot be named ("this is the research step"), it is noise. Windsurf changes ten backgrounds in 70 seconds with no hierarchy.
- **A gradient glow as the colour.** The generic version is a purple-to-blue gradient behind a dashboard. Most of these sites use flat fills.
- **The idea stops after the hero.** Craft's collage, Tines' flowers and Fluz's objects all disappear into white cards. If the middle is a stack of cards on tints, it reads as generated.
- **Same structure, different tint.** Passionfroot's bento and Duolingo's four product blocks repeat one layout.
- **Mixed art.** Airbrush, glossy 3D, composited photos and flat UI in one page (Fluz, MindMarket). Pick one rule.
- **Generated assets give themselves away** by wrong hands and text, soft shapes that differ between pieces, a different light direction per image, glossy plastic where the kit is matte, and faces on stock-like people. Generate sets from one reference, check them side by side, correct light and colour in post, and remove any text inside the image.
- **Low-contrast text on colour.** Lilac on cobalt, red on oxblood, white on lime. Make it large, dark, or put it on a darker tile.
- **Cross-fades through two colours** go muddy. Use a hard edge or a sheet sliding over.
- **Pins too long or carousels too fast.** Parker's 40-second pins and 2 to 3 second carousels both fail.
- **Toy tone with no proof**, in money and health products.
- **Cute for its own sake**: stickers unrelated to the product, and unproofed slang.
- **Default tells**: Inter, centred hero with two buttons, Lucide icons in rounded squares, a three-card grid, a stats strip, fade-up on everything.

## Look at

- **clay** (clay/frames): 0003 hero and its toy scene; 0030 to 0040 the four pillar cards in four tints; 0064 the footer over the candy-ball pit.
- **parker-ai** (parker-ai/frames): 0003 the Mac hero; 0012 the purple torn-strip headline; 0030 stacked tabs; 0050 the green maze toggle.
- **slush** (slush/frames): 0003 the sliced headline over the tube; 0012 the QR code inside the headline; 0033 the GET SLUSH marquee.
- **daylight** (daylight/frames): 0001 the splash; 0003 the hero; 0040 the dark storm chapter.
- **raw-materials** (raw-materials/frames): 0008 the empty chapter card; 0030 manifesto on orange; the left rail throughout.
- **extra** (extra/frames): 0008 the film shrinking into an attachment; 0015 the typed pitch in the compose window.
