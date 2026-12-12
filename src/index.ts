#!/usr/bin/env node
import { closeBridgeClient, configureBridgeClient, ensureBridgeConnected } from "./agent/bridge-client.js";
import { serveOverStdio } from "./agent/mcp-wire.js";
import { closeBrowser } from "./render/browser.js";
import { createServer } from "./server.js";
import { outputRoot, useLibrary } from "./util/files.js";
import { studioFolder } from "./util/studio.js";

async function main() {
  const [command, ...rest] = process.argv.slice(2);

  if (command === "studio") {
    // A local web UI over the same engine, for trying everything by hand.
    const { startStudio } = await import("./studio/server.js");
    const portFlag = rest.indexOf("--port");
    const port = portFlag >= 0 ? Number(rest[portFlag + 1]) : undefined;
    if (portFlag >= 0 && !Number.isInteger(port)) {
      console.error(`Invalid --port value "${rest[portFlag + 1] ?? ""}".`);
      process.exit(1);
    }
    await startStudio(port, !rest.includes("--no-open"));
    const stop = async () => {
      // Agents mid-turn stop with the app.
      (await import("./agent/chat.js")).stopAll();
      (await import("./agent/bridge.js")).closeAgentBridge();
      await closeBrowser();
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    // The desktop app holds our stdin open; when it quits or crashes the pipe closes and we
    // follow it, instead of lingering as an orphaned server.
    if (rest.includes("--watch-stdin")) {
      process.stdin.on("end", stop);
      process.stdin.on("close", stop);
      process.stdin.resume();
    }
    return;
  }

  if (process.platform !== "darwin") {
    console.error("Screenshotter is made for macOS; boards may still work here.");
  }
  // Point the library at Studio's folder before registering agent presence: serveStdio creates the
  // MCP server lazily on the first message, after onClient runs noteConnected.
  useLibrary(process.env.SCREENSHOTTER_PIN_LIBRARY === "1" ? outputRoot : studioFolder);

  // Once the agent says who it is (initialize, or the first request on 2026-07-28): live agent
  // presence, and the singleton process-bound WS bridge to Studio.
  const { noteConnected, noteGone } = await import("./board/agents-live.js");
  serveOverStdio(createServer, (info) => {
    noteConnected(info);
    configureBridgeClient({ clientName: info.name, clientVersion: info.version });
    void ensureBridgeConnected();
  });

  const shutdown = async () => {
    closeBridgeClient();
    noteGone();
    await closeBrowser();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.stdin.on("close", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
