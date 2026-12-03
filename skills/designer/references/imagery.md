# Imagery

## Product UI: the main image on most strong pages

Real product UI is the hero image on 13 of 15 strong SaaS pages and 10 of 14 dev-tool
pages, and in the first viewport on 8 of 14 AI pages. How the best pages stage it:

1. **Large, flat and cropped.** A real screenshot 900–1280 px wide, cut off by the fold or
   by the edge of its panel (Attio, Mercury about 1000 px, Linear full width, Notion).
2. **A working component instead of a screenshot.** Cal.com's booking widget with a date
   selected, ElevenLabs' voice demo with a Play button, Lovable's prompt box, Vapi's talk
   button. If the product has an obvious "try it" moment, put that in the hero.
3. **Bleeding or tilted.** The window runs off one edge (Clay, Stripe), or tilts in 3D
   with a soft glow (Linear). Use tilt sparingly; flat is the norm.
4. **UI pulled apart.** 1–3 real pieces lifted off the screenshot and floated over or
   beside it, overhanging the edge by 20–60 px with a soft shadow (Evernote, Superhuman,
   Bevel's "45 bpm Daytime HR"). Each piece must show a real feature. Made-up toast chips
   ("Invoice paid $4,500", "Client Satisfaction 98%") are a tell.
5. **UI drawn over a photograph.** Revolut draws a 1 px phone outline over a portrait, with
   the balance and a transaction card inside. Oura lays glass widgets over a bedroom.

**Content inside the UI** is dense and real-looking: real names, real log lines, real
numbers, a little mess ("100, growing / use tuesday.ai, v manual / 180/employee, too $$").
On dark pages the UI is often dimmed or faded at the edges so the type reads over it.

**AI products: show it working.** 10 of 14 strong AI pages show intermediate states:
"Read brand-guidelines.pdf · Thought 6s · Generating" (Cursor), "Checking calendar tool
details" (Perplexity), a half-typed prompt with a caret, connectors marked READY, a run
counter. A finished, static answer, or no product at all, is what weak pages show.

**Generative products: caption outputs with their prompts.** A small "Prompt" label, the
full prompt at 14–16 px, then a category (Runway's gallery).

**Put the UI on something with character, not a gradient.** A painting (Cursor's oil
landscapes, Intercom's autumn painting), a photo (Retool's sky), paper (Craft's torn
notebook), a 3D render, a hard-edged colour band. Inside a framed art panel, the radius is
4–12 px.

**Code is a first-class image** for developer products (7 of 14): tabbed by language or
task, plausible keys and output, a copy button, 13–14 px mono, a link to the repo. Never
lorem in code.

## Device frames

- **Laptop mockups: none** in any strong slice. The pale dashboard in a laptop plus a phone
  appears only on weak pages (Airwallex, old Wise). The MacBook + iPad + iPhone trio
  appears only on Craft's old site, which its redesign dropped.
- **Mac apps:** a bare macOS window with traffic lights, 900–1100 px wide (65–75% of the
  window), often cut by the fold, on a backdrop with character: a painting, paper, a photo,
  a warm wash. 5 of 5 strong Mac-app pages.
- **iPhone apps:** a realistic current-generation frame (Dynamic Island, side buttons), on
  8 of 8 strong pages that show phones.
  - A whole phone is 560–660 px tall (62–73% of the viewport), about 300 px wide.
  - In card grids, the card's bottom edge crops the phone so only the top 55–75% shows.
    The screen's header, where the meaning is, stays in view (Family, Arc, Bevel, Norma).
  - Show 1 phone or 3, rarely 2 of the same size. Flat and front-on by default; a 3-up can
    turn the side phones about ±20°.
  - Old frames (an iPhone 6 with a home button) read as dated.
- **Physical cards** (fintech): rendered at a 15–40° tilt in real materials (metal, matte),
  lit like jewellery (Slash), or lined up as tall renders (Revolut).

## Illustration

- **One language for the whole site, drawn from the brand or the product.** No strong page
  mixes illustration styles, or flat and 3D in one section. Examples:
  - Notion: black ink drawings of people, one spot colour, used on every page.
  - Linear: 1 px white wireframe isometric drawings, each captioned "FIG 0.2" in mono.
  - Claude: ink line work plus terracotta cut paper.
  - Mistral: pixel blocks from its pixel logo, pixel icons, a pixel cat.
  - Family: chunky flat characters with no outlines, dot eyes, black "noodle" limbs, about
    6 colours.
  - Figma: flat geometric shapes with 2 px black outlines and drawn-in cursors.
  - Wispr: a hand-drawn marker layer (underlines, rings, sun rays) over clean UI.
- **Line art can explain**, not just decorate: Mercury's bank-custody diagram, a Venn of the
  product family.
- **Never:** isometric 3D clip art, flat "corporate Memphis" people on sofas, knots and
  abstract shapes unrelated to the product, stock 3D monoliths.

## Photography

- Atmospheric, not stock. Natural, directional light with real shadows. Tight crops on
  faces, hands and products. A warm, slightly desaturated grade, or clean and bright.
- One person in a real setting beats a smiling cut-out with props (Bonsai's portrait with
  monstera leaves). Let the photograph carry the frame: don't float UI cards over it (reviewers
  reject that; see tells.md #18).
- **Products** sit in a real setting or under one deliberate studio light: Oura's ring in
  macro on linen, Daylight's device in grass, Ghost's box with a single rim light, a jar in
  real hands. Never on white with a generic drop shadow.
- **User photos and user-made content as proof:** Bevel's wall of 14 user photos,
  Partiful's 24 real event posters.

## 3D objects

- One object per section, large (300–450 px), carrying one idea: a textured padlock for
  security (Wise), a chrome shield, a glass envelope for email (Resend).
- Photo-textured or matte reads as considered. Glossy generic 3D (isometric blobs, blue
  clay shapes) reads as stock.

## Icons

- **Small line icons:** 16–20 px, a 1.5–2 px stroke, in the text colour, before card titles.
- Or in a 28–32 px tinted or bordered square (dev tools), or a 40–48 px tinted square or
  circle (fintech), always with a 2–5 word label.
- Or drawn in the brand's style (Mistral's pixel icons).
- Or **none at all**: 5 of 14 AI pages and Linear use almost no feature icons.
- **Never:** icons in gradient or rainbow circles, coloured tiles in a different colour each,
  emoji as icons, a decorative icon trio as the main proof.

## The signature move

Every strong page has one visual idea you'd recognise with the logo hidden, repeated at
least 3 times, taken from the product's world:

- a drawn grid with registration marks (Vercel, Attio, Cal.com)
- a caption system (Linear's "FIG 2.2", numbered chapters)
- a house illustration style (Notion's ink, Claude's cut paper, Mistral's pixels)
- a product element inside the headline (Superlist's checkbox, Pitch's avatars)
- a material metaphor (Craft's torn paper for notes)
- the product's input as decoration (Wispr's transcript on a curved path)
- a shape (Arc's scalloped stamp edges, Twenty's chamfered button corners, Greptile's
  interlocking chevron buttons)
- a proof device (Stripe's live GDP counter, Ramp's metric wall)
- user-made content as the illustration (Partiful's posters)
- **the brand's own name**: an animal, plant or object in the name, drawn as a mascot or
  motif in the page's style. Family's characters, Phantom's ghost glyph, a quokka peeking
  over the hero's code window. It gives a technical product personality; keep it small and
  repeat it (the logo, the hero, the final call to action)

**Small delights:** 12 of 15 strong consumer pages have at least one non-functional
detail: an app icon as a die-cut sticker, named multiplayer cursors, a ticket, a loader
counting to 100%, a sound toggle, a live local clock, a "now playing" widget.
