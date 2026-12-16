/** Programs on a computer (sips, on a Mac). The server runs none of them. */
export async function run(command: string, _args: string[]): Promise<{ stdout: string; stderr: string }> {
  throw new Error(`${command} doesn't run on the server.`);
}
