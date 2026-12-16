/**
 * The server's settings, from its environment. In production (on Pier) they're the project's
 * variables; locally, a .env file or the shell.
 */
import type { BucketConfig } from "./files.js";

export interface Config {
  port: number;
  /** Where people reach the server, e.g. https://glassine.thesunset.live (sign-in links, the Mac's sign-in page). */
  baseUrl: string;
  databaseUrl: string;
  /** Signs sessions and cookies: 32+ random characters, kept secret. */
  secret: string;
  google?: { clientId: string; clientSecret: string };
  /** Sending sign-in codes and invitations by email (Resend). Without it, they're printed in the log. */
  mail?: { resendKey: string; from: string };
  /** Origins the app's pages are opened from (the Mac app's local engine), allowed to call the API. */
  trustedOrigins: string[];
  /** AI image generation providers configured on the server (GPT Image + Gemini Nano Banana). */
  images: {
    openaiKey?: string;
    openaiBaseUrl: string;
    openaiModel?: string;
    geminiKey?: string;
    geminiBaseUrl: string;
    geminiModel?: string;
  };
  production: boolean;
  /**
   * Plans. "preview" (PLANS=preview, the default while Glassine is being tested): every signed-in
   * account has Pro, teams are free to start and every team has Team. "enforce" (PLANS=enforce):
   * each account and team has what its plan in the database says. PLANS_GRACE_UNTIL (a date):
   * once enforced, teams started during the preview keep Team until then.
   */
  plans: { mode: "preview" | "enforce"; graceUntil?: Date };
  /** Tool calls a month each person's connected apps may make (MCP_CALLS_PER_MONTH; mcp/allowance.ts). */
  mcpCallsPerMonth: number;
  /**
   * Where board files keep their bytes: the project's bucket on Pier (STORAGE_BUCKET, _ENDPOINT,
   * _ACCESS_KEY_ID, _SECRET_ACCESS_KEY, _REGION, which Pier sets). Without it, Postgres.
   */
  bucket?: BucketConfig;
  /**
   * Where the installers and their list are when the server has no bucket (DOWNLOADS_ORIGIN, a host
   * with /downloads/…). With a bucket they're in it, under downloads/ (site.ts). Empty: nowhere.
   */
  downloadsOrigin: string;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  const port = Number(env.PORT || 8080);
  const baseUrl = (env.BASE_URL || `http://localhost:${port}`).replace(/\/$/, "");
  const databaseUrl = env.DATABASE_URL || "";
  if (!databaseUrl) throw new Error("DATABASE_URL isn't set: the server keeps accounts, teams and boards in Postgres.");
  const secret = env.AUTH_SECRET || env.BETTER_AUTH_SECRET || "";
  if (production && secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 random characters in production.");
  const openaiKey = env.OPENAI_API_KEY?.trim() || undefined;
  const geminiKey =
    env.GEMINI_API_KEY?.trim() ||
    env.GOOGLE_API_KEY?.trim() ||
    env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    undefined;
  const mode = (env.PLANS || "preview").trim().toLowerCase();
  if (mode !== "preview" && mode !== "enforce") throw new Error(`PLANS must be "preview" or "enforce", not "${env.PLANS}".`);
  const grace = env.PLANS_GRACE_UNTIL?.trim() ? new Date(env.PLANS_GRACE_UNTIL.trim()) : undefined;
  if (grace && Number.isNaN(grace.getTime())) throw new Error(`PLANS_GRACE_UNTIL isn't a date: "${env.PLANS_GRACE_UNTIL}".`);
  const mcpCallsPerMonth = Number(env.MCP_CALLS_PER_MONTH?.trim() || 100_000);
  if (!Number.isInteger(mcpCallsPerMonth) || mcpCallsPerMonth < 1) throw new Error(`MCP_CALLS_PER_MONTH must be a whole number above 0, not "${env.MCP_CALLS_PER_MONTH}".`);
  const bucketName = env.STORAGE_BUCKET?.trim();
  let bucket: BucketConfig | undefined;
  if (bucketName) {
    const endpoint = env.STORAGE_ENDPOINT?.trim() || env.AWS_ENDPOINT_URL_S3?.trim();
    const accessKeyId = env.STORAGE_ACCESS_KEY_ID?.trim() || env.AWS_ACCESS_KEY_ID?.trim();
    const secretAccessKey = env.STORAGE_SECRET_ACCESS_KEY?.trim() || env.AWS_SECRET_ACCESS_KEY?.trim();
    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new Error("STORAGE_BUCKET is set, so STORAGE_ENDPOINT, STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY must be too.");
    }
    bucket = { bucket: bucketName, endpoint, accessKeyId, secretAccessKey, region: env.STORAGE_REGION?.trim() || env.AWS_REGION?.trim() || "auto" };
  }
  return {
    ...(bucket ? { bucket } : {}),
    plans: { mode, ...(grace ? { graceUntil: grace } : {}) },
    mcpCallsPerMonth,
    port,
    baseUrl,
    databaseUrl,
    downloadsOrigin: (env.DOWNLOADS_ORIGIN?.trim() || "").replace(/\/$/, ""),
    secret: secret || "development-only-secret-not-for-production-use",
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : undefined,
    mail: env.RESEND_API_KEY && env.MAIL_FROM ? { resendKey: env.RESEND_API_KEY, from: env.MAIL_FROM } : undefined,
    trustedOrigins: [baseUrl, ...(env.TRUSTED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean)],
    images: {
      openaiKey,
      openaiBaseUrl: (env.OPENAI_BASE_URL?.trim() || "https://api.openai.com").replace(/\/$/, ""),
      openaiModel: env.OPENAI_IMAGE_MODEL?.trim() || undefined,
      geminiKey,
      geminiBaseUrl: (env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com").replace(/\/$/, ""),
      geminiModel: env.GEMINI_IMAGE_MODEL?.trim() || undefined,
    },
    production,
  };
}
