/**
 * Glassine's design guide for agents: three design skills (skills/ in the repo, dist/skills in the
 * app) that agents read through board_design_guide, and the library they cite (pictures of real
 * sites and the studies of them, about 2 GB), which stays on Glassine's server and is fetched one
 * file at a time when an agent asks, then kept in the cache.
 *
 * The skills are Glassine's edition of the ones in the person's skills folder: the agent makes the
 * creative decisions itself (the direction, the concept, the assets) and explains them in comments,
 * instead of asking the person to choose at each step.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SERVER_URL } from "../cloud/client.js";
import { cacheDir } from "../util/files.js";
import { previewBase64 } from "../util/image.js";

export const GUIDE_SKILLS = ["website-design", "designer", "product-illustration"] as const;

/** The short list of what Glassine can do (Liquid Glass, shaders, vectors, components…), with how to ask for each. */
const CAPABILITIES = "glassine.md";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Where the skills are: dist/skills beside the built engine, or the repo's skills/ when run from source. */
export function guideDir(): string {
  const dirs = [process.env.GLASSINE_DESIGN_GUIDE_DIR, path.resolve(here, "../skills"), path.resolve(here, "../../skills")].filter(Boolean) as string[];
  for (const d of dirs) if (existsSync(path.join(d, "designer", "SKILL.md"))) return d;
  throw new Error("Glassine's design guide isn't installed with this copy of Glassine.");
}

/** Where the library is fetched from: Glassine's own server (GLASSINE_DESIGN_ORIGIN for tests). */
const origin = () => (process.env.GLASSINE_DESIGN_ORIGIN || DEFAULT_SERVER_URL).replace(/\/$/, "");

/** About 15,000 tokens: a long reference comes in parts, so no agent cuts it short unseen. */
const PART_CHARS = 60_000;
const PICTURE = /\.(jpe?g|png|webp)$/i;
const TEXT = /\.(md|json|html|py|txt)$/i;

/** The agent has opened the guide in this session (board_create and board_write_html stop pointing at it). */
let opened = false;
/** The agent has been given the list of what Glassine can do. */
let listed = false;
export const guideOpened = () => opened;
/** The skill read last, for a bare "references/…" path, which each of them has. */
let lastSkill: (typeof GUIDE_SKILLS)[number] | null = null;
/** The folder of the file read last, for a link to a file beside it ("critic.md"). */
let lastFolder: string | null = null;

/** Every file of the guide with this name, as guide paths. */
function filesNamed(dir: string, name: string, rel = ""): string[] {
  const out: string[] = [];
  for (const e of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...filesNamed(dir, name, r));
    else if (e.name === name) out.push(r);
  }
  return out;
}

/**
 * The illustration pages' names as the skills cite them ("Linear s04", "Stripe Connect s02"), and
 * the folders their screens are in. Slugs ("linear-app s04") work as they are.
 */
