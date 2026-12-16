# Typography

Sizes are CSS px at a 1440 px wide window, measured on strong pages. "N of M" counts are
from the research reports in the library (`library/designer/`, read with `board_design_guide`).

## The hero headline

**Size follows the kind of hero.**

| Hero type | Size | Weight | Line-height | Examples |
| --- | --- | --- | --- | --- |
| Type-led | 72–100 | 400–600 | 0.92–1.05 | Granola 82, Perplexity 92, Runway 94, Attio 88, Dovetail 92 |
| Product-led (a demo or window dominates) | 26–64 | 400–500 | 1.0–1.15 | Cursor 26, Lovable 42, ElevenLabs ~48, Cohere 64 |
| Quiet premium | 44–68 | 300–400 | 1.05–1.2 | Mercury 64 light, Ramp 58, Slash 68 serif, Oura 64 |
| Loud brand | 84–180 | 700–900, often caps | 0.85–1.08 | Wise 96, Revolut 84, Hungry Tiger 180 |

- **Measured live on 24 strong sites:** median 62 px (middle half 49–64), weight 500 (400 is
  as common as 600), line-height 1.02, letter-spacing −0.021 em (never positive), about 5
  words on 2 lines. Above 80 px only for a 3–6 word slogan (Resend 96, Notion 96, Granola
  86, Apple 80, Pitch 180).
- **The template zone is 46–56 px bold with loose leading.** No strong fintech page sits
  there; 4 of 5 weak ones do, usually in Title Case at a line-height of 1.2–1.3. Strong
  pages at that size use a medium weight (Supabase 46/500, Dia 48/500) or tighten hard
  (Clerk 56/700 at −0.04 em and 1.14).
- **Bigger needs fewer words.** 2–3 words at 88–100 px; 5–6 words at 64–96 px; 7–8 words
  at 48–74 px. Go past about 100 px only for one line of 4 words or fewer.
- **Width:** headline lines run 440–870 px (30–60% of the window). A headline never spans
  the whole container unless it's a deliberate edge-to-edge brand statement.
- **Lines:** 1–2 on almost every strong page, 3–4 words per line. A narrow column that
  forces a 4–5-line headline of 1–2 words per line is a tell.

**Weight.** Bold is not the default. 7 of 15 strong SaaS heroes and 10 of 13 strong AI
heroes are regular, medium or light. A regular headline at 76–92 px looks more expensive
than a bold one at 56 px. Light (300) works only at large sizes (about 64 px and up), and
reads best on dark backgrounds.

**Line-height.** 0.90–1.08 on 11 of 12 multi-line strong SaaS headlines and 12 of 13 AI
ones. Use 1.0 for regular and medium weights, 1.05–1.1 for bold, up to 1.15 for light.
Weak pages run 1.2–1.4.

**Letter-spacing.**
- Heavy sans display: −0.03 to −0.045 em.
- Medium sans: about −0.02 em.
- Regular grotesk: −0.01 to −0.02 em.
- Serif display: 0 to −0.02 em (high-contrast editorial serifs can go to −0.035).
- Uppercase labels and mono: +0.05 to +0.12 em.
- Tighter tracking as size and weight go up; never tighten body text.

**Case.** Sentence case on 12 of 14 dev-tool headlines, 14 of 15 SaaS, 12 of 15 consumer,
and every strong fintech page that isn't in caps. Title Case shows up on 3 of 4 weak
dev-tool pages. All caps works only for a loud brand at very large sizes, never across
4 lines.

**Punctuation.** A statement headline can end with a full stop ("Prevent downtime.",
"Meet the night shift."). No strong page has an exclamation mark in its headline.

## The subhead

- 16–22 px (mostly 17–20), line-height 1.4–1.6 (1.5–1.75 on dark dev-tool pages).
- 45–75 characters per line: wrap it at 430–620 px.
- A mid grey, a step lighter than the headline.
- 9–25 words in 1–2 sentences.
- The headline is about 4× its size (median 4–4.3, range 3.5–6).

## The scale for the whole page

Use 5–7 sizes in all. Real scales from strong pages:

