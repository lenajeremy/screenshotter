# Layered scene: tested example

File: `layered-scene.html` (one self-contained file: inline CSS and SVG, Google Fonts Geist and Geist Mono, no images). Render: `layered-scene.png` (1440 wide, deviceScaleFactor 2, in a viewport as tall as the page so both scenes play on load, captured 8s after load with the animations finished).

The fictional product is Harbor, an incident response tool. All names are invented. Fernway is the Harbor customer whose workspace both illustrations show. Priya Raman leads the incident, Tomás Ferreira runs comms, and Hana Kim is the payments on-call. IDs: INC-4471, deploy #8812, `v2.42.0` (bad) and `v2.41.3` (good), change ch-2291, follow-ups ENG-2210 to ENG-2212.

**Story sheet (one series feeds both charts, the terminal, the tooltip and the toasts):**

| Time | Event |
|---|---|
| 02:11 | Deploy #8812 ships `v2.42.0`; the checkout 5xx rate starts to climb |
| 02:13 | Peak 14.2% (1,284 of 9,042 checkouts a minute); `PaymentsAPIHigh5xx` fires |
| 02:14 | Priya Raman is paged and acknowledges in 48s |
| 02:16 | SEV1 declared, `#inc-4471` opened (the incident clock starts) |
| 02:29 | Harbor AI: 94% of failing requests hit pods on `v2.42.0`, whose card-token client times out against `vault-proxy` |
| 02:34 | Rollback to `v2.41.3` starts from the CLI |
| 02:37 | Priya pages Hana Kim; rollout 4/6, rate 6.1% (**scene 01**) |
| 02:38 | Rollback complete, 6/6 pods healthy |
| 02:40 | Back under the 2% SLO (over it from 02:12, so 28 minutes) |
| 02:44 | Status page set to Monitoring |
| 02:57 | INC-4471 resolved at 0.38% (**scene 02**) |

## 01 Desktop scene: "Paged at 2:37 AM"

**Claim.** Harbor pages the on-call engineer and runs the incident in every place the team works: on the phone, in the app and in the terminal.

**What it shows.** A Mac desktop at 2:37 AM on a dusk wallpaper, with four layers:
- **The INC-4471 window** (the hero): SEV1, Investigating, the affected services, the roles (Hana Kim "Paging…"), a live 5xx chart with deploy and rollback markers at 6.1% and falling, and a timeline whose oldest rows fade out.
- **Hana's phone** crosses the window's left edge: a lock screen with a critical Harbor notification, "Priya Raman paged you to INC-4471".
- **A terminal** crosses the right edge and is cropped by the desktop: `harbor rollback payments-api --to v2.41.3`, linked to INC-4471, rolling out 4/6, "14.2% → 6.1% and falling", with a caret.
- **A status pill** crosses the bottom edge: "Harbor AI is drafting the status page update…".

**Numbers that compute.** "Open 21:38" and "open 21m" = 02:37:38 − 02:16. The chart is the shared per-minute series, ending at 02:37 = 6.1%, the same value as the header and the terminal. The terminal's rollout steps read the same series: 10.9% (02:35), 8.2% (02:36), 6.1% (02:37). Its SLO line sits at 2%, and its deploy and rollback markers are at 02:11 and 02:34.

**Learned from:**
- **incident.io s01** (the hero desktop scene): a lock-screen phone paging you, a main window, a dark terminal and an AI status pill ("Scribe is taking notes…"), each on its own layer over a built wallpaper.
- **Cursor s00:** the window's shadow stack on a painted stage, and a CLI window that breaks out of the main window's lower right and covers its text.
- **Granola s00:** a pill crossing the window's bottom edge, and the collage of overlapping layers.

