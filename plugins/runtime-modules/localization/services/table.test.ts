import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_LOCALIZATION_TABLE_PARAM_KEYS } from "../table-params";
import { PhiLocalizationTableProviderClient } from "./table";
import type { PhiTableProviderRegistration } from "../../../../components/widgets/client/shared/phi-table-provider";

vi.mock("../../../../components/runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useRef: <T,>(value: T) => ({ current: value }),
    useCallback: <T,>(fn: T) => fn,
    useMemo: <T,>(fn: () => T) => fn(),
  };
});

function registration(): PhiTableProviderRegistration {
  const render = PhiLocalizationTableProviderClient as unknown as (props: { children: null }) => { props: { registration: PhiTableProviderRegistration } };
  return render({ children: null }).props.registration;
}

function request(params?: Record<string, unknown>) {
  return {
    kind: "action" as const,
    resourceKey: "editorTranslations",
    actionKey: "deleteSelected",
    selectedRowIdentities: ["1:de", "2:de", "3:de"],
    query: {},
    params,
    signal: new AbortController().signal,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("the Editor translations bulk delete", () => {
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("names every selected variant in one call and refreshes the view", async () => {
    const fetchMock = vi.fn(async () => answer({ deletedCount: 3, failedIds: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await registration().mutate!(request());
    expect(result).toEqual({ status: "accepted", invalidation: "view" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/site/editor/translations?id=1%3Ade&id=2%3Ade&id=3%3Ade");
    expect(init.method).toBe("DELETE");
  });

  it("says how many of them could not be deleted", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ deletedCount: 2, failedIds: ["2:de"] })));
    const result = await registration().mutate!(request({ [PHI_LOCALIZATION_TABLE_PARAM_KEYS.deleteFailedText]: "%1 of %2 gone wrong" }));
    expect(result).toMatchObject({ status: "rejected", invalidation: "view", errorCode: "delete-failed", message: "1 of 3 gone wrong" });
  });

  it("counts every variant as not deleted when the call is refused", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ error: "nope" }, 403)));
    const result = await registration().mutate!(request({ [PHI_LOCALIZATION_TABLE_PARAM_KEYS.deleteFailedText]: "%1 of %2 gone wrong" }));
    expect(result).toMatchObject({ status: "rejected", message: "3 of 3 gone wrong" });
  });
});
