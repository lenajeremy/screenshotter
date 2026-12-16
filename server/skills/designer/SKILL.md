---
name: designer
description: How to design a website that looks like a strong creative director and designer made it, not a template or an AI. Built from two studies. The first measured about 100 landing pages on Mobbin and 24 live sites, which gives the interface rules. The second watched the full scroll recordings of 190 of the most popular sites across Mobbin's 17 styles, which gives the creative direction. Covers good design (the interface: type, layout, colour, components, copy) and creative design (the idea, the world, one rule held to the smallest part, a few set pieces, the page directed like a film, using the product's own pictures and making new assets only when the idea needs them). Includes the 17 styles as directions with the decisions each one asks for, samples and production plans, and the process from a brief to a finished, beautiful page. Use whenever you design, build or review a website, landing page or marketing page, in code or on a design canvas, alongside any process skill such as website-design.
---

# Designer

This skill teaches three things, in order:

1. **What good design is.** A clear, ordered, consistent interface. This is the craft layer, and
   it is measurable.
2. **What creative design is.** One idea, taken from the product's own world, built into a world
   the visitor moves through and carried to the last pixel. This is the layer that makes people
   remember a page.
3. **How to use both to make something beautiful.** The process a creative director follows,
   from a blank brief to a finished page.

## The finding that matters most

When 190 of the best sites on Mobbin were studied side by side, every study described the same
page an AI agent would make for the same product: a purple or blue gradient hero, a centred Inter
headline, two buttons, a dashboard screenshot with a glow, three cards with line icons, a logo
strip, stats, testimonials, pricing, and fade-ups on everything. It is assembled from components,
and nothing in it comes from the product.

The real sites start somewhere else. **An agent starts from a list of sections and fills them.
These designers start from an idea, build a world from it, and carry it to the footer.** Air (a tool for creative assets) is set in one sky: glass lettering,
drifting clouds, frosted cards, and an ending on the same word over a meadow at night. Acctual (an
invoicing tool) photographs its own invoice as paper on a desk, a workbench and in a meadow. GSAP's
headline performs the animation it sells.

Two more findings shape everything below:

- **Plain interface, rich world.** The best pages are restrained in their interface (one type
  family, neutral chrome, few colours) and lavish in their world (imagery, material, colour as
  story, motion). Restraint everywhere makes a page flat; decoration everywhere makes it generated.
- **Banning the default doesn't produce design, it produces a second default.** Told to avoid the
  purple template, agents drift to a cream page, a serif headline, small mono labels and hairlines.
  That is tasteful and just as generic. Change where you start, not only what you avoid.

## How to use it

Read this file first. Then read each reference when the step that needs it comes, not all at once.
Together they run to tens of thousands of words, and sessions that loaded everything up front ran
slowly and crashed.

| Step | Read |
| --- | --- |
| Choosing a direction | the chosen styles' files in `references/styles/` and their sample sheets in `samples/` |
| Concepts and the plan | [creative-direction.md](references/creative-direction.md) |
| Making assets | [production.md](references/production.md) |
| Planning motion | [film.md](references/film.md) |
| Building the interface | the interface reference for the part you're building (below) |
| Product illustrations (windows, scenes, callouts, diagrams, charts) | the [product-illustration](../product-illustration/SKILL.md) skill |
| Reviewing | [tells.md](references/tells.md), with the five tests and the flatness check below |

Keep your context light: look at images small and one section at a time, and don't open the same
large image twice.

- **For the chosen style:** its direction in `references/styles/` (one file per Mobbin style:
  what it's really about, when it fits, flavours, the decisions to make, the creative plan,
  production, moves, pitfalls, sites to study) and its sample sheet `samples/<style>.jpg`, a
  labelled grid of the style's sites.
- **For the interface:** [typography.md](references/typography.md),
  [layout-spacing.md](references/layout-spacing.md), [colour.md](references/colour.md),
  [components.md](references/components.md), [copy-structure.md](references/copy-structure.md),
  [imagery.md](references/imagery.md), [motion-video.md](references/motion-video.md),
  [categories.md](references/categories.md).