| Page | Scale |
| --- | --- |
| Attio | 88 / 48 / 20 / 16 / 14 / 12 |
| Granola | 82 / 60 / 44 / 21 / 17 / 14 |
| Harvey | 80 / 54 / 34 / 22 / 18 / 15 |
| Linear | 64 / 48 / 40 / 20 / 15 / 13 / 11 (mono) |
| Mercury | 64 / 58 / 32 / 28 / 18 / 16 / 13 |
| Consumer apps | display 55–104 / section 36–48 / card title 20–24 / body 16–18 / label 11–13 |

- **Live, 24 sites:** about 5 sizes carry 90% of the page's text and 7 carry 98%. Count the
  sizes in your own text, not inside product screenshots.
- **H2:** 32–48 px (live median 36; Mobbin's estimates ran 44–48), about two-thirds of the
  hero (median 0.67), weight about 500, line-height 1.04–1.2, letter-spacing about −0.02 em.
- **H3:** 16–24 px (median 20).
- **Body:** 15–20 px (live median 17) at line-height 1.33–1.5 (median 1.4); paragraphs
  about 52–62 characters per line (median 57). Card body 14–16 px at about 1.5–1.6.
- **Nav links:** 14 px at weight 400, in a muted grey that goes to full strength on hover.
- **Feature or card titles:** 15–24 px, semibold.
- **Labels and captions:** 11–14 px.
- **Lead paragraphs** can go to 24–28 px (Mercury 28/46, Claude's 24 px serif lead).

## Families

- **One sans for interface and body, always.** Neo-grotesks (Inter-like, Söhne-like,
  Geist) dominate: 10 of 15 SaaS, 11 of 14 dev tools.
- **Add at most one second voice:**
  - *A serif for display* (6 of 14 AI pages, 5 of 15 consumer, 3 of 14 dev tools, 5 of 15
    fintech/commerce). Use it for warm, crafted, editorial or premium products: writing,
    voice, notes, legal, finance, beauty, studios. Set it at weight 300–400. Never bold a
    serif hero. Pair it with a neutral sans for body and UI.
  - *Monospace for small labels* (8 of 14 dev tools, 6 of 14 AI). Figure captions, section
    numbers, dates, stock status, nav or buttons in uppercase. It is the cheapest way to say
    "for developers". Never use mono for headlines, except as a deliberate whole-page voice
    (PlanetScale's README homepage).
- **No page uses two display faces.**
- A serif *body* under sans headings (Superhuman) or a serif lead paragraph (Claude) is a
  distinctive move for a reading-heavy product.

## Emphasis inside a heading

Strong pages emphasise by **tone or style**, never by **hue**.

- **Two-tone:** the first sentence in the text colour, the continuation in grey (about 50–55%
  contrast, e.g. #7b7c77) at the same size. Linear, Vercel, Stripe, Attio, Cursor, Harvey.
  It puts the heading and its detail in one block without adding a size. Use it on 2–3
  section headings, not every one.
- **Italic serif phrase** in a sans or serif heading: Slash "for *complete control*", Oura
  "and *made for you*".
- **An inline product element** sized to the cap height: Superlist's checkbox in "all your
  [✓] lists", Phantom's mascot, Arc's pictograms, Pitch's collaborator avatars on the words.
- **Never:** one word in the brand colour, a gradient-filled word, a highlighted or boxed
  word. 4 of 6 weak fintech pages do this; no strong page does.

## Eyebrows

The small label above a heading. **Use them sparingly.** 14 of 24 live strong sites have
none at all. Where they exist they are 12–15 px, usually in sentence case rather than
uppercase, and they carry information: an announcement that links to real news, a
section number, a product name, a date, a live counter. Never one over every section
heading as decoration.

## Small details

- Footnote superscripts in copy ("banking¹") read as precise and honest, especially in
  finance.
- Numbers in large stats: 40–72 px at a light or regular weight, the unit set small beside
  them, a 13–14 px caption underneath.
- Keyboard hints in buttons ("Log in [L]") tell keyboard-first users the product is theirs.
- Bracketed or numbered section markers ("[01]", "2.1 Projects") give a technical page an
  index.
