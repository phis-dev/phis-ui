import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// One request's memo, as React gives a render: the first call makes it, the next calls read it.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <T,>(make: () => T) => {
    let made: { value: T } | null = null;
    return () => (made ??= { value: make() }).value;
  },
}));

import { clearPhiAccessRecords, enqueuePhiAccessRecord, readPhiAccessRecordsState } from "../gateway/access-buffer";
import { notePhiAccessRefusal, notePhiAccessSuccess, rememberPhiAccessRequestId } from "./access-status";

const CREDENTIALS = { apiBaseUrl: "http://core.test", internalToken: "t", siteKey: "s" };

function buffer(id: string) {
  enqueuePhiAccessRecord(id, {
    ts: 1, host: "example.test", method: "GET", path: "/en/missing", status: null, clientAddress: null,
    userAgent: null, language: null, referrer: null, gpc: false, navigation: false, locale: "en",
  }, CREDENTIALS, 10);
  return readPhiAccessRecordsState().records.get(id)!;
}

afterEach(() => {
  clearPhiAccessRecords();
});

describe("the status a missing page gives its access record", () => {
  it("sets 404 on the record the proxy buffered, found by the id the request carried", () => {
    const record = buffer("request-1");
    rememberPhiAccessRequestId("request-1");
    notePhiAccessRefusal(404);
    expect(record.status).toBe(404);
  });

  it("changes nothing where the request carried no id, or the record was already sent", () => {
    const record = buffer("request-2");
    rememberPhiAccessRequestId(null);
    notePhiAccessRefusal(404);
    expect(record.status).toBeNull();
    rememberPhiAccessRequestId("sent-already");
    expect(() => notePhiAccessRefusal(404)).not.toThrow();
    expect(record.status).toBeNull();
  });
});

describe("the status a page that exists gives its access record", () => {
  it("says 200 where nothing was said, and lets a later refusal or forward overwrite it", () => {
    const record = buffer("request-3");
    rememberPhiAccessRequestId("request-3");
    notePhiAccessSuccess();
    expect(record.status).toBe(200);
    notePhiAccessRefusal(404);
    expect(record.status).toBe(404);
    const forwarded = buffer("request-4");
    rememberPhiAccessRequestId("request-4");
    notePhiAccessSuccess();
    notePhiAccessRefusal(307);
    expect(forwarded.status).toBe(307);
  });

  it("does not overwrite what was said before it, and changes nothing without an id", () => {
    const record = buffer("request-5");
    record.status = 307;
    rememberPhiAccessRequestId("request-5");
    notePhiAccessSuccess();
    expect(record.status).toBe(307);
    rememberPhiAccessRequestId(null);
    expect(() => notePhiAccessSuccess()).not.toThrow();
  });
});
