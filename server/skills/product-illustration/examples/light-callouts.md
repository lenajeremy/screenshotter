# Light callouts: tested example

File: `light-callouts.html` (one self-contained file: inline CSS and SVG, Google Fonts Inter and JetBrains Mono, no images). Render: `light-callouts.png` (1440 wide, deviceScaleFactor 2, reduced-motion still, which is the finished frame).

The fictional product is Tally, payments for marketplaces (cobalt `#2f5cff` and violet `#7a5cff`, from its logo). Everything else is invented too: the marketplace Hearth Market (order HM-20417), the buyer Marta Lindqvist (Visa •••• 4417), and the sellers Atelier Ondine, Maison Vidal and Studio Kallio. Both illustrations use this one story: 01 is a payment being split, 02 is the payout landing.

## 01 Wired product card

**What it shows.** A Hearth Market payment card for €248.00 ("Succeeded", 12 Nov 2026, 14:32). Dashed wires run out of the card and carry the money:
- **Buyer → card:** €248.00 runs into the total.
- **Split rows → Sellers:** €151.20 (Atelier Ondine, 90% of €168.00) and €72.00 (Maison Vidal, 90% of €80.00) fork into one Sellers pill.
- **Fee row → Hearth Market:** €24.80, 10% of €248.00. Tally's processing (1.5% + €0.25 = −€3.97) comes out of that fee, in grey.
- **Payout row → check node:** €223.20 (151.20 + 72.00) goes to "IBANs verified · 2 of 2 sellers", paid Fri 13 Nov, 09:00, by SEPA.

The card stands on a straight band of light in the brand colours. The band crosses the page on a diagonal, and hairline rings are centred on the card.

**Claim.** "Tally splits each card payment as it happens: the sellers' shares, the marketplace's fee and Tally's own cut, and pays the sellers the next morning." Cover the caption and the wires still say this.

**Learned from.**
- **Stripe Tax** (stripe-com-tax s00): the white card with no border, its long two-layer navy shadow, the grey placeholder over a value until the wire arrives, the plus that fills to a check in the end node, and the gradient wedge that the card's lower half overlaps.
- **Stripe Connect** (stripe-com-connect s00): role pills with a dashed ring outside the fill, beads with a white rim, white price pills on the wire, hairline rings centred on the product, and money as numbers on wires.
- **Stripe Radar** (stripe-com-radar s00): dashed connectors drawn by an SVG `<mask>` path, and a check step that resolves next to the form.

| Technique | Values that matter |
|---|---|
| Page field | `#f6f9fc`. Dashed column guides `1px dashed rgba(10,37,64,.07)` at x 104 / 412 / 720 / 1028 / 1336, behind everything |
| Rings | 4 SVG circles, r 330 / 420 / 510 / 600, centred on the card, stroke `rgba(10,37,64,.07)`. A radial mask (white from 30%, gone at r 620) fades them |
| The band (stage) | One straight parallelogram, slope tan .15 (8.53°), 135px thick, bleeding off both page edges. It falls from the buyer's side to the sellers' side. Fill `#22c7e4 → #36a0ff 26% → #3468ff 50% → #5a4cff 76% → #8b5cff`: buyer cyan, then Tally cobalt under the card, then Tally violet |
| Light inside the band | Ellipses rotated 8.53° to follow the slope: a cyan-white sheen at the buyer end (`#d9f8ff` .9, 380×90), a violet bloom at the far end (`#d98bff` .85, 360×110), a light navy pool under the card (`#1a22a8` .28). A 45px white ramp (.42 to 0) runs along the slope (a vertical gradient with `gradientTransform="skewY(8.53)"`). The top edge is a 1px white line at .55. feTurbulence grain at .1 overlay stops banding |
| Spill | The same band path, blurred `stdDeviation 42` at opacity .2, so the page near the band picks up its colour. The filter region is set in user space, otherwise the default 10% region clips the blur |
| Card | 440×500, radius 10, padding 24/28. Shadow `0 50px 100px -20px rgba(50,50,93,.25), 0 30px 60px -30px rgba(0,0,0,.3)`. The geometry is fixed, so each row's centre is a known number: rows are 52px with a 1px top border, which puts their centres on .5 |
| Role pills | 34px tall, fully round, 14px 500 white text. `outline:1px dashed #cdd5df; outline-offset:3px`. Buyer `#13bdd6`, Sellers `#2f5cff`, Hearth Market navy `#24305e` |
| Price pills | 24px tall, white, 12px 500, tabular numbers, shadow `0 2px 5px -1px rgba(50,50,93,.25), 0 1px 3px -1px rgba(0,0,0,.3)`. Each sits centred on its wire |
| Beads | 9px, 1px white border, the price-pill shadow. Each sits on its row's centre line, 12px clear of the amount, or on the left edge of a pill or node |
| Wires | SVG, 1px, `stroke-dasharray:3 3`, in the colour of the party they carry. y on .5, so 1px stays crisp at 1x and 2x. The fork uses 8px arcs and joins at one x before a single run to Sellers |
| Check node | White, radius 8, shadow `0 6px 12px -2px rgba(50,50,93,.25), 0 3px 7px -3px rgba(0,0,0,.3)`. Stripe's plus icon is `inset 0 0 0 2px #fff, inset 0 0 0 9px #abb5c5, 0 0 0 1px #abb5c5`; a cobalt circle with a check scales in over it |
| Placeholder | `linear-gradient(95deg,rgba(255,255,255,.3),transparent 95%), linear-gradient(#fafafa,#ededed 90%)`, radius 4, over each split amount. It fades as that amount's wire arrives |

