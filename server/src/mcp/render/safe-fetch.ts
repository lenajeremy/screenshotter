/**
 * Fetching what a board points at (a picture's address, a web font) from the server. Anyone can put
 * any address on a board, so this only ever reaches the public internet: every address a name
 * resolves to is checked as the connection is made (not before, when it could still change), and
 * again for each redirect. The server's own network, the machine itself and a cloud's metadata
 * addresses are all refused.
 */
import { lookup as resolve } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, isIPv6, type LookupFunction } from "node:net";
import zlib from "node:zlib";

const V4 = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4"];
/** The public part of IPv6, and what inside it isn't (documentation, and the ranges that carry an IPv4 address). */
const V6_OPEN = new BlockList();
V6_OPEN.addSubnet("2000::", 3, "ipv6");
const CLOSED = new BlockList();
for (const s of V4) CLOSED.addSubnet(s.split("/")[0], Number(s.split("/")[1]), "ipv4");
for (const [net, bits] of [["2001::", 32], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) CLOSED.addSubnet(net, bits, "ipv6");

export function isPublic(address: string): boolean {
  if (isIPv6(address)) return V6_OPEN.check(address, "ipv6") && !CLOSED.check(address, "ipv6");
  return isIP(address) === 4 && !CLOSED.check(address, "ipv4");
}

export class Refused extends Error {}

const lookup: LookupFunction = (host, options, done) => {
  resolve(host, { ...options, all: true }, (err, found) => {
    if (err) return done(err, "", 0);
    if (!found.length || !found.every((a) => isPublic(a.address))) return done(new Refused(`${host} isn't a public address.`), "", 0);
    if (options.all) done(null, found);
    else done(null, found[0].address, found[0].family);
  });
};
// Their own connections: one opened elsewhere in the server, unchecked, is never reused here.
const agents = { "http:": new http.Agent({ keepAlive: true, maxSockets: 8 }), "https:": new https.Agent({ keepAlive: true, maxSockets: 8 }) };

export interface Fetched {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}
export interface FetchOptions {
  headers?: Record<string, string>;
  maxBytes?: number;
  timeoutMs?: number;
}

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_HOPS = 5;

export async function safeFetch(address: string, o: FetchOptions = {}): Promise<Fetched> {
  const signal = AbortSignal.timeout(o.timeoutMs ?? 20_000);
  let url = new URL(address);
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const got = await once(url, o, signal);
    const next = got.status >= 300 && got.status < 400 && got.headers.location;
    if (!next) return got;
    url = new URL(next, url);
  }
  throw new Refused(`${address} redirects too many times.`);
}

function once(url: URL, o: FetchOptions, signal: AbortSignal): Promise<Fetched> {
  const { protocol } = url;
  if (protocol !== "http:" && protocol !== "https:") throw new Refused(`${protocol} addresses can't be fetched.`);
  if (url.port && url.port !== "80" && url.port !== "443") throw new Refused(`${url.host} isn't an ordinary web address.`);
  // A name is checked as it's resolved; an address written out never is, so here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublic(host)) throw new Refused(`${host} isn't a public address.`);
  const max = o.maxBytes ?? MAX_BYTES;
  return new Promise((ok, fail) => {
    const req = (protocol === "https:" ? https : http).get(
      url,
      { agent: agents[protocol], lookup, signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; Glassine)", Accept: "*/*", ...o.headers, "Accept-Encoding": "gzip, br, deflate" } },
      (res) => {
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers[k] = String(v);
        const encoding = headers["content-encoding"]?.toLowerCase();
        const unpack = encoding === "br" ? zlib.createBrotliDecompress() : encoding === "gzip" || encoding === "x-gzip" || encoding === "deflate" ? zlib.createUnzip() : null;
        // What it is once unpacked: these no longer say.
        delete headers["content-encoding"];
        delete headers["content-length"];
        const chunks: Buffer[] = [];
        let size = 0;
        const stop = (e: Error) => {
          res.destroy();
          unpack?.destroy();
          fail(e);
        };
        const from = unpack ? res.pipe(unpack) : res;
        // Counted as it's unpacked, so a small file that unpacks to gigabytes stops here too.
        from.on("data", (c: Buffer) => {
          size += c.length;
          if (size > max) return stop(new Refused(`${url.host} sent more than ${Math.round(max / 1048576)} MB.`));
          chunks.push(c);
        });
        from.on("end", () => ok({ status: res.statusCode ?? 0, headers, body: Buffer.concat(chunks) }));
        from.on("error", stop);
        res.on("error", stop);
      },
    );
    req.on("error", fail);
  });
}
