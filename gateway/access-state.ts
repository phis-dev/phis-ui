import type { PhiAccessBatch, PhiAccessRecordInput } from "@phis/contracts/access-log";

/**
 * The shared state of the Site's access records and the one note the render makes on it. A leaf, so the render
 * side pays for these lines only; the flush and the HTTP code are `access-buffer.ts`, loaded by the proxy alone.
 *
 * One object per process, on `globalThis` under `Symbol.for("@phis/ui/access-records")`: the proxy and the
 * render are bundled separately and each holds its own copy of this module, so only that object is shared.
 */

const PHI_ACCESS_RECORDS_KEY = Symbol.for("@phis/ui/access-records");

export type PhiAccessCredentials = { apiBaseUrl: string; internalToken: string; siteKey: string };

export type PhiAccessPendingBatch = PhiAccessBatch & { records: PhiAccessRecordInput[] };

export type PhiAccessRecordingState = {
  recording: boolean;
  /** 0 until the Site config was read; the emitter then takes the default. */
  intervalSeconds: number;
  /** When Core was last asked, in epoch milliseconds; 0 before the first answer. */
  checkedAt: number;
  loading: Promise<void> | null;
};

/**
 * What the status of a static record is looked up by: the path as the visitor asked it (`/en/about`) and the
 * Site locale of its prefix. The answer is the status the render would give an anonymous visitor, or `null`
 * where that is not known for sure; a throw means "could not ask", which is not remembered.
 */
export type PhiAccessStatusQuery = { path: string; locale: string };
export type PhiAccessStatusResolver = (query: PhiAccessStatusQuery) => Promise<number | null>;

export type PhiAccessRecordsState = {
  /** Buffered, oldest first, by request id: the key the render finds its record under. */
  records: Map<string, PhiAccessRecordInput>;
  /** Records dropped for room since the last batch was made. */
  dropped: number;
  /** The batch Core has not taken yet; sent again as it is. */
  pending: PhiAccessPendingBatch | null;
  /** Epoch milliseconds before which no flush sends (Core's `Retry-After`). */
  retryAt: number;
  flushing: boolean;
  timer: NodeJS.Timeout | null;
  timerSeconds: number;
  credentials: PhiAccessCredentials | null;
  config: PhiAccessRecordingState;
  /**
   * Records the proxy answered from the static tree, with the marker it used. Neither the proxy nor a cache
   * hit runs the render, so nothing else ever sets their status; the flush asks `statusResolver` instead.
   * Keyed by the record itself, so an entry goes with the record that is sent, dropped or cleared.
   */
  staticMarkers: WeakMap<PhiAccessRecordInput, string>;
  /** Registered by the render bundle once it has loaded the public Area; absent before that. */
  statusResolver: PhiAccessStatusResolver | null;
  /** What the resolver answered, by `marker|locale|path`, oldest first. A publish moves the marker, so it misses. */
  statusCache: Map<string, number | null>;
};

function createState(): PhiAccessRecordsState {
  return {
    records: new Map(),
    dropped: 0,
    pending: null,
    retryAt: 0,
    flushing: false,
    timer: null,
    timerSeconds: 0,
    credentials: null,
    config: {
      recording: false,
      // 0: not read yet; the emitter reads it as the default interval.
      intervalSeconds: 0,
      checkedAt: 0,
      loading: null,
    },
    staticMarkers: new WeakMap(),
    statusResolver: null,
    statusCache: new Map(),
  };
}

export function readPhiAccessRecordsState(): PhiAccessRecordsState {
  const holder = globalThis as typeof globalThis & { [PHI_ACCESS_RECORDS_KEY]?: PhiAccessRecordsState };
  holder[PHI_ACCESS_RECORDS_KEY] ??= createState();
  return holder[PHI_ACCESS_RECORDS_KEY];
}

/**
 * The status the answer got, set on the record the proxy buffered for this request. A record already
 * sent is gone from the buffer, and the loss is accepted: the status is a note, not a promise.
 */
export function notePhiAccessStatus(id: string | null | undefined, status: number) {
  if (!id) return;
  const record = readPhiAccessRecordsState().records.get(id);
  if (record) record.status = status;
}

/**
 * Like `notePhiAccessStatus`, but only where nothing has said anything yet: the render's default for a page
 * that exists. The word of a later refusal or forward is not a default and overwrites it.
 */
export function notePhiAccessStatusDefault(id: string | null | undefined, status: number) {
  if (!id) return;
  const record = readPhiAccessRecordsState().records.get(id);
  if (record && record.status === null) record.status = status;
}

/** The proxy answered this record from the static tree under `marker`; its status is resolved at flush time. */
export function notePhiAccessStaticRender(record: PhiAccessRecordInput, marker: string) {
  readPhiAccessRecordsState().staticMarkers.set(record, marker);
}

/** Names the function that tells the status of a static record; the render bundle's, so only the slot lives here. */
export function registerPhiAccessStatusResolver(resolver: PhiAccessStatusResolver) {
  readPhiAccessRecordsState().statusResolver = resolver;
}
