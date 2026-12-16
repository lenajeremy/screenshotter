# Figure diagrams: tested example

File: `figure-diagrams.html` (one self-contained file: inline CSS, SVG and one canvas, Google Fonts Geist and Geist Mono, no images). Render: `figure-diagrams.png` (1440 wide, deviceScaleFactor 2, animations finished, the callout tour on stop 01).

The fictional product is Strata, a serverless Postgres. Every name is invented. The customer is Ledgerline (`ledgerline-api`, `ledgerline-prod`, eu-west-2), and the person is `@amensah`, who opened preview branch `pr-482`. The IDs are LSN `0/3F2A1C8` and the layer LSNs `3E91F00` to `3800000`. The frozen moment is Thu 12 Nov, 22:41 UTC, with compute billing for 02:02:14 since it woke at 20:39.

Both plates share one figure system, learned from Warp:
- a `[ fig. n · … ]` caption bar in 11px mono;
- a 22px square control at the top right;
- a well inset 16px inside the figure, so the hairlines read as a double border;
- a footer with a legend and a step counter;
- page rails with tick marks every 170px.

## 01 Architecture figure (light)

**What it shows.** "Your application" talks to Strata, drawn as nested boxes:
- **Compute** (dashed pool, 0 to 8 CU): the live Query engine (postgres 17.2, with Buffer pool RAM 8 GB and Local cache NVMe), and under it a hatched, ghosted copy. The copy is the branch `pr-482 · @amensah`, forked at `0/3F2A1C8` by a dashed line.
- **Storage** (dashed pool, 3 zones, copy-on-write): the Page server serves reads, the Log service (3 safekeepers) handles writes and sends WAL up to the Page server and offloads to the Object store. The Object store holds the page history as six strata, alternating image and delta layers, deeper as they get older.

Orange 12px markers sit on the hotspots. A black callout on a leader line tours three of them: **scales with load**, **branch in 1.2 s** and **restore any second**.

**The claim it proves.** Strata splits compute from storage, so compute scales to zero ($0.00 an hour while suspended) and a branch is a copy-on-write fork that copies 0 bytes.

**Learned from:** Neon s09 (the whole structure: nested solid and dashed boxes, pale header strips on the nodes, a ghost child branch, orange node squares, one black callout with a pixel glyph on a leader, a pinstriped pale stage), and Warp s00 and s02 (the figure frame, the caption bar, the control square, one shadowed callout as the only lifted object).

| Technique | Values that matter |
|---|---|
| Stage | Slate `#d6e1e6` plus pinstripes `repeating-linear-gradient(90deg, transparent 0 11px, rgba(24,52,66,.05) 11px 12px)`: Neon's mint pinstripe, recoloured |
| Tones step inward | Outer box `#ebf1f3` with 1px `#9fb1b9`; pool `#f6f9fa` with 1px dashed `#8396a0`; node `#c8d9e0` with 1px `#1a2023` and a 30px `#e1ebef` header strip; inner sub-box `#b4c9d2` with 1px `#738b96`. Square corners, no shadows |
| Two type voices | Geist 500 15px for node names; Geist Mono 11px for everything a machine names (`(NVMe · 3.4 TB)`, `postgres 17.2`, LSNs, wire labels) |
| Ghost branch | `repeating-linear-gradient(135deg, transparent 0 5px, rgba(30,50,60,.075) 5px 6px)` over `#e9eef0`, border `#a3b2b8`. Text in explicit lighter colours (`#5d696f` names, `#647077` mono), not opacity |
| Page-history strata | Six 34px layers with a tone ramp from `#dfe8eb` to `#a0b8c2` (older is deeper); delta layers hatched 135° at `rgba(28,48,58,.08)`; type plus LSN in 11px mono `#273035` |
| Node markers | 12px `#ff6a2b` squares, 1px `#6e2a0c` border, a 6px "+" in `#2a1004` when idle, a solid 6px black core when selected. The three tour stops are `<button>`s |
| Wires | SVG, 1px `#15191b`, elbows rounded with r=6 quadratic corners, 8px arrowheads in `userSpaceOnUse` with `refX=8` so the tip lands on the border pixel. The fork is dashed `3 3` in `#6f8189`. Every wire label sits in a gap at least 8px wider than the word |
| Callout | 236px, `#15191c`; `inset 0 1px 0 rgba(255,255,255,.04), 0 14px 28px -14px rgba(10,20,26,.55)`. A 216×48 canvas glyph drawn at 2x (4px cells, 1px seams, a dithered halo round the hot cells), a 16px Geist Mono 500 title with .06em tracking, and 12/17 mono lines in `#aab4b9` with `white-space:pre`. It crosses the outer box's top edge: the one frame break |
| Leader | One straight 1px `#15191b` line from the callout edge that faces the target to the marker's centre. It is redrawn every frame while the callout moves |

