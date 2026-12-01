/**
 * The website at the root of glassine.thesunset.live: the landing page at `/`, its pictures, styles
 * and scripts, and the Downloads page. The files are the repo's site/, copied into server/site by
 * scripts/site.mjs. The installers are in the project's bucket, under downloads/ (they're hundreds of
 * MB and are released with the app, by scripts/deploy-site.mjs), so their addresses here send the
 * browser to a link straight into the bucket, and the Downloads page's list of builds is read from
 * there so it always matches what's there. (Until 1 December 2026 they were on a Pier project of
 * their own, glassine-landing; DOWNLOADS_ORIGIN still names a host like that for a server with no
 * bucket.)
 *
 * Routes the server's own pages and API answer (/api, /b, /web, /signin, /boards...) come first; this
 * only answers what's left.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import type { Config } from "./config.js";
import type { Bucket } from "./files.js";
import { measure, nameRouteAs, prefetched, visitorOf } from "./telemetry.js";

const here = path.dirname(fileURLToPath(import.meta.url));
/** server/site, beside src/ when run from source and beside dist/ when built. */
export const SITE_DIR = path.resolve(here, "../site");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".mp4": "video/mp4",
};

/** The file a request's path names inside the site, or null (outside it, or not a file we serve). */
async function siteFile(urlPath: string): Promise<{ file: string; type: string } | null> {
  let rel: string;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (rel.includes("\0")) return null;
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(SITE_DIR, "." + path.posix.normalize("/" + rel));
  if (!file.startsWith(SITE_DIR + path.sep)) return null;
  const type = MIME[path.extname(file).toLowerCase()];
  if (!type) return null;
  const st = await stat(file).catch(() => null);
  return st?.isFile() ? { file, type } : null;
}

/** The installers' folder in the bucket. */
const DOWNLOADS = "downloads/";
/** The design library's folder in the bucket. */
const DESIGN = "design/";
/** A file in it: plain names in folders (no dot folders, so never "..") with a type it holds. */
const DESIGN_PATH = /^(?:[\w][\w+-]*(?:\.[\w+-]+)*\/)*[\w][\w+-]*(?:\.[\w+-]+)*\.(?:jpe?g|png|webp|md|json|html)$/i;

/** How long a link into the bucket works. A download that has started carries on past it. */
const LINK_SECONDS = 60 * 60;

