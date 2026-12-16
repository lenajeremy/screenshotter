# Production: making the assets

Strong pages are carried by real pictures, film and drawings, most of which the company already had or
shot for the job. A world faked with CSS gradients is a tell. This file covers when a design needs a new asset, how to make it,
and how to keep the set looking art-directed instead of like a pile of AI images.

## First: does it need a new picture?

Most jobs don't. Generating is the last choice, not the first: it's slow, it costs money, and a picture
nobody asked for is the first thing a person throws out. Go down this list and stop at the first one that
does the job:

1. **What's already there.** The product's screenshots, photos, logo and illustrations, on the page, on
   the board or in the repo. On a redesign, the page's own pictures stay unless the person says otherwise.
2. **What you can build.** The product's interface as live HTML, type at a size that carries the screen,
   committed colour, SVG shapes and drawings, a chart, a shader.
3. **A free photo** (`unsplash:`) for people, places and things that don't have to be this exact one.
4. **Make one**, by generating it or rendering it in Blender, only when the idea needs a specific picture
   that the first three can't give, and the page would lose its point without it. Film and 3D the visitor
   can touch follow the same rule: only when the idea needs the movement.

**A physical product nobody has photographed yet** is the usual case for step 4. Use the closest stock photo
if one is convincing. Otherwise make one plain picture of the product, put its label or name on in HTML or
SVG, and say on the board that it's a stand-in for a real photo before launch.

**Don't generate unless the person asked** for:
- an app screen, a dashboard, a component or a design system;
- a change to a page that has its own pictures, or one section of it;
- decoration: a mascot, a texture, a background, a 3D object to fill a space.

If an idea only works with pictures you'd have to generate, look for an idea that doesn't need them before
you decide it's worth it. Never fake a missing picture with CSS gradients and blobs.

**When you do generate:** say in one line in chat what the picture is and why nothing else does the job,
before you make it. Make the one that matters most, put it in the design, and make more only if the
design still needs them. If it fails twice, stop: use the list above, and say so.

## Art direction first

Before generating or rendering anything, write one art-direction brief for the whole set and keep it in
`design/plan.md`:

