# Dark glass window: tested example

File: `dark-glass-window.html` (one self-contained file: inline CSS and SVG, Google Fonts Inter and Geist Mono, no images). Render: `dark-glass-window.png` (1440 wide, deviceScaleFactor 2, reduced-motion still, which is the finished frame).

The fictional product is Lumen, a keyboard launcher for Mac with a team command board. All names are invented: Priya Raman, Tomás Lindqvist, Maya Okafor, the apps Cadence (calendar) and Quill (notes), command IDs CMD-190 to CMD-248. No real brand appears as the product.

**Story sheet.** Thursday 13 November. At 10:26 AM the design crit with Priya and Tomás starts in 4 minutes (10:30), and Lumen gets you into it with four letters. After the crit, the on-call handoff thread runs from 10:58 to 11:06: the handoff is five links pasted by hand every time, so Priya asks Lumen to make it a team command, and CMD-248 lands in Building bound to ⌥⌘H. What carries over: Priya and Tomás from the top hit in 01 are the people in the 01 → 02 thread, and the time moves forward.

## 01 Launcher window

**Claim.** Type four letters from anywhere, and the next meeting is one keystroke away.

**What it shows.** A Mac desktop inside a dark glass frame. The menu bar shows "Design crit · in 4 min" and "Thu Nov 13 10:26 AM". The launcher window is open with "meet" typed and an amber caret:
- **Top Hit:** "Join Next Meeting · Design crit with Priya, Tomás · Starts in 4 min ⌃⌥J" (selected).
- **Commands:** Schedule Meeting (Cadence), New Meeting Note (Quill, alias `mn`), Mute Mic for Meetings (⌃⌥M).
- **Files:** "Q4 Planning — meeting notes.md" and "Meeting Recording 2026-11-12.mov · 1.4 GB". The second row fades under the glass pills.
- **Footer pills:** "Ask AI ⇥" and "Join Meeting ↩ · Actions ⌘K". The primary action follows the selection.

Below the window: a five-key dock with the Lumen key raised and a "Launcher ⌥ Space" tooltip. Warm rays rise from behind the dock. The frame's bottom never shows; the stage fades it into the page.

**Numbers that compute.** 10:26 AM + "Starts in 4 min" = the 10:30 crit, in both the menu bar and the top hit. The 02 thread starts at 10:58, after the crit.

**Learned from:**
- **Raycast s02** (`www-raycast-com`): the glass frame around a dark desktop; a launcher window with a selected row, a list fading under plus-lighter pills, the dock with a raised key and its tooltip, red light rising behind the dock.
- **Raycast Pro s01** (`www-raycast-com-pro`): the window's shadow stack, top highlight and inset ring on a near-black page, and type sizes inside the window.

