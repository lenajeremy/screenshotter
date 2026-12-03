---
name: product-illustration
description: How to make product illustrations in code (HTML, CSS, SVG) as good as Stripe's, Raycast's and Linear's. Covers product windows and panels, bento cards with live UI, layered desktop scenes, callouts and connectors, node and workflow graphs, architecture diagrams, charts, and isometric line art. Built from a study of 407 illustrations on 59 of the best product pages, each measured from its real computed CSS, 2x screens and scroll recording. Use whenever you make the visuals that show a product or explain a feature on a website, landing page, launch post, deck or design board, alongside the designer and website-design skills.
---

# Product illustration

The visuals on a product page that show the product or explain an idea, built in code: a launcher
window with real results, a checkout wired out to the numbers it explains, a Slack thread over a faded
board, a workflow canvas, an architecture figure, a chart with one event, an isometric stack. Not
screenshots, not stock 3D, not a mesh gradient with a lonely card.

This skill comes from a study of 59 pages (all six Stripe product pages, Raycast, Linear, Loops,
Railway, Hex, incident.io, Ramp, Warp, Neon, Vercel and more): 407 illustrations, 281 of them built in
code. For each one we pulled the real computed CSS, 2x crops and frames from the scroll video. The
references hold the measured values and tested recipes. This file is the core.

## How it fits with the other skills

- **designer** decides the page's idea, world and one rule. An illustration lives inside that world:
  Railway's windows sit on its painted dusk sky, with a train on a rail tying the chapters; Tines' frosted
  window shows its flower beds through the blur. Read the designer skill first, then use this one to make
  the illustrations.
- **website-design** runs the process, with you making the creative decisions. Illustrations are made at
  its design stage, on the Glassine board, as live HTML (`board_write_html`), then moved into the code.

## What to read, and when

Read only what the step needs, but the study step below is not optional.

| When | Read |
| --- | --- |
| Always | This file |
| Deciding what to show, writing the data | [content.md](references/content.md): the moment, the story sheet, names, numbers, type inside the UI |
| Placing layers, crops, fades, callouts | [composition.md](references/composition.md) |
| The background, light, shadows, glass, texture | [stage-and-light.md](references/stage-and-light.md) |
| Windows, cards, phones, chrome, borders | [frames.md](references/frames.md) |
| A diagram, graph, chart, map or line drawing | [diagrams.md](references/diagrams.md) |
| Making it move | [motion.md](references/motion.md) |
| Writing the code | [recipes.md](references/recipes.md): the recipe library and the assembly order |
| Reviewing, or when it looks flat | [principles.md](references/principles.md): what separates the best, the mistakes, the full checklist |
| Seeing the real thing | [gallery.md](references/gallery.md): every page, best first, with where its screens are |
| Starting from working code | [examples/](examples/): six builds, one per technique family |

