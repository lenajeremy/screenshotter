# Dark

Dark is almost never the idea. In the twenty most popular dark sites on Mobbin, black is a stage: the page goes quiet so one thing can be lit, whether a real product screen, a photograph, a rendered object or a line of type. Saturated things glow on black (a pink tile, an orange box, a cobalt slide), so the interface can stay colourless and the content carries the colour. Every one of the twenty also has a single idea that each section re-performs: Linear is an engineering document, basement.studio is a basement you walk into, Giga is a metric line, Atlas Card is a card that opens doors. The visitor should feel calm, a little cinematic, slightly "late", and treated as the viewer of a produced object, not a shopper in a grid of cards. The black is the cheapest part. The value is in the idea, the real content on the stage, and the discipline of keeping everything else neutral.

## When it fits

It fits products and studios whose output is the proof: software with a real screen worth showing (Linear, Framer, Chronicle, Resend), AI tools whose results are images or answers (FLORA, Origin, Perplexity), studios selling work (Koto, Metalab, Phantom Studios, basement.studio), and luxury or late-night objects (Slash, Atlas Card). Origin shows it can also make finance look unanxious.

It hurts where the job is fast, low-trust conversion: B2B sign-ups, health, local or family products, anything with much small text. Dark makes emptiness louder and grey text fail contrast. For sign-ups, push it only to a dark stage, a legible hero, one white button and one strong demo (Resend, Retool). For a studio or luxury object, push it all the way: almost no headline, hard cuts, no nav (Koto, Atlas). For a consumer app, use a tinted dusk dark (Pally #161D29, Perplexity #1A1917) with one light section.

## Flavours

**1. Rendered object.** One commissioned-looking object, lit by a coloured rim light, repeated as the page's mascot. Sites: perplexity-personal-computer, resend, slash. Tools: Blender headless, GPT Image or Nano Banana for concepts and variants, ffmpeg for alpha loops, GSAP.

**2. Live product as the page.** The product's own interface, with a scripted story, is hero and illustration. Sites: linear, chronicle, framer, origin. Tools: HTML, CSS, SVG, GSAP ScrollTrigger, Lenis, a typed-demo state machine.

**3. Instrument and document.** A drafting-sheet voice: figure numbers, mono labels, hairlines, thin line drawings, decoding text. Sites: linear, sui, retool, giga. Tools: SVG, CSS hairline grids, GSAP, a mono font.

**4. Reel and photography.** Dimmed real places and work, graded as one set, almost no words. Sites: koto, atlas-card, flora. Tools: Veo or Sora clips, stock video, GPT Image or Nano Banana stills, ffmpeg grade and duotone, GSAP. (For a live three.js room, see basement-studio and phantom-studios, which add three.js or react-three-fiber and Blender glTF.)

## Decisions

Make each one yourself, from the brief and the product, and write it with its reason in the plan's
Decisions list. When you can't picture an option, look at its frames (`board_design_guide`, e.g.
`linear/frames/0003.jpg`). Something the person has already said decides it for you.
Where an option says to generate pictures, check `designer/references/production.md` first: generating
is the last choice, after the product's own pictures, what you can build, and free photos.

1. **Which stage?** (a) A lit rendered object: for a luxury or late-night object, or a brand with one
   object it can repeat as a mascot; see perplexity-personal-computer/frames/0003.jpg. (b) The real
   product screen: for software with a real screen worth showing, and AI tools whose results are images
   or answers; see linear/frames/0003.jpg. (c) A drafting-sheet document voice: for a technical product
   where an authored, engineering voice is the proof, at almost no asset cost; see sui/frames/0004.jpg.
   (d) Photographs and film of real places and work: for studios selling work and luxury brands, with
   almost no words; see atlas-card/frames/0010.jpg. (e) A live 3D room: only for a studio whose page is
   the portfolio; see basement-studio/frames/0002.jpg. For a sign-up page, take (b): a dark stage, a
   legible hero, one white button and one strong demo.
2. **Where does the idea come from?** (a) The brand's name as a place or object: when the name can be
   walked into or held (a basement, a card that gets you through doors); see
   basement-studio/frames/0002.jpg. (b) The product's behaviour: when what the product does can be drawn
   (a metric line, boxes that fill and wires that draw); see giga/frames/0003.jpg. (c) The work or the
   city: for a studio; see koto/frames/0003.jpg. If none is clear, write three one-sentence ideas
   without the word "dark", and keep the one that still works in the footer.
