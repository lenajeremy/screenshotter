// AI Image Studio (OpenAI GPT Image + Google Gemini Nano Banana) through the Glassine API.
// Artwork-first darkroom layout: live framed preview & filmstrip on top, unified prompt composer
// with rich popovers (model, visual aspect ratios, quality, transparency, drag/paste reference)
// underneath. Supports creating new layers, replacing/editing existing layers, and frame fills.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { instanceRootOf, newId } from "./board-core.js";
import { B, commit, newBoard, node, select } from "./board-state.js";
import { canvasEl, placeNew, srcUrl, toWorld, worldBox } from "./board-canvas.js";
import { Popover, html } from "./controls.js";
import { Icon } from "./icons.js";
import { S, api, fail, native, set, toast, touch, useStore } from "./store.js";
import { FILE_MANAGER } from "./platform.js";

const OPENAI_PATH =
  "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z";
const GEMINI_PATH = "M12 2C12.35 7.35 16.65 11.65 22 12C16.65 12.35 12.35 16.65 12 22C11.65 16.65 7.35 12.35 2 12C7.35 11.65 11.65 7.35 12 2Z";

function ProviderMark({ provider, s = 13 }) {
  return html`<svg class="ig-pmark" width=${s} height=${s} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d=${provider === "gemini" ? GEMINI_PATH : OPENAI_PATH} />
  </svg>`;
}

function CheckerIcon({ s = 13 }) {
  return html`<svg width=${s} height=${s} viewBox="0 0 14 14" aria-hidden="true">
    <rect x="1" y="1" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.25" opacity="0.85" />
    <rect x="2.5" y="2.5" width="3" height="3" fill="currentColor" opacity="0.65" />
    <rect x="8.5" y="2.5" width="3" height="3" fill="currentColor" opacity="0.65" />
    <rect x="5.5" y="5.5" width="3" height="3" fill="currentColor" opacity="0.65" />
    <rect x="2.5" y="8.5" width="3" height="3" fill="currentColor" opacity="0.65" />
    <rect x="8.5" y="8.5" width="3" height="3" fill="currentColor" opacity="0.65" />
  </svg>`;
}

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

const MODEL_TAG = {
  "gpt-image-2": "Default",
  "gpt-image-2.6-flare": "Fast",
  "gpt-image-2.6-sunburst": "Detail",
  "gpt-image-1.5": "Classic",
  "gemini-3.1-flash-image": "Fast · 2K",
  "gemini-3-pro-image": "Pro",
  "gemini-2.5-flash-image": "Classic",
};

const ASPECT_INFO = {
  "1:1": { w: 1, h: 1, name: "Square" },
  "4:3": { w: 4, h: 3, name: "Standard" },
  "3:2": { w: 3, h: 2, name: "Photo" },
  "16:9": { w: 16, h: 9, name: "Widescreen" },
  "3:4": { w: 3, h: 4, name: "Portrait" },
  "2:3": { w: 2, h: 3, name: "Poster" },
  "9:16": { w: 9, h: 16, name: "Story" },
};

const QUALITY_OPTS = [
  { value: "fast", label: "Fast", hint: "Quick draft for exploring ideas" },
  { value: "balanced", label: "Normal", hint: "Crisp everyday detail" },
  { value: "best", label: "Best", hint: "Maximum fidelity · 2K on Nano Banana" },
];

