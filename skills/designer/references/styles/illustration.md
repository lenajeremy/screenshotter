# Illustration

On Mobbin, "Illustration" is not a drawing style. It is a decision about where a brand's personality lives: in a made world that someone painted, drew, rendered or engraved, not in a layout, a gradient or a screenshot. Duna is an oil-painted sunset selling compliance. General Intelligence Company is a pixel-art Central Park selling AI. Titan is banknote engraving selling wealth management. Almost every brand in this style sells something abstract, cold or frightening (compliance, crypto, agents, banking, factory software), and the picture makes it feel safe, warm, funny or physical. The visitor should feel relief first (I expected a dashboard and got a meadow), then company (a cast of characters met them), then trust, because the picture explained the product and did not just decorate it. The sites that fail stop the idea after the hero and fall back to a standard SaaS page.

## When it fits

- **Fits well:** products with a cold or abstract job where warmth is a surprise (Duna, Legend, Anchor, Humble). Consumer brands that already have a mascot or packaging (Headspace, Graza, Slush, Phantom). Tools that want a human voice (Claude, Superr, Amplemarket). Wealth, craft and heritage brands that can borrow a trusted form such as engraving or a notebook (Titan, Superr).
- **Hurts:** a page whose one job is a demo booking or sign-up for a B2B tool, where the visitor wants price, integrations and a form in a minute. Docs and pricing-led sites. Brands with no point of view, because the art will be mood only. Also any brief with no budget for a consistent set of pictures: three styles on one page read as three sources.
- **How far to push:**
  - Studio, consumer or crypto brand: go all the way. A whole world, a cast, a designed ending, 60 to 120 s of scroll.
  - Serious B2B or fintech: the Duna and Retool route. One hero picture, neutral chrome, redrawn product fragments, real product copy in the first screen, a normal button.
  - Always: state what the product is in one line in the first viewport. Claude, Phantom and Duna are criticised for not doing so.

## Flavours

1. **One painted or rendered place.** A single big scene (landscape, park, rocks and mist) used as hero, as a material in cards and pills, and again as the footer. Sites: duna, general-intelligence-company, legend. Tools: image generation or Blender for plates, Python imaging to grade a day/dusk/night set, ffmpeg, GSAP ScrollTrigger.
2. **A cast with one drawing rule.** Characters, stickers or a mascot drawn to one fixed rule (outline weight, fills, fixed palette) and reused in 10 to 15 poses. Sites: slush, headspace, swap, graza, phantom. Tools: Nano Banana or GPT Image with image editing for consistency, SVG, Lottie, Blender for 3D sticker bodies.
3. **A borrowed craft form.** The page is an engraving, a school notebook, a drafting sheet or a lab figure, and everything obeys it. Sites: titan, superr, spade, claude. Tools: image generation plus threshold and stipple treatments in Python, SVG stroke-dashoffset, a mono and serif type system.
4. **The product drawn as an object.** The product's own nouns or act become the picture: bricks, an overgrown numeral, speech as a line. Sites: anchor, tines, wispr-flow, notion. Tools: SVG and CSS, GSAP, textPath, generated flowers or botanical line art for fills.

## Decisions

Make each one yourself, in order, from the brief and the product, and write it with its reason in the
plan's Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`duna/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **What kind of picture should carry the brand?** (a) One big painted or rendered place: for a product
   with a cold or abstract job where warmth is a surprise, and for the serious B2B route with one hero
   picture; see duna/frames/0003.jpg and legend/frames/0003.jpg. (b) A cast of characters or stickers:
   for a consumer brand that already has a mascot or packaging, or a crypto brand that goes all the way;
   see slush/frames/0003.jpg and headspace/frames/0003.jpg. (c) A borrowed craft (engraving, notebook,
   drafting sheet): for wealth, craft and heritage brands that can borrow a trusted form, and tools that
   want a human voice; see titan/frames/0003.jpg and superr/frames/0005.jpg. (d) The product drawn as a
   thing: when the product's own nouns or act can become the picture (bricks, a numeral, speech as a
   line); see anchor/frames/0003.jpg and tines/frames/0003.jpg. If two fit, take the one that explains
   the product, not the one that only decorates it.
