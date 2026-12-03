# Creative direction: the idea and the plan

A creative director decides what the page is about before anyone draws a box. This file is how to do
that: find the idea, test it, turn it into a world with one rule and a few set pieces, and write the
plan the production follows. Every example is from the 190-site study; look at the site's frames with
`board_design_guide` (`<site>` for all of them on one sheet, `<site>/frames/NNNN.jpg` for one) when you
need to see it.

## Start from the product, not a layout

Write down, before anything else:

- what the product does, in one sentence, and the one thing it does that others don't;
- who it's for, and what their world looks like: their desk, their tools, their day, what they make;
- what the product makes or touches: an invoice, a transcript, a chart, a garment, a slide, a coin;
- what the name suggests: an animal, a material, a place, a time of day, an object, a pun;
- what every competitor's page looks like, so you know what to avoid.

That list is where the idea comes from. A layout is never where it comes from.

## Where ideas come from

Generate at least three candidate ideas, each from a different source.

| Source | How it works | Examples |
| --- | --- | --- |
| The name | Make the name literal, or use it as the material everything is made of | Air (a sky, glass lettering), Clay (clay toy world), Craft (torn paper), Jeton/token (discs), Daylight (a day into night), Base (a square block), David (marble, gold), Duna (dunes), Hermes (one-ink engravings), Little Amps (a music gig) |
| The product's artefact | Show the thing the product makes as a physical object, or let the page be that thing | Acctual (the invoice as paper in scenes), Extra (the page is an email), Chronicle (the page is a deck), Monologue (the page is a dictaphone), Kalstore (a calendar sheet) |
| The product's behaviour | The page does what the product does | GSAP (the headline performs the animation), Spade (merchant names un-scramble), Daylight Computer (page lighting changes like the screen's two modes), Antimetal (noise settles into a graph), Inkwell (one image set rearranged by scroll) |
| The product's interface | The page wears the product's own UI grammar | Clipo and Affinity (selection handles, named cursors), FLORA (node canvas as hero), Ditto (tags and tracked changes as decoration), Linear (figure numbers like an engineering document) |
| The user's world | Set the page where the users live and work | Acctual (desk, bench, cafe), Lassie (a tired doctor, blurred nature), Joby (a commuter at a cabin window), Faculty Department (people in their own rooms) |
| A borrowed format | Take the form of another genre | Kinfolk and KOBU (a magazine), Museum of the Human Web (a museum), Oatly and Claude Type (a fashion lookbook), Antimetal (a research journal), Cassette (a zine), Nite Riot (film credits), General Intelligence Company (a video game), Acquired (a record shelf) |
| The category's opposite | Pick what the category never does | Graza (acid lime, not olive gold), Duna (an oil painting on compliance), Midday (colourless calm in loud fintech), Claude (hand-drawn ink in a field of gradients) |
| A character | A mascot drawn from the logo or the name, present everywhere | DICE (the die), MetaMask (the fox), Parker (a moustached strategist you "hire"), Cloudstudio (a googly-eyed worker), Busy Bee (a bee guiding you to the field), Berd (ugly toy agents) |

## Push for the bold idea

Of the three concepts, make one the bold one: bigger, stranger and more alive than feels safe. Then:

- **Set aside the idea every agent would have first.** Write it down so you can see it: a field guide for
  an animal name, a garden for a plant app, a vault for a bank, a rocket for a launch. In testing, two
  designers working apart both chose the field guide for Quokka, and the reviewer found both flat.
- **Pick the concept with the most life,** not the one easiest to get right. A concept that only works as
  cream paper, a serif and hairlines is the second default with a theme on top.
- **Don't copy the worked example below.** A day turning to night is a strong move, but once agents
  learn it, it becomes the next default. Use it only when time of day really comes from the product.

## A worked example: an idea that carries the whole page

Quokka is a small data-fetching library for React. Its name is an Australian marsupial famous as "the
happiest animal". After a flat first round, one designer told it as **one happy day on Rottnest
Island, the quokka's home**, and the reviewer called it "absolutely genius":

- **The promise and the world are one idea.** The headline "The happiest way to fetch in React." comes
  from the animal, and the page shows the animal's happiest day.
- **Time is the story.** Each section is the sky at one hour, labelled with the time and a small sun dial:
  06:40 sunrise for the hero, 09:00 how it works, noon over turquoise water for the features, 15:30 tag
  invalidation, 18:40 golden hour for streaming, 20:15 dusk for TypeScript, and 22:00 night for "Ship it
  before sunrise." At night the sun becomes a moon.
- **Real images make the world.** Four generated photographs (a quokka basking at sunrise, noon water from
  above, a quokka watching the sunset, a quokka under the Milky Way by the lighthouse) carry it. Without
  them it would have been a drawn sun on a flat colour.
- **The interface stays plain and loud.** Heavy Bricolage Grotesque headlines, simple cards and real code,
  over a sky that changes colour section by section.
- **It's built for motion.** The sky can shift with the scroll, the dials turn, birds cross and stars fade
  in, so the visitor scrolls the day forward.

What to learn from it: one story that every section belongs to, told through real imagery, with colour as
time, and a promise taken from the product's own name.

## Judge the idea

Keep an idea only if it passes these. Most first ideas don't.

1. **It explains the product.** You could remove the logo and still guess what the product does. An
   idea that is only a mood (calm, premium, futuristic) fails.
