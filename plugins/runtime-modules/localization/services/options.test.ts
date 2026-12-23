import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PhiLocalizationSiteLocalesOptionsProviderClient,
  PhiLocalizationTranslationContextsOptionsProviderClient,
} from "./options";

vi.mock("../../../../components/controls/phi-options-provider", () => ({
  createPhiControlOptionsProviderClient: (registration: unknown) => registration,
}));

afterEach(() => vi.unstubAllGlobals());

describe("the Editor translation workspace options", () => {
  it("reads the workspace once for the two selects that load together", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ contexts: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const load = (provider: unknown) => (provider as { load: () => Promise<unknown> }).load();
    await Promise.all([
      load(PhiLocalizationSiteLocalesOptionsProviderClient),
      load(PhiLocalizationTranslationContextsOptionsProviderClient),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // The one reader that shows the contexts asks for them.
    expect(fetchMock).toHaveBeenCalledWith("/api/site/editor/translations?page=1&pageSize=1&contexts=1", expect.anything());
    // Answered, so the next one asks again.
    await load(PhiLocalizationSiteLocalesOptionsProviderClient);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