3. **How black?** (a) True black stage: for software and studios whose content glows on black; see
   resend/frames/0003.jpg. (b) Warm tinted dark: for a consumer app, or anything that should feel softer
   than a black stage; see retool/frames/0003.jpg. (c) Black with one cream section as a reset: for a
   long page, and for a consumer app that needs one light section; see gsap/frames/0040.jpg.
4. **How much motion?** (a) Calm soft eases: the default, and the one for finance that should look
   unanxious; see origin/frames/0003.jpg. (b) One text effect plus a scripted demo: for a product with a
   real screen or a metric to show; see giga/frames/0003.jpg. (c) A show of hard cuts or live 3D: for a
   studio or luxury object pushed all the way; see koto/frames/0003.jpg.
5. **Which assets?** (a) Real product screens or footage the product already has: use them first; see
   framer/frames/0003.jpg. (b) Nothing, generate it all as one graded set (`board_generate_image`, then
   video if you can make it); see flora/frames/0003.jpg. (c) A product or logo to turn into a hero
   object: for the rendered-object stage, in Blender when it's installed; see slash/frames/0007.jpg.
6. **What is the one action?** From the brief's main action: (a) A real prompt box that deep-links to
   sign-up: for an AI or software product that signs people up; see retool/frames/0003.jpg. (b) An email
   address or contact line: for a studio; see basement-studio/frames/0020.jpg. (c) A waitlist or invite:
   for a product that is not open yet; see pally/frames/0010.jpg.

## Creative plan

Plan on the board before making anything.

**Concept.** Write one sentence, without the word "dark", saying what the page is: from the brand's name (Atlas: a card that gets you through doors), the product's behaviour (FLORA: boxes fill and wires draw) or the studio's place. Then write how the idea ends in the footer. basement.studio, Slash, Atlas and Retool all have a great top and a sagging middle because only the hero was planned.

**One rule.** One material or device held to the smallest part: Perplexity's glass capsule used six times, Linear's FIG numbers to the last link, Slash's black, gold and silver. One text effect, one image grade, one colour rule: no accent in the chrome (Chronicle, Framer, Koto) or one rationed action colour (Atlas cobalt).

**Scenario.** For a product, write one fictional story with names and odd numbers (Linear's slow app launch, Origin's $325,472) and derive every mock screen from it.

**Set pieces.** Three to five held scenes, each with something to look at: a hero object or scene, a pinned demo, a diagram of the real mechanism, a proof (real names, real numbers), an ending.

