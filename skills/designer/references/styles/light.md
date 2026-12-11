# Light

Light is not a colour setting. In the strong pages it is a quiet surface (cream paper, warm ink, hairlines) that something else is allowed to colour: a painting (Duna), still-life photographs (Sana, Acctual), a film (Legora), pink-cast fashion shots (Klarna), a pixel meadow (Cofounder), a defocused glass render (IntegratedBio). The job is to take a product that is heavy, risky or abstract (compliance, law, money, health, enterprise AI) and make it feel calm, human and owned, by giving it one image world that nobody could guess from the category. The visitor should feel relief first, then that a person with taste edited this, then that the product has weight and a place. Light is not minimal: Stripe is dense, Acctual's photographs are huge. And it is rarely light all the way down; 12 of 19 studied pages include one dark chapter that lands harder because the rest is light.

## When it fits

- **Fits well:** categories that default to navy, glow and padlocks (fintech, legal, compliance, health, telehealth, HR, enterprise AI, telecom). Consumer products that want to feel kind (Popcorn, Hims, Cosmos). Tools whose output is an object you can photograph or draw (Acctual's invoice, Portrait's profile).
- **Needs care:** a page whose one job is a B2B sign-up or demo. Push the image world only into the hero, one held scene and the footer; keep the middle plain and fast (Ease, Spade). Keep the CTA a plain near-black pill.
- **Hurts:** developer tools whose audience expects dark and dense; products with no honest image world to offer (do not invent a mascot to fill the gap); very image-heavy pages for slow phones. Budget the weight: one hero asset, three or four reuses of it.
- **How far to push:** brand with a name or story you can use (Duna, Cofounder, Spade): go all the way, one world to the footer. Serious buyer, short attention (Legora, Sequence): one set piece plus calm UI. Cold category with no budget for assets: a serif, hairlines and warm paper with one rendered object (Popcorn's six sections) beats a thin attempt at a painting.

## Flavours

1. **Painted or drawn world.** An illustration style unrelated to the category, cut into crops and reused. Sites: duna, cofounder, swap (amplemarket for hand-drawn characters). Tools: Nano Banana or GPT Image for the master plus editing for a consistent set, Python imaging for crops and grain, CSS, GSAP.
2. **Photographed still life.** Art-directed objects with real light and shadow, one saturated thing per frame. Sites: sana, acctual, klarna (hims for people). Tools: GPT Image and Nano Banana for scenes, stock for people, ffmpeg or Pillow for one grade, GSAP.
3. **Rendered material.** Glass, clay, satin or pills rendered with shading, then held or scrubbed on scroll. Sites: legora, integrated-bio, hims, popcorn (sequence for satin). Tools: Blender 5 headless, glTF and three.js if interactive, alpha WebM or frame sequences, ScrollTrigger.
4. **Editorial ledger.** No hero image; hairlines, a serif, redrawn product UI with believable data, line art that draws the claim. Sites: ease, spade, zaro (sequence, stripe). Tools: HTML, CSS, SVG, GSAP, a single JSON fixture.

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`duna/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which kind of page?** (a) A painted or drawn world: for a brand with a name or story you can use,
   carried to the footer; see duna/frames/0003.jpg and cofounder/frames/0003.jpg. (b) Photographed
   objects and people: for a tool whose output is an object you can photograph, and consumer products
   that want to feel kind; see sana/frames/0003.jpg and acctual/frames/0003.jpg. (c) A rendered object or
   material: for a product with a material to show (glass, clay, satin, pills), and for a cold category
   with no budget for assets, where one rendered object beats a thin attempt at a painting; see
   legora/frames/0010.jpg and integrated-bio/frames/0010.jpg. (d) Quiet editorial UI with line art: for a
   B2B sign-up or demo page, and for a product with no honest image world (do not invent a mascot to fill
   the gap); see ease/frames/0015.jpg and spade/frames/0010.jpg.
2. **Where does the idea come from?** (a) The product's own material, such as the invoice or the file
   list: when the product's output is a thing you can show; see acctual/frames/0020.jpg,
   zaro/frames/0003.jpg. (b) The name: when it gives a picture (Duna's name gave a landscape); see
   duna/frames/0003.jpg, cofounder/frames/0003.jpg. (c) The category's opposite: when the category
   defaults to padlocks, globes and dashboards; see sana/frames/0003.jpg, popcorn/frames/0003.jpg.
   (d) The buyer's emotion (relief, embarrassment): for consumer and health products where the feeling is
   the sale; see hims/frames/0003.jpg, popcorn/frames/0010.jpg. Whichever, check that you could not guess
   the picture from the category.
3. **How much motion?** (a) Almost none, a fade and a held image: when the picture holds alone; see
   sana/frames/0005.jpg. (b) One pinned story scene: the default (the storyboard's one scene of about
   three viewport heights with three states), and the most a B2B sign-up page should take; see
   integrated-bio/frames/0020.jpg, klarna/frames/0030.jpg. (c) Text and type as the moving object: for an
   editorial ledger with no hero image, or a brand carried by its type; see cosmos/frames/0010.jpg,
   klarna/frames/0040.jpg. (d) A full scroll film with a pinned stack: when a rendered object builds the
   argument in layers, with each hold kept short; see legora/frames/0030.jpg.
4. **Which assets?** (a) Photos, brand art or product footage the product already has: use them first;
   see acctual/frames/0020.jpg. (b) Otherwise generate a master image and crops with
   `board_generate_image`, for a painted world or a still life; see duna/frames/0020.jpg. (c) A render in
   Blender, for a rendered material, when Blender is installed; see hims/frames/0010.jpg. (d) None: draw
   it in code, for an editorial ledger; see spade/frames/0015.jpg, ease/frames/0030.jpg. Budget one hero
   asset and three or four reuses of it.
5. **Type voice?** (a) Light serif headline: when the category is law, health or finance; see
   popcorn/frames/0003.jpg, ease/frames/0003.jpg. (b) Light grotesque with a two-tone sentence:
   otherwise, the plain default; see zaro/frames/0003.jpg. (c) Heavy condensed with one accent colour:
   for a loud consumer brand whose colour is the product; see klarna/frames/0003.jpg. (d) Mono as a third
   voice: beside (a) or (b), when there is data to label (IDs, timestamps, amounts); see
   spade/frames/0003.jpg.
6. **Does the page stay light?** (a) Light throughout: when one world runs from the hero to the footer;
   see duna/frames/0040.jpg. (b) One dark chapter: the default, since 12 of 19 studied pages have one and
   it lands harder because the rest is light; see swap/frames/0030.jpg, popcorn/frames/0028.jpg.
   (c) Colour chapters, one hue each: when the product has several lines or topics to give a colour each,
   never mixed; see hims/frames/0050.jpg.

## Creative plan

Plan before touching a tool. Write it in a short brief and put it on a board as frames.

1. **Find the concept.** Take the feeling the buyer needs (relief, calm, being understood), the product's name, and the product's own nouns. List what the category looks like (padlocks, globes, dashboards) and choose the opposite world. Duna's name gave a landscape; Ease's logo gave a curve that became all the line art. Check that you could not guess the picture from the category.
2. **Hold one rule down to the smallest part.** Examples: "everything is a photographed object with a window shadow" (Acctual); "one colour per chapter, never mixed" (Hims); "one painting, cropped" (Duna); "pink is the product" (Klarna). Apply it to the footer, the 404 and the smallest card.
3. **Choose set pieces.** Two or three, not ten. Each draws a claim rather than writing it: seven lines become one (Ease), a name un-scrambles (Spade), two panels at 41% and 99% (Zaro). Everything between set pieces is plain: hairline rows, flat cards, short sentences.
4. **Storyboard the scroll.** Opening: one image or object, a headline of four to eight words, one button, almost no motion. Held scenes: one idea per screen with 100 to 250 px of air, one pinned scene of about three viewport heights with three states. Hand-off: the hero image fades into the page colour or a rounded sheet slides over it (Duna, Hims). Middle: the world returns at least twice, in a crop, a pill, a tile. Ending: the hero world again, or a clipped giant wordmark (Cosmos, Popcorn).
5. **List assets.** Master image and 4 to 6 crops; props as transparent PNGs; any render or loop; logos in one grey; fake data fixture; fonts. Mark what the product supplies and what you generate.

## Production

**Tokens first.** Paper #F6F4EF to #FAF9F7, white for cards, warm ink such as #1D1613 (not #000), one muted grey at about 4.5:1 or better on the paper, one hairline #E6E3DC. Three to five tints for tiles. One or two radii (20 to 24 px, pills at 999). Display type at 300 to 450, tracking -0.02 to -0.03 em, line height 0.95 to 1.1, 40 to 90 px; body 15 to 17 px.

**Painted or drawn world.** Generate one master with GPT Image or Nano Banana: oil-painting style, golden-hour light, wide 16:9 with an empty sky or clear lower area for type. Fix the style in one sentence and reuse it word for word. Generate recurring details (birds, a figure on a bench) with image editing from the master so the hand stays the same. Crop 4 to 6 times with `background-size: cover`; grade all with one Pillow curve and a little grain. Fade the hero's bottom 25% to the page colour so the headline needs no scrim. Never mix a second style.

**Photographed still life.** Brief: one saturated object per frame, soft window light from one side, a visible shadow, one grade. Generate a set by editing from the first frame you accept ("same table, same light, change the prop"). Cut props to transparent PNGs, bake a soft shadow. Add film grain and a slight vignette last, on all images alike. For people use stock or edit with care; check skin and hands.

**Rendered material.** Blender 5 headless: a Python script builds the object (glass slab, pill, ribbon), a large softbox area light plus a warm rim, a shadow-catcher plane, Filmic or AgX, 2048 px, 128 samples with denoise. Render a still with alpha, then a 120-frame turntable or build-up sequence. Export WebP frames for canvas scrubbing, or a glTF for three.js if the visitor should rotate it. Light pages need real shading and a floor shadow to avoid looking flat.

**Product UI.** Build in HTML, never a screenshot. One JSON fixture (one ID, one timestamp, one customer) feeds hero, card and phone. Keep type at 12 px or more, or give the message in headline-size type next to it. Clip at a card edge.

**Video.** Veo or Sora for a 6 to 8 s dusk or desk loop, then ffmpeg: a single colour grade, crop to 16:9, loop crossfade, 720 px width WebM and MP4, under 2 MB. Poster frame as the first paint.

**Interface layer.** Centred column of 1000 to 1240 px, sections 100 to 250 px apart, flat cards on tinted grounds, almost no shadows (one recipe for lifted objects: 0 20px 60px at 8%). Near-black pill button. Two-tone headings: `<span style="color:#6B6560">` for the second clause. One serif voice if the category is law, health or finance. Footer: giant clipped wordmark at 13 to 40 vw with `line-height:.8` and `overflow:hidden`.

**Motion.** Ease-out, 300 to 800 ms, no bounce, no fade-up on every block. Hero: image visible at 0 s, text lifts in at 100 to 200 ms stagger. Pinned scene: 300 to 500 vh wrapper, GSAP ScrollTrigger `pin` and `scrub: 1`, Lenis for smoothing; swap states by progress with 300 ms crossfades. Scrubbed text: words from 0.3 to 1 opacity or blur 8 px to 0 with 40 ms stagger. Counters 1.2 to 2 s, tabular numerals. Auto-advancing loops get a pause button and `prefers-reduced-motion` fallbacks.

**Check.** At 0.3 s the page must not look broken (no 40% hero, no blank panels). Take a still at every scroll third. Contrast of grey text at least 4.5:1. Phone width: pinned scenes become stacked, tilted tiles stay inside the gutter. Does the image world appear in the second half? Weigh the hero asset.

## Moves

- **One painting as material** (Duna): crop one artwork into hero, quote tiles, a pill and the footer, plant recurring birds. It turns one asset into a brand. Build with `background-position` crops and one darkening gradient.
- **Hero fades to the page colour** (Duna): headline sits in the fade, no scrim. Build with `linear-gradient(transparent, paper)` over the bottom quarter.
- **Page made of what the product holds** (Cosmos): 30 to 50 tilted cards with depth blur fall around the headline and return around the final button. Random rotation to 30 degrees, blur 0 to 6 px, long linear drift, clear centre.
- **Many lines become one** (Ease): seven SVG beziers meet in a point while the ground goes cream to sage. Use `stroke-dashoffset` on scroll and switch the background at a threshold.
- **Twin panels** (Zaro): identical layouts, one grey at 41% with stale dates, one lavender at 99% with "3s ago" ticking. Two grids, shared markup, `setInterval`.
- **Colour chapters sliding over each other** (Hims): rounded-top blocks (`28px 28px 0 0`), a held photo, cards rising on translateY. One hue per chapter, never mixed.
- **Stack that builds on scroll** (Legora): pre-rendered slab frames on canvas scrubbed by ScrollTrigger, matching pills toggled at thresholds.
- **Highlighter word** (Klarna): the brand colour behind one word. Inline-block, 0.1em padding.
- **Product object as hero** (Acctual): the invoice on a desk, on a bench, in a meadow, then as flat UI in the footer. The output is the brand.
- **Dot to frame opening** (IntegratedBio): a 10 px dot grows to an inset rounded frame in 0.8 s, text rises after.

## Pitfalls

- **Light without an image world.** White, Inter, black pill, a screenshot: the agent default. The shell is the easy part.
- **A category cliche as the world.** Shields, globes, glowing orbs, dashboards on a gradient.
- **The idea stops after the hero.** Notion's pun, Swap's pigeon, Legora's glass and Amplemarket's drawings thin out into stats, logos, cards and three testimonials. Decide how the world reaches the footer before starting. Do not fall back to a three-card feature grid with line icons.
- **Pale on pale.** Grey text at 3:1, mint tiles on cream at 1.1:1, text over a ribbon at 2.5:1.
- **Generated assets give themselves away:** plastic skin, melted hands, gibberish text on signs and screens, perfectly symmetric glow, a different style in each image, every frame lit from the front. Fix with one style sentence, edited sets, cropping away problem areas, real grain, and no text inside images.
- **Two image styles in one system** (Cofounder's painterly footer against pixel art; a stock photo among line art).
- **Mock UI too small to read,** and fake data that changes between hero and card.
- **Decorative loops** that prove nothing; pinned scenes lasting 7 to 19 s for three sentences.
- **Glow caps and AI shimmer** on a paper page; over-proof (logos, quotes and stats stacked).
- **Holding states that look broken** in a still screenshot or at 0.3 s.

## Look at

- **duna** (duna/frames/0001.jpg to 0006.jpg, then 0030.jpg+): the painting fading to white under the headline, then the grey lower half where the world drops out. Learn from both.
- **ease** (0003.jpg, 0015.jpg, 0030.jpg): bento hero, then the seven lines pinching into one as the ground turns sage.
- **integrated-bio** (0001.jpg to 0008.jpg, 0020.jpg): dot-to-frame opening and the pinned three-sentence story.
- **hims** (0003.jpg, 0030.jpg, 0060.jpg, 0090.jpg): the cycling word and the colour chapters sliding over each other.
- **acctual** (0003.jpg, 0020.jpg, 0040.jpg): one invoice in several photographed settings, and how the plain UI sits between.
- **cosmos** (0001.jpg to 0010.jpg, 0028.jpg): the empty page that fills with tiles, blur-to-sharp type, the 300 px wordmark.
