// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiTableProviderRegistration } from "../../../../components/widgets/client/shared/phi-table-provider";

const registrations = vi.hoisted(() => [] as unknown[]);
vi.mock("../../../../components/widgets/client/shared/phi-table-provider", () => ({
  createPhiTableProviderClient: (registration: unknown) => {
    registrations.push(registration);
    return () => null;
  },
}));

await import("./table");

afterEach(() => vi.unstubAllGlobals());

describe("the Revisions history actions", () => {
  it("does not read the history to refresh, which the view's own reload does", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { mutate } = registrations[0] as PhiTableProviderRegistration;
    const result = await mutate!({
      kind: "action",
      resourceKey: "history",
      actionKey: "refresh",
      params: { labels: {}, locale: "en", timeZone: "UTC", area: "public", kind: "area", scopeKey: "public" },
      query: {},
      signal: new AbortController().signal,
    } as never);
    expect(result).toMatchObject({ status: "accepted", invalidation: "view" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
