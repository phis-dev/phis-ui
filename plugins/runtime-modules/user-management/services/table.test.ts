import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS } from "../ids";
import { PhiUserManagementTableProviderClient } from "./table";

// The Provider's registration itself, so its `mutate` can be asked without a React tree.
vi.mock("../../../../components/widgets/client/shared/phi-table-provider", () => ({
  createPhiTableProviderClient: (registration: unknown) => registration,
}));

/** Only an accepted result reads the list again, so a row Core no longer has is answered as one. */
function mutate(resourceKey: string, actionKey: string) {
  return (PhiUserManagementTableProviderClient as unknown as { mutate: (request: never) => unknown }).mutate({
    kind: "action", resourceKey, actionKey, rowIdentity: "3", selectedRowIdentities: [],
    query: { filters: { userId: 7 } },
    params: { words: { token_not_found: "Token gone.", identity_not_found: "Provider gone.", last_sign_in_method: "Keep one." } },
    signal: new AbortController().signal,
  } as never);
}

const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

afterEach(() => vi.unstubAllGlobals());

describe("revoking and unlinking", () => {
  it("reads the list again where the row is gone", async () => {
    answer(404, {});
    expect(await mutate(PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens, "revoke"))
      .toEqual({ status: "accepted", invalidation: "view", message: "Token gone." });
    answer(404, { code: "identity_not_found" });
    expect(await mutate(PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities, "unlink"))
      .toEqual({ status: "accepted", invalidation: "view", message: "Provider gone." });
  });

  it("keeps any other refusal a refusal", async () => {
    answer(409, { code: "last_sign_in_method" });
    expect(await mutate(PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities, "unlink"))
      .toMatchObject({ status: "rejected", errorCode: "last_sign_in_method" });
  });
});
