# Node graph: tested example

File: `node-graph.html` (one self-contained file: inline CSS and SVG, Google Fonts Inter, JetBrains Mono and Source Serif 4, no images). Render: `node-graph.png` (1440 wide, deviceScaleFactor 2, reduced-motion still).

The fictional product is Relay, a workflow automation and hosting tool. All names are invented. Harbor Labs is the Relay customer whose workspace both illustrations show. Okafor Logistics is Harbor Labs' customer. Mara Lindqvist and Ines are on the Harbor Labs team. IDs: run #4,183, invoice INV-2041, commit 7c41e9a.

## 01 Workflow graph (light)

**Claim.** When an invoice is paid, Relay routes the new customer down the right onboarding path on its own.

**What it shows.** Harbor Labs' "Enterprise onboarding" workflow in the middle of run #4,183.
- **The event card** ("invoice.paid", Okafor Logistics, plan `"enterprise"`, 64 seats, US$18,240.00 = 64 × US$285) breaks the card's left edge. A dashed link runs from it to the trigger port.
- **The trunk:** "Invoice paid" leads to "Find account", then to the selected node "Route by plan". The branch splits:
  - **Path A, Enterprise:** "Book kickoff call", then "Alert account team". The run took this path.
  - **Path B, Everyone else:** "Send welcome email", then "Wait 3 days". Skipped and dimmed.
- **The merge:** both paths join at "Update CRM stage", which is running. The next step, "Start health score", fades out where the card runs off the stage.
- **The inspector** on the right shows the branch rules. The event's plan and seats values sit in the same warm chips as the rule's `"enterprise"` and `50`, so input and rule read as one thought.
- **Awkward truth:** "Rule errors 3 · fell back to B", in red, under "Runs this week 1,206".

**Numbers that compute.** Badge durations 12 + 212 + 4 + 640 + 318 ms = 1.19s, the run bar's time. Adding the 156ms of "Update CRM stage" gives the 1.34s the bar shows on success. The inspector's "Matched Path A · 4ms" equals the branch badge. The event arrives at 09:41:06.8 and adds 224ms before the branch, giving "Last evaluated 09:41:07".

**Learned from:**
- **Loops s02** (lifecycle graph): card shell, two-line node recipe, symmetric tree, rounded elbows, selected node.
- **Render s00:** status pill in the title row, top right, with the name to its left; focus ring on the active card.
- **Weavy s01:** port dots where wires meet nodes, draggable nodes with live wires.

