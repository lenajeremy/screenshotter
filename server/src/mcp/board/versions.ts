/** Versions on a computer's disk. There are none here: an online board's are in Postgres (../util/studio.ts). */
export interface VersionEntry {
  id: string;
  rev: number;
  label?: string;
}
const online = (): never => {
  throw new Error("This board's versions are online.");
};
export const listVersions = (_boardId: string): VersionEntry[] => [];
export const saveVersion = (_boardId: string, _v: unknown): VersionEntry => online();
export const restoreVersion = (_boardId: string, _version: string, _o: unknown): { board: import("./core.js").Board; backup: VersionEntry | null } => online();