**Motion.** The tour moves every 4.2s:
- the callout slides with `transform .7s cubic-bezier(.2,.75,.2,1)` while the leader follows it frame by frame;
- the body crossfades (.2s, swapped at 260ms);
- the glyph animates its stop (load bars, a branch growing off a main line, a restore cursor sweeping the strata) at 380ms a tick.

Clicking a marker jumps to it and pauses the tour, and the caption-bar button pauses or plays it. The callout is `aria-live`. With `prefers-reduced-motion`, the page holds stop 01 with the tour paused.

## 02 Usage timeline (dark)

**What it shows.** One day of billed compute for `ledgerline-prod / main`, 00:00 to 22:41 UTC:
- 46 half-hour bars in hatched orange, with the 14:00 peak at 6.00 CU selected (solid);
- a scrubbable tooltip on the peak, with a boxed axis value;
- the night suspend labelled "suspended 6h 12m · 0 CU";
- a cold-start pin at 20:39;
- a dashed "now" line with a boxed 22:41 flag;
- a billing strip under the axis: $0.04, then a $0.00 idle line, then $4.74, then $0.00 again, then $0.25 still running.

Above the chart: $5.03, −74% against a fixed 6 CU instance, and four stats (billed, suspended, peak, billing now with a live clock).

**The claim it proves.** You pay only for the minutes compute runs; suspended time bills $0.00.

**Learned from:** Trigger.dev s05 (a billed bar with the price on it, a flat line at $0.00 while waiting, and a live timer), Neon s10 (a charcoal slab, hatched texture for load, square mono tooltips with label left and value right, one signal colour), and Warp (the same figure frame on a dark band).

