import { McpServer } from "@modelcontextprotocol/server";
import { configureBridgeClient } from "./agent/bridge-client.js";
import { BOARD_INSTRUCTIONS, registerBoardTools } from "./board/mcp.js";
import { COLOURED_ART, artNames, stickerNames } from "./render/images.js";
import { outputRoot, useLibrary } from "./util/files.js";
import { studioFolder } from "./util/studio.js";

const VERSION = "0.16.0";

/**
 * The MCP server: designing on boards with agents, live in the app. Made by serveStdio for each
 * connection (mcp-wire.ts); the last one made is the one serving.
 */
export function createServer(): McpServer {
  const server = new McpServer(
    { name: "screenshotter", version: VERSION },
    {
      capabilities: {
        tools: {},
        experimental: {
          // Claude Code channels: only on the 2025 handshake, and only for a session started with
          // this server as a channel (bridge-client.ts). On 2026-07-28 Claude Code gets comments
          // through board_listen running as a background task instead (mcp-wire.ts).
          "claude/channel": {},
        },
      },
      instructions: `${BOARD_INSTRUCTIONS}\n\nBuilt-in stickers (src "sticker:<name>"): ${stickerNames().join(", ")}.\nBuilt-in illustrations (src "art:<name>"; the one-ink ones take a colour): ${artNames().join(", ")}; in their own colours: ${COLOURED_ART.join(", ")}.`,
    },
  );
  // Boards live in the app's library: pinned explicitly when spawned by Studio's built-in chat,
  // else the folder of the app last opened on this Mac.
  useLibrary(process.env.SCREENSHOTTER_PIN_LIBRARY === "1" ? outputRoot : studioFolder);
  configureBridgeClient({ server });
  registerBoardTools(server);
  return server;
}
