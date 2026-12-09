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
  it("deletes each selected variant through the single-row route and refreshes the view", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ deletedCount: 1 }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await registration().mutate!(request());
    expect(result).toEqual({ status: "accepted", invalidation: "view" });
    expect(fetchMock.mock.calls.map((call) => String((call as unknown[])[0]))).toEqual([
      "/api/site/editor/translations?msgId=1&locale=de",
      "/api/site/editor/translations?msgId=2&locale=de",
      "/api/site/editor/translations?msgId=3&locale=de",
    ]);
    expect(fetchMock.mock.calls.every((call) => ((call as unknown[])[1] as RequestInit).method === "DELETE")).toBe(true);
  });

  it("goes on after a refusal and says how many could not be deleted", async () => {
    let call = 0;
    const fetchMock = vi.fn(async () => {
      call += 1;
      return call === 2
        ? new Response(JSON.stringify({ error: "nope" }), { status: 409, headers: { "content-type": "application/json" } })
        : new Response(JSON.stringify({ deletedCount: 1 }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await registration().mutate!(request({ [PHI_LOCALIZATION_TABLE_PARAM_KEYS.deleteFailedText]: "%1 of %2 gone wrong" }));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({ status: "rejected", invalidation: "view", errorCode: "delete-failed", message: "1 of 3 gone wrong" });
  });
});
