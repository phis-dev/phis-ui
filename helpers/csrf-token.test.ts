import { afterEach, describe, expect, it, vi } from "vitest";

import { readPhiCsrfToken } from "./csrf-token";

function stubCookie(value: string) {
  vi.stubGlobal("document", { cookie: value });
}

function stubFetch(token = "fresh") {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token }), {
    status: 200,
    headers: { "content-type": "application/json" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readPhiCsrfToken", () => {
  it("uses the cookie and does not fetch where one is held", async () => {
    stubCookie("a=1; phis_csrf=held%20token; b=2");
    const fetchMock = stubFetch();
    await expect(readPhiCsrfToken()).resolves.toBe("held token");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads the cookie on every call, so a rotated token is picked up", async () => {
    stubCookie("phis_csrf=one");
    stubFetch();
    await expect(readPhiCsrfToken()).resolves.toBe("one");
    stubCookie("phis_csrf=two");
    await expect(readPhiCsrfToken()).resolves.toBe("two");
  });

  it("shares one request between concurrent callers without a cookie", async () => {
    stubCookie("");
    const fetchMock = stubFetch("shared");
    const tokens = await Promise.all([readPhiCsrfToken(), readPhiCsrfToken(), readPhiCsrfToken()]);
    expect(tokens).toEqual(["shared", "shared", "shared"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await readPhiCsrfToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("lets one caller give up without failing the other", async () => {
    stubCookie("");
    stubFetch("shared");
    const controller = new AbortController();
    const first = readPhiCsrfToken({ signal: controller.signal });
    const second = readPhiCsrfToken();
    controller.abort();
    await expect(first).rejects.toBeDefined();
    await expect(second).resolves.toBe("shared");
  });
});
