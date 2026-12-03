/**
 * AI image generation over HTTP: OpenAI GPT Image and Google Gemini Nano Banana.
 *
 * The server holds the provider API keys (OPENAI_API_KEY, GEMINI_API_KEY) and exposes
 * authenticated endpoints for signed-in Glassine users:
 *   GET  /api/images/models    — available providers, models and aspect ratios
 *   POST /api/images/generate  — generate or edit an image, returning base64 bytes + mimeType
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import type pg from "pg";
import { z } from "zod";
import type { Auth } from "./auth.js";
import { HttpError, sessionOf, type Session } from "./boards.js";
import type { Config } from "./config.js";
import { effectivePlan, hasPaidAccess } from "./entitlements.js";
import { measure, timed } from "./telemetry.js";

export type ImageProvider = "openai" | "gemini";
export type ImageQuality = "fast" | "balanced" | "best";
export type ImageBackground = "auto" | "opaque" | "transparent";

export interface ImageModelOption {
  id: string;
  label: string;
  hint: string;
}

export const IMAGE_ASPECTS = ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"] as const;
export type ImageAspect = (typeof IMAGE_ASPECTS)[number];

export const OPENAI_MODELS: ImageModelOption[] = [
  { id: "gpt-image-2", label: "GPT Image 2", hint: "Balanced quality and typography" },
  { id: "gpt-image-2.6-flare", label: "GPT Image 2.6 Flare", hint: "Fast iteration" },
  { id: "gpt-image-2.6-sunburst", label: "GPT Image 2.6 Sunburst", hint: "Highest detail" },
  { id: "gpt-image-1.5", label: "GPT Image 1.5", hint: "Classic GPT Image" },
];

export const GEMINI_MODELS: ImageModelOption[] = [
  { id: "gemini-3.1-flash-image", label: "Nano Banana 2", hint: "Fast, crisp 2K output" },
  { id: "gemini-3-pro-image", label: "Nano Banana Pro", hint: "Best detail and text" },
  { id: "gemini-2.5-flash-image", label: "Nano Banana", hint: "Classic Flash Image" },
];

const REFERENCE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_REFERENCE_BYTES = 15 * 1024 * 1024;
const MAX_REQUEST_BYTES = 24 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 180_000;

const GenerateSchema = z.object({
  prompt: z.string().trim().min(1, "Describe the image you want.").max(4000, "Keep the prompt under 4,000 characters."),
  provider: z.enum(["openai", "gemini"]),
  model: z.string().trim().min(1).max(100).optional(),
  aspect: z.enum(IMAGE_ASPECTS).default("1:1"),
  quality: z.enum(["fast", "balanced", "best"]).default("balanced"),
  background: z.enum(["auto", "opaque", "transparent"]).default("auto"),
  reference: z
    .object({
      data: z.string().min(1),
      mimeType: z.string().trim().toLowerCase(),
    })
    .optional(),
});

/** Simple per-user sliding-window rate limit (25 requests per minute). */
const WINDOW_MS = 60_000;
const MAX_PER_MINUTE = 25;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(userId: string) {
  const now = Date.now();
  const prev = (rateBuckets.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (prev.length >= MAX_PER_MINUTE) {
    rateBuckets.set(userId, prev);
    throw new HttpError(429, "Too many image requests in a minute. Wait a moment and try again.");
  }
  prev.push(now);
  rateBuckets.set(userId, prev);
  if (rateBuckets.size > 2000) {
    for (const [k, ts] of rateBuckets) if (!ts.some((t) => now - t < WINDOW_MS)) rateBuckets.delete(k);
  }
}

function modelList(provider: ImageProvider, override?: string): { defaultModel: string; models: ImageModelOption[] } {
  const base = provider === "openai" ? OPENAI_MODELS : GEMINI_MODELS;
  if (!override) return { defaultModel: base[0].id, models: base };
  const exists = base.some((m) => m.id === override);
  return {
    defaultModel: override,
    models: exists ? base : [{ id: override, label: override, hint: "Server default" }, ...base],
  };
}

function openaiSize(aspect: ImageAspect, model: string): string {
  const v2 = /^gpt-image-2/.test(model);
  switch (aspect) {
    case "1:1":
      return "1024x1024";
    case "16:9":
      return v2 ? "1536x864" : "1536x1024";
    case "9:16":
      return v2 ? "864x1536" : "1024x1536";
    case "4:3":
    case "3:2":
      return "1536x1024";
    case "3:4":
    case "2:3":
      return "1024x1536";
  }
}

function openaiQuality(quality: ImageQuality): "low" | "medium" | "high" {
  if (quality === "fast") return "low";
  if (quality === "best") return "high";
  return "medium";
}

function extForMime(mime: string): string {
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/webp") return ".webp";
  return ".png";
}

function combineSignal(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function callOpenAI(
  cfg: Config["images"],
  opts: {
    prompt: string;
    model: string;
    aspect: ImageAspect;
    quality: ImageQuality;
    background: ImageBackground;
    reference?: { bytes: Buffer; mimeType: string };
  },
  signal?: AbortSignal,
): Promise<{ data: string; mimeType: string; model: string }> {
  if (!cfg.openaiKey) throw new HttpError(503, "GPT Image isn't configured on this server yet.");
  const size = openaiSize(opts.aspect, opts.model);
  const quality = openaiQuality(opts.quality);
  const reqSignal = combineSignal(signal, UPSTREAM_TIMEOUT_MS);

  let res: Response;
  if (opts.reference) {
    const form = new FormData();
    form.set("model", opts.model);
    form.set("prompt", opts.prompt);
    form.set("size", size);
    form.set("quality", quality);
    form.set("output_format", "png");
    form.set("n", "1");
    if (opts.background !== "auto") form.set("background", opts.background);
    form.append(
      "image",
      new Blob([new Uint8Array(opts.reference.bytes)], { type: opts.reference.mimeType }),
      `reference${extForMime(opts.reference.mimeType)}`,
    );
    res = await fetch(`${cfg.openaiBaseUrl}/v1/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.openaiKey}` },
      body: form,
      signal: reqSignal,
    });
  } else {
    res = await fetch(`${cfg.openaiBaseUrl}/v1/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.openaiKey}` },
      body: JSON.stringify({
        model: opts.model,
        prompt: opts.prompt,
        size,
        quality,
        background: opts.background,
        output_format: "png",
        n: 1,
      }),
      signal: reqSignal,
    });
  }

  const body = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const msg = body?.error?.message || `OpenAI returned HTTP ${res.status}`;
    throw new HttpError(res.status >= 400 && res.status < 500 && res.status !== 401 ? res.status : 502, `GPT Image failed: ${msg}`);
  }
  const item = body?.data?.[0];
  if (item?.b64_json) {
    return { data: String(item.b64_json), mimeType: "image/png", model: opts.model };
  }
  if (item?.url) {
    const imgRes = await fetch(String(item.url), { signal: combineSignal(signal, 60_000) });
    if (!imgRes.ok) throw new HttpError(502, "GPT Image finished, but downloading the picture failed.");
    const mimeType = (imgRes.headers.get("content-type") ?? "image/png").split(";")[0].trim().toLowerCase() || "image/png";
    const buf = Buffer.from(await imgRes.arrayBuffer());
    return { data: buf.toString("base64"), mimeType, model: opts.model };
  }
  throw new HttpError(502, "GPT Image returned no picture.");
}