| Technique | Values that matter |
|---|---|
| Built wallpaper | `linear-gradient(180deg,#121935 0%,#1C2853 24%,#33457D 47%,#5F6A9F 66%,#A9849E 84%,#E3A48A 100%)` under two warm radials, five glow discs (`blur(56px)`, opacity .22 to .62, drifting 24 to 32s), 12 static stars, horizon streaks, feTurbulence grain at .32 in overlay |
| Menu bar | 30px, `rgba(10,14,34,.26)` + `backdrop-filter: blur(24px) saturate(1.6)`, hairline `inset 0 -.5px 0 rgba(255,255,255,.1)` |
| One shadow scale | `--lift-1` to `--lift-4`: a 1px ring plus layered, negatively spread drops, each tinted by `--sh` (`6,10,32` on the dusk desk). For example, `--lift-3` is `0 0 0 1px rgba(sh,.16), 0 18px 36px -18px rgba(sh,.42), 0 46px 90px -28px rgba(sh,.62)`. Window and terminal use 3, the phone 4, the pill 2 |
| Window shell | 884x688, radius 14, chrome `#F1F0EC` with `inset 0 1px 0 rgba(255,255,255,.8)`. The white body is inset 6px with radius 8 (14 = 8 + 6) |
| Phone hardware | 240x492, radius 44, a 5px bezel `linear-gradient(150deg,#47484E,#1C1D21 30%,#0E0F12 70%,#2A2B30)` with a 1px light inner rim, four side buttons and a 76x22 island. Notification glass `rgba(255,255,255,.2)` + `blur(22px) saturate(1.7)`, with two ghost cards below it (scaleX .93 and .85, opacity .62 and .34) |
| Phone placement | It covers the whole 176px sidebar below the On-call row. Its top sits at 316, 2px under the row boundary at 314, so its rounded corners expose no half words. It crosses the window's left edge by 56px |
| Terminal | 456x256, radius 12, `linear-gradient(#171B2D,#11152A)`, `inset 0 0 0 1px rgba(255,255,255,.07)` + top highlight + `--lift-3`. The stage crops 48px of its empty right side; every command line ends 20px or more inside |
| Fades and crops | The timeline is masked with `linear-gradient(#000 62%, transparent)`. Truncated sidebar text uses a mask fade, not an ellipsis |
| Chart tags | Each marker tag sits where the line is not: "deploy #8812" left of its line (the spike is to the right), "rollback" right of its line (the plateau is too close on the left) |
| Parallax | `data-depth` 3 (window), 8 (terminal), 13 (phone), 17 (pill); pointer offset × 1.2, eased with a .08 lerp |

**Motion.** Layers settle in 1.1s with `cubic-bezier(.16,1,.3,1)`: the window rises 24px and never fades, so a frame caught before the reveal still shows the product. The phone, terminal and pill fade in at 0.12, 0.24 and 0.5s. The notification drops in at 1.1s. The rollout steps 2/6 → 3/6 at 2.0s and → 4/6 at 3.2s, then holds on the designed frame. Live loops keep running: the Live ping, the open timer, the paging ring, the chart's now ring, the terminal spinner and caret, and the pill's shimmer.

## 02 Impact card on a brand stage: "Resolved in 41 minutes"

**Claim.** Rolling back deploy #8812 cleared INC-4471: checkout errors fell from a 14.2% peak to 0.38%, and the incident closed in 41 minutes.

**What it shows.** Harbor's impact view of the resolved incident, filling a stage lit in Harbor blue:
- **The header:** INC-4471, the title, a green "Resolved" chip, and the `payments-api` checkout 5xx rate with a 1h/6h/24h switch.
- **Four stats:**
  - "0.38%" now, with "↓ 13.8 pts from peak";
  - Peak 14.2% at 02:13;
  - Over SLO 28m (02:12 → 02:40), the awkward truth, with a red dot that matches a red bar on the chart's time axis;
  - Time to resolve 41m (02:16 → 02:57).
- **The chart (the hero):** the spike and the recovery from 02:00 to now (02:57), with tags on the deploy, rollback and resolved lines, and the SLO line.
- **Below the chart:** "Priya Raman resolved INC-4471 at 02:57", then the follow-ups list, cropped through its second row by the stage edge.
- **The frozen tooltip** on the 02:13 peak breaks the card's left edge: "14.2% of checkouts failing", "1,284 of 9,042 / min", and Harbor AI's "Peaked 2 min after deploy #8812".
- **The toast stack**, inside the app at the lower right: "INC-4471 resolved · Under SLO since 02:40 · open 41m" in front, with three older toasts receding behind it.