| Technique | Values that matter |
|---|---|
| Glass frame (Raycast) | `.frame` 1200x936, radius 19, `border:1px solid rgba(255,255,255,.08)`. Fill: `radial-gradient(85.77% 49.97% at 51% 5.12%, rgba(255,196,150,.11), rgba(222,226,255,.08) 45.83%, rgba(241,242,255,.02))` over `rgba(0,0,0,.44)`. Shadow `0 0 40px 20px rgba(255,255,255,.03), inset 0 .5px 0 rgba(255,255,255,.3)`. The screen sits at `inset:8px`, radius 12, ring `0 0 2px rgba(255,255,255,.19)` |
| Stage crop | `.stage1` 960 tall with `mask-image:linear-gradient(#000 80%, transparent 100%)`, so the frame dissolves before its bottom edge. A blurred 40px amber halo sits under it |
| Wallpaper: light from behind the dock | A conic gradient from `-84deg at 50% 88%` with alternating coral/amber rays (alpha .26 to .66), blurred 14px and masked by a radial gradient. On top: a repeating conic of 0.35° hairline streaks at .10, a blurred `core` glow `rgba(255,170,84,.5)`, a top-down dim `linear-gradient(#07080a, rgba(7,8,10,.86) 20%, rgba(7,8,10,.38) 52%, transparent 80%)`, and feTurbulence grain at .35 in overlay |
| Window shadow stack (Raycast Pro) | 780x480, radius 24, `rgba(17,18,23,.96)`, `backdrop-filter:blur(30px)`. `inset 0 1px 0 rgba(255,255,255,.09), inset 0 0 0 1px rgba(255,255,255,.045), 0 0 0 .5px rgba(0,0,0,.75), 0 4px 8px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.8), 0 16px 48px 8px rgba(0,0,0,.2), 0 48px 120px -24px rgba(0,0,0,.65)`. The 0.5px black ring cuts the window from the lit wallpaper, and the 1px top highlight reads as glass |
| List fade under the pills | `.win-content` mask `linear-gradient(#000 calc(100% - 92px), rgba(0,0,0,.25) calc(100% - 46px), transparent calc(100% - 8px))`. The last file row runs under the pills at about 30% |
| Plus-lighter glass pills | 36px tall, radius 18, `linear-gradient(rgba(255,255,255,.15), .12 20%, .12 80%, .15)`, `backdrop-filter:blur(24px) saturate(1.5)`, `mix-blend-mode:plus-lighter`, ring `0 0 0 .5px rgba(0,0,0,.25)` |
| Rows | 44px, radius 10. Title Inter 500 14.5px at .9; subtitle 14px at .4; group labels 12px at .4. Selection is one absolutely placed `rgba(255,255,255,.1)` plate that slides (`transform .18s cubic-bezier(.3,.8,.25,1)`) |
| One accent | Amber `#ffb547`: the caret, "Starts in 4 min" `rgba(255,190,110,.86)`, the dot in the Lumen mark. The wallpaper is lit in the same warm range, so the UI borrows the stage's light |
| Dock keys (Raycast) | 54px keys, radius 12, `1px #2f3031`, `radial-gradient(1139.98% 138.18% at 0 0, rgba(255,255,255,.1), transparent)` over `rgba(14,15,17,.72)`. The live key is 68px, radius 16, `radial-gradient(79.21% 79.21% at 42.35% 0, #787878, #282828)`, `inset 0 1.15px 0 rgba(255,255,255,.19), 0 0 6px rgba(255,255,255,.25)` |
| Key caps | 18px tall, radius 6, `inset 0 0 0 1px rgba(255,255,255,.2)`, 11px glyphs in SVG (⌃ ⌥ ⌘ ↩ ⇥), so they stay sharp at 2x |

**Motion.** The window rises 28px and scales from .985 over 1s (`cubic-bezier(.2,.7,.2,1)`); the dock and tooltip follow 250 to 350ms later. After 3.6s in view, the selection walks Schedule → Note → Mic → Note → Schedule → Top Hit and holds 3.4s on the top hit. The right pill's label animates its width to the new action ("Open Command", "Create Note", "Mute Mic", "Join Meeting"). The caret blinks. With reduced motion, the top hit stays selected and nothing moves.

## 02 Focus composition

**Claim.** One message in a team thread becomes a team command on the board, assigned and bound to a shortcut.

**What it shows.** A chat thread in #on-call, at full strength, over a dimmed command board.

The thread, oldest to newest:
- **Maya Okafor, 11:02:** "Every handoff I paste the same five links into the incident doc…" (fading at the top).
- **Tomás Lindqvist, 11:04:** "Open the runbook, page the secondary and start the bridge call, all from one command?"
- **Priya Raman, 11:06:** "If it takes the incident ID, bind it to ⌥⌘H for the whole rotation." Then her follow-up: "**@Lumen** make it a team command, assign to me."
- **Lumen APP, 11:06:** "Done. It's in Building, assigned to you." It comes with a CMD-248 "On-call handoff ⌥⌘H" unfurl.

The composer is empty ("Reply…") with the send button at rest.

On the board, CMD-248 sits at the top of **Building 6** with an amber ring, Priya's avatar colour and the ⌥⌘H chip. The other columns:
- **Requested 14** peeks out from behind the card.
- **In Review 4** fades to the right.
- **Published 61** is a ghost.