**Storyboard.** Opening, 0 to 5 s: the object, prompt or scene lit, few or no words. Hand-off: the object becomes the interface (Slash's card tilts into a bolt at about 7 s). Held scenes: one idea per 3 to 5 s of scroll, sticky list left, swapping stage right, light colour changing per scene. Optional cream reset. Ending: a giant wordmark, a joke or a held image, never fine print.

**Asset list.** Per scene: asset, tool, size, treatment. Typically one hero render or loop, four to six small renders or stills, six to eight HTML panels, one SVG diagram, one grade, one grain texture, one poster per video.

## Production

**Stage.** Background #000 to #101010 or tinted. Panels #0B0B0B to #1C1C1C. Borders 1px rgba(255,255,255,.06 to .15). Text #F2F2F2, #B8B8B8 for sentences to be read, #555 to #6F6F6F for tertiary only. Add 2 to 4% grain so gradients do not band.

**Type.** One grotesque at weight 400 to 500, tracking -0.02 to -0.04em; or a high-contrast serif with one italic word (Origin, Slash, Resend). Mono at 10 to 12 px uppercase for system text only. Headlines 40 to 190 px. Hierarchy by dimming: white clause, then grey.

**Rendered objects (Blender 5, headless).** Model one object that belongs to the brand. Material: glossy or brushed, one finish. Light: a soft key from above at low strength, one coloured rim light (Resend: amber, violet, blue, green), dark floor with a faint reflection. Camera 50 to 85 mm, low angle, object off-centre. Render 3840 px wide as PNG with transparency, plus a 4 to 8 s turntable or push-in at 24 fps. Script it so every object in the set uses one rig and only the mesh and rim colour change. Output WebM and MP4, muted, with a poster; glTF if the visitor can play with it.

**Generated stills (GPT Image, Nano Banana).** Prompt as a photographer: subject, specific place, time of day, lens, light direction, "dim, graded, no text". Make one image, then edit it to make the rest so the set shares light and palette (Atlas's rooms). Regrade everything afterwards.

**Film (Veo, Sora, stock).** Six to ten seconds a shot, slow or locked camera, one subject, no morphing. Loop with a 12-frame dissolve in ffmpeg.

**Treatment.** One grade for all imagery, done once in ffmpeg or Python: greyscale plus a coloured multiply (Pally's lilac), teal duotone with scan lines (Monologue), or a 55 to 70% black overlay so white type needs no scrim.

**Interface layer.** Real HTML panels with the scenario's data. Glass (backdrop-filter blur(12px to 24px)) only over something interesting, on nav pills and one or two cards. Fade big panels with mask-image: linear-gradient(to bottom,#000 60%,transparent). One white or cream primary button. Monochrome logos.

**Motion and scroll.** Lenis on, native scroll kept. Ease cubic-bezier(.16,1,.3,1), 0.4 to 0.9 s, no bounce. Word blur-in: blur(8px) to clear, 60 ms stagger, 0.8 s. Scramble: random glyph every 30 ms for 400 to 600 ms, then settle. Pinned scenes: ScrollTrigger pin and scrub, 3 to 5 s of scroll per idea, 300 to 600 ms cross-fade, glow colour as a CSS variable tweened over 1 s. Typed demos: 40 ms a character, hold 1.5 s.

**Check.** At 100% on a laptop, can you read every sentence that matters? Is the idea in the footer? Does each held scene have something in it? One accent, one signature effect? Reduced-motion gives posters and no pins; phones get stacked sections; hero usable inside 4 s.

## Moves

**Prompt that never submits** (Origin, Retool): a real input with a specific example that types itself. It shows the product in a second. Frosted container, typewriter placeholder over 2 or 3 strings, CTA deep-links to sign-up.

**Metric as hero** (Giga): a thin KPI line draws behind the headline and the measured word rotates. The promise is the picture. SVG path with stroke-dashoffset, markers by getPointAtLength, redraw on word change.

**Object becomes interface** (Slash, Atlas Card): the hero card tilts into an icon as the headline swaps, or the slab becomes the sign-in panel. It joins brand and action. Alpha video, then a DOM panel scaled in at a fixed time, matching the last frame's size and position.

**Figure-numbered document** (Linear, Retool): FIG labels, numbered sections, mono dates, thin isometric line art, white sentence then grey. An authored voice for almost nothing. One mono font, an index from 1.0 to 5.0.

**Real names as proof** (Atlas Card): thirty restaurants in a hairline list with a masked scroll. Specific beats "hundreds of partners".

**Giant wordmark footer** (Retool, Resend, basement.studio): wordmark at 60 to 100% of width, ghosted #111 and cut by a hairline, or outlined with a light sweep. SVG text sized to its container, translateY parallax on entry.

## Pitfalls

- A black page with a purple-blue glow orb, centred bold sans, two buttons, a tilted dashboard, a grey logo row, three glass cards with icons, a stats strip and a gradient CTA band. None of the twenty does this.
- A hero that is beautiful and unrelated (Resend's cube, Origin's meadow), then a template. If the section below could belong to any product, the idea has gone. Retool's generic three-point row is the example.
- One module repeated seven times (Atlas) or seven similar dark cards (Slash).
- Empty stages: cards with nothing in them (Giga), a 20 to 28 s pin on one thin idea (GSAP, Giga, Pally).
- Unreadable by design: 9 px grey mono carrying meaning, a faint grid carrying the idea (Dovetail).
- Generated assets that give themselves away: waxy surfaces, objects floating with no contact shadow, purple-teal on everything, text baked into images, wrong hands and faces, each image lit differently, a slightly different black in every render. Fix with one rig, one grade, grain, real shadows, and cropping or replacing anything wrong.
- Ending on fine print or a link wall (Slash, Atlas, Framer).

## Look at

- **basement-studio**: frames 0001 to 0004, wireframe to dither to lit render; then frames 0010 onward, where the room is gone.
- **linear**: frames 0003 to 0030, white sentence over grey, FIG labels, panels fading at the edges, one story across panels.
- **perplexity-personal-computer**: frames 0002 to 0006 and the last frames; the same meadow at the start, middle and end, with the glass capsule reused.
- **slash**: frames 0005 to 0009, the card tilting into the bolt at about 7 s.
- **atlas-card**: frames 0003 to 0008 for the slab and the mirror turn; frames 0030 to 0090 for photographs followed by lists of real names.