**Numbers that compute.** 14.2 − 0.38 = 13.82, shown as 13.8 pts. 1,284 / 9,042 = 14.20%. 02:16 → 02:57 = 41m. The series is over 2% from 02:12 through 02:39 and under it at 02:40, so 28m. The chart's x scale is 948px / 60 min = 15.8px a minute. The series ends at 02:57, where the now dot sits on the resolved line, and the axis keeps 3 empty minutes to 03:00. The toasts run in time order: 02:14, 02:16, 02:29, 02:38, 02:44, now.

**Learned from:**
- **Mixpanel s04 and s00:** the frosted double frame (a translucent rim, about 4 to 6px, round a white card) on a gradient stage in the brand colour, and the light through ribbed glass made from faint vertical columns. Mixpanel's card is small on a big stage, so this example keeps the frame and makes the card fill the stage.
- **Linear Customer Requests s05:** the receding toast deck: each older toast narrower, offset and fainter, with real content only on the front one.
- **incident.io s01:** the incident story and its toasts carried over from the desktop scene.

| Technique | Values that matter |
|---|---|
| Brand stage, one hue | `linear-gradient(164deg,#4D70FF 0%,#2F5BFF 38%,#2848E0 72%,#1E35B4 100%)` + a pale light at the top right `radial-gradient(46% 64% at 98% -10%, rgba(196,210,255,.72), rgba(140,166,255,.34) 40%, transparent 72%)` + a deep corner at the bottom left `rgba(14,22,120,.88)`. Two blurred discs drift (bloom at .42, deep at .7) |
| Fluted light | 11 columns of `linear-gradient(-90deg, rgba(255,255,255,.12), transparent 78%)`; grain at .3 in overlay |
| UI borrows the stage once | `#2F5BFF` appears in the UI only as the error-rate line (2px), its area (`.2 → .04 → 0`), the peak point and the now dot. Code chips, links, the status-page icon and the legend swatch were made neutral so blue means the series |
| Frosted double frame | Rim 1056 wide at (136, 80) and 720 tall, so it runs 80px past the stage bottom. Padding 6px, radius 20, `rgba(255,255,255,.24)` + `blur(14px) saturate(1.4)`, ring `inset 0 0 0 1px rgba(255,255,255,.32)`, top highlight `.72`, `inset 2px 2px 2px` white `.26`, `inset -2px -2px 4px` navy `.12`, then `--lift-3` tinted `--sh:12,22,104`. White card radius 14 (20 = 14 + 6) with the Mixpanel upward lift `0 -2px 24px rgba(12,22,104,.12)` |
| Fill | The visible card is 1056 x 640 = 71.5% of the 1312x720 stage (the old card was 25.8%). Stage bands of 136 / 120 / 80px on the left, right and top; it crops at the bottom |
| Stats row | Grid `1.55fr 1fr 1fr 1fr` in a 12px-radius hairline box with inset dividers; hero number 34/38 Geist 600, `-.04em`, tabular figures; the others 22/28 |
| Chart built for its annotation | 948x270. y max 20%, so the 14.2% peak sits at 71% height and leaves room for the tooltip. The y labels sit on the **right**, so the tooltip covers only empty grid above the baseline. Event tags are 11px mono in 19px boxes; axis labels 11px `#868B97` |
| Tooltip breaking the edge | 284 wide at (68, 297), `rgba(255,255,255,.9)` + `blur(16px) saturate(1.6)` + `--lift-2`. It crosses the rim edge by 68px. Its right edge (352) stops 23px left of the peak point (375.4). The 10px arrow at `top:47px` points at y 349 and ends 7px short of the point's halo. At its bottom (442) the rising line is at x 361.5, 9px clear |
| Receding toast deck | 380x64, `#16181E`, radius 12, inner ring `rgba(255,255,255,.08)` + `--lift-2`. Step back p: `transform-origin: 50% 0; translateY(p × -11px) scale(1 - p × .05)`, `opacity: 1 - p × .28` (1, .72, .44, .16, 0), `z-index: 10 - p`. Only `.front` shows its content; the others are bare edges |

