# Layout and spacing

Sizes are CSS px at a 1440 px wide window.

## Content width

| Kind of page | Container | Side margins |
| --- | --- | --- |
| Developer tools, SaaS, AI platforms | 1100–1344 (live median 1280; on Mobbin, 10 of 14 dev tools between 1024 and 1280) | 48–170 |
| Consumer apps | 920–1180, default about 980 | 130–260 |
| Fintech and B2B | 950–1250, centred | 95–245 |
| Consumer brands, commerce, studios | near edge to edge | 12–62 (studios 20–40) |

- Inner columns are narrower: subheads 430–620 px, FAQ 560–720 px, single statements
  500–650 px, body text 50–75 characters.
- A wide layout (40–60 px margins) works only if the whole site commits to it, nav included.

## The hero

- The hero is about one viewport tall (live median 1.1× the viewport height).
- The headline's top edge sits 85–216 px below the nav, or about 190–270 px from the top of
  the page (live median 230), so the product starts inside the first viewport.
- The product visual starts 285–720 px from the top, so it shows above the fold. 40–70% of
  the first viewport is product on product-led pages.
- The text block (headline, subhead, buttons) fills no more than about half the width and
  40% of the first 900 px. Attio's is 712 × 380 px.
- **Alignment.** Centred heroes suit a single product with a wide image below (12 of 15
  SaaS, 10 of 15 consumer). Left-aligned text with a visual beside it suits a narrow visual
  (a widget, a portrait window, a phone). Corner-anchored text suits full-bleed media.
  Prompt-box heroes are always centred.
- **Left-aligned text with a wide visual below is the trap.** The text takes the left half
  and the right half sits empty until the visual starts. Strong pages that do it fill the
  right side: Linear puts a changelog link at the right of the headline line, Harvey
  right-aligns its subhead and button, ElevenLabs puts a paragraph at the right. If you
  have nothing that belongs there, centre the stack. Then check the first 1440 × 900
  screen: no quarter of it should be empty without a reason.
- Measured rhythm (see SKILL.md): nav → H1 85–130; H1 → sub 17–38; sub → buttons 27–48;
  buttons 8–16 apart; buttons → visual 76–130.

## Section layouts

Strong pages use **5–8 distinct layouts across 7–11 sections** and never repeat a layout in
consecutive sections. Weak pages repeat one (usually image-left/text-right, or three
centred cards) again and again. The repertoire:

1. **Centred intro + grid:** a centred H2 and one-line intro, then 3–6 cards or one large
   image.
2. **Split header:** the H2 in the left half, a 2–4 line paragraph in the right half, both
   aligned to the same top line. The most common way strong pages break up centred stacks
   (Linear, Attio, Superhuman, Vercel).
3. **Bento:** cards of different sizes in one grid, one often double-width. Gutters 8–24 px
   (8 px only with 32 px of padding inside each card), or 0 with shared 1 px borders.
4. **Full-width product image:** one large UI (900–1280 px wide) under a short heading.
   The product image or code is 2–5× the area of the text beside it.
5. **Asymmetric split row:** text in 30–45% of the width, the visual in 55–70%. About 1:2
   or 45:55, rarely 50/50.
6. **Sticky index:** a sticky list on the left ("Before / In / After the meeting"), content
   scrolling on the right (Granola).
7. **Tabs over one visual:** 3–8 use-case tabs that swap the screenshot below (Attio,
   Clockwise, Norma, Sketch).
8. **Masonry wall:** 8–15 real posts or photos in 3 columns.
9. **Stat tiles or a metric wall:** 3–4 tiles, big number top-left, label bottom-left.
10. **FAQ split:** the heading in the left third, the accordion in the right two-thirds.
11. **Full-bleed band:** a colour field, a photo or a video, used once or twice per page.
12. **Index or table:** a numbered catalogue (Waka Waka's N°0001 list), a pricing table.

## Full-bleed and inset moments

- One or two per page (11 of 14 AI pages have at least one; most have 1–2).
- Typical choices: the hero screenshot at full width, a colour band, a photo, the final
  call to action.
- **Consumer apps inset them:** dark or photo sections as rounded full-width cards, radius
  24–32 px, inset 8–40 px from the window edge (Bevel, Wispr, Norma). Daylight insets its
  hero photo 12 px with rounded corners.

## Drawn grids

4–5 of 14–15 strong software pages draw their layout grid as decoration: 1 px lines at
6–8% contrast that run past the content, with "+" registration marks or small squares at
the corners (Vercel, Attio, Cal.com, Cloudflare). Cell edges are shared by the content.
It makes a plain page look engineered. If you draw a grid, it has to be the real grid the
content sits on.

## White space has a job

Generous space is a mark of strong pages, but only when it frames something. Space that
frames nothing reads as unfinished, and a reviewer notices it at once ("a lot of whitespace
that was unnecessarily not used").

- **A left-aligned hero needs a visual beside it.** Text in the left half with nothing in
  the right half for the first 500–700 px is dead space. Put the product, the demo or an
  image on the right, or centre the stack.
- **A narrow column in a wide container** (a 600 px block alone in a 1280 px frame) needs
  a partner: a visual, a second column, or a narrower container.
- **Empty bands between sections** beyond the measured rhythm (more than about 220 px of
  nothing at 1440) read as missing content.
- **Big type on an empty viewport** works only for a deliberate statement (a studio's
  3-word line), not as the default.
- When a section feels empty, tighten it or give it a visual. Don't pad it.

## Spacing

**The ratio that carries the rhythm: space between groups is 3–4× the space inside them,
and space between sections is about 10× the space inside a group.**

| Gap | Range |
| --- | --- |
| Inside a group (label → title → body) | 8–32 |
| Card title → card body | 8–17 |
| Between cards in a grid | 8–24 |
| Heading → its paragraph | 20–35 |
| Section heading → section content | 40–120 (often 48–70) |
| Section padding, top and bottom | 96–160 (often 100–150) |
| Content to content across a section break | 120–260 (live median 163) |
| Padding inside cards | 24–48 |

- Use one spacing scale (steps of 4 or 8 px) everywhere.
- Weak pages compress the ratio: Airwallex spaces everything in its hero 17–25 px apart, so
  nothing groups. Or they pad generously around tiny headings, so the space reads as empty
  rather than calm.
- Dark, product-heavy pages are denser inside cards and airy between sections. Type-led
  pages leave 40–60% of each viewport empty.
- One idea per viewport on consumer and brand pages. One heading, 1–2 lines of body, one
  action and one visual per viewport on B2B pages.

- **Grids:** feature grids have 2 or 3 columns (19 and 16 of 24 live sites). 4 columns only
  for small items; 10–12 for logo strips.
- **Page length:** 8–14 viewports at 1440 (live median 11.6), 4–10 top-level sections
  (median 8). Longer at 390 (median 14.4).

## Mobile (390 px), measured on 24 live sites

- Keep the same sections, tokens and components; stack the columns.
- Side margins 16–24 px.
- Headline about 32–42 px (median 37), about 0.6× desktop, on 2–4 lines.
- Body stays at 16 px; H2 22–32 px.
- Gap between sections about 80–150 px (median 108).
- The nav collapses to the logo, one call to action and a menu button (21 of 24).
- The primary button goes full width only on a centred design (4 of 14); otherwise it
  keeps its natural width at about 44 px tall. Tap targets at least 44 px.
- Wide product UI keeps its scale and is cropped at the right edge, rather than shrunk to an
  unreadable thumbnail (Linear, Cursor, Granola).
