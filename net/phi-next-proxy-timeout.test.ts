import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./log", () => ({ logRuntimeEvent: () => undefined }));

import { PhiNextProxy } from "./phi-next-proxy";

/** Core answers after 30 ms, unless the signal gives up first; the door's header timeout is 5 ms. */
function slowCore() {
  const signals: AbortSignal[] = [];
  vi.stubGlobal("fetch", (_url: unknown, init: RequestInit) => new Promise<Response>((resolve, reject) => {
    signals.push(init.signal!);
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
    setTimeout(() => resolve(new Response("ok")), 30);
  }));
  return signals;
}

const proxy = PhiNextProxy({
  upstreamBaseUrl: "http://core.test",
  upstreamPrefix: "/api/site",
  timeoutMs: 5,
  logLabel: "test",
  missingBaseUrlMessage: "missing",
  buildHeaders: () => new Headers(),
  untimedRequest: (_request, path) => path?.[0] === "long",
});

const call = (name: string, signal?: AbortSignal) => proxy.POST(
  new NextRequest(`https://site.test/api/site/${name}`, { method: "POST", ...(signal ? { signal } : {}) }),
  { params: Promise.resolve({ path: [name] }) },
);

describe("an untimed request", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("waits for Core past the header timeout, and no other request does", async () => {
    slowCore();
    expect((await call("long")).status).toBe(200);
    expect((await call("short")).status).toBe(504);
  });

  it("stays a write that a leaving browser does not cancel", async () => {
    const signals = slowCore();
    const browser = new AbortController();
    const answer = call("long", browser.signal);
    await new Promise((resolve) => setTimeout(resolve, 10));
    browser.abort();

    expect((await answer).status).toBe(200);
    expect(signals[0]!.aborted).toBe(false);
  });
});
