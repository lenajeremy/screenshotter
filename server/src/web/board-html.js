// Made from src/board/core.ts by server/scripts/shared.mjs: change it there.
// src/board/shaders.ts
var SHADER_BUILTINS = ["uTime", "uRes", "uPx"];
var MAX_SHADER_CODE = 2e4;
var CUSTOM_SHADER = "custom";
var HASH = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;
var NOISE = `${HASH}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
  return v;
}`;
var SHADER_PRESETS = [
  {
    id: "mesh-gradient",
    name: "Mesh gradient",
    blurb: "Four colours drift and melt into each other.",
    code: `// Mesh gradient: four colours that drift and melt into each other.
uniform vec3 uColor1; // @color = #ff6b3d "Colour 1"
uniform vec3 uColor2; // @color = #ffc94d "Colour 2"
uniform vec3 uColor3; // @color = #6b5cff "Colour 3"
uniform vec3 uColor4; // @color = #2ed1c7 "Colour 4"
uniform float uWarp; // @param 0..2 = 0.9 "Warp"
uniform float uSoftness; // @param 0..1 = 0.35 "Softness"
${NOISE}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float t = uTime * 0.15 + 4.0;
  vec2 w = uv + uWarp * 0.22 * vec2(fbm(uv * 2.0 + t), fbm(uv * 2.0 - t + 5.0)) - uWarp * 0.11;
  vec2 p1 = vec2(0.2 + 0.15 * sin(t * 1.3), 0.3 + 0.2 * cos(t));
  vec2 p2 = vec2(0.8 + 0.1 * cos(t * 0.9), 0.25 + 0.15 * sin(t * 1.7));
  vec2 p3 = vec2(0.75 + 0.15 * sin(t * 1.1), 0.8 + 0.1 * cos(t * 1.4));
  vec2 p4 = vec2(0.25 + 0.12 * cos(t * 1.6), 0.78 + 0.15 * sin(t * 0.8));
  float k = 0.004 + uSoftness * uSoftness * 0.16;
  float d1 = 1.0 / (pow(distance(w, p1), 2.0) + k);
  float d2 = 1.0 / (pow(distance(w, p2), 2.0) + k);
  float d3 = 1.0 / (pow(distance(w, p3), 2.0) + k);
  float d4 = 1.0 / (pow(distance(w, p4), 2.0) + k);
  vec3 c = (uColor1 * d1 + uColor2 * d2 + uColor3 * d3 + uColor4 * d4) / (d1 + d2 + d3 + d4);
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "grain-gradient",
    name: "Grain gradient",
    blurb: "A slow wave of colour with film grain over it.",
    code: `// Grain gradient: a slow wave from shadow to light, with film grain over it.
uniform vec3 uShadow; // @color = #12173a "Shadow"
uniform vec3 uMiddle; // @color = #f27359 "Middle"
uniform vec3 uLight; // @color = #ffdb9e "Light"
uniform float uWave; // @param 0..1 = 0.3 "Wave"
uniform float uGrain; // @param 0..1 = 0.45 "Grain"
${HASH}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float t = uTime * 0.6 + 1.0;
  float g = uv.y + uWave * 0.5 * sin(uv.x * 3.0 + t) + uWave * 0.15 * sin(uv.x * 7.0 - t * 1.3);
  vec3 c = mix(uShadow, uMiddle, smoothstep(0.05, 0.95, g));
  c = mix(c, uLight, smoothstep(0.65, 1.05, g) * 0.8);
  vec2 cell = floor(gl_FragCoord.xy / max(uPx, 1.0));
  c += (hash(cell + fract(uTime * 7.0) * 113.0) - 0.5) * uGrain * 0.38;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "liquid-chrome",
    name: "Liquid chrome",
    blurb: "Bands of light folded over and over, like polished metal.",
    code: `// Liquid chrome: bands of light folded over and over, like polished metal.
uniform vec3 uMetal; // @color = #808fa8 "Metal"
uniform vec3 uTint; // @color = #523873 "Tint"
uniform float uFold; // @param 0..1.6 = 0.9 "Fold"
uniform float uScale; // @param 0.5..6 = 3 "Scale"
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float t = uTime * 0.35 + 2.0;
  vec2 p = uv * uScale;
  for (int i = 1; i < 8; i++) {
    float f = float(i);
    p += uFold * vec2(0.7 / f * sin(f * p.y + t + 0.3 * f), 0.5 / f * cos(f * p.x + t * 1.1));
  }
  float v = 0.5 + 0.5 * sin(p.x * 3.0 + p.y * 2.2);
  float w = 0.5 + 0.5 * sin(p.x * 1.3 - p.y * 2.7 + 1.7);
  vec3 c = uMetal * pow(v, 1.3) + vec3(1.0) * pow(v, 16.0) * 0.95 + vec3(0.05, 0.06, 0.09) * (1.0 - v);
  c += vec3(0.85, 0.9, 1.0) * pow(w, 24.0) * 0.5;
  c += uTint * (0.5 + 0.5 * sin(p.y * 3.0)) * 0.3;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "dither",
    name: "Dither",
    blurb: "Moving clouds drawn in two colours, pixel by pixel.",
    code: `// Dither: moving clouds drawn with two colours, pixel by pixel (an 8×8 Bayer pattern).
uniform vec3 uInk; // @color = #1f1c2b "Ink"
uniform vec3 uPaper; // @color = #f0ebdb "Paper"
uniform float uPixel; // @param 1..12 = 3 step 1 px "Pixel"
uniform float uScale; // @param 0.5..8 = 3 "Scale"
${NOISE}
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  float s = max(uPixel, 1.0);
  vec2 cell = floor(gl_FragCoord.xy / s);
  vec2 uv = cell * s / uRes;
  float t = uTime * 0.12 + 1.0;
  vec2 q = vec2(uv.x * uRes.x / uRes.y, uv.y) * uScale * 0.75;
  float v = smoothstep(0.28, 0.72, fbm(q + vec2(t, -t * 0.7)));
  float on = step(bayer8(cell), v);
  gl_FragColor = vec4(mix(uInk, uPaper, on), 1.0);
}
`
  },
  {
    id: "halftone",
    name: "Halftone",
    blurb: "Ink dots on a screen that grow and shrink with the light.",
    code: `// Halftone: ink dots on an angled screen that grow and shrink with the light.
uniform vec3 uInk; // @color = #1c338c "Ink"
uniform vec3 uPaper; // @color = #f7f0de "Paper"
uniform float uSpacing; // @param 4..40 = 11 px "Spacing"
uniform float uAngle; // @param 0..90 = 30 step 1 "Angle"
uniform float uScale; // @param 0.5..6 = 2.4 "Scale"
${NOISE}
void main() {
  float s = max(uSpacing, 2.0);
  float a = radians(uAngle);
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 p = r * gl_FragCoord.xy;
  vec2 cell = (floor(p / s) + 0.5) * s;
  vec2 uv = (cell * r) / uRes;
  float t = uTime * 0.2 + 1.0;
  vec2 q = vec2(uv.x * uRes.x / uRes.y, uv.y);
  float v = 0.65 * fbm(q * uScale + vec2(t, t * 0.6)) + 0.45 * (1.0 - distance(uv, vec2(0.5 + 0.25 * sin(t * 1.3), 0.5)));
  float rad = s * 0.62 * clamp(v, 0.0, 1.0);
  float ink = 1.0 - smoothstep(rad - 0.75, rad + 0.75, distance(p, cell));
  gl_FragColor = vec4(mix(uPaper, uInk, ink), 1.0);
}
`
  },
  {
    id: "light-rays",
    name: "Light rays",
    blurb: "Shafts of light sweeping slowly from above.",
    code: `// Light rays: shafts of light that sweep slowly down from above.
uniform vec3 uLight; // @color = #ffcc85 "Light"
uniform vec3 uSky; // @color = #090a14 "Sky"
uniform vec3 uGlow; // @color = #4059e6 "Glow"
uniform float uRays; // @param 0.5..3 = 1.4 "Rays"
uniform float uIntensity; // @param 0..2 = 1.15 "Intensity"
void main() {
  vec2 uv = (gl_FragCoord.xy - vec2(0.5 * uRes.x, uRes.y * 1.08)) / uRes.y;
  float t = uTime * 0.25 + 1.0;
  float a = atan(uv.x, -uv.y), r = length(uv);
  float rays = 0.5 + 0.5 * sin(a * uRays * 6.0 + sin(a * 3.0 + t) * 2.0 + t);
  rays *= 0.55 + 0.45 * sin(a * uRays * 11.0 - t * 1.3);
  float fall = exp(-r * 1.15);
  vec3 c = uSky + uLight * rays * fall * uIntensity + uGlow * fall * 0.25;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "waves",
    name: "Waves",
    blurb: "Layers of sea rolling by, far ones above, near ones below.",
    code: `// Waves: layers of sea rolling by, the far ones high up, the near ones low and bright.
uniform vec3 uFar; // @color = #0b1e3f "Far"
uniform vec3 uNear; // @color = #2f7dff "Near"
uniform vec3 uCrest; // @color = #bfe6ff "Crest"
uniform float uLayers; // @param 2..10 = 6 step 1 "Layers"
uniform float uHeight; // @param 0..1 = 0.5 "Height"
uniform float uFrequency; // @param 0.5..6 = 2 "Frequency"
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  float t = uTime * 0.5 + 2.0;
  float edge = 1.5 / uRes.y;
  vec3 c = mix(uFar * 0.55, uFar * 0.9, uv.y);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    if (fi >= uLayers) break;
    float k = fi / max(uLayers - 1.0, 1.0);
    float base = 0.82 - 0.72 * k;
    float x = uv.x * aspect * uFrequency;
    float y = base + uHeight * 0.07 * (sin(x * (1.0 + 0.25 * fi) + t * (0.6 + 0.5 * k) + fi * 1.7) + 0.5 * sin(x * 2.3 - t * 0.9 + fi * 2.9));
    float fill = smoothstep(y + edge, y - edge, uv.y);
    vec3 layer = mix(uFar, uNear, k);
    layer = mix(layer * 0.82, layer, smoothstep(y - 0.25, y, uv.y));
    layer = mix(layer, uCrest, smoothstep(y - 0.035, y, uv.y) * (0.15 + 0.45 * k));
    c = mix(c, layer, fill);
  }
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "aurora",
    name: "Aurora",
    blurb: "Curtains of northern light over a starry sky.",
    code: `// Aurora: curtains of northern light rippling over a starry sky.
uniform vec3 uSky; // @color = #050816 "Sky"
uniform vec3 uGlow1; // @color = #2bffb1 "Glow 1"
uniform vec3 uGlow2; // @color = #8a5cff "Glow 2"
uniform float uIntensity; // @param 0..2 = 1 "Intensity"
uniform float uStars; // @param 0..1 = 0.5 "Stars"
${NOISE}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float x = uv.x * uRes.x / uRes.y;
  float t = uTime * 0.12 + 3.0;
  vec3 c = mix(uSky * 2.2 + vec3(0.01, 0.02, 0.04), uSky, smoothstep(0.0, 0.7, uv.y));
  vec2 sp = floor(gl_FragCoord.xy / max(2.0 * uPx, 1.0));
  float star = step(1.0 - 0.006 * uStars, hash(sp)) * (0.55 + 0.45 * sin(uTime * 2.0 + hash(sp + 7.0) * 6.28));
  c += vec3(star) * smoothstep(0.25, 0.9, uv.y);
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float yc = 0.3 + 0.13 * fi + 0.08 * sin(x * 1.4 + t * (1.0 + 0.3 * fi) + fi * 2.0) + 0.16 * (fbm(vec2(x * 0.7 + fi * 3.1, t * 0.5)) - 0.5);
    float d = uv.y - yc;
    // Bright along its lower edge, fading up into the sky (and a little below it).
    float curtain = exp(-max(d, 0.0) * (3.2 + 1.2 * fi)) * exp(-max(-d, 0.0) * 22.0);
    float streak = 0.25 + 0.75 * fbm(vec2(x * 9.0 + fi * 5.0 + t * 0.6, uv.y * 0.8 - t * 0.2));
    vec3 col = mix(uGlow1, uGlow2, clamp(d * 2.2 + fi * 0.3, 0.0, 1.0));
    glow += col * curtain * streak * (0.85 - 0.2 * fi);
  }
  c += glow * uIntensity;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "contours",
    name: "Contours",
    blurb: "Lines of a topographic map, slowly shifting.",
    code: `// Contours: the lines of a topographic map, slowly shifting.
uniform vec3 uLines; // @color = #e9f0e6 "Lines"
uniform vec3 uGround; // @color = #17241f "Ground"
uniform float uDensity; // @param 4..40 = 14 step 1 "Density"
uniform float uThickness; // @param 0.5..4 = 1.2 px "Thickness"
uniform float uScale; // @param 0.5..6 = 1.5 "Scale"
${NOISE}
float height(vec2 q, float t) { return fbm(q + vec2(t, -t * 0.6)) + 0.35 * noise(q * 1.7 - t); }
void main() {
  vec2 q = gl_FragCoord.xy / uRes.y * uScale;
  float t = uTime * 0.05 + 1.0;
  float px = uScale / uRes.y;
  float h = height(q, t);
  float gx = height(q + vec2(px, 0.0), t) - h;
  float gy = height(q + vec2(0.0, px), t) - h;
  float v = h * uDensity;
  float slope = max(length(vec2(gx, gy)) * uDensity, 1e-4);
  float d = min(fract(v), 1.0 - fract(v)) / slope;
  float line = 1.0 - smoothstep(uThickness * 0.5, uThickness * 0.5 + 1.0, d);
  vec3 ground = uGround * (0.85 + 0.3 * h);
  gl_FragColor = vec4(mix(ground, uLines, line * 0.9), 1.0);
}
`
  },
  {
    id: "film-grain",
    name: "Film grain",
    blurb: "Moving grain to lay over anything (blended as Overlay).",
    style: { mixBlendMode: "overlay" },
    blend: "overlay",
    code: `// Film grain: moving grain, see-through, to lay over other layers (blend mode Overlay suits it).
uniform float uAmount; // @param 0..1 = 0.5 "Amount"
uniform float uGrainSize; // @param 1..4 = 1 px "Size"
${HASH}
void main() {
  vec2 cell = floor(gl_FragCoord.xy / max(uGrainSize, 1.0));
  float n = hash(cell + fract(uTime * 7.0) * 113.0);
  gl_FragColor = vec4(vec3(n), uAmount);
}
`
  },
  {
    id: "chromatic-metal",
    name: "Chromatic metal",
    blurb: "Liquid chrome with vivid spectral rainbow Fresnel dispersion.",
    code: `// Chromatic metal: liquid mercury folds with prismatic rainbow Fresnel bands.
uniform vec3 uShadow; // @color = #080a10 "Shadow"
uniform vec3 uHighlight; // @color = #ffffff "Highlight"
uniform float uDispersion; // @param 0..1 = 0.85 "Dispersion"
uniform float uScale; // @param 0.5..5 = 1.65 "Scale"
uniform float uWarp; // @param 0..2 = 0.9 "Warp"
uniform float uAngle; // @param -180..180 = -35 step 1 "Angle"
vec3 spectrum(float x) {
  return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67)));
}
float field(vec2 p, float t) {
  vec2 q = p;
  for (int i = 1; i < 5; i++) {
    float fi = float(i);
    q += uWarp * 0.45 / fi * vec2(sin(fi * q.y + t + fi), cos(fi * q.x - t * 0.75 + fi * 1.4));
  }
  return 0.5 + 0.5 * sin(q.x * 2.0 + q.y * 1.6);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float a = radians(uAngle);
  mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 p = rot * uv * uScale;
  float t = uTime * 0.25 + 1.5;
  float eps = 0.02;
  float h = field(p, t);
  float hx = field(p + vec2(eps, 0.0), t) - h;
  float hy = field(p + vec2(0.0, eps), t) - h;
  vec3 n = normalize(vec3(-hx * 14.0, -hy * 14.0, 1.0));
  vec3 l = normalize(vec3(0.55, 0.7, 0.82));
  float diff = clamp(dot(n, l), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);
  float band = smoothstep(0.26, 0.74, diff);
  vec3 c = mix(uShadow, uHighlight, pow(band, 0.9));
  // Vivid spectral rainbow fringe right along the dark-to-bright chrome horizon
  float rimBand = exp(-pow((diff - 0.48) * 4.4, 2.0));
  vec3 irid = spectrum(diff * 2.8 + h * 1.1 - 0.35);
  c = mix(c, irid * 1.25, rimBand * uDispersion);
  c += uHighlight * spec * 0.85;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "glowing-particles",
    name: "Glowing particles",
    blurb: "Luminous soft bokeh orbs and sparkling dust drifting in depth.",
    code: `// Glowing particles: layered soft bokeh light orbs and sparkling micro-dust.
uniform vec3 uSky; // @color = #0c1242 "Backdrop"
uniform vec3 uColor1; // @color = #ff4de6 "Orb 1"
uniform vec3 uColor2; // @color = #48d8ff "Orb 2"
uniform vec3 uColor3; // @color = #ffe08a "Sparkle"
uniform float uDensity; // @param 0.5..2.5 = 1.1 "Density"
uniform float uGlow; // @param 0.2..2 = 1.25 "Glow"
${HASH}
vec3 orbLayer(vec2 uv, float scale, float t, float seed, float sizeMul) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  vec3 col = vec3(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offs = vec2(float(x), float(y));
      vec2 cid = id + offs;
      float h1 = hash(cid + seed);
      if (h1 > 0.62) continue;
      float h2 = hash(cid * 1.7 + seed + 19.3);
      float h3 = hash(cid * 2.3 + seed + 41.7);
      vec2 pos = offs + 0.36 * vec2(sin(t * (0.4 + h2 * 0.5) + h1 * 18.0), cos(t * (0.35 + h3 * 0.45) + h2 * 18.0));
      float d = length(f - pos);
      float rad = (0.14 + 0.32 * h3) * sizeMul;
      float core = exp(-d * d / (rad * rad * 0.38));
      float halo = exp(-d * d / (rad * rad * 1.5)) * 0.45;
      float pulse = 0.55 + 0.45 * sin(t * 1.3 + h1 * 30.0);
      vec3 c = h2 < 0.44 ? uColor1 : (h2 < 0.8 ? uColor2 : uColor3);
      col += c * (core + halo) * pulse;
    }
  }
  return col;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float t = uTime * 0.5 + 3.0;
  vec3 c = mix(uSky * 0.72, uSky * 1.45, clamp(uv.y + 0.55, 0.0, 1.0));
  vec3 l1 = orbLayer(uv + vec2(t * 0.035, t * 0.02), 2.4 * uDensity, t, 1.0, 1.15);
  vec3 l2 = orbLayer(uv - vec2(t * 0.025, -t * 0.03), 5.0 * uDensity, t * 1.25, 17.0, 0.9);
  vec2 sp = floor(gl_FragCoord.xy / max(3.0 * uPx, 1.0));
  float spark = step(0.992, hash(sp)) * (0.45 + 0.55 * sin(t * 3.2 + hash(sp + 9.0) * 18.0));
  c += (l1 * 0.85 + l2 * 0.65) * uGlow + uColor3 * spark * 0.9;
  c = 1.0 - exp(-c * 1.2);
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "cmyk-halftone",
    name: "CMYK halftone",
    blurb: "Four-plate CMYK, RGB or monochrome halftone screen with dot, line and ring patterns.",
    code: `// CMYK halftone: four-angle print screen (Dot, Line or Ring) driven by flowing light.
uniform int uPattern; // @choice dot|line|ring = dot "Pattern"
uniform int uMode; // @choice cmyk|rgb|mono = cmyk "Color mode"
uniform float uDotSize; // @param 4..40 = 14 px "Dot size"
uniform float uDotScale; // @param 0.3..1.6 = 1.0 "Dot scale"
uniform float uSoftness; // @param 0..1 = 0.08 "Softness"
uniform float uRotation; // @param -180..180 = 0 step 1 "Rotation"
uniform vec3 uPaper; // @color = #fffdf6 "Paper"
${NOISE}
float screenDot(vec2 p, float ang, float s, float val) {
  float a = radians(ang + uRotation);
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 q = r * p;
  float soft = max(0.7, s * uSoftness * 0.45);
  if (uPattern == 1) {
    float d = abs(fract(q.y / s) - 0.5) * s;
    float w = s * 0.48 * uDotScale * val;
    return 1.0 - smoothstep(w - soft, w + soft, d);
  }
  vec2 cell = (floor(q / s) + 0.5) * s;
  float d = distance(q, cell);
  float rad = s * 0.56 * uDotScale * sqrt(clamp(val, 0.0, 1.0));
  if (uPattern == 2) {
    float ring = abs(d - rad * 0.72);
    return 1.0 - smoothstep(s * 0.12 - soft * 0.4, s * 0.12 + soft * 0.4, ring) * step(0.08, val);
  }
  return 1.0 - smoothstep(rad - soft, rad + soft, d);
}
void main() {
  float s = max(uDotSize, 3.0);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = gl_FragCoord.xy - 0.5 * uRes;
  float t = uTime * 0.2 + 2.0;
  float n1 = fbm(uv * 2.6 + vec2(t, t * 0.5));
  float n2 = fbm(uv * 2.6 + vec2(-t * 0.7 + 4.1, t * 0.4));
  float n3 = fbm(uv * 2.2 + vec2(t * 0.4, -t * 0.8 + 8.3));
  vec3 src = vec3(
    smoothstep(0.22, 0.82, n1),
    smoothstep(0.22, 0.82, n2),
    smoothstep(0.22, 0.82, n3)
  );
  if (uMode == 1) {
    float r = screenDot(p, 15.0, s, src.r);
    float g = screenDot(p, 75.0, s, src.g);
    float b = screenDot(p, 45.0, s, src.b);
    gl_FragColor = vec4(vec3(r, g, b), 1.0);
    return;
  }
  if (uMode == 2) {
    float lum = dot(src, vec3(0.299, 0.587, 0.114));
    float k = screenDot(p, 45.0, s, 1.0 - lum);
    gl_FragColor = vec4(mix(uPaper, vec3(0.08, 0.08, 0.1), k), 1.0);
    return;
  }
  float kVal = 1.0 - max(src.r, max(src.g, src.b));
  float denom = max(1.0 - kVal, 0.001);
  float cVal = (1.0 - src.r - kVal) / denom;
  float mVal = (1.0 - src.g - kVal) / denom;
  float yVal = (1.0 - src.b - kVal) / denom;
  float cDot = screenDot(p, 15.0, s, cVal);
  float mDot = screenDot(p, 75.0, s, mVal);
  float yDot = screenDot(p, 0.0, s, yVal);
  float kDot = screenDot(p, 45.0, s, kVal * 0.85);
  vec3 col = uPaper;
  col *= mix(vec3(1.0), vec3(0.06, 0.78, 0.96), cDot);
  col *= mix(vec3(1.0), vec3(0.96, 0.14, 0.58), mDot);
  col *= mix(vec3(1.0), vec3(1.0, 0.9, 0.08), yDot);
  col *= mix(vec3(1.0), vec3(0.08, 0.08, 0.11), kDot);
  gl_FragColor = vec4(col, 1.0);
}
`
  },
  {
    id: "pattern-refraction",
    name: "Pattern refraction",
    blurb: "Fluted and lenticular glass ribs bending colorful light and caustics.",
    code: `// Pattern refraction: fluted and lenticular glass ribs refracting flowing light with dispersion.
uniform int uPattern; // @choice lenticular|waves|ripple = waves "Pattern"
uniform vec3 uColor1; // @color = #0f3d56 "Deep"
uniform vec3 uColor2; // @color = #48d1b5 "Mid"
uniform vec3 uColor3; // @color = #f7e6a1 "Light"
uniform float uRibs; // @param 4..36 = 14 "Ribs"
uniform float uStrength; // @param 0..2 = 1.0 "Strength"
uniform float uDispersion; // @param 0..1 = 0.5 "Dispersion"
uniform float uAngle; // @param -180..180 = 35 step 1 "Angle"
${NOISE}
float fbm3(vec2 p) {
  float v = 0.0, a = 0.55;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.02 + 13.7; a *= 0.5; }
  return v;
}
vec3 backdrop(vec2 uv, float t) {
  float n = fbm3(uv * 2.2 + vec2(t * 0.25, -t * 0.18));
  float n2 = fbm3(uv * 3.0 - vec2(t * 0.2, t * 0.25) + 4.2);
  vec3 c = mix(uColor1, uColor2, smoothstep(0.22, 0.72, n));
  return mix(c, uColor3, smoothstep(0.48, 0.88, n2));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float a = radians(uAngle);
  mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 q = rot * p;
  float t = uTime * 0.4 + 2.0;
  float coord = q.x * uRibs;
  if (uPattern == 1) coord += sin(q.y * 4.2 + t * 0.6) * 1.4;
  else if (uPattern == 2) coord = length(p) * uRibs - t * 0.4;
  float ph = fract(coord);
  float slope = (ph - 0.5) * 2.0;
  vec2 dir = uPattern == 2 ? normalize(p + vec2(1e-4)) : vec2(cos(a), sin(a));
  vec2 baseShift = dir * slope * 0.08 * uStrength;
  float disp = uDispersion * 0.025 * uStrength;
  vec3 c;
  c.r = backdrop(uv + baseShift - dir * disp, t).r;
  c.g = backdrop(uv + baseShift, t).g;
  c.b = backdrop(uv + baseShift + dir * disp, t).b;
  float spec = pow(max(0.0, 1.0 - abs(ph - 0.28) * 5.0), 3.0) * 0.35;
  float shade = 0.86 + 0.24 * sin(ph * 3.14159);
  c = c * shade + vec3(spec);
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "moving-blobs",
    name: "Moving blobs",
    blurb: "Organic chromatic fluid contours and iridescent liquid blobs.",
    code: `// Moving blobs: organic iridescent fluid contours flowing across the frame.
uniform vec3 uBase; // @color = #0c2233 "Base"
uniform vec3 uAccent; // @color = #25a7b8 "Accent"
uniform vec3 uLight; // @color = #f2f4f7 "Light"
uniform float uScale; // @param 0.5..6 = 2.4 "Scale"
uniform float uWarp; // @param 0..2 = 1.15 "Warp"
uniform float uIridescence; // @param 0..1 = 0.6 "Iridescence"
${NOISE}
float fbm4(vec2 p) {
  float v = 0.0, a = 0.52;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.02 + 13.7; a *= 0.5; }
  return v;
}
vec3 spectrum(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67))); }
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uScale;
  float t = uTime * 0.18 + 3.0;
  vec2 w1 = vec2(fbm4(uv + t * 0.4), fbm4(uv + vec2(5.2, 1.3) - t * 0.3));
  vec2 w2 = vec2(fbm4(uv + uWarp * 2.2 * w1 + vec2(1.7, 9.2)), fbm4(uv + uWarp * 2.2 * w1 + vec2(8.3, 2.8)));
  float v = fbm4(uv + uWarp * 2.4 * w2);
  float rings = 0.5 + 0.5 * sin(v * 26.0);
  vec3 c = mix(uBase, uAccent, smoothstep(0.2, 0.72, v));
  c = mix(c, uLight, smoothstep(0.66, 0.88, v));
  float ridge = smoothstep(0.7, 0.98, rings) * 0.35;
  c = mix(c, spectrum(v * 3.0 + length(w2)), ridge * uIridescence);
  c += vec3(0.12) * pow(smoothstep(0.55, 0.95, w2.x), 3.0);
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "iridescent-glass",
    name: "Iridescent glass",
    blurb: "Thin-film soap-bubble and liquid-glass prism sheen (great standalone or blended).",
    code: `// Iridescent glass: silky thin-film interference rainbow pearl & liquid glass sheen.
uniform vec3 uBase; // @color = #e8efff "Glass tint"
uniform float uShift; // @param 0..2 = 0.75 "Prism shift"
uniform float uRipple; // @param 0..2 = 0.85 "Ripple"
uniform float uGloss; // @param 0..2 = 1.15 "Gloss"
vec3 thinFilm(float x) {
  return 0.62 + 0.36 * cos(6.28318 * (x + vec3(0.0, 0.27, 0.58)));
}
float glassH(vec2 p, float t) {
  float a = sin(p.x * 2.3 + t * 0.65) * cos(p.y * 2.1 - t * 0.5);
  float b = sin((p.x * 1.4 - p.y * 1.9) * 1.8 + t * 0.45);
  float c = cos(length(p - vec2(0.3 * sin(t * 0.4), 0.25 * cos(t * 0.35))) * 3.6 - t * 0.7);
  return (a * 0.45 + b * 0.32 + c * 0.23) * uRipple;
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y) * 1.7;
  float t = uTime * 0.45 + 1.0;
  float eps = 0.025;
  float h = glassH(p, t);
  float gx = glassH(p + vec2(eps, 0.0), t) - h;
  float gy = glassH(p + vec2(0.0, eps), t) - h;
  vec3 n = normalize(vec3(-gx * 12.0, -gy * 12.0, 1.0));
  float fresnel = pow(1.0 - max(n.z, 0.0), 1.6);
  vec3 irid = thinFilm(h * 0.65 + fresnel * 1.25 + p.x * 0.18 + uShift * 0.5);
  vec3 l = normalize(vec3(-0.55, 0.72, 0.88));
  float spec = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 20.0);
  vec3 c = mix(uBase, irid, 0.38 + 0.56 * fresnel);
  c += vec3(1.0) * spec * 0.85 * uGloss;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "caustics",
    name: "Water caustics",
    blurb: "Sunlit refractive light webs shimmering through clear water.",
    code: `// Water caustics: sunlit Voronoi optical light webs with subtle chromatic dispersion.
