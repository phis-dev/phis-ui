// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PhiBuilderNavigationTree } from "../../../helpers/cms-navigation-catalog";
import {
  loadPhiBuilderNavigationDraft,
  publishPhiBuilderNavigationDraft,
  savePhiBuilderNavigationDraft,
} from "./navigation-persistence";
import {
  clearPhiBuilderNavigationDraft,
  getPhiBuilderNavigationDraftSnapshot,
  setPhiBuilderNavigationDraft,
} from "./navigation-store";

const tree = (baseRevisionId: number | null): PhiBuilderNavigationTree => ({
  key: "public:header",
  label: null,
  items: [],
  descriptorSurface: { navKey: "public:header", label: { defaultMessage: "Header" }, items: [] } as never,
  diagnostics: [],
  draftAllocation: { revisionId: 9, nextNodeSequence: 1 },
  baseRevisionId,
});

const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
  Response.json({ error: "Gone.", code: "cms_reference_missing" }, { status: 409 }));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  clearPhiBuilderNavigationDraft("public:header");
});
afterEach(() => vi.unstubAllGlobals());

describe("a Navigation's base revision", () => {
  it("is not taken back by an older snapshot, and starts over after a discard", () => {
    setPhiBuilderNavigationDraft("public:header", tree(12));
    setPhiBuilderNavigationDraft("public:header", tree(9));
    expect(getPhiBuilderNavigationDraftSnapshot("public:header")?.baseRevisionId).toBe(12);

    clearPhiBuilderNavigationDraft("public:header");
    setPhiBuilderNavigationDraft("public:header", tree(9));
    expect(getPhiBuilderNavigationDraftSnapshot("public:header")?.baseRevisionId).toBe(9);
  });

  it("is what a save states", async () => {
    await expect(savePhiBuilderNavigationDraft(tree(12))).rejects.toThrow("no longer exists");
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toMatchObject({ baseRevisionId: 12 });
  });

  it("comes back with each carried folder target", async () => {
    const carry = {
      key: "public:footer",
      baseRevisionId: 3,
      revisionId: 4,
      nextNodeSequence: 1,
      folders: [{ address: "/docs", target: null }],
    };
    fetchMock.mockResolvedValueOnce(Response.json({ revisionId: 13, nextNodeSequence: 1, carriedOver: [carry] }));

    expect((await savePhiBuilderNavigationDraft(tree(12))).carriedOver).toEqual([carry]);
  });

  it("words the refusal of a dead reference on publish", async () => {
    await expect(publishPhiBuilderNavigationDraft("public:header", 12)).rejects.toThrow(
      "A picture or Page used here no longer exists. Replace or remove it, then try again. (Gone.)",
    );
  });
});

describe("a Navigation draft read", () => {
  const load = () => loadPhiBuilderNavigationDraft("public:header", tree(null).descriptorSurface);

  it("finds no draft where the answer says revisionId null", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ revisionId: null }));

    expect(await load()).toBeNull();
  });

  it("fails on a 404", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Not found." }, { status: 404 }));

    await expect(load()).rejects.toThrow("Not found.");
  });
});
