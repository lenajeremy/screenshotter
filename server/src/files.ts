/**
 * Where board files (pictures, videos and fonts) keep their bytes.
 *
 * On Pier, a bucket on Cloudflare R2: a deployment gets STORAGE_BUCKET, STORAGE_ENDPOINT,
 * STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY and STORAGE_REGION when the project has a bucket
 * linked to it. Without them (on this computer, in the tests, on a preview with no bucket) the bytes
 * stay in Postgres, in assets.bytes, as they always did.
 *
 * The assets table is the index either way: scope, hash, type and size, with bytes null once the
 * file is in the bucket. Boards keep their /api/... links; the server checks who may see a file,
 * then streams it from wherever it is. A server with a bucket moves any files still in Postgres
 * into it when it starts, one at a time, checking each against the MD5 R2 answers with.
 */
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";
import type pg from "pg";
import { fileKind, measure } from "./telemetry.js";

export interface BucketConfig {
  bucket: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

/** A file's key in the bucket: teams/<team>/<hash> or users/<user>/<hash>. */
export function assetKey(scope: string, hash: string): string {
  return scope.startsWith("u:") ? `users/${scope.slice(2)}/${hash}` : `teams/${scope}/${hash}`;
}

/** An S3 bucket (R2 on Pier), reached with SigV4-signed requests. */
export class Bucket {
  private aws: AwsClient;
  constructor(readonly cfg: BucketConfig) {
    // A few quick retries on 5xx and 429; a long wait would hold a picture up.
    this.aws = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, service: "s3", region: cfg.region || "auto", retries: 3 });
  }

  private url(key: string): string {
    return `${this.cfg.endpoint.replace(/\/$/, "")}/${encodeURIComponent(this.cfg.bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** Store a file, and check the bucket kept exactly these bytes (R2 answers a plain PUT with their MD5). */
  async put(key: string, bytes: Buffer, mime: string): Promise<void> {
    // The body's SHA-256 is signed too, so the bucket turns away anything that changed on the way.
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const res = await this.aws.fetch(this.url(key), {
      method: "PUT",
      body: new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength),
      headers: { "Content-Type": mime, "X-Amz-Content-Sha256": sha256 },
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) throw new Error(`The bucket refused ${key} (${res.status}${text ? `: ${text.slice(0, 200)}` : ""}).`);
    const etag = res.headers.get("etag")?.replace(/"/g, "");
    const md5 = createHash("md5").update(bytes).digest("hex");
    if (etag && /^[a-f0-9]{32}$/i.test(etag) && etag.toLowerCase() !== md5) {
      throw new Error(`The bucket kept something other than ${key} (its MD5 is ${etag}, the file's ${md5}).`);
    }
  }

  /** Remove a file. One that's already gone is fine. */
  async delete(key: string): Promise<void> {
    // The (empty) body's SHA-256 is signed, as on a PUT, rather than left unsigned.
    const res = await this.aws.fetch(this.url(key), { method: "DELETE", headers: { "X-Amz-Content-Sha256": createHash("sha256").update("").digest("hex") } });
    const text = await res.text().catch(() => "");
    if (!res.ok && res.status !== 404) throw new Error(`The bucket couldn't remove ${key} (${res.status}${text ? `: ${text.slice(0, 200)}` : ""}).`);
  }

  /** A file's response (200, or 206 / 416 for a range), or null when the bucket has no such file. */
  async get(key: string, range?: string): Promise<Response | null> {
    const res = await this.aws.fetch(this.url(key), { headers: range ? { Range: range } : {} });
    if (res.status === 404) {
      await res.body?.cancel();
      return null;
    }
    if (!res.ok && res.status !== 416) {
      const text = await res.text().catch(() => "");
      throw new Error(`The bucket couldn't give ${key} (${res.status}${text ? `: ${text.slice(0, 200)}` : ""}).`);
    }
    return res;
  }

  /** Whether the bucket has a file. */
  async has(key: string): Promise<boolean> {
    const res = await this.aws.fetch(this.url(key), { method: "HEAD" });
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`The bucket couldn't look for ${key} (${res.status}).`);
    return true;
  }

  /**
   * A link anyone can fetch a file from for the next `seconds` (a presigned GET), so a big file
   * (an installer) goes to the browser straight from the bucket instead of through this server.
   */
  async link(key: string, seconds: number): Promise<string> {
    const url = new URL(this.url(key));
    url.searchParams.set("X-Amz-Expires", String(seconds));
    return (await this.aws.sign(url.toString(), { method: "GET", aws: { signQuery: true } })).url;
  }
}

function stored(where: "bucket" | "postgres", mime: string, size: number) {
  measure.filesStored.add(1, { where, kind: fileKind(mime) });
  measure.filesStoredSize.add(size, { where, kind: fileKind(mime) });
}

/** Any number fits; it only has to be the same in every copy of the server. */
const MOVE_LOCK = 774_211;

export class Files {
  constructor(
    private pool: pg.Pool,
    readonly bucket?: Bucket,
  ) {}

  /** Keep a file (content-addressed: a file already kept in this scope isn't sent again). */
  async keep(scope: string, hash: string, mime: string, bytes: Buffer): Promise<void> {
    if (!this.bucket) {
      const r = await this.pool.query(`insert into assets (team_id, hash, mime, size, bytes) values ($1, $2, $3, $4, $5) on conflict do nothing`, [scope, hash, mime, bytes.length, bytes]);
      if (r.rowCount) stored("postgres", mime, bytes.length);
      return;
    }
    const have = await this.pool.query(`select 1 from assets where team_id = $1 and hash = $2`, [scope, hash]);
    if (have.rows[0]) return;
    // The file first, then its row, so a row never names a file the bucket hasn't got.
    await this.bucket.put(assetKey(scope, hash), bytes, mime);
    await this.pool.query(`insert into assets (team_id, hash, mime, size, bytes) values ($1, $2, $3, $4, null) on conflict do nothing`, [scope, hash, mime, bytes.length]);
    stored("bucket", mime, bytes.length);
  }

