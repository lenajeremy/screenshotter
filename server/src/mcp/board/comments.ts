/**
 * A board's comments for the tools, on the server: the ones Postgres has, read before the tool runs
 * (ctx().comments). What a tool writes goes to the server's own comment routes (../util/studio.ts),
 * which keep it and show it to everyone; here it's only added to what this call has read.
 */
import { ctx } from "../context.js";
import { addReply, newMessage, newThread, normalizeSyncedThread, type AnchorInput, type BoardComments, type Post } from "./comment-threads.js";
import { getBoard } from "./store.js";

export { anchorFor, describeAnchor, keysOf, sentOnly, threadForAgent } from "./comment-threads.js";

export const getComments = (id: string): BoardComments => ctx().comments.get(id) ?? { rev: 0, threads: [] };

export function writeSyncedComments(id: string, data: { rev: number; threads: any[] }): BoardComments {
  const c: BoardComments = { rev: Number(data.rev) || 0, threads: (data.threads ?? []).map((t) => normalizeSyncedThread(t)) };
  ctx().comments.set(id, c);
  return c;
}

export function startThread(id: string, anchor: AnchorInput, p: Post) {
  const c = getComments(id);
  const thread = newThread(getBoard(id), anchor, newMessage(p), p);
  c.threads.push(thread);
  return { thread, message: thread.messages[0], rev: c.rev };
}

export function reply(id: string, threadId: string, p: Post) {
  const c = getComments(id);
  const message = newMessage(p);
  return { thread: addReply(c, threadId, message), message, rev: c.rev };
}