Every path here is read with `board_design_guide` (this skill's files as `product-illustration/references/recipes.md`).
Every reference cites screens as `slug sNN` (`linear-app s04`, or by name, `Linear s04`): open them with the
same tool, which fetches them from Glassine. A value means more once you have seen it.

## What the study found

1. **The best are built in code.** Every page scoring 8 or more builds at least 60% of its
   illustrations in HTML, CSS and SVG (90% across that tier). None of the 15 pages that build less than half
   in code scores above 7. Live text stays sharp at 2x, states can change, and the art can move.
2. **The picture explains itself.** Annotation inside the picture is the strongest single separator:
   77% of top pages draw the relation (a connector, a pill with the value, a callout), against 41% of the
   rest. Stripe Tax blurs the unknown tax, then runs a dot, a line and a "US$2.05" pill out of the card to
   a postcode node. Without the callout it is just a checkout.
3. **One story, not a feature grid.** The top pages invent one world and keep it. incident.io's
   INC-22189 runs from the lock screen in the hero to the on-call phone to the Slack thread. Linear's
   `vehicle_state` bug is in the hero issue and in the Slack request below it.
4. **The numbers check.** Stripe's terminal: Mocha Latte US$5.50, loyalty −US$0.55, tax US$0.51,
   total US$5.46. It adds up. Polar's "Gross margin 61%" is (18,437.09 − 7,106.83) / 18,437.09. AI mocks
   use round, happy numbers.
5. **One thing wins.** Each scene has one hero object: the brightest, sharpest, nearest thing *inside
   the illustration*, with the biggest shadow and the only saturated colour. Everything else is dimmed,
   faded or smaller. The illustration as a whole takes its place in the section's reading order (the
   designer skill, Part 2 #5): it never out-shouts the headline it proves.
6. **The picture leaves its frame.** 58 of 59 pages crop the product off an edge, and most fade it into
   the page with a mask. At most one smaller layer crosses the main frame's edge, and only one the
   product itself would show at that moment, as the result of what happens in the main frame (the toast
   after Commit, the menu that was opened). Never a loose chip or a sticker.
7. **Depth is graded.** Tinted shadows, several layers, negative spread, a scale of sizes. On dark
   pages: hairlines, a top highlight, opacity steps and masks instead of black shadows.
8. **The UI is made from the page's colour.** Linear's page is #08090A and its panels are #0F1011 and
   #101112, one step lighter, with 8 to 12% white hairlines; boards fade into the black under masks;
   the only colour is a yellow status icon, a red Bug dot, a teal chart. The stage is lit in the brand
   colour, and the UI borrows it once (a meter, a selected border, a glow behind the key number). In our
   own test the reviewer's verdict on white cards on a dark blue page, and white windows on a photograph,
   was "it sticks out like a sore thumb": the eye goes there first and skips the headline. The same
   windows, one step off a light page, "blend with the rest of the page", and were praised.
9. **Motion is the explanation.** The connector draws, the values pop in money order, the field fills,
   the deploy prints its log. Decorative float and bounce never carry a top page.

**Where you can beat the best.** Even the top pages fail at four things: text too small to read
(flagged on 11 of 13), too little contrast (11 of 13), empty boxes at rest that wait for a scroll trigger
(9 of 13), and crops that cut the word that matters (5 of 13). Get these right and your work is better
than theirs.

## The process

### 1. Write the claim

One sentence of product truth that the picture proves: "Tax is worked out from the postcode at
checkout", "One Slack message becomes three issues", "Every deploy is a preview with its own URL". If you
can't write it, don't draw yet. A mood ("fast", "secure", "AI-powered") is not a claim.

### 2. Choose the form from the claim

| The claim | The form | Look at |
| --- | --- | --- |
| It does the job | The product's own UI, frozen mid-action | hex-tech s02, attio-com s00 |
| This input gives that result | Cause and effect in one frame: input, a drawn link, output | stripe-com-tax s00, stripe-com-radar s03 |
| Money or data moves from A to B | A callout chain with values on the wires | stripe-com-connect s00 |
| It works where you work | The product inside Slack, a terminal, the Mac desktop | linear-app s04, incident-io s01, cursor-com s00 |
| It connects to your tools | A hub with real logos and data on the wires | cal-com s08, clickup-com s09 |
| Automations run themselves | The product's workflow canvas | loops-so s02, attio-com s05 |
| Your stack in one place | The product's architecture canvas | railway-com s03, render-com s00 |
| How it works inside | Nested boxes, labelled arrows, one callout | neon-com s09 |
| We cut cost or prevent failure | Before and after, the same input shape | neon-com s10, trigger-dev s05 |
| Parallel work at scale | A status grid | www-warp-dev s00 |
| Chaos before, order after | Crossing wires between real artefacts, then the calm state | ramp-com s06 to s08 |
| An abstract quality (fast, extensible) | Isometric line art with a figure caption | linear-app s02, www-raycast-com s15 |

If the product has a canvas, rebuild that canvas with its chrome. A drawing about the product loses to a
rebuild of it.

### Required before you design: study the references

Don't skip this. In testing, agents that only listed the folders made generic illustrations.

1. Open [gallery.md](references/gallery.md). For every illustration you plan, pick 2 or 3 reference
   illustrations of the same form (the table in step 2 names good ones).
2. For each pick, read its section in `<slug>/illustrations.md` (stage, frame, content, light,
   composition, annotation, motion, the real CSS and a recipe), and open its screen (`<slug> sNN`) to see
   it. Look closer at the detail you want to learn (`maxEdge` up to 2000).
3. Read the theme references the illustration needs: always [content.md](references/content.md) and
   [composition.md](references/composition.md); then [stage-and-light.md](references/stage-and-light.md),
   [frames.md](references/frames.md), [diagrams.md](references/diagrams.md) or
   [motion.md](references/motion.md) as it applies.
4. Put the reference screens on the mood board, and write one line per illustration on the board: its
   claim, its form, and the references (`slug sNN`) it learns from.

### 3. Fill in the story sheet

Before any HTML, write the scenario (template in [content.md](references/content.md) 5.2.1):

- **one invented company**, fitted to the buyer: a coffee roaster for a payments product, "Acme" when the
  viewer is the tool's own user;
- **one or two people**, written the way each surface writes them (full names in records, handles in
  chat), from several cultures, **each with a photo**: generate one consistent set of portraits with
  GPT Image (same light, same crop), or use Unsplash. Never initials in a circle;
- **the real brands in the story**: every integration, vendor and tool it names (Slack, NetSuite,
  Figma, AWS, Gmail) gets its real logo, SVG from simple-icons or the brand's press kit. Never a letter
  circle;
- **real ID formats**: INC-22189, ENG-926, commit `3f9a2c1`, `sk_test_…`, Visa 4242, ISO timestamps;
- **3 to 5 numbers that compute**, odd and specific, with every total, percentage and fee derived;
- **one awkward truth**: a failed row, a bounce, a red −27%;
- **the frozen moment** and **the one readable line** (16 to 28px, full contrast);
- **what carries over** to the next illustration on the page.

Every name and number in every illustration on the page comes from this sheet.

### 4. Set the house system, once per page

One of each, used by every illustration on the page:

- **one shell**: the window or card component, with its chrome, radius and edge;
- **one shadow scale**: small for pills, medium for cards, large for the hero;
- **one radius family**, nested (outer = inner + gap: Framer's 25px outer, 15px inner, 10px gap);
- **one accent**, spent only on the thing being explained;
- **three type voices**: the product's own UI sans at 11 to 14px, mono for anything a machine wrote, and
  at most one display or serif number;
- **one stage language**, from the page's world (see step 5).

### 5. Build the stage

Pick it from the page ([stage-and-light.md](references/stage-and-light.md) 5.2 has the full table):

| Page | Stage |
| --- | --- |
| Light fintech, payments | A built gradient wash in the brand colours, seen through a frosted frame |
| Light ops or finance bento | A warm grey tray, ring only |
| Warm brand hero | A built wallpaper (radials plus blurred discs), with ink-tinted shadows |
| Calm AI or productivity | A muted painting or soft photo behind UI in the painting's own tones |
| Dark developer tool | A lit floor gradient under the hero window, or a tinted painting |
| Dark bento | A dark tray with a faint top spotlight per card, one status glow per mock |
| Diagram or node canvas | A tray with a masked dot grid |

**The UI is made from the page's own colour.** This is the rule users notice first.

- **On a dark page:** panels one or two value steps lighter than the page, with 8 to 12% white
  hairline borders and a 1px top highlight (Linear: page #08090A, panels #0F1011). No white panels.
- **On a light page:** a surface one step off the paper, with a ring and a soft tinted shadow.
- **On a photograph or painting:** the UI takes the image's tones: a dark, slightly translucent
  surface with a hairline over a dark image, a pale tinted one over a pale image. Never a white slab
  on a photo.
- **Every colour inside the illustration is one the page already uses.** A peach avatar, a pure #fff
  card or a black button that appears nowhere else on the page gives the illustration away as pasted
  in.
- **Edges fade into the page** under masks rather than ending in a hard rectangle.
- **The illustration's loudness matches its place in the reading order.** A white card on a dark page
  is the loudest thing on screen, so it is seen first whether or not it should be.

Keep edges visible: dark-on-dark gets its hairline and top highlight, white-on-white its ring. Put
glass only where there is colour behind it. Dissolve the stage's edges into the page.

### 6. Build the product in the DOM

Real HTML at real product scale, using the shell and the story sheet. Truncate with a mask fade, not an
ellipsis. Use `font-variant-numeric: tabular-nums` on stacked numbers.

**As realistic as possible.** A reviewer's words: "I want it to be as realistic as possible."

- **Real logos everywhere a logo belongs:** integrations, vendors, tools, and the customer logo row too.
  A first pass must look real; the person swaps in their own customers later. Don't ask about it. The
  story's own company (the one whose data runs through the illustrations) stays invented.
- **Real photos for people:** avatars, quote authors, chat members. Never initials.
- **The object a claim is about is real.** A receipt has a merchant, items, tax and a total; an invoice
  has its lines. Make it a generated photo or build it in HTML. Never grey bars standing in for it.
- **Show the screen the data lives in,** not the data alone. A list of call sites is the pull request
  with the code at each call site, the service icons and the owners, not a bare table on a photo.

### 7. Compose

- **Name the hero object** and give it full brightness, the biggest shadow step and the only saturated
  colour.
- **Crop** the product off at least one edge: for a hero window, the top at about 57 to 59% of the
  viewport, running off the bottom; in a bento cell, inset 40 to 50px on two sides and bleed off the other
  two, rounding only the visible corners.
- **Fade, don't cut**, on dark pages: mask the last 30 to 60% into the page colour. Stack two masks
  with `mask-composite: intersect` for two edges.
- **One screen, not a collage.** An illustration is one real screen of the product. Don't pile up
  cards of different shapes (a list, a tilted card, a request panel, a toast); no product shows that.
- **Break the frame at most once** per cell, and only with a layer the product itself would show at
  that moment, as the result of what happens in the main frame: the toast after Commit, the menu that
  was opened, the phone that got the notification. It crosses the edge by 14 to 130px, in the page's
  colours, with a stronger shadow (light) or brighter border (dark). It points at the hero object and
  never covers it. Never a loose chip or a sticker.
- **Rank the rest by opacity**: front 100%, middle 55 to 70%, back 20 to 40%.
- **Crop through rows, never through the word or number that carries the point.**
- **Fill the cell.** The art takes at least 60% of its card.

### 8. Annotate

Every illustration gets one annotation. Use the cheapest that works, in this order:

1. a real UI state: a selection ring, a popover, a frozen tooltip, a toast;
2. a pill with the value on a connector, or a chip beside the target;
3. a leader line from a label in the margin, for diagrams (one per view);
4. a cursor or a caret, for "click here" or "typing now".

Labels sit on the exact object, never in a legend. Put the meaning in the label: "US$2.05", "TCP:5432 ·
Private · <1ms", not "Feature". Connectors are 1px in the colour of what they carry, with 8px dot ends;
they route with rounded elbows or one smooth curve, end on something, and never cross by accident.
Callout type is at least 12px: it must be the easiest thing on screen to read.

### 9. Make it move, if it should

Motion carries the claim ([motion.md](references/motion.md)): draw the connector, pop the values in
order, fill the field, type the prompt, stream the answer, print the log, roll the digits. Rules:

- build the finished frame first and animate into it; with `prefers-reduced-motion`, show the finished
  frame; a still at any moment looks complete;
- animate only transform, opacity and filter; move 8 to 24px, scale 0.8 to 1 (never past 1), blur 2
  to 8px;
- 300 to 700ms entrances with a strong ease-out (`cubic-bezier(.2,.8,.2,1)`), 40 to 90ms staggers;
  a story scene runs 4 to 6s, then holds, or loops behind a visible progress bar;
- **no bounce.** No `back.out`, `elastic`, `bounce` or springs that overshoot, unless the page's tone is
  playful. A reviewer: "Animation shouldn't be bouncy"; on a smooth page a bounce "breaks the immersion
  and breaks the flow". Search the code for these before you call it done;
- one thing moves at a time. On dark pages, light moves; on light pages, state moves;
- a demo the visitor can play (a compare slider, a toggle, a scrubber) beats one they watch;
- **a chart with data responds to the pointer:** hover or drag along it to read the value at that
  point, with a marker and a readout. The draw-on is the entrance, not the whole interaction.

### 10. Render and check

Render with Playwright at `deviceScaleFactor: 2`, with animations finished and overlays closed. Look at
it at 1x and crop the details at 2x. Put it next to the reference screens it learned from. Then run the
checklist below. Fix what fails and render again. Expect three or more rounds.

## Recipes to start from

The full library, with every value, is in [recipes.md](references/recipes.md) and section 7 of
[principles.md](references/principles.md). The four you will use most:

```css
/* Light: a shadow scale tinted navy, pulled in with negative spread (Stripe Tax) */
:root{
  --lift-1: 0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3);
  --lift-2: 0 13px 27px -5px rgba(50,50,93,.25), 0 8px 16px -8px rgba(0,0,0,.3);
  --lift-3: 0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1);
  --lift-4: 0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3);
  /* Light, soft: a ring plus a doubling ramp at 5% (Clerk) */
  --ramp: 0 0 0 1px rgba(19,19,22,.05), 0 1px 1px -.5px rgba(19,19,22,.05), 0 3px 3px -1.5px rgba(19,19,22,.05),
          0 6px 6px -3px rgba(19,19,22,.05), 0 12px 12px -6px rgba(19,19,22,.05), 0 24px 24px -12px rgba(19,19,22,.05);
}

/* Dark: depth without drop shadows (Linear, Raycast Pro) */
.panel{background:rgb(15,16,17);border-radius:12px;box-shadow:inset 0 0 0 1px #23252A}
.float{background:rgb(15,16,17);border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 2px 32px rgba(0,0,0,.25)}
.card {background:linear-gradient(137deg,#111214,#0c0d0f);border:1px solid rgba(255,255,255,.06);
       border-radius:16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}

/* Dissolve a board into the page on two edges at once (Linear) */
.dissolve{
  -webkit-mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  -webkit-mask-composite:source-in;
  mask-image:linear-gradient(#000 40%,transparent 90%),linear-gradient(to right,#000 68%,transparent 96%);
  mask-composite:intersect}

/* Frosted double frame: a translucent rim around a white page, over a lit stage (Stripe) */
.rim {padding:6px;border-radius:6px;background:rgba(248,250,253,.45);
      -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 15px 35px rgba(23,23,23,.08)}
.page{border-radius:6px;background:#fff;box-shadow:0 3px 6px rgba(23,23,23,.06)}
```

The callout that escapes the card (dot, line, pill, node) is recipe 6.2 in
[composition.md](references/composition.md). The story sheet and data helpers that keep numbers
honest are 5.2.1 and 5.2.2 in [content.md](references/content.md).

## The examples

Six builds in `product-illustration/examples/`, each for an invented product, rendered at 2x and
compared with the reference screens. Each rebuilds the kind of illustration a top page uses, with its own
names and data. Each has the HTML (`examples/<name>.html`), the render (`examples/<name>.png`, fetched
when you open it) and notes (`examples/<name>.md`): what it shows, the techniques with
their values, what had to be fixed to make it look right, and its checklist result.

| Example | Shows | Learned from |
| --- | --- | --- |
| `dark-glass-window` | A dark glass launcher window with a shadow stack, top highlight, masked fade and plus-lighter pills; a bright card over a dimmed, masked board | Raycast, Linear |
| `light-callouts` | A payments card wired by dashed connectors to role and price pills; a frosted double frame on a gradient field with a toast breaking its edge | Stripe Connect, Radar, Tax |
| `node-graph` | A workflow graph on a dot grid with a selected branch; a dark infrastructure canvas with a deploying service and a live build log | Loops, Railway, Render |
| `figure-diagrams` | An architecture figure with nested boxes, a ghosted branch and one leader callout; a hatched usage timeline with a tooltip | Warp, Neon, Trigger.dev |
| `isometric-line-art` | An isometric stack of planes in fine lines with one lit plane; a blueprint exploded view with leader labels | Linear, Raycast, Shopify |
| `layered-scene` | A desktop scene with a window, phone and terminal crossing its edges; a frosted card on a mesh stage with a receding toast stack | incident.io, Cursor, Mixpanel |

Start from the one closest to what you need, then change the product, the story and the house system.
Two things in the examples predate the rules above, so don't copy them: their avatars are initials
(give people photos), and their customers are invented (use real logos where a logo belongs).

**Rebuilding is fine, copying a site is not.** Seeing an illustration on a top page and making your
own version of it for your product is how this skill is meant to be used. Don't copy a whole website:
its page, its layout from top to bottom, its brand, its words or its assets.

## The tells

An illustration looks flat, cheap, generic or AI-made when it has any of these:

- **One window, whole and centred, on an empty field.** No crop, no overlap, no second layer.
- **A mesh gradient behind a lonely card**, or a new loud gradient behind every tile.
- **Nothing to look at first.** Everything the same size and brightness, and no annotation.
- **Generic content.** Lorem, "Item 1", "John Doe", round numbers, every trend up and green, a smooth
  sine-wave chart with no event or units.
- **Numbers that don't add up**, a legend that doesn't match the picture, a typo.
- **Black shadows on a light page**, one blurry shadow with no ring, or black shadows on a dark page
  where they disappear.
- **Glass with nothing behind it.**
- **A phone that is a rounded rectangle.** Draw the hardware or use the maker's art.
- **Skeleton bars where the content is the point** (code drawn as bars on a code tool, a receipt drawn
  as grey lines).
- **A white card on a dark page or on a photograph.** It sticks out and takes the eye before the
  headline.
- **A collage:** cards of different shapes piled up (a list, a tilted card, a request panel, a loose
  toast). A product shows one screen.
- **A bare list or table on a photo** with no product around it.
- **Initials for people, letter circles for brands, names typed in a font for logos.**
- **Bounce or overshoot** on a calm page.
- **Labels in a legend far from their objects**, wires that end nowhere or cross by accident.
- **An empty box at rest**, waiting for a scroll trigger, or a panel dimmed until it is blank.
- **A crop through the number or word that matters.**
- **Art that says nothing about the product**: a ribbon, a glossy cube, floppy disks for "publish".
- **Stock photos or 3D renders dropped into a page of code-built UI**, or soft raster UI.
- **Mixed voices**: hairline UI next to a heavy-outline mascot, hand-drawn arrows next to engineering
  captions.

## The checklist

Run it on your own render, at 1x and 2x, with animation off and overlays closed. The full version is in
[principles.md](references/principles.md) section 6.

- [ ] I can say the claim in one sentence, and the picture proves it with the caption covered.
- [ ] One invented company and person, reused across the page, moving the story forward.
- [ ] Every number is odd and specific, and every total and percentage computes.
- [ ] There is one awkward truth and one live state (caret, cursor, tooltip, toast).
- [ ] I can name the hero object, and it is the brightest, nearest thing in the illustration with the
      only accent. The illustration as a whole doesn't out-shout the section's headline (blur test).
- [ ] Every surface and colour comes from the page: one step off its ground, never the opposite value
      (no white card on a dark page or a photo).
- [ ] It is one screen the product would really show, not a collage. Any layer that breaks the frame is
      the result of the action in the main frame.
- [ ] Real photos for people, real logos for every brand, real objects for the claim. No initials,
      letter circles, typed stand-in logos or grey bars anywhere.
- [ ] One line reads at 1x without zooming (16 to 28px, full contrast).
- [ ] The product leaves its frame (crop plus fade), and one layer breaks the card edge.
- [ ] No crop cuts the key number or word. The art fills at least 60% of its cell.
- [ ] Edges are rings; shadows are tinted, layered and pulled in (light) or replaced by hairlines and
      highlights (dark); rear layers are weaker.
- [ ] One accent; the stage is lit from the brand and the UI borrows it once.
- [ ] The relation is drawn on the exact object; every wire ends on a node; none cross by accident.
- [ ] The still frame is complete; motion explains something; reduced motion shows the end state.
- [ ] No `back.out`, `elastic`, `bounce` or overshooting spring in the code (unless the page is
      playful). Charts with data respond to hover or drag.
- [ ] Live HTML, CSS and SVG, sharp at 2x. One shell, one radius family, one shadow scale.
- [ ] Next to the reference screens, it holds up.
