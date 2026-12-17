import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { PhiAccessBatch, PhiAccessRecordInput } from "@phis/contracts/access-log";
import {
  clearPhiAccessRecords,
  enqueuePhiAccessRecord,
  flushPhiAccessRecords,
  notePhiAccessStatus,
  readPhiAccessRecordsState,
} from "./access-buffer";

const CREDENTIALS = { apiBaseUrl: "http://core.test", internalToken: "token", siteKey: "site" };

function record(path: string): PhiAccessRecordInput {
  return {
    // Now, so a batch is not older than Core's window the moment it is made.
    ts: Date.now(),
    host: "example.test",
    method: "GET",
    path,
    status: null,
    clientAddress: null,
    userAgent: null,
    language: null,
    referrer: null,
    gpc: false,
    navigation: false,
    locale: null,
  };
}

function answer(status: number, body: unknown = { status: "accepted", accepted: 1, rejected: 0, foreign: 0 }, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

function sentBatches(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)) as PhiAccessBatch);
}

/** A fresh process: the timer stopped and the shared object gone, so one test's flush never reaches the next. */
function resetProcess() {
  clearPhiAccessRecords();
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("@phis/ui/access-records")];
}

/** Holds every flush until `release`, so a test fills the buffer without the 200-record flush taking it. */
function holdFlushes() {
  readPhiAccessRecordsState().retryAt = Number.POSITIVE_INFINITY;
}

function release() {
  readPhiAccessRecordsState().retryAt = 0;
}

beforeEach(() => {
  vi.useFakeTimers();
  resetProcess();
});

