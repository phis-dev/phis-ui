// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiTableProviderRegistration } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_EDITOR_TEXTS_RESOURCE_KEY } from "../ids";
import { PhiEditorTextsTableProviderClient } from "./texts-table";

const registered = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("../../../../components/widgets/client/shared/phi-table-provider", () => ({
  PhiTableProviderClient: ({ registration }: { registration: unknown }) => {
    registered.current = registration;
    return null;
  },
}));

const item = {
  contentId: 4,
  instanceId: "i",
  storage: "text",
  value: "Hello",
  currentVersionId: 3,
  publishedVersionId: 3,
  submittedVersionId: 3,
  state: "submitted",
  withdrawn: false,
  place: null,
  writtenBy: null,
  writtenAt: "2026-12-23T10:00:00.000Z",
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The Provider with its one row listed, and what `answer` says to every act. */
async function listed(answer: () => Response) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    return url.startsWith("/api/site/editor/texts") ? Response.json({ rows: [item], total: 1 }) : answer();
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<PhiEditorTextsTableProviderClient><span /></PhiEditorTextsTableProviderClient>);
  const provider = registered.current as PhiTableProviderRegistration;
  const signal = new AbortController().signal;
  await provider.query({ resourceKey: PHI_EDITOR_TEXTS_RESOURCE_KEY, query: {}, signal } as never);
  const act = (actionKey: string) => provider.mutate!({
    kind: "action", actionKey, rowIdentity: 4, resourceKey: PHI_EDITOR_TEXTS_RESOURCE_KEY, query: {}, signal,
  } as never);
  return { act, fetchMock };
}

describe("the Texts Table Provider's acts that take something back", () => {
  it.each([
    ["withdrawSubmission", "/api/site/editor/content/submit?contentId=4"],
    ["takeOffLive", "/api/site/editor/content/publish?contentId=4"],
  ])("sends %s as a DELETE and reads the list again", async (actionKey, url) => {
    const { act, fetchMock } = await listed(() => Response.json({ withdrawn: true }));
    expect(await act(actionKey)).toEqual({ status: "accepted", invalidation: "resource" });
    const [calledUrl, init] = fetchMock.mock.calls[1]!;
    expect(calledUrl).toBe(url);
    expect(init?.method).toBe("DELETE");
    expect(init?.body).toBeUndefined();
  });

  it.each(["withdrawSubmission", "takeOffLive"])("says Core's refusal of %s and reads the list again", async (actionKey) => {
    const { act } = await listed(() => Response.json({ error: "No such content." }, { status: 404 }));
    expect(await act(actionKey)).toEqual({ status: "accepted", invalidation: "resource", message: "No such content." });
  });

  it("fails on a server error", async () => {
    const { act } = await listed(() => new Response(null, { status: 500 }));
    await expect(act("takeOffLive")).rejects.toThrow("Texts request failed with status 500.");
  });
});
