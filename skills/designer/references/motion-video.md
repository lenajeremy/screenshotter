# Motion and video

> This file covers the interface's own motion (entrances, hover, video placement). The page's story over the scroll (openings, held scenes, one object carrying the story, hand-offs, endings) is in [film.md](film.md), and it allows much more.


Measured in live browsers on 24 strong sites (Linear, Vercel, Raycast, Resend, Supabase,
Railway, Clerk, Stripe, Cursor, Perplexity Comet, Granola, ElevenLabs, Notion, Superhuman,
Things, Dia, Mercury, Ramp, Framer, Figma, Pitch, Apple, CleanShot, Teenage Engineering).

**The headline: strong sites move less than you'd think, and they put the motion in the
product, not the text.**

## Entrance (the first 3 seconds)

- **17 of 24 don't animate the headline.** It's simply there when the page paints.
- **11 keep the text still and move the product:** a scripted product demo in live HTML
  (Cursor's agent streaming edits, Railway's deploy, Granola's notes being typed), a muted
  hero video (Framer, Ramp, Apple, CleanShot), or one animated graphic (Stripe's ribbon and
  ticking GDP counter, Notion swapping one word in its headline).
- **If you animate the headline:**
  - one fade with a 10–20 px rise, or a 10 px blur-to-sharp;
  - 600–1000 ms, on a strong ease-out: `cubic-bezier(0.16, 1, 0.3, 1)` or
    `cubic-bezier(0.22, 1, 0.36, 1)`;
  - staggered: headline, then subhead, then buttons, then the product image;
  - all settled by about 1.5 s.
  - Linear: 1000 ms, opacity 0→1, `blur(10px)`→0, rising 20% of its height, staggered.
    Resend: 1000 ms from `translateY(16px)` and opacity 0.
- Nothing slides in from the side. Paint within 300 ms; don't keep the page blank waiting
  for an animation.

## Scroll

- **Reveals** (17 of 24): fade from 0 and rise 20–32 px (median 28), once per element,
  over 300–700 ms (Linear 420, Apple 320, Mercury 670 with a slight overshoot). Some use
  long opacity-only fades of 1–2 s. Don't copy the overshoot: reviewers reject any bounce on
  a calm page ("Animation shouldn't be bouncy"). Overshoot is for playful pages only.
- **Scroll-linked motion is rare:** only 4 of 24 have anything that keeps changing as you
  scroll. No decorative parallax. Scroll-linked scenes that tell the story are a different thing: see [film.md](film.md).
- **Pinned scroll stories** use plain CSS `position: sticky`: a 834–900 px panel inside a
  parent 2–3.5 viewports tall (Apple, Granola, Pitch). No GSAP pinning was found.
- CSS scroll-driven animations (`animation-timeline`) are in production at Notion, Railway,
  Stripe and Granola, for small things like a nav shadow appearing.
- **The nav while scrolling:** pinned and unchanged on 16 of 24. Some hide on scroll down
  (Stripe, Ramp, Apple) or gain a background once scrolled (Clerk, Mercury, Pitch). On dark
  or image-heavy pages, a translucent background with `backdrop-filter: blur(20–25px)`.

## Hover

- **Primary buttons change background colour only,** 10–20% darker on light or saturated
  fills (Stripe `#533afd`→`#4032c8`), lighter on dark fills (Vercel `#171717`→`#383838`).
  150–300 ms, `cubic-bezier(0.4, 0, 0.2, 1)` or ease-out. **No primary button lifts, scales
  or grows a shadow.** At most an arrow inside it nudges 2–6 px.
- **Nav links:** grey text goes to full strength, or a 5–8% tint pill appears behind it.
  100–300 ms.
- **Cards:** barely anything. The image scales 1.02–1.04, or brightness rises 3%, over
  160–300 ms (up to 800 ms on a strong ease-out for large media).
- **Text links:** a colour shift, or an underline appears, in 150–300 ms.

## Durations and easing

| Job | Duration | Easing |
| --- | --- | --- |
| Hover, colour, small state changes | 100–300 ms (150 and 200 are the most common) | `cubic-bezier(0.4, 0, 0.2, 1)` or ease-out |
| Scroll reveals | 300–700 ms | strong ease-out (`0.16, 1, 0.3, 1` or `0.22, 1, 0.36, 1`) |
| Hero entrance | 600–1000 ms per element | strong ease-out |
| Ambient loops (marquees, tickers) | 30–180 s per cycle | linear |

- No site's most common duration is above 320 ms.
- Springs (the Motion library) appear on 6 of 24 for entrances and hover. Use only critically
  damped springs (no overshoot) unless the page is playful.
- **Always ship a `prefers-reduced-motion` path.** 24 of 24 do: no movement, just the final
  state (or a plain fade).

## Video

- 12 of 24 sites use video, 40 videos in all.
- **Every one is `muted` and `playsinline`; none shows controls.** 31 of 40 loop. Hero clips
  autoplay with a `poster`; the rest start when scrolled into view (an
  IntersectionObserver).
- **Length:** median 11 s, range 3–41 s. Keep clips 5–15 s.
- **Content:** nearly all show the product in use (screen recordings, Apple's renders).
  Only 2 of 12 show people or scenery.
- **Framing:** inside a rounded card (12–28 px radius), `object-fit: cover`, no player chrome.
- **Files:** MP4 at 2× the display size; add WebM or AV1 for large hero clips.
- **Don't** make a big round play button over a thumbnail the hero. No strong page does.
  If you offer a longer film, a small chip under the button ("▶ Play video 0:47") or a text
  link is enough. Superhuman keeps a small pause button visible on autoplaying sections.

## In a static design (a board or a mockup)

You can't show motion, so show what moves: the product demo's most telling frame (a prompt
half typed, a deploy mid-log, a counter mid-count), a live-looking number, a marquee cut
off at both edges with an edge fade. Describe the intended motion in a comment or a
spec, using the numbers above.
