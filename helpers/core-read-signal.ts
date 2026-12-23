/** Where there is no `config/site-runtime.json` to read (tests and contract scripts). */
const PHI_CORE_READ_TIMEOUT_MS = 8000;

/* Not `helpers/site-runtime.ts`: package doors such as `./forms` come here and must reach no `node:` import. */
declare const process: undefined | { cwd?: () => string; getBuiltinModule?: (id: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

let read: { cwd: string; ms: number } | null = null;

function readTimeoutMs() {
  try {
    const cwd = process!.cwd!();
    if (read?.cwd !== cwd) {
      const file = process!.getBuiltinModule!("node:fs").readFileSync(`${cwd}/config/site-runtime.json`, "utf-8");
      const ms = Number(JSON.parse(file).network?.internalApiTimeoutMs);
      read = { cwd, ms: ms > 0 && Number.isFinite(ms) ? ms : PHI_CORE_READ_TIMEOUT_MS };
    }
    return read.ms;
  } catch {
    return PHI_CORE_READ_TIMEOUT_MS;
  }
}

/**
 * The bound of a server-side Core read (`network.internalApiTimeoutMs`): a Core that accepts the connection
 * and never answers would otherwise hold the render for the runtime's own five minutes.
 * A `fetch` with a signal is not deduplicated within a render, so a GET goes through `gateway/core-read.ts`.
 */
export function createPhiCoreReadSignal() {
  return AbortSignal.timeout(readTimeoutMs());
}