**Numbers that compute.** Building 5 → 6 when the card lands. The column holds exactly 6 cards; the 6th sits in the bottom fade. In Review 4 = 4 cards. The new ID, CMD-248, follows the newest request, CMD-247. Run counts are 212, 1,384, 96, 917, 2.6k, 3.1k and 4.8k. The awkward truth is on CMD-233 "Rotate staging API keys": "2 of 9 runs failed", in a muted red chip.

**Learned from:**
- **Linear s04** (`linear-app`): a Slack thread over a faded kanban. Used here: the board container geometry (`left:-72px`, radius 22, 8% border), the inner panel `#0f1011` with `inset 0 0 0 1px #23252a` at opacity .8, the 96px issue cards with a 2% white wash, intersected masks, and an @mention plus a send button with a ring.
- **Linear customer requests s05** (`linear-app-customer-requests`): page-coloured shadows (`rgba(8,9,10,…)`) that only darken what sits underneath, used here to cut the thread from the brighter board. Also the stepped opacity of a receding stack.

| Technique | Values that matter |
|---|---|
| Stage fitted to the art | `.stage2` 1440x668, `overflow:hidden`. Thread 496x620 at `top:0`; board at `top:48px`, 1560x620, so it is cropped left (`left:-72px`), right (past 1440) and at the stage bottom. The board's fade ends 48px below the thread, so the section ends where the art ends. The page spacer after it is 56px |
| Two-edge dissolve (Linear) | Vertical `linear-gradient(#000 0, #000 56%, rgba(0,0,0,.45) 80%, transparent 100%)` intersected with horizontal `linear-gradient(to right, #000 0, #000 66%, transparent 94%)` (`mask-composite:intersect` / `-webkit-mask-composite:source-in`). Three rows stay at full board strength and row 4 is at about half, so the board reads as full in a still |
| Rear layer at 30 to 60% | Panel opacity .8. Card titles `rgba(255,255,255,.74)`, IDs .44, chips .54, column names .8. Measured peaks in the render: hero thread text 209 to 242 (82 to 95%); board titles 157 (62%) in rows 1 to 3, 114 (45%) in row 4, 58 (23%) in row 5; In Review 149 → 107; Published 32 to 42 (about 15%) |
| Hero card, no black drop shadow | `#151618` + `radial-gradient(70% 55% at 100% 0%, rgba(247,248,248,.05), transparent 70%)`, radius 16. `inset 0 0 0 1px rgba(255,255,255,.085), inset 0 1px 0 rgba(255,255,255,.07)`, then page-coloured `0 0 0 1px rgba(8,9,10,.7), 0 8px 16px rgba(8,9,10,.45), 0 0 72px 8px rgba(8,9,10,.8)`. On the black page the shadow is invisible; over the board it carves a dark moat around the card. A 1px `rgba(255,255,255,.22)` border follows the pointer through a 220px radial mask (it rests at the top-right corner) |
| Frame break | The thread rises 48px above the board's top edge and covers the board's left third. Requested shows a 77px sliver of its cards beside it, like Linear's Todo column |
| The one readable line | Message bodies are Inter 16/24 at .8. Priya's follow-up, the request, is `#f1f2f4` (measured 242) with an amber `@Lumen` chip `rgba(255,181,71,.13)` / `#ffc56e` |
| The relation, drawn on the object | The reply's unfurl and the board card share the amber ID `rgba(255,205,140,.8)`. Settled card: `border-color:rgba(255,190,90,.5)`, `linear-gradient(rgba(255,181,71,.045), rgba(255,181,71,.01))` over `#0f1011`, `inset 0 0 0 1px rgba(255,181,71,.1), inset 0 1px 0 rgba(255,220,170,.12)`, title at .96. No wire is needed |
| Thread crop | `.msgs` is a bottom-aligned flex column with `overflow:hidden`, masked `linear-gradient(transparent 0, rgba(0,0,0,.35) 26px, #000 80px)`. Older messages scroll off under the header the way a real thread does. Tomás's 10:58 message fills the top before the send and is pushed out after it |
| Accent spent once | Amber marks only the request (mention), Lumen's mark, and CMD-248 (unfurl ID, board ID and ring). The Building status ring is the same hue, so the column reads as the destination. After the send, the button drops to `rgba(255,255,255,.06)` so it stops competing |

