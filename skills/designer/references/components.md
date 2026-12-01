# Components

Sizes are CSS px at a 1440 px wide window.

## Buttons

- **Height:** 36–48 px for the hero (median about 40); nav buttons 32–36 px. Weak pages
  run 54–58 px. A 52–64 px button is a deliberate statement for a single central action
  (Better Stack's 487 px wide button under a 100 px headline, Daylight's "ORDER NOW").
  Button height does not grow with the headline: Stripe's 96 px headline has a 35 px button.
- **Shape:** choose by brand and keep it everywhere.
  - Pill: friendly, consumer, most AI (8 of 14 AI, 8 of 12 consumer apps, 7 of 14 dev tools).
  - 6–10 px radius: tool-like SaaS (12 of 15 SaaS).
  - 0–4 px: infrastructure, editorial, luxury (Stripe, Ramp, Ghost, Glossier, PlanetScale).
  - A custom shape can be the signature (Twenty's chamfered corner, Greptile's chevrons).
- **Live, 24 sites:** primary 40–48 px (median 44), about 20 px of side padding, 16 px label
  at weight 400–500; nav button 32–40 px (median 36). 9 use an 8–16 px radius, 7 are
  pills, 2 square-ish.
- **Label:** 14–16 px, weight 400–600, sentence case. Or uppercase mono at 12–13 px with
  tracking for a technical brand. Horizontal padding about 20–32 px.
- **Primary:** a solid fill: near-black on light, white on dark, or the one accent (10 of 18
  measured primaries are a saturated brand colour).
- **Secondary:** clearly quieter, at the same height and radius as the primary. Most often a
  light or translucent fill (9 of 10 measured live), or a text link with a chevron
  ("Contact sales ›", "Documentation"). A thin outline works but is less common. Never a
  second saturated fill.
- **Labels are verbs about doing:** "Start building for free", "Start your project",
  "Download for Mac", "Get started", "Try Dovetail free". Secondaries are the sales or
  docs path: "Talk to sales", "Read the docs", "Get a demo".
- **A 12–13 px line under the primary** for friction-removers or platform info: "No credit
  card required", "Available on Mac, Windows and iPhone", "★ 4.8 · 28.6k ratings".
- Small extras that signal craft: a keyboard key in the button ("Log in [L]"), an arrow in
  a small coloured square at the right end, a price in the nav button ("Order — 60€").
- **Never:** gradient buttons, two filled buttons of equal weight, three actions in the hero.

## Download buttons (apps)

- Make your own button with the Apple glyph ("Download for Mac", "Download on iOS"), styled
  like your other buttons (8 of 11 consumer pages).
- Official App Store badges only as secondary, about 40 px tall, under the primary, paired
  with Google Play.
- On desktop, offer a QR code for the phone app (Arc's pinned "DOWNLOAD" QR tab, Cash App's
  hero QR).

## Navigation

- **One bar,** 56–76 px tall (live median 66; consumer floating pills are 48–56 px, 12–24 px
  from the top), sticky on 16 of 24. On dark or image-heavy pages, a translucent background
  with `backdrop-filter: blur(20–25px)`.
- **Links:** 4–7 for software (median 6 for dev tools, with Pricing in all 14); 2–5 for
  consumer apps (median 4); 0–4 for studios (sometimes written as comma-separated text).
  Commerce catalogues list categories in 12 px tracked caps.
- **Right side:** a quiet "Log in" as text, then one filled button whose label matches the
  hero's primary. Never three actions.
- Announcements go in a slim bar above the nav (32–40 px) or a hero pill that links to real
  news. Never two stacked navs plus a utility bar.
- Optional craft: GitHub stars in the nav ("103K"), a status link, a live clock, a
  "now playing" widget, a nav that turns into a floating pill with a soft shadow on scroll.

## Cards

