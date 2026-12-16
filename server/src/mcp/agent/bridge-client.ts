/**
 * The line between an agent on a computer and the app beside it. A connected app has none: it's
 * asked nothing while it's idle, and reads comments with board_comments.
 */
import { ctx } from "../context.js";

const none = (): never => {
  throw new Error("Only an agent on the person's computer can listen.");
};
type WakeMode = "task" | "channel" | "codex" | "opencode" | "wait";
export const bridgeIdentity = () => ({ ...ctx().agent, client: ctx().agent.name, cwd: "", wakeMode: "wait" as WakeMode });
export const checkAgyListen = async (): Promise<{ background: boolean; config: "on" | "added" | "missing" | "unreadable"; headless: boolean; file: string }> => none();
export const clientSupportsTasks = () => false;
export const listensInBackground = () => false;
export const isListening = () => false;
export const isBridgeConnected = () => false;
export const ensureBridgeConnected = async (_board?: string) => false;
export const notifyBridgeBoardOps = (_p: unknown) => {};
export const setBridgeAgentName = async (_name: string, _board?: string) => ctx().agent.name;
export const drainQueuedBridgeComments = (_board?: string): Array<{ prompt: string }> => [];
export const waitForBridgeComments = async (_board?: string, _seconds?: number): Promise<unknown[]> => [];
interface ListenTask {
  result?: { content: Array<{ type: "text"; text: string }> };
}
export const startListenTask = (_board?: string): ListenTask => none();
export const untilListenTaskDone = async (_task: ListenTask, _signal?: AbortSignal): Promise<ListenTask> => none();
export const wakeMode = (): WakeMode => "wait";