afterEach(() => {
  resetProcess();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the access record buffer", () => {
  it("is one object on globalThis under the shared symbol, whichever copy of the module asks", async () => {
    const state = readPhiAccessRecordsState();
    const shared = (globalThis as Record<symbol, unknown>)[Symbol.for("@phis/ui/access-records")];
    expect(shared).toBe(state);
    // A second bundle holds its own copy of the module and reaches the same object.
    vi.resetModules();
    const other = await import("./access-buffer");
    expect(other.readPhiAccessRecordsState()).toBe(shared);
    enqueuePhiAccessRecord("a", record("/en"), CREDENTIALS, 10);
    expect(other.readPhiAccessRecordsState().records.has("a")).toBe(true);
  });

  it("holds at most 5,000 records, drops the oldest, and counts them", () => {
    holdFlushes();
    for (let index = 0; index < 5_003; index += 1) {
      enqueuePhiAccessRecord(`id-${index}`, record(`/${index}`), CREDENTIALS, 10);
    }
    const state = readPhiAccessRecordsState();
    expect(state.records.size).toBe(5_000);
    expect(state.dropped).toBe(3);
    expect(state.records.has("id-0")).toBe(false);
    expect(state.records.has("id-3")).toBe(true);
    expect(state.records.has("id-5002")).toBe(true);
  });

  it("keeps one unreferenced timer for the process", () => {
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    const timer = readPhiAccessRecordsState().timer;
    enqueuePhiAccessRecord("b", record("/b"), CREDENTIALS, 10);
    expect(readPhiAccessRecordsState().timer).toBe(timer);
    expect(timer?.hasRef()).toBe(false);
  });

  it("sets a status on a buffered record by its id, and does nothing once it was sent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer(200)));
    enqueuePhiAccessRecord("missing", record("/en/nope"), CREDENTIALS, 10);
    const buffered = readPhiAccessRecordsState().records.get("missing")!;
    notePhiAccessStatus("missing", 404);
    expect(buffered.status).toBe(404);
    await flushPhiAccessRecords();
    notePhiAccessStatus("missing", 500);
    expect(buffered.status).toBe(404);
    notePhiAccessStatus(null, 404);
    notePhiAccessStatus("unknown", 404);
  });

  it("sends batches of at most 500 with the Site key, the origin and the dropped count", async () => {
    const fetchMock = vi.fn(async () => answer(200));
    vi.stubGlobal("fetch", fetchMock);
    holdFlushes();
    for (let index = 0; index < 1_200; index += 1) {
      enqueuePhiAccessRecord(`id-${index}`, record(`/${index}`), CREDENTIALS, 10);
    }
    release();
    await flushPhiAccessRecords();
    const batches = sentBatches(fetchMock);
    expect(batches.map((batch) => batch.records.length).reduce((sum, count) => sum + count, 0)).toBe(1_200);
    expect(Math.max(...batches.map((batch) => batch.records.length))).toBeLessThanOrEqual(500);
    expect(batches[0]!.origin).toMatch(/^[A-Za-z0-9._-]{1,64}$/);
    expect(new Set(batches.map((batch) => batch.batchId)).size).toBe(batches.length);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://core.test/api/v1/access/records");
    const headers = new Headers(init.headers);
    expect(headers.get("x-phis-token")).toBe("token");
    expect(headers.get("x-phis-site-key")).toBe("site");
    expect(readPhiAccessRecordsState().records.size).toBe(0);
  });

  it("reports the records it dropped in the next batch, once", async () => {
    const fetchMock = vi.fn(async () => answer(200));
    vi.stubGlobal("fetch", fetchMock);
    holdFlushes();
    for (let index = 0; index < 5_002; index += 1) {
      enqueuePhiAccessRecord(`id-${index}`, record(`/${index}`), CREDENTIALS, 10);
    }
    release();
    await flushPhiAccessRecords();
    const batches = sentBatches(fetchMock);
    expect(batches[0]!.dropped).toBe(2);
    expect(batches.slice(1).every((batch) => batch.dropped === 0)).toBe(true);
  });

  it("sends the same batch again under its batchId after a 429, once Core's Retry-After has passed", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(answer(429, { error: "rate" }, { "retry-after": "20" }))
      .mockResolvedValue(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Waiting: a flush before Retry-After sends nothing.
    await flushPhiAccessRecords();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(20_000);
    await flushPhiAccessRecords();
    const [first, second] = sentBatches(fetchMock);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(second!.batchId).toBe(first!.batchId);
    expect(second).toEqual(first);
    expect(readPhiAccessRecordsState().pending).toBeNull();
  });

  it.each([
    ["a 503", () => answer(503, { error: "down" })],
    ["a network error", () => { throw new TypeError("fetch failed"); }],
  ])("keeps the batch and its batchId after %s", async (_name, failure) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchMock = vi.fn()
      .mockImplementationOnce(async () => failure())
      .mockResolvedValue(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(readPhiAccessRecordsState().pending).not.toBeNull();
    // New records wait behind it rather than joining it.
    enqueuePhiAccessRecord("b", record("/b"), CREDENTIALS, 10);
    await vi.advanceTimersByTimeAsync(10_000);
    await flushPhiAccessRecords();
    const batches = sentBatches(fetchMock);
    expect(batches[1]!.batchId).toBe(batches[0]!.batchId);
    expect(batches[1]!.records).toHaveLength(1);
    expect(batches[2]!.records.map((entry) => entry.path)).toEqual(["/b"]);
  });

  it("drops a batch Core answers `disabled`, and one it refuses as malformed, without sending it again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(answer(200, { status: "disabled", accepted: 0, rejected: 0, foreign: 0 }))
      .mockResolvedValueOnce(answer(400, { error: "bad" }))
      .mockResolvedValue(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(readPhiAccessRecordsState().pending).toBeNull();
    enqueuePhiAccessRecord("b", record("/b"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(readPhiAccessRecordsState().pending).toBeNull();
    await flushPhiAccessRecords();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403, 404, 413, 422])("drops a batch Core refuses with %i, counts its records as dropped, and goes on", async (status) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(answer(status, { error: "no" }))
      .mockResolvedValue(answer(200));
    vi.stubGlobal("fetch", fetchMock);
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    enqueuePhiAccessRecord("b", record("/b"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    const state = readPhiAccessRecordsState();
    expect(state.pending).toBeNull();
    expect(state.dropped).toBe(2);
    enqueuePhiAccessRecord("c", record("/c"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    // The next batch is the new one, and it tells Core what was lost.
    expect(sentBatches(fetchMock)[1]).toMatchObject({ dropped: 2, records: [{ path: "/c" }] });
  });

  it("keeps a batch for a 408, which is about the moment and not the batch", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => answer(408, { error: "slow" })));
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(readPhiAccessRecordsState().pending).not.toBeNull();
    expect(readPhiAccessRecordsState().dropped).toBe(0);
  });

  it("gives a batch up once it is older than Core accepts, and counts its records as dropped", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchMock = vi.fn(async () => answer(503, { error: "down" }));
    vi.stubGlobal("fetch", fetchMock);
    enqueuePhiAccessRecord("a", record("/a"), CREDENTIALS, 10);
    await flushPhiAccessRecords();
    expect(readPhiAccessRecordsState().pending).not.toBeNull();
    // Inside the window it is still sent again.
    await vi.advanceTimersByTimeAsync(14 * 60_000);
    await flushPhiAccessRecords();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    expect(readPhiAccessRecordsState().pending).not.toBeNull();
    // Past it Core would only reject every record, so the batch goes, and the timer sends nothing more.
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    const sentBefore = fetchMock.mock.calls.length;
    await flushPhiAccessRecords();
    expect(fetchMock).toHaveBeenCalledTimes(sentBefore);
    expect(readPhiAccessRecordsState().pending).toBeNull();
    expect(readPhiAccessRecordsState().dropped).toBe(1);
  });

  it("never throws into the caller, and flushes by itself at 200 records and on its timer", async () => {
    const fetchMock = vi.fn(async () => answer(200));
    vi.stubGlobal("fetch", fetchMock);
    for (let index = 0; index < 200; index += 1) {
      expect(() => enqueuePhiAccessRecord(`id-${index}`, record("/x"), CREDENTIALS, 10)).not.toThrow();
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    enqueuePhiAccessRecord("late", record("/late"), CREDENTIALS, 10);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