**Motion.** The markup is the finished frame (`class="stage2 sent settled"`). With motion allowed, the script rewinds it to the "typed, not sent" state (transitions off for two frames) before it scrolls into view. Then, one thing at a time:
1. +1.4s: the send button presses (scale .94, 140ms).
2. The composer clears and Priya's line posts (grid rows 0fr → 1fr, .45s).
3. +0.5s: Lumen's reply expands and resolves from an 8px blur (.6s).
4. +1.0s: CMD-248 drops into Building (rows 0fr → 1fr, settling down 6px). The count steps 5 → 6 and the card flashes amber.
5. +2.5s: the flash settles to the resting ring (1.6s).

It holds 4.2s, fades the three new elements out, rewinds, types the request again at 24 to 54ms per character, and loops (about 11s). Frames checked at +0.2, 1.75, 2.5, 3.4, 6.5, 11.2 and 13.8s. With reduced motion, the script stops before the rewind, so the finished frame shows and nothing moves.

## Lessons: what had to be fixed to make it look right

1. **A rear layer can't fade before it says anything.** The board's vertical mask ran `#000 40% → transparent 90%` on a 596px board. That left about two rows readable, and the lower 250px of the section was black. Fitting the mask to the content (`#000 56%, .45 80%, transparent 100%`) and adding real cards to every column made the board read as a full board. The rear layer is legible at 30 to 60%, and the hero still wins because its text is 82 to 95%.
2. **Fit the stage to the art, not the art to the stage.** The stage was 640 tall with a 584 card, a board that faded out at about 580, and a 120px spacer: dead black under everything. Now the board's fade ends 48px below the card, the stage ends there, and the spacer is 56px.
3. **Three masks were one too many.** A third `to left` mask hid the board's left 35% behind the card, which the card already covers. The two-edge Linear dissolve (down and right) is enough. Without the third mask, the column behind the card peeks out on its right, which gives depth for free.
4. **Dim by ranking, not by blanket opacity.** Lowering the whole board makes it empty. Keep the panel at .8 and set its text alphas (titles .74, IDs .44, chips .54) so the board's best text sits about 20 points under the hero's body text. Measure the peaks; don't trust the eye on near-black.
5. **The still must prove the claim.** The reduced-motion frame used to be "typed, not sent": a request and a board with nothing new on it. The finished frame is now the markup, and the script rewinds it only when motion is allowed. The PNG, reduced motion and no-JS all show the reply and CMD-248 on the board.
6. **A sent message has to appear somewhere.** On send, the request used to vanish from the composer and Lumen answered nothing visible. Priya's follow-up now posts as a grouped line under her last message (no repeated avatar), and the reply answers it.
7. **Check every state of a bottom-aligned list.** The finished frame was full, but the start state was 100px short and left an empty band under the header. One older message fills it and scrolls off under the top fade once the reply posts.
8. **The hero needs separation once the rear layer is brighter.** On a dark page, a black drop shadow vanishes. A page-coloured shadow (`rgba(8,9,10,.8)`, 72px) shows only where it falls on the board. It carves the card out without a glow or a heavier border.
9. **Counts must match what is drawn.** "Building 5" showed 4 cards and "In Review 3" had to stay 3 while the board grew. Now each count equals its cards: one Building card sits in the fade, so the 6 is true after the send.
10. **Keep the story's clock straight across illustrations.** The thread ran 10:38 to 10:46, during the 10:30 crit that section 01 announces. Moving it to 10:58 to 11:06 makes it follow the crit.
11. **`overflow:hidden` on an inline-block at `line-height:1` clips descenders.** The width-animating "Join Meeting" label lost the tail of its "g" at 2x. `line-height:20px` on the label fixes it. Look at labels with g, j, p, q and y at 2x whenever an element clips.
12. **Truncate with a mask, not an ellipsis.** Board titles end in a 28px right-edge fade (`linear-gradient(to right, #000 calc(100% - 28px), transparent)`) instead of `text-overflow:ellipsis`.
13. **Copy under the title: two lines, no widow.** The section text wrapped to three lines with "amber ring." alone on the last one. Cutting about 20 characters fixed it.