| Technique | Values that matter |
|---|---|
| Crop stage | `.stage-light` height 860, `padding-top:56px`, `overflow:hidden`. The card (bar 56 + body 800) runs off the bottom. The mask on a padded wrapper (`.wf-mask{margin:0 -64px;padding:0 64px}`) keeps the card's drop shadow inside the masked box: `linear-gradient(#000 716px, transparent 800px)`. |
| Card shell (Loops) | `#FDFDFC`, `1px #E9E8E6`, radius 14. Shadow `0 1px 2px rgba(0,0,0,.024), 0 18px 44px rgba(0,0,0,.055), 0 40px 80px -40px rgba(33,32,28,.18), inset 0 1px 0 rgba(253,253,252,.9)`. |
| Dot-grid canvas | `#F9F9F7` + `radial-gradient(#E2E1DD .9px, transparent 1px)` at `22px 22px`, offset 11px so dots sit between nodes. |
| Two-line node | 280x56, radius 10, `1px #E6E5E1`, shadow `0 1px 1px rgba(28,25,23,.03), 0 2px 6px rgba(28,25,23,.055)`. 30px icon tile (radius 8, `#F3F2EF` + inset 1px ring). Columns at left 40 / 280 / 520, symmetric about x 420. |
| Title row (Render) | `.row{display:flex;align-items:center;gap:8px;height:20px}`. Title `flex:1;min-width:0;overflow:hidden`, 13.5/18 Inter 600 `#21201C`. Badge `flex:none`, in flow, so it takes its own width and the title can never run under it. Subtitle 12.5/17 `#85837D` on the full width below. |
| Mask truncation | `.clip{mask-image:linear-gradient(90deg,#000 calc(100% - 36px),transparent)}`. JS adds `.clip` only when `scrollWidth > clientWidth`, after fonts load and on every badge change, so short text is never dimmed. No `text-overflow:ellipsis` anywhere. Shown on "CRM · match by billing email, then by domain". |
| One accent | Relay blue `#3557F5`: trigger tile, selection, run trail, path A chip, toggle, event-card tile. Everything else stays warm grey. |
| Selected node (Render) | `border-color:#3557F5; box-shadow:0 0 0 3px rgba(53,87,245,.14), 0 10px 22px -12px rgba(53,87,245,.45)`. Its icon tile tints to `#EEF1FF`. |
| Status badges | 20px pills, JetBrains Mono 500 11px, radius 6. ok `#EAF5EE/#1E7A4C` with check; run `#EEF1FF/#3557F5` with a 10px spinner; skip `#F1F0ED/#8D8B85`. Skipped nodes at `opacity:.5`, the next (unreached) node at `.72`. |
| Event card (frame breaker) | 244 wide at `left:-58px`: it crosses the card edge by 58px. Radius 10 (node family). Warm-tinted, pulled-in shadow, stronger than any node: `0 0 0 1px rgba(28,25,23,.08), 0 1px 2px rgba(28,25,23,.06), 0 14px 28px -10px rgba(50,44,30,.22), 0 30px 50px -30px rgba(50,44,30,.30)`. Mono 12/16 key-value list, keys `#8D8B85`, tabular numbers. Its header centre lines up with the trigger's centre (y 117 in wrapper space), so the link is straight. |
| Event link | Dashed `3 3`, 1px `#C9C7C1`, accent ports at both ends. Computed in canvas space from the card's layout box (`box(payload, wrap) − box(canvas, wrap)`); dragging the card redraws it. |
| Elbow connectors | SVG computed from node boxes: straight when centres align, otherwise `[x1,y1]→[x1,bar]→[x2,bar]→[x2,y2]` with radius 10 quadratic corners. Split bar 22px below the branch, merge bar 26px above the target. Stroke 1px opaque `#D6D4CF`. |
| Branch labels | Pills centred on each half of the split bar: 22px tall, inset 1px `#E3E2DE` ring. A 15px letter chip (A/B) turns accent on the path the run took. |
| Ports (Weavy) | `r=3` circles at each input, card fill, 1px `#C9C7C1`; turn accent when visited. |
| Inspector | 340px, hairline left border. Loops-style variable chips `rgba(99,99,94,.09)` + `0 0 0 2px` same-colour spread, radius 3. Values in a warm `#FBF1E8` chip. The taken path card gets an accent ring. The last-run list sits right after Options (`margin-top:4px`, not `auto`), so it stays above the fade. Error value `#B4432F`. |
| Canvas chrome | Run bar pinned top-right (moved from the bottom, which is now cropped). Editor/Runs segmented control with a sliding pill (Loops `left,width` transition). Breadcrumb "Harbor Labs › Workflows › Enterprise onboarding". |

**Motion.** Nodes enter staggered (Loops `lifecycleV2NodeIn`): `translateY(6px) scale(.985)` to rest, 55ms apart. Then a run loops every ~11s:
- Each node shows a "Running" badge and a faint accent ring (`0 0 0 3px rgba(53,87,245,.07)`), then turns into a check with its duration.
- The connector it leaves draws in accent with a stroke-dashoffset animation (duration `max(260, length*3.2)` ms).
- At the branch, path B turns "Skipped".
- The run bar flips to green "succeeded 1.34s", holds for 4.2s, then resets.

Nodes and the event card are draggable, and wires, ports, the link and labels redraw on every pointer move. With `prefers-reduced-motion: reduce`, the page paints the designed resting frame (path A done, B skipped, the merge node running) and nothing moves.

## 02 Project canvas (dark)

**Claim.** Every push deploys itself, and you watch the build happen on the map of your stack.

**What it shows.** The Harbor Labs "checkout" project in production, drawn as an infrastructure map:
- **storefront:** web service, Online.
- **api:** deploying, with a focus ring. This is the hero.
- **worker:** background worker.
- **invoice-sweep:** cron job, with a "Next run in 3h 12m" strip.
- **Data folder:** orders-db and session-cache, each with an attached volume strip.

A terminal floats in front, crossing the window's right edge. It shows:
- the commit "Fix tax rounding on partial refunds" at 16px, the line that reads at 1x;
- a 5-step progress bar (Clone, Install, Build, Push, Release);
- the build log, including an honest `WARN deprecated glob@7.2.3`.