const PAGE_SLUGS: Record<string, string> = {
  "Amie": "amie-so",
  "Arc": "arc-net",
  "Attio": "attio-com",
  "Better Stack": "betterstack-com",
  "Cal.com": "cal-com",
  "Clerk": "clerk-com",
  "ClickUp": "clickup-com",
  "Things": "culturedcode-com-things",
  "Cursor": "cursor-com",
  "Customer.io": "customer-io",
  "Dub": "dub-co",
  "Hex": "hex-tech",
  "incident.io": "incident-io",
  "Linear": "linear-app",
  "Linear Agents": "linear-app-agents",
  "Linear Customer Requests": "linear-app-customer-requests",
  "Loops": "loops-so",
  "Mercury": "mercury-com",
  "Mixpanel": "mixpanel-com",
  "Neon": "neon-com",
  "Plaid": "plaid-com",
  "Polar": "polar-sh",
  "Railway": "railway-com",
  "Ramp": "ramp-com",
  "ReadMe": "readme-com",
  "Render": "render-com",
  "Resend": "resend-com",
  "Retool": "retool-com",
  "Stripe": "stripe-com",
  "Stripe Billing": "stripe-com-billing",
  "Stripe Connect": "stripe-com-connect",
  "Stripe Payments": "stripe-com-payments",
  "Stripe Radar": "stripe-com-radar",
  "Stripe Tax": "stripe-com-tax",
  "Superhuman": "superhuman-com",
  "Trigger.dev": "trigger-dev",
  "Tuple": "tuple-app",
  "Vercel": "vercel-com",
  "Vercel Observability": "vercel-com-products-observability",
  "Windsurf": "windsurf-com",
  "Campsite": "www-campsite-com",
  "Cloudflare": "www-cloudflare-com",
  "Framer": "www-framer-com",
  "GitBook": "www-gitbook-com",
  "Granola": "www-granola-ai",
  "Lemon Squeezy": "www-lemonsqueezy-com",
  "Notion AI": "www-notion-com-product-ai",
  "Notion Calendar": "www-notion-com-product-calendar",
  "Plain": "www-plain-com",
  "Raycast": "www-raycast-com",
  "Raycast Pro": "www-raycast-com-pro",
  "Shopify Editions": "www-shopify-com-editions",
  "Slash": "www-slash-com",
  "Tines": "www-tines-com",
  "Warp": "www-warp-dev",
  "Weavy": "www-weavy-ai",
  "Orb": "www-withorb-com",
  "xAI": "x-ai",
  "Zed": "zed-dev",
  "Customer Requests": "linear-app-customer-requests",
  "Radar": "stripe-com-radar",
  "Connect": "stripe-com-connect",
  "Billing": "stripe-com-billing",
  "Tax": "stripe-com-tax",
  "Payments": "stripe-com-payments",
  "Trigger": "trigger-dev",
  "Observability": "vercel-com-products-observability",
  "Agents": "linear-app-agents",
  "Notion": "www-notion-com-product-ai",
  "Shopify": "www-shopify-com-editions",
  "Lemonsqueezy": "www-lemonsqueezy-com",
  "Withorb": "www-withorb-com",
  "Linear CR": "linear-app-customer-requests",
  "Cal": "cal-com",
};
const pageKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const PAGE_BY_KEY = new Map(Object.entries(PAGE_SLUGS).map(([name, slug]) => [pageKey(name), slug]));
/** The folder of the page a citation names: its slug, or the slug of its name. */
export function pageSlug(name: string): string {
  const words = name.trim().split(/\s+/);
  // A word copied in front of the name ("Beside Linear s04") is dropped, one at a time.
  for (let i = 0; i < words.length; i++) {
    const hit = PAGE_BY_KEY.get(pageKey(words.slice(i).join(" ")));
    if (hit) return hit;
  }
  return name.trim();
}

export type GuidePath =
  | { kind: "index" }
  | { kind: "file"; rel: string; file: string }
  | { kind: "folder"; rel: string; dir: string }
  | { kind: "library"; candidates: string[] };