export function siteRoutes(config: Config, bucket?: Bucket) {
  let manifest: { at: number; body: string } | null = null;
  /** Installers found in the bucket, and when: looked for again after a minute. */
  const found = new Map<string, number>();
  const app = new Hono();

  const unavailable = (c: any) => c.text("Downloads aren't available right now. Try again in a minute.", 503);

  // The installers: the Mac's disk images and Windows' installer, from the bucket. Counted here,
  // since this is the only place a download passes through. (The counter's "mac" names the build:
  // apple_silicon, intel, windows or other, kept under that name so the dashboards' earlier counts
  // still add up.)
  app.get("/downloads/:file{.+\\.(dmg|exe)}", async (c) => {
    const file = c.req.param("file");
    nameRouteAs(c, "(website download)");
    if (!/^[\w-][\w.-]*\.(dmg|exe)$/.test(file)) return c.notFound();
    const counted = () => {
      if (c.req.method !== "GET") return;
      const mac = !/^glassine/i.test(file) ? "other" : /\.exe$/i.test(file) ? "windows" : /intel|x64|x86/i.test(file) ? "intel" : "apple_silicon";
      measure.downloads.add(1, { mac, visitor: visitorOf(c.req.raw.headers) });
    };
    c.header("Cache-Control", "no-store");
    if (bucket) {
      const key = DOWNLOADS + file;
      try {
        if (!(Date.now() - (found.get(key) ?? 0) < 60_000)) {
          if (!(await bucket.has(key))) return c.notFound();
          found.set(key, Date.now());
        }
        const link = await bucket.link(key, LINK_SECONDS);
        counted();
        return c.redirect(link, 302);
      } catch (e) {
        console.error(`[site] couldn't send ${file} from the bucket:`, (e as Error).message);
        return unavailable(c);
      }
    }
    if (!config.downloadsOrigin) return unavailable(c);
    counted();
    return c.redirect(`${config.downloadsOrigin}/downloads/${encodeURIComponent(file)}`, 302);
  });

  // The list of builds (version, sizes, checksums) the Downloads page and Windows' updater read:
  // from beside the installers, kept for a minute.
  const readList = async (): Promise<string> => {
    let body: string;
    if (bucket) {
      const res = await bucket.get(DOWNLOADS + "manifest.json");
      if (!res) throw new Error(`the bucket has no ${DOWNLOADS}manifest.json`);
      body = await res.text();
    } else {
      if (!config.downloadsOrigin) throw new Error("there's no bucket, and DOWNLOADS_ORIGIN isn't set");
      const r = await fetch(`${config.downloadsOrigin}/downloads/manifest.json`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error(`${r.status}`);
      body = await r.text();
    }
    JSON.parse(body);
    return body;
  };
  app.get("/downloads/manifest.json", async (c) => {
    nameRouteAs(c, "(website downloads list)");
    if (!manifest || Date.now() - manifest.at > 60_000) {
      try {
        manifest = { at: Date.now(), body: await readList() };
      } catch (e) {
        console.error("[site] couldn't read the downloads list:", (e as Error).message);
        if (!manifest) return c.json({ error: "The list of downloads isn't available right now." }, 502);
      }
    }
    return c.body(manifest.body, 200, { "Content-Type": MIME[".json"], "Cache-Control": "public, max-age=60" });
  });

  // Glassine's design library: the pictures and studies its design guide cites (the app's MCP tool
  // board_design_guide fetches one when an agent asks for it). They're in the bucket under design/,
  // listed in design/manifest.json, put there by scripts/deploy-design-library.mjs. Each one is sent
  // as a link into the bucket, like the installers; only what the list names can be reached.
  let design: { at: number; files: Set<string> } | null = null;
  const designFiles = async (): Promise<Set<string>> => {
    if (design && Date.now() - design.at < 5 * 60_000) return design.files;
    try {
      const res = await bucket!.get(DESIGN + "manifest.json");
      if (!res) throw new Error(`the bucket has no ${DESIGN}manifest.json`);
      const list = (await res.json()) as { files?: Record<string, unknown> };
      design = { at: Date.now(), files: new Set(Object.keys(list.files ?? {})) };
    } catch (e) {
      // Keep using the list we had; without one, nothing can be found.
      if (!design) throw e;
      console.error("[site] couldn't read the design library's list:", (e as Error).message);
      design.at = Date.now();
    }
    return design.files;
  };
  app.get("/design/:path{.+}", async (c) => {
    nameRouteAs(c, "(design library)");
    const rel = c.req.param("path");
    if (!DESIGN_PATH.test(rel)) return c.notFound();
    if (!bucket) return c.text("The design library isn't available on this server.", 503);
    try {
      if (!(await designFiles()).has(rel)) return c.notFound();
      const link = await bucket.link(DESIGN + rel, LINK_SECONDS);
      if (c.req.method === "GET") measure.designReads.add(1, { kind: /\.(jpe?g|png|webp)$/i.test(rel) ? "picture" : "text" });
      c.header("Cache-Control", "no-store");
      return c.redirect(link, 302);
    } catch (e) {
      console.error(`[site] couldn't send design/${rel} from the bucket:`, (e as Error).message);
      return c.text("The design library isn't available right now. Try again in a minute.", 503);
    }
  });

  // A folder without its slash: add it, so the page's relative links resolve inside it.
  app.get("/downloads", (c) => {
    nameRouteAs(c, "(website page)");
    return c.redirect("/downloads/", 301);
  });
  app.get("/downloads/windows", (c) => {
    nameRouteAs(c, "(website page)");
    return c.redirect("/downloads/windows/", 301);
  });

  // Everything else. Its requests are named for what they were, so the app's own routes stand apart
  // in the dashboards: pages (counted as views), and files (pictures, styles, scripts, and addresses
  // that aren't anything, mostly scanners).
  app.get("*", async (c) => {
    const hit = await siteFile(c.req.path);
    const isPage = Boolean(hit?.type.startsWith("text/html"));
    nameRouteAs(c, isPage ? "(website page)" : "(website file)");
    if (!hit) return c.notFound();
    if (isPage && c.req.method === "GET" && !prefetched(c.req.raw.headers)) {
      const rel = path.relative(SITE_DIR, hit.file).split(path.sep).join("/");
      const page = rel === "index.html" ? "home" : rel.replace(/(\/index)?\.html$/, "");
      measure.siteViews.add(1, { page, visitor: visitorOf(c.req.raw.headers) });
    }
    const body = await readFile(hit.file);
    // Pages are checked each time; pictures, styles and scripts keep for an hour.
    const cache = isPage ? "no-cache" : "public, max-age=3600";
    return c.body(body, 200, { "Content-Type": hit.type, "Cache-Control": cache });
  });

  return app;
}