A toast under the data folder says "Starting deployment…". The window runs off the bottom of a tinted navy-to-teal field and dissolves into it.

**Numbers that compute.** The timer shows 00:44 = 09:41:46 − 09:41:02. "Deploy live in 1m 08s" = 09:42:10 − 09:41:02. The pgdata usage bar is 36% = 18.2 / 50 GB.

**Learned from:**
- **Railway s03** (architecture canvas): near-black window, card colours, dashed right-angle connectors, folder group, stacked volume strip.
- **Railway s01:** build log with timestamps, toast.
- **Railway s05:** status dots.
- **Render s00:** focus ring on the deploying card; a terminal that is its own panel, with a spinner header, an active log line with an inset accent bar, line-by-line printing and segmented progress.

| Technique | Values that matter |
|---|---|
| Crop field | `.field` height 764, `padding:64px 80px 0`, `overflow:hidden`. The 760px window shows 700px. The mask on a padded wrapper (`.win-mask{margin:0 -80px;padding:0 80px}`): `linear-gradient(#000 600px, transparent 700px)`. The lower card row moved up 40px (top 412) so the cron strip stays above the fade. |
| Tinted field | `radial-gradient(45% 55% at 34% 18%, rgba(118,128,255,.30), transparent 70%)` (glow behind the deploying card) + `radial-gradient(40% 60% at 100% 100%, rgba(46,170,150,.22), transparent 70%)` over `linear-gradient(#1B2136, #18243A 55%, #163036)`. A 64px blueprint grid at .045 alpha, masked by a radial gradient. feTurbulence grain at .22 opacity in soft-light, to stop banding. |
| Window | `#0F0E16`, radius 14. Shadow `0 0 0 1px #2A2836, inset 0 1px 0 rgba(255,255,255,.05), 0 30px 60px -20px rgba(4,6,18,.65), 0 60px 120px -40px rgba(4,6,18,.6)`. The long shadow fixes Railway's weak edge on mid-tone fields. |
| Floating terminal (frame breaker) | Lives outside the masked window, in `.win-wrap`: `right:-48px; top:84px; height:572px; width:384px`, so it crosses the window edge by 48px and ends 44px above the field's bottom. Dark-page lift, a brighter ring instead of a darker shadow: `0 0 0 1px rgba(255,255,255,.12), inset 0 1px 0 rgba(255,255,255,.07), 0 2px 32px rgba(0,0,0,.25), 0 40px 80px -24px rgba(2,3,12,.75)`. |
| Dot grid | `#0D0C14` + `radial-gradient(rgba(255,255,255,.085) 1px, transparent 1.2px)` at 18px. |
| Service card | 200 wide, `#191723`, `0 0 0 1px #272533` ring (not a border, so the volume strip can overlap it), `inset 0 1px 0 rgba(255,255,255,.035)`, `0 12px 24px -14px rgba(0,0,0,.7)`. Name 13.5 Inter 600 `#EDEDF3`; public domains in lilac `#A9A6FF`; mono for cron expressions. |
| Icon tiles in place of brand logos | 22px, radius 6, a tinted gradient per service type (`rgba(hue,.26)` to `rgba(hue,.10)` + inset 1px ring at .28). This gives Railway's colourful logos without using any real brand. |
| Status dots | 8px with a 3px halo. Online `#3FCF8E`, idle cron `#E8B14C`, deploying `#7B86FF` beating from 3px to 5px over 1.4s. |
| Volume strip (Railway) | Outer card `#13111B`. The main block sits on it as its own rounded `#191723` with a ring and a small shadow, so the strip reads as a tray underneath. Mono size on the right, plus a 34x4 usage bar. |
| Folder group | `rgba(255,255,255,.012)` fill, inset 1px `#24222E`, radius 12, 42px header with folder icon and chevron. |
| Dashed connectors | 1px `#46444F`, `stroke-dasharray:4 4`, radius 6 corners. Kinks share one x (midway between the card column and the group), so parallel runs line up. Lines into the deploying card turn accent and march (`stroke-dashoffset` to -16 over 1s). Ports are `r=3` rings at both ends. |
| Deploying card focus ring (Render) | `0 0 0 1px #7B86FF, 0 0 0 5px rgba(123,134,255,.16), 0 0 60px -8px rgba(123,134,255,.45)`; breathes to 7px/.09 over 2.2s. Inside: "Building" with a mono timer pushed right, and 5 mini step segments (3px) that mirror the terminal steps. |
| Terminal content | `#0A0910`, radius 12. Header: service, a spinner chip `rgba(123,134,255,.13)`, mono timer. Then the commit row: avatar, 16px title, SHA chip, branch. Then 5 labelled 3px step bars. |
| Build log | JetBrains Mono 11.5/22. Dim timestamp column `#4D4B5A`. `==>` lines bright, `$` commands lilac, success green, warnings `#E3B566`, output indented and dim. The active line has `rgba(238,238,255,.05)` + `inset 2px 0 0 #7B86FF`. The top edge is masked so old lines fade. A blinking block caret. |
| Terminal footer | Pause button, green "Live tail" dot, filter field with a `/` key hint. |

