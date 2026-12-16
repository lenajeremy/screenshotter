/**
 * What the server measures, for Pier's Analytics (Metrics, Traces, Logs and Dashboards).
 *
 * otel.ts starts OpenTelemetry before anything else loads, when Pier gives the deployment
 * OTEL_EXPORTER_OTLP_ENDPOINT. Without it (this computer, the tests) the meters below are no-ops and
 * nothing is sent. Request durations by route, Postgres query durations and the calls out (the
 * bucket, OpenAI, Gemini, Resend) come from the instrumentations; these are Glassine's own.
 *
 * In Prometheus a name's dots become underscores, a counter gains _total and a unit its word:
 * glassine.live.changes → glassine_live_changes_total, glassine.images.duration (s) →
 * glassine_images_duration_seconds_bucket / _sum / _count.
 */
import { monitorEventLoopDelay } from "node:perf_hooks";
import { format } from "node:util";
import { context, isSpanContextValid, metrics, propagation, ROOT_CONTEXT, SpanStatusCode, trace, type Attributes, type Span } from "@opentelemetry/api";
import { getRPCMetadata, RPCType, suppressTracing } from "@opentelemetry/core";
import type { Context } from "hono";
import { matchedRoutes } from "hono/route";
import type pg from "pg";

/** The running SDK, set by otel.ts; unset when nothing is sent. */
let sdk: { shutdown(): Promise<void> } | undefined;

const meter = metrics.getMeter("glassine");
const tracer = trace.getTracer("glassine");

const seconds = (name: string, description: string, buckets: number[]) => meter.createHistogram(name, { description, unit: "s", advice: { explicitBucketBoundaries: buckets } });
const MB = 1 << 20;

export const measure = {
  liveJoins: meter.createCounter("glassine.live.joins", { description: "Connections to live boards, by how they went (ok, unauthorized, forbidden, missing, failed) and who (person, agent)" }),
  liveChanges: meter.createCounter("glassine.live.changes", { description: "Changes kept on live boards, by who made them (person, agent)" }),
  liveRejects: meter.createCounter("glassine.live.rejects", { description: "Changes refused on live boards, by why (view_only, invalid)" }),
  liveResyncs: meter.createCounter("glassine.live.resyncs", { description: "Live boards sent back to reload, by why (conflict: another server took a revision; failed: a change couldn't be kept)" }),
  snapshotDuration: seconds("glassine.live.snapshot.duration", "Time to write an open board's whole document to Postgres", [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]),
  snapshotSize: meter.createHistogram("glassine.live.snapshot.size", { description: "Size of the board documents written to Postgres", unit: "By", advice: { explicitBucketBoundaries: [16 << 10, 64 << 10, 256 << 10, MB, 4 * MB, 16 * MB, 64 * MB] } }),
  snapshotFailures: meter.createCounter("glassine.live.snapshot.failures", { description: "Board documents Postgres wouldn't take" }),
  filesStored: meter.createCounter("glassine.files.stored", { description: "Files kept for boards, new ones only (where: bucket, postgres; kind: image, video, font, other)" }),
  filesStoredSize: meter.createCounter("glassine.files.stored.size", { description: "Bytes of the new files kept for boards", unit: "By" }),
  filesServed: meter.createCounter("glassine.files.served", { description: "Board files sent, by where from (bucket, postgres) and the status" }),
  images: meter.createCounter("glassine.images.generations", { description: "AI images asked for, by provider, model and result (ok, failed)" }),
  imageDuration: seconds("glassine.images.duration", "Time an AI image took, from asking the provider to having it", [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180]),
  mail: meter.createCounter("glassine.mail.sent", { description: "Emails, by kind (code, invite, digest) and result (sent, failed, outbox)" }),
  signups: meter.createCounter("glassine.auth.signups", { description: "New accounts" }),
  signins: meter.createCounter("glassine.auth.signins", { description: "New sessions: sign-ins on the web, the Mac app and with Google" }),
  comments: meter.createCounter("glassine.comments.posted", { description: "Comments posted, by kind (thread, reply) and who (person, agent)" }),
  mcpCalls: meter.createCounter("glassine.mcp.calls", { description: "Tools used by connected AI apps, by tool, app (chatgpt, claude, agent) and result (ok, failed)" }),
  mcpDuration: seconds("glassine.mcp.duration", "How long each of those took, by tool", [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 180]),
  siteViews: meter.createCounter("glassine.site.views", { description: "Website pages opened, by page (home, downloads) and visitor (person, bot)" }),
  downloads: meter.createCounter("glassine.downloads", { description: "Installer downloads started, by build (mac: apple_silicon, intel, windows, other) and visitor (person, bot)" }),
  designReads: meter.createCounter("glassine.design.reads", { description: "Files of the design library sent to agents' design guide, by kind (picture, text)" }),
  boardOpens: meter.createCounter("glassine.web.board.opens", {
    description: "Board links opened in a browser, by result (ok, unavailable: private, turned off or gone), how the person gets in (owner, team, invited, link), signed in or not, and visitor (person, bot)",
  }),
};

