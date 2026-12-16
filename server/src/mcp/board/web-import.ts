/** Imports run in the app (they need its browser or a file on the computer): the server doesn't offer the tool. */
export async function importWebsite(_board: string | null, _o: unknown, _by?: unknown): Promise<{ board: string; artboard: string; artboards: Array<{ id: string }>; applied: unknown }> {
  throw new Error("Importing runs in the Glassine app on a computer.");
}