**Motion.** The scene holds its finished frame in the HTML. When motion is allowed and the scene is out of view, the script arms an earlier frame that still looks complete: the chart without its line, no tooltip, and two toasts. On entry it plays one thing at a time:
- **0 to 1.3s:** the line draws (`pathLength="1"`, dashoffset 1 → 0, `cubic-bezier(.45,0,.2,1)`).
- **1.05s:** the area and the now dot fade in.
- **1.25s:** the tooltip pops in (8px rise, scale .96, blur 4px → 0).
- **From 1.6s:** the toasts deal in every 620ms in time order. Each incoming toast slides 18px in .6s and becomes opaque in .2s. The outgoing toast's text fades only after a .3s delay, once the new toast covers it.

It holds from about 4.1s. With reduced motion, nothing is armed and the page is the finished frame.

## Lessons: what had to be fixed to make it look right

1. **A small card on a loud mesh is the tell, even when the card is good.** The old scene put a 524x452 card (26% of the stage) on a six-hue mesh (indigo, cyan, pink, orange, violet, yellow). The fix:
   - the card now fills 71.5% of the stage and runs off its bottom edge;
   - the stage is one hue, Harbor blue;
   - that blue comes back in the UI exactly once, as the line.

   The UI's other blue had to go too: code chips, the "Open postmortem" link, the tooltip's legend swatch and the status-page toast icon.
2. **The tooltip covered the number that carried the point.** It sat over "0.38%". The fix:
   - the y axis moved to the right and its max rose to 20%;
   - the tooltip now sits left of the peak, crossing the card's left edge;
   - its size and position were measured in the browser, so its arrow stops short of the point and its bottom corner clears the rising line.

   A one-line AI note cut its height from 162 to 145px so it fits between the deploy tag and the line.
3. **Make the HTML the finished frame.** The old reveal hid everything and dealt the toasts from empty, so the full-page render caught no toasts at all. Now the markup is the end state, and the script only arms an earlier, still-complete frame when it will animate.
4. **Arm instantly.** Adding the start state with transitions on let the delayed transitions run halfway. A scene that played soon after load showed its tooltip and fill before its line. Arming now switches transitions off, adds `.pre`, forces a reflow and switches them back on.
5. **Translucent decks show through.** Older toasts at .72 and .44 opacity let each other's text bleed through above the front toast. Follow Linear: content in the front toast only. During a deal, keep the outgoing text until the incoming toast is opaque (`.2s` fade in, `.3s` delay on the fade out). Otherwise the stack flashes an empty dark block.
6. **Numbers drifted when each piece was written alone.** These were all fixed by reading every value from one per-minute series:

   | Was | Now | Why |
   |---|---|---|
   | "↓ 13.8 pts since rollback" | "from peak" | The rate was 12.4% at the rollback |
   | 01's tag "38% of checkouts failing" | "peak 14.2% failing" | 38% contradicted the 14.2% peak |
   | Tooltip "Began 2 min after deploy" | "Peaked" | The rise starts at 02:11 |
   | Chart data drawn to 03:00 | Data ends at 02:57 | "Now" was 02:57 |
   | "SEV1 declared 02:16" stacked as older than "acknowledged 02:14" | Time order | The toast order was wrong |
   | Terminal stepping to 2.7%, then 0.6% | Holds at 6.1% | The window it sits beside says 6.1% |
7. **Overlapping avatar stacks clip two-letter initials** ("P|", "T|"). Use single initials in stacks; keep two letters only on standalone avatars.
8. **Give rows room before you shrink type.** At 664px the roles row wrapped "Priya / Raman" and split the chips into "payments- / api". The fix:
   - the services joined the tag row;
   - the impact went to the roles row's right;
   - the rows got `nowrap`;
   - the sidebar narrowed from 208 to 176px.
