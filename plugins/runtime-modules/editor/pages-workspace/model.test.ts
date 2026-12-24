import { describe, expect, it } from "vitest";

import {
  applyPhiEditorContentState,
  buildPhiEditorContentItemChunks,
  listPhiEditorPublishTexts,
  listPhiEditorSubmitTexts,
  listPhiEditorTextsByOthers,
  listPhiEditorUnpublishedTexts,
  readPhiEditorBoundPatch,
  readPhiEditorContentStates,
  type PhiEditorPageText,
} from "./model";

function text(patch: Partial<PhiEditorPageText>): PhiEditorPageText {
  return {
    instanceId: "a",
    label: "text",
    storage: "text",
    sourceField: "text",
    fontSize: null,
    fontFamily: null,
    value: "x",
    savedValue: "x",
    contentId: 1,
    versionId: 2,
    publishedVersionId: 1,
    submittedVersionId: null,
    withdrawn: false,
    writtenBy: { userId: 7, name: "A" },
    writtenAt: null,
    conflict: null,
    reloadKey: 0,
    ...patch,
  };
}

describe("the Pages workspace's texts", () => {
  it("drops everything a field hands back but the bound value", () => {
    const patch = { sourceKind: "asset", assetId: 5, variantKey: "card", imageSize: undefined, mask: "x" };
    expect(readPhiEditorBoundPatch(patch, "assetId")).toBe(5);
    expect(readPhiEditorBoundPatch({ fontSize: "lg", color: "#000" }, "text")).toBeUndefined();
  });

  it("publishes what is not live and submits what does not wait already", () => {
    const texts = [
      text({}),
      text({ instanceId: "live", versionId: 3, publishedVersionId: 3 }),
      text({ instanceId: "waiting", submittedVersionId: 2 }),
      text({ instanceId: "unwritten", contentId: null, versionId: null }),
    ];
    expect(listPhiEditorUnpublishedTexts(texts).map((entry) => entry.instanceId)).toEqual(["a", "waiting"]);
    expect(listPhiEditorSubmitTexts(texts).map((entry) => entry.instanceId)).toEqual(["a"]);
  });

  it("publishes no withdrawn text with the Page, and submits it like any other", () => {
    const texts = [text({}), text({ instanceId: "gone", publishedVersionId: null, withdrawn: true })];
    expect(listPhiEditorPublishTexts(texts).map((entry) => entry.instanceId)).toEqual(["a"]);
    expect(listPhiEditorSubmitTexts(texts).map((entry) => entry.instanceId)).toEqual(["a", "gone"]);
  });

  it("asks only about live texts somebody else changed", () => {
    const texts = [
      text({ instanceId: "mine" }),
      text({ instanceId: "theirs", writtenBy: { userId: 8, name: "B" } }),
      text({ instanceId: "nobody", writtenBy: null }),
      text({ instanceId: "new", publishedVersionId: null, writtenBy: { userId: 8, name: "B" } }),
    ];
    expect(listPhiEditorTextsByOthers(texts, 7).map((entry) => entry.instanceId)).toEqual(["theirs", "nobody"]);
  });

  it("splits one act into calls Core takes", () => {
    const texts = Array.from({ length: 201 }, (_, index) => text({ contentId: index + 1 }));
    expect(buildPhiEditorContentItemChunks(texts).map((chunk) => chunk.length)).toEqual([200, 1]);
  });

  it("keeps words not yet saved, and the version they build on, over what a read answers", () => {
    const state = readPhiEditorContentStates({ contents: [{
      instanceId: "a", contentId: 1, currentVersionId: 9, publishedVersionId: 1, submittedVersionId: null,
      withdrawn: true, value: "theirs", currentWrittenBy: { userId: 8, name: null, email: "b@x" }, currentWrittenAt: "t",
    }] }).get("a")!;
    expect(state.writtenBy).toEqual({ userId: 8, name: "b@x" });
    expect(applyPhiEditorContentState(text({ value: "typed" }), state))
      .toMatchObject({ value: "typed", savedValue: "x", versionId: 2, reloadKey: 0, withdrawn: true });
    expect(applyPhiEditorContentState(text({}), state))
      .toMatchObject({ value: "theirs", versionId: 9, reloadKey: 1 });
  });

  it("refuses an answer of another shape instead of leaving a content out", () => {
    expect(() => readPhiEditorContentStates({ contents: [{ instanceId: "a" }] })).toThrow(/contentId/);
    expect(() => readPhiEditorContentStates({})).toThrow(/contents/);
    expect(() => readPhiEditorContentStates({ contents: [{
      instanceId: "a", contentId: 1, currentVersionId: 9, publishedVersionId: null, submittedVersionId: null,
      value: "x",
    }] })).toThrow(/withdrawn/);
  });
});