**Motion.** Cards enter staggered. Build lines print one at a time with a 0.28s fade and 4px rise, spaced 380 to 620ms depending on line kind:
- The step bars, chip label, card label and both timers advance with the log.
- Lines trim off the top once the log is full.
- At "Deploy live", the chip turns green "Live", the card reads "Online · deployed just now", the dashes stop marching, and the toast becomes "Deploy live".
- It holds for 4.5s, then the loop restarts.

Cards and the folder are draggable with live wires. With reduced motion, the page shows the resting frame (mid-Build, the log at "[7/7] Exporting layers") and nothing moves.

## Lessons: what had to be fixed to make it look right

1. **An absolute badge reserves no space, so the title runs under it.** Pinning the badge `top:9px; right:10px` and widening nodes only moved the collision. "Running" is wider than "✓ 156ms", so it still overlapped "Update CRM stage". The fix is structural: title and badge share one flex row. The badge is `flex:none`; the title is `flex:1; min-width:0` and fades if it ever runs out of room. Nodes went from 272 to 280 for slack. A sweep through a whole live run measured the smallest title-to-badge gap at 17.9px ("Alert account team" while running), and no title ever needed to fade.
2. **Truncate with a mask, and only when the text is actually cut.** `text-overflow:ellipsis` gave "CRM · match by e…". A mask fade always on a `flex:1` title would dim the last letters of short titles too. So JS toggles `.clip` (a 36px right-edge fade) only when `scrollWidth > clientWidth`. It re-checks after fonts load and on every badge change, because the badge's width changes the room the title has.
3. **A whole card centred on a tray is the first tell.** Both illustrations were complete windows with even margins. The light card now starts 56px down and runs off the stage bottom. The dark window runs off the field bottom. Both fade over the last 84 to 100px. The fade starts below the last thing that carries meaning: the inspector's "Rule errors" row sat inside the first fade and had to move down 40px. One unreached node ("Start health score") is left in the fade, so the crop goes through a row, not through empty dots.
4. **Mask a padded wrapper, not the card.** `mask-image` clips everything outside the element's border box, including its own box-shadow. Put the mask on a wrapper with `margin:0 -64px; padding:0 64px`, so the side shadows survive and only the bottom fades.
5. **The frame breaker should carry the cause.** The light card's breaker is the event that started the run. Its plan and seats values use the same warm chips as the branch rule, so the picture explains why path A ran without a caption. The dark breaker is the terminal, pulled out of the window. It gets a brighter `rgba(255,255,255,.12)` ring and a deeper shadow, the dark-page way to say "in front". Both live outside the masked element, so they are never faded.
6. **Move chrome away from the crop.** The run bar was pinned to the canvas bottom and would have been cut off. Pinned top-right, it stays the live status.
7. **Chips need to fit their row.** The inspector's value chip (3px padding + 2px spread) was too tall for the event card's 16px rows; adjacent chips nearly touched. Inside dense lists, use `padding:0 2px` with the 2px spread.
8. **JetBrains Mono ligatures change log text.** `==>` rendered as a long-arrow glyph. Turn off `calt` and `liga` (`font-variant-ligatures:none; font-feature-settings:"calt" 0,"liga" 0`) on every mono element that shows code or logs.
9. **Scope class names in multi-illustration files.** The log kind `live` picked up the light card's `.live` pill rule (sans font, background), so the last log line turned proportional. Prefix illustration-level classes (`.wf-live`) and keep generic words out of state class names.
10. **Whitespace collapses.** Indented log output lost its hierarchy until the log spans got `white-space:pre`.
11. **A progress bar on a card's bottom edge reads as a glitch.** A 2px bar touching the ring looked like a broken border. A row of 5 segments inside the card, mirroring the terminal's steps, reads as a design choice.
12. **Fill dead space with real product, not padding.** The inspector's gap got an Options section. The terminal got realistic build lines, top trimming under a mask, and a live-tail footer.
13. **Compute wires from layout, not from screen rects.** Use the `offsetLeft/offsetTop` chain up to a shared positioned ancestor. Entry transforms (scale, translate) then cannot skew the paths, and dragging calls the same draw function. The event link crosses two containers (wrapper and canvas), so it subtracts the canvas's box from the card's box in wrapper space.
14. **Use opaque wire colours.** Both branch edges share the trunk. With rgba strokes the shared segment darkens; with opaque `#D6D4CF` it stays one line.
15. **Keep corners crisp.** Integer node coordinates with 1px strokes are pixel-sharp at 2x. Corner radius 10 on light wires and 6 on dashed dark wires matches the references.
16. **Avatar stacks clip two-letter initials.** Use single initials, a -6px overlap and a 2px ring in the window colour.
17. **Design the still frame.** The reduced-motion view and the PNG show a mid-run frame (one node running, one path skipped, the build at step 3) rather than an empty or finished state. The animated version paints that frame first, then starts its loop.

