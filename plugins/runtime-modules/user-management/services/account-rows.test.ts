import { PhiMemberTokenFlag, PhiMemberTokenScope } from "@phis/contracts/member-token";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readPhiMemberIdentityRows, readPhiSiteMemberTokenRows } from "./account-rows";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const signal = new AbortController().signal;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const words = { account_shared: "Shared.", last_sign_in_method: "Last way in.", token_not_found: "Gone." };

async function loadProvider() {
  vi.stubGlobal("document", { cookie: "" });
  const { PhiUserManagementTableProviderClient } = await import("./table");
  const { createElement } = await import("react");
  const { renderToString } = await import("react-dom/server");
  const { usePhiTableProvider } = await import("../../../../components/widgets/client/shared/phi-table-provider");
  const { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } = await import("../ids");
  let provider: ReturnType<typeof usePhiTableProvider>["provider"] = null;
  function Probe() {
    provider = usePhiTableProvider({
      providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: "identities",
    }).provider;
    return null;
  }
  renderToString(createElement(PhiUserManagementTableProviderClient, null, createElement(Probe)));
  return provider!;
}

describe("a member's token row", () => {
  it("names the scopes and says where the operator issued it", () => {
    expect(readPhiSiteMemberTokenRows({ tokens: [{
      id: "a1", userId: 3, name: "Ada", email: "ada@example.org", label: "CI",
      scopeFlags: PhiMemberTokenScope.Read | PhiMemberTokenScope.Publish,
      flags: PhiMemberTokenFlag.OperatorIssued,
      createdAt: "2026-12-01T00:00:00Z", expiresAt: "2027-03-01T00:00:00Z", lastUsedAt: null, lastUsedAddress: null,
    }] })).toEqual([{
      id: "a1", name: "Ada", email: "ada@example.org", label: "CI", scopes: ["read", "publish"],
      createdAt: "2026-12-01T00:00:00Z", expiresAt: "2027-03-01T00:00:00Z", lastUsedAt: null, operatorIssued: true,
    }]);
  });

  it("is no list where the answer is malformed", () => {
    expect(readPhiSiteMemberTokenRows({ tokens: [{ id: "a1" }] })).toBeNull();
    expect(readPhiMemberIdentityRows({ identities: [{ id: "1" }] })).toBeNull();
  });
});

describe("a member's sign-in providers", () => {
  it("says a shared account plainly on the list read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ code: "account_shared", error: "x" }, 409)));
    const provider = await loadProvider();
    await expect(provider.query({
      resourceKey: "identities", query: { filters: { userId: 4 } }, params: { words }, signal,
    } as never)).rejects.toThrow("Shared.");
  });

  it("unlinks by person and identity, and tells the refusal in the Page's words", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ code: "last_sign_in_method", error: "x" }, 409);
    });
    vi.stubGlobal("fetch", fetch);
    const provider = await loadProvider();
    await expect(provider.mutate!({
      resourceKey: "identities", kind: "action", actionKey: "unlink", rowIdentity: "9",
      query: { filters: { userId: 4 } }, params: { words }, signal,
    } as never)).resolves.toMatchObject({ status: "rejected", errorCode: "last_sign_in_method", message: "Last way in." });
    expect(fetch.mock.calls[0]![0]).toBe("/api/site/admin/users/identities?userId=4&identityId=9");
    expect(fetch.mock.calls[0]![1]?.method).toBe("DELETE");
  });
});