- **The research library** is on Glassine's server, and `board_design_guide` fetches any file of it
  when you ask (every path in this skill is read with that tool). For each of 190 sites:
  `<site>/page.jpg` (the full page), `<site>/hero.jpg`, `<site>/frames/NNNN.jpg` (one frame per
  second of the scroll recording; `0003.jpg` is 3 s), `<site>` alone for all its frames on one
  labelled sheet, and `<site>/analysis.md` (a 2,000 to 5,000-word study). `styles/index.json` maps
  styles to sites, `styles/analysis/styles/<style>.md` has the 17 full style studies, and
  `styles/analysis/SUMMARY.md` the findings. Look at real work before you design, the way a designer
  would.

---

## Part 1: Good design, the interface

Good design is the interface done right: clear, ordered, consistent, legible. These rules come from
measuring strong pages, and they govern the **interface layer only**: type, layout, spacing, the
colour of text and controls, buttons, nav, cards, forms and copy. The world (imagery, material,
colour as story, motion) is Part 2, and it gets freedom these rules don't give.

**The first screen**
- The headline is 2 to 8 words, in sentence case, and it or the line under it says what the
  product is. On studio, brand and editorial pages the work, a wordmark or a scene can be the hero
  instead, but the first scroll must make the product clear.
- Display type: line-height 0.9 to 1.08, letter-spacing −0.02 to −0.04 em for sans (0 to −0.02
  for serifs). Weight follows the concept: a loud world takes heavy display type (the Quokka page that
  tested best set "The happiest way to fetch in React." in Bricolage Grotesque at 800), a quiet one a
  regular or light weight set large. What reads as a template is a 46 to 56 px bold headline at loose
  leading with nothing else going on.
- The subhead is 16 to 22 px, 45 to 75 characters a line, a step lighter than the headline.
- One or two actions: a primary in the strongest fill and a quieter secondary at the same height.
  Never two equal buttons, never three.
- **Fill the first viewport.** Every quarter of a 1440 × 900 screenshot holds something or clearly
  frames the focal point. A full-bleed photograph, render or world fills it: never add elements to fill
  a corner of an image.