## Checklist result (final render)

| Item | Result |
|---|---|
| Claim in one sentence, proved with the caption covered | Pass. 01: "meet" → top hit "Join Next Meeting · Starts in 4 min" → "Join Meeting ↩". 02: the request → Lumen's reply with the CMD-248 unfurl → CMD-248 ringed in Building 6. |
| One invented company and person, reused | Pass. Lumen; Priya and Tomás are in the 01 top hit and the 02 thread; Priya's avatar colour is on CMD-248. |
| Numbers odd, specific, and they compute | Pass. 10:26 + 4 min = 10:30 crit; thread 10:58 to 11:06; Building 5 → 6 with 6 cards; In Review 4 = 4 cards; CMD-248 follows CMD-247; 2 of 9 runs failed; 1.4 GB. |
| One awkward truth and one live state | Pass. The awkward truths: "2 of 9 runs failed" and the five links pasted by hand. The live states: the caret in "meet", the sliding selection, and the ring on the card that just landed. |
| Hero object is brightest, nearest, the only accent | Pass. 01: the launcher window (shadow stack, top highlight, the only full-white text). 02: the thread, at 82 to 95% against the board's 62% and below, carved out by the page-coloured shadow; the amber goes to the request and its result. |
| One line reads at 1x (16 to 28px, full contrast) | Pass. 01: "meet" at 19px white. 02: "@Lumen make it a team command, assign to me" at 16px `#f1f2f4`. |
| Leaves its frame (crop + fade); one layer breaks the edge | Pass for 02: the board is cropped on three sides and dissolved on two, and the thread breaks the board's top edge by 48px. 01: crop and fade pass (the frame's bottom is never seen). The break is left out on purpose to keep Raycast s02's composition: the desktop frame is the crop, and a toast at the top-right would crowd the window's corner. Flagged as the one deliberate exception. |
| No crop cuts the key word; art fills 60%+ of the cell | Pass. Crops go through the Requested column behind the card, the Published column and the last file row, never through CMD-248, a count or the request. The art spans the full 1440 width in 02 and 1200 of 1440 in 01. |
| Rings, hairlines and highlights (dark), weaker rear layers | Pass. 0.5px black ring plus 1px top highlight on the window; inset 8.5% hairline plus top highlight on the thread; 8% borders on the board at .8. |
| One accent; stage lit from the brand, UI borrows it once | Pass. Amber `#ffb547`: the 01 wallpaper's light, then the caret and "Starts in 4 min"; in 02, the mention and CMD-248. |
| Relation drawn on the object; wires end on nodes | Pass. The ring sits on CMD-248 itself, and the unfurl repeats its ID and shortcut. No wires. |
| Still complete; motion explains; reduced motion shows the end state | Pass. Every captured frame is a complete UI state; the motion is the claim (post → reply → card lands → count steps). The reduced-motion render is the finished frame. No console errors in either mode. |
| Live HTML/CSS/SVG, sharp at 2x; one shell, one radius family, one shadow scale | Pass. Radii: window 24 / pills 18 / rows 10 / caps 6; thread 16 / composer and unfurl 8; board 22 / panel 12 / cards 9. Every glyph is SVG or live text. |
| Holds up next to the references | Pass. Beside Linear s04, the board is legible deeper (three rows full, a fourth at half) and the still shows the result Linear's still only promises. Beside Raycast s02, the window, pills, dock and lit wallpaper match its build. |
