// AI image generation (OpenAI GPT Image + Google Gemini Nano Banana) through the Glassine API.
// Can place a new image layer on the board, replace an existing image layer, edit a layer with a
// reference image, or fill a frame's image background.
import { useEffect, useRef, useState } from "preact/hooks";
import { instanceRootOf, newId } from "./board-core.js";
import { B, commit, newBoard, node, select } from "./board-state.js";
import { canvasEl, placeNew, srcUrl, toWorld, worldBox } from "./board-canvas.js";
import { Dropdown, Seg, Switch, html } from "./controls.js";
import { Icon } from "./icons.js";
import { S, api, fail, set, toast, touch, useStore } from "./store.js";

const FALLBACK = {
  providers: {
    openai: {
      available: false,
      label: "GPT Image",
      vendor: "OpenAI",
      defaultModel: "gpt-image-2",
      models: [
        { id: "gpt-image-2", label: "GPT Image 2", hint: "Balanced quality and typography" },
        { id: "gpt-image-2.6-flare", label: "GPT Image 2.6 Flare", hint: "Fast iteration" },
        { id: "gpt-image-2.6-sunburst", label: "GPT Image 2.6 Sunburst", hint: "Highest detail" },
        { id: "gpt-image-1.5", label: "GPT Image 1.5", hint: "Classic GPT Image" },
      ],
      supportsTransparent: true,
    },
    gemini: {
      available: false,
      label: "Nano Banana",
      vendor: "Google Gemini",
      defaultModel: "gemini-3.1-flash-image",
      models: [
        { id: "gemini-3.1-flash-image", label: "Nano Banana 2", hint: "Fast, crisp 2K output" },
        { id: "gemini-3-pro-image", label: "Nano Banana Pro", hint: "Best detail and text" },
        { id: "gemini-2.5-flash-image", label: "Nano Banana", hint: "Classic Flash Image" },
      ],
      supportsTransparent: false,
    },
  },
  aspects: ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"],
};

const ASPECT_RATIO = {
  "1:1": [1, 1],
  "4:3": [4, 3],
  "3:2": [3, 2],
  "16:9": [16, 9],
  "3:4": [3, 4],
  "2:3": [2, 3],
  "9:16": [9, 16],
};

const QUALITY_OPTS = [
  { value: "fast", label: "Fast" },
  { value: "balanced", label: "Normal" },
  { value: "best", label: "Best" },
];

function aspectForBox(box) {
  if (!box || !box.width || !box.height) return "1:1";
  const r = box.width / box.height;
  return Object.entries(ASPECT_RATIO).reduce((best, [k, [w, h]]) => {
    const [bw, bh] = ASPECT_RATIO[best];
    return Math.abs(Math.log(w / h / r)) < Math.abs(Math.log(bw / bh / r)) ? k : best;
  }, "1:1");
}

function readPref(k, fallback) {
  try {
    return localStorage.getItem(k) || fallback;
  } catch {
    return fallback;
  }
}

function writePref(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {}
}

/**
 * Open the Generate Image dialog.
 * - mode: "add" (new layer), "replace" (replace targetId's src), "edit" (edit targetId with reference), "fill" (call onApply)
 */
export function openGenerateImage(opts = {}) {
  const targetId = opts.targetId ?? null;
  const target = targetId && B.board ? node(targetId) : null;
  const selOne = !target && B.board && B.sel?.length === 1 ? node(B.sel[0]) : null;
  const sized = target ?? selOne;
  const box = sized ? worldBox(sized.id) : null;
  const aspect = opts.aspect ?? (box ? aspectForBox(box) : readPref("board:img-gen:aspect", "1:1"));
  const mode = opts.mode ?? "add";
  const referencePath = opts.referencePath ?? (mode === "edit" && target?.type === "image" ? target.src : null);
  const referenceName = opts.referenceName ?? (referencePath ? (target?.name || referencePath.split("/").pop()) : "");
  set({
    modal: {
      kind: "generateImage",
      board: opts.board ?? S.boardId ?? null,
      targetId,
      mode,
      aspect,
      referencePath,
      referenceName,
      onApply: opts.onApply ?? null,
    },
    menu: null,
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Couldn't read that image."));
    reader.readAsDataURL(file);
  });
}

