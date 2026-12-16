# Colour

> These rules are for the interface: text, controls, surfaces. The world's colour (imagery, colour as time or place, one colour per chapter, a page that turns from day to night) is creative direction: see [creative-direction.md](creative-direction.md). The studied sites use colour far more boldly in the world than these rules allow in the interface.

## The canvas

- **Tinted, not pure.** 12 of 14 dev-tool pages, 8 of 14 AI, 8 of 15 fintech and
  commerce, and 7 of 15 consumer pages avoid pure #fff or #000.
  - Off-whites: #fafafa, #f8f8f8, #f7f7f5, #f5f3ef (warm), #fbfaf7, #fefcfb, #fffbea
    (cream), #f2f3f7 (cool), #f4f3ec.
  - Near-blacks: #08090a, #0e1011, #0e0e17 (navy cast), #141414, #151515, #15131f (purple
    cast), #0d0805 (warm).
- A brand-colour page is a choice for a loud brand only (Wise's green, Hungry Tiger's
  rust, Locomotive's red).
- Text is a near-black with a slight cast that matches the canvas (#211406 brown-black on
  beige, #072100 on green, navy-black on cool white).

## The accent

- **Zero or one.** 11 of 14 dev tools, 13 of 14 AI, 11 of 15 SaaS, 11 of 15 fintech and
  15 of 15 consumer pages use at most one saturated accent in the interface.
- **Spend it on the next action:** the primary button, active toggles, maybe one headline
  line or the logo. Nowhere else.
- **Many strong pages have no accent at all.** Buttons are near-black (#111–#26241e) on
  light pages, white on dark. The colour comes from the product UI, photography, art or
  3D renders.
- **Not purple by default.** Purple is the main accent on 6 of 8 weak AI pages and 1 of 14
  strong ones. Strong accents seen: Supabase green, Ramp acid lime #e4f222, Granola olive
  #526702, Clay orange #fc7231, Claude terracotta #d46b4d, Greptile mint #43e9a8, Arc blue
  #282efb, Mercury indigo, Twingate lime, Cloudflare orange.
- **A second colour has to come from the product**, like the pastel tiles Glossier samples
  from each product, or each sub-brand getting one deep flat colour (Cohere).
- **Make the palette agree with the imagery.** A weak AI-made store chose espresso and
  copper while its product photo was hot pink, so the image fought the page.

## Greys and hierarchy

- Three greys do the work: the text colour (full contrast), body at about 60%, captions at
  about 40%.
- Subheads are a step lighter than the headline on almost every strong page.
- Body text contrast at least 4.5:1. A weak dev-tool page put grey-violet text on navy at
  under 3:1.
- Two-tone headings use a grey of about 50–55% contrast for the second sentence.

## Light and dark

- **Commit to one base.** On 24 live strong sites, 17 are light and 7 dark, and the median
  number of light–dark switches between sections is zero. (Mobbin's section crops showed
  more switching, often from coloured bands and dark footers.)
- **When a page does switch, it's on purpose and only once or twice:** a code or developer
  section goes dark, a security or press section goes dark for weight, the page ends on a
  colour band (Stripe, Clerk, Pitch). Never alternating light and dark stripes.
- Keep to about 10 text colours in all, which in practice means 3–4 greys plus link and
  accent colours. Body contrast is high (live median 15:1).
- On dark pages, cards are a fill 3–6% lighter than the background plus a 1 px border at
  about 8–10% white.

## Gradients

- **At most one per page, and only as an atmospheric field**: Stripe's ribbon, Vercel's
  prism, a soft glow under the hero product, a sky, a grain field, a final call-to-action
  card. Always in the hero or the final call to action.
- **Never:**
  - gradient text (0 of 14 strong AI pages; 0 of 15 strong consumer pages),
  - gradient buttons (0 of 15 strong SaaS pages; ClickUp's is in the weak set),
  - gradients behind body text or on cards,
  - blurred colour blobs as the only imagery (7 of 8 weak AI pages).
- **Use something real instead.** 7 of 14 strong AI pages put product UI on a painting, a
  photograph or a 3D render rather than a CSS gradient. Mistral's "gradient" is six
  hard-edged 48 px stripes, not a blur. Both Cursor and Jasper redesigned away from purple
  gradients to fine art and serif-on-paper.

## A starting palette

When the brand gives you nothing, start here and adjust:

- canvas: a tinted off-white, or a tinted near-black
- surface: one step off the canvas, for cards
- ink: near-black (or near-white) with the canvas's cast
- body: ink at about 60%
- caption: ink at about 40%
- line: ink at about 8–12%, for every border and divider
- accent: one saturated colour that fits the product's world, or none
