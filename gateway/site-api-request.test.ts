import { afterEach, describe, expect, it, vi } from "vitest";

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

describe("fetchPhiSiteApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // React deduplicates identical reads within one render only where the request carries no signal.
  it("sends a read without a signal", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);

    await fetchPhiSiteApi(REQUEST);

    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeUndefined();
  });
});