// Link previews (Slack, iMessage, X, WhatsApp...), search engines, monitors and scripts.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|embedly|preview|curl|wget|python|httpx|go-http|okhttp|java\/|node-fetch|undici|axios|headless|lighthouse|pingdom|uptime|monitor|scan/i;

/** Whether a page was asked for by a person's browser or by a bot (a link preview, a crawler, a script). */
export function visitorOf(h: Headers): "person" | "bot" {
  const ua = h.get("user-agent") ?? "";
  return !ua || BOT.test(ua) ? "bot" : "person";
}

/** A page the browser only fetched ahead in case it's opened (Chrome's prefetch): not a visit. */
export function prefetched(h: Headers): boolean {
  return /prefetch/i.test(h.get("sec-purpose") ?? h.get("purpose") ?? "");
}

/**
 * Start the counters that count rare things at 0. Prometheus sees how much a counter grew between
 * two readings, so a counter whose first reading is already 1 (made by the first download after a
 * deploy) never shows that 1: each deploy would lose the first sign-up, download or visit. Only the
 * kinds the dashboards show, so they read 0 rather than "No data".
 */
export function zeroCounters() {
  measure.signups.add(0);
  measure.signins.add(0);
  for (const kind of ["thread", "reply"]) for (const who of ["person", "agent"]) measure.comments.add(0, { kind, who });
  for (const page of ["home", "downloads"]) measure.siteViews.add(0, { page, visitor: "person" });
  measure.siteViews.add(0, { page: "home", visitor: "bot" });
  for (const mac of ["apple_silicon", "intel"]) measure.downloads.add(0, { mac, visitor: "person" });
  for (const kind of ["picture", "text"]) measure.designReads.add(0, { kind });
  const opens: [string, string, boolean, string][] = [
    ["ok", "owner", true, "person"],
    ["ok", "team", true, "person"],
    ["ok", "invited", true, "person"],
    ["ok", "link", true, "person"],
    ["ok", "link", false, "person"],
    ["unavailable", "none", true, "person"],
    ["unavailable", "none", false, "person"],
    ["ok", "link", false, "bot"],
    ["unavailable", "none", false, "bot"],
  ];
  for (const [result, via, signed_in, visitor] of opens) measure.boardOpens.add(0, { result, via, signed_in, visitor });
}

/** What a file is, for the files metrics: its MIME type's first half. */
export function fileKind(mime: string): string {
  const top = mime.split("/")[0];
  return top === "image" || top === "video" || top === "font" ? top : mime.includes("font") ? "font" : "other";
}

/** Time something and record it in a histogram, with attributes known once it's done. */
export async function timed<T>(h: { record(v: number, a?: Attributes): void }, attrs: Attributes, run: () => Promise<T>, after?: (r: T) => Attributes): Promise<T> {
  const start = performance.now();
  try {
    const r = await run();
    h.record((performance.now() - start) / 1000, { ...attrs, ...after?.(r) });
    return r;
  } catch (e) {
    h.record((performance.now() - start) / 1000, { ...attrs, result: "failed" });
    throw e;
  }
}

/**
 * Work outside a request (a live board's change or save, a digest email) as a trace of its own, so
 * Traces shows it with its Postgres queries and calls inside. `from` is the headers of the request it
 * continues (a WebSocket's upgrade carries Pier's traceparent); without them it starts a new trace.
 */
export function traced<T>(name: string, attrs: Attributes, run: (span: Span) => Promise<T>, from?: Record<string, string | string[] | undefined>): Promise<T> {
  const parent = from ? propagation.extract(ROOT_CONTEXT, from) : ROOT_CONTEXT;
  return tracer.startActiveSpan(name, { attributes: attrs }, parent, async (span) => {
    try {
      return await run(span);
    } catch (e) {
      span.recordException(e as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: (e as Error).message });
      throw e;
    } finally {
      span.end();
    }
  });
}

/** Housekeeping (starting up, the live heartbeat, reading totals) without traces: it's no one's request. */
export function untraced<T>(run: () => T): T {
  return context.with(suppressTracing(context.active()), run);
}

/** Live boards right now: open boards, and the people and agents in them. */
export function watchLive(read: () => { boards: number; people: number; agents: number }) {
  meter.createObservableGauge("glassine.live.boards", { description: "Boards open live right now" }).addCallback((o) => o.observe(read().boards));
  meter.createObservableGauge("glassine.live.connections", { description: "Connections to live boards right now, by who (person, agent)" }).addCallback((o) => {
    const now = read();
    o.observe(now.people, { who: "person" });
    o.observe(now.agents, { who: "agent" });
  });
}

/**
 * Totals from Postgres, read every five minutes: accounts, teams, boards, files, and the people who
 * changed a board in the last day and week. Returns a function that stops reading.
 */
