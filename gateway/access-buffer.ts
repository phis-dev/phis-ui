import "server-only";

import {
  PHI_ACCESS_BATCH_MAX_RECORDS,
  PHI_ACCESS_BUFFER_MAX_RECORDS,
  PHI_ACCESS_PAST_WINDOW_MS,
  PHI_ACCESS_RECORDS_PATH,
  PHI_ACCESS_SEND_INTERVAL_DEFAULT_SECONDS,
  PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS,
  type PhiAccessRecordInput,
} from "@phis/contracts/access-log";
import { buildApiHeaders, buildApiUrl } from "../helpers/site-api";
import {
  readPhiAccessRecordsState,
  type PhiAccessCredentials,
  type PhiAccessPendingBatch,
  type PhiAccessRecordsState,
} from "./access-state";
import { readPhiSiteInstanceId } from "./site-instance";

export { notePhiAccessStatus, readPhiAccessRecordsState } from "./access-state";
export type { PhiAccessCredentials, PhiAccessRecordingState, PhiAccessRecordsState } from "./access-state";

/**
 * The Site's access records, between the proxy that notes a page request and Core that stores it
 * (`@phis/contracts/access-log`, section "The Site's wire").
 *
 * **One object per process, on `globalThis`.** The proxy and the render are bundled separately, and each
 * bundle holds its own copy of this module; only the object under `Symbol.for("@phis/ui/access-records")`
 * is shared. It holds data and nothing that belongs to one bundle's copy, so whichever bundle makes it
 * first, the other reads and changes the same records (the not-found render sets a status on a record the
 * proxy buffered). Next 16 runs the Proxy on the Node runtime always, so this is one object in one process.
 *
 * **Never on the request path.** `enqueuePhiAccessRecord` is synchronous; a flush runs on its own timer, or
 * unawaited when 200 records are waiting, and a failure in it is logged and never thrown.
 *
 * **Bounded.** At most `PHI_ACCESS_BUFFER_MAX_RECORDS` records wait; a new one past that takes the oldest's
 * place and the oldest is counted in `dropped`, which the next batch reports. A batch that Core did not
 * take yet is kept whole and sent again under its own `batchId`, so one that Core stored but did not
 * acknowledge is answered `duplicate` and counted once.
 *
 * What a restart loses is the buffer, which is acceptable for statistics.
 */

/*
 * The flush and the HTTP code; the shared state and the render's note are in `access-state.ts`. Only the proxy
 * loads this file.
 */

/** The records that start a flush ahead of the timer. */
export const PHI_ACCESS_FLUSH_AT_RECORDS = 200;
const PHI_ACCESS_REQUEST_TIMEOUT_MS = 10_000;
const USER_AGENT = "phis-ui-access/1.0";

function stopTimer(state: PhiAccessRecordsState) {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
  state.timerSeconds = 0;
}

/** One timer for the process, whichever bundle starts it; unreferenced, so it never holds the process open. */
function ensureTimer(state: PhiAccessRecordsState, seconds: number) {
  if (state.timer && state.timerSeconds === seconds) return;
  stopTimer(state);
  state.timerSeconds = seconds;
  state.timer = setInterval(() => void flushPhiAccessRecords(), seconds * 1000);
  state.timer.unref();
}

/** Puts a record in the buffer. Synchronous: nothing a visitor waits for depends on it. */
export function enqueuePhiAccessRecord(
  id: string,
  record: PhiAccessRecordInput,
  credentials: PhiAccessCredentials,
  intervalSeconds: number,
) {
  const state = readPhiAccessRecordsState();
  state.credentials = credentials;
  while (state.records.size >= PHI_ACCESS_BUFFER_MAX_RECORDS) {
    const oldest = state.records.keys().next();
    if (oldest.done) break;
    state.records.delete(oldest.value);
    state.dropped += 1;
  }
  state.records.set(id, record);
  ensureTimer(state, intervalSeconds);
  if (state.records.size >= PHI_ACCESS_FLUSH_AT_RECORDS) void flushPhiAccessRecords();
}