**Motion.** It plays in money order, about 3.4s, then holds:
1. The card rises 24px over .8s.
2. The buyer leg (.55 to 1.25s): the pill pops, the bead pops, the mask draws the wire, then the €248.00 pill pops (scale .8 → 1.03 → 1).
3. The two seller legs (1.3 to 1.85s): the placeholders lift off €151.20 and €72.00 as their wires leave.
4. The fee leg (2.0 to 2.5s).
5. The payout leg (2.55 to 3.35s), ending with the check filling the node.

After that, the dashes march (`stroke-dashoffset` to −6 every 1.1s), so the money keeps moving. The two lights in the band drift along the slope (16s and 13s, alternating). A Replay button restarts the sequence.

## 02 Frosted double frame

**What it shows.** The Hearth Market Payouts dashboard (`dashboard.tally.com/payouts`) in a frosted browser frame over a field of colour:
- **KPIs:** paid out in the last 7 days €184,920.44 (+12.4%, selected with a cobalt ring), scheduled for Fri 13 Nov €41,206.10, and 1,284 sellers paid.
- **Chart:** a stacked bar chart of instant and standard payouts, Fri 6 to Thu 12.
- **Payouts table:** Atelier Ondine (SEPA Instant, Paid, 8 s, €4,218.40), Maison Vidal (SEPA, In transit, Fri 13 Nov, €1,902.75), then Studio Kallio, where the crop cuts the table.
- **Toast:** "Payout arrived · €4,218.40 to Atelier Ondine · SEPA Instant · landed in 8 seconds" breaks out over the frame's left edge.

**Claim.** "An instant payout lands in seconds, and you see it land." The toast and the row that just turned Paid prove it. Maison Vidal's payout, still in transit on standard SEPA, is the awkward truth.

**Learned from.**
- **Stripe home** (stripe-com s01): the frosted browser frame `rgba(248,250,253,.45)` with a 12px blur, a 6px rim around a white page, grey chrome dots and a URL pill in the frosted part. The page is cropped by its cell and sits over a colour wash.
- **Stripe Billing blobs** (stripe-com s01): stacked blurred radials that build the wash.
- **Stripe Radar s06:** the same idea, a dashboard with a stacked bar chart in a frosted window on a pink-violet-orange field.