uniform vec3 uDeep; // @color = #062849 "Deep"
uniform vec3 uWater; // @color = #0ea5c6 "Water"
uniform vec3 uLight; // @color = #d8fbff "Light"
uniform float uScale; // @param 1..10 = 4.5 "Scale"
uniform float uIntensity; // @param 0.2..2 = 1.15 "Intensity"
uniform float uDispersion; // @param 0..1 = 0.35 "Dispersion"
${HASH}
float caustic(vec2 p, float t) {
  vec2 n = floor(p), f = fract(p);
  float md = 8.0, md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      float h = hash(n + g);
      float h2 = hash(n + g + 17.3);
      vec2 o = 0.5 + 0.42 * vec2(sin(t + h * 6.283), cos(t * 0.9 + h2 * 6.283));
      float d = length(g + o - f);
      if (d < md) { md2 = md; md = d; }
      else if (d < md2) { md2 = d; }
    }
  }
  return pow(clamp(1.0 - (md2 - md) * 2.4, 0.0, 1.0), 3.2);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uScale;
  float t = uTime * 0.75 + 2.0;
  vec2 off = vec2(0.035, 0.02) * uDispersion;
  float sub = 0.55 * caustic(uv * 1.45 + 3.1, -t * 0.7);
  float r = caustic(uv + off, t) + sub;
  float g = caustic(uv, t) + sub;
  float b = caustic(uv - off, t) + sub;
  vec3 base = mix(uDeep, uWater, clamp(gl_FragCoord.y / uRes.y * 0.8 + 0.15, 0.0, 1.0));
  vec3 c = base + uLight * vec3(r, g, b) * 0.85 * uIntensity;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "prism-voronoi",
    name: "Voronoi crystal",
    blurb: "Faceted refractive crystal glass cells with glowing bevel edges.",
    code: `// Voronoi crystal: faceted refractive crystal cells with glowing bevel edges.
uniform vec3 uBase; // @color = #14132e "Base"
uniform vec3 uFacet; // @color = #4c6ef5 "Facet"
uniform vec3 uEdge; // @color = #e0f2fe "Bevel"
uniform float uCells; // @param 2..12 = 5.5 "Cells"
uniform float uGloss; // @param 0..2 = 1.1 "Gloss"
${HASH}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uCells;
  float t = uTime * 0.35 + 1.5;
  vec2 n = floor(p), f = fract(p);
  float md = 8.0, md2 = 8.0;
  vec2 bestId = vec2(0.0);
  vec2 bestDiff = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cid = n + g;
      float h1 = hash(cid), h2 = hash(cid + 31.7);
      vec2 o = 0.5 + 0.4 * vec2(sin(t + h1 * 6.283), cos(t * 0.85 + h2 * 6.283));
      vec2 diff = g + o - f;
      float d = length(diff);
      if (d < md) { md2 = md; md = d; bestId = cid; bestDiff = diff; }
      else if (d < md2) { md2 = d; }
    }
  }
  float h = hash(bestId + 7.1);
  float edge = 1.0 - smoothstep(0.02, 0.14, md2 - md);
  vec3 normal = normalize(vec3(bestDiff * 2.2, 1.0));
  float light = clamp(dot(normal, normalize(vec3(sin(t * 0.6), 0.7, 0.9))), 0.0, 1.0);
  vec3 prism = 0.5 + 0.5 * cos(6.28318 * (h + light * 0.4 + vec3(0.0, 0.33, 0.67)));
  vec3 c = mix(uBase, mix(uFacet, prism, 0.38), 0.35 + 0.65 * light);
  c += uEdge * (edge * 0.65 + pow(light, 10.0) * 0.5) * uGloss;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "silk-folds",
    name: "Silk folds",
    blurb: "Velvety 3D-lit flowing silk fabric ribbons with soft specular sheen.",
    code: `// Silk folds: velvety 3D-lit flowing fabric folds with soft anisotropic sheen.
uniform vec3 uShadow; // @color = #170d2e "Shadow"
uniform vec3 uFabric; // @color = #7c3aed "Fabric"
uniform vec3 uSheen; // @color = #f5d0fe "Sheen"
uniform float uFolds; // @param 1..10 = 4.2 "Folds"
uniform float uSoftness; // @param 0.2..2 = 1.0 "Softness"
float foldH(vec2 p, float t) {
  float sw = sin(p.y * 1.8 - t * 0.45) * 0.55 + cos(p.x * 1.3 + p.y * 0.9 + t * 0.35) * 0.45;
  float a = sin(p.x * uFolds + sw * 2.1 + t * 0.55);
  float b = cos(p.y * uFolds * 0.55 - sw * 1.6 + t * 0.4);
  float c = sin((p.x - p.y * 0.65) * uFolds * 0.72 + t * 0.3);
  return a * 0.5 + b * 0.32 + c * 0.18;
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * 1.7;
  float t = uTime * 0.5 + 1.0;
  float eps = 0.03;
  float h = foldH(p, t);
  float dx = foldH(p + vec2(eps, 0.0), t) - h;
  float dy = foldH(p + vec2(0.0, eps), t) - h;
  vec3 n = normalize(vec3(-dx * 8.0 / uSoftness, -dy * 8.0 / uSoftness, 1.0));
  vec3 l = normalize(vec3(-0.5, 0.75, 0.85));
  float diff = clamp(dot(n, l) * 0.65 + 0.35, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 10.0);
  float rim = pow(1.0 - max(n.z, 0.0), 2.4);
  vec3 c = mix(uShadow, uFabric, smoothstep(0.15, 0.88, diff));
  c = mix(c, uSheen, clamp(spec * 0.75 + rim * 0.42, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "nebula-plasma",
    name: "Domain nebula",
    blurb: "Multi-octave domain-warped cosmic nebula clouds and stars.",
    code: `// Domain nebula: multi-octave domain-warped cosmic energy clouds and twinkling stars.
uniform vec3 uSpace; // @color = #05060f "Space"
uniform vec3 uCloud1; // @color = #4f46e5 "Cloud 1"
uniform vec3 uCloud2; // @color = #ec4899 "Cloud 2"
uniform vec3 uCore; // @color = #fde68a "Core"
uniform float uScale; // @param 0.5..5 = 2.0 "Scale"
uniform float uStars; // @param 0..1 = 0.6 "Stars"
${NOISE}
float fbm4(vec2 p) {
  float v = 0.0, a = 0.52;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.02 + 13.7; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uScale;
  float t = uTime * 0.12 + 4.0;
  vec2 q = vec2(fbm4(uv + t * 0.25), fbm4(uv + vec2(5.2, 1.3) - t * 0.2));
  vec2 r = vec2(fbm4(uv + 2.4 * q + vec2(1.7, 9.2) + t * 0.15), fbm4(uv + 2.4 * q + vec2(8.3, 2.8) - t * 0.12));
  float f = fbm4(uv + 2.2 * r);
  vec3 c = mix(uSpace, uCloud1, smoothstep(0.22, 0.68, f));
  c = mix(c, uCloud2, smoothstep(0.32, 0.78, length(q) * 0.9) * smoothstep(0.3, 0.85, f));
  c += uCore * pow(smoothstep(0.58, 0.94, f * r.x * 1.45), 2.4) * 1.2;
  vec2 sp = floor(gl_FragCoord.xy / max(2.0 * uPx, 1.0));
  float st = step(1.0 - 0.005 * uStars, hash(sp)) * (0.5 + 0.5 * sin(uTime * 2.5 + hash(sp + 5.0) * 12.0));
  c += vec3(st) * 0.9;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "holo-foil",
    name: "Holographic foil",
    blurb: "Collectible trading-card diffraction grating foil with rainbow shimmer.",
    code: `// Holographic foil: micro-grating diffraction rainbow shimmer like a foil card.
uniform vec3 uMetal; // @color = #202430 "Metal"
uniform float uIntensity; // @param 0..2 = 1.15 "Rainbow"
uniform float uGrating; // @param 20..180 = 80 "Grating"
uniform float uAngle; // @param -180..180 = 32 step 1 "Angle"
${NOISE}
vec3 rainbow(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67))); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float a = radians(uAngle);
  mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 q = rot * p;
  float t = uTime * 0.45 + 1.0;
  float warp = fbm(q * 2.2 + vec2(t * 0.3, -t * 0.2));
  float sheen = sin(q.x * 5.0 + warp * 4.5 + t * 1.6);
  float lines = 0.88 + 0.12 * sin((q.x + q.y * 0.15) * uGrating + warp * 6.0);
  vec3 foil = rainbow(q.x * 0.85 + warp * 0.95 + t * 0.25);
  float gleam = pow(clamp(0.5 + 0.5 * sheen, 0.0, 1.0), 3.0);
  vec3 c = uMetal * (0.65 + 0.55 * gleam) + foil * (0.28 + 0.72 * gleam) * uIntensity;
  c *= lines;
  c += vec3(1.0) * pow(gleam, 8.0) * 0.45;
  gl_FragColor = vec4(c, 1.0);
}
`
  },
  {
    id: "hatching",
    name: "Cross-hatching",
    blurb: "Hand-drawn ink cross-hatching strokes shaded by shifting light.",
    code: `// Cross-hatching: hand-drawn pen-and-ink strokes shaded by animated light.