/** Forgets what waits: recording was switched off, and nothing may go on being kept. */
export function clearPhiAccessRecords() {
  const state = readPhiAccessRecordsState();
  state.records.clear();
  state.pending = null;
  state.dropped = 0;
  state.retryAt = 0;
  stopTimer(state);
}

const PHI_ACCESS_STATUS_CACHE_MAX = 2_000;
const PHI_ACCESS_STATUS_NEW_PER_FLUSH = 50;
const PHI_ACCESS_STATUS_CONCURRENCY = 4;
const PHI_ACCESS_STATUS_TIMEOUT_MS = 2_000;
/** The flush stops asking after this, whatever is left: a batch never waits long for a note. */
const PHI_ACCESS_STATUS_BUDGET_MS = 5_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The status lookup timed out.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Sets the status of the static records about to be sent, by what the render bundle's resolver says.
 *
 * The static tree answers from the cache without running the render, so nobody noted these. The answer is
 * remembered per marker, locale and path, so a path costs one lookup per publish; at most a few new paths
 * are asked per flush. Without a resolver (this process has not loaded the Public Area), or on any failure
 * or timeout, the status stays null, and the batch goes out as it is.
 */
async function resolveStaticStatuses(state: PhiAccessRecordsState) {
  const resolve = state.statusResolver;
  if (!resolve) return;
  const cache = state.statusCache;
  const asks = new Map<string, { path: string; locale: string; records: PhiAccessRecordInput[] }>();
  let seen = 0;
  for (const record of state.records.values()) {
    if (++seen > PHI_ACCESS_BATCH_MAX_RECORDS) break;
    const marker = state.staticMarkers.get(record);
    if (marker === undefined || record.status !== null || !record.locale) continue;
    const key = `${marker}|${record.locale}|${record.path}`;
    if (cache.has(key)) {
      const cached = cache.get(key)!;
      // Read again, so the oldest entry is the one that has not been used for longest.
      cache.delete(key);
      cache.set(key, cached);
      record.status = cached;
      continue;
    }
    const ask = asks.get(key);
    if (ask) ask.records.push(record);
    else if (asks.size < PHI_ACCESS_STATUS_NEW_PER_FLUSH) asks.set(key, { path: record.path, locale: record.locale, records: [record] });
  }
  const queue = [...asks];
  const deadline = Date.now() + PHI_ACCESS_STATUS_BUDGET_MS;
  const work = async () => {
    for (let next = queue.shift(); next && Date.now() < deadline; next = queue.shift()) {
      const [key, ask] = next;
      try {
        const status = await withTimeout(resolve({ path: ask.path, locale: ask.locale }), PHI_ACCESS_STATUS_TIMEOUT_MS);
        for (const record of ask.records) record.status = status;
        cache.set(key, status);
        if (cache.size > PHI_ACCESS_STATUS_CACHE_MAX) cache.delete(cache.keys().next().value!);
      } catch (error) {
        // Not remembered: the next visit to this path asks again.
        console.warn("[phi-access] The status of a static request could not be read; it is sent without one.", error);
      }
    }
  };
  await Promise.all(Array.from({ length: PHI_ACCESS_STATUS_CONCURRENCY }, work));
}

function takeBatch(state: PhiAccessRecordsState): PhiAccessPendingBatch {
  const records: PhiAccessRecordInput[] = [];
  for (const [id, record] of state.records) {
    if (records.length >= PHI_ACCESS_BATCH_MAX_RECORDS) break;
    records.push(record);
    state.records.delete(id);
  }
  const batch = {
    batchId: crypto.randomUUID(),
    origin: readPhiSiteInstanceId(),
    dropped: state.dropped,
    records,
  };
  state.dropped = 0;
  return batch;
}

type PhiAccessSendOutcome = { kind: "done" } | { kind: "dropped" } | { kind: "retry"; delayMs: number };