function geminiFallbackModel(model: string): string | null {
  if (!/^gemini-3/.test(model)) return null;
  return model.endsWith("-preview") ? model.slice(0, -"-preview".length) : `${model}-preview`;
}

async function callGemini(
  cfg: Config["images"],
  opts: {
    prompt: string;
    model: string;
    aspect: ImageAspect;
    quality: ImageQuality;
    reference?: { bytes: Buffer; mimeType: string };
  },
  signal?: AbortSignal,
): Promise<{ data: string; mimeType: string; model: string }> {
  if (!cfg.geminiKey) throw new HttpError(503, "Nano Banana isn't configured on this server yet.");

  const runOnce = async (model: string) => {
    const parts: Array<Record<string, unknown>> = [];
    if (opts.reference) {
      parts.push({ inlineData: { mimeType: opts.reference.mimeType, data: opts.reference.bytes.toString("base64") } });
    }
    parts.push({ text: opts.prompt });

    const imageConfig: Record<string, string> = { aspectRatio: opts.aspect };
    if (/^gemini-3|^gemini-nano-banana/.test(model)) {
      imageConfig.imageSize = opts.quality === "best" ? "2K" : "1K";
    }

    const res = await fetch(`${cfg.geminiBaseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.geminiKey! },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig,
        },
      }),
      signal: combineSignal(signal, UPSTREAM_TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as any;
    return { res, body, model };
  };

  let attempt = await runOnce(opts.model);
  if (attempt.res.status === 404) {
    const alt = geminiFallbackModel(opts.model);
    if (alt) attempt = await runOnce(alt);
  }

  if (!attempt.res.ok) {
    const msg = attempt.body?.error?.message || `Gemini returned HTTP ${attempt.res.status}`;
    const status = attempt.res.status >= 400 && attempt.res.status < 500 && attempt.res.status !== 401 ? attempt.res.status : 502;
    throw new HttpError(status, `Nano Banana failed: ${msg}`);
  }

  const cand = attempt.body?.candidates?.[0];
  const parts: any[] = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
  // Gemini 3 image models can emit intermediate thought drafts (part.thought === true); take the final non-thought image.
  const finalImages = parts.filter((p) => !p?.thought && p?.inlineData?.data);
  const anyImages = parts.filter((p) => p?.inlineData?.data);
  const chosen = finalImages.at(-1) ?? anyImages.at(-1);
  if (!chosen?.inlineData?.data) {
    const note = parts
      .filter((p) => !p?.thought && typeof p?.text === "string" && p.text.trim())
      .map((p) => p.text.trim())
      .join(" ")
      .slice(0, 260);
    const block = attempt.body?.promptFeedback?.blockReason || cand?.finishReason;
    throw new HttpError(502, note || (block ? `Nano Banana couldn't generate that (${block}).` : "Nano Banana returned no picture."));
  }
  const mimeType = String(chosen.inlineData.mimeType || "image/png").split(";")[0].trim().toLowerCase() || "image/png";
  return { data: String(chosen.inlineData.data), mimeType, model: attempt.model };
}

export function imageRoutes(auth: Auth, pool: pg.Pool, config: Config) {
  const app = new Hono<{ Variables: { session: Session } }>();

  app.use("*", async (c, next) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    if (!s) return c.json({ error: "Sign in first." }, 401);
    c.set("session", s);
    await next();
  });
  app.onError((e, c) =>
    e instanceof HttpError
      ? c.json({ error: e.message }, e.status as 400)
      : (console.error(e), c.json({ error: "Something went wrong generating that image." }, 500)),
  );

  app.get("/models", async (c) => {
    const user = c.get("session").user;
    const plan = await effectivePlan(pool, user.id);
    const allowed = plan !== "free";
    const openai = modelList("openai", config.images.openaiModel);
    const gemini = modelList("gemini", config.images.geminiModel);
    return c.json({
      allowed,
      plan,
      providers: {
        openai: {
          available: Boolean(config.images.openaiKey),
          label: "GPT Image",
          vendor: "OpenAI",
          defaultModel: openai.defaultModel,
          models: openai.models,
          supportsTransparent: true,
        },
        gemini: {
          available: Boolean(config.images.geminiKey),
          label: "Nano Banana",
          vendor: "Google Gemini",
          defaultModel: gemini.defaultModel,
          models: gemini.models,
          supportsTransparent: false,
        },
      },
      aspects: [...IMAGE_ASPECTS],
    });
  });

  app.post("/generate", async (c) => {
    const user = c.get("session").user;
    if (!(await hasPaidAccess(pool, user.id))) {
      throw new HttpError(403, "AI image generation is available on Pro and Team plans.");
    }
    checkRateLimit(user.id);

    const rawText = await c.req.text();
    if (rawText.length > MAX_REQUEST_BYTES) throw new HttpError(413, "That reference image is too large.");
    let parsedRaw: unknown;
    try {
      parsedRaw = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new HttpError(400, "Invalid JSON request.");
    }
    const parsed = GenerateSchema.safeParse(parsedRaw);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid image generation request.");
    }
    const req = parsed.data;

    const catalog = modelList(req.provider, req.provider === "openai" ? config.images.openaiModel : config.images.geminiModel);
    const chosenModel = req.model ?? catalog.defaultModel;
    if (!catalog.models.some((m) => m.id === chosenModel)) {
      throw new HttpError(400, `Unknown ${req.provider} model "${chosenModel}".`);
    }

    let reference: { bytes: Buffer; mimeType: string } | undefined;
    if (req.reference) {
      if (!REFERENCE_MIMES.has(req.reference.mimeType)) {
        throw new HttpError(415, "Reference images must be PNG, JPEG or WebP.");
      }
      const bytes = Buffer.from(req.reference.data, "base64");
      if (!bytes.length) throw new HttpError(400, "Reference image is empty.");
      if (bytes.length > MAX_REFERENCE_BYTES) throw new HttpError(413, "Reference image must be under 15 MB.");
      reference = { bytes, mimeType: req.reference.mimeType };
    }

    const asked = { provider: req.provider, model: chosenModel, edit: Boolean(reference) };
    const out = await timed(
      measure.imageDuration,
      asked,
      () =>
        req.provider === "openai"
          ? callOpenAI(
              config.images,
              { prompt: req.prompt, model: chosenModel, aspect: req.aspect, quality: req.quality, background: req.background, reference },
              c.req.raw.signal,
            )
          : callGemini(
              config.images,
              { prompt: req.prompt, model: chosenModel, aspect: req.aspect, quality: req.quality, reference },
              c.req.raw.signal,
            ),
      () => ({ result: "ok" }),
    ).catch((e) => {
      measure.images.add(1, { ...asked, result: c.req.raw.signal.aborted ? "cancelled" : "failed" });
      throw e;
    });
    measure.images.add(1, { ...asked, model: out.model, result: "ok" });

    // Log generation asynchronously without failing the response if DB is momentarily busy.
    void pool
      .query(
        `insert into image_generations (id, user_id, provider, model, aspect, quality, edited) values ($1, $2, $3, $4, $5, $6, $7)`,
        [randomUUID(), user.id, req.provider, out.model, req.aspect, req.quality, Boolean(reference)],
      )
      .catch(() => undefined);

    return c.json({
      data: out.data,
      mimeType: out.mimeType,
      provider: req.provider,
      model: out.model,
    });
  });

  return app;
}
