import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPhiGrantViewerUserId } from "./viewer-user-id";

afterEach(() => vi.unstubAllGlobals());

describe("the signed-in account's id", () => {
  it("is asked again after a refused answer and kept once one names the account", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValue(new Response(JSON.stringify({ user: { id: 7 } }), { status: 200 }));
    vi.stubGlobal("fetch", request);
    expect(await fetchPhiGrantViewerUserId()).toBeNull();
    expect(await fetchPhiGrantViewerUserId()).toBe(7);
    expect(await fetchPhiGrantViewerUserId()).toBe(7);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
