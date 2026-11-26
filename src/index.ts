#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { closeBridgeClient, configureBridgeClient, ensureBridgeConnected } from "./agent/bridge-client.js";
import { closeBrowser } from "./render/browser.js";
import { createServer } from "./server.js";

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
  const server = createServer();
  // Register live agent presence + auto-connect the singleton process-bound WS bridge to Studio.
  const { noteConnected, noteGone } = await import("./board/agents-live.js");
  server.server.oninitialized = () => {
    const info = server.server.getClientVersion();
    noteConnected(info);
    configureBridgeClient({ server, clientName: info?.name, clientVersion: info?.version });
    void ensureBridgeConnected();
  };
  await server.connect(new StdioServerTransport());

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
