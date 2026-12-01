# The critic

The designer can't judge its own work: it made every choice and sees what it meant, not
what's there. So each review pass goes to a fresh critic that didn't make the design and
sees only the pictures. Use a new critic for every pass, so it isn't anchored on the last
list.

## Pictures for the critic

Export full-size pictures for each pass into the project's `design/review/pass-<n>/` (give
`output` as an absolute path: Glassine's server doesn't run in your project). Use `board_export`,
not `board_screenshot`: screenshots are shrunk to 1400px on their long side, which hides
exactly the details the critic is looking for.

- **The whole artboard** at scale 0.5, for rhythm and balance from top to bottom.
- **Each section** at scale 1.
- **Close-ups at scale 2** of the parts of each section that carry detail: the nav, the
  headline block, buttons, a card, a row of logos, the footer. Export the layers inside
  the section, each no wider than about 720px, so the picture stays sharp when read.

```
board_export { board, nodes: ["<artboard>"], scale: 0.5, format: "png", output: "<project>/design/review/pass-1/whole" }
board_export { board, nodes: ["<section>", "<section>"], scale: 1, format: "png", output: "<project>/design/review/pass-1/sections" }
board_export { board, nodes: ["<headline block>", "<nav>", "<card>"], scale: 2, format: "png", output: "<project>/design/review/pass-1/close" }
```

**For the coded page** (step 9), picture the running site instead: bring it onto the board with
`board_import_website` at each width (1280, 1440, 1512, 1728, 1920 and 390) and export those
artboards, and, with a browser you can drive, viewport shots at 1280×800, 1440×900, 1512×982,
1728×1117, 1920×1080 and 390×844, frames mid-scroll through every held scene, and 2× close-ups of
each illustration. Name each file with its size and scroll position.

## Starting the critic

In Claude Code, use the Agent tool (a general-purpose agent). Other agents: whatever
starts a separate agent with its own context. Fill in the brackets:

```
You're a design lead at a top product design studio, reviewing a landing page design
before it goes to the client. You didn't make it. Find everything that's wrong with it.

The brief: <the brief from step 1>

The plan: <design/plan.md: the idea, the one rule, the set pieces, the storyboard>

The standard: read Glassine's design guide with the board_design_guide tool: path "designer"
(good design, creative design, the five tests, the checklist), "designer/references/tells.md",
and "Writing" in "website-design". The page must meet all of it: go through the five
tests, the checklist and every tell, item by item. Judge both layers: the interface must be
exact and restrained, and the world must carry the plan's idea and rule from the first frame to
the footer, with assets that belong to one set and nothing that looks generated.

The pictures (open every one; the close-ups are at 2×, so look at the details):
<every file in design/review/pass-<n>/, with what each one shows>

Check these one by one on every section, because a demanding client rejects each of them:
1. The reading order. Say what your eye lands on first, second and third, then blur the
   picture in your mind (or squint): does the loudest thing match the order the section
   needs? An illustration must never out-shout its headline.
2. Colour. Is every illustration made from the page's own colours, one step off its ground?
   A white card on a dark page or on a photo is a fault.
3. The hero image. Anything floating over it (cards, chips, toasts, check lists) is a fault.
4. Realism. Each illustration is one screen a real product would show, not a collage of
   cards; people are photos, not initials; brands are real logos, not names typed in a font;
   objects are real (a receipt has items and a total), not grey bars.
5. Legibility of the idea. Would a stranger understand each image on its own? Does each image
   explain its own section's headline? Is the page's metaphor shown plainly before the page
   relies on it?
6. Text on photos: does it read against the pixels behind it?
7. For a coded page: does every background cover its section at every window size? Does
   anything bounce or overshoot on a page that isn't playful?

Return a numbered list of every problem, worst first, however small. For each one: where
it is (section and element), what's wrong, and the fix, in one or two plain sentences.
Look at alignment, spacing, type sizes and line breaks, contrast, hierarchy, consistency,
copy, and anything that makes the page look generated or unfinished. No praise and no
summary.

Return "NOTHING" only if you would put your studio's name on this as it is. Before you
do, look at every close-up again.
```

Without a way to start a separate agent, review it yourself with the same brief. Open
every picture and write the list as if someone else had made the design.

## Using the list

- Fix every item, then export the next pass and start a **new** critic.
- If you think an item is wrong, you need a reason a top designer would accept. Keep it
  for your report to the person, and don't count it as fixed.
- Stop when a critic returns NOTHING.
- If the same item keeps coming back because the board can't do it, stop looping on it
  and name it in one line when you report.
