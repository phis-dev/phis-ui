import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiAdminAddonRequestsTableProviderClient } from "./addon-requests-table";
import { PhiAdminWellKnownTableProviderClient } from "./well-known-table";

// The Provider's registration itself, so its `mutate` can be asked without a React tree.
vi.mock("../../../../components/widgets/client/shared/phi-table-provider", () => ({
  createPhiTableProviderClient: (registration: unknown) => registration,
}));

/** Only an accepted result reads the list again, so a row Core no longer has is answered as one. */
function mutate(client: unknown, actionKey: string, words: Record<string, string>) {
  return (client as { mutate: (request: never) => unknown }).mutate({
    kind: "action", actionKey, rowIdentity: "a.txt", selectedRowIdentities: [], query: {},
    params: { words }, signal: new AbortController().signal,
  } as never);
}

const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

afterEach(() => vi.unstubAllGlobals());

describe("a row that is gone or closed already", () => {
  const words = { failed: "Not saved.", not_found: "Gone.", closed: "Closed.", invalid_name: "Bad name." };

  it("reads the Well-known list again and says why", async () => {
    answer(404, { code: "not_found" });
    expect(await mutate(PhiAdminWellKnownTableProviderClient, "remove", words))
      .toEqual({ status: "accepted", invalidation: "view", message: "Gone." });
    answer(400, { code: "invalid_name" });
    expect(await mutate(PhiAdminWellKnownTableProviderClient, "remove", words))
      .toMatchObject({ status: "rejected", errorCode: "invalid_name" });
  });

  it("reads the Add-on requests again and says why", async () => {
    answer(404, {});
    expect(await mutate(PhiAdminAddonRequestsTableProviderClient, "withdraw", words))
      .toEqual({ status: "accepted", invalidation: "view", message: "Gone." });
    answer(409, { code: "closed" });
    expect(await mutate(PhiAdminAddonRequestsTableProviderClient, "withdraw", words))
      .toEqual({ status: "accepted", invalidation: "view", message: "Closed." });
  });
});
