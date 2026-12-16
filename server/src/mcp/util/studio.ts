/**
 * What the app's tools ask the open app to do for an online board (its versions, an agent's
 * comments): here the server does it itself, as the person, through its own routes.
 */
import { api } from "../context.js";
import { anchorFor } from "../board/comment-threads.js";
import { getBoard } from "../board/store.js";

export async function studioApi<T = any>(route: string, body?: any): Promise<T | null> {
  const url = new URL(route, "http://studio");
  const board = (id: unknown) => `/api/boards/${encodeURIComponent(String(id))}`;
  switch (url.pathname) {
    case "/api/board/versions": {
      const r = await api(`${board(url.searchParams.get("id"))}/versions`);
      return { ...r, cloud: true } as T;
    }
    case "/api/board/versions/save":
      return api(`${board(body.id)}/versions`, { body: { kind: body.kind, label: body.label?.slice(0, 160), note: body.note?.slice(0, 1000), agent: body.agent?.slice(0, 40) } });
    case "/api/board/versions/restore":
      return api(`${board(body.id)}/versions/${encodeURIComponent(String(body.version))}/restore`, { method: "POST" });
    case "/api/board/agent-comment":
      return body.do === "reply"
        ? api(`${board(body.id)}/comments/${encodeURIComponent(body.comment)}/reply`, { body: { id: body.messageId, text: body.text, agent: body.agent } })
        : api(`${board(body.id)}/comments`, { body: { id: body.threadId, anchor: anchorFor(getBoard(body.id), { layer: body.layer }), text: body.text, agent: body.agent } });
  }
  throw new Error(`The server has no ${url.pathname}.`);
}