## Checklist result (final render)

| Item | Result |
|---|---|
| Claim in one sentence, proved with the caption covered | Pass. 01: input values → branch rule → taken path. 02: deploying card wired to the live build. |
| One invented company and person, reused | Pass. Harbor Labs in both (breadcrumb, project). Ines edits the workflow and is in the canvas avatars. Mara Lindqvist ships the fix. |
| Numbers odd, specific, and they compute | Pass. 1.19s and 1.34s run totals, 4ms match, 64 × US$285, 00:44 and 1m 08s timers, 36% usage bar. |
| One awkward truth and one live state | Pass. "Rule errors 3 · fell back to B", a skipped path, the WARN line, a bug-fix commit. Running spinner, Building chip, caret, Live tail. |
| Hero object is brightest, nearest, the only accent | Pass. 01: "Route by plan" with the accent ring (the event card is nearer by design, as the frame breaker that points at it). 02: the api card with the focus ring and the field glow behind it. |
| One line reads at 1x (16 to 28px, full contrast) | Pass. Inspector "Route by plan" 17px; commit title 16px `#EDEDF3`. |
| Leaves its frame (crop + fade); one layer breaks the edge | Pass. Both cropped at the bottom with an 84 to 100px fade. The event card crosses by 58px; the terminal crosses by 48px. |
| No crop cuts the key word; art fills 60%+ of the cell | Pass. Only an unreached node and empty canvas fade, and the zoom pill and terminal-free canvas bottom fall below the crop; the clipped subtitle loses "domain", not the point. The card is 87% of the cell width. |
| Rings, tinted layered shadows (light), hairlines (dark), weaker rear layers | Pass. |
| One accent; stage lit from the brand, UI borrows it once | Pass. Relay blue on light; lilac on dark, with the field glow behind the deploying card. |
| Relation drawn on the object; wires end on nodes; no accidental crossings | Pass. Branch labels sit on the split bar; the event link ends on the trigger port; the two dark kinks share one x without overlapping. |
| Still complete; motion explains; reduced motion shows the end state | Pass. Frames at +0.7s, +2.6s, +5.2s and +9s showed the run drawing its path, "succeeded 1.34s", "Deploy live", then the reset. The reduced-motion render is the designed still, with no animation running. |
| Live HTML/CSS/SVG, sharp at 2x; one shell, one radius family, one shadow scale | Pass. Radii 14 / 10 / 6–8 / 3. |
| Holds up next to the references | Pass. Loops s02 (tree, elbows, node recipe), Render s00 (pill in the title row, focus ring, terminal panel), Railway s01 and s03 (dashed wires, folder, volume strips, log, toast). It adds the in-picture annotation those pages lack. |