/** What a path given to board_design_guide names: a file of the skills, a folder of them, or files of the library to try in turn. */
export function resolveGuidePath(input: string | undefined): GuidePath {
  let p = (input ?? "").trim().replace(/^[`'"]+|[`'"]+$/g, "").replace(/\\/g, "/");
  // Paths copied from elsewhere: the person's own skills folder, a relative link in a skill.
  p = p.replace(/^.*?\/skills\/(?=(?:_research|website-design|designer|product-illustration)(?:\/|$))/, "");
  p = p.replace(/^(?:\.\.?\/)+/, "").replace(/^\/+/, "").replace(/^skills\//, "").replace(/\/+$/, "");
  p = p.replace(/^_research\//, "library/");
  if (!p) return { kind: "index" };
  if (p.split("/").some((s) => s === ".." || s === ".")) throw new Error(`"${input}" isn't a path in the design guide.`);
  const dir = guideDir();
  if (/^(glassine|capabilities|features)$/i.test(p)) return { kind: "file", rel: CAPABILITIES, file: path.join(dir, CAPABILITIES) };
  if ((GUIDE_SKILLS as readonly string[]).includes(p)) return { kind: "file", rel: `${p}/SKILL.md`, file: path.join(dir, p, "SKILL.md") };
  const inGuide = (rel: string): GuidePath | null => {
    const full = path.join(dir, ...rel.split("/"));
    if (!existsSync(full)) return null;
    return statSync(full).isDirectory() ? { kind: "folder", rel, dir: full } : { kind: "file", rel, file: full };
  };
  const direct = inGuide(p);
  if (direct) return direct;
  // "references/colour.md" as a skill links it: the skill read last, else the one skill that has it.
  if (/^(references|examples|scripts)\//.test(p)) {
    const order = lastSkill ? [lastSkill, ...GUIDE_SKILLS.filter((s) => s !== lastSkill)] : [...GUIDE_SKILLS];
    for (const s of order) {
      const hit = inGuide(`${s}/${p}`);
      if (hit) return hit;
    }
  }
  // A link to a file beside the one that links it ("critic.md"): beside the file read last, else the
  // one file of the guide with that name (the last skill's, if more than one).
  if (/^[\w][\w.+-]*\.(md|html|py)$/i.test(p)) {
    const beside = lastFolder ? inGuide(`${lastFolder}/${p}`) : null;
    if (beside) return beside;
    const named = filesNamed(dir, p);
    const pick = named.find((r) => lastSkill && r.startsWith(`${lastSkill}/`)) ?? (named.length === 1 ? named[0] : undefined);
    if (pick) return inGuide(pick)!;
  }
  // A 2x screen of an illustration page, cited "stripe-com s03".
  const screen = /^(.+?)\s+s(\d{1,3})$/i.exec(p);
  if (screen) return { kind: "library", candidates: [`library/mockups/sites/${pageSlug(screen[1])}/screens/s${screen[2].padStart(2, "0")}.jpg`] };
  if (p.startsWith("samples/")) return { kind: "library", candidates: [`designer/${p}`] };
  if (p.startsWith("examples/")) return { kind: "library", candidates: [`product-illustration/${p}`] };
  if (/^(library|designer|product-illustration|website-design)\//.test(p)) return { kind: "library", candidates: [p] };
  if (/^(styles|mockups)\//.test(p)) return { kind: "library", candidates: [`library/${p}`] };
  // A site's name alone: all its frames (or screens) on one sheet.
  if (/^[\w][\w.+-]*$/.test(p) && !PICTURE.test(p) && !TEXT.test(p))
    return { kind: "library", candidates: [`library/styles/sites/${p}/frames-sheet.jpg`, `library/mockups/sites/${pageSlug(p)}/screens-sheet.jpg`] };
  // "air/frames/0020.jpg", "air/analysis.md", "stripe-com/illustrations.md": a style site's, else an illustration page's.
  const [first, ...rest] = p.split("/");
  return { kind: "library", candidates: [`library/styles/sites/${p}`, `library/mockups/sites/${[pageSlug(first), ...rest].join("/")}`] };
}

/** A file of the library, from the cache or Glassine's server; null when the library hasn't got it. */
export async function fetchLibraryFile(rel: string): Promise<string | null> {
  const file = path.join(process.env.GLASSINE_DESIGN_CACHE || cacheDir("design-library"), ...rel.split("/"));
  if (existsSync(file)) return file;
  let res: Response;
  try {
    res = await fetch(`${origin()}/design/${rel.split("/").map(encodeURIComponent).join("/")}`, { signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    throw new Error(`Couldn't reach Glassine's server for the design library (${(e as Error).message}). The skills themselves work offline; their pictures need the internet the first time.`);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Glassine's server couldn't send ${rel} from the design library (${res.status}). Try again in a minute.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.part`;
  await writeFile(tmp, bytes);
  await rename(tmp, file);
  return file;
}

type Part = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

/** A long text in parts of about 15,000 tokens, cut at a line break. */
function paged(label: string, body: string, part = 1): Part[] {
  if (body.length <= PART_CHARS) return [{ type: "text", text: body }];
  const parts: string[] = [];
  for (let at = 0; at < body.length; ) {
    let end = Math.min(body.length, at + PART_CHARS);
    if (end < body.length) {
      const nl = body.lastIndexOf("\n", end);
      if (nl > at + PART_CHARS / 2) end = nl + 1;
    }
    parts.push(body.slice(at, end));
    at = end;
  }
  const n = Math.min(Math.max(1, part), parts.length);
  const more = n < parts.length ? ` Read on with board_design_guide { path: "${label}", part: ${n + 1} }.` : "";
  return [{ type: "text", text: `(${label}: part ${n} of ${parts.length}.${more})\n\n${parts[n - 1]}` }];
}

function describeSkill(name: string): string {
  const raw = readFileSync(path.join(guideDir(), name, "SKILL.md"), "utf8");
  return /^description:\s*(.+)$/m.exec(raw)?.[1]?.trim() ?? "";
}

const capabilities = () => readFileSync(path.join(guideDir(), CAPABILITIES), "utf8").trim();

function index(): string {
  const skills = GUIDE_SKILLS.map((s) => `- ${s}: ${describeSkill(s)}`).join("\n");
  return `Glassine's design guide: how to make designs that are beautiful and specific to the product, not generic or templated. You make the creative decisions yourself (the direction, the idea, the assets) and explain each one in a board comment; the person steers with comments.

The skills:
${skills}

Read one with board_design_guide { path: "website-design" }; its references with their paths, e.g. { path: "designer/references/colour.md" }. Read a reference when your step needs it, not all at the start: together they are long.

The library the skills cite, fetched from Glassine's server when you ask (and kept on this computer after):
- a frame of a site's scroll recording, one a second: "air/frames/0020.jpg" (20 s in); the site's full page "air/page.jpg", its first screen "air/hero.jpg", all its frames on one sheet "air", its study "air/analysis.md"
- a 2x screen of a page whose product illustrations were studied: "stripe-com s03" (with its computed CSS: "stripe-com/screens/s03.json"); the page's study "stripe-com/illustrations.md"; all its screens "stripe-com"
- a style's sample sheet: "samples/glass.jpg" (the 17 at once: "samples/_overview.jpg"); a style's full study "styles/analysis/styles/glass.md"
- pictures of the guide's worked examples: "examples/node-graph.png"
Look at pictures one at a time and small (maxEdge), and don't open the same one twice.

${capabilities()}`;
}

/** What board_design_guide answers. */
export async function readGuide(a: { path?: string; part?: number; maxEdge?: number }): Promise<Part[]> {
  opened = true;
  const where = resolveGuidePath(a.path);
  if (where.kind === "index") {
    listed = true;
    return [{ type: "text", text: index() }];
  }
  if (where.kind === "folder") {
    const list: string[] = [];
    const walk = (dir: string, rel: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
        if (e.name.startsWith(".")) continue;
        if (e.isDirectory()) walk(path.join(dir, e.name), `${rel}/${e.name}`);
        else list.push(`${rel}/${e.name}`);
      }
    };
    walk(where.dir, where.rel);
    return [{ type: "text", text: `${where.rel}/ holds:\n${list.map((f) => `- ${f}`).join("\n")}` }];
  }
  if (where.kind === "file") {
    const skill = where.rel.split("/")[0];
    if ((GUIDE_SKILLS as readonly string[]).includes(skill)) lastSkill = skill as (typeof GUIDE_SKILLS)[number];
    lastFolder = where.rel.split("/").slice(0, -1).join("/") || null;
    if (!TEXT.test(where.file)) throw new Error(`${where.rel} isn't a text file of the guide.`);
    // A script is run from where it is: say where that is.
    const body = readFileSync(where.file, "utf8");
    const out = paged(where.rel, /\.py$/i.test(where.file) ? `(This script is at ${where.file}: run it from there.)\n\n${body}` : body, a.part);
    // Most agents go straight to a skill: what Glassine can do comes with the first thing they read.
    if (!listed && where.rel !== CAPABILITIES) out.push({ type: "text", text: `Also from Glassine's design guide ({ path: "glassine" }), so you know what you have to work with:\n\n${capabilities()}` });
    listed = true;
    return out;
  }
  for (const rel of where.candidates) {
    const file = await fetchLibraryFile(rel);
    if (!file) continue;
    if (PICTURE.test(rel)) {
      const edge = Math.min(2000, Math.max(200, Math.round(a.maxEdge ?? 1200)));
      return [
        { type: "text", text: `${rel} (shown at most ${edge}px on its long edge; the file is at ${file}, for a mood board's <img src>).` },
        { type: "image", data: await previewBase64(file, edge), mimeType: "image/jpeg" },
      ];
    }
    return paged(a.path!.trim(), readFileSync(file, "utf8"), a.part);
  }
  throw new Error(
    `The design guide has nothing at "${a.path}". board_design_guide with no path lists what's there: a skill ("designer"), one of its files ("designer/references/colour.md"), or the library ("air/frames/0020.jpg", "stripe-com s03", "samples/glass.jpg").`,
  );
}