- **No floating UI on the hero image.** A hero built on a photograph, render or world lets the image,
  the headline and the action carry it. No floating cards, chips, toasts, notification stacks or
  check lists over the image, even when they show the real product. A reviewing designer called them "the worst
  part of the hero… it contributes nothing, it only makes it worse", and a Mobbin check of about 80
  heroes found none of the strong photo heroes doing it (Aurora, Ploy, Locomotive, Faculty Department);
  only weak, template-looking ones did (Contra, Cake Equity). If the product must be in the first
  screen, show the product itself (the card, a device, a full window in the page's colours), not
  stickers. Captions that belong to an image in a carousel, and change with it, are fine.

**Layout and spacing**
- Content width 1100 to 1344 px for software (median 1280), 920 to 1180 for consumer apps, near
  edge to edge for brands, studios and editorial pages.
- Space between groups is 3 to 4× the space inside them; sections 100 to 160 px apart; one scale
  in steps of 4 or 8.
- **White space has a job.** It frames the focal point or separates groups. Space that frames
  nothing reads as unfinished.
- Change the layout from section to section; splits are asymmetric (1:2, 45:55), rarely 50/50.

**Type**
- 5 to 7 sizes on the page. One family for the interface plus at most one second voice (a serif or
  a display face for headlines, or mono for labels). Voice devices that work: a dark lead sentence
  with a grey tail (Linear, Mora); an italic serif on the human word of each headline (Oura, Origin,
  Ada); serif for claims and mono for evidence (David, Midday).
- Uppercase only for small labels, tracked +0.05 to +0.12 em.

**Colour, in the interface**
- Text contrast at least 4.5:1. Three greys do the hierarchy. A tinted off-white or near-black
  rather than pure #fff or #000 is the safe default, not a law.
- **On a photo, measure contrast against the actual pixels behind the text**, not the page colour.
  Small labels on a photograph (tracked mono caps, captions) get a backing in the page's tag style, or
  move off the photo. In testing, a small olive label on a textured yellow field nearly vanished.
- Controls get one action colour, or near-black and white. The colour of the page comes from the
  world (Part 2), not from decorating the interface.
- Never gradient text or gradient buttons, never glow blobs behind a centred headline, never
  purple as the default AI accent.

**Components**
- Buttons 40 to 48 px tall (median 44), labels 14 to 16 px; nav 56 to 72 px with one filled button
  whose label matches the hero's.
- One radius family, one button, one card recipe, one icon set at one stroke. Make the components
  carry the page's one rule (Part 2): CTRL puts its 2 px outline on every button, input, FAQ row and
  coin; Parker puts its outline and offset shadow on every card.

**Copy**
- Short: headline 2 to 8 words, subhead 9 to 25, a section intro under 35, a card under 25. One idea
  per section. Numbers over adjectives. No hype words (seamless, powerful, unlock, supercharge,
  elevate). Never invent proof claims (awards, ratings, press). Logos are different: use real company
  logos in the customer row on a first pass, because it must look as real as possible; the person swaps
  in their own customers before launch.
- **People are photos, brands are logos.** Quote authors and people in the UI get real
  photos (the product's own, or Unsplash), never initials in a circle. Every brand gets its real logo, never a name typed in a font.
- A real voice is allowed and often wins: a pun that is the idea ("Meet the night shift.", "Take
  Ctrl."), deadpan, a joke in the small copy, an honest FAQ. Match it to the brand and the stakes.

The measured detail behind each rule is in the interface references listed above.

---

## Part 2: Creative design, the world

Creative design is deciding what the page is about and building a world for it. The full method is
in [creative-direction.md](references/creative-direction.md); this is the core.

**1. One idea, from the product's own world.** Find it before you choose any layout. The strongest
sources, in the order they turned up in the study:
- **The brand's name, made literal or made into material:** Air is a sky, Clay a clay toy world,
  Craft torn paper, Jeton ("token") discs, Daylight a day turning to night, Base a blue square, David
  marble and gold. This works when the name has imagery. Don't force it on an abstract name.
- **The product's own artefact or behaviour:** Acctual's invoice as paper, Extra's pitch typed in an
  email compose window, Clipo and Affinity wearing their own selection handles and cursors, FLORA's
  node canvas as the hero, Chronicle as a slide deck, Daylight Computer's page lighting changing
  because the product has two lighting modes.
- **The user's world:** Acctual's desks and benches, Lassie's tired doctor in nature, Joby's
  commuter at a window.
- **A format borrowed from another genre:** a magazine (Kinfolk), a museum (Museum of the Human Web),
  a fashion lookbook (Oatly, Claude Type), a research journal (Antimetal), a zine (Cassette), film
  credits (Nite Riot), a game (General Intelligence Company), an engineering document (Linear).
- **The category's opposite:** Graza's acid lime in a category of olive gold; Duna's oil painting on
  compliance software; Midday's colourless calm in loud fintech.
- **A character:** a mascot from the logo or the name (DICE's die, MetaMask's fox, Parker the
  strategist, Busy Bee's bee), present on every section.

**The test of an idea:** it is something the product does, not a mood, and it can still be working
in the footer.

**Teach the metaphor before you lean on it.** A visitor who reads only the hero must get it. The first
time the metaphor appears, show its link to the product in the picture itself, plainly. In testing,
Cobalt (an AI support agent) was built on blue paper "take a number" tickets standing for support
tickets. The reviewer liked it once it was explained, but "I didn't understand it at first… not a lot of
people [will]": the stacks, the box on the doorstep and the empty roll all depended on a link the page
never showed. Printing the real ticket number and the customer's message on the paper ticket would have
taught it in one look.

**Every image explains its own section.** The picture shows what that section's headline says. A
callback to an earlier scene has to make this section's point too; a doorstep photo that ends the
hero's story, under a headline about prediction accuracy, only confuses.

**Check the stranger's first read.** Look at each image alone and ask what a stranger would call it. If
the answer is something else (an empty cardboard tube reads as a toilet roll), remake it.

**2. A world, not decoration.** One continuous environment the visitor stays inside: a sky, a
landscape, a desk, a toy world, a basement, a pixel park. Colour works as time or place: Daylight,
Legend and Mixpanel move from day to night; Eat Real Food has a dark room for the problem and a warm
room for the answer; Joby rises from cabin to sky. In our own tests, the page that tested best told Quokka as one happy
day on Rottnest Island, each section the sky at one hour, from sunrise to starlight.

**3. One rule, down to the smallest part.** One material (Clay's matte clay), one line (CTRL's 2 px
outline), one drawing hand (Claude's ink), one colour (re_'s red on every piece of type), or one
shape from the logo (Coda's squircle, Navigate's arrow tag). Weak pages mix assets that don't share a
light or a colour logic.

**4. Spend unevenly.** Put almost everything into one to three set pieces nobody else has (Ramp's
chaos turning to calm, Ease's seven lines merging into one, Antimetal's dots settling into a graph)
and leave the rest plain. Even polish everywhere reads as competent and forgettable.

**5. Direct the page like a film.** See [film.md](references/film.md). An opening that is a title
sequence, not a headline block; scenes held while the scroll keeps changing them (136 of 189 sites
hold sections); one object that carries the story; a hero that hands off to the next scene (Air's
lettering shrinks into the nav logo); an ending that returns to the opening. Motion has to argue:
Spade's scramble resolves "7PPLE, INC." into "APPLE", which is what the product does. Fade-ups on
everything are the agent default.

**Direct each screen too, not only the scroll.** A reviewing designer: a landing page "should guide the user's
attention… like a movie, guiding their eyes and helping them prioritise the right things." Before you
build a section, write its reading order: what the eye sees first, second and third (usually the
headline, then the one object that proves it, then the detail). Then make loudness follow that order.
The highest contrast against its ground, the biggest size and the only saturated colour go to the first
thing. A white card on a dark page or on a photo is the loudest thing on screen, so it is seen first
whether or not it should be. Every white panel rejected in testing failed this way: "my eyes
almost immediately go to it… you barely read the text." **The blur test:** blur the screenshot by 10 to
20 px. The first thing you see must be the first thing in the order.

**No bounce on a calm page.** No `back.out`, `elastic`, `bounce` or springs that overshoot unless the
page's tone is playful. A reviewer: "Animation shouldn't be bouncy." On a smooth, professional page a
bounce "breaks the immersion and breaks the flow". Entrances use a soft ease-out (power2 or power3
out, or `cubic-bezier(.16,1,.3,1)`); scrubbed motion is linear.

**6. Use real assets, and make only what's missing.** Strong pages are carried by real pictures: rendered
3D (86 of 189), illustration (89), film (108), photography (68). Start with what the product has, then
what you can build (the product's interface in live HTML, type, colour, SVG, a chart, a shader), then
free photos. **Generating an image is the last choice, not a step of the process:** do it only when the
idea needs a specific picture nothing else can give. Never for an app screen, a dashboard, a component, a
design system, a page that has its own pictures, or decoration, unless the person asked.
[production.md](references/production.md) has the order to follow and how to make each kind (generated
images and film, Blender, three.js). Whatever you use, art-direct it as one set: one light, one palette,
one grade. Never fake a world with CSS gradients: in testing, landing pages built around a scene they
didn't have looked flat. That's a reason to choose an idea you can make well, not to generate a picture
for every page.

**7. Choose a style as a direction, not a preset.** Each of the 17 styles is a decision about what
carries the page, and the look follows:

| Style | What it is really about |
| --- | --- |
| 3D | Giving an abstract product a body, so the page becomes a place you move through |
| Black & White | The interface steps back so one thing (the work, an object, the product, text) carries the page |
| Bold | Commitment: one decision (scale, colour, voice) pushed further than a cautious team would, then left alone |
| Brutalist | Showing structure and material instead of dressing it: hairlines, numbered rows, mono, credits |
| Colorful | Colour as chapters: one saturated field per part of the story, with a neutral ground between |
| Dark | A stage: the page goes quiet so one thing can be lit |
| Editorial | The page as an edited object: pictures and captions, paced big and small, with things left out |
| Fun | Deciding what the product is, then making it physical, characterful and a little silly |
| Glass | Software placed inside a world, with a thin translucent layer as its interface |
| Grid | A quiet frame so something else can be loud |
| Illustration | A made world someone had to draw, paint, render or engrave |
| Light | A quiet surface that something else is allowed to colour |
| Minimal | A minimal interface, with the richness moved into the picture, the demo or the motion |
| Motion | Movement only where it does a job: the product acting, the idea made visible |
| Photography | A photograph or film as the argument |
| Scroll Effects | The page as a short film, with the scroll as the playhead |
| Typography | Letters doing the job of images: the type is the picture |

Each has a full direction in `references/styles/` and a sample sheet in `samples/`.

**The ambition dial.** How far to push depends on what the page must do. A studio, a consumer brand
or a launch can open on a 10-second title sequence with no headline. A page whose job is sign-ups for
a B2B tool needs the product clear in the first screen and the action always in reach; it gets its
world through imagery, one set piece and its voice, not through withholding. Decide the setting from
what the page must do (see website-design), then hold it.

---

## Part 3: Making something beautiful, the process

Work as a creative director: decide before you make, then make with care. You make the creative
decisions yourself and explain them. With a process skill such as website-design, follow its steps;
this is what happens inside them.

1. **The brief.** What the product is and does, who it's for, the one thing a visitor should do,
   what exists (name, logo, product, photos, brand), and the ambition setting.
2. **The direction.** One to three styles and a flavour within each, chosen from the brief and the
   samples (each style file lists its decisions and the frames that show each option).
3. **Three concepts.** Three different ideas from different sources (the name, the product's
   artefact, a borrowed format, the category's opposite). For each: the idea in one sentence, the
   world, the one rule, the one to three set pieces, the opening and the ending. Pick one yourself
   (website-design says how), and keep the others where the person can see them. Never present three colourways of one layout as three concepts.
   **Make one of the three the bold one:** bigger, stranger and more alive than feels safe.
   **Pick the concept with the most life, not the safest one.** If an idea is the first one anyone
   would have (a field guide for an animal name, a garden for a plant app, a vault for a bank), another
   agent would have it too, so it is probably the weakest. A concept that only works as cream paper,
   a serif and hairlines is the second default with a theme on top.
4. **The plan.** Write it down before making anything:
   - the interface system (type, palette, radius, spacing, one button, one card), carrying the rule;
   - the storyboard: the scenes in order, what is held, what changes, what hands off, how it ends;
   - the asset list: each asset, where it comes from (the product's own, built, stock, or made, and why), its art direction (light, palette, material,
     framing), and its treatment.
5. **Gather the assets, and make only what's missing.** A consistent set, following
   [production.md](references/production.md), which starts with whether a new picture is needed at all.
   Look at each one at full size. If one gives itself away as generated, remake it once or replace it with
   something real.
6. **Build section by section, and look after each one.** Screenshot every section as you finish
   it: alignment, spacing, type, line breaks, contrast, anything clipped or empty. Fix it before the
   next. Never build two sections in a row without looking. On a board, `board_screenshot` the
   section; in code, a browser at 1440.
7. **Review the whole page** as a demanding creative director, against the five tests, the tells and
   the checklist below. List every problem, fix it, look again. Move on only when a full pass finds
   nothing.

## The five tests

From comparing the strongest sites in each style with the weaker ones. The weaker ones were still
good: they had a strong first screen and then fell back to a template.

1. **Does the idea reach the footer?** Air's sky, Duna's painting, Linear's numbering run from the
   first frame to the last link. Notion's night-shift pun lives only in the hero.
2. **Does one rule hold down to the smallest part?** Buttons, inputs, icons, dividers and the footer
   belong to the same world as the hero.
3. **Would removing the effect lose the point?** If the 3D, the glass or the scroll effect could be
   deleted and the page still made sense, it is decoration.
4. **Is there one set piece nobody else has?**
5. **Is the idea something the product does, rather than a mood?**

## The flatness check

A reviewer's verdict on a page that passed every rule: *"still felt very flat and uninspiring."* Rules
keep a page from looking wrong; they don't make it alive. Before showing anything, look at the first
screen and the page as a whole and answer honestly:

1. **Scale:** is there one thing at a size that surprises (a word across the screen, an object
   larger than the text, a photograph edge to edge)?
2. **Depth:** are there layers, light and shadow (an object in front of the type, UI sitting inside a
   scene, a real light source), or is everything flat on one plane?
3. **Colour with commitment:** is there a colour, a light or an image that sets the mood, or only a
   neutral ground with ink on it?
4. **Something alive:** does something move, change, look back at you or invite a touch (in the
   storyboard if the board is static)?
5. **The screenshot test:** would a designer screenshot this and send it to a friend?

If the answer to most of these is no, the page is flat, however correct it is. Go back to the concept, not to the spacing: use the picture you have bigger and closer, the type larger,
the colour with more commitment. A flat page is not by itself a reason to generate a picture.

## The tells, in brief

A page reads as generated when it shows a few of these. The full list is in
[tells.md](references/tells.md).

- The default agent page: gradient hero, centred Inter headline, two buttons, glowing dashboard,
  three icon cards, logos, stats row, testimonials, pricing, fade-ups.
- **The second default:** cream ground, serif headline, small mono labels, hairlines, nothing else.
  Restraint with no world.
- A pill badge above the headline that links nowhere; a coloured or gradient word in the headline.
- Glow blobs, auroras and orbs; glass cards on a gradient with nothing behind them.
- A world that stops after the hero; a strong first screen then a template.
- Generated assets that give themselves away: mismatched light, waxy skin, garbled text, every image
  in a different style.
- Literal pun-worlds and mascots bolted on because the method said so, not because the brand
  invites them.
- Every section pinned and scrubbed, so the motion stops meaning anything.
- Floating cards, chips or toasts over the hero image.
- White UI cards on a dark page or a photograph, taking the eye before the headline.
- Initials in circles for people, names typed in fonts for logos, grey bars for real objects.
- Bounce and overshoot on a calm page.
- A metaphor the page never explains.

## Before you show it: the checklist

- [ ] Someone could tell what the product is and who it's for within 5 seconds (or the first scroll,
      on a studio or brand page).
- [ ] The page has one idea from the product's world, and it reaches the footer.
- [ ] One rule (material, line, colour, shape or drawing hand) holds down to the smallest component.
- [ ] One to three set pieces carry the page; the rest is plain and calm.
- [ ] It passes the flatness check: scale, depth, committed colour, something alive, and a first screen
      a designer would screenshot.
- [ ] The motion tells the story (opening, held scenes, hand-off, ending) and none of it is
      decoration; there's a reduced-motion path.
- [ ] Each screen has a reading order, and the blur test confirms it. No illustration out-shouts
      its headline.
- [ ] Nothing floats over the hero image.
- [ ] Every illustration takes the page's colour: nothing is the opposite value of its ground.
- [ ] Each image reads correctly on its own, explains its own section, and the metaphor is taught
      before the page relies on it.
- [ ] Real photos for people and real logos for brands; no initials, letter circles or typed logos.
- [ ] No `back.out`, `elastic`, `bounce` or overshoot in the code, unless the page is playful.
- [ ] Text on photos passes 4.5:1 against the pixels behind it.
- [ ] Every asset belongs to one set: one light, one palette, one grade. Nothing looks generated at
      full size.
- [ ] The interface is restrained and exact: 5 to 7 type sizes, one radius family, contrast at least
      4.5:1, one action colour, space between groups 3× the space inside them.
- [ ] No dead space: every empty area frames something.
- [ ] Copy is inside its word budget, in a real voice, with no hype words and no invented proof.
- [ ] Nothing from [tells.md](references/tells.md), including the second default.
- [ ] At 2× zoom: edges line up, gaps are even, no word sits alone on a headline's last line.
