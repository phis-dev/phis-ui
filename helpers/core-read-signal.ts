import { getPhiInternalApiTimeoutMs } from "./site-runtime";

/** Used where there is no `config/site-runtime.json` to read (tests and contract scripts). */
const PHI_CORE_READ_TIMEOUT_MS = 8000;

function readTimeoutMs() {
  try {
    return getPhiInternalApiTimeoutMs();
  } catch {
    return PHI_CORE_READ_TIMEOUT_MS;
  }
}

/**
 * The bound a server-side Core POST read carries (`network.internalApiTimeoutMs`): a Core that accepts
 * the connection and never answers would otherwise hold the render for the runtime's own five minutes.
 * Not for a GET: a `fetch` with a signal is not deduplicated within a render.
 */
export function createPhiCoreReadSignal() {
  return AbortSignal.timeout(readTimeoutMs());
}
