import { afterEach, describe, expect, it, vi } from "vitest";

import { createPhiKeyedSerializer } from "./keyed-serializer";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "./shared-pending-read";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => { forgetPhiSharedReads(); vi.unstubAllGlobals(); });

describe("the shared pending read", () => {
  it("asks once while pending, gives each caller its own answer and asks anew afterwards", async () => {
    const request = vi.fn(async () => new Response('{"a":1}', { status: 200 }));
    vi.stubGlobal("fetch", request);
    const [first, second] = await Promise.all([fetchPhiSharedRead("/api/x"), fetchPhiSharedRead("/api/x")]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(await first.json()).toEqual({ a: 1 });
    expect(await second.json()).toEqual({ a: 1 });
    await fetchPhiSharedRead("/api/x");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not hand a read begun before a write to the reload after it", async () => {
    const request = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", request);
    const before = fetchPhiSharedRead("/api/x");
    forgetPhiSharedReads();
    await Promise.all([before, fetchPhiSharedRead("/api/x")]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("lets one caller give up without failing the others", async () => {
    const answer = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn(() => answer.promise));
    const gone = new AbortController();
    const left = fetchPhiSharedRead("/api/x", gone.signal);
    const stays = fetchPhiSharedRead("/api/x");
    gone.abort();
    await expect(left).rejects.toThrow();
    answer.resolve(new Response("{}", { status: 403 }));
    expect((await stays).status).toBe(403);
  });
});

describe("the keyed serializer", () => {
  it("runs one key in order and other keys beside it, past a failure", async () => {
    const run = createPhiKeyedSerializer();
    const first = deferred<void>();
    const seen: string[] = [];
    const one = run("a", async () => { await first.promise; seen.push("a1"); throw new Error("refused"); });
    const two = run("a", async () => { seen.push("a2"); });
    await run("b", async () => { seen.push("b"); });
    expect(seen).toEqual(["b"]);
    first.resolve();
    await expect(one).rejects.toThrow("refused");
    await two;
    expect(seen).toEqual(["b", "a1", "a2"]);
  });
});