2. **Where does the idea come from?** (a) The brand name taken literally: when the name has a picture in
   it; see phantom/frames/0003.jpg (ghost in the headline) and headspace/frames/0003.jpg. (b) What the
   product does, drawn: when its act can be drawn; see wispr-flow/frames/0003.jpg and
   spade/frames/0003.jpg. (c) The customer's own world: when the customers have a world you can picture
   (a school, a notebook); see superr/frames/0005.jpg and humble/frames/0003.jpg. (d) None stands out:
   draft three (name, product act, customer world) with one sample frame each, and take the strongest.
   Whichever, if the idea could sit on a competitor's site, change it.
3. **How warm or technical?** (a) Warm cream, hand-made: for tools that want a human voice, and food or
   craft brands; see claude/frames/0003.jpg and graza/frames/0003.jpg. (b) Saturated colour, loud: for a
   consumer or crypto brand with a cast; see slush/frames/0003.jpg. (c) Hairline, precise, with captions:
   for developer, data and finance tools, with the drafting layer; see retool/frames/0004.jpg and
   spade/frames/0003.jpg. (d) Calm and pastoral: for a cold, regulated job that should feel safe; see
   duna/frames/0003.jpg. Lean warm where the category is cold.
4. **How much motion?** (a) Still, with quiet entrances: the default for a serious B2B or fintech page;
   see duna/frames/0003.jpg. (b) A scene that changes by itself (sky cycling): for a place with a time of
   day, so the first ten seconds have a story without copy; see
   general-intelligence-company/frames/0003.jpg. (c) A drawing that draws itself or objects that drop:
   for line, engraving and craft forms, or the product's nouns as objects; see claude/frames/0003.jpg,
   anchor/frames/0002.jpg. (d) Scroll-driven scenes with a pinned object: when the art explains the
   product in steps, and only as long as each step has something to say; see legend/frames/0010.jpg,
   superr/frames/0010.jpg.
5. **Which assets?** (a) Art from an illustrator or the brand, when the product has it: build the layout
   and extend the set with image editing. (b) A mascot or logo only: generate the world around it with
   `board_generate_image`. (c) Nothing: generate three style sheets (flavours above) with
   `board_generate_image`, pick one, then build the set from it. (d) Real photos or product screens the
   product has: decide where they sit (Headspace puts portraits on flat colour backdrops). For 3D
   stickers, render in Blender when it's installed.
6. **How should it end?** (a) Echo the hero in a new state (night, moon): always, since the footer must
   echo the opening; see general-intelligence-company/frames/0040.jpg. (b) A giant wordmark: after the
   echo, the plainer close; see superr/frames/0070.jpg. (c) A built finale (rising sun, rainbow): after
   the echo, for a consumer brand with a cast; see headspace/frames/0050.jpg.

## Creative plan

Plan on a board before making any picture.

1. **Concept.** Pick the route: the name (Duna, Anchor, Phantom), the product's act (Wispr, Spade, Tines), or the customer's world (Superr, Humble). Then invert the category: warm where it is cold. Write one sentence: "The product is [x], and the page is [the place or object where x lives]." If it could sit on a competitor's site, change it.
2. **The one rule.** Write the drawing rule down, in numbers: Slush is thick outline, extruded slab, a sparkle. Titan is black stipple only. Swap is thick black ink, no colour. Spade is single-weight contour. Add one signature (Humble's orange full stop, Amplemarket's single italic letter) and keep the chrome neutral so the art carries the colour. Every asset, down to icons and the footer, follows it.
3. **Set pieces.** Choose 2 or 3 expensive pictures and one device that returns at least three times (Duna's painting in five places; Tines' 100x at the top and tamed at the end). Everything else is plain.
4. **Storyboard the scroll.**
   - Opening (0 to 5 s): the art leads, headline of 4 to 9 words on clean ground, one pill button, a staggered entrance in the first 1.5 s.
   - Held scenes: 3 to 5 scenes of 3 to 6 s, one sentence each. The art explains the product (Wispr's ribbon, GIC's "Fig. 3").
   - Hand-off: one move that carries the world into the plain content (Duna's fade to white, Cofounder's pixel-noise edge).
   - Honest product moment: redrawn fragments with specific data (Spade's one transaction, Notion's real task titles).
   - Ending: echo the opening in a new state, then a giant wordmark or built finale.
