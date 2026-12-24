import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_RELEASE_DEFAULT_LABELS, formatPhiPublishedMessage } from "../../../components/widgets/label-types/release";
import { builderWorkspaceStore, setPhiDeveloperBuilderPageControllerSettings } from "./developer-workspace-store";
import { publishPhiDeveloperBuilderDraft, type PhiBuilderTextByOthers } from "./persistence";
import { PHI_WORKSPACE_CATALOG_SCOPE } from "../../../components/workspace/catalog-store";
import type { PhiDeveloperBuilderRegionDraft } from "./developer-workspace-types";
import { createPhiDraftCmsInstanceId } from "../../../types/cms-instance-id";
import { getPhiBuilderDefaultRegionDraft } from "./region-defaults";
import { getPhiBuilderPageDraftKey, getPhiBuilderRegionDraftKey } from "./region-keys";

const text = (contentId: number, versionId: number) => ({
  contentId, instanceId: `i${contentId}`, versionId, storage: "text", preview: "Words",
  writtenBy: { userId: 2, name: "Ada", email: null }, writtenAt: "2026-12-23T10:00:00.000Z",
});
const refusal = (texts: unknown[]) => Response.json({ error: "Others.", code: "texts_by_others", texts }, { status: 409 });
const published = () => Response.json({ revisionId: 1, contents: [{}, {}], withdrawnContents: [{}] });

/** Publishes the Page on screen against the publish answers given in turn; the save always succeeds. */
async function publish(answers: Response[], ask: (texts: readonly PhiBuilderTextByOthers[]) => Promise<"all" | "without" | "cancel">) {
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return Response.json({ revisionId: null });
    if (String(url).endsWith("/publish")) {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return answers.shift()!;
    }
    return Response.json({ revisionId: 1, version: 1, nextNodeSequence: 3, sourcePreset: null, contentVersions: {} });
  });
  setPhiDeveloperBuilderPageControllerSettings(getPhiBuilderPageDraftKey("public", "page_meta", "a"), []);
  const state = {
    ...builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE),
    area: "public" as const,
    pageKey: "a",
    modulePresetPagesByArea: { public: [{ key: "a", title: "A", storagePath: "/a" }] },
    customPages: {},
    persistedPageCatalogByArea: {},
    areaPresetSourcesByArea: {},
  } as unknown as Parameters<typeof publishPhiDeveloperBuilderDraft>[0];
  const result = await publishPhiDeveloperBuilderDraft(
    state,
    {
      [getPhiBuilderRegionDraftKey("public", "content", "a")]: {
        ...getPhiBuilderDefaultRegionDraft("content"),
        rootNode: {
          id: createPhiDraftCmsInstanceId({ domain: "page", draftRevisionId: 1, sequence: 1 }),
          widgetType: "@acme/test/layouts/flex",
          slotIndex: 0,
          sortOrder: 0,
          config: {},
          childLayouts: [],
          childWidgets: [],
        } as unknown as PhiDeveloperBuilderRegionDraft["rootNode"],
      },
    },
    "pages",
    { builderPlugins: [], askTextsByOthers: ask },
  );
  return { bodies, result };
}

afterEach(() => vi.unstubAllGlobals());

describe("publishing with texts others changed", () => {
  it("sends the publish again confirming them", async () => {
    const { bodies, result } = await publish([refusal([text(4, 40)]), published()], async () => "all");
    expect(bodies.map((body) => [body.texts, body.confirmedVersionIds, body.withheldContentIds]))
      .toEqual([["current", [], []], ["current", [40], []]]);
    expect(result.published).toEqual({ contents: 2, withdrawn: 1 });
  });

  it("sends it again withholding them", async () => {
    const { bodies } = await publish([refusal([text(4, 40)]), published()], async () => "without");
    expect(bodies[1]).toMatchObject({ confirmedVersionIds: [], withheldContentIds: [4] });
  });

  it("publishes nothing on Cancel", async () => {
    const { bodies, result } = await publish([refusal([text(4, 40)])], async () => "cancel");
    expect(bodies).toHaveLength(1);
    expect(result.published).toBeNull();
  });

  it("asks again with the new list where somebody wrote in between", async () => {
    const asked: number[][] = [];
    const { bodies } = await publish(
      [refusal([text(4, 40)]), refusal([text(4, 41)]), published()],
      async (texts) => {
        asked.push(texts.map((entry) => entry.versionId));
        return "all";
      },
    );
    expect(asked).toEqual([[40], [41]]);
    expect(bodies[2]).toMatchObject({ confirmedVersionIds: [40, 41] });
  });

  it("asks everything anew where a withheld text may no longer be left out", async () => {
    const notAllowed = Response.json({ error: "No.", code: "withheld_text_not_allowed", contentId: 4 }, { status: 400 });
    const { bodies } = await publish([refusal([text(4, 40)]), notAllowed, published()], async () => "without");
    expect(bodies[2]).toMatchObject({ confirmedVersionIds: [], withheldContentIds: [] });
  });

  it("says what went live and what stays offline", () => {
    expect(formatPhiPublishedMessage(PHI_RELEASE_DEFAULT_LABELS, "page", 2, 1))
      .toBe("Published the Page and 2 contents. 1 withdrawn content stays offline.");
    expect(formatPhiPublishedMessage(PHI_RELEASE_DEFAULT_LABELS, "shell", 0, 0)).toBe("Published the Shell.");
  });
});
