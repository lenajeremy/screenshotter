/** A Postgres for one test run, in a temporary folder (Homebrew's initdb), or the one in DATABASE_URL: it must be empty. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const freePort = () =>
  new Promise<number>((ok) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => ok(p));
    });
  });

export async function ownPostgres(): Promise<{ url: string; stop(): void }> {
  if (process.env.DATABASE_URL) return { url: process.env.DATABASE_URL, stop() {} };
  const dir = mkdtempSync(path.join(os.tmpdir(), "glassine-pg-"));
  const port = await freePort();
  execFileSync("initdb", ["-D", path.join(dir, "data"), "-U", "test", "--auth=trust", "-E", "UTF8"], { stdio: "ignore" });
  const pg = spawn("postgres", ["-D", path.join(dir, "data"), "-p", String(port), "-k", dir, "-c", "listen_addresses=127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try {
      execFileSync("pg_isready", ["-h", "127.0.0.1", "-p", String(port)], { stdio: "ignore" });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  execFileSync("createdb", ["-h", "127.0.0.1", "-p", String(port), "-U", "test", "glassine"]);
  return {
    url: `postgres://test@127.0.0.1:${port}/glassine`,
    stop() {
      pg.kill("SIGINT");
      setTimeout(() => rmSync(dir, { recursive: true, force: true }), 500);
    },
  };
}