5. **Asset list.** For each scene: the picture, how it is made, size, crops (4 to 6 per painting), loops, a fallback. Add the cast poses, a set of spot icons, the footer art.

## Production

**Hero plates (painting, pixel art, rendered scene).**
- Generate with GPT Image or Nano Banana at 2400 px or wider. Write one style paragraph (medium, palette in hex, light direction, horizon, grain) and paste it unchanged into every prompt. Make the rest of a set by image editing from the first plate you accept, never from fresh prompts.
- Leave a quiet area for the headline, or fade the bottom 25% to the page colour (`linear-gradient(transparent, #fff)`, as in Duna).
- For a changing sky (GIC, Legend), make three graded plates of one scene (day, dusk, night) with image editing or Python colour grading, cross-fade 1.5 s on a timer, and tie a small live clock to the keyframes.
- Pixel art: make at about 240 x 150, upscale with `image-rendering: pixelated`, keep edge noise at the same block size.
- Cut 4 to 6 crops from the plate for cards, pills and the footer.

**Cast and stickers.**
- One style sheet first: outline width, palette, a face rule, a pose list. Then 10 to 15 poses by image editing. Keep a white or black outline baked in; use transparent PNG or trace to SVG.
- 3D stickers (Slush, Phantom): Blender 5 headless, matte clay or soft plastic, roughness 0.5 to 0.7, one soft area light upper left, a fuzzy or fine noise bump, Cycles at 2000 px, transparent PNG, fixed seed, grain in post.
- For motion, build a Lottie of the main character and loop gentle idles; keep the rest static.

**Line, engraving and craft forms.**
- Generate on white, then use Python imaging to threshold, tint or stipple so every image has one density (Titan). Trace to SVG for self-drawing: animate `stroke-dashoffset` over 2 to 3 s, then fill the accent colour.
- Notebook or ledger forms: build the frame in HTML and CSS (labels, tape, rule lines), and put generated art inside it.

**Product as drawing.**
- Redraw UI as 3 to 7 floating fragments on a grey or coloured stage card with 24 px radius. Use the same fake record everywhere (Spade). Make fragments large enough to read: 14 px text minimum.
- Use SVG `textPath` for speech as a line, SVG paths for bricks or objects, and `clip-path` or `background-clip: text` with an image for a letter filled with art (Tines).

**Interface layer.**
- Neutral warm greys or cream, tinted text (never pure black), one accent with a job. Light display weight at 54 to 80 px with tight tracking, a serif or a mono as second voice, 11 to 13 px mono labels. Pill buttons, one primary per section. Chapter grounds change per section; nav theme flips with IntersectionObserver.
- Optional drafting layer: 1 px hairlines, corner brackets, "FIG." captions in 11 px mono caps at 0.08 em.
- Contrast: body text AA or better, even on pale grounds.

**Motion and scroll.**
- Entrance: headline, sub-line, button; `opacity` and `translateY` 12 to 20 px, 400 to 500 ms, `cubic-bezier(0.22,1,0.36,1)`, 100 to 150 ms apart. Then stillness.
- Headings: blur 8px to 0 word by word, 60 to 80 ms stagger. No fade-up on every block.
- Pinned scenes: wrapper 300 to 500 vh, sticky stage, ScrollTrigger `scrub: 1`, Lenis for smoothness, never hijack the wheel. Cross-fade states in about 400 ms. Hold proportional to what changes (one change per 3 to 6 s).
- Auto-advancing tabs: 5 s or more, pause on hover, a pause control.
- Dropped objects: GSAP `from({y:-800, rotate:random})`, stagger 0.12, `power2.out`.
- Marquees: duplicated row, `translateX(-50%)` linear, `mask-image` edge fade, reduced-motion off.

**Check.**
- Is every picture in the same hand? Put them in one contact sheet on a board.
- Can someone say what the product is within the first screen?
- Does the device appear three times after the hero? Does the ending echo the opening?
- Product fragments readable at 390 px width. Posters and reduced-motion fallbacks for every loop. Page weight: WebP, under 300 KB per plate on mobile.
- No broken images, no typos in big type, no blank placeholder states.

## Moves