/** Draw a tiny proportional frame inside each aspect-ratio pill so shape is clear at a glance. */
function AspectGlyph({ aspect }) {
  const [w, h] = ASPECT_RATIO[aspect] ?? [1, 1];
  const max = 12;
  const scale = max / Math.max(w, h);
  const rw = Math.max(4, Math.round(w * scale));
  const rh = Math.max(4, Math.round(h * scale));
  return html`<i class="ig-glyph" style=${{ width: `${rw}px`, height: `${rh}px` }} aria-hidden="true"></i>`;
}

const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

function insertTarget() {
  const s = (B.sel ?? []).filter((id) => node(id));
  const one = s.length === 1 ? node(s[0]) : null;
  if (one?.type === "frame" && !instanceRootOf(B.board, one.id)) return { into: one.id };
  if (one?.parent && !instanceRootOf(B.board, one.parent)) return { into: one.parent, after: one.id };
  return { into: null };
}

export function GenerateImage() {
  const s = useStore();
  const m = s.modal;
  const [catalog, setCatalog] = useState(null);
  const [provider, setProvider] = useState(() => (readPref("board:img-gen:provider", "openai") === "gemini" ? "gemini" : "openai"));
  const [models, setModels] = useState(() => ({
    openai: readPref("board:img-gen:model:openai", FALLBACK.providers.openai.defaultModel),
    gemini: readPref("board:img-gen:model:gemini", FALLBACK.providers.gemini.defaultModel),
  }));
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState(m.aspect || "1:1");
  const [quality, setQuality] = useState(() => {
    const q = readPref("board:img-gen:quality", "balanced");
    return q === "fast" || q === "best" ? q : "balanced";
  });
  const [transparent, setTransparent] = useState(false);
  const [refImg, setRefImg] = useState(() =>
    m.referencePath ? { path: m.referencePath, name: m.referenceName || m.referencePath.split("/").pop() || "Image", preview: srcUrl(m.referencePath) } : null,
  );
  const [replaceTarget, setReplaceTarget] = useState(m.mode === "replace" || m.mode === "edit");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState("");
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(0);
  const field = useRef();
  const abortRef = useRef(null);

  const loadModels = () => {
    api("/api/cloud/images/models")
      .then((r) => {
        setCatalog(r);
        if (r?.providers) {
          setModels((cur) => ({
            openai: r.providers.openai?.models?.some((x) => x.id === cur.openai) ? cur.openai : (r.providers.openai?.defaultModel || FALLBACK.providers.openai.defaultModel),
            gemini: r.providers.gemini?.models?.some((x) => x.id === cur.gemini) ? cur.gemini : (r.providers.gemini?.defaultModel || FALLBACK.providers.gemini.defaultModel),
          }));
          // If the saved provider isn't turned on on the server yet, switch to the one that is.
          setProvider((cur) => {
            const other = cur === "openai" ? "gemini" : "openai";
            return !r.providers[cur]?.available && r.providers[other]?.available ? other : cur;
          });
        }
      })
      .catch((e) => setCatalog({ signedIn: Boolean(S.cloud?.signedIn), error: e.message, ...FALLBACK }));
  };

  useEffect(() => {
    field.current?.focus();
    loadModels();
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        if (busy) {
          abortRef.current?.abort();
          setBusy(false);
        } else {
          set({ modal: null });
        }
      }
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, [busy]);

  const providers = catalog?.providers ?? FALLBACK.providers;
  const activeProv = providers[provider] ?? FALLBACK.providers[provider];
  const activeModel = models[provider] || activeProv.defaultModel;
  const activeModelObj = activeProv.models.find((x) => x.id === activeModel) ?? activeProv.models[0];
  const aspects = catalog?.aspects ?? FALLBACK.aspects;
  const signedIn = catalog ? catalog.signedIn : S.cloud?.signedIn !== false;
  const canGenerate = Boolean(prompt.trim()) && !busy && signedIn && (catalog === null || activeProv.available);
  const current = results[picked] ?? null;

  // An image layer currently selected on the board (for quick "Use selected image").
  const selectedImg =
    B.board && B.sel?.length === 1 && node(B.sel[0])?.type === "image" && node(B.sel[0])?.src ? node(B.sel[0]) : null;

  const chooseProvider = (p) => {
    if (busy) return;
    setProvider(p);
    setErr("");
    writePref("board:img-gen:provider", p);
  };

  const chooseModel = (id) => {
    if (busy) return;
    setModels((cur) => ({ ...cur, [provider]: id }));
    writePref(`board:img-gen:model:${provider}`, id);
  };

  const chooseAspect = (a) => {
    if (busy) return;
    setAspect(a);
    writePref("board:img-gen:aspect", a);
  };

  const chooseQuality = (q) => {
    if (busy) return;
    setQuality(q);
    writePref("board:img-gen:quality", q);
  };

  const pickRefFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const dataUrl = await fileToDataUrl(f);
        setRefImg({ dataUrl, name: f.name, preview: dataUrl });
        setErr("");
      } catch (e) {
        fail(e, "Couldn't read that reference image");
      }
    };
    input.click();
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  };

  const generate = async () => {
    if (!canGenerate) return;
    setErr("");
    setBusy(true);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch("/api/cloud/images/generate", {
        method: "POST",
        headers: { "x-screenshotter": "studio", "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          prompt: prompt.trim(),
          provider,
          model: activeModel,
          aspect,
          quality,
          background: provider === "openai" && transparent ? "transparent" : "auto",
          ...(refImg?.dataUrl ? { referenceDataUrl: refImg.dataUrl } : refImg?.path ? { referencePath: refImg.path } : {}),
        }),
      });
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      if (!res.ok || data?.error) throw new Error(data?.error || `HTTP ${res.status}`);
      const item = {
        ...data,
        prompt: prompt.trim(),
        label: activeModelObj?.label || data.model || activeProv.label,
        transparent: provider === "openai" && transparent,
      };
      setResults((prev) => [item, ...prev]);
      setPicked(0);
      window.dispatchEvent(new CustomEvent("glassine:images-changed"));
    } catch (e) {
      if (e?.name === "AbortError") return;
      setErr(e?.message || "Couldn't generate that image.");
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
      setBusy(false);
    }
  };

  const applyResult = async (item = current) => {
    if (!item?.path) return;
    try {
      if (m.mode === "fill" && typeof m.onApply === "function") {
        m.onApply(item);
        set({ modal: null });
        toast({ kind: "ok", title: "Image fill applied" });
        return;
      }
      if (m.targetId && replaceTarget && B.board && node(m.targetId)?.type === "image") {
        commit([{ op: "set", id: m.targetId, src: item.path }], { label: m.mode === "edit" ? "Edit image with AI" : "Generate image" });
        select([m.targetId]);
        set({ modal: null });
        return;
      }
      // Adding as a new image layer: open a new board if triggered from Home.
      if (!S.boardId) {
        touch("started");
        await newBoard(item.prompt.slice(0, 42) || "Generated image");
        await drawn();
      }
      const w0 = item.width || 1024;
      const h0 = item.height || 1024;
      const k = Math.min(1, 560 / Math.max(w0, h0));
      const w = Math.max(40, Math.round(w0 * k));
      const h = Math.max(40, Math.round(h0 * k));
      const name = item.prompt.slice(0, 36).trim() || "Generated image";
      const id = newId();
      const layer = { id, type: "image", name, parent: null, src: item.path, style: { width: `${w}px`, height: `${h}px`, objectFit: "cover", flexShrink: "0" } };
      const target = insertTarget();
      const box = target.into ? worldBox(target.into) : null;
      const c = canvasEl.current?.getBoundingClientRect();
      const mid = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : c ? toWorld(c.left + c.width / 2, c.top + c.height / 2) : { x: 400, y: 300 };
      const point = { x: Math.round(mid.x - w / 2), y: Math.round(mid.y - h / 2) };
      if (target.after && target.into) {
        const f = node(target.into);
        commit([{ op: "add", nodes: { [id]: { ...layer, parent: target.into } }, ids: [id], parent: target.into, index: (f.children ?? []).indexOf(target.after) + 1 }], { label: "Generate image" });
        select([id]);
      } else {
        placeNew([layer], target.into ?? null, point);
      }
      set({ modal: null });
    } catch (e) {
      fail(e, "Couldn't place the generated image");
    }
  };

  const onPromptKey = (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canGenerate) generate();
    }
  };

  const title = m.mode === "edit" ? "Edit image with AI" : m.mode === "fill" ? "Generate fill image" : "Generate image";
  const applyLabel =
    m.mode === "fill" ? "Apply as fill" : m.targetId && replaceTarget ? "Replace image" : "Add to board";
  const [arW, arH] = ASPECT_RATIO[aspect] ?? [1, 1];

  return html`<div class="scrim" onPointerDown=${(e) => e.target === e.currentTarget && !busy && set({ modal: null })}>
    <div class="sheet img-gen" role="dialog" aria-label=${title}>
      <div class="sheet-head">
        <h2>${title}</h2>
        <button class="icon-btn" title="Close (Esc)" disabled=${busy} onClick=${() => set({ modal: null })}><${Icon} n="x" s=${16} /></button>
      </div>
      <div class="sheet-body ig-body">
        ${!signedIn &&
        html`<div class="ig-banner">
          <div class="ig-banner-text">
            <b>Sign in to generate images</b>
            <span>GPT Image and Nano Banana run through your Glassine account.</span>
          </div>
          <button class="btn primary sm" onClick=${() => set({ modal: { kind: "signIn" } })}>Sign in</button>
        </div>`}

        <div class="ig-top">
          <${Seg}
            value=${provider}
            options=${[
              { value: "openai", label: providers.openai?.label || "GPT Image" },
              { value: "gemini", label: providers.gemini?.label || "Nano Banana" },
            ]}
            onChange=${chooseProvider}
          />
          <${Dropdown}
            value=${activeModel}
            options=${activeProv.models.map((x) => ({ value: x.id, label: x.label }))}
            btnClass="dd-btn ig-model"
            title=${activeModelObj?.hint || "Model"}
            onChange=${chooseModel}
          />
        </div>

        ${signedIn && catalog && !activeProv.available &&
        html`<div class="ig-notice" role="status">
          <${Icon} n="info" s=${14} />
          <span>${catalog.error || `${activeProv.label} isn't enabled on this server yet.`}</span>
        </div>`}

        <div class="ig-prompt-wrap">
          <textarea
            ref=${field}
            class="textarea ig-prompt"
            rows="3"
            placeholder=${refImg
              ? "Describe how to change this image… e.g. place it on warm travertine stone with soft morning light"
              : "Describe the image you want… e.g. minimalist ceramic coffee cup on travertine stone, warm morning sunlight"}
            value=${prompt}
            disabled=${busy}
            onInput=${(e) => setPrompt(e.target.value)}
            onKeyDown=${onPromptKey}
            aria-label="Image prompt"
          ></textarea>
        </div>

        <div class="ig-ref-row">
          ${refImg
            ? html`<div class="ig-ref-chip">
                <img src=${refImg.preview} alt="" />
                <div class="ig-ref-meta">
                  <b>${refImg.name}</b>
                  <span>Reference image</span>
                </div>
                ${m.targetId &&
                (m.mode === "edit" || m.mode === "replace") &&
                html`<${Seg}
                  value=${replaceTarget ? "replace" : "new"}
                  options=${[
                    { value: "replace", label: "Replace" },
                    { value: "new", label: "New layer" },
                  ]}
                  onChange=${(v) => !busy && setReplaceTarget(v === "replace")}
                />`}
                <button class="icon-btn xs" title="Remove reference image" disabled=${busy} onClick=${() => setRefImg(null)}><${Icon} n="x" s=${12} /></button>
              </div>`
            : html`<div class="ig-ref-empty">
                <button class="btn ghost sm" type="button" disabled=${busy} onClick=${pickRefFile}><${Icon} n="image" s=${13} />Attach reference image…</button>
                ${selectedImg &&
                html`<button
                  class="btn ghost sm"
                  type="button"
                  disabled=${busy}
                  onClick=${() => setRefImg({ path: selectedImg.src, name: selectedImg.name || "Selected image", preview: srcUrl(selectedImg.src) })}
                >Use “${selectedImg.name}”</button>`}
              </div>`}
        </div>

        <div class="ig-controls">
          <div class="ig-row">
            <span class="ig-label">Shape</span>
            <div class="ig-aspects" role="radiogroup" aria-label="Aspect ratio">
              ${aspects.map(
                (a) => html`<button
                  type="button"
                  role="radio"
                  aria-checked=${aspect === a}
                  class="ig-aspect ${aspect === a ? "on" : ""}"
                  disabled=${busy}
                  onClick=${() => chooseAspect(a)}
                ><${AspectGlyph} aspect=${a} /><span>${a}</span></button>`,
              )}
            </div>
          </div>
          <div class="ig-row ig-split">
            <div class="ig-group">
              <span class="ig-label">Quality</span>
              <${Seg} value=${quality} options=${QUALITY_OPTS} onChange=${chooseQuality} />
            </div>
            <div class="ig-group ig-trans ${provider !== "openai" ? "off" : ""}" title=${provider === "openai" ? "Generate with a see-through PNG background" : "Transparent background is available with GPT Image"}>
              <span class="ig-label">Transparent${provider !== "openai" ? html` <small>(GPT Image)</small>` : ""}</span>
              <${Switch} checked=${provider === "openai" && transparent} disabled=${busy || provider !== "openai"} onChange=${(v) => !busy && provider === "openai" && setTransparent(v)} />
            </div>
          </div>
        </div>

        ${err && html`<div class="ig-err" role="alert"><${Icon} n="alert" s=${14} /><span>${err}</span></div>`}

        ${(busy || current) &&
        html`<div class="ig-stage ${current?.transparent || (busy && provider === "openai" && transparent) ? "checker" : ""}">
          ${busy
            ? html`<div class="ig-loading" style=${{ aspectRatio: `${arW} / ${arH}` }}>
                <span class="spinner"></span>
                <b>Generating with ${activeModelObj?.label || activeProv.label}…</b>
                <span>${elapsed > 0 ? `${elapsed}s` : "Starting…"}</span>
              </div>`
            : html`<img class="ig-preview" src=${srcUrl(current.path)} alt=${current.prompt} />
                <div class="ig-meta">
                  <span>${current.label}${current.width && current.height ? ` · ${current.width} × ${current.height}` : ""}</span>
                </div>`}
        </div>`}

        ${results.length > 1 &&
        html`<div class="ig-history" aria-label="Generated variations">
          ${results.map(
            (r, i) => html`<button type="button" class="ig-thumb ${i === picked ? "on" : ""}" title=${`${r.label}: ${r.prompt}`} onClick=${() => setPicked(i)}>
              <img src=${srcUrl(r.path)} alt="" />
            </button>`,
          )}
        </div>`}
      </div>

      <div class="sheet-foot">
        <button class="btn" onClick=${() => (busy ? stop() : set({ modal: null }))}>${busy ? "Stop" : "Cancel"}</button>
        <span class="spacer"></span>
        ${current && !busy &&
        html`<button class="btn" disabled=${!canGenerate} onClick=${generate}><${Icon} n="wand" s=${13} />Regenerate</button>`}
        ${current && !busy
          ? html`<button class="btn primary" onClick=${() => applyResult(current)}>${applyLabel}</button>`
          : html`<button class="btn primary" disabled=${!canGenerate} onClick=${generate}>
              ${busy ? html`<span class="spinner dark"></span>Generating` : html`<${Icon} n="wand" s=${13} />Generate`}
            </button>`}
      </div>
    </div>
  </div>`;
}
