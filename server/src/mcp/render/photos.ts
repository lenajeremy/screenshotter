/**
 * Unsplash photos for boards, on the server: found with the server's own key (UNSPLASH_ACCESS_KEY),
 * and kept with the board. Without a key only a photo given by its id or address can be had.
 */
import { keepPicture } from "../context.js";
import { safeFetch } from "./safe-fetch.js";

export interface Photo {
  /** Its address on the board. */
  path: string;
  color?: string;
  credit?: string;
}

const key = () => process.env.UNSPLASH_ACCESS_KEY?.trim();
export const hasPhotoSearch = () => Boolean(key());

async function unsplash(path: string): Promise<any> {
  const res = await fetch(`https://api.unsplash.com${path}`, { headers: { Authorization: `Client-ID ${key()}`, "Accept-Version": "v1" }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 403 || res.status === 429) throw new Error("Unsplash's searches are used up for the hour.");
  if (!res.ok) throw new Error(`Unsplash couldn't answer (${res.status}).`);
  return res.json();
}

export async function resolvePhoto(ref: string, box: { width: number; height: number }, pick = 0): Promise<Photo> {
  const width = box.width > 2400 ? 3200 : 2400;
  const search = /^unsplash:search:(.+)$/is.exec(ref.trim())?.[1]?.trim();
  let id = /^unsplash:([\w-]{11})$/.exec(ref.trim())?.[1] ?? /unsplash\.com\/photos\/(?:[\w-]*-)?([\w-]{11})(?:[/?#]|$)/i.exec(ref)?.[1];
  let meta: any;
  if (search) {
    if (!key()) throw new Error("Photo search isn't set up on Glassine's server. Use a photo's own address (https://unsplash.com/photos/…), any picture's web address, or board_generate_image.");
    const r = box.width / Math.max(1, box.height);
    const { results = [] } = await unsplash(`/search/photos?query=${encodeURIComponent(search)}&per_page=20&orientation=${r > 1.15 ? "landscape" : r < 0.87 ? "portrait" : "squarish"}`);
    const free = results.filter((x: any) => !x.premium && !x.plus);
    if (!free.length) throw new Error(`Unsplash found no free photos for "${search}".`);
    meta = free[pick % free.length];
    id = meta.id;
  }
  if (!id) throw new Error(`"${ref}" isn't an Unsplash photo.`);
  if (!meta && key()) meta = await unsplash(`/photos/${encodeURIComponent(id)}`).catch(() => undefined);
  const raw = typeof meta?.urls?.raw === "string" ? new URL(meta.urls.raw) : null;
  if (raw) for (const [k, v] of Object.entries({ w: String(width), q: "80", fm: "jpg", fit: "max" })) raw.searchParams.set(k, v);
  const got = await safeFetch(raw?.href ?? `https://unsplash.com/photos/${encodeURIComponent(id)}/download?force=true&w=${width}`, { maxBytes: 24 * 1024 * 1024 });
  const mime = (got.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  if (got.status !== 200 || !mime.startsWith("image/")) throw new Error(`Unsplash couldn't send that photo (${got.status}).`);
  // Unsplash asks apps to say when a photo is used.
  if (meta?.links?.download_location) void fetch(meta.links.download_location, { headers: { Authorization: `Client-ID ${key()}` }, signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
  return {
    path: await keepPicture(got.body, mime),
    ...(meta?.color ? { color: meta.color } : {}),
    ...(meta?.user?.name ? { credit: `Photo by ${meta.user.name} on Unsplash (${meta.links?.html ?? `https://unsplash.com/photos/${id}`})` } : {}),
  };
}