/**
 * Whether Core would turn every record of this batch away for its age. Core rejects a `ts` older than
 * `PHI_ACCESS_PAST_WINDOW_MS`, so a batch whose newest record is past it can only be refused and sent
 * again: the one bound on a batch Core keeps answering with an error.
 */
function isPhiAccessBatchExpired(batch: PhiAccessPendingBatch, now: number) {
  let newest = Number.NEGATIVE_INFINITY;
  for (const record of batch.records) newest = Math.max(newest, record.ts);
  return now - newest > PHI_ACCESS_PAST_WINDOW_MS;
}

function readRetryAfterMs(response: Response, fallbackMs: number) {
  const seconds = Number(response.headers.get("retry-after"));
  if (!Number.isFinite(seconds) || seconds <= 0) return fallbackMs;
  return Math.min(seconds, PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS) * 1000;
}

async function sendBatch(
  batch: PhiAccessPendingBatch,
  credentials: PhiAccessCredentials,
  retryMs: number,
): Promise<PhiAccessSendOutcome> {
  let response: Response;
  try {
    response = await fetch(buildApiUrl(credentials.apiBaseUrl, PHI_ACCESS_RECORDS_PATH), {
      method: "POST",
      headers: buildApiHeaders({
        token: credentials.internalToken,
        siteKey: credentials.siteKey,
        includeToken: true,
        includeSiteKey: true,
        gateway: true,
        jsonBody: true,
        userAgent: USER_AGENT,
      }),
      body: JSON.stringify(batch),
      cache: "no-store",
      signal: AbortSignal.timeout(PHI_ACCESS_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    console.warn("[phi-access] Core could not be reached; the batch is kept and sent again.", error);
    return { kind: "retry", delayMs: retryMs };
  }
  if (response.ok) {
    // `accepted`, `duplicate` and `disabled` all end the batch: a disabled Site is not asked again.
    return { kind: "done" };
  }
  if (response.status === 429) {
    return { kind: "retry", delayMs: readRetryAfterMs(response, retryMs) };
  }
  // Any other 4xx says the request itself is wrong (malformed, too large, refused), and the same batch
  // sent again is answered the same way forever; 408 is the one that is about the moment.
  if (response.status >= 400 && response.status < 500 && response.status !== 408) {
    console.warn(`[phi-access] Core refused a batch with ${response.status}; it is dropped.`);
    return { kind: "dropped" };
  }
  console.warn(`[phi-access] Core answered ${response.status}; the batch is kept and sent again.`);
  return { kind: "retry", delayMs: retryMs };
}

/**
 * Sends what waits, a batch of at most 500 at a time, until the buffer is empty or Core asks to wait.
 * One flush at a time per process. Never throws.
 */
export async function flushPhiAccessRecords() {
  const state = readPhiAccessRecordsState();
  if (state.flushing || !state.credentials) return;
  state.flushing = true;
  try {
    const retryMs = (state.timerSeconds || PHI_ACCESS_SEND_INTERVAL_DEFAULT_SECONDS) * 1000;
    while (Date.now() >= state.retryAt) {
      if (!state.pending) {
        if (state.records.size === 0) break;
        await resolveStaticStatuses(state).catch(() => undefined);
        state.pending = takeBatch(state);
      }
      if (isPhiAccessBatchExpired(state.pending, Date.now())) {
        console.warn("[phi-access] A batch Core did not take is older than it accepts; it is dropped.");
        state.dropped += state.pending.records.length;
        state.pending = null;
        continue;
      }
      const outcome = await sendBatch(state.pending, state.credentials, retryMs);
      if (outcome.kind === "retry") {
        state.retryAt = Date.now() + outcome.delayMs;
        break;
      }
      // Dropped records are told to Core in the next batch, like those a full buffer lost.
      if (outcome.kind === "dropped") state.dropped += state.pending.records.length;
      state.pending = null;
    }
  } catch (error) {
    console.warn("[phi-access] A flush failed; the records are kept for the next one.", error);
  } finally {
    state.flushing = false;
  }
}
