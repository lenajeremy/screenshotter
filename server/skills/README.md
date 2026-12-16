# Glassine's design guide

The design skills every Glassine agent can read, through the MCP tool `board_design_guide`
(src/board/design-guide.ts). The build copies this folder's text into `dist/skills`, so it ships
inside the app and works offline.

| Skill | What it does |
| --- | --- |
| [website-design](website-design/SKILL.md) | The whole job, from a request to a finished design on a board (and code, when asked). The agent makes every creative decision itself and explains each one in a board comment |
| [designer](designer/SKILL.md) | Good design (the interface, measured on about 100 pages and 24 live sites), creative design (the idea, the world, one rule, set pieces, the page as a film, making assets), and the 17 styles as directions, each with the decisions it asks for |
| [product-illustration](product-illustration/SKILL.md) | Product illustrations built in HTML and CSS to the standard of Stripe, Raycast and Linear |

[glassine.md](glassine.md) is the short list of what Glassine can do (Liquid Glass, effects, shaders,
vectors, components, prototypes), with how an agent asks for each. Agents get it with the guide's
index, or with the first skill they open. **When Glassine gains something agents can use, add a line
here.** `scripts/board-test.ts` checks that everything it names exists and that it stays short.

## Where it comes from

This is Glassine's edition of the skills in the original skills folder (`~/Desktop/skills`), which
stay as they are. The differences:

- **The agent decides.** Where the originals ask the person to choose (a style, a flavour, a
  concept, an approval at each gate), these make the agent choose, from the product and the
  guidance, and write the choice and its reason in the plan and in a board comment. The person
  steers by commenting, and the alternatives stay on the board.
- **Glassine's tools only.** Images come from `board_generate_image` (or `gpt-image:` /
  `nano-banana:` sources), photos from `unsplash:`, live sites through `board_import_website`.
  Nothing depends on one person's Mac (no Agentman, no fixed paths).
- **Paths are guide paths.** Every path is read with `board_design_guide { path }`.

## The library

The pictures and studies the skills cite (frames of 190 sites' scroll recordings, 2x screens of 59
illustration pages, the style sample sheets, the examples' renders, the studies; about 2 GB) are not
in the app. They're in the Glassine project's bucket on Pier under `design/`, and the server
sends each at `glassine.thesunset.live/design/<path>` (server/src/site.ts). `board_design_guide`
fetches one when an agent asks and keeps it in the cache.

To change the library, edit the research folder and run `node scripts/deploy-design-library.mjs`
(`--check` first to see what would go up). Only new or changed files are sent, and the list goes
last.

To change a skill, edit it here. If the change is to the design knowledge rather than to how the
job is run, make it in the original folder too.