| Technique | Values that matter |
|---|---|
| Field | `linear-gradient(115deg,#e7e4ff,#b8bbff 20%,#7f88ff 40%,#7a4cff 60%,#c443e8 80%,#ff5fa8)` plus five blurred radials (`blur(10px)`): orange `#ff8a4c` lower left, pink `#ff4fb8` right, cyan `#58d4ff` upper right, indigo `#5a2bff` lower right, white across the top |
| Silk folds | Two large rotated ellipses (−12° and 10°), each a radial ring: clear to 80%, a shade at 89%, light at 96.5%, then clear. `blur(3px)`. Their edges pass under the glass rim, where the blur shows them. Grain: feTurbulence .85 at .22 overlay |
| Glass rim | `rgba(248,250,253,.45)`, `backdrop-filter:blur(12px)`, radius 12 (= the page's 6 plus the 6px rim), padding `0 6px 6px` under a 34px chrome row. Edge: `inset 0 0 0 1px rgba(255,255,255,.32), inset 0 1px 0 rgba(255,255,255,.5)`. Shadow `0 15px 35px rgba(23,23,23,.08)` |
| Page | `#fff`, radius 6, `0 3px 6px rgba(23,23,23,.06)`. 1px `#e6ebf1` hairlines and 8px KPI radius inside |
| URL pill | 360×20, `rgba(255,255,255,.38)`, 12px `#4a5a73`, lock glyph |
| Crop | The stage is 668 tall and the window 760, so the bottom edge cuts through the middle of the Studio Kallio row: the table visibly continues and nothing that matters is cut |
| Toast | 302 wide, radius 10. It crosses the glass's left edge by 76px and sits over the sidebar, never over the KPI or the chart. Shadow `0 0 0 1px rgba(10,37,64,.07)` + the pill shadow + `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` + `0 24px 48px -18px rgba(50,50,93,.28)` |
| Accent | Cobalt only: active nav, tab, selected KPI ring, instant bars, "Pay out now". Green only for Paid and the toast check |
| Chart | 132px plot = €50k, so 2.64px per k€. Instant (cobalt) is stacked on standard (`#c3ceff`), with a 2px white gap drawn inside the bar (`border-top`), so it adds no height. Sums: instant 47.62k + standard 137.30k = €184.92k, the KPI |

**Motion.**
1. The glass rises 24px over 1s.
2. The bars grow from the baseline, 70ms apart.
3. At 1.5s the toast pops in from (−14px, 10px) at scale .97.
4. At 1.8s Atelier Ondine's chip cross-fades from "In transit" to "Paid", and the row flashes a 7% cobalt tint.

The field's blobs drift slowly (18 to 26s, alternating).

**Reduced motion.** Every hiding and entrance rule sits inside `@media (prefers-reduced-motion:no-preference)`. With reduced motion, the resting CSS is the finished frame. A reduced-motion render with animations left running is pixel-identical to one with animations frozen (0 differing pixels).

## Lessons: what had to be fixed to make it look right

1. **A shape is not a stage. Give the colour one rule.** An earlier round replaced a big blue glow behind the card with a horn-shaped swoosh. It had a curved top edge, a thick blunt left end, a sliver at the right, a peach corner glow and a white patch under the card. It read as a generic gradient shape:
   - the peach was not a Tally colour;
   - the white patch contradicted the card's own shadow.

   Fixed with one straight band at one angle, which is Stripe's wedge discipline. Its hues follow the money (buyer cyan → Tally cobalt → Tally violet), and the role pills borrow those same hues. Its light comes from inside: a sheen at the buyer end, a bloom at the far end, a lit 1px top edge and a soft spill onto the page. The card's shadow now darkens the band under it, as a shadow should.
2. **Avoid tangents. Work the line out from the layout.** The first straight band put the card's bottom-right corner exactly on the band's edge (4px) and ran 11px under the Hearth Market pill. Three things constrain the line:
   - clear the left pill at x 180;
   - overlap the card;
   - clear the IBANs node at x 1094.

   A falling straight line cannot overlap the card's right corner and also clear the node. The band now crosses the card's bottom edge at about 70% of its width: the left corner sits 46px into the band and the right corner is 20px clear. That is a decisive overlap, not a touch.
3. **Whole-pixel stages.** The header line heights were multiples like 1.05, 1.2 and 1.45, so stage 01 started at y 398.9 and every wire and bead landed on .4 of a pixel. Integer line heights (48, 26, 30, 22px) put both stages on whole pixels.
4. **Measure, don't eyeball, where wires land.** The payout row's centre was 522 while its wire was at 522.5. The row now has a 17px margin and 47px height, so its centre is 522.5. All five wires were checked with `getBoundingClientRect`: each bead's centre equals its row's centre, or a pill's or node's left-edge centre.
5. **Charts must compute too.** The bars were sized for a 120px plot, but the plot is 132px, so the chart summed to €168k against the €184,920.44 KPI. Rescaled to 2.64px per k€. The stack gap moved inside the bar so it adds no height.
6. **Check that every class actually lands.** The top silk fold never drew because its element had `class="fold"` without `f1`. Restored, the glass rim now has folds to blur at the top and right.
7. **Nest the radii, give glass an edge.** The rim was 10 around a 6 page with a 6px gap, so it is now 12. A 32% white inner ring and a top highlight give the frosted rim a crisp edge on the saturated field.
8. **A layer that breaks the frame needs a firmer edge where it lands on white.** The toast's 4% ring vanished over the white sidebar. It is now 7%, plus the pill shadow and a deeper navy drop.
9. **Callout and pill text at 12px or more.** "Just now", the "+12.4%" chip, the URL pill and the chart's axis and day labels went from 11 to 12px. Only product-UI labels (uppercase column labels, the nav group, avatar initials) stay at 10 to 11px.
10. **Keep the story consistent across illustrations.** The card said Friday's payout went "SEPA Instant", but in 02 Maison Vidal is on standard SEPA, arriving Fri 13 Nov. The card's chip now says SEPA, which makes the instant payout in 02 a "Pay out now" exception, and that is the live moment.
11. **Crop through a row, not just under one.** The stage cut 5px under Maison Vidal's chip, which looked cramped and accidental. At 668px tall it cuts through the middle of the next row, so the table reads as continuing.

## Checklist result (final render, 1x and 2x, reduced motion)

| Item | Result |
|---|---|
| Claim in one sentence, proved with the caption covered | Pass: 01 the split shown as money on wires; 02 the payout landing (toast + Paid row) |
| One invented company and person, moving the story forward | Pass: Hearth Market, Marta Lindqvist, Atelier Ondine and Maison Vidal run from the split (01) to the payout (02) |
| Numbers odd, specific, and they compute | Pass: 151.20 + 72.00 + 24.80 = 248.00; 1.5% + €0.25 = 3.97; payout 223.20; chart = KPI €184.92k; 13 Nov 2026 is a Friday |
| One awkward truth, one live state | Pass: −€3.97 taken from the marketplace fee and Maison Vidal still in transit; the check filling, the toast "Just now", the status flip |
| Hero object brightest and nearest with the only accent | Pass: 01 the white card (biggest shadow) on the band; 02 the toast over the window, cobalt kept to the selected state |
| One line reads at 1x | Pass: €248.00 at 34px; €184,920.44 at 20px; "Payouts" at 22px |
| Leaves its frame, one layer breaks the edge | Pass: 01 wires and pills escape the card and the band bleeds off both page edges; 02 the window is cropped at the bottom and the toast crosses its left edge by 76px |
| No crop through the key word, art fills ≥60% | Pass: 02 cuts through the Studio Kallio row only; both pieces fill their stages |
| Rings, tinted layered pulled-in shadows, weaker rear layers | Pass: one navy-tinted negative-spread scale (pill, node, float, card); glass ring; rings and guides at 7% |
| One accent; stage lit from the brand; UI borrows it once | Pass: the band is the brand's cyan-cobalt-violet and the role pills borrow it; 02 spends cobalt only on the selected state |
| Relation on the exact object, wires end on nodes, no accidental crossings | Pass: measured, every bead centre equals its row or node centre; the fork joins on purpose |
| Still complete, motion explains, reduced motion = end state | Pass: money-order sequence, status flip on toast; reduced motion pixel-identical to the frozen finished frame |
| Live HTML, CSS and SVG, sharp at 2x; one shell, radius family, shadow scale | Pass: no rasters; wires on whole and half pixels; radii 12/10/8/6 nested |
| Holds up next to the reference screens | Pass: side by side with stripe-com-tax s00 and stripe-com-connect s00 at the same scale |