9. **An overlapping layer should cover whole rows, not half words.** The phone left "ws", "tems" and "ments API 502s" sticking out of the sidebar. Now it covers the narrowed sidebar completely, with its top on a row boundary.
10. **Crop empty space, not the command.** The stage cut `--to v2.41.3` to `--to v2`. A shorter prompt (`priya ~ %`) fixed it, and the terminal dropped from 300 to 256px tall to remove dead space under the last line. Also, `white-space: nowrap` on IDs stopped "INC-" / "4471" breaking at the hyphen.
11. **Put chart tags where the line is not.** The deploy tag sat on the spike. Measure the series before placing each tag.
12. **Sequence the motion.** The toasts dealt while the line drew, and the terminal stepped while the notification dropped in. Each now waits for the previous move. The decorative star twinkle was removed.
13. **Beat the references on legibility.** Axis labels went from `#B5B9C2` (1.9:1 on white) to `#868B97` (3.4:1); event tags on the large chart went from 10 to 11px.
14. **Nest the radii and share one shadow scale.** The window body went from 10 to 8 (14 = 8 + 6), and the rim to 20 (= 14 + 6). Every layer on both stages uses `--lift-1` to `--lift-4`, tinted by the stage through `--sh`.
15. **Render tests need their own staging.**
    - **The still:** load the page in a viewport exactly as tall as the page, so every scene plays on load, then wait out the motion.
    - **Motion frames:** load in a 260px viewport (both scenes armed), then enlarge the viewport to start both at a known moment. Take 1x shots, because a 2x full-page shot takes over a second and smears the timing.

## Checklist result (final render)

| Item | Result |
|---|---|
| Claim in one sentence, proved with the caption covered | Pass. 01: phone page, incident window, CLI rollback and AI pill all name INC-4471. 02: "Resolved", "41m", the deploy → rollback → resolved markers and the front toast prove it without the heading. |
| One invented company and person, reused | Pass. Fernway's workspace in both; Priya Raman leads in both and resolves in 02; INC-4471, #8812 and v2.41.3 carry over. |
| Numbers odd, specific, and they compute | Pass. 13.8 pts = 14.2 − 0.38; 1,284 / 9,042 = 14.2%; 41m; 28m over SLO; 21:38 open; 6.1% at 02:37 in the chart, header and terminal. |
| One awkward truth and one live state | Pass. 28 minutes over SLO and a 14.2% peak; the SEV1. Live: ping, timer, paging ring, spinner, caret, shimmer (01); frozen tooltip and the arriving toasts (02). |
| Hero object is brightest, nearest, the only accent | Pass. 01: the INC-4471 window, the brightest layer, with the blue chart; the darker phone and terminal are nearer by design as edge breakers. 02: the white impact card, with the only blue in the UI as its line. |
| One line reads at 1x (16 to 28px, full contrast) | Pass. 01: the 20px incident title and the phone's 2:37. 02: "0.38%" at 34px and the 16px title. |
| Leaves its frame (crop + fade); one layer breaks the edge | Pass. 01: the timeline fades and the terminal is cropped by the desk; the phone, terminal and pill each cross a window edge (the desktop-scene form, as incident.io s01). 02: the card runs off the bottom; the tooltip crosses its left edge by 68px. |
| No crop cuts the key word; art fills 60%+ of the cell | Pass. Crops cut the terminal's empty right side and the second follow-up row only. 02's card covers 71.5% of its stage; 01's window and its layers cover about 64%. |
| Rings, tinted layered shadows, weaker rear layers | Pass. One `--lift` scale with rings and negative spread, tinted per stage; the toast deck steps 1 / .72 / .44 / .16; the phone's ghost notifications step .62 / .34. |
| One accent; stage lit from the brand, UI borrows it once | Pass. 02's stage is Harbor blue and the line is the only blue in its UI. 01's night sky is the brand blue warming to dawn, and its blue marks only the series and the rollback. |
| Relation drawn on the object; wires end on nodes | Pass. Tags on the deploy, rollback and resolved lines; the tooltip's arrow ends at the peak; the over-SLO bar sits on the axis span it measures. No wires. |
| Still complete; motion explains; reduced motion shows the end state | Pass. Frames at 0, 1.0, 1.8, 3.0 and 6.5s each look complete. The motion tells the story: the page lands, then the rollout advances; the spike draws, then the timeline deals in. Diffing the reduced-motion render against the finished frame leaves only the live loops (timer, paging ring, spinner, caret, shimmer). |
| Live HTML/CSS/SVG, sharp at 2x; one shell, one radius family, one shadow scale | Pass. Both frames are a 6px frame round a white body: radii 14/8 and 20/14, then 12 for toasts, the tooltip and the terminal, and 6 to 7 for chips. |
| Holds up next to the references | Pass. Next to incident.io s01 it has the same layered desktop with legible text and a story that checks. It beats Mixpanel s04 by filling the stage and annotating the data. Its toast deck matches Linear CR s05's ladder on a light card. |