| Technique | Values that matter |
|---|---|
| Dark stage | Band `#101213`, figure `#151819`, well `#0c0e0f`; hairlines `rgba(255,255,255,.08)`; grid every 2 CU at `.06`, baseline `.26`, hour columns at `.035`; the future after "now" washed with `.018` |
| Scale | 23px per 30-minute slot, 17px bars, 30px per CU from 0 to 8 (the pool's 8 CU ceiling) |
| Hatch | SVG pattern, 6px, rotated 45°: `#ff6a2b` at .14 under 1.6px stripes at .78. Each bar has a 1.5px `#ff7a3d` top cap and .35 side strokes. Selected: solid `#ff6a2b` with white stripes at .32. Live slot: the stripes slide 6px every .9s |
| Billing strip | `y 304`, 22px tall, the same hatch. Prices sit on 58px knock-out chips (`#0c0e0f`), so the hatch never runs through the digits. A segment too narrow for its chip ($0.04) gets its price beside it. Suspended time is a 1.5px `#9aa3a8` line with 3px end squares and "$0.00" |
| Tooltip | 232×78, `#1b1f21`, 1px `rgba(255,255,255,.13)`, square corners. Row 1: "6.00" at 22px mono 500, "CU avg" and the time range. Under a hairline: "30m at $0.14 / CU-h" and the cost `$0.420` in `#ff8a57`, so the number is worked out in front of you |
| Tooltip placement | Beside the bar (flipped near the right edge), lifted to `min(barTop − H/2, roof − H − 14)`, where `roof` is the top of the tallest bar the box would cover. The notch sits on the crosshair just above the bar |
| Crosshair | A vertical `rgba(255,255,255,.45)` dashed `2 3` line down to the bar; a horizontal `.16` dashed `1 3` line under the bars back to the axis; a 38×17 boxed axis value with an orange stroke |
| Cold-start pin | A 4px square with a dashed `2 2` leader at `rgba(255,255,255,.34)` down to the first bar after the suspend; "cold start" and "+410 ms" in two short lines to its right |
| Header | "$5.03" in 46px Geist 500, −.035em, tabular numbers; stats with 1px left hairlines, an 11px uppercase label at .08em and a 20px mono value; a 6px orange live dot with a 3px halo, pulsing 1.6s |

**Motion.** On load, the day draws in from the left: a clipPath rect grows from the axis to "now" over 1.5s with a cubic ease-out. The tooltip and crosshair stay hidden until the draw finishes, then fade in. The replay button runs it again, the live bar's hatch slides, and the billing clock ticks each second. Pointer and arrow keys scrub the slots (empty slots are skipped), and leaving the chart returns to the peak. With `prefers-reduced-motion`, the chart is drawn whole and `svg.pauseAnimations()` stops the hatch.

## The numbers (all derived from one slot table)

- Billed CU-hours: 35.90, so the cost is 35.90 × $0.14 = $5.026, shown as **$5.03**.
- The strip: $0.04 (00:00 to 00:40) + $4.74 (06:52 to 19:44) + $0.25 (20:39 to 22:41) = $5.03.
- Time: billed 15h 34m + suspended 7h 07m (6h 12m overnight plus 55m in the evening) = 22h 41m.
- The comparison: a fixed 6 CU instance for 22h 41m costs $19.05, and 5.03 / 19.05 gives −73.6%, shown as **−74%**.
- The tooltip: 6.00 CU × 0.5 h × $0.14 = $0.420. Every other slot recomputes from the same table.
- Billing now: 22:41:14 − 20:39 = 02:02:14.

## Lessons: what had to be fixed to make it look right

1. **Small mono labels failed at 1x.**
   - Measured: `#88959b` gave 2.7:1 on the panels and the chart's `#5f686d` gave 3.4:1, and several labels were 10 to 10.5px.
   - Fix: every label is at least 11px. ink-3 is now `#5e6a70`, ink-2 `#4b575d`, and dark ink-3 `#78838a`. Labels on mid-tone fills get their own darker ink (`#3a454a` in the sub-boxes, `#273035` on the strata).
   - How it was checked: a probe takes every text box from the DOM and samples glyph against background in the 2x PNG. Every label is now at least 4.5:1; the ghost branch is at 4.35 by design.
2. **Don't ghost with `opacity`.** `opacity:.5` on the branch dropped its name to 2.1:1. Explicit lighter colours keep it plainly behind the live node and still readable.
3. **A wire label needs a gap wider than the word.**
   - The problems: "writes" (41px) sat on the Storage pool's dashed border in a 36px gap, and "offload" (48px) touched the Object store in a 56px gap.
   - The fix:
     - moved the Storage pool 20px right;
     - narrowed the Page server and Log service from 210 to 190 and the Object store from 188 to 178;
     - moved the writes riser to x=604.
   - Both labels now have 8 to 12px of air each side, and the markers moved back to their box-edge midpoints.
4. **A tooltip on a peak hides its neighbours.** The 132px, five-row tooltip covered the tops of seven bars to the right of the peak. The fix:
   - rebuilt it at 78px, with the value and time on one row and the working ("30m at $0.14 / CU-h → $0.420") on one line;
   - placed it above the tallest bar it would cover;
   - moved the notch to the crosshair instead of the bar's top corner.
5. **Every part of a total must be visible.** The 40-minute $0.04 segment was narrower than its chip, so it had no price, and the strip read $4.74 + $0.25 = $4.99 under a $5.03 headline. Its price now sits beside it, and the idle line starts after the price.
6. **Give the chart an awkward truth.** Scaling to zero has a price, so a pin at 20:39 reads "cold start +410 ms". Set to the left of its pin, it read as a label for the 18:00 bars; set to the right as two lines, it sits over the bars it explains.
7. **Check every tour stop for collisions, not only the first.** The branch stop sat 5px under the app's sub-label, so it moved down 16px. The callout rose 6px, leaving 16px above it and 13px above the Storage pool, where it had been 22px and 10px.
8. **One radius family.** The tooltip's 3px radius was the only round corner in a square system, so it is now 0. The figures are renumbered fig. 1 and fig. 2 to match the two plates.
9. **One line must read at 1x.** The callout title went from 13 to 16px. It is the annotation and the claim, so it has to be the easiest text in the figure.
10. **Render a timed page with a fake clock.** The tour's 4.2s timer starts when the script runs, so a fixed wait after fonts load landed on stop 01 or stop 02 depending on load time.
    - `context.clock.install()` plus `page.clock.pauseAt()`, then `runFor(2600)`, gives the same frame every time: sweep done, tour on stop 01.
    - For the same reason, frames taken from load never show the sweep. Record it by pressing replay and grabbing frames at 250, 800 and 1700ms.
11. **Scrub every state.** Moving the pointer across all 34 billed slots confirmed that the tooltip stays inside the plot and the cost recomputes for each one. The only overlaps are in hover states: over the peak's top (slots 18 to 27) and over the cold-start pin (slots 34 to 38 and 45).

## Checklist (final render, 1x and 2x)

- [x] **Claim.** Fig. 1: compute is split from storage, so it scales to zero and branches copy nothing. Fig. 2: you pay only while compute runs. Both read with the caption covered.
- [~] **Company and person.** Ledgerline carries across both plates. The person (`@amensah`, pr-482) appears only in fig. 1, because the billing chart has no natural place for a second mention.
- [x] **Numbers.** Every number is odd and specific and computes (see above).
- [x] **Awkward truth and live state.** The awkward truth is the +410 ms cold start. The live states are the callout tour with a selected marker, the frozen tooltip, the ticking billing clock and the sliding hatch on the live bar.
- [x] **Hero object.** Fig. 1: the black callout and the selected marker on the live Query engine; it is the only lifted object, and orange marks hotspots only. Fig. 2: the solid peak bar and its tooltip; every other bar is hatched.
- [x] **One readable line.** The 16px "SCALES WITH LOAD"; the 46px $5.03 and the 22px "6.00" in the tooltip.
- [~] **Leaves the frame.** Fig. 1's callout breaks the outer box. Neither plate is cropped or faded: like Warp's figures and Neon s09, these are whole plates inside a figure frame, and the right end of the chart is real data (the future after 22:41).
- [x] **No crop through a key number.** The art fills its well.
- [x] **Edges and shadows.** Edges are 1px rings. The only light-side shadow (the callout's) is slate-tinted and pulled in. The dark side uses hairlines and a ring on the tooltip.
- [x] **One accent.** `#ff6a2b`, spent on hotspots and billed compute. The stage is flat on purpose, following the figure references: Warp uses no light.
- [x] **Relations on their objects.** Every arrow ends on a border, the leader ends on its marker at all three stops, and the cold-start leader ends on its bar. No crossings.
- [x] **Still frame and motion.** The still is complete at every moment. The motion explains: the day draws in, and the tour walks the claims. Reduced motion shows stop 01 and the whole chart, checked in a reduced-motion render.
- [x] **Live and sharp.** HTML, SVG and a 2x canvas, sharp at 2x. One figure shell, one square radius family, one shadow.
- [x] **Next to the references, it holds up.** It is denser and more legible than Neon s09 (sizes, LSNs, a branch owner, 4.5:1 labels against Neon's faint mono), and the billing strip makes Trigger.dev s05's $0.00 line add up to a total.
