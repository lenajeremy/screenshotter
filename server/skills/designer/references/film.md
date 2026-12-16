# The page as a film

Most of the strongest sites are directed like short films: an opening, scenes, hand-offs and an
ending, with the scroll as the playhead. In the 190-site study, 165 used scroll choreography (GSAP and
ScrollTrigger or similar) and 136 held a section on screen while its content kept changing. Motion on
these pages does a job: it shows the product acting, or it makes the idea visible. Fade-ups on every
block are what the studies call the agent default.

The interface's small motion (hover, button press, menu) follows
[motion-video.md](motion-video.md). This file is about the story.

## The parts of the film

**The opening (0 to 5 s).** The first seconds are a title sequence, not a headline block.
- A wordmark alone for a moment, then the work arrives behind it (Affinity holds its wordmark about
  10 s).
- A loader that is the brand: Metalab's pill curtain, KOBU's wordmark curtain that inverts and lifts,
  Nite Riot's film credits, Dropbox's grid drawing itself before it fills.
- A scene that builds itself: basement.studio's wireframe room rendering to a dithered image; Air's
  glass lettering drawing in (about 3 s); Antimetal's dots settling into a graph.
- A self-playing product demo: ElevenLabs, Extra typing its pitch in a compose window.
- Keep it short on product pages: the hero must be readable by about 2.5 s. Studios and launches can
  hold longer.

**Held scenes.** A section pins while the scroll changes what's in it: a diagram builds (Legora's glass
stack, General Intelligence Company's figure through four states), a chart draws (Antimetal), a
sentence brightens word by word (Eat Real Food), words swap in place (Air's Collect / Approve / Share),
a background changes colour (Mixpanel, Daylight). A held scene usually lasts 1 to 3 viewports of
scroll. Hold where there is an argument to make, not everywhere.

**One object carries the story.** One thing travels through the page and changes: Legend's pinned
object morphing through scenes; Inkwell's image set as a scatter, then a ring, an arc and a stack;
Pally's seven dots becoming platform icons, then faces, then the logo; Jeton's discs; Atlas Card's glass
card falling into a city and becoming the sign-in panel.

**Hand-offs.** One scene becomes the next instead of ending: Air's lettering shrinks into the nav logo;
Extra's hero film shrinks into an attachment; Daylight's splash panel becomes the hero panel; Analogue's
hero shrinks into a rounded card; Cash App Design zooms through a tile into the next scene.

**The ending.** Return to the opening: Air's same word over a meadow at night; Cosmos's falling tiles;
Acctual's invoice in the footer; Humble's stage curtains; Tines' overgrown "100x" tamed into one colour.
The final action sits inside that scene, not in a small band before the footer.

## Motion that argues

Before adding any motion, say what it argues. Keep it only if the page loses a point without it.

- **The product acting:** a chat types itself, an amount counts up, a toggle flips and prices change,
  a merchant name un-scrambles (Mercury, Spade, Wispr Flow, Cofounder).
- **The idea made visible:** noise into order (Antimetal), chaos into calm (Ramp), seven lines into one
  (Ease), day into night (Daylight Computer).
- **The world alive:** drifting clouds (Air), a live clock in a pixel park (General Intelligence
  Company), ambient equaliser bars (Cassette). Slow and quiet.
- **Decoration (cut it):** every block fading up, parallax on everything, hover lifts, spinning logos.

## How to build it

Use GSAP with ScrollTrigger, and Lenis for smooth scrolling when scenes are scrubbed. Load them from a
CDN or npm. Everything below respects `prefers-reduced-motion`: give each effect a static end state.

**A held scene with scrubbed changes**

```js
gsap.registerPlugin(ScrollTrigger);
const tl = gsap.timeline({
  scrollTrigger: { trigger: "#scene", start: "top top", end: "+=200%", scrub: 0.6, pin: true },
});
tl.to("#object", { scale: 0.6, rotate: 12 })
  .to("#bg", { backgroundColor: "#0b1020" }, "<")
  .from("#caption-2", { autoAlpha: 0, y: 24 }, "-=0.2");
```

**A sentence that brightens word by word** (wrap each word in a span first)

```js
gsap.fromTo("#statement .w", { opacity: 0.18 }, {
  opacity: 1, stagger: 0.08, ease: "none",
  scrollTrigger: { trigger: "#statement", start: "top 70%", end: "bottom 40%", scrub: true },
});
```

**A hero that shrinks into the nav** (the FLIP plugin, or a scrubbed transform toward the logo's box)

```js
const logo = document.querySelector("#nav-logo").getBoundingClientRect();
const hero = document.querySelector("#hero-word").getBoundingClientRect();
gsap.to("#hero-word", {
  x: logo.left - hero.left, y: logo.top - hero.top, scale: logo.width / hero.width,
  scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: true },
});
```

**A rendered object that turns as you scroll** (a Blender turntable as an image sequence on a canvas)

```js
const frames = Array.from({ length: 96 }, (_, i) => `/turn/${String(i).padStart(4, "0")}.webp`);
const imgs = frames.map((src) => Object.assign(new Image(), { src }));
const ctx = document.querySelector("#turn").getContext("2d"); const s = { f: 0 };
gsap.to(s, { f: frames.length - 1, snap: "f", ease: "none",
  scrollTrigger: { trigger: "#turn-scene", start: "top top", end: "+=150%", scrub: true, pin: true },
  onUpdate: () => ctx.drawImage(imgs[s.f], 0, 0) });
```

**A film scrubbed by scroll:** encode with a keyframe on every frame so seeking is smooth
(`ffmpeg -i in.mp4 -g 1 -crf 22 -an out.mp4`), then set `video.currentTime` from a ScrollTrigger's
progress. Keep such films short (3 to 8 s).

**Colour that changes with the scroll:** animate CSS custom properties on `:root` from a
ScrollTrigger, so the page background, the type and the accents change together.

**Real-time 3D:** three.js with a glTF exported from Blender (see [production.md](production.md)); drive
the camera or the model's rotation from ScrollTrigger progress, and the pointer for small parallax.
Cap the pixel ratio at 2 and pause rendering when the canvas is off screen.

## Timing

- Entrances, when there are any: 400 to 900 ms, a strong ease-out (`power3.out`, or
  `cubic-bezier(0.16, 1, 0.3, 1)`), a 10 to 30 px rise or a blur-to-sharp, staggered 40 to 80 ms.
- Scrubbed scenes: `scrub: 0.5` to `1` for a little smoothing; 100% to 300% of the viewport per held
  scene.
- Ambient loops: slow (marquees at 30 to 60 px a second, clouds slower), and paused when off screen.
- The page must be fully usable without any of it.

## Designing motion on a static board

A board can't play motion, so storyboard it:

- One frame per scene state, side by side, with the scroll position and what changes written in the
  frame's name ("Scene 2 at 40%: the card lands in the city").
- Draw the start and end of every held scene, and the moment of each hand-off.
- Prototype the opening and the main set piece in code early, and watch it move in a browser (or
  record it) before building the rest.
