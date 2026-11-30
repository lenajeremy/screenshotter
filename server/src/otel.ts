/**
 * OpenTelemetry, started before the server loads: node --import ./dist/otel.js dist/main.js.
 *
 * With traces, metrics and logs on for the Pier server, every deployment gets
 * OTEL_EXPORTER_OTLP_ENDPOINT, the token, the service name and the environment. Then this sends:
 * - a trace for each request, joined to the one Pier's router starts, with a span for each
 *   Postgres query and each call out (the bucket, OpenAI, Gemini, Resend);
 * - metrics, every 15 seconds: how long requests take by route, how Postgres and the services the
 *   server calls answer, the server's memory, CPU and event-loop delay, and Glassine's own
 *   (telemetry.ts). Not the rest of Node's insides or the pool's bookkeeping;
 * - logs: nothing over OTLP. Pier reads what the server prints, which becomes JSON lines with
 *   their level and trace.
 * Without the variable (this computer, the tests) this does nothing.
 */
import { register } from "node:module";

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT && process.env.OTEL_SDK_DISABLED !== "true") {
  // Postgres and http are patched as they load, including from ES modules; only modules an
  // instrumentation asks for are wrapped.
  const { createAddHookMessageChannel } = await import("import-in-the-middle");
  const { registerOptions, waitForAllMessagesAcknowledged } = createAddHookMessageChannel();
  register("import-in-the-middle/hook.mjs", import.meta.url, registerOptions);

  process.env.OTEL_METRIC_EXPORT_INTERVAL ??= "15000";
  process.env.OTEL_LOGS_EXPORTER ??= "none";

  const { NodeSDK } = await import("@opentelemetry/sdk-node");
  const { HttpInstrumentation } = await import("@opentelemetry/instrumentation-http");
  const { PgInstrumentation } = await import("@opentelemetry/instrumentation-pg");
  const { UndiciInstrumentation } = await import("@opentelemetry/instrumentation-undici");
  const { AggregationType } = await import("@opentelemetry/sdk-metrics");

  const sdk = new NodeSDK({
    instrumentations: [
      // Pier's health checks are no one's request; the server's own calls out go through fetch
      // (below), so http's are only the exporter sending this.
      new HttpInstrumentation({ ignoreIncomingRequestHook: (req) => req.url === "/health", disableOutgoingRequestInstrumentation: true }),
      // A span per query, with its text ($1 placeholders, never the values), but not the pool's connects.
      new PgInstrumentation({ ignoreConnectSpans: true }),
      // fetch: the bucket, the image providers and Resend, each by its address.
      new UndiciInstrumentation(),
    ],
    // The query durations stay; the pool's connection counts go.
    views: [{ instrumentName: "db.client.connection.*", aggregation: { type: AggregationType.DROP } }],
  });
  sdk.start();
  await waitForAllMessagesAcknowledged();

  const { jsonConsole, keepTelemetry, watchProcess, zeroCounters } = await import("./telemetry.js");
  keepTelemetry(sdk);
  watchProcess();
  zeroCounters();
  jsonConsole();
}