2. **It is a behaviour, not a decoration.** Daylight Computer's lighting changes because the product
   has two modes. Seed's capsule opens because the claim is about digestion.
3. **It can reach the footer.** Ask what the idea does in the pricing section, the FAQ and the footer.
   If it has nothing to do there, it will die after the hero.
4. **The brand invites it.** A name-world works when the name has imagery (Air, Clay, Jeton). A mascot
   works when the brand can be playful. Don't force either: a literal pun or a bolted-on mascot is the
   next cliché.
5. **It fits the ambition setting.** A B2B sign-up page can't spend its first screen on a riddle.

## Turn the idea into a world

- **One environment.** Decide where the page takes place and keep the visitor there: a sky, a desk, a
  landscape, a basement, a page of a journal. Sections are places in that world, not boxes on a canvas.
- **Light and colour as time or place.** Many of the best pages change their light as you scroll: day to
  night (Air, Daylight, Legend), dawn to night to dawn (Mixpanel), cabin to sky (Joby), a dark room for
  the problem and a warm room for the answer (Eat Real Food), paper to lilac to ink (Mercury).
- **The interface stays plain.** The world carries the colour and the feeling; the type, buttons and
  cards stay quiet and exact, and take on the one rule.

## The one rule

Pick one rule and apply it to everything, down to the smallest component. It is what makes a page feel
owned.

- **A material:** Clay's matte clay, Craft's torn paper, Jeton's discs, Legora's frosted glass slabs.
- **A line:** CTRL's 2 px black outline on buttons, inputs, FAQ, coins and the phone frame.
- **A drawing hand:** Claude's black brush line with one orange; Notion's line art; Humble's paint.
- **A colour:** re_'s red on every piece of type; Nike After Dark's red light on black.
- **A shape from the logo:** Coda's squircle, Navigate's arrow tag, Pally's ring of dots, Base's square.
- **A treatment:** Hermes thresholds all art to one blue ink; Monologue grades every image teal with scan
  lines; Pally gives every portrait one duotone.

Write it as a sentence the whole team could follow: "Everything is made of matte clay, lit from the top
left." Then check the footer, the form fields and the icons against it.

## Set pieces

Choose one to three moments that carry the page and that no template has. Spend most of the effort
there. Examples: Ramp's chaos to calm; Ease's seven lines merging into one; Antimetal's chart drawing the
gap that is the problem; Atlas Card's glass card falling into a city and becoming the sign-in panel;
Extra's hero film shrinking into an email attachment; Acquired's vinyl sliding out of the sleeve. The
rest of the page is plain: a hairline FAQ, a simple grid, a short footer.

## The storyboard

Plan the page as a film before building it (the techniques are in [film.md](film.md)):

1. **Opening** (0 to 5 s): what the visitor sees first, and whether it's a title sequence, a scene or a
   headline.
2. **Scenes:** each section as a scene. For each, what is held, what changes as you scroll, and what
   argument the change makes.
3. **Hand-offs:** how one scene becomes the next (an object shrinks into the nav, a colour floods the
   screen, a film becomes a card).
4. **Ending:** how the page returns to the opening (the hero object again, the same sky at night) and
   where the final action sits.

On a design board, draw the storyboard as a strip of frames, one per scene, with the scroll position
under each.

## The plan, written down

Before making anything, write the plan in the project (`design/plan.md`), with every decision you made
and its reason:

- **The idea**, in one sentence, and where it comes from.
- **The world** and its light, and how the light changes.
- **The one rule.**
- **The set pieces**, one line each.
- **The storyboard**, scene by scene.
- **The interface system:** type pair, scale, palette (world colours and interface colours), radius,
  spacing, the one button, the one card.
- **The asset list:** for each asset, what it is, how it will be made (generated, rendered, filmed, drawn,
  the product's own), its art direction, its treatment, and its size.
- **The ambition setting**, and what that means for the first screen.

## The ambition dial

| Setting | Fits | First screen | Where the world lives |
| --- | --- | --- | --- |
| Quiet | B2B tools that need sign-ups, regulated products, docs | Product clear, action in reach | Imagery, one set piece, the voice |
| Confident | Most SaaS, consumer apps, AI products | Product clear, a strong scene behind it | A held opening, two set pieces, a world through the page |
| Show | Launches, consumer brands, studios, campaigns, editorial | Can be a title sequence, a wordmark or a scene | The whole page is the world |

**When nothing says how bold:** default to Confident, and to Show for consumer products, launches,
brands and anything with a character. Choose Quiet only when the page's job is plainly sign-ups for a
business tool. When in doubt, go one step bolder: in testing, the safe setting produced the pages the
reviewer called flat.

## New clichés to avoid

The method can produce its own clichés. Watch for:

- **The second default:** cream, a serif headline, mono labels, hairlines, and no world. Restraint is
  not an idea.
- **Pun-literalism:** turning every name into a world, even names with no imagery.
- **Mascot by default:** a character the brand doesn't invite.
- **Everything pinned:** when every section is held and scrubbed, none of it means anything.
- **The generated look:** a world made of mismatched AI images, or one image style that every AI site
  now has (soft 3D pastel blobs, glossy isometric scenes).
- **A world that stops after the hero.**
- **The day-to-night arc everywhere:** strong once, a default if every page does it.