- **Light:** where it comes from, how hard it is, the time of day ("soft window light from the upper
  left, late afternoon").
- **Palette:** 3 to 5 colours for the world (separate from the interface colours).
- **Material and surface:** matte clay, frosted glass, brushed metal, paper with fibre, film grain.
- **Lens and framing:** top-down still life, 50 mm eye level, macro, wide landscape; how much space
  around the subject; where the text will sit.
- **Era and finish:** a grade, a period, a print process (risograph, one-ink engraving, halftone).
- **What never appears:** text in images, logos of real brands, real people's likenesses.

Make the **hero asset first** and get it right. If the design needs more, use it as the reference for each (as an image reference for the models, or as the lighting setup in Blender).

## Generating in Glassine

Glassine generates images itself, with GPT Image (OpenAI) or Nano Banana (Gemini), straight onto the
board and into its library, so no API key is needed when the person is signed in to Glassine:

```
board_generate_image { board, prompt: "<the full art-direction brief>", provider: "openai", aspect: "16:9", quality: "best", into: "<frame>", width: 1440 }
board_generate_image { board, prompt: "same light, palette and lens; the object on a workbench", reference: "<the hero image layer>", provider: "gemini" }
board_generate_image { board, prompt: "warmer light, lower sun", target: "<an image layer>" }       # replace a picture in place
```

In HTML, `<img src="gpt-image:<prompt>">` or `src="nano-banana:<prompt>"` makes one shaped to the layer.
Each result is kept in Glassine's library and its path is returned, so you can use the same file in
code later.

Write the prompt as fully as a photographer's or illustrator's brief: subject, setting, light, lens,
material, palette, mood, composition, where text will sit, the finish, and what must not appear. Long,
exact prompts give far better images than short ones. If the design needs more than one, make the others by editing from the first
(`reference`), so it keeps one light, palette and lens. Ask for one image per call.
The default model refuses see-through backgrounds: for a cut-out, put the object on the page's own colour.

## Other routes

- **Your own image generation:** if your harness has an image tool (Codex has one built in), or the
  environment has `OPENAI_API_KEY` or `GEMINI_API_KEY`, use it the same way and put the files on the
  board with `<img src="/abs/path.png">`.
- **Keys and models:** model names change, so list what a key can use before choosing, and take the
  newest image or video model:

```bash
curl -s https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY" | grep -o '"id": *"[^"]*"' | grep -E 'image|sora'
curl -s "https://generativelanguage.googleapis.com/v1beta/models" -H "x-goog-api-key: $GEMINI_API_KEY" | grep -o '"name": *"[^"]*"' | grep -E 'image|veo'
```

The calls below show the shape of each API. If one fails, check the provider's current docs rather than
guessing.

**When generation fails, read why:** not signed in to Glassine, out of image credits, a key that's wrong
or revoked (401), an account out of credits (402 or `RESOURCE_EXHAUSTED`). None is fixed by retrying.
Tell the person in one line what to fix, and meanwhile make the asset another way: Blender, stock
photos, SVG, or a treated photograph.

## Images: GPT Image and Nano Banana

For the picture you decided has to be made: a photograph, a painting, a product scene or a still life.

- **GPT Image (OpenAI)** is strong at following a long art-direction prompt and at editing with
  reference images.
- **Nano Banana (Gemini image)** is strong at editing and at keeping a subject consistent across a set:
  give it the hero image and ask for the same object, character or light in a new scene.

```bash
# GPT Image: generate (transparent background for a cut-out)
curl -s https://api.openai.com/v1/images/generations -H "Authorization: Bearer $OPENAI_API_KEY" \
  -H "Content-Type: application/json" -d '{"model":"gpt-image-1","prompt":"<art direction + subject>",
  "size":"1536x1024","quality":"high","background":"transparent","output_format":"png"}' \
  | python3 -c "import sys,json,base64; open('hero.png','wb').write(base64.b64decode(json.load(sys.stdin)['data'][0]['b64_json']))"

# GPT Image: a new image that matches references (the hero, a style sample)
curl -s https://api.openai.com/v1/images/edits -H "Authorization: Bearer $OPENAI_API_KEY" \
  -F model=gpt-image-1 -F "image[]=@hero.png" -F "image[]=@style.png" -F prompt="<the same light, palette and material; new subject>"

# Nano Banana: text plus a reference image in, an image out
python3 - <<'PY'
import base64, json, os, urllib.request
model = "gemini-2.5-flash-image"   # or the newest image model the key lists
body = {"contents": [{"parts": [
    {"text": "<art direction + subject; keep the object and light of the reference>"},
    {"inline_data": {"mime_type": "image/png", "data": base64.b64encode(open("hero.png", "rb").read()).decode()}}]}],
  "generationConfig": {"responseModalities": ["IMAGE"]}}
req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
  data=json.dumps(body).encode(), headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json"})
parts = json.load(urllib.request.urlopen(req))["candidates"][0]["content"]["parts"]
img = next(p for p in parts if "inlineData" in p or "inline_data" in p)
open("scene-2.png", "wb").write(base64.b64decode((img.get("inlineData") or img.get("inline_data"))["data"]))
PY
```

**Writing the prompt:** describe it the way a photographer or illustrator would brief it: subject,
setting, light, lens, material, palette, composition, where empty space is left for text, and the finish.
"A folded paper invoice lying in a meadow of wildflowers, warm low sun from the left, shallow depth of
field, 50 mm, top third left empty, soft film grain" beats "beautiful invoice image".

**Don't** ask a model to render words, UI or logos inside the image. Put real HTML UI on top, or place a
real screenshot into the scene afterwards.

## Video: Veo and Sora

Only when the idea needs the movement and the product has no film of its own: a hero loop or a short scene
in a held section, never a background for its own sake.

```bash
# Sora (OpenAI): create, poll, download
id=$(curl -s https://api.openai.com/v1/videos -H "Authorization: Bearer $OPENAI_API_KEY" \
  -F model=sora-2 -F prompt="<shot description>" -F seconds=8 -F size=1280x720 | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
curl -s https://api.openai.com/v1/videos/$id -H "Authorization: Bearer $OPENAI_API_KEY"        # until "status": "completed"
curl -s https://api.openai.com/v1/videos/$id/content -H "Authorization: Bearer $OPENAI_API_KEY" -o clip.mp4

# Veo (Gemini): a long-running operation; poll its name until done, then download the video's uri
curl -s "https://generativelanguage.googleapis.com/v1beta/models/<veo model>:predictLongRunning" \
  -H "x-goog-api-key: $GEMINI_API_KEY" -H "Content-Type: application/json" \
  -d '{"instances":[{"prompt":"<shot description>"}],"parameters":{"aspectRatio":"16:9"}}'
```

**Shot descriptions** read like a cinematographer's notes: the subject, the one camera move (slow push-in,
locked off, gentle drift), the light, the lens, the duration, "no text, no logos, no cuts". One idea per
clip, 4 to 8 seconds.