  /**
   * Forget every file kept in a scope (a team that was deleted): their rows, then their bytes in the
   * bucket. Returns how many there were. A file the bucket won't remove is logged and left there,
   * with no row naming it.
   */
  async forget(scope: string): Promise<number> {
    const r = await this.pool.query<{ hash: string }>(`delete from assets where team_id = $1 returning hash`, [scope]);
    if (this.bucket) {
      for (const { hash } of r.rows) {
        await this.bucket.delete(assetKey(scope, hash)).catch((e) => console.error("[files]", (e as Error).message));
      }
    }
    return r.rowCount ?? 0;
  }

  /** Count a file's age from now: one kept earlier is wanted again (the same picture exported twice). */
  async renew(scope: string, hash: string): Promise<void> {
    await this.pool.query(`update assets set created_at = now() where team_id = $1 and hash = $2`, [scope, hash]);
  }

  /** Forget files kept longer than `ms` in scopes that start with `prefix` (pictures exported over MCP). */
  async forgetOlder(prefix: string, ms: number): Promise<number> {
    const r = await this.pool.query<{ team_id: string; hash: string }>(`delete from assets where starts_with(team_id, $1) and created_at < now() - $2 * interval '1 millisecond' returning team_id, hash`, [prefix, ms]);
    if (this.bucket) for (const { team_id, hash } of r.rows) await this.bucket.delete(assetKey(team_id, hash)).catch((e) => console.error("[files]", (e as Error).message));
    return r.rowCount ?? 0;
  }

  /** A file as the response to a request for it, or null when there's no such file. */
  async send(scope: string, hash: string, range?: string): Promise<Response | null> {
    const r = await this.pool.query<{ mime: string; bytes: Buffer | null }>(`select mime, bytes from assets where team_id = $1 and hash = $2`, [scope, hash]);
    const row = r.rows[0];
    if (!row) return null;
    const headers = new Headers({ "Content-Type": row.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
    // Opened by its own address, an SVG is a page on this site: without this its scripts would run as
    // whoever opened it. As a picture on a board it's drawn the same.
    if (!/^(image\/(?!svg)|video\/|font\/)/.test(row.mime)) headers.set("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
    if (row.bytes) {
      measure.filesServed.add(1, { from: "postgres", status: 200 });
      return new Response(new Uint8Array(row.bytes), { headers });
    }
    if (!this.bucket) throw new Error(`${assetKey(scope, hash)} is in the bucket, and this server has none (STORAGE_BUCKET isn't set).`);
    const res = await this.bucket.get(assetKey(scope, hash), range).catch((e) => {
      measure.filesServed.add(1, { from: "bucket", status: 502 });
      throw e;
    });
    measure.filesServed.add(1, { from: "bucket", status: res?.status ?? 404 });
    if (!res) return null;
    for (const h of ["content-length", "content-range", "accept-ranges", "etag"]) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(res.body, { status: res.status, headers });
  }

  /**
   * Move every file still in Postgres into the bucket, one at a time: put it, check it, then clear its
   * bytes. One copy of the server does this at a time (an advisory lock); a file the bucket refuses
   * stops the move, keeps its bytes, and is tried again on the next start.
   */
  async moveIntoBucket(signal?: AbortSignal): Promise<{ moved: number; bytes: number; waiting: number; error?: string; skipped?: boolean }> {
    const bucket = this.bucket;
    if (!bucket) return { moved: 0, bytes: 0, waiting: 0, skipped: true };
    const client = await this.pool.connect();
    let locked = false;
    let moved = 0;
    let bytes = 0;
    let error: string | undefined;
    try {
      locked = (await client.query<{ ok: boolean }>(`select pg_try_advisory_lock($1) as ok`, [MOVE_LOCK])).rows[0].ok;
      if (!locked) return { moved, bytes, waiting: 0, skipped: true };
      while (!signal?.aborted) {
        const batch = await client.query<{ team_id: string; hash: string }>(`select team_id, hash from assets where bytes is not null order by created_at, hash limit 50`);
        if (!batch.rows.length) break;
        for (const { team_id, hash } of batch.rows) {
          if (signal?.aborted) break;
          // One file's bytes in memory at a time (they're up to 25 MB).
          const f = await client.query<{ mime: string; bytes: Buffer }>(`select mime, bytes from assets where team_id = $1 and hash = $2 and bytes is not null`, [team_id, hash]);
          if (!f.rows[0]) continue;
          await bucket.put(assetKey(team_id, hash), f.rows[0].bytes, f.rows[0].mime);
          await client.query(`update assets set bytes = null where team_id = $1 and hash = $2`, [team_id, hash]);
          moved++;
          bytes += f.rows[0].bytes.length;
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      if (locked) await client.query(`select pg_advisory_unlock($1)`, [MOVE_LOCK]).catch(() => {});
      client.release();
    }
    const waiting = Number((await this.pool.query(`select count(*) from assets where bytes is not null`)).rows[0].count);
    return { moved, bytes, waiting, ...(error ? { error } : {}) };
  }
}
