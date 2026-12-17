import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { PhiAccessBatch, PhiAccessRecordInput } from "@phis/contracts/access-log";
import { clearPhiAccessRecords, enqueuePhiAccessRecord, flushPhiAccessRecords } from "./access-buffer";
import { notePhiAccessStaticRender, readPhiAccessRecordsState, registerPhiAccessStatusResolver } from "./access-state";

const CREDENTIALS = { apiBaseUrl: "http://core.test", internalToken: "token", siteKey: "site" };

function staticRecord(path: string, marker = "m1") {
  const record: PhiAccessRecordInput = {
    ts: Date.now(), host: "example.test", method: "GET", path, status: null, clientAddress: null, userAgent: null,
    language: null, referrer: null, gpc: false, navigation: false, locale: "en",
  };
  enqueuePhiAccessRecord(`id-${path}-${marker}-${Math.random()}`, record, CREDENTIALS, 10);
  notePhiAccessStaticRender(record, marker);
  return record;
}

function sentStatuses(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.flatMap((call) => (JSON.parse(String((call[1] as RequestInit).body)) as PhiAccessBatch).records.map((r) => r.status));
}

beforeEach(() => {
  vi.useFakeTimers();
  clearPhiAccessRecords();
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("@phis/ui/access-records")];
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  clearPhiAccessRecords();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the status of static access records", () => {
  it("stays null while no resolver is registered, and the batch goes out", async () => {
    staticRecord("/en/a");
    await flushPhiAccessRecords();
    expect(sentStatuses(vi.mocked(fetch))).toEqual([null]);
  });

  it("applies what the resolver says, and leaves records that are not static alone", async () => {
    registerPhiAccessStatusResolver(async ({ path }) => (path === "/en/gone" ? 404 : 200));
    staticRecord("/en/a");
    staticRecord("/en/gone");
    enqueuePhiAccessRecord("dyn", { ...staticRecord("/en/x"), path: "/en/dyn" }, CREDENTIALS, 10);
    readPhiAccessRecordsState().records.get("dyn")!.status = null;
    await flushPhiAccessRecords();
    expect(sentStatuses(vi.mocked(fetch)).slice(0, 2)).toEqual([200, 404]);
  });

  it("asks once per marker, locale and path, and again after a publish moved the marker", async () => {
    const resolver = vi.fn(async () => 200);
    registerPhiAccessStatusResolver(resolver);
    staticRecord("/en/a");
    staticRecord("/en/a");
    await flushPhiAccessRecords();
    expect(resolver).toHaveBeenCalledTimes(1);
    staticRecord("/en/a");
    await flushPhiAccessRecords();
    expect(resolver).toHaveBeenCalledTimes(1);
    staticRecord("/en/a", "m2");
    await flushPhiAccessRecords();
    expect(resolver).toHaveBeenCalledTimes(2);
    expect(sentStatuses(vi.mocked(fetch)).every((status) => status === 200)).toBe(true);
  });

  it("asks for at most 50 new paths a flush; the rest go out without a status", async () => {
    const resolver = vi.fn(async () => 200);
    registerPhiAccessStatusResolver(resolver);
    for (let index = 0; index < 60; index += 1) staticRecord(`/en/p${index}`);
    await flushPhiAccessRecords();
    expect(resolver).toHaveBeenCalledTimes(50);
    expect(sentStatuses(vi.mocked(fetch)).filter((status) => status === null)).toHaveLength(10);
  });

  it("leaves null on an error or a timeout, does not remember it, and sends the batch", async () => {
    const resolver = vi.fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockImplementationOnce(() => new Promise<number>(() => undefined))
      .mockResolvedValue(404);
    registerPhiAccessStatusResolver(resolver);
    staticRecord("/en/a");
    staticRecord("/en/b");
    const flushing = flushPhiAccessRecords();
    await vi.advanceTimersByTimeAsync(2_500);
    await flushing;
    expect(sentStatuses(vi.mocked(fetch))).toEqual([null, null]);
    staticRecord("/en/a");
    await flushPhiAccessRecords();
    expect(resolver).toHaveBeenCalledTimes(3);
    expect(sentStatuses(vi.mocked(fetch)).at(-1)).toBe(404);
  });
});