**Prepare every clip for the web:**

```bash
# A seamless loop: crossfade the end into the start (8 s clip, 1 s blend)
ffmpeg -i clip.mp4 -filter_complex "[0]split[a][b];[a]trim=0:7,setpts=PTS-STARTPTS[main];[b]trim=7:8,setpts=PTS-STARTPTS[tail];[tail][main]xfade=transition=fade:duration=1:offset=0[v]" -map "[v]" -an loop.mp4
# Small, muted, web-ready, plus a poster frame
ffmpeg -i loop.mp4 -an -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart -vf scale=1600:-2 hero.mp4
ffmpeg -i hero.mp4 -frames:v 1 -q:v 3 hero-poster.jpg
```

Play it `autoplay muted loop playsinline`, with the poster, and pause it off screen.

## 3D: Blender, headless

If Blender is installed (on a Mac, `/Applications/Blender.app`; check first), run it without a window
from a Python script. The skill's `designer/scripts/blender_object.py` (read it with
`board_design_guide`, which says where the file is on this computer) is a tested starting point: one object (a
torus, sphere, rounded cube, disc, extruded word, or an imported model) in clay, glass, metal or plastic,
three soft area lights, a transparent background, AgX colour, a camera framed to the object.

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
S=<the path board_design_guide gives for designer/scripts/blender_object.py>
$B -b -P $S -- --shape torus --material clay --color "#d96b40" --out hero.png            # ~9 s
$B -b -P $S -- --shape text:Air --material glass --color "#dceaff" --out air.png         # Cycles, ~12 s at 1000 x 750
$B -b -P $S -- --shape cylinder --material metal --color "#c9c9c9" --turntable 96 --out turn/   # frames for a scroll-scrubbed turn
$B -b -P $S -- --shape sphere --material plastic --gltf ball.glb --out ball.png         # also a model for three.js
```

Edit the script for the concept rather than settling for a primitive: model the object from simple
shapes, import a model, add a backdrop or an environment, change the lights. Notes:

- Clay, metal and plastic render in EEVEE. Glass switches to Cycles, which refracts for real; render it
  over the page's own colour (or give it an environment) so it has something to bend.
- Keep one lighting setup for the whole set; it is what makes several renders look like one world.
- Look at every render at full size. Fix blown highlights, black shadows and soft edges before using it.
- Turntables become scroll-scrubbed image sequences ([film.md](film.md)); export them to WebP
  (`ffmpeg -i turn/%04d.png -c:v libwebp -quality 82 turn/%04d.webp`).

## 3D the visitor can touch: three.js

For pointer-driven or scroll-driven 3D, load a glTF exported from Blender:

- `GLTFLoader` for the model, `RoomEnvironment` with `PMREMGenerator` for soft studio light,
  `MeshPhysicalMaterial` (`transmission: 1`, `roughness: 0.05`, `thickness: 1`) for glass.
- Drive rotation or the camera from ScrollTrigger progress and a little from the pointer.
- Cap `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, pause when off screen, and show a static
  render as the poster and the reduced-motion fallback.