uniform vec3 uInk; // @color = #18181b "Ink"
uniform vec3 uPaper; // @color = #f7f3e8 "Paper"
uniform float uSpacing; // @param 4..24 = 9 px "Spacing"
uniform float uWeight; // @param 0.5..3 = 1.2 "Weight"
uniform float uAngle; // @param -90..90 = 35 step 1 "Angle"
${NOISE}
float hatch(vec2 p, float deg, float sp, float w) {
  float a = radians(deg);
  float u = p.x * cos(a) + p.y * sin(a);
  float v = -p.x * sin(a) + p.y * cos(a);
  float jitter = (noise(vec2(v / (sp * 3.0), floor(u / sp) * 1.7)) - 0.5) * 0.22;
  float d = abs(fract(u / sp + jitter) - 0.5) * sp;
  return 1.0 - smoothstep(w * 0.45, w * 0.45 + 0.9, d);
}
void main() {
  float sp = max(uSpacing, 3.0);
  vec2 uv = gl_FragCoord.xy / uRes;
  float t = uTime * 0.14 + 2.0;
  float lum = fbm(uv * 2.5 + vec2(t, -t * 0.6));
  lum = clamp(lum * 1.15 - 0.08 + 0.18 * (1.0 - distance(uv, vec2(0.5 + 0.2 * sin(t * 2.0), 0.5))), 0.0, 1.0);
  float ink = 0.0;
  if (lum < 0.76) ink = max(ink, hatch(gl_FragCoord.xy, uAngle, sp, uWeight));
  if (lum < 0.54) ink = max(ink, hatch(gl_FragCoord.xy, uAngle + 90.0, sp, uWeight));
  if (lum < 0.34) ink = max(ink, hatch(gl_FragCoord.xy, uAngle + 45.0, sp * 0.85, uWeight * 0.95));
  if (lum < 0.18) ink = max(ink, hatch(gl_FragCoord.xy, uAngle - 45.0, sp * 0.75, uWeight * 1.1));
  vec3 paper = uPaper * (0.97 + 0.06 * hash(floor(gl_FragCoord.xy / max(uPx, 1.0))));
  gl_FragColor = vec4(mix(paper, uInk, ink), 1.0);
}
`
  },
  {
    id: "crt-scanlines",
    name: "CRT scanlines",
    blurb: "Retro RGB phosphor scanlines and subtle signal glitch (blends over layers).",
    style: { mixBlendMode: "overlay" },
    blend: "overlay",
    code: `// CRT scanlines: retro phosphor subpixels, scanlines and rolling sync bar (blends well as Overlay).
uniform vec3 uTint; // @color = #67e8f9 "Phosphor"
uniform float uPitch; // @param 2..12 = 4 px "Pitch"
uniform float uScanlines; // @param 0..1 = 0.65 "Scanlines"
uniform float uGlitch; // @param 0..1 = 0.3 "Glitch"
${HASH}
void main() {
  float p = max(uPitch, 2.0);
  vec2 uv = gl_FragCoord.xy / uRes;
  float row = floor(gl_FragCoord.y / p);
  float sub = mod(floor(gl_FragCoord.x / max(p * 0.5, 1.0)), 3.0);
  vec3 mask = sub < 0.5 ? vec3(1.0, 0.35, 0.35) : (sub < 1.5 ? vec3(0.35, 1.0, 0.35) : vec3(0.35, 0.35, 1.0));
  float scan = 1.0 - uScanlines * 0.55 * step(0.55, fract(gl_FragCoord.y / p));
  float bar = exp(-pow(fract(uv.y - uTime * 0.18) - 0.5, 2.0) * 80.0) * 0.25;
  float tear = step(1.0 - 0.08 * uGlitch, hash(vec2(row, floor(uTime * 10.0)))) * uGlitch * 0.4;
  float vig = smoothstep(0.95, 0.35, length(uv - 0.5) * 1.2);
  vec3 c = mix(vec3(0.5), uTint * mask, 0.55) * scan * (0.75 + 0.25 * vig) + vec3(bar + tear);
  gl_FragColor = vec4(c, 0.72);
}
`
  },
  {
    id: "dot-matrix",
    name: "LED matrix",
    blurb: "Glowing LED dot-matrix grid pulsing with flowing light waves.",
    code: `// LED matrix: crisp glowing dot-matrix display pulsing with flowing light waves.
uniform vec3 uOff; // @color = #0b0d14 "Panel"
uniform vec3 uLow; // @color = #2563eb "Low"
uniform vec3 uHigh; // @color = #a3e635 "High"
uniform float uPitch; // @param 6..32 = 12 px "Pitch"
uniform float uGlow; // @param 0..1.5 = 0.65 "Glow"
${NOISE}
void main() {
  float s = max(uPitch, 4.0);
  vec2 cell = floor(gl_FragCoord.xy / s);
  vec2 f = fract(gl_FragCoord.xy / s) - 0.5;
  vec2 uv = (cell + 0.5) * s / uRes;
  float t = uTime * 0.55 + 1.0;
  float v = fbm(uv * 3.5 + vec2(t * 0.35, -t * 0.25));
  v = clamp(v * 1.15 + 0.2 * sin(uv.x * 8.0 + t * 2.0), 0.0, 1.0);
  float d = length(f);
  float led = 1.0 - smoothstep(0.28, 0.36, d);
  float halo = exp(-d * d * 7.0) * uGlow * v;
  vec3 lit = mix(uLow, uHigh, smoothstep(0.3, 0.85, v));
  vec3 c = mix(uOff, lit, led * (0.2 + 0.8 * v)) + lit * halo * 0.55;
  gl_FragColor = vec4(c, 1.0);
}
`
  }
];
var presetOf = (id) => id ? SHADER_PRESETS.find((p) => p.id === id) : void 0;
function cleanShaderCode(code) {
  return String(code ?? "").replace(/\r\n?/g, "\n").replace(/[^\t\n\x20-\x7e]/g, " ").slice(0, MAX_SHADER_CODE);
}
var shaderKey = (uniform) => /^u[A-Z0-9]/.test(uniform) ? uniform[1].toLowerCase() + uniform.slice(2) : uniform;
function shaderLabel(key) {
  const words = key.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/\bcolor\b/g, "colour").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
var nice = (n) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(1e-9, n)));
  const m = n / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
};
var DECL = /^\s*uniform\s+(?:(?:lowp|mediump|highp)\s+)?(float|int|bool|vec2|vec3|vec4|mat\d|sampler\w*)\s+(\w+)\s*;\s*(?:\/\/(.*))?$/;
var parsed = /* @__PURE__ */ new Map();
function parseShaderParams(code) {
  const known = parsed.get(code);
  if (known) return known;
  const params = [];
  const warnings = [];
  const lines = code.split("\n");
  lines.forEach((line, i) => {
    const m = DECL.exec(line);
    if (!m) return;
    const [, glsl, uniform, comment = ""] = m;
    if (SHADER_BUILTINS.includes(uniform)) return;
    const at = `Line ${i + 1} (${uniform})`;
    const tag = /@(param|colou?r|choice)\b(.*)$/.exec(comment);
    if (!tag) {
      warnings.push(`${at} has no // @param, @color or @choice comment, so it stays 0 and gets no control.`);
      return;
    }
    const rest = tag[2];
    const quoted = /"([^"]{1,40})"/.exec(rest);
    const key = shaderKey(uniform);
    const label = quoted?.[1] ?? shaderLabel(key);
    const plain = rest.replace(/"[^"]*"/g, " ");
    if (tag[1] === "param") {
      if (glsl !== "float" && glsl !== "int") return void warnings.push(`${at}: @param is for a float or an int, not a ${glsl}.`);
      const r = /(-?\d*\.?\d+)\s*\.\.\s*(-?\d*\.?\d+)/.exec(plain);
      if (!r) return void warnings.push(`${at}: @param needs its range, e.g. // @param 0..2 = 1.`);
      const min = Number(r[1]);
      const max = Number(r[2]);
      if (!(max > min)) return void warnings.push(`${at}: its range ${min}..${max} runs backwards.`);
      const d = /=\s*(-?\d*\.?\d+)/.exec(plain);
      const s = /\bstep\s+(\d*\.?\d+)/.exec(plain);
      const step = glsl === "int" ? Math.max(1, Math.round(Number(s?.[1] ?? 1))) : s ? Number(s[1]) : nice((max - min) / 100);
      const def = Math.min(max, Math.max(min, d ? Number(d[1]) : min));
      params.push({ key, uniform, label, kind: "number", glsl, min, max, step, .../\bpx\b/.test(plain) ? { px: true } : {}, default: glsl === "int" ? Math.round(def) : def });
    } else if (tag[1].startsWith("colo")) {
      if (glsl !== "vec3" && glsl !== "vec4") return void warnings.push(`${at}: @color is for a vec3 (or a vec4, with alpha), not a ${glsl}.`);
      const d = /=\s*(\S+)/.exec(plain);
      const def = d && isShaderColor(d[1]) ? d[1] : "#ffffff";
      if (d && !isShaderColor(d[1])) warnings.push(`${at}: "${d[1]}" isn't a colour; it starts white.`);
      params.push({ key, uniform, label, kind: "color", glsl, default: def });
    } else {
      if (glsl !== "int" && glsl !== "float") return void warnings.push(`${at}: @choice is for an int (or a float), which gets the index of the word picked.`);
      const o = /([\w-]+(?:\s*\|\s*[\w-]+)+)/.exec(plain);
      if (!o) return void warnings.push(`${at}: @choice needs its words, e.g. // @choice soft|hard = soft.`);
      const options = o[1].split("|").map((w) => w.trim());
      const d = /=\s*([\w-]+)/.exec(plain);
      params.push({ key, uniform, label, kind: "choice", glsl, options, default: d && options.includes(d[1]) ? d[1] : options[0] });
    }
  });
  const out = { params, warnings };
  if (parsed.size > 200) parsed.clear();
  parsed.set(code, out);
  return out;
}
function isShaderColor(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s || s.length > 160 || /[;{}<>"'`\\]|url\(|expression/i.test(s)) return false;
  return /^#[0-9a-f]{3,8}$/i.test(s) || /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\([-\w\s.,%/+()#]*\)$/i.test(s) || /^[a-z]{3,30}$/i.test(s) || /^var\(\s*--[\w-]+\s*(,[^;{}<>"'`\\]*)?\)$/i.test(s);
}
function shaderParamValue(p, raw) {
  if (p.kind === "number") {
    const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw.trim().replace(/px$/, "")) : NaN;
    if (!Number.isFinite(n)) return void 0;
    const v = Math.min(p.max ?? n, Math.max(p.min ?? n, n));
    return p.glsl === "int" ? Math.round(v) : Math.round(v * 1e4) / 1e4;
  }
  if (p.kind === "color") return isShaderColor(raw) ? raw.trim() : void 0;
  const opts = p.options ?? [];
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw < opts.length) return opts[raw];
  if (typeof raw !== "string") return void 0;
  return opts.find((o) => o.toLowerCase() === raw.trim().toLowerCase());
}
function shaderValues(params, given = {}) {
  const out = {};
  for (const p of params) out[p.key] = shaderParamValue(p, given[p.key] ?? given[p.uniform]) ?? p.default;
  return out;
}
function shaderUniforms(code, given = {}) {
  const { params } = parseShaderParams(code);
  const values = shaderValues(params, given);
  const out = {};
  for (const p of params) {
    const v = values[p.key];
    if (p.kind === "choice") out[p.uniform] = Math.max(0, (p.options ?? []).indexOf(String(v)));
    else if (p.kind === "number" && p.px) out[p.uniform] = `${v}px`;
    else out[p.uniform] = v;
  }
  return out;
}
function shaderCode(spec, own = []) {
  if (!spec) return void 0;
  if (spec.preset && spec.preset !== CUSTOM_SHADER) {
    const mine = own.find((s) => s.name === spec.preset);
    if (mine) return mine.code;
    const p = presetOf(spec.preset);
    if (p) return p.code;
  }
  return spec.code ? cleanShaderCode(spec.code) : void 0;
}
var shaderPresetName = (name) => String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
var escAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function shaderAttrs(spec, own = [], opts = {}) {
  const s = spec ?? {};
  const preset = s.preset ?? CUSTOM_SHADER;
  let out = ` data-shader="${escAttr(preset)}"`;
  if (s.params && Object.keys(s.params).length) out += ` data-params="${escAttr(JSON.stringify(s.params))}"`;
  if (s.speed !== void 0 && s.speed !== 1) out += ` data-speed="${s.speed}"`;
  if (s.time) out += ` data-time="${s.time}"`;
  if (s.paused) out += " data-paused";
  if (s.blend) out += ` data-blend="${escAttr(s.blend)}"`;
  const code = shaderCode(s, own);
  const builtIn = preset !== CUSTOM_SHADER && !own.some((x) => x.name === preset) && presetOf(preset);
  if (code && (opts.code || !builtIn)) out += ` data-code="${escAttr(code)}"`;
  if (code && opts.code) out += ` data-uniforms="${escAttr(JSON.stringify(shaderUniforms(code, s.params)))}"`;
  return out;
}
var SHADER_CANVAS_CSS = "position:absolute;left:0;top:0;z-index:-1;display:block;width:100%;height:100%;border-radius:inherit;pointer-events:none";
var shaderCanvas = (spec) => `<canvas style="${SHADER_CANVAS_CSS}${spec?.blend ? `;mix-blend-mode:${spec.blend}` : ""}"></canvas>`;
var SHADER_CANVAS = shaderCanvas();
function shaderBoxStyle(style) {
  const out = {};
  if (!style.isolation || style.isolation === "auto") out.isolation = "isolate";
  if (!style.position || style.position === "static") out.position = "relative";
  return out;
}

