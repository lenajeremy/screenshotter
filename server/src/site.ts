/**
 * The website at the root of glassine.thesunset.live: the landing page at `/`, its pictures, styles
 * and scripts, and the Downloads page. The files are the repo's site/, copied into server/site by
 * scripts/site.mjs. The installers stay on the glassine-landing project (they're hundreds of MB and
 * are released with the app), so their addresses here send the browser there, and the Downloads
 * page's list of builds is read from there so it always matches what's there.
 *
 * Routes the server's own pages and API answer (/api, /b, /web, /signin, /boards...) come first; this
 * only answers what's left.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import type { Config } from "./config.js";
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

export function siteRoutes(config: Config) {
  const app = new Hono();
  let manifest: { at: number; body: string } | null = null;

  // The installers: sent from glassine-landing, where each release puts them. Counted here, since
  // this is the only place a download passes through.
  // The Mac's disk images and Windows' installer. (The counter's "mac" names the build: apple_silicon,
  // intel, windows or other, kept under that name so the dashboards' earlier counts still add up.)
  app.get("/downloads/:file{.+\\.(dmg|exe)}", (c) => {
    const file = c.req.param("file");
    nameRouteAs(c, "(website download)");
    if (c.req.method === "GET") {
      const mac = !/^glassine/i.test(file) ? "other" : /\.exe$/i.test(file) ? "windows" : /intel|x64|x86/i.test(file) ? "intel" : "apple_silicon";
      measure.downloads.add(1, { mac, visitor: visitorOf(c.req.raw.headers) });
    }
    return c.redirect(`${config.downloadsOrigin}/downloads/${encodeURIComponent(file)}`, 302);
  });

  // The list of builds (version, sizes, checksums) the Downloads page shows: read from beside the
  // installers, kept for a minute.
  app.get("/downloads/manifest.json", async (c) => {
    nameRouteAs(c, "(website downloads list)");
    if (!manifest || Date.now() - manifest.at > 60_000) {
      try {
        const r = await fetch(`${config.downloadsOrigin}/downloads/manifest.json`, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error(`${r.status}`);
        manifest = { at: Date.now(), body: await r.text() };
      } catch (e) {
        console.error("[site] couldn't read the downloads list:", (e as Error).message);
        if (!manifest) return c.json({ error: "The list of downloads isn't available right now." }, 502);
      }
    }
    return c.body(manifest.body, 200, { "Content-Type": MIME[".json"], "Cache-Control": "public, max-age=60" });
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