function aspectForBox(box) {
  if (!box || !box.width || !box.height) return "1:1";
  const r = box.width / box.height;
  return Object.entries(ASPECT_INFO).reduce((best, [k, { w, h }]) => {
    const b = ASPECT_INFO[best];
    return Math.abs(Math.log(w / h / r)) < Math.abs(Math.log(b.w / b.h / r)) ? k : best;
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
 * Open the Image Studio.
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

function isSupportedRefFile(f) {
  return Boolean(f && (/^image\/(png|jpeg|webp)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name || "")));
}

function AspectGlyph({ aspect, max = 12 }) {
  const { w, h } = ASPECT_INFO[aspect] ?? { w: 1, h: 1 };
  const scale = max / Math.max(w, h);
  const rw = Math.max(4, Math.round(w * scale));
  const rh = Math.max(4, Math.round(h * scale));
  return html`<i class="ig-glyph" style=${{ width: `${rw}px`, height: `${rh}px` }} aria-hidden="true"></i>`;
}

const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const formatClock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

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
  const [lastSig, setLastSig] = useState("");
  const [openPop, setOpenPop] = useState(null); // "model" | "aspect" | "quality" | "ref" | null
  const [dragOver, setDragOver] = useState(false);
  const [copiedPath, setCopiedPath] = useState("");

  const field = useRef();
  const abortRef = useRef(null);
  const modelBtn = useRef();
  const aspectBtn = useRef();
  const qualityBtn = useRef();
  const refBtn = useRef();

  const loadModels = () => {
    api("/api/cloud/images/models")
      .then((r) => {
        setCatalog(r);
        if (r?.providers) {
          setModels((cur) => ({
            openai: r.providers.openai?.models?.some((x) => x.id === cur.openai) ? cur.openai : (r.providers.openai?.defaultModel || FALLBACK.providers.openai.defaultModel),
            gemini: r.providers.gemini?.models?.some((x) => x.id === cur.gemini) ? cur.gemini : (r.providers.gemini?.defaultModel || FALLBACK.providers.gemini.defaultModel),
          }));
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

  // Auto-size the prompt textarea cleanly without a resize handle.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(136, Math.max(54, el.scrollHeight))}px`;
  }, [prompt]);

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
        if (openPop) {
          setOpenPop(null);
        } else if (busy) {
          abortRef.current?.abort();
          setBusy(false);
        } else {
          set({ modal: null });
        }
      }
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, [busy, openPop]);

  const providers = catalog?.providers ?? FALLBACK.providers;
  const activeProv = providers[provider] ?? FALLBACK.providers[provider];
  const activeModel = models[provider] || activeProv.defaultModel;
  const activeModelObj = activeProv.models.find((x) => x.id === activeModel) ?? activeProv.models[0];
  const activeQualObj = QUALITY_OPTS.find((x) => x.value === quality) ?? QUALITY_OPTS[1];
  const aspects = catalog?.aspects ?? FALLBACK.aspects;
  const signedIn = catalog ? catalog.signedIn : S.cloud?.signedIn !== false;
  const canGenerate = Boolean(prompt.trim()) && !busy && signedIn && (catalog === null || activeProv.available);
  const current = results[picked] ?? null;

  // Determine which CTA should be the single electric-lime primary action:
  // If we have a generated result matching current composer settings, "Add to board" is primary;
  // the moment the user edits prompt/model/shape/reference, "Generate" lights back up as primary!
  const sig = `${provider}|${activeModel}|${aspect}|${quality}|${provider === "openai" && transparent}|${refImg?.path || refImg?.name || ""}|${prompt.trim()}`;
  const isFreshResult = Boolean(current && !busy && sig === lastSig);

  const selectedImg =
    B.board && B.sel?.length === 1 && node(B.sel[0])?.type === "image" && node(B.sel[0])?.src ? node(B.sel[0]) : null;

  const chooseProvider = (p) => {
    if (busy) return;
    setProvider(p);
    setOpenPop(null);
    setErr("");
    writePref("board:img-gen:provider", p);
  };

  const chooseModel = (id) => {
    if (busy) return;
    setModels((cur) => ({ ...cur, [provider]: id }));
    setOpenPop(null);
    writePref(`board:img-gen:model:${provider}`, id);
  };

  const chooseAspect = (a) => {
    if (busy) return;
    setAspect(a);
    setOpenPop(null);
    writePref("board:img-gen:aspect", a);
  };

  const chooseQuality = (q) => {
    if (busy) return;
    setQuality(q);
    setOpenPop(null);
    writePref("board:img-gen:quality", q);
  };

  const attachFile = async (f) => {
    if (!f) return;
    if (!isSupportedRefFile(f)) return setErr("Reference images must be PNG, JPEG or WebP.");
    try {
      const dataUrl = await fileToDataUrl(f);
      setRefImg({ dataUrl, name: f.name || "Pasted image", preview: dataUrl });
      setErr("");
    } catch (e) {
      fail(e, "Couldn't read that reference image");
    }
  };

  const pickRefFile = () => {
    setOpenPop(null);
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = () => attachFile(input.files?.[0]);
    input.click();
  };

  const useResultAsRef = (item = current) => {
    if (!item?.path || busy) return;
    setRefImg({ path: item.path, name: `${item.label} result`, preview: srcUrl(item.path) });
    setPrompt("");
    setErr("");
    requestAnimationFrame(() => field.current?.focus());
  };

  const copyResult = async (item = current) => {
    if (!item?.path) return;
    try {
      if (native) {
        await native.call("copyFile", { path: item.path });
      } else {
        const res = await fetch(srcUrl(item.path));
        const blob = await res.blob();
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
      }
      setCopiedPath(item.path);
      setTimeout(() => setCopiedPath((p) => (p === item.path ? "" : p)), 1600);
    } catch (e) {
      fail(e, "Couldn't copy the image");
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  };

  const generate = async () => {
    if (!canGenerate) return;
    setOpenPop(null);
    setErr("");
    setBusy(true);
    const ac = new AbortController();
    abortRef.current = ac;
    const runSig = sig;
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
        provider,
        label: activeModelObj?.label || data.model || activeProv.label,
        transparent: provider === "openai" && transparent,
      };
      setResults((prev) => [item, ...prev]);
      setPicked(0);
      setLastSig(runSig);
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

  const onPromptPaste = (e) => {
    const file = [...(e.clipboardData?.files ?? [])].find(isSupportedRefFile);
    if (!file) return;
    e.preventDefault();
    attachFile(file);
  };

  const onDragOver = (e) => {
    if (![...(e.dataTransfer?.types ?? [])].includes("Files")) return;
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };

  const onDrop = (e) => {
    const file = [...(e.dataTransfer?.files ?? [])].find(isSupportedRefFile);
    if (!file) return;
    e.preventDefault();
    setDragOver(false);
    attachFile(file);
  };

  const title = m.mode === "edit" ? "Edit image" : m.mode === "fill" ? "Generate fill" : "Generate image";
  const applyLabel = m.mode === "fill" ? "Apply fill" : m.targetId && replaceTarget ? "Replace image" : "Add to board";
  const ar = ASPECT_INFO[aspect] ?? { w: 1, h: 1 };
  const hasStage = busy || Boolean(current);

  return html`<div class="scrim ig-scrim" onPointerDown=${(e) => e.target === e.currentTarget && !busy && set({ modal: null })}>
    <div
      class="sheet img-gen ${hasStage ? "has-stage" : ""} ${dragOver ? "drop-over" : ""}"
      role="dialog"
      aria-label=${title}
      onDragOver=${onDragOver}
      onDragLeave=${(e) => !e.currentTarget.contains(e.relatedTarget) && setDragOver(false)}
      onDrop=${onDrop}
    >
      <div class="ig-head">
        <h2>${title}</h2>
        <div class="ig-provider-bar" role="group" aria-label="Model">
          <div class="ig-prov-tabs" role="tablist">
            ${["openai", "gemini"].map((p) => {
              const info = providers[p] ?? FALLBACK.providers[p];
              return html`<button
                type="button"
                role="tab"
                aria-selected=${provider === p}
                class="ig-prov-btn ${provider === p ? "on" : ""}"
                disabled=${busy}
                onClick=${() => chooseProvider(p)}
              ><${ProviderMark} provider=${p} s=${13} /><span>${info.label}</span></button>`;
            })}
          </div>
          <span class="ig-bar-sep" aria-hidden="true"></span>
          <button
            type="button"
            ref=${modelBtn}
            class="ig-model-btn ${openPop === "model" ? "open" : ""}"
            disabled=${busy}
            title=${activeModelObj?.hint || "Choose model"}
            onClick=${() => setOpenPop(openPop === "model" ? null : "model")}
          ><span>${activeModelObj?.label || activeModel}</span><${Icon} n="down" s=${11} w=${2} /></button>
        </div>
        <button class="icon-btn sm ig-close" title="Close (Esc)" disabled=${busy} onClick=${() => set({ modal: null })}><${Icon} n="x" s=${15} /></button>
      </div>

      <div class="ig-main">
        ${!signedIn &&
        html`<div class="ig-banner">
          <div class="ig-banner-text">
            <b>Sign in to generate images</b>
            <span>GPT Image and Nano Banana run through your Glassine account.</span>
          </div>
          <button class="btn primary sm" onClick=${() => set({ modal: { kind: "signIn" } })}>Sign in</button>
        </div>`}

        ${signedIn && catalog && !activeProv.available &&
        html`<div class="ig-notice" role="status">
          <${Icon} n="info" s=${14} />
          <span>${catalog.error || `${activeProv.label} isn't enabled on this server yet.`}</span>
        </div>`}

        ${hasStage &&
        html`<div class="ig-canvas-wrap">
          <div class="ig-canvas ${busy ? "is-loading" : "is-ready"} ${current?.transparent || (busy && provider === "openai" && transparent) ? "checker" : ""}">
            ${busy
              ? html`<div class="ig-shimmer-stage" style=${{ aspectRatio: `${ar.w} / ${ar.h}` }}>
                  <div class="ig-shimmer-glow" aria-hidden="true"></div>
                  <div class="ig-status-pill" aria-live="polite">
                    <span class="ig-ring"></span>
                    <${ProviderMark} provider=${provider} s=${13} />
                    <b>${activeModelObj?.label || activeProv.label}</b>
                    <span class="ig-clock">${formatClock(elapsed)}</span>
                  </div>
                </div>`
              : html`<img key=${current.path} class="ig-preview" src=${srcUrl(current.path)} alt=${current.prompt} />
                  <div class="ig-float-bar">
                    <button type="button" class="ig-float-btn" title="Use this image as reference to iterate further" onClick=${() => useResultAsRef(current)}>
                      <${Icon} n="spark" s=${12} /><span>Edit this</span>
                    </button>
                    <button type="button" class="ig-float-btn icon" title="Copy image" onClick=${() => copyResult(current)}>
                      <${Icon} n=${copiedPath === current.path ? "check" : "copy"} s=${13} />
                    </button>
                    <button type="button" class="ig-float-btn icon" title=${`Show in ${FILE_MANAGER}`} onClick=${() => api("/api/reveal", { path: current.path }).catch((e) => fail(e))}>
                      <${Icon} n="folder" s=${13} />
                    </button>
                  </div>`}
          </div>

          ${current && !busy &&
          html`<div class="ig-result-bar">
            <div class="ig-result-left">
              ${results.length > 1 &&
              html`<div class="ig-history" aria-label="Generated variations">
                ${results.map(
                  (r, i) => html`<button type="button" class="ig-thumb ${i === picked ? "on" : ""}" title=${`${r.label}: ${r.prompt}`} onClick=${() => setPicked(i)}>
                    <img src=${srcUrl(r.path)} alt="" />
                  </button>`,
                )}
              </div>`}
              <div class="ig-result-meta">
                <${ProviderMark} provider=${current.provider || provider} s=${12} />
                <span>${current.label}${current.width && current.height ? ` · ${current.width} × ${current.height}` : ""}</span>
              </div>
            </div>
            <button type="button" class="btn sm ${isFreshResult ? "primary" : ""} ig-apply-btn" onClick=${() => applyResult(current)}>
              <${Icon} n="check" s=${13} w=${2.2} /><span>${applyLabel}</span>
            </button>
          </div>`}
        </div>`}

        ${err && html`<div class="ig-err" role="alert"><${Icon} n="alert" s=${14} /><span>${err}</span></div>`}

        <div class="ig-composer ${busy ? "is-busy" : ""}">
          ${refImg &&
          html`<div class="ig-ref-shelf">
            <img class="ig-ref-thumb" src=${refImg.preview} alt="" />
            <div class="ig-ref-meta">
              <b>${refImg.name}</b>
              <span>Reference image</span>
            </div>
            ${m.targetId &&
            (m.mode === "edit" || m.mode === "replace") &&
            html`<div class="ig-mode-seg" role="group" aria-label="Placement">
              <button type="button" class=${replaceTarget ? "on" : ""} disabled=${busy} onClick=${() => setReplaceTarget(true)}>Replace</button>
              <button type="button" class=${!replaceTarget ? "on" : ""} disabled=${busy} onClick=${() => setReplaceTarget(false)}>New layer</button>
            </div>`}
            <button type="button" class="icon-btn xs ig-ref-x" title="Remove reference image" disabled=${busy} onClick=${() => setRefImg(null)}><${Icon} n="x" s=${12} /></button>
          </div>`}

          <textarea
            ref=${field}
            class="ig-input"
            rows="2"
            placeholder=${refImg
              ? "Describe how to change this image… (or paste / drop another)"
              : "Describe the image you want to create…"}
            value=${prompt}
            disabled=${busy}
            onInput=${(e) => setPrompt(e.target.value)}
            onKeyDown=${onPromptKey}
            onPaste=${onPromptPaste}
            aria-label="Image prompt"
          ></textarea>

          <div class="ig-rail">
            <div class="ig-pills">
              <button
                type="button"
                ref=${refBtn}
                class="ig-pill"
                disabled=${busy}
                title="Attach a reference image (or drop / paste one)"
                onClick=${() => (selectedImg && !refImg ? setOpenPop(openPop === "ref" ? null : "ref") : pickRefFile())}
              ><${Icon} n="image" s=${13} /><span>${refImg ? "Change ref" : "Reference"}</span></button>

              <button
                type="button"
                ref=${aspectBtn}
                class="ig-pill ${openPop === "aspect" ? "open" : ""}"
                disabled=${busy}
                title="Aspect ratio"
                onClick=${() => setOpenPop(openPop === "aspect" ? null : "aspect")}
              ><${AspectGlyph} aspect=${aspect} max=${11} /><span>${aspect}</span><${Icon} n="down" s=${10} w=${2} /></button>

              <button
                type="button"
                ref=${qualityBtn}
                class="ig-pill ${openPop === "quality" ? "open" : ""}"
                disabled=${busy}
                title="Quality"
                onClick=${() => setOpenPop(openPop === "quality" ? null : "quality")}
              ><span>${activeQualObj.label}</span><${Icon} n="down" s=${10} w=${2} /></button>

              <button
                type="button"
                class="ig-pill ig-trans-pill ${provider === "openai" && transparent ? "on" : ""} ${provider !== "openai" ? "off" : ""}"
                disabled=${busy || provider !== "openai"}
                aria-pressed=${provider === "openai" && transparent}
                title=${provider === "openai" ? "Generate with a transparent PNG background" : "Transparent background is available with GPT Image"}
                onClick=${() => provider === "openai" && setTransparent(!transparent)}
              ><${CheckerIcon} s=${13} /><span>Transparent</span></button>
            </div>

            ${busy
              ? html`<button type="button" class="ig-go stop" onClick=${stop}>
                  <i class="ig-stop-sq" aria-hidden="true"></i><span>Stop</span>
                </button>`
              : html`<button
                  type="button"
                  class="ig-go ${isFreshResult ? "secondary" : "primary"}"
                  disabled=${!canGenerate}
                  onClick=${generate}
                ><${Icon} n="wand" s=${13} /><span>${isFreshResult ? "Regenerate" : "Generate"}</span></button>`}
          </div>
        </div>
      </div>

      ${dragOver &&
      html`<div class="ig-drop-veil" aria-hidden="true">
        <div><${Icon} n="image" s=${22} /><b>Drop image to use as reference</b></div>
      </div>`}

      ${openPop === "model" &&
      html`<${Popover} anchor=${modelBtn.current} onClose=${() => setOpenPop(null)} width=${264} align="end">
        <div class="ig-pop-list">
          <div class="ig-pop-head"><${ProviderMark} provider=${provider} s=${12} /><span>${activeProv.vendor} · ${activeProv.label}</span></div>
          ${activeProv.models.map(
            (x) => html`<button type="button" class="ig-pop-item ${x.id === activeModel ? "on" : ""}" onClick=${() => chooseModel(x.id)}>
              <div class="ig-pop-copy">
                <div class="ig-pop-title"><b>${x.label}</b>${MODEL_TAG[x.id] && html`<em class="ig-tag">${MODEL_TAG[x.id]}</em>`}</div>
                <span>${x.hint}</span>
              </div>
              ${x.id === activeModel && html`<${Icon} n="check" s=${13} w=${2.2} />`}
            </button>`,
          )}
        </div>
      <//>`}

      ${openPop === "aspect" &&
      html`<${Popover} anchor=${aspectBtn.current} onClose=${() => setOpenPop(null)} width=${288} align="start">
        <div class="ig-pop-aspects" role="radiogroup" aria-label="Aspect ratio">
          ${aspects.map((a) => {
            const info = ASPECT_INFO[a] ?? { w: 1, h: 1, name: a };
            return html`<button type="button" role="radio" aria-checked=${aspect === a} class="ig-aspect-card ${aspect === a ? "on" : ""}" onClick=${() => chooseAspect(a)}>
              <div class="ig-aspect-box"><${AspectGlyph} aspect=${a} max=${18} /></div>
              <b>${a}</b>
              <span>${info.name}</span>
            </button>`;
          })}
        </div>
      <//>`}

      ${openPop === "quality" &&
      html`<${Popover} anchor=${qualityBtn.current} onClose=${() => setOpenPop(null)} width=${236} align="start">
        <div class="ig-pop-list">
          ${QUALITY_OPTS.map(
            (q) => html`<button type="button" class="ig-pop-item ${q.value === quality ? "on" : ""}" onClick=${() => chooseQuality(q.value)}>
              <div class="ig-pop-copy">
                <div class="ig-pop-title"><b>${q.label}</b></div>
                <span>${q.hint}</span>
              </div>
              ${q.value === quality && html`<${Icon} n="check" s=${13} w=${2.2} />`}
            </button>`,
          )}
        </div>
      <//>`}

      ${openPop === "ref" &&
      html`<${Popover} anchor=${refBtn.current} onClose=${() => setOpenPop(null)} width=${228} align="start">
        <div class="ig-pop-list">
          <button type="button" class="ig-pop-item" onClick=${pickRefFile}>
            <${Icon} n="upload" s=${13} />
            <div class="ig-pop-copy"><div class="ig-pop-title"><b>Choose image file…</b></div><span>PNG, JPEG or WebP</span></div>
          </button>
          ${selectedImg &&
          html`<button
            type="button"
            class="ig-pop-item"
            onClick=${() => {
              setRefImg({ path: selectedImg.src, name: selectedImg.name || "Selected image", preview: srcUrl(selectedImg.src) });
              setOpenPop(null);
            }}
          >
            <${Icon} n="image" s=${13} />
            <div class="ig-pop-copy"><div class="ig-pop-title"><b>Use “${selectedImg.name}”</b></div><span>Selected layer on board</span></div>
          </button>`}
        </div>
      <//>`}
    </div>
  </div>`;
}