// src/board/effects.ts
var EFFECT_DEFS = [
  {
    type: "glass",
    name: "Liquid Glass",
    category: "glass",
    blurb: "Physical WebGL2 liquid glass with 3D bevel depth, refract-before-frost, rim mirroring, and soft elevation. On a vector (a shape, a logo, text turned into a vector) the glass takes its exact outline, and on a text layer shape: letters makes the words themselves glass, like the iPhone's lock screen clock.",
    defaultTarget: "behind",
    params: [
      {
        key: "style",
        label: "Style",
        kind: "choice",
        options: [
          { value: "clear", label: "Clear" },
          { value: "frosted", label: "Frosted" },
          { value: "tinted", label: "Tinted" }
        ],
        default: "clear"
      },
      {
        key: "shape",
        label: "Shape",
        kind: "choice",
        options: [
          { value: "box", label: "Box" },
          { value: "letters", label: "Letters" }
        ],
        default: "box",
        textOnly: true
      },
      { key: "lightAngle", label: "Light angle", kind: "number", min: -180, max: 180, step: 1, unit: "°", default: -55 },
      { key: "lightIntensity", label: "Light", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 85 },
      { key: "refraction", label: "Refraction", kind: "number", min: 0, max: 100, step: 1, default: 82 },
      { key: "depth", label: "Depth", kind: "number", min: 0, max: 100, step: 1, default: 62 },
      { key: "dispersion", label: "Dispersion", kind: "number", min: 0, max: 100, step: 1, default: 28 },
      { key: "frost", label: "Frost", kind: "number", min: 0, max: 100, step: 1, default: 4 },
      { key: "splay", label: "Splay", kind: "number", min: 0, max: 100, step: 1, default: 0 },
      { key: "shadow", label: "Elevation", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 55 }
    ]
  },
  {
    type: "pattern-refraction",
    name: "Pattern refraction",
    category: "glass",
    blurb: "Refracts what's behind or inside through lenticular, fluted, wave, ripple or mosaic glass ribs.",
    defaultTarget: "behind",
    switchableTarget: true,
    params: [
      {
        key: "pattern",
        label: "Pattern",
        kind: "choice",
        options: [
          { value: "lenticular", label: "Lenticular" },
          { value: "fluted", label: "Fluted" },
          { value: "waves", label: "Waves" },
          { value: "ripple", label: "Ripple" },
          { value: "mosaic", label: "Mosaic" },
          { value: "crosshatch", label: "Crosshatch" }
        ],
        default: "lenticular"
      },
      { key: "strength", label: "Strength", kind: "number", min: 0, max: 100, step: 1, default: 55 },
      { key: "smoothness", label: "Smoothness", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 15 },
      { key: "frost", label: "Frost", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 0 },
      { key: "dispersion", label: "Dispersion", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 25 },
      { key: "scale", label: "Scale", kind: "number", min: 2, max: 100, step: 1, unit: "%", default: 12 },
      { key: "angle", label: "Angle", kind: "number", min: -180, max: 180, step: 1, unit: "°", default: 45 }
    ]
  },
  {
    type: "lens-distortion",
    name: "Lens distortion",
    category: "glass",
    blurb: "Fisheye barrel or pincushion camera lens warp with lateral or radial chromatic aberration.",
    defaultTarget: "behind",
    switchableTarget: true,
    params: [
      { key: "distortion", label: "Distortion", kind: "number", min: -1, max: 1, step: 0.02, default: 0.5 },
      { key: "aberration", label: "Aberration", kind: "number", min: 0, max: 1, step: 0.02, default: 0.25 },
      { key: "centerX", label: "Center X", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 50 },
      { key: "centerY", label: "Center Y", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 50 },
      {
        key: "mode",
        label: "Mode",
        kind: "choice",
        options: [
          { value: "lateral", label: "Lateral" },
          { value: "radial", label: "Radial" }
        ],
        default: "lateral"
      }
    ]
  },
  {
    type: "warp",
    name: "Warp",
    category: "distort",
    blurb: "Concentric ripples, vortex swirls, liquid waves or bulges.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      {
        key: "style",
        label: "Style",
        kind: "choice",
        options: [
          { value: "ripple", label: "Ripple" },
          { value: "swirl", label: "Swirl" },
          { value: "wave", label: "Wave" },
          { value: "bulge", label: "Bulge" }
        ],
        default: "ripple"
      },
      { key: "strength", label: "Strength", kind: "number", min: 0, max: 100, step: 1, default: 55 },
      { key: "frequency", label: "Frequency", kind: "number", min: 1, max: 20, step: 0.5, default: 6 },
      { key: "centerX", label: "Center X", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 50 },
      { key: "centerY", label: "Center Y", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 50 },
      { key: "angle", label: "Angle", kind: "number", min: -180, max: 180, step: 1, unit: "°", default: 0 }
    ]
  },
  {
    type: "moving-blobs",
    name: "Moving blobs",
    category: "distort",
    blurb: "Organic domain-warped fluid blobs with chromatic prism edges.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "strength", label: "Strength", kind: "number", min: 0, max: 100, step: 1, default: 55 },
      { key: "scale", label: "Scale", kind: "number", min: 0.5, max: 12, step: 0.25, default: 3.5 },
      { key: "dispersion", label: "Dispersion", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 35 },
      { key: "seed", label: "Phase", kind: "number", min: 0, max: 100, step: 1, default: 12 }
    ]
  },
  {
    type: "slice-shift",
    name: "Slice shift",
    category: "distort",
    blurb: "Stepped diagonal or parallel prism slices shifting bands across the frame.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "slices", label: "Slices", kind: "number", min: 2, max: 40, step: 1, default: 10 },
      { key: "offset", label: "Offset", kind: "number", min: -100, max: 100, step: 1, default: 28 },
      { key: "angle", label: "Angle", kind: "number", min: -180, max: 180, step: 1, unit: "°", default: 45 },
      {
        key: "direction",
        label: "Pattern",
        kind: "choice",
        options: [
          { value: "parallel", label: "Parallel" },
          { value: "zigzag", label: "Zigzag" },
          { value: "random", label: "Jitter" }
        ],
        default: "parallel"
      },
      { key: "dispersion", label: "Dispersion", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 12 }
    ]
  },
  {
    type: "pixel-stretch",
    name: "Pixel stretch",
    category: "distort",
    blurb: "Stretches a column or row of pixels out into sleek motion streaks.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "position", label: "Split", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 50 },
      {
        key: "direction",
        label: "Direction",
        kind: "choice",
        options: [
          { value: "right", label: "Right" },
          { value: "left", label: "Left" },
          { value: "down", label: "Down" },
          { value: "up", label: "Up" }
        ],
        default: "right"
      },
      { key: "smoothness", label: "Soft edge", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 0 }
    ]
  },
  {
    type: "gooey-merge",
    name: "Gooey merge",
    category: "distort",
    blurb: "Melts nearby child shapes and text together like liquid metaballs.",
    defaultTarget: "layer",
    params: [
      { key: "blur", label: "Blur", kind: "number", min: 2, max: 40, step: 0.5, unit: "px", px: true, default: 10 },
      { key: "threshold", label: "Threshold", kind: "number", min: 10, max: 90, step: 1, unit: "%", default: 50 },
      { key: "sharpness", label: "Sharpness", kind: "number", min: 4, max: 40, step: 1, default: 18 }
    ]
  },
  {
    type: "bloom",
    name: "Bloom",
    category: "light",
    blurb: "Soft luminous halo radiating out from bright highlights.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "threshold", label: "Threshold", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 55 },
      { key: "intensity", label: "Intensity", kind: "number", min: 0, max: 200, step: 1, unit: "%", default: 95 },
      { key: "radius", label: "Radius", kind: "number", min: 2, max: 60, step: 1, unit: "px", px: true, default: 18 },
      { key: "tint", label: "Tint", kind: "color", default: "#ffffff" }
    ]
  },
  {
    type: "bokeh-blur",
    name: "Bokeh blur",
    category: "light",
    blurb: "Creamy out-of-focus camera lens blur that preserves bright specular bokeh.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "radius", label: "Radius", kind: "number", min: 2, max: 40, step: 0.5, unit: "px", px: true, default: 10 },
      { key: "boost", label: "Highlights", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 60 },
      { key: "threshold", label: "Threshold", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 65 }
    ]
  },
  {
    type: "gradient-map",
    name: "Gradient map",
    category: "light",
    blurb: "Maps shadows, midtones and highlights through a custom duotone or tritone palette.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "shadow", label: "Shadow", kind: "color", default: "#1b1464" },
      { key: "midtone", label: "Midtone", kind: "color", default: "#6d28d9" },
      { key: "highlight", label: "Highlight", kind: "color", default: "#f9a8d4" },
      { key: "mix", label: "Mix", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 100 }
    ]
  },
  {
    type: "color-adjust",
    name: "Color adjust",
    category: "light",
    blurb: "Exposure, contrast, saturation, warmth and tint grading.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "exposure", label: "Exposure", kind: "number", min: -100, max: 100, step: 1, default: 0 },
      { key: "contrast", label: "Contrast", kind: "number", min: -100, max: 100, step: 1, default: 15 },
      { key: "saturation", label: "Saturation", kind: "number", min: -100, max: 100, step: 1, default: 15 },
      { key: "temperature", label: "Warmth", kind: "number", min: -100, max: 100, step: 1, default: 0 },
      { key: "tint", label: "Tint", kind: "number", min: -100, max: 100, step: 1, default: 0 }
    ]
  },
  {
    type: "pixelate",
    name: "Pixelate",
    category: "stylize",
    blurb: "Crisp chunky mosaic pixelation.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [{ key: "size", label: "Pixel size", kind: "number", min: 2, max: 64, step: 1, unit: "px", px: true, default: 12 }]
  },
  {
    type: "crt-screen",
    name: "CRT screen",
    category: "stylize",
    blurb: "Retro RGB phosphor aperture grille, scanlines, subtle curvature and aberration.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "scale", label: "Pixel pitch", kind: "number", min: 2, max: 16, step: 1, unit: "px", px: true, default: 4 },
      { key: "scanlines", label: "Scanlines", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 55 },
      { key: "glow", label: "Glow", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 30 },
      { key: "curvature", label: "Curvature", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 18 },
      { key: "aberration", label: "Aberration", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 30 }
    ]
  },
  {
    type: "outlines",
    name: "Outlines",
    category: "stylize",
    blurb: "Crisp edge-detected outlines over a solid or transparent ground.",
    defaultTarget: "layer",
    switchableTarget: true,
    params: [
      { key: "thickness", label: "Thickness", kind: "number", min: 1, max: 8, step: 0.5, unit: "px", px: true, default: 2 },
      { key: "threshold", label: "Sensitivity", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 45 },
      { key: "color", label: "Ink", kind: "color", default: "#c4b5fd" },
      { key: "background", label: "Background", kind: "color", default: "#0b0b12" },
      { key: "mix", label: "Mix", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 100 }
    ]
  },
  {
    type: "chromatic-metal",
    name: "Chromatic metal",
    category: "stylize",
    blurb: "Turns shapes and text into embossed liquid chrome with iridescent rainbow sheen.",
    defaultTarget: "layer",
    params: [
      { key: "depth", label: "Bevel", kind: "number", min: 0, max: 100, step: 1, default: 65 },
      { key: "dispersion", label: "Dispersion", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 75 },
      { key: "shine", label: "Shine", kind: "number", min: 0, max: 100, step: 1, unit: "%", default: 85 },
      { key: "lightAngle", label: "Light angle", kind: "number", min: -180, max: 180, step: 1, unit: "°", default: -45 }
    ]
  }
];
var effectDefOf = (type) => type ? EFFECT_DEFS.find((d) => d.type === type) : void 0;
var EFFECT_TYPES = EFFECT_DEFS.map((d) => d.type);
var isSafeColor = (v) => {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s || s.length > 160 || /[;{}<>"'`\\]|url\(|expression/i.test(s)) return false;
  return /^#[0-9a-f]{3,8}$/i.test(s) || /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\([-\w\s.,%/+()#]*\)$/i.test(s) || /^[a-z]{3,30}$/i.test(s) || /^var\(\s*--[\w-]+\s*(,[^;{}<>"'`\\]*)?\)$/i.test(s);
};
function cleanEffect(raw, layer) {
  if (!raw || typeof raw !== "object") return null;
  const r = raw;
  const rawType0 = typeof r.type === "string" ? r.type.trim().toLowerCase().replace(/[\s_]+/g, "-") : "";
  const rawType = rawType0 === "liquid-glass" ? "glass" : rawType0;
  const def = effectDefOf(rawType);
  if (!def) return null;
  const out = { type: def.type };
  const t = r.target === "behind" || r.target === "layer" ? r.target : def.defaultTarget;
  out.target = def.switchableTarget ? t : def.defaultTarget;
  if (r.disabled === true) out.disabled = true;
  for (const p of def.params) {
    const v = r[p.key];
    if (p.textOnly && layer !== void 0 && layer !== "text") continue;
    if (p.kind === "number") {
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.trim().replace(/(px|%|°|deg)$/i, "")) : NaN;
      const clamped = Number.isFinite(n) ? Math.min(p.max ?? n, Math.max(p.min ?? n, n)) : Number(p.default);
      out[p.key] = Math.round(clamped * 1e3) / 1e3;
    } else if (p.kind === "color") {
      out[p.key] = isSafeColor(v) ? v.trim() : String(p.default);
    } else {
      const opts = p.options ?? [];
      const found = typeof v === "string" ? opts.find((o) => o.value.toLowerCase() === v.trim().toLowerCase()) : void 0;
      if (!p.textOnly || found && found.value !== p.default) out[p.key] = found ? found.value : String(p.default);
    }
  }
  return out;
}
function cleanEffects(raw, layer) {
  if (!Array.isArray(raw)) return void 0;
  const out = raw.slice(0, 8).map((e) => cleanEffect(e, layer)).filter((x) => Boolean(x));
  return out.length ? out : void 0;
}
var escAttr2 = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function effectsAttrs(list) {
  if (!list?.length) return "";
  return ` data-effects="${escAttr2(JSON.stringify(list))}"`;
}

// src/board/interactions.ts
var INTERACTION_TRIGGERS = [
  { value: "click", label: "On click", short: "Click" },
  { value: "hover", label: "While hovering", short: "Hover" },
  { value: "press", label: "While pressing", short: "Press" },
  { value: "enter", label: "After delay", short: "Delay" }
];
var INTERACTION_ACTIONS = [
  { value: "navigate", label: "Go to screen", short: "Go to" },
  { value: "back", label: "Go back", short: "Back" },
  { value: "overlay", label: "Open overlay", short: "Overlay" },
  { value: "closeOverlay", label: "Close overlay", short: "Close overlay" },
  { value: "variant", label: "Change variant", short: "Variant" },
  { value: "toggle", label: "Toggle layer", short: "Toggle" },
  { value: "scroll", label: "Scroll to", short: "Scroll to" },
  { value: "url", label: "Open link", short: "Open link" }
];
var INTERACTION_TRANSITIONS = [
  { value: "instant", label: "Instant" },
  { value: "dissolve", label: "Dissolve" },
  { value: "slide-left", label: "Slide left" },
  { value: "slide-right", label: "Slide right" },
  { value: "slide-up", label: "Slide up" },
  { value: "slide-down", label: "Slide down" },
  { value: "push-left", label: "Push left" },
  { value: "push-right", label: "Push right" },
  { value: "scale", label: "Scale" }
];
var OVERLAY_POSITIONS = [
  { value: "center", label: "Center" },
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom sheet" },
  { value: "left", label: "Left drawer" },
  { value: "right", label: "Right drawer" }
];
var TOGGLE_MODES = [
  { value: "toggle", label: "Toggle" },
  { value: "show", label: "Show" },
  { value: "hide", label: "Hide" }
];
var TRIGGER_SET = new Set(INTERACTION_TRIGGERS.map((x) => x.value));
var ACTION_SET = new Set(INTERACTION_ACTIONS.map((x) => x.value));
var TRANSITION_SET = new Set(INTERACTION_TRANSITIONS.map((x) => x.value));
var POSITION_SET = new Set(OVERLAY_POSITIONS.map((x) => x.value));
var MODE_SET = new Set(TOGGLE_MODES.map((x) => x.value));
var MAX_INTERACTIONS = 24;
var seq = 0;
function newInteractionId() {
  seq = (seq + 1) % 1679616;
  const rand = Math.floor(Math.random() * 1679616).toString(36).padStart(4, "0");
  return `ix_${rand}${seq.toString(36)}`;
}
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function isSafeInteractionUrl(raw) {
  if (typeof raw !== "string") return false;
  const s = raw.trim();
  if (!s || s.length > 2048) return false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32 || c === 127) return false;
  }
  if (s.startsWith("//")) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" || u.protocol === "mailto:";
  } catch {
    return false;
  }
}
function cleanVariantMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k).trim().slice(0, 80);
    const val = typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v).trim().slice(0, 120) : "";
    if (key && val) out[key] = val;
  }
  return Object.keys(out).length ? out : void 0;
}
function cleanInteraction(raw, warnings, seen) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw;
  const triggerRaw = typeof r.trigger === "string" ? r.trigger.trim() : "click";
  const trigger = TRIGGER_SET.has(triggerRaw) ? triggerRaw : "click";
  if (r.trigger !== void 0 && !TRIGGER_SET.has(triggerRaw)) {
    warnings?.push(`Unknown interaction trigger "${String(r.trigger)}"; defaulted to "click".`);
  }
  const actionRaw = typeof r.action === "string" ? r.action.trim() : "";
  if (!ACTION_SET.has(actionRaw)) {
    warnings?.push(`Dropped interaction with unknown action "${String(r.action ?? "")}".`);
    return null;
  }
  const action = actionRaw;
  let id = typeof r.id === "string" && r.id.trim() ? r.id.trim().slice(0, 40) : newInteractionId();
  if (seen) {
    while (seen.has(id)) id = newInteractionId();
    seen.add(id);
  }
  const out = { id, trigger, action };
  if (action === "navigate" || action === "overlay" || action === "variant" || action === "toggle" || action === "scroll") {
    if (typeof r.target === "string" && r.target.trim()) {
      out.target = r.target.trim().slice(0, 120);
    }
  }
  if (action === "variant") {
    const vm = cleanVariantMap(r.variant);
    if (vm) out.variant = vm;
    if (typeof r.variantId === "string" && r.variantId.trim()) {
      out.variantId = r.variantId.trim().slice(0, 120);
    }
  }
  if (action === "toggle") {
    const m = typeof r.mode === "string" ? r.mode.trim() : "toggle";
    out.mode = MODE_SET.has(m) ? m : "toggle";
  }
  if (action === "url") {
    const u = typeof r.url === "string" ? r.url.trim() : "";
    if (u) {
      if (!isSafeInteractionUrl(u)) {
        warnings?.push(`Rejected unsafe interaction URL "${u.slice(0, 60)}" (only http, https, and mailto links are allowed).`);
        return null;
      }
      out.url = u;
    }
  }
  if (action === "navigate" || action === "overlay") {
    const tRaw = typeof r.transition === "string" ? r.transition.trim() : "";
    const defTransition = action === "overlay" ? "dissolve" : "instant";
    const transition = TRANSITION_SET.has(tRaw) ? tRaw : defTransition;
    out.transition = transition;
    if (r.duration !== void 0 && Number.isFinite(Number(r.duration))) {
      out.duration = Math.round(clamp(Number(r.duration), 0, 2e3));
    } else if (transition !== "instant") {
      out.duration = action === "overlay" ? 200 : 260;
    }
  }
  if (action === "overlay") {
    const posRaw = typeof r.position === "string" ? r.position.trim() : "center";
    out.position = POSITION_SET.has(posRaw) ? posRaw : "center";
    const bd = r.backdrop !== void 0 && Number.isFinite(Number(r.backdrop)) ? Number(r.backdrop) : 0.45;
    out.backdrop = Math.round(clamp(bd, 0, 1) * 100) / 100;
    out.closeOutside = r.closeOutside === void 0 ? true : Boolean(r.closeOutside);
  }
  if (trigger === "enter") {
    const d = r.delay !== void 0 && Number.isFinite(Number(r.delay)) ? Number(r.delay) : 0;
    out.delay = Math.round(clamp(d, 0, 3e4));
  }
  if ((trigger === "hover" || trigger === "press") && (action === "variant" || action === "toggle")) {
    out.revert = r.revert === void 0 ? true : Boolean(r.revert);
  }
  if (r.disabled) out.disabled = true;
  return out;
}
function cleanInteractions(raw, warnings) {
  if (!Array.isArray(raw)) return void 0;
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of raw.slice(0, MAX_INTERACTIONS)) {
    const cleaned = cleanInteraction(item, warnings, seen);
    if (cleaned) out.push(cleaned);
  }
  return out.length ? out : void 0;
}
function cloneInteractions(list) {
  if (!list?.length) return void 0;
  return list.map((ix) => ({
    ...ix,
    ...ix.variant ? { variant: { ...ix.variant } } : {}
  }));
}
function remapInteractions(list, map) {
  if (!list?.length) return void 0;
  return list.map((ix) => ({
    ...ix,
    ...ix.variant ? { variant: { ...ix.variant } } : {},
    ...ix.target && map[ix.target] ? { target: map[ix.target] } : {}
  }));
}
function reverseTransition(t) {
  switch (t) {
    case "slide-left":
      return "slide-right";
    case "slide-right":
      return "slide-left";
    case "slide-up":
      return "slide-down";
    case "slide-down":
      return "slide-up";
    case "push-left":
      return "push-right";
    case "push-right":
      return "push-left";
    case "dissolve":
      return "dissolve";
    case "scale":
      return "scale";
    default:
      return "instant";
  }
}
var escAttr3 = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function interactionsAttrs(list) {
  if (!list?.length) return "";
  return ` data-interactions="${escAttr3(JSON.stringify(list))}"`;
}

