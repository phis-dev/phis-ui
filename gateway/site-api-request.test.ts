import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

/* `React.cache` memoizes inside a server render only; this stands in for one render. */
const request = vi.hoisted(() => ({ id: 0 }));
vi.mock("react", () => ({
  cache: (load: () => unknown) => {
    const answers = new Map<number, unknown>();
    return () => {
      if (!answers.has(request.id)) answers.set(request.id, load());
      return answers.get(request.id);
    };
  },
}));
vi.mock("server-only", () => ({}));

import { fetchPhiSiteApi } from "./site-api-request";

const REQUEST = {
  context: "test",
  apiBaseUrl: "https://core.test",
  internalToken: "token",
  siteKey: "site",
  path: "/api/v1/x",
  failure: "Failed",
};

describe("Core reads within one request", () => {
  afterEach(() => {
    request.id += 1;
    vi.unstubAllGlobals();
  });

  it("asks Core once for two identical reads and gives each its own payload", async () => {
    const fetchMock = vi.fn(async () => new Response('{"items":[1]}'));
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([
      fetchPhiSiteApi<{ items: number[] }>(REQUEST),
      fetchPhiSiteApi<{ items: number[] }>(REQUEST),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
  });

  it("asks again for another viewer and in the next request", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);

    await fetchPhiSiteApi({ ...REQUEST, cookieHeader: "phis_session=a" });
    await fetchPhiSiteApi({ ...REQUEST, cookieHeader: "phis_session=b" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    request.id += 1;
    await fetchPhiSiteApi({ ...REQUEST, cookieHeader: "phis_session=a" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("ends a read Core never answers at the Site's configured limit", async () => {
    const siteRoot = mkdtempSync(path.join(tmpdir(), "phi-core-read-"));
    mkdirSync(path.join(siteRoot, "config"));
    writeFileSync(path.join(siteRoot, "config", "site-runtime.json"), '{"network":{"internalApiTimeoutMs":30}}');
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(siteRoot);
    vi.stubGlobal("fetch", vi.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    })));

    try {
      await expect(fetchPhiSiteApi(REQUEST)).rejects.toMatchObject({ name: "TimeoutError" });
    } finally {
      cwd.mockRestore();
      rmSync(siteRoot, { recursive: true, force: true });
    }
  }, 2000);
});