## Illustration and characters

- **One hand for the whole site.** Decide the stroke, the palette and the level of detail, and draw
  everything in it: Claude's black brush line with one orange, Notion's line art, Parker's 2 px outline
  with an offset shadow, CTRL's toy outlines.
- **Simple marks, icons, shapes, diagrams and characters built from the logo:** draw them yourself in SVG,
  on one grid, at one stroke width. A shape kit (Fauna's arches and rings, Base's squares) can make icons,
  layout and the closing illustration.
- **Rich scenes** (a painted landscape, a pixel park, an engraving), when the idea is that scene: generate them with an image model
  from a style reference, then treat the whole set the same way so it reads as one hand.
- **A mascot**, when the person asks for one or the brand already has one. Start from the brand's own
  drawing, and draw its poses in SVG from the logo's shapes when it's a flat mark. Otherwise design it once as a character sheet (front, side, three expressions) and generate or draw
  every later pose from that sheet.

## Photography and stock

- **Unsplash comes before generating.** On a board, set an image layer
  with `board_edit { do: "image", id, src: "unsplash:<words>" }` (add `#2`, `#3` for the next results).
  Searches are limited to about 50 an hour, shared by every agent, so search with care.
- Stock photos and film (Unsplash, or the product's own) are fine when they're art-directed: one grade, consistent light, tight crops on hands, objects and faces, never a
  posed stock smile. Credit Unsplash photographers in the built site.
- Give every photo the same treatment so they belong together (below).

## Treatments that make a set belong together

```bash
# Duotone (Hermes-style one ink): map shadows and highlights to two colours
ffmpeg -i in.jpg -vf "format=gray,lutrgb=r='val*0.12+20':g='val*0.35+40':b='val*0.9+60'" out.jpg
# Film grain over an image
ffmpeg -i in.jpg -vf "noise=alls=12:allf=t" out.jpg
# Threshold to one ink (engraving or zine look)
python3 -c "from PIL import Image; Image.open('in.jpg').convert('L').point(lambda v: 255 if v>128 else 0).save('out.png')"
```

Other treatments worth knowing: halftone and dither (Pillow), a shared colour grade (one LUT through
ffmpeg's `lut3d`), a defocus for a backdrop behind sharp UI (Lassie), scan lines and teal duotone
(Monologue), a cut-out with a soft contact shadow (Acctual's desk props).

## Putting the interface into the world

- **Real HTML on top.** The product UI, headlines and buttons are live HTML over the asset, never baked
  into it.
- **A thin layer between them:** frosted glass (`backdrop-filter: blur(20px) saturate(1.4)` over a
  translucent fill) when UI sits on imagery (Origin, Air, Oura); a solid panel when legibility matters
  more.
- **Half-buried UI:** let the product window sit partly inside the scene, overlapped by an object
  (Craft's paper, Fluz's 3D stickers over a 190 px headline).
- **Type and object together:** an object that crosses the headline (KODE's 3D shapes through the
  letters) is made with layers: the back half of the word, the object, the front half.

## Check every asset

At full size, before it goes in the page:

- Does it match the art-direction brief (light, palette, material)? Does it sit with the rest of the set?
- Does it give itself away: garbled text or letters, wrong hands or fingers, waxy skin, melted edges,
  impossible reflections, a style every AI site already has?
- Is there room where the text goes, and does the text stay readable over it (4.5:1)?
- Is it light enough for the web (WebP or AVIF for images, under about 400 KB for a hero; H.264 MP4 under
  about 3 MB for a loop, with a poster)?

Remake what fails, twice at most. Then use something real instead: one weak asset breaks the world.