// src/board/core.ts
var videoSettings = (n) => ({
  autoplay: n.video?.autoplay ?? true,
  loop: n.video?.loop ?? true,
  muted: n.video?.muted ?? false
});
var ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
function newId(length = 10) {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += ALPHABET[b % 36];
  return s;
}
function pxValue(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : void 0;
  if (typeof v !== "string") return void 0;
  const m = /^\s*(-?\d*\.?\d+)(px)?\s*$/.exec(v);
  return m ? Number(m[1]) : void 0;
}
var EDGES = ["Top", "Right", "Bottom", "Left"];
var CORNERS = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"];
var CORNER_SHAPES = ["cornerTopLeftShape", "cornerTopRightShape", "cornerBottomRightShape", "cornerBottomLeftShape"];
var LINE = ["Width", "Style", "Color"];
var SHORTHANDS = {
  background: ["backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "backgroundPositionX", "backgroundPositionY", "backgroundRepeat", "backgroundAttachment", "backgroundOrigin", "backgroundClip", "webkitBackgroundClip", "WebkitBackgroundClip"],
  font: ["fontStyle", "fontVariant", "fontVariantCaps", "fontVariantNumeric", "fontFeatureSettings", "fontVariationSettings", "fontWeight", "fontStretch", "fontSize", "lineHeight", "fontFamily"],
  border: ["borderWidth", "borderStyle", "borderColor", ...EDGES.flatMap((e) => [`border${e}`, ...LINE.map((l) => `border${e}${l}`)]), "borderImage"],
  ...Object.fromEntries(EDGES.map((e) => [`border${e}`, LINE.map((l) => `border${e}${l}`)])),
  ...Object.fromEntries(LINE.map((l) => [`border${l}`, EDGES.map((e) => `border${e}${l}`)])),
  borderRadius: CORNERS,
  cornerShape: CORNER_SHAPES,
  outline: ["outlineWidth", "outlineStyle", "outlineColor"],
  padding: EDGES.map((e) => `padding${e}`),
  margin: EDGES.map((e) => `margin${e}`),
  paddingInline: ["paddingLeft", "paddingRight"],
  paddingBlock: ["paddingTop", "paddingBottom"],
  marginInline: ["marginLeft", "marginRight"],
  marginBlock: ["marginTop", "marginBottom"],
  inset: ["top", "right", "bottom", "left"],
  insetInline: ["left", "right"],
  insetBlock: ["top", "bottom"],
  gap: ["rowGap", "columnGap"],
  overflow: ["overflowX", "overflowY"],
  flex: ["flexGrow", "flexShrink", "flexBasis"],
  flexFlow: ["flexDirection", "flexWrap"],
  placeItems: ["alignItems", "justifyItems"],
  placeContent: ["alignContent", "justifyContent"],
  placeSelf: ["alignSelf", "justifySelf"],
  gridArea: ["gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd"],
  gridRow: ["gridRowStart", "gridRowEnd"],
  gridColumn: ["gridColumnStart", "gridColumnEnd"],
  textDecoration: ["textDecorationLine", "textDecorationStyle", "textDecorationColor", "textDecorationThickness"],
  whiteSpace: ["whiteSpaceCollapse", "textWrapMode"],
  textWrap: ["textWrapMode", "textWrapStyle"],
  webkitTextStroke: ["webkitTextStrokeWidth", "webkitTextStrokeColor"],
  WebkitTextStroke: ["WebkitTextStrokeWidth", "WebkitTextStrokeColor"]
};
var SHORTHAND_OF = {};
for (const [short, parts] of Object.entries(SHORTHANDS)) for (const p of parts) (SHORTHAND_OF[p] ??= []).push(short);
function setProperty(style, key, value) {
  const over = key in style ? SHORTHAND_OF[key] : void 0;
  if (over?.some((k) => k in style)) {
    const keys = Object.keys(style);
    const at = keys.indexOf(key);
    if (over.some((k) => keys.indexOf(k) > at)) delete style[key];
  }
  style[key] = value;
}
var takes = (short, value) => short !== "font" || /var\(|^(inherit|initial|unset|caption|icon|menu|message-box|small-caption|status-bar)$/i.test(value) || /[\d.]+(px|r?em|%|pt|vw)(\s*\/\s*\S+)?\s+\S/i.test(value);
function settleStyle(style) {
  const keys = Object.keys(style);
  let out = style;
  for (let i = 0; i < keys.length; i++) {
    const over = SHORTHAND_OF[keys[i]];
    if (!over || !over.some((k) => k in style && keys.indexOf(k) > i && takes(k, style[k]))) continue;
    if (out === style) out = { ...style };
    delete out[keys[i]];
  }
  if (out.inset !== void 0 && (out.top !== void 0 || out.left !== void 0)) {
    const [t, r = t, b = t, l = r] = splitWords(out.inset);
    const { inset: _, ...rest } = out;
    out = { top: t, right: r, bottom: b, left: l, ...rest };
  }
  return out;
}
function kebab(k) {
  if (k.startsWith("--")) return k;
  return k.replace(/^(webkit|moz|ms)(?=[A-Z])/, "-$1").replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
}
function camel(k) {
  k = k.trim();
  if (k.startsWith("--")) return k;
  return k.toLowerCase().replace(/^-(webkit|moz|ms)-/, "$1-").replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}
function parseStyle(text) {
  const out = {};
  if (!text) return out;
  const parts = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote && text[i - 1] !== "\\") quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ";" && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  for (const p of parts) {
    const i = p.indexOf(":");
    if (i < 0) continue;
    const k = p.slice(0, i).trim();
    const v = p.slice(i + 1).trim().replace(/\s*!important$/i, "");
    if (k && v && !/expression\s*\(|javascript:/i.test(v)) out[camel(k)] = v;
  }
  return out;
}
function styleText(s) {
  if (!s) return "";
  return Object.entries(s).filter(([, v]) => v !== "" && v !== void 0 && v !== null).map(([k, v]) => `${kebab(k)}:${v}`).join(";");
}
var VOID = /* @__PURE__ */ new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
var RAW_TEXT = /* @__PURE__ */ new Set(["script", "style", "textarea", "title"]);
var ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  middot: "·",
  times: "×",
  divide: "÷",
  deg: "°",
  plusmn: "±",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  harr: "↔",
  laquo: "«",
  raquo: "»",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  sect: "§",
  para: "¶",
  thinsp: " ",
  ensp: " ",
  emsp: " ",
  zwj: "‍",
  zwnj: "‌",
  check: "✓",
  star: "☆",
  hearts: "♥"
};
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 1114112 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
function parseHtml(src) {
  const root = { tag: "#root", raw: "#root", attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf("<", i);
    if (lt < 0) {
      top().children.push(decodeEntities(src.slice(i)));
      break;
    }
    if (lt > i) top().children.push(decodeEntities(src.slice(i, lt)));
    i = lt;
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (src[i + 1] === "!" || src[i + 1] === "?") {
      const end = src.indexOf(">", i);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (src[i + 1] === "/") {
      const end = src.indexOf(">", i);
      const name = src.slice(i + 2, end < 0 ? n : end).trim().toLowerCase();
      i = end < 0 ? n : end + 1;
      const at = stack.map((e) => e.tag).lastIndexOf(name);
      if (at > 0) stack.length = at;
      continue;
    }
    if (!/[a-zA-Z]/.test(src[i + 1] ?? "")) {
      top().children.push("<");
      i++;
      continue;
    }
    let j = i + 1;
    while (j < n && !/[\s/>]/.test(src[j])) j++;
    const raw = src.slice(i + 1, j);
    const tag = raw.toLowerCase();
    const attrs = {};
    let selfClosing = false;
    for (; ; ) {
      while (j < n && /\s/.test(src[j])) j++;
      if (j >= n) break;
      if (src[j] === ">") {
        j++;
        break;
      }
      if (src[j] === "/" && src[j + 1] === ">") {
        selfClosing = true;
        j += 2;
        break;
      }
      if (src[j] === "/") {
        j++;
        continue;
      }
      let k = j;
      while (k < n && !/[\s=/>]/.test(src[k])) k++;
      const name = src.slice(j, k);
      j = k;
      while (j < n && /\s/.test(src[j])) j++;
      let value = "";
      if (src[j] === "=") {
        j++;
        while (j < n && /\s/.test(src[j])) j++;
        const q = src[j];
        if (q === '"' || q === "'") {
          const end = src.indexOf(q, j + 1);
          value = src.slice(j + 1, end < 0 ? n : end);
          j = end < 0 ? n : end + 1;
        } else {
          let e = j;
          while (e < n && !/[\s>]/.test(src[e])) {
            if (src[e] === "/" && src[e + 1] === ">") break;
            e++;
          }
          value = src.slice(j, e);
          j = e;
        }
      }
      if (name) attrs[name] = decodeEntities(value);
    }
    i = j;
    const el = { tag, raw, attrs, children: [] };
    if ((tag === "p" || tag === "li") && top().tag === tag) stack.pop();
    top().children.push(el);
    if (RAW_TEXT.has(tag) && !selfClosing) {
      const close = src.toLowerCase().indexOf(`</${tag}`, i);
      const body = src.slice(i, close < 0 ? n : close);
      if (body) el.children.push(tag === "textarea" || tag === "title" ? decodeEntities(body) : body);
      const end = close < 0 ? n : src.indexOf(">", close);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (!selfClosing && !VOID.has(tag)) stack.push(el);
  }
  return root;
}
var escAttr4 = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
var safeAttr = (name, value) => !/^on/i.test(name) && !/^\s*javascript:/i.test(value) && !(/^(href|xlink:href)$/i.test(name) && /^\s*data:text\/html/i.test(value));
var VECTOR_TAGS = /* @__PURE__ */ new Set(["g", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text", "use", "image", "svg"]);
var SVG_DRAWN = /* @__PURE__ */ new Set([...VECTOR_TAGS, "a", "switch"]);
var vectorTag = (t) => t && VECTOR_TAGS.has(t) ? t : "g";
var ATTR_NAME = /^[a-zA-Z_][-a-zA-Z0-9_:.]*$/;
function cleanAttrs(attrs) {
  return Object.entries(attrs ?? {}).filter(([k, v]) => ATTR_NAME.test(k) && k.toLowerCase() !== "style" && typeof v === "string" && safeAttr(k, v));
}
var attrText = (attrs) => cleanAttrs(attrs).map(([k, v]) => ` ${k}="${escAttr4(v)}"`).join("");
function mapSvgImages(markup, fn) {
  if (!/<image\b/i.test(markup)) return markup;
  return markup.replace(
    /<image\b[^>]*>/gi,
    (tag) => tag.replace(/(\s(?:xlink:)?href\s*=\s*)(["'])(.*?)\2/gi, (m, at, _q, v) => {
      const src = v.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
      return !src || src.startsWith("#") ? m : `${at}"${escAttr4(fn(src))}"`;
    })
  );
}
function svgImageAttrs(tag, attrs, fn) {
  if (tag !== "image" || !attrs) return attrs;
  const out = { ...attrs };
  for (const k of ["href", "xlink:href"]) {
    const v = out[k]?.trim();
    if (v && !v.startsWith("#")) out[k] = fn(v);
  }
  return out;
}
function svgMarkup(board, id) {
  const n = board.nodes[id];
  if (!n) return "";
  if (n.svg) return n.svg;
  return `<svg xmlns="http://www.w3.org/2000/svg"${attrText(n.attrs)}>${n.defs ? `<defs>${n.defs}</defs>` : ""}${(n.children ?? []).map((c) => nodeHtml(board, c)).join("")}</svg>`;
}
function canHold(parent, child) {
  if (child.type === "vector") return Boolean(parent && (parent.type === "svg" && !parent.svg || parent.type === "vector" && parent.tag === "g"));
  return !parent || parent.type === "frame";
}
function plainText(html) {
  return decodeEntities((html ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}
function mapCssUrls(value, fn) {
  return value.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q, src) => {
    const trimmed = src.trim();
    if (!trimmed || trimmed.startsWith("#")) return m;
    return `url("${fn(trimmed)}")`;
  });
}
function mergeSvgOpenStyle(openTag, extraCss) {
  if (!extraCss) return openTag;
  if (/\sstyle\s*=\s*"([^"]*)"/i.test(openTag)) {
    return openTag.replace(/\sstyle\s*=\s*"([^"]*)"/i, (_, cur) => {
      const base = cur.trim().replace(/;+$/, "");
      return ` style="${base ? `${base};` : ""}${extraCss}"`;
    });
  }
  if (/\sstyle\s*=\s*'([^']*)'/i.test(openTag)) {
    return openTag.replace(/\sstyle\s*=\s*'([^']*)'/i, (_, cur) => {
      const base = cur.trim().replace(/;+$/, "");
      return ` style="${escAttr4(base ? `${base};` : "")}${extraCss}"`;
    });
  }
  return openTag.replace(/^<svg\b/i, `<svg style="${extraCss}"`);
}
function nodeHtml(board, id, opts = {}, depth = 0) {
  const n = board.nodes[id];
  if (!n || n.hidden && !opts.hidden) return "";
  const style = { ...n.style };
  if (opts.src) {
    for (const [k, v] of Object.entries(style)) if (v.includes("url(")) style[k] = mapCssUrls(v, opts.src);
  }
  if (n.parent === null && depth === 0 && !opts.placed) {
    delete style.left;
    delete style.top;
    if (style.position === "absolute") delete style.position;
  }
  if (n.hidden) style.display = "none";
  if (n.mask && maskActive(board, id)) style.visibility = "hidden";
  if (n.shader && n.type === "frame") Object.assign(style, shaderBoxStyle(style));
  const css = styleText(style);
  const variantAttr = n.variantProps ? ` data-variant="${escAttr4(formatVariantName(n.variantProps, n.parent ? board.nodes[n.parent]?.variantOrder : void 0))}"` : "";
  const attrs = `${opts.ids ? ` data-id="${id}" data-name="${escAttr4(n.name)}"${n.isComponentSet ? " data-component-set" : ""}${n.isComponent ? " data-component" : ""}${variantAttr}${n.instanceOf ? ` data-copy-of="${n.instanceOf}"` : ""}` : ""}${n.mask ? ` data-mask="${n.mask}"` : ""}${effectsAttrs(n.effects)}${interactionsAttrs(n.interactions)}${css ? ` style="${escAttr4(css)}"` : ""}`;
  switch (n.type) {
    case "text":
      return `<div${attrs}>${n.text ?? ""}</div>`;
    case "image": {
      const src = n.src ? opts.src ? opts.src(n.src) : n.src : "";
      return `<img${attrs} src="${escAttr4(src)}" alt="${escAttr4(n.name)}">`;
    }
    case "video": {
      const url = (s) => s ? opts.src ? opts.src(s) : s : "";
      if (opts.still) return n.poster ? `<img${attrs} src="${escAttr4(url(n.poster))}" alt="${escAttr4(n.name)}">` : `<div${attrs}></div>`;
      const v = videoSettings(n);
      return `<video${attrs} src="${escAttr4(url(n.src))}"${n.poster ? ` poster="${escAttr4(url(n.poster))}"` : ""}${v.autoplay ? " autoplay" : ""}${v.loop ? " loop" : ""}${v.muted ? " muted" : ""} playsinline preload="metadata"></video>`;
    }
    case "svg": {
      const inner = `display:block;width:100%;height:100%${n.style.overflow ? `;overflow:${n.style.overflow}` : ""}`;
      const pics = (s) => opts.src ? mapSvgImages(s, opts.src) : s;
      if (n.svg) return `<div${attrs}>${pics(n.svg).replace(/^<svg\b[^>]*>/i, (open) => mergeSvgOpenStyle(open, inner))}</div>`;
      const kids = (n.children ?? []).map((c) => nodeHtml(board, c, opts, depth + 1)).join("");
      return `<div${attrs}><svg xmlns="http://www.w3.org/2000/svg"${attrText(n.attrs)} style="${inner}">${n.defs ? `<defs>${pics(n.defs)}</defs>` : ""}${kids}</svg></div>`;
    }
    case "vector": {
      const tag = vectorTag(n.tag);
      const inner = tag === "g" ? (n.children ?? []).map((c) => nodeHtml(board, c, opts, depth + 1)).join("") : opts.src ? mapSvgImages(n.text ?? "", opts.src) : n.text ?? "";
      return `<${tag}${attrs}${attrText(opts.src ? svgImageAttrs(tag, n.attrs, opts.src) : n.attrs)}>${inner}</${tag}>`;
    }
    default:
      if (n.shader) return `<div${attrs}${shaderAttrs(n.shader, board.shaders, { code: opts.code })}>${shaderCanvas(n.shader)}${childrenHtml(board, n.children ?? [], opts, depth)}</div>`;
      return `<div${attrs}>${childrenHtml(board, n.children ?? [], opts, depth)}</div>`;
  }
}
var BOARD_CSS = "*,*::before,*::after{box-sizing:border-box}img,video{display:block}[data-mask-scope]{pointer-events:none}[data-mask-scope]>*>*{pointer-events:auto}";
var BOARD_TEXT = "font:16px/normal Inter,-apple-system,system-ui,sans-serif;color:#000;-webkit-font-smoothing:antialiased";
var VALID_TOKEN_NAME = /^--[A-Za-z0-9_-]+$/;
var VAR_REF_RE = /var\(\s*(--[A-Za-z0-9_-]+)(?=\s*[,)])/g;
function varNamesIn(s) {
  if (!s || !s.includes("var(")) return [];
  const out = [];
  for (const m of s.matchAll(VAR_REF_RE)) out.push(m[1]);
  return out;
}
function walkStrings(v, fn) {
  if (typeof v === "string") fn(v);
  else if (Array.isArray(v)) for (const item of v) walkStrings(item, fn);
  else if (v && typeof v === "object") for (const item of Object.values(v)) walkStrings(item, fn);
}
function nonStyleVarRefs(n) {
  const refs = [];
  const take = (s) => {
    if (s && s.includes("var(")) for (const name of varNamesIn(s)) refs.push(name);
  };
  take(n.text);
  take(n.svg);
  take(n.defs);
  for (const v of Object.values(n.attrs ?? {})) take(v);
  if (n.shape) walkStrings(n.shape, take);
  if (n.shader?.params) walkStrings(n.shader.params, take);
  if (n.effects) walkStrings(n.effects, take);
  return refs;
}
function collectTokensForNodes(board, ids) {
  const copiedSet = /* @__PURE__ */ new Set();
  for (const id of ids) for (const x of subtree(board, id)) copiedSet.add(x);
  if (!copiedSet.size) return [];
  const boardMap = new Map(board.tokens.map((t) => [t.name, t.value]));
  const boardOrder = new Map(board.tokens.map((t, i) => [t.name, i]));
  const found = /* @__PURE__ */ new Map();
  const chasedBoard = /* @__PURE__ */ new Set();
  const resolveBoard = (name) => {
    if (!boardMap.has(name)) return;
    if (!found.has(name)) found.set(name, { name, value: boardMap.get(name) });
    if (chasedBoard.has(name)) return;
    chasedBoard.add(name);
    for (const dep of varNamesIn(boardMap.get(name))) resolveBoard(dep);
  };
  const resolveFrom = (startId, name, stack) => {
    const stackKey = `${startId ?? ""}:${name}`;
    if (stack.has(stackKey)) return;
    stack.add(stackKey);
    let cur = startId;
    let guard = 0;
    while (cur && board.nodes[cur] && guard++ < 1e3) {
      const n = board.nodes[cur];
      const own = n.style[name];
      if (own !== void 0 && own !== "") {
        if (copiedSet.has(cur)) return;
        const val = String(own);
        if (!found.has(name)) found.set(name, { name, value: val, scoped: true });
        for (const dep of varNamesIn(val)) {
          resolveFrom(dep === name ? n.parent : cur, dep, stack);
        }
        return;
      }
      cur = n.parent;
    }
    resolveBoard(name);
  };
  for (const x of copiedSet) {
    const n = board.nodes[x];
    if (!n) continue;
    for (const [k, v] of Object.entries(n.style)) {
      if (!v || !v.includes("var(")) continue;
      for (const ref of varNamesIn(v)) resolveFrom(k === ref ? n.parent : x, ref, /* @__PURE__ */ new Set());
    }
    for (const ref of nonStyleVarRefs(n)) resolveFrom(x, ref, /* @__PURE__ */ new Set());
  }
  return [...found.values()].sort((a, b) => {
    const as = a.scoped ? 1 : 0;
    const bs = b.scoped ? 1 : 0;
    if (as !== bs) return as - bs;
    if (!a.scoped && !b.scoped) return (boardOrder.get(a.name) ?? 0) - (boardOrder.get(b.name) ?? 0);
    return 0;
  });
}
function tokensStyleTag(tokens) {
  const valid = tokens.filter((t) => VALID_TOKEN_NAME.test(t.name) && String(t.value ?? "").trim() !== "");
  if (!valid.length) return "";
  const css = valid.map((t) => `${t.name}:${String(t.value).trim()}`).join(";").replace(/<\/style/gi, "<\\/style");
  return `<style data-board-tokens>:root{${css}}</style>`;
}
function tokenCss(board) {
  return board.tokens.map((t) => `${t.name}:${t.value}`).join(";");
}
var fontKey = (f) => [f.family.toLowerCase(), f.weight ?? "", f.style ?? "", f.stretch ?? "", f.unicodeRange ?? ""].join("|");
var FONT_FORMAT = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };
function fontFaceCss(board, src) {
  const q = (v) => `"${v.replace(/["\\\n]/g, "")}"`;
  return (board.fonts ?? []).map((f) => {
    const ext = /\.(\w+)(?:[?#]|$)/.exec(f.src)?.[1]?.toLowerCase() ?? "";
    const format = FONT_FORMAT[ext] ? ` format("${FONT_FORMAT[ext]}")` : "";
    const parts = [`font-family:${q(f.family)}`, `src:url(${q(src(f.src))})${format}`, `font-display:block`];
    if (f.weight && /^[\d\s]+$|^(normal|bold)$/.test(f.weight)) parts.push(`font-weight:${f.weight}`);
    if (f.style && /^(normal|italic|oblique)/.test(f.style)) parts.push(`font-style:${f.style}`);
    if (f.stretch && /^(ultra|extra|semi)?-?(condensed|expanded)|normal|\d+%$/.test(f.stretch)) parts.push(`font-stretch:${f.stretch}`);
    if (f.unicodeRange && /^[U+0-9A-Fa-f?,\s-]+$/.test(f.unicodeRange)) parts.push(`unicode-range:${f.unicodeRange}`);
    return `@font-face{${parts.join(";")}}`;
  }).join("");
}
function wordFonts(text) {
  if (!text || !text.includes("<")) return [];
  const out = [];
  for (const m of text.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const s = parseStyle(decodeEntities(m[1] ?? m[2]));
    const family = familyOf(s);
    if (family || weightOf(s)) out.push({ family, weight: weightOf(s) });
  }
  if (/<(b|strong)\b/i.test(text)) for (const family of /* @__PURE__ */ new Set([void 0, ...out.map((x) => x.family)])) out.push({ family, weight: "700" });
  return out;
}
var EMPTY_TOKENS = [];
var fontRootCache = /* @__PURE__ */ new WeakMap();
function fontFamilies(board, ids) {
  const out = /* @__PURE__ */ new Map();
  if (!ids.length) return out;
  const tokens = board.tokens ?? EMPTY_TOKENS;
  let byTokens = fontRootCache.get(board.nodes);
  if (!byTokens) {
    byTokens = /* @__PURE__ */ new WeakMap();
    fontRootCache.set(board.nodes, byTokens);
  }
  let perRoot = byTokens.get(tokens);
  if (!perRoot) {
    perRoot = /* @__PURE__ */ new Map();
    byTokens.set(tokens, perRoot);
  }
  const resolve = (v) => v && v.includes("var(") ? resolveTokens(v, tokens).trim() || v : v;
  const computeOne = (rootId) => {
    const res = /* @__PURE__ */ new Map();
    const note = (family, weight) => {
      if (!family) return;
      const first = family.split(",")[0].trim().replace(/^["']|["']$/g, "");
      if (!first || GENERIC_FONTS.has(first.toLowerCase())) return;
      let set = res.get(first);
      if (!set) {
        set = /* @__PURE__ */ new Set();
        res.set(first, set);
      }
      if (weight && /^\d{3}$/.test(weight) && weight !== "400") set.add(weight);
    };
    const walk = (id, family, around) => {
      const n = board.nodes[id];
      if (!n) return;
      const f = resolve(familyOf(n.style)) ?? family;
      const weight = resolve(weightOf(n.style)) ?? around;
      if (n.type === "text") {
        note(f, weight);
        for (const w of wordFonts(n.text)) note(resolve(w.family) ?? f, resolve(w.weight) ?? weight);
      }
      if (n.type === "svg" && n.shape && n.svg) for (const m of n.svg.matchAll(/font-family="([^"]+)"/g)) note(m[1], void 0);
      const kids = n.children;
      if (kids) for (let i = 0; i < kids.length; i++) walk(kids[i], f, weight);
    };
    walk(rootId, "Inter");
    return res;
  };
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    let sub = perRoot.get(id);
    if (!sub) {
      sub = computeOne(id);
      perRoot.set(id, sub);
    }
    for (const [fam, weights] of sub) {
      let dest = out.get(fam);
      if (!dest) {
        dest = /* @__PURE__ */ new Set();
        out.set(fam, dest);
      }
      for (const w of weights) dest.add(w);
    }
  }
  return out;
}
var GENERIC_FONTS = /* @__PURE__ */ new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "ui-rounded",
  "-apple-system",
  "blinkmacsystemfont",
  "sf pro",
  "sf pro display",
  "sf pro text",
  "sf pro rounded",
  "sf mono",
  "new york",
  "helvetica",
  "helvetica neue",
  "arial",
  "menlo",
  "monaco",
  "courier",
  "courier new",
  "georgia",
  "times",
  "times new roman",
  "avenir",
  "avenir next",
  "futura",
  "gill sans",
  "optima",
  "palatino",
  "baskerville",
  "didot",
  "american typewriter",
  "inherit",
  "initial"
]);
function fontLinks(families, own = []) {
  const links = [];
  const carried = new Set(own.map((f) => f.family.toLowerCase()));
  for (const [family, weights] of families) {
    if (carried.has(family.toLowerCase())) continue;
    const name = encodeURIComponent(family).replace(/%20/g, "+");
    links.push(`https://fonts.googleapis.com/css2?family=${name}&display=block`);
    for (const w of weights) links.push(`https://fonts.googleapis.com/css2?family=${name}:wght@${w}&display=block`);
  }
  return links;
}
function rootOf(board, id) {
  let n = board.nodes[id];
  let guard = 0;
  while (n?.parent && guard++ < 1e3) n = board.nodes[n.parent];
  return n?.id ?? id;
}
function ancestors(board, id) {
  const out = [];
  let n = board.nodes[id];
  let guard = 0;
  while (n?.parent && guard++ < 1e3) {
    out.push(n.parent);
    n = board.nodes[n.parent];
  }
  return out;
}
function subtree(board, id) {
  const out = [];
  const walk = (x) => {
    if (!board.nodes[x]) return;
    out.push(x);
    for (const c of board.nodes[x].children ?? []) walk(c);
  };
  walk(id);
  return out;
}
function freeSpot(board, pageId, width, gap = 120) {
  const page = board.pages.find((p) => p.id === pageId);
  let right = -Infinity;
  let top = Infinity;
  for (const id of page?.children ?? []) {
    const s = board.nodes[id]?.style;
    if (!s) continue;
    const l = pxValue(s.left) ?? 0;
    const w = pxValue(s.width) ?? 400;
    right = Math.max(right, l + w);
    top = Math.min(top, pxValue(s.top) ?? 0);
  }
  void width;
  return Number.isFinite(right) ? { left: Math.round(right + gap), top: Math.round(top) } : { left: 0, top: 0 };
}
var OpError = class extends Error {
};
var misplaced = (n) => n.type === "vector" ? `${n.name} is part of a vector: it can only go inside a vector layer (or a group in one).` : `Only a vector's parts (shapes, paths, groups) go inside a vector layer; ${n.name} can go in a frame.`;
function applyOps(input, ops) {
  const board = {
    ...input,
    nodes: { ...input.nodes }
  };
  return applyOpsOnBoard(board, ops, true);
}
function applyOpsOnBoard(board, ops, copyAncestors) {
  let pagesCloned = false;
  let tokensCloned = false;
  let fontsCloned = false;
  let shadersCloned = false;
  const ensurePages = () => {
    if (!pagesCloned) {
      board.pages = board.pages.slice();
      pagesCloned = true;
    }
    return board.pages;
  };
  const ensureTokens = () => {
    if (!tokensCloned) {
      board.tokens = board.tokens.slice();
      tokensCloned = true;
    }
    return board.tokens;
  };
  const ensureFonts = () => {
    if (!fontsCloned) {
      board.fonts = (board.fonts ?? []).slice();
      fontsCloned = true;
    }
    return board.fonts;
  };
  const ensureShaders = () => {
    if (!shadersCloned && board.shaders) {
      board.shaders = board.shaders.slice();
      shadersCloned = true;
    }
  };
  const copied = /* @__PURE__ */ new Set();
  const mut = (id) => {
    const n = board.nodes[id];
    if (!n) throw new OpError(`There's no layer ${id}.`);
    if (!copied.has(id)) {
      board.nodes[id] = { ...n, style: { ...n.style }, ...n.children ? { children: n.children.slice() } : {}, ...n.attrs ? { attrs: { ...n.attrs } } : {} };
      copied.add(id);
    }
    return board.nodes[id];
  };
  const pageCopied = /* @__PURE__ */ new Set();
  const mutPage = (id) => {
    const pages = ensurePages();
    const i = pages.findIndex((p) => p.id === id);
    if (i < 0) throw new OpError(`There's no page ${id}.`);
    if (!pageCopied.has(id)) {
      pages[i] = { ...pages[i], children: pages[i].children.slice() };
      pageCopied.add(id);
    }
    return pages[i];
  };
  const pageFor = (id) => {
    const root = rootOf(board, id);
    const p = board.pages.find((x) => x.children.includes(root));
    if (!p) throw new OpError(`Layer ${id} isn't on a page.`);
    return p;
  };
  const listOf = (parent, page) => {
    if (parent) {
      const p = mut(parent);
      const holds = p.type === "frame" || p.type === "svg" && !p.svg || p.type === "vector" && p.tag === "g";
      if (!holds) throw new OpError(`Only frames hold layers; ${p.name} is ${p.type === "text" ? "text" : p.type === "image" ? "an image" : p.type === "svg" ? "a vector drawn as one piece (split it into its parts first)" : "a part of a vector"}.`);
      p.children ??= [];
      return p.children;
    }
    const pid = page ?? board.pages[0]?.id;
    if (!pid) throw new OpError("The board has no page.");
    return mutPage(pid).children;
  };
  const where = (id) => {
    const n = board.nodes[id];
    if (n.parent) return { parent: n.parent, index: (board.nodes[n.parent].children ?? []).indexOf(id) };
    const p = pageFor(id);
    return { parent: null, page: p.id, index: p.children.indexOf(id) };
  };
  const inverse = [];
  for (const op of ops) {
    const undo = [];
    switch (op.op) {
      case "add": {
        const list = listOf(op.parent, op.page);
        let at = op.index === void 0 || op.index < 0 || op.index > list.length ? list.length : op.index;
        const placed = /* @__PURE__ */ new Map();
        if (op.place && !op.parent) {
          const pid = op.page ?? board.pages[0]?.id;
          const roots = op.ids.map((id) => op.nodes[id]).filter(Boolean);
          const left0 = Math.min(...roots.map((n) => pxValue(n.style.left) ?? 0)), top0 = Math.min(...roots.map((n) => pxValue(n.style.top) ?? 0));
          const spot = pid ? freeSpot(board, pid, 0) : { left: left0, top: top0 };
          for (const n of roots) {
            placed.set(n.id, {
              ...n,
              style: { ...n.style, left: `${Math.round(spot.left + (pxValue(n.style.left) ?? 0) - left0)}px`, top: `${Math.round(spot.top + (pxValue(n.style.top) ?? 0) - top0)}px` }
            });
          }
        }
        for (const [id, n] of Object.entries(op.nodes)) {
          const now = placed.get(id) ?? n;
          const style = settleStyle(now.style ?? {});
          if (style !== now.style) placed.set(id, { ...now, style });
        }
        for (const [id, n] of Object.entries(op.nodes)) {
          if (board.nodes[id]) throw new OpError(`A layer ${id} is already on the board.`);
          board.nodes[id] = placed.get(id) ?? n;
        }
        const holder = op.parent ? board.nodes[op.parent] : null;
        for (const id of op.ids) {
          const n = board.nodes[id];
          if (!n) throw new OpError(`The layers to add don't include ${id}.`);
          if (board.nodes[id] !== (placed.get(id) ?? op.nodes[id])) throw new OpError(`Layer ${id} isn't one of the new layers.`);
          if (!canHold(holder, n)) throw new OpError(misplaced(n));
          board.nodes[id] = { ...n, parent: op.parent };
          list.splice(at++, 0, id);
        }
        undo.push({ op: "delete", ids: op.ids.slice(), ...op.sync ? { sync: true } : {} });
        break;
      }
      case "set": {
        const n = mut(op.id);
        const back = { op: "set", id: op.id };
        if (op.replaceStyle) {
          back.replaceStyle = { ...n.style };
          n.style = settleStyle({ ...op.replaceStyle });
        }
        if (op.style) {
          const shorthands = Object.keys(op.style).some((k) => SHORTHANDS[k] || SHORTHAND_OF[k]);
          const before = shorthands ? settleStyle({ ...n.style }) : n.style;
          const undone = {};
          for (const k of Object.keys(op.style)) undone[k] = before[k] ?? null;
          for (const [k, v] of Object.entries(op.style)) {
            if (v === null || v === void 0 || v === "") delete n.style[k];
            else setProperty(n.style, k, String(v));
          }
          if (shorthands) {
            n.style = settleStyle(n.style);
            for (const k of /* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(n.style)])) if (!(k in undone) && before[k] !== n.style[k]) undone[k] = before[k] ?? null;
          }
          const parts = (k) => SHORTHANDS[k]?.length ?? 0;
          if (!op.replaceStyle) back.style = shorthands ? Object.fromEntries(Object.entries(undone).sort(([a], [b]) => parts(b) - parts(a))) : undone;
        }
        if (op.attrs) {
          back.attrs = {};
          const a = { ...n.attrs ?? {} };
          for (const [k, v] of Object.entries(op.attrs)) {
            back.attrs[k] = a[k] ?? null;
            if (v === null || v === void 0) delete a[k];
            else a[k] = String(v);
          }
          n.attrs = a;
        }
        if (op.name !== void 0) {
          back.name = n.name;
          n.name = op.name.slice(0, 120) || n.name;
        }
        if (op.tag !== void 0 && op.tag !== null && n.type === "vector") {
          back.tag = n.tag ?? null;
          n.tag = vectorTag(op.tag);
        }
        if (op.shader && n.type !== "frame") throw new OpError(`Only frames take a shader fill; ${n.name} is ${n.type === "text" ? "text" : n.type === "image" ? "a picture" : n.type === "video" ? "a video" : "a vector"} (put it in a frame with the shader).`);
        for (const k of ["text", "src", "poster", "video", "svg", "defs", "shape", "hidden", "locked", "isComponent", "isComponentSet", "variantProps", "variantOrder", "instanceOf", "master", "overrides", "mask", "shader", "effects", "interactions"]) {
          if (op[k] === void 0) continue;
          const prevVal = n[k];
          back[k] = prevVal === void 0 ? null : k === "interactions" ? cloneInteractions(prevVal) ?? null : Array.isArray(prevVal) ? prevVal.slice() : k === "variantProps" ? { ...prevVal } : prevVal;
          if (k === "effects") {
            const cleaned = op.effects ? cleanEffects(op.effects, n.type) : void 0;
            if (!cleaned) delete n.effects;
            else n.effects = cleaned;
          } else if (k === "interactions") {
            const cleaned = op.interactions ? cleanInteractions(op.interactions) : void 0;
            if (!cleaned) delete n.interactions;
            else n.interactions = cleaned;
          } else if (k === "variantProps") {
            const cleaned = cleanVariantProps(op.variantProps);
            if (!cleaned) delete n.variantProps;
            else n.variantProps = cleaned;
          } else if (op[k] === null || op[k] === false || Array.isArray(op[k]) && !op[k].length) delete n[k];
          else n[k] = Array.isArray(op[k]) ? op[k].slice() : op[k];
        }
        if (op.sync) back.sync = true;
        undo.push(back);
        break;
      }
      case "delete": {
        const named = new Set(op.ids.filter((id) => board.nodes[id]));
        const tops = [...named].filter((id) => !ancestors(board, id).some((a) => named.has(a)));
        for (const id of tops) {
          const w = where(id);
          const ids = subtree(board, id);
          const nodes = {};
          for (const x of ids) nodes[x] = board.nodes[x];
          listOf(w.parent, w.page).splice(w.index, 1);
          for (const x of ids) {
            delete board.nodes[x];
            copied.delete(x);
          }
          undo.unshift({ op: "add", nodes, ids: [id], parent: w.parent, page: w.page, index: w.index, ...op.sync ? { sync: true } : {} });
        }
        break;
      }
      case "move": {
        const n = board.nodes[op.id];
        if (!n) throw new OpError(`There's no layer ${op.id}.`);
        if (op.parent && (op.parent === op.id || ancestors(board, op.parent).includes(op.id))) throw new OpError("A layer can't go inside itself.");
        if (!canHold(op.parent ? board.nodes[op.parent] : null, n)) throw new OpError(misplaced(n));
        const w = where(op.id);
        listOf(w.parent, w.page).splice(w.index, 1);
        const list = listOf(op.parent, op.parent ? void 0 : op.page ?? w.page);
        const at = op.index === void 0 || op.index < 0 || op.index > list.length ? list.length : op.index;
        list.splice(at, 0, op.id);
        mut(op.id).parent = op.parent;
        undo.push({ op: "move", id: op.id, parent: w.parent, page: w.page, index: w.index, ...op.sync ? { sync: true } : {} });
        break;
      }
      case "addPage": {
        const pages = ensurePages();
        if (pages.some((p) => p.id === op.page.id)) throw new OpError("That page is already there.");
        const at = op.index === void 0 ? pages.length : Math.max(0, Math.min(pages.length, op.index));
        pages.splice(at, 0, { ...op.page, children: [] });
        pageCopied.add(op.page.id);
        undo.push({ op: "deletePage", id: op.page.id });
        break;
      }
      case "setPage": {
        const p = mutPage(op.id);
        undo.push({ op: "setPage", id: op.id, name: p.name });
        p.name = op.name.slice(0, 80) || p.name;
        break;
      }
      case "deletePage": {
        const pages = ensurePages();
        if (pages.length <= 1) throw new OpError("A board keeps at least one page.");
        const i = pages.findIndex((p) => p.id === op.id);
        if (i < 0) throw new OpError(`There's no page ${op.id}.`);
        const page = pages[i];
        const nodes = {};
        for (const r of page.children) for (const x of subtree(board, r)) nodes[x] = board.nodes[x];
        for (const x of Object.keys(nodes)) delete board.nodes[x];
        pages.splice(i, 1);
        undo.push({ op: "addPage", page: { id: page.id, name: page.name, children: [] }, index: i });
        if (page.children.length) undo.push({ op: "add", nodes, ids: page.children.slice(), parent: null, page: page.id, index: 0 });
        break;
      }
      case "movePage": {
        const pages = ensurePages();
        const i = pages.findIndex((p2) => p2.id === op.id);
        if (i < 0) throw new OpError(`There's no page ${op.id}.`);
        const [p] = pages.splice(i, 1);
        pages.splice(Math.max(0, Math.min(pages.length, op.index)), 0, p);
        undo.push({ op: "movePage", id: op.id, index: i });
        break;
      }
      case "token": {
        const name = op.name.startsWith("--") ? op.name : `--${op.name}`;
        if (!/^--[A-Za-z0-9_-]+$/.test(name)) throw new OpError(`"${op.name}" can't be a token name: use letters, digits, - and _.`);
        const tokens = ensureTokens();
        const i = tokens.findIndex((t) => t.name === name);
        if (i >= 0) {
          const prev = tokens[i];
          undo.push({ op: "token", name, value: prev.value, index: i, libraryId: prev.libraryId ?? null });
        } else {
          undo.push({ op: "token", name, value: null });
        }
        if (op.value === null) {
          if (i >= 0) tokens.splice(i, 1);
        } else {
          const nextLib = op.libraryId === void 0 ? void 0 : op.libraryId || void 0;
          const nextTok = nextLib ? { name, value: op.value, libraryId: nextLib } : { name, value: op.value };
          if (i >= 0) tokens[i] = nextTok;
          else tokens.splice(op.index ?? tokens.length, 0, nextTok);
        }
        break;
      }
      case "font": {
        const f = op.font;
        if (!f?.family || !f.src) throw new OpError("A font needs a family and a file (src).");
        const fonts = ensureFonts();
        const same = (x) => fontKey(x) === fontKey(f);
        const i = fonts.findIndex(same);
        if (op.remove) {
          if (i >= 0) {
            undo.push({ op: "font", font: fonts[i] });
            fonts.splice(i, 1);
          }
        } else if (i < 0) {
          fonts.push({ ...f });
          undo.push({ op: "font", font: f, remove: true });
        }
        if (!fonts.length) delete board.fonts;
        break;
      }
      case "shaderPreset":
        ensureShaders();
        undo.push(...shaderPresetStep(board, op));
        break;
      case "libraryMeta": {
        undo.push({ op: "libraryMeta", meta: board.library ? { ...board.library } : null });
        if (op.meta) board.library = { ...op.meta };
        else delete board.library;
        break;
      }
      case "libraryLink": {
        const list = (board.libraries ?? []).slice();
        const i = list.findIndex((l) => l.id === op.id);
        undo.push({ op: "libraryLink", id: op.id, link: i >= 0 ? { ...list[i] } : null });
        if (!op.link) {
          if (i >= 0) list.splice(i, 1);
        } else if (i >= 0) {
          list[i] = { ...op.link, id: op.id };
        } else {
          list.push({ ...op.link, id: op.id });
        }
        if (list.length) board.libraries = list;
        else delete board.libraries;
        break;
      }
      case "libraryNodes": {
        const cur = { ...board.libraryNodes ?? {} };
        const revNodes = {};
        for (const [nid, val] of Object.entries(op.nodes ?? {})) {
          revNodes[nid] = cur[nid] ? structuredClone(cur[nid]) : null;
          if (val === null) delete cur[nid];
          else cur[nid] = { ...val, style: settleStyle(val.style ?? {}) };
        }
        undo.push({ op: "libraryNodes", nodes: revNodes });
        if (Object.keys(cur).length) board.libraryNodes = cur;
        else delete board.libraryNodes;
        break;
      }
      case "rename":
        undo.push({ op: "rename", name: board.name });
        board.name = op.name.slice(0, 120) || board.name;
        break;
      case "working": {
        const w = { ...board.working ?? {} };
        if (op.at === null) {
          if (op.ids) for (const id of op.ids) delete w[id];
          else for (const k of Object.keys(w)) delete w[k];
        } else for (const id of op.ids ?? []) w[id] = op.at;
        board.working = w;
        break;
      }
      case "agent": {
        const all = { ...board.agents ?? {} };
        const was = all[op.agent.key];
        const artboards = [.../* @__PURE__ */ new Set([...was?.artboards ?? [], ...op.artboards ?? []])];
        all[op.agent.key] = { ...was, ...op.agent, firstAt: was?.firstAt ?? op.at, lastAt: op.at, artboards };
        if (op.touch) all[op.agent.key].last = { at: op.at, ids: op.touch.ids.filter((id) => board.nodes[id]).slice(0, 40), doing: op.touch.doing };
        board.agents = all;
        break;
      }
      case "replace":
        undo.push({
          op: "replace",
          pages: board.pages.map((p) => ({ ...p, children: p.children.slice() })),
          nodes: { ...board.nodes },
          tokens: board.tokens.slice(),
          name: board.name,
          ...op.shaders ? { shaders: board.shaders?.slice() ?? [] } : {},
          ...op.fonts ? { fonts: board.fonts?.slice() ?? [] } : {},
          ...op.library !== void 0 ? { library: board.library ? { ...board.library } : null } : {},
          ...op.libraries !== void 0 ? { libraries: board.libraries?.map((l) => ({ ...l })) ?? [] } : {},
          ...op.libraryNodes !== void 0 ? { libraryNodes: { ...board.libraryNodes ?? {} } } : {}
        });
        if (!op.pages?.length) throw new OpError("A board keeps at least one page.");
        board.pages = op.pages.map((p) => ({ ...p, children: p.children.slice() }));
        board.nodes = { ...op.nodes };
        board.tokens = (op.tokens ?? []).slice();
        if (op.name) board.name = op.name;
        if (op.shaders) {
          if (op.shaders.length) board.shaders = op.shaders.slice();
          else delete board.shaders;
        }
        if (op.fonts) {
          if (op.fonts.length) board.fonts = op.fonts.slice();
          else delete board.fonts;
        }
        if (op.library !== void 0) {
          if (op.library) board.library = { ...op.library };
          else delete board.library;
        }
        if (op.libraries !== void 0) {
          if (op.libraries.length) board.libraries = op.libraries.map((l) => ({ ...l }));
          else delete board.libraries;
        }
        if (op.libraryNodes !== void 0) {
          if (Object.keys(op.libraryNodes).length) board.libraryNodes = { ...op.libraryNodes };
          else delete board.libraryNodes;
        }
        copied.clear();
        pageCopied.clear();
        pagesCloned = true;
        tokensCloned = true;
        fontsCloned = true;
        shadersCloned = true;
        for (const p of board.pages) pageCopied.add(p.id);
        break;
      default:
        throw new OpError(`Unknown step ${op.op}.`);
    }
    inverse.push(undo);
  }
  if (copyAncestors) {
    for (const id of [...copied]) {
      let p = board.nodes[id]?.parent;
      let guard = 0;
      while (p && board.nodes[p] && !copied.has(p) && guard++ < 1e3) {
        board.nodes[p] = { ...board.nodes[p] };
        copied.add(p);
        p = board.nodes[p].parent;
      }
    }
  }
  return { board, inverse: inverse.reverse().flat() };
}
function defNode(board, id) {
  if (!id) return void 0;
  return board.nodes[id] ?? board.libraryNodes?.[id];
}
function followingCopy(board, id, parent, rootAsInstance) {
  const nodes = {};
  const map = {};
  const copy = (x, p, top) => {
    const n = defNode(board, x);
    const nid = newId();
    map[x] = nid;
    const { isComponent: _c, isComponentSet: _cs, variantProps: _vp, variantOrder: _vo, instanceOf: _i, overrides: _o, ...rest } = n;
    nodes[nid] = { ...rest, id: nid, parent: p, style: { ...n.style }, master: x, ...top && rootAsInstance ? { instanceOf: rootAsInstance } : {}, ...n.children ? { children: [] } : {}, ...n.attrs ? { attrs: { ...n.attrs } } : {} };
    if (n.children) nodes[nid].children = n.children.filter((c) => defNode(board, c)).map((c) => copy(c, nid, false));
    return nid;
  };
  const root = copy(id, parent, true);
  for (const nd of Object.values(nodes)) {
    if (nd.interactions?.length) nd.interactions = remapInteractions(nd.interactions, map);
  }
  return { id: root, nodes, map };
}
var PLACEMENT = ["left", "top", "right", "bottom", "position", "inset", "margin", "marginTop", "marginRight", "marginBottom", "marginLeft", "alignSelf", "flexGrow", "flexShrink", "flexBasis", "flex", "order", "zIndex", "transform", "rotate", "translate", "gridColumn", "gridRow", "gridArea", "justifySelf"];
var FIELDS = ["text", "src", "poster", "video", "svg", "defs", "tag", "shape", "hidden", "name", "mask", "shader", "effects", "interactions"];
function componentDependsOn(board, compId, targetCompId) {
  if (compId === targetCompId) return true;
  const seen = /* @__PURE__ */ new Set([compId]);
  const stack = [compId];
  while (stack.length) {
    const cur = stack.pop();
    for (const x of subtree(board, cur)) {
      const inst = board.nodes[x]?.instanceOf;
      if (!inst) continue;
      if (inst === targetCompId) return true;
      if (!seen.has(inst)) {
        seen.add(inst);
        stack.push(inst);
      }
    }
  }
  return false;
}
var selfCopyMessage = (board, main) => `A copy of the component “${board.nodes[main]?.name ?? "?"}” can't go inside that component: it would hold a copy of itself.`;
var PLACEMENT_SET = new Set(PLACEMENT);
function cleanVariantProps(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k ?? "").trim().slice(0, 60);
    if (!key) continue;
    const val = String(v ?? "").trim().slice(0, 80);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : void 0;
}
function parseVariantName(name) {
  const out = {};
  for (const part of String(name ?? "").split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}
function formatVariantName(props, order) {
  const keys = [...(order ?? []).filter((k) => props[k] !== void 0), ...Object.keys(props).filter((k) => !(order ?? []).includes(k))];
  return keys.filter((k) => props[k] !== void 0 && props[k] !== "").map((k) => `${k}=${props[k]}`).join(", ");
}
function componentSetOf(board, id) {
  const n = defNode(board, id);
  if (!n) return void 0;
  if (n.isComponentSet) return n.id;
  if (n.isComponent && n.parent && defNode(board, n.parent)?.isComponentSet) return n.parent;
  return void 0;
}
function variantsOf(board, setId) {
  const s = defNode(board, setId);
  if (!s?.isComponentSet) return [];
  return (s.children ?? []).map((c) => defNode(board, c)).filter((c) => Boolean(c?.isComponent));
}
function defaultVariantOf(board, setId) {
  return variantsOf(board, setId)[0];
}
function variantPropsOf(board, variantId) {
  const n = defNode(board, variantId);
  if (!n) return {};
  if (n.variantProps && Object.keys(n.variantProps).length) return { ...n.variantProps };
  return parseVariantName(n.name);
}
function variantOrderOf(board, setId) {
  const s = defNode(board, setId);
  if (!s?.isComponentSet) return [];
  const order = [...s.variantOrder ?? []];
  for (const v of variantsOf(board, setId)) {
    for (const k of Object.keys(variantPropsOf(board, v.id))) if (!order.includes(k)) order.push(k);
  }
  return order.length ? order : ["Property 1"];
}
function findVariant(board, setId, desired, changedProp) {
  const vars = variantsOf(board, setId);
  if (!vars.length) return void 0;
  const order = variantOrderOf(board, setId);
  let best;
  let bestScore = -1;
  for (const v of vars) {
    const p = variantPropsOf(board, v.id);
    let exact = true;
    let score = 0;
    for (const k of order) {
      if (desired[k] === void 0) continue;
      if (p[k] === desired[k]) score += k === changedProp ? 1e3 : 1;
      else exact = false;
    }
    if (exact) return v;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best ?? vars[0];
}
function captureNodeOverrides(n) {
  if (!n.overrides?.length) return null;
  const style = {};
  const attrs = {};
  const fields = {};
  for (const k of n.overrides) {
    if (k.startsWith("style.")) style[k.slice(6)] = n.style[k.slice(6)];
    else if (k.startsWith("attrs.")) attrs[k.slice(6)] = n.attrs?.[k.slice(6)];
    else fields[k] = n[k];
  }
  return { overrides: n.overrides.slice(), style, attrs, fields };
}
function applySavedOverridesToNode(node, saved) {
  node.overrides = saved.overrides.slice();
  for (const [k, v] of Object.entries(saved.style)) {
    if (v === void 0) delete node.style[k];
    else node.style[k] = v;
  }
  if (Object.keys(saved.attrs).length) {
    node.attrs = { ...node.attrs ?? {} };
    for (const [k, v] of Object.entries(saved.attrs)) {
      if (v === void 0) delete node.attrs[k];
      else node.attrs[k] = v;
    }
  }
  for (const [k, v] of Object.entries(saved.fields)) {
    if (v === void 0) delete node[k];
    else node[k] = v;
  }
}
function swapVariantOps(board, instanceId, targetVariantId, opts) {
  const inst = board.nodes[instanceId];
  if (!inst?.instanceOf) throw new OpError(`${inst?.name ?? instanceId} isn't a copy of a component.`);
  const prevBoard = opts?.oldBoard ?? board;
  let targetId = targetVariantId;
  if (defNode(board, targetId)?.isComponentSet) {
    const def = defaultVariantOf(board, targetId);
    if (!def) throw new OpError(`${defNode(board, targetId)?.name ?? targetId} has no variants yet.`);
    targetId = def.id;
  }
  const target = defNode(board, targetId);
  if (!target?.isComponent) throw new OpError(`${target?.name ?? targetId} isn't a component.`);
  if (inst.instanceOf === targetId && !opts?.force) return [];
  for (const a of ancestors(board, instanceId)) {
    if (a === targetId || board.nodes[a]?.isComponent && componentDependsOn(board, targetId, a)) {
      throw new OpError(selfCopyMessage(board, targetId));
    }
  }
  const rootSaved = captureNodeOverrides(inst);
  const descOverrides = [];
  const oldOrdCount = /* @__PURE__ */ new Map();
  const walkOld = (id, prefix) => {
    const dn = board.nodes[id];
    if (!dn) return;
    const mName = dn.master && defNode(prevBoard, dn.master)?.name || dn.name;
    const p = prefix ? `${prefix}/${mName}` : mName;
    const ordKey = `${mName}\0${dn.type}`;
    const ord = oldOrdCount.get(ordKey) ?? 0;
    oldOrdCount.set(ordKey, ord + 1);
    const saved = captureNodeOverrides(dn);
    if (saved) descOverrides.push({ master: dn.master, path: p, name: mName, type: dn.type, ordinal: ord, saved, used: false });
    for (const cid of dn.children ?? []) walkOld(cid, p);
  };
  for (const cid of inst.children ?? []) walkOld(cid, "");
  const nextStyle = { ...target.style };
  for (const k of PLACEMENT) delete nextStyle[k];
  for (const k of PLACEMENT) if (inst.style[k] !== void 0) nextStyle[k] = inst.style[k];
  if (rootSaved) {
    for (const [k, v] of Object.entries(rootSaved.style)) {
      if (PLACEMENT.includes(k)) continue;
      if (v === void 0) delete nextStyle[k];
      else nextStyle[k] = v;
    }
  }
  const rootOverrideSet = new Set(rootSaved?.overrides ?? []);
  const rootSet = {
    op: "set",
    id: instanceId,
    replaceStyle: nextStyle,
    instanceOf: targetId,
    master: targetId,
    overrides: rootSaved?.overrides.length ? rootSaved.overrides : null,
    sync: true
  };
  if (target.attrs || inst.attrs) {
    const attrs = {};
    for (const k of /* @__PURE__ */ new Set([...Object.keys(inst.attrs ?? {}), ...Object.keys(target.attrs ?? {})])) {
      if (rootOverrideSet.has(`attrs.${k}`)) continue;
      attrs[k] = target.attrs?.[k] ?? null;
    }
    if (Object.keys(attrs).length) rootSet.attrs = attrs;
  }
  const oldSet = componentSetOf(prevBoard, inst.instanceOf);
  const newSet = componentSetOf(board, targetId);
  for (const f of FIELDS) {
    if (rootOverrideSet.has(f)) continue;
    if (f === "name") {
      const oldDefaultName = oldSet && defNode(prevBoard, oldSet)?.name || defNode(prevBoard, inst.instanceOf)?.name;
      const newDefaultName = newSet && defNode(board, newSet)?.name || target.name;
      if (inst.name === oldDefaultName && newDefaultName && newDefaultName !== inst.name) rootSet.name = newDefaultName;
      continue;
    }
    const tv = target[f];
    const iv = inst[f];
    if (JSON.stringify(tv ?? null) !== JSON.stringify(iv ?? null)) {
      rootSet[f] = tv ?? null;
    }
  }
  const ops = [rootSet];
  if (inst.children?.length) ops.push({ op: "delete", ids: inst.children.slice(), sync: true });
  const newOrdCount = /* @__PURE__ */ new Map();
  const matchOverride = (master, p, mName, type, ord) => {
    if (master) {
      const byMaster = descOverrides.find((o) => !o.used && o.master === master && o.type === type);
      if (byMaster) return byMaster.used = true, byMaster;
    }
    const exact = descOverrides.find((o) => !o.used && o.path === p && o.type === type);
    if (exact) return exact.used = true, exact;
    const byOrd = descOverrides.find((o) => !o.used && o.name === mName && o.type === type && o.ordinal === ord);
    if (byOrd) return byOrd.used = true, byOrd;
    const byName = descOverrides.find((o) => !o.used && o.name === mName && o.type === type);
    if (byName) return byName.used = true, byName;
    return void 0;
  };
  const swapMap = { [targetId]: instanceId };
  const addedTrees = [];
  for (const mc of target.children ?? []) {
    if (!defNode(board, mc)) continue;
    const t = followingCopy(board, mc, instanceId);
    for (const dn of Object.values(t.nodes)) {
      if (dn.master) swapMap[dn.master] = dn.id;
    }
    const walkNew = (nid, prefix) => {
      const dn = t.nodes[nid];
      if (!dn) return;
      const mName = dn.master && defNode(board, dn.master)?.name || dn.name;
      const p = prefix ? `${prefix}/${mName}` : mName;
      const ordKey = `${mName}\0${dn.type}`;
      const ord = newOrdCount.get(ordKey) ?? 0;
      newOrdCount.set(ordKey, ord + 1);
      const hit = matchOverride(dn.master, p, mName, dn.type, ord);
      if (hit) applySavedOverridesToNode(dn, hit.saved);
      for (const cid of dn.children ?? []) walkNew(cid, p);
    };
    walkNew(t.id, "");
    addedTrees.push(t);
  }
  if (rootSet.interactions?.length) {
    rootSet.interactions = remapInteractions(rootSet.interactions, swapMap) ?? null;
  }
  for (const t of addedTrees) {
    for (const dn of Object.values(t.nodes)) {
      if (dn.interactions?.length && !dn.overrides?.includes("interactions")) {
        dn.interactions = remapInteractions(dn.interactions, swapMap);
      }
    }
    ops.push({ op: "add", nodes: t.nodes, ids: [t.id], parent: instanceId, sync: true });
  }
  return ops;
}
function maskActive(board, id) {
  const n = board.nodes[id];
  if (!n?.mask || n.hidden || !n.parent) return false;
  return board.nodes[n.parent]?.type === "frame";
}
function maskRuns(board, ids) {
  const runs = [{ ids: [] }];
  for (const id of ids) {
    const n = board.nodes[id];
    if (!n) continue;
    if (n.mask) runs.push({ mask: id, ids: [] });
    else runs[runs.length - 1].ids.push(id);
  }
  return runs;
}
function childrenHtml(board, kids, opts, depth) {
  const draw = (c) => nodeHtml(board, c, opts, depth + 1);
  if (!kids.some((c) => board.nodes[c]?.mask)) return kids.map(draw).join("");
  return maskRuns(board, kids).map((r) => {
    const inner = r.ids.map(draw).join("");
    if (!r.mask) return inner;
    const css = maskActive(board, r.mask) && inner ? maskCss(board, r.mask, { src: opts.src }) : null;
    const m = draw(r.mask);
    if (!css) return m + inner;
    return `${m}<div data-mask-scope${opts.ids ? `="${r.mask}"` : ""} style="${escAttr4(styleText(css.scope))}"><div style="${escAttr4(styleText(css.box))}">${inner}</div></div>`;
  }).join("");
}
function splitList(v) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of v) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function splitWords(v) {
  const out = [];
  let depth = 0;
  let cur = "";
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  };
  for (const ch of v) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /\s/.test(ch)) push();
    else if (depth === 0 && ch === "/") {
      push();
      out.push("/");
    } else cur += ch;
  }
  push();
  return out;
}
function closing(s, i) {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "(") d++;
    else if (s[j] === ")" && --d === 0) return j;
  }
  return s.length - 1;
}
var IMAGE_FN = /(?:url|(?:repeating-)?(?:linear|radial|conic)-gradient|-webkit-(?:linear|radial)-gradient|image-set|-webkit-image-set|cross-fade)\(/i;
var REPEATS = /* @__PURE__ */ new Set(["repeat", "no-repeat", "repeat-x", "repeat-y", "space", "round"]);
var COLORISH = /^(#|rgba?\(|hsla?\(|hwb\(|lab\(|lch\(|oklab\(|oklch\(|color\(|color-mix\(|var\(|transparent$|currentcolor$|[a-z]+$)/i;
var POSITION_WORDS = /* @__PURE__ */ new Set(["left", "right", "top", "bottom", "center"]);
function fillsOfStyle(s) {
  const at = (list, i, d) => list.length ? list[i % list.length] : d;
  const sizes = splitList(s.backgroundSize ?? "");
  const positions = splitList(s.backgroundPosition ?? "");
  const repeats = splitList(s.backgroundRepeat ?? "");
  let color = s.backgroundColor;
  const fills = [];
  if (s.backgroundImage) {
    splitList(s.backgroundImage).forEach((image, i) => {
      if (image !== "none") fills.push({ image, size: at(sizes, i, "auto"), position: at(positions, i, "0% 0%"), repeat: at(repeats, i, "repeat") });
    });
  } else if (s.background) {
    const layers = splitList(s.background);
    layers.forEach((layer, i) => {
      const m = IMAGE_FN.exec(layer);
      let image = "";
      let rest = layer;
      if (m) {
        const end = closing(layer, m.index + m[0].length - 1);
        image = layer.slice(m.index, end + 1);
        rest = `${layer.slice(0, m.index)} ${layer.slice(end + 1)}`;
      }
      const pos = [];
      const size = [];
      const rep = [];
      let inSize = false;
      for (const w of splitWords(rest)) {
        if (w === "/") inSize = true;
        else if (REPEATS.has(w)) rep.push(w);
        else if (/^(scroll|fixed|local|border-box|padding-box|content-box|text|none)$/i.test(w)) continue;
        else if (i === layers.length - 1 && !POSITION_WORDS.has(w) && !/^-?[\d.]/.test(w) && COLORISH.test(w)) color ??= w;
        else (inSize ? size : pos).push(w);
      }
      if (image) fills.push({ image, size: size.join(" ") || "auto", position: pos.join(" ") || "0% 0%", repeat: rep.join(" ") || "repeat" });
    });
  }
  return { fills, color: color && color !== "transparent" ? color : void 0 };
}
var RADIUS_LONGHANDS = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"];
function cornersOf(s) {
  const four = (list) => {
    const [a = "0", b = a, c = a, d = b] = list;
    return [a, b, c, d];
  };
  const short = splitWords(s.borderRadius ?? "");
  const slash = short.indexOf("/");
  const h = four(slash < 0 ? short : short.slice(0, slash));
  const v = slash < 0 ? h.slice() : four(short.slice(slash + 1));
  RADIUS_LONGHANDS.forEach((k, i) => {
    const w = splitWords(s[k] ?? "");
    if (!w.length) return;
    h[i] = w[0];
    v[i] = w[1] ?? w[0];
  });
  const zero = (x) => /^0(px|%|em|rem)?$/.test(x.trim());
  if ([...h, ...v].every(zero)) return void 0;
  const say = (list) => list.every((x) => x === list[0]) ? list[0] : list.join(" ");
  return say(h) === say(v) ? say(h) : `${say(h)} / ${say(v)}`;
}
var tokenMapCache = /* @__PURE__ */ new WeakMap();
function tokenMapFor(tokens) {
  let m = tokenMapCache.get(tokens);
  if (!m) {
    m = /* @__PURE__ */ new Map();
    for (let i = 0; i < tokens.length; i++) m.set(tokens[i].name, tokens[i].value);
    tokenMapCache.set(tokens, m);
  }
  return m;
}
function resolveTokens(value, tokens) {
  if (!value.includes("var(")) return value;
  const map = tokenMapFor(tokens);
  const once = (s) => {
    let out2 = "";
    let i = 0;
    for (; ; ) {
      const at = s.indexOf("var(", i);
      if (at < 0) return out2 + s.slice(i);
      const end = closing(s, at + 3);
      const inner = s.slice(at + 4, end);
      const name = (splitList(inner)[0] ?? "").trim();
      const fallback = inner.includes(",") ? inner.slice(inner.indexOf(",") + 1).trim() : "";
      out2 += s.slice(i, at) + (map.get(name) ?? fallback);
      i = end + 1;
    }
  };
  let out = value;
  for (let k = 0; k < 8 && out.includes("var("); k++) out = once(out);
  return out;
}
function svgDataUrl(svg) {
  return `data:image/svg+xml,${svg.replace(/[^\x20-\x7e]|[%#"'<>(){}|\\^`[\]]/gu, (c) => c.length === 1 && c.charCodeAt(0) < 128 ? `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}` : encodeURIComponent(c))}`;
}
var cssUrl = (u) => `url("${u.replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")`;
var NO_SIZE = /^(auto|fit-content|max-content|min-content|stretch|-webkit-fill-available)?$/;
var FITS = { fill: "100% 100%", cover: "cover", contain: "contain", none: "auto", "scale-down": "contain" };
var TEXT_INHERITED = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariant", "lineHeight", "letterSpacing", "wordSpacing", "color", "textAlign", "textTransform", "textIndent", "whiteSpace", "wordBreak", "overflowWrap", "direction", "fontFeatureSettings", "fontVariationSettings", "webkitFontSmoothing", "textRendering", "hyphens", "tabSize"];
var MASK_PLACEMENT = /^(position|left|top|right|bottom|inset|width|height|(min|max)(Width|Height)|margin\w*|transform|rotate|translate|scale|opacity|zIndex|flex|flexGrow|flexShrink|flexBasis|alignSelf|justifySelf|placeSelf|order|grid(Area|Row|Column)\w*|mixBlendMode|visibility|display)$/;
var MASK_FONTS = /* @__PURE__ */ new Map();
var maskFontListeners = /* @__PURE__ */ new Set();
var familyNames = (list) => (list ?? "").split(",").map((f) => f.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
var familyOf = (s) => s?.fontFamily ?? (s?.font ? /(?:^|\s)(?:[\d.]+(?:px|pt|r?em|%|v[wh]|ex|ch|cm|mm|in|pc|q)|(?:xx?-|x?x?-)?(?:small|large)|medium|smaller|larger)(?:\s*\/\s*\S+)?\s+(.+)$/i.exec(s.font)?.[1] : void 0);
var weightOf = (s) => {
  const w = s?.fontWeight ?? (familyOf(s) && s?.font && !s.fontFamily ? /(?:^|\s)(bold|[1-9]00)\s/i.exec(s.font)?.[1] ?? "400" : void 0);
  return w === "bold" ? "700" : w === "normal" ? "400" : w;
};
function xhtml(nodes) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return nodes.map((c) => {
    if (typeof c === "string") return esc(c);
    if (c.tag === "br" || c.tag === "wbr") return `<${c.tag}/>`;
    const attrs = Object.entries(c.attrs).filter(([k, v]) => ATTR_NAME.test(k) && safeAttr(k, v)).map(([k, v]) => ` ${k}="${escAttr4(v).replace(/>/g, "&gt;")}"`).join("");
    return `<${c.tag}${attrs}>${xhtml(c.children)}</${c.tag}>`;
  }).join("");
}
function textMaskSvg(board, id, type) {
  const n = board.nodes[id];
  const style = {};
  const put = (from, keep = () => true) => {
    for (const [k, v] of Object.entries(from))
      if (keep(k)) {
        delete style[k];
        style[k] = v;
      }
  };
  put({ margin: "0", fontFamily: "Inter, system-ui, sans-serif", fontSize: "16px", color: "#000" });
  const up = {};
  for (const a of ancestors(board, id)) {
    const s = board.nodes[a]?.style ?? {};
    if (s.font && !["font", "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight"].some((k) => up[k] !== void 0)) up.font = s.font;
    for (const k of TEXT_INHERITED) if (s[k] !== void 0 && up[k] === void 0) up[k] = s[k];
  }
  put(up);
  put(n.style, (k) => !MASK_PLACEMENT.test(k));
  const width = n.style.width && !NO_SIZE.test(n.style.width.trim());
  const height = n.style.height && !NO_SIZE.test(n.style.height.trim());
  put({ boxSizing: "border-box", width: width ? "100%" : "max-content", maxWidth: "100%", ...height ? { height: "100%" } : {} });
  if (type === "vector") put({ color: "#000", webkitTextFillColor: "#000", background: "none", backgroundImage: "none", textShadow: "none", filter: "none" });
  for (const [k, v] of Object.entries(style)) style[k] = resolveTokens(v, board.tokens);
  for (const k of ["fontFamily", "font"]) if (style[k]) style[k] = style[k].replace(/-apple-system|BlinkMacSystemFont/gi, "system-ui");
  const families = new Set(familyNames(familyOf(n.style) ? resolveTokens(familyOf(n.style), board.tokens) : style.fontFamily).map((f) => f.toLowerCase()));
  for (const w of wordFonts(n.text)) for (const f of familyNames(resolveTokens(w.family ?? "", board.tokens))) families.add(f.toLowerCase());
  const faces = [...families].map((f) => MASK_FONTS.get(f) ?? "").join("");
  const words = xhtml(parseHtml(resolveTokens(n.text ?? "", board.tokens)).children);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${faces ? `<style>${faces}</style>` : ""}<foreignObject x="0" y="0" width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="${escAttr4(styleText(style))}">${words}</div></foreignObject></svg>`;
}
function vectorMaskSvg(board, id, type) {
  const n = board.nodes[id];
  const markup = resolveTokens(svgMarkup(board, id), board.tokens).trim();
  let color = n.style.color;
  for (const a of ancestors(board, id)) color ??= board.nodes[a]?.style.color;
  const open = /^<svg\b[^>]*>/i.exec(markup);
  if (!open) return "";
  let head = open[0].replace(/\s(width|height)="[^"]*"/gi, "").replace(/^<svg\b/i, '<svg width="100%" height="100%"');
  if (!/\sxmlns=/.test(head)) head = head.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (color) head = mergeSvgOpenStyle(head, `color:${escAttr4(resolveTokens(color, board.tokens))}`);
  let body = markup.slice(open[0].length).replace(/<\/svg>\s*$/i, "");
  if (type === "vector") body = `<defs><filter id="bd-solid" x="-50%" y="-50%" width="200%" height="200%"><feComponentTransfer><feFuncA type="linear" slope="255"/></feComponentTransfer></filter></defs><g filter="url(#bd-solid)">${body}</g>`;
  return `${head}${body}</svg>`;
}
function maskCss(board, id, opts = {}) {
  const n = board.nodes[id];
  if (!n?.mask) return null;
  const type = n.mask;
  const s = n.style;
  const [it, ir = it, ib = it, il = ir] = splitWords(s.inset ?? "");
  const given = (v) => v === void 0 || NO_SIZE.test(v.trim()) ? void 0 : v.trim();
  const L = given(s.left ?? il);
  const T = given(s.top ?? it);
  const R = given(s.right ?? ir);
  const Bm = given(s.bottom ?? ib);
  const W = given(s.width);
  const H = given(s.height);
  const scope = { position: "absolute", inset: "0" };
  const box = {};
  const inCalc = (v) => /^[+-]?(0+\.?0*|\.0+)$/.test(v.trim()) ? "0px" : v;
  if (L !== void 0) {
    box.marginLeft = L;
    if (W) box.width = W;
    else if (R !== void 0) box.width = `calc(100% - ${inCalc(L)} - ${inCalc(R)})`;
  } else if (R !== void 0) {
    if (W) Object.assign(box, { marginLeft: `calc(100% - ${inCalc(R)} - ${inCalc(W)})`, width: W });
    else box.marginRight = R;
  } else if (W) box.width = W;
  if (T !== void 0 && !T.includes("%")) {
    Object.assign(box, {
      marginTop: T,
      height: H ?? (Bm !== void 0 ? `calc(100% - ${inCalc(T)} - ${inCalc(Bm)})` : `calc(100% - ${inCalc(T)})`)
    });
  } else if (T !== void 0) {
    Object.assign(scope, { display: "grid", gridTemplateRows: Bm !== void 0 && !H ? `${T} 1fr ${Bm}` : `${T} ${H ?? "1fr"}` });
    box.gridRow = "2";
  } else if (Bm !== void 0) {
    Object.assign(scope, { display: "flex", flexDirection: "column", justifyContent: "flex-end" });
    Object.assign(box, { flex: "none", marginBottom: Bm, height: H ?? "auto" });
  } else box.height = H ?? "100%";
  const layers = [];
  const whole = (image) => ({ image, size: "100% 100%", position: "0% 0%", repeat: "no-repeat", composite: "add" });
  const NOTHING = "linear-gradient(transparent, transparent)";
  const corners = n.type === "frame" || n.type === "image" || n.type === "video" || n.type === "svg" ? cornersOf(s) : void 0;
  let clip = corners ? `inset(0 round ${corners})` : void 0;
  const map = (v) => opts.src && v.includes("url(") ? mapCssUrls(v, opts.src) : v;
  if (type === "vector" && n.type !== "svg" && n.type !== "text") {
    clip ??= "inset(0)";
  } else if (n.type === "frame") {
    const { fills, color } = fillsOfStyle(s);
    for (const f of fills) layers.push({ ...f, image: map(f.image), composite: "add" });
    if (color) layers.push(whole(`linear-gradient(${color}, ${color})`));
    if (!layers.length) layers.push(whole(NOTHING));
  } else if (n.type === "image" || n.type === "video") {
    const src = n.type === "video" ? n.poster : n.src;
    layers.push(src ? { image: cssUrl(opts.src ? opts.src(src) : src), size: FITS[s.objectFit ?? "fill"] ?? "100% 100%", position: s.objectPosition ?? "50% 50%", repeat: "no-repeat", composite: "add" } : whole(NOTHING));
  } else if (n.type === "svg") {
    const svg = vectorMaskSvg(board, id, type);
    layers.push(whole(svg ? cssUrl(svgDataUrl(svg)) : NOTHING));
  } else if (n.type === "text") {
    layers.push(whole(cssUrl(svgDataUrl(textMaskSvg(board, id, type)))));
  } else layers.push(whole(NOTHING));
  const op = s.opacity?.trim();
  if (layers.length && type !== "vector" && op && op !== "1" && op !== "100%") {
    const c = `rgb(255 255 255 / ${op})`;
    layers.unshift({ ...whole(`linear-gradient(${c}, ${c})`), composite: "intersect" });
  }
  if (layers.length) {
    const list = (k) => layers.map((l) => l[k]).join(", ");
    const mode = type === "luminance" ? "luminance" : "alpha";
    Object.assign(box, {
      webkitMaskImage: list("image"),
      webkitMaskSize: list("size"),
      webkitMaskPosition: list("position"),
      webkitMaskRepeat: list("repeat"),
      webkitMaskComposite: layers.map((l) => l.composite === "intersect" ? "source-in" : "source-over").join(", "),
      maskImage: list("image"),
      maskSize: list("size"),
      maskPosition: list("position"),
      maskRepeat: list("repeat"),
      maskMode: layers.map(() => mode).join(", "),
      maskComposite: list("composite")
    });
  }
  if (clip) Object.assign(box, { webkitClipPath: clip, clipPath: clip });
  return { scope, box };
}
var FACE_RE = /@font-face\s*{[^}]*}/g;
var GOOGLE_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
var loadingFonts = /* @__PURE__ */ new Map();
function coversAny(face, chars) {
  const m = /unicode-range:\s*([^;}]+)/i.exec(face);
  if (!m) return true;
  return m[1].split(",").some((r) => {
    const [a, b] = r.trim().replace(/^U\+/i, "").split("-");
    const lo = parseInt(a.replace(/\?/g, "0"), 16);
    const hi = b ? parseInt(b, 16) : parseInt(a.replace(/\?/g, "F"), 16);
    return [...chars].some((c) => c >= lo && c <= hi);
  });
}
async function loadMaskFonts(board, fetcher = globalThis.fetch, opts = {}) {
  const want = /* @__PURE__ */ new Map();
  for (const n of Object.values(board.nodes)) {
    if (n.type !== "text" || !n.mask || !n.parent) continue;
    let family = familyOf(n.style);
    let weight = n.style.fontWeight ?? (n.style.font ? /\b(bold|[1-9]00)\b/i.exec(n.style.font)?.[1] : void 0);
    for (const a of ancestors(board, n.id)) {
      family ??= familyOf(board.nodes[a]?.style);
      weight ??= board.nodes[a]?.style.fontWeight;
    }
    const words = plainText(n.text);
    const names = [...familyNames(resolveTokens(family ?? "Inter", board.tokens)), ...wordFonts(n.text).flatMap((w) => familyNames(resolveTokens(w.family ?? "", board.tokens)))];
    for (const name of names) {
      if (GENERIC_FONTS.has(name.toLowerCase()) || name.startsWith("-") || MASK_FONTS.has(name.toLowerCase())) continue;
      const w = want.get(name) ?? { weights: /* @__PURE__ */ new Set(["400"]), chars: /* @__PURE__ */ new Set() };
      const fw = resolveTokens(weight ?? "400", board.tokens).trim();
      w.weights.add(fw === "bold" ? "700" : /^\d{3}$/.test(fw) ? fw : "400");
      for (const m of (n.text ?? "").matchAll(/font-weight:\s*(\d{3}|bold)/gi)) w.weights.add(m[1] === "bold" ? "700" : m[1]);
      if (/<(b|strong)\b/i.test(n.text ?? "")) w.weights.add("700");
      for (const ch of words) w.chars.add(ch.codePointAt(0));
      want.set(name, w);
    }
  }
  if (!want.size || typeof fetcher !== "function") return false;
  let added = false;
  const b64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  };
  await Promise.all(
    [...want].map(([name, w]) => {
      const key = name.toLowerCase();
      const known = loadingFonts.get(key);
      if (known) return known;
      const job = (async () => {
        try {
          const weights = [...w.weights].sort();
          const fam = encodeURIComponent(name).replace(/%20/g, "+");
          const fetchOpts = opts.node ? { headers: { "User-Agent": GOOGLE_UA } } : void 0;
          let res = await fetcher(`https://fonts.googleapis.com/css2?family=${fam}:ital,wght@${[0, 1].flatMap((i) => weights.map((x) => `${i},${x}`)).join(";")}&display=block`, fetchOpts);
          if (!res.ok && res.status === 400) res = await fetcher(`https://fonts.googleapis.com/css2?family=${fam}:wght@${weights.join(";")}&display=block`, fetchOpts);
          if (!res.ok) return;
          const css = await res.text();
          const faces = (css.match(FACE_RE) ?? []).filter((f) => coversAny(f, w.chars.size ? w.chars : /* @__PURE__ */ new Set([65])));
          const out = [];
          for (const face of faces) {
            const src = /url\(\s*(['"]?)(https:[^'")]+)\1\s*\)(?:\s*format\(\s*['"]?([\w-]+)['"]?\s*\))?/i.exec(face);
            if (!src) continue;
            const file = await fetcher(src[2]);
            if (!file.ok) continue;
            const format = src[3] ?? (/\.woff2(\?|$)/.test(src[2]) ? "woff2" : /\.woff(\?|$)/.test(src[2]) ? "woff" : "truetype");
            const mime = format === "woff2" ? "font/woff2" : format === "woff" ? "font/woff" : "font/ttf";
            out.push(face.replace(/src:[^;}]+/i, `src:url(data:${mime};base64,${b64(await file.arrayBuffer())}) format("${format}")`));
          }
          if (out.length) {
            MASK_FONTS.set(key, out.join(""));
            added = true;
          }
        } catch {
        }
      })();
      loadingFonts.set(key, job);
      return job;
    })
  );
  if (added) for (const fn of maskFontListeners) fn();
  return added;
}
function shaderPresetStep(board, op) {
  const name = shaderPresetName(op.name);
  if (!name || name === CUSTOM_SHADER) throw new OpError(`"${op.name}" can't be a shader preset's name: use letters, digits and -.`);
  const list = (board.shaders ?? []).slice();
  const i = list.findIndex((s) => s.name === name);
  if (op.code !== null && i < 0 && presetOf(name)) throw new OpError(`"${name}" is one of the built-in shader presets: give yours another name.`);
  const undo = [i >= 0 ? { op: "shaderPreset", name, code: list[i].code, index: i, libraryId: list[i].libraryId ?? null } : { op: "shaderPreset", name, code: null }];
  if (op.code === null) {
    if (i >= 0) list.splice(i, 1);
  } else {
    const code = cleanShaderCode(op.code);
    if (!code.trim()) throw new OpError("A shader preset needs its code.");
    const nextLib = op.libraryId === void 0 ? void 0 : op.libraryId || void 0;
    const entry = nextLib ? { name, code, libraryId: nextLib } : { name, code };
    if (i >= 0) list[i] = entry;
    else list.splice(Math.max(0, Math.min(list.length, op.index ?? list.length)), 0, entry);
  }
  if (list.length) board.shaders = list;
  else delete board.shaders;
  return undo;
}
export {
  BOARD_CSS,
  BOARD_TEXT,
  applyOps,
  cleanInteractions,
  collectTokensForNodes,
  componentSetOf,
  findVariant,
  fontFaceCss,
  fontFamilies,
  fontLinks,
  isSafeInteractionUrl,
  loadMaskFonts,
  nodeHtml,
  reverseTransition,
  swapVariantOps,
  tokenCss,
  tokensStyleTag,
  variantPropsOf
};