1. **One painting as a material** (Duna): crops of one picture fill the hero, tiles, pills, menu tint and footer. It makes a brand out of one asset. Build: 4 to 6 `background-position` crops, everything else neutral.
2. **Headline on the fade** (Duna): fade the art into the page colour and set type on the clean part. Legible with no scrim. Build: gradient over the bottom quarter, headline starts at the fade.
3. **A world with a clock** (General Intelligence Company, Legend): sky cycles or the keyword changes the scene and accent. The first ten seconds have a story without copy. Build: three graded plates, 1.5 s cross-fade, a JS clock.
4. **The argument as a figure** (General Intelligence Company): a pinned hairline "Fig. 3" that moves through four captioned states. Build: sticky parent, SVG states driven by scroll progress.
5. **Giant lettered object** (Tines): the claim at 1,000 px filled with art, cropped by the page edge, tamed to one colour at the end. Build: SVG text with `clipPath` and an image pattern.
6. **Product act as a line** (Wispr Flow): real text runs along a curve through a waveform pill. Build: `textPath` with animated `startOffset`.
7. **Product nouns as bricks** (Anchor): product names fall and pile up, and return later as code labels. Build: GSAP drop, hand-set final rotations.
8. **One thick-ink character on a pale tint** (Swap): a black-only drawing used in three places only. Build: SVG on a pale panel with 24 px radius, cropped by the container.
9. **Ghost in the headline** (Phantom, Headspace): the mascot replaces a word. Build: inline SVG at 1.1 em, `vertical-align: -0.1em`, fill `currentColor`.
10. **Personal label as the central object** (Superr): every image carries a plausible user's name, class and roll number. Build: a label component, 2 px border, serif and handwriting.

## Pitfalls

- **Concept stops after the hero.** Notion, Swap and Amplemarket drop their device by the middle. Fix: the device must come back three times, and the footer must echo the opening.
- **Mixed art styles.** Cofounder (pixel plus painterly), Phantom (flat, glass, cartoon), Superr, Headspace. A page of generated images where each section was prompted fresh will look like this. Fix: one style paragraph, image editing for the set, one shared treatment (grain, grade, edge).
- **Mood-only art.** Duna's lower half, Phantom's ribbon. If the picture does not explain anything, the first screen must say what the product is.
- **Stock or borrowed art among custom art** (Spade's photo, Anchor's skyline).
- **Unreadable product fragments.** 8 to 12 px UI is the commonest complaint in the studies. Show fewer, larger pieces.
- **Washed-out or blank states** (Cofounder's empty chat, Humble's grey placeholders).
- **Pinned holds that outlast their content** (Spade 7 to 13 s, Legend 20 s, Superr 12 s) and carousels under 5 s.
- **Pale grey body text on pale grounds**, and headlines over moving footage with no scrim (Graza).
- **Tiny late taglines** behind loud art (Slush).
- **Reads as generated.** The tells: a glowing gradient blob and glass cards behind a dashboard, Lucide icons in circles, an "AI-powered" badge, a three-column "Fast, Secure, Easy" row, identical-faced cartoon people, a fade-up on every block, one purple accent, everything centred. In this style the strongest tell is category-cliche art (padlock, shield, brain, rocket) that could belong to any brand, with unmatched style from section to section, plus telltale generation faults: wrong hands, garbled text inside images, plastic-smooth surfaces. Fix with the written drawing rule, crops, a consistent grade and hand-checked details.
- **Falling back to a template after the hero:** a stats band, three testimonial cards, a pricing teaser and four footer columns. Draw the proof (portraits on colour, drawn polaroids) and design the footer.

## Look at

- **duna**: frames 0003 and 0004 (the painting and the fade under the headline); 0040 onward for the meadow footer and the bench figure. Also page.jpg for how the weak lower half compares.
- **general-intelligence-company**: frames 0003 to 0010 (sky cycling, glass card, clock); frames around 0020 for the "Fig. 3" stages.
- **tines**: frames 0003 to 0006 (the 100x rising) and the last 5 frames (flowers tamed, robots over "Start today").
- **slush**: frames 0003 to 0008 (sliced type, fuzzy tube, stickers on cards) to see a single drawing rule.
- **superr**: frames 0005 to 0012 (notebook, "Dear grownups,") and the final frames for the tone-on-tone wordmark.
- **legend**: frames 0003 to 0010 for the keyword changing the scene, and later frames for the moon logo.
