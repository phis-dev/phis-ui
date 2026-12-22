/**
 * One read for everybody who asks for the same address while it is under way.
 *
 * Several panels of one Page read the same route when they mount. The request is shared only while it is
 * pending: once it settled the next caller asks anew, so this holds nothing and is not a cache. A write
 * calls `forgetPhiSharedReads`, so that a read begun before it is not handed to a reload after it. The
 * shared request is tied to no caller's `signal`; a caller that gives up only stops waiting for its own.
 */

type PendingAnswer = { status: number; contentType: string | null; body: string };

const pending = new Map<string, Promise<PendingAnswer>>();

/** Statuses a `Response` takes no body with. */
const BODILESS = new Set([204, 205, 304]);

async function readAnswer(address: string): Promise<PendingAnswer> {
  const response = await fetch(address, {
    cache: "no-store",
    credentials: "include",
    headers: { accept: "application/json" },
  });
  return { status: response.status, contentType: response.headers.get("content-type"), body: await response.text() };
}

function untilAborted<T>(shared: Promise<T>, signal: AbortSignal): Promise<T> {
  const reason = () => signal.reason ?? new DOMException("Aborted", "AbortError");
  if (signal.aborted) return Promise.reject(reason());
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(reason());
    signal.addEventListener("abort", abort, { once: true });
    shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/** A `GET` of this Site as JSON, with the session; every caller gets a `Response` of its own. */
export async function fetchPhiSharedRead(address: string, signal?: AbortSignal): Promise<Response> {
  let shared = pending.get(address);
  if (!shared) {
    const request = readAnswer(address);
    pending.set(address, request);
    const clear = () => { if (pending.get(address) === request) pending.delete(address); };
    request.then(clear, clear);
    shared = request;
  }
  const answer = await (signal ? untilAborted(shared, signal) : shared);
  return new Response(BODILESS.has(answer.status) ? null : answer.body, {
    status: answer.status,
    headers: answer.contentType ? { "content-type": answer.contentType } : {},
  });
}

export function forgetPhiSharedReads() {
  pending.clear();
}