- **Flat by default, and a border or a shadow, rarely both.** Live: radius 12–20 px (median
  16); 7 of 24 sites border almost every card, most of the rest never border one and use a
  fill with a faint shadow instead. About 5 distinct shadow values per page, all soft and low
  in alpha.
  - Light pages: 1 px border (ink at 8–10%, about #e5e5e5), a near-white fill, no shadow.
  - Dark pages: a fill 3–6% lighter than the page plus a 1 px border at 8–10% white.
  - Or a tinted fill with no border and no shadow (Mercury lavender, Notion's pastel bento,
    Apple #f5f5f7). Radius 8–24 px.
  - Editorial and luxury brands: square corners on images and cards.
- **Shadows only on things that float:** app windows, phones, callout chips, a floating nav,
  one featured card in a grid. Drop shadows on every card appear on 1 of 15 strong SaaS
  pages and 4 of 6 weak ones.
- **One accent card per grid at most:** a single solid brand-colour card among grey ones
  (Cloudflare's orange card, Clerk's Stripe-purple testimonial).
- Padding 24–48 px; title to body 8–16 px.

## Badges and eyebrows

- **An announcement pill only when it links to real, current news,** with an arrow, 24–32 px
  tall, 12–13 px text, centred above the headline ("State of Startups 2026: Take the survey ›").
- **Eyebrows are plain text and carry information:** a mono uppercase section label, a
  product name, a section number, a date ("UPDATED · MAY 1, 2024"), a live counter ("Global
  GDP running on Stripe: 1.71177069%"). Not a decorative label over every heading.
- **Never:** a category badge ("END-TO-END ELECTRON"), emoji or sparkle pills ("🚀 The most
  advanced…"), a rule-led eyebrow of three adjectives ("ARTISAN · SMALL BATCH · PREMIUM").

## Logo strips

- 5–9 single-colour logos (grey on light, white on dark), 24–32 px tall, directly under the
  hero or inside its bottom edge.
- Optionally a short label beside them ("Trusted by fast-growing companies around the
  world"), or logos in hairline cells.
- **Better: pair each logo with an outcome** ("20 days saved on daily builds" + Netflix;
  Ramp's metric wall).
- Never the same logo twice in one view (a marquee seam).

## Proof

- **Stats:** specific and attributed. A 40–72 px number at a light or regular weight, the unit
  small beside it, a 13–14 px caption, groups of 3–4, often a 1–2 px rule on the left. Odd,
  precise numbers ("1.71177069%", "$8.5 billion", "325+ resellers") beat round vanity ones
  ("12k+ happy customers").
- **Testimonials:**
  - a wall of 8–15 real posts in a 3-column masonry, with avatars, handles, dates and like
    counts (Granola, Linear, Attio);
  - one big quote at 32–40 px with a logo, a name, a role and a face (Figma, Loom);
  - a quote from someone the audience recognises (Clerk quoting the CEOs of Vercel and Stripe);
  - a quote that contains a number ("saving nearly 400 hours a month").
  - Never: star rows, a carousel of three generic cards, unattributed quotes.
- **Press and awards** as designed objects: large publication wordmarks, numbered award
  cards, a row of tiny laurels. Only real ones.
- **Comparison:** name the competitor and the number ("17x cheaper than Datadog. That means
  $820,000 saved a year…", with a footnote for the source). Or a before/after split.

## Pricing

- 2–4 tiers. Highlight the recommended one with a tinted fill or a coloured border and a
  filled button (others get outline buttons), not a "Most popular" ribbon.
- A monthly/yearly segmented control with the saving in money or percent in a chip
  ("Save $24 with yearly billing", "Yearly −25%").
- Show $0 first if there's a free plan. Usage pricing as real unit prices
  ("$0.00000386 per GB / sec") or a large numeral per outcome ("$0.99 per resolution").
- 4–6 feature checks per plan; show what the cheaper plan lacks with grey crosses.

## FAQ

- A 560–720 px centred column, or the heading in the left third and the accordion in the
  right two-thirds.
- 4–8 questions in the user's voice ("Is Family safe?"), hairline dividers, rows 48–100 px
  apart, a "+" or chevron at the right edge, the first one open.
- Answers can carry the hard facts (the partner bank, the licence).

## Forms and inputs

- **No forms in the hero**, except a B2B sign-up email field with the button nested inside
  it: one rounded field about 460 × 46–59 px (Mercury, Ramp, Shopify).
- **Prompt-first products:** the input is the hero. 560–780 × 110–140 px, radius 12–16 px, a
  cream or white fill, a soft shadow, a round send button bottom-right, tools in the bottom
  row, 4–6 example-prompt chips (about 28 px tall) below. The headline above it stays at
  40–48 px.

## The final call to action

- A 2–9 word heading, 1–2 buttons, at most one line of support. Nothing else.
- It can be the page's one colour block (a full-bleed band, a coloured card), or echo the
  product (Granola's closing card has macOS traffic lights).
- It can restate the proof number ("Mercury enables over 200K startups…").
- For apps, repeat the download with the app icon large (about 80 px).
- Never end on a form or a generic gradient banner.

## Footer

- 4–6 link columns, 13–14 px grey links at about 28 px row pitch, column titles in the text
  colour, a bottom row with copyright, language and 4–5 social icons.
- Regulated products keep the legal text, set tidily in a 640–900 px measure.
- Optional endings: a live status line ("All systems operational"), a giant wordmark that
  bleeds off the bottom, a QR code, compliance chips (SOC 2, GDPR).