export function watchTotals(pool: pg.Pool): () => void {
  if (!sdk) return () => {};
  let latest: Record<string, number> | null = null;
  const read = async () => {
    try {
      const r = await untraced(() => pool.query(`select
        (select count(*) from "user") as accounts,
        (select count(*) from organization) as teams,
        (select count(*) from boards) as boards,
        (select count(*) from assets) as files,
        (select coalesce(sum(size), 0) from assets) as file_bytes,
        (select count(distinct by_user) from board_changes where at > now() - interval '1 day') as editors_day,
        (select count(distinct by_user) from board_changes where at > now() - interval '7 days') as editors_week`));
      latest = Object.fromEntries(Object.entries(r.rows[0]).map(([k, v]) => [k, Number(v)]));
    } catch (e) {
      console.error("[telemetry] couldn't read the totals:", (e as Error).message);
    }
  };
  void read();
  const timer = setInterval(read, 5 * 60_000);
  timer.unref();
  const gauge = (name: string, description: string, pick: (t: Record<string, number>) => [number, Attributes?][], unit?: string) =>
    meter.createObservableGauge(name, { description, ...(unit ? { unit } : {}) }).addCallback((o) => {
      if (latest) for (const [v, a] of pick(latest)) o.observe(v, a);
    });
  gauge("glassine.accounts", "Accounts", (t) => [[t.accounts]]);
  gauge("glassine.teams", "Teams", (t) => [[t.teams]]);
  gauge("glassine.boards", "Boards, personal and team", (t) => [[t.boards]]);
  gauge("glassine.files", "Files boards use", (t) => [[t.files]]);
  gauge("glassine.files.size", "Bytes of the files boards use", (t) => [[t.file_bytes]], "By");
  gauge("glassine.editors", "People who changed a board, in the last day or week (window: day, week)", (t) => [
    [t.editors_day, { window: "day" }],
    [t.editors_week, { window: "week" }],
  ]);
  return () => clearInterval(timer);
}

/**
 * The server itself, three numbers: memory it holds, CPU it uses, and how late it is to react (the
 * event loop's delay; above ~100 ms everything the server does waits).
 */
export function watchProcess() {
  meter.createObservableGauge("process.memory.usage", { description: "Memory the server holds (resident set size)", unit: "By" }).addCallback((o) => o.observe(process.memoryUsage.rss()));
  meter.createObservableCounter("process.cpu.time", { description: "CPU time the server has used (user and system)", unit: "s" }).addCallback((o) => {
    const u = process.cpuUsage();
    o.observe((u.user + u.system) / 1e6);
  });
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  meter.createObservableGauge("glassine.event_loop.delay", { description: "How late the server was to react, the worst 1% since the last reading (p99)", unit: "s" }).addCallback((o) => {
    if (delay.count) o.observe(delay.percentile(99) / 1e9);
    delay.reset();
  });
}

const named = new WeakMap<Request, string>();

/**
 * Give a request's route a name of its own, for a route whose pattern says nothing: the website's
 * catch-all answers pages, pictures and unknown addresses alike, so it names each "(website page)",
 * "(website file)" and so on, and dashboards can keep them apart from the app's routes.
 */
export function nameRouteAs(c: Context, name: string) {
  named.set(c.req.raw, name);
}

/**
 * Name the request's trace and metrics after the route that answered it ("GET /api/boards/:id"
 * rather than each board's address). Hono's routes are known only here; the HTTP instrumentation
 * reads the name when the response finishes.
 */
export function nameRoute(c: Context) {
  const meta = getRPCMetadata(context.active());
  if (meta?.type === RPCType.HTTP) meta.route = routeOf(c);
}

/** The name nameRoute gives a request, once it's answered. */
export function routeOf(c: Context): string {
  // The handler that answered is the last one Hono ran (routeIndex). Every route that matches the
  // address is in matchedRoutes, the website's "*" included, so the last of those isn't it. If a
  // middleware answered (a sign-in refused), the route the request was on its way to.
  const route = matchedRoutes(c)
    .slice(c.req.routeIndex)
    .find((r) => r.method !== "ALL")?.path;
  return named.get(c.req.raw) ?? route ?? "(no route)";
}


/** otel.ts hands over the SDK, so stopping the server can send what's still waiting. */
export function keepTelemetry(s: { shutdown(): Promise<void> }) {
  sdk = s;
}

/** Send what's waiting (spans, the last metrics) and stop. */
export async function stopTelemetry() {
  await sdk?.shutdown().catch((e) => console.error("[telemetry] couldn't send the last of it:", (e as Error).message));
}

/**
 * What the server prints, as one JSON line each: its level, the words, and the trace it happened in.
 * Pier reads the output into Logs, takes the level from the line and links it to the trace.
 */
export function jsonConsole() {
  const line = (level: string, stream: NodeJS.WriteStream) => (...args: unknown[]) => {
    const out: Record<string, string> = { level, msg: format(...args) };
    const span = trace.getSpanContext(context.active());
    if (span && isSpanContextValid(span)) {
      out.trace_id = span.traceId;
      out.span_id = span.spanId;
    }
    stream.write(JSON.stringify(out) + "\n");
  };
  console.log = console.info = line("info", process.stdout);
  console.debug = line("debug", process.stdout);
  console.warn = line("warn", process.stderr);
  console.error = line("error", process.stderr);
}
