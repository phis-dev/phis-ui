import { describe, expect, it } from "vitest";

import { createPhiPageReference } from "../../../../types/references";
import { toPhiEditorTextRow } from "./texts-rows";

const sitePage = createPhiPageReference({ kind: "site", pageScopeId: 12 });
const homePage = createPhiPageReference({ kind: "module", ownerModuleId: "@phis/dev/modules/site", presetKey: "home" });

const item = {
  contentId: 4,
  instanceId: "i",
  storage: "html",
  value: "<p>Hello&nbsp;<b>world</b></p>",
  currentVersionId: 3,
  publishedVersionId: 2,
  submittedVersionId: null,
  state: "draft",
  withdrawn: false,
  place: { scope: "page", area: "public", pageScopeId: 12, path: "/about", ownerModuleId: null, presetKey: null },
  writtenBy: { userId: 1, name: null, email: "a@x" },
  writtenAt: "2026-12-23T10:00:00.000Z",
};

describe("the Texts list's rows", () => {
  it("shows the words without markup and keeps them as written for the dialog", () => {
    expect(toPhiEditorTextRow(item)).toMatchObject({
      text: "Hello world",
      value: item.value,
      where: "public · /about",
      writtenBy: "a@x",
      baseVersionId: 3,
      canSubmit: true,
      canPublish: true,
      canSendBack: false,
      pageHref: `/editor/phis/ui/pages?area=public&page=${encodeURIComponent(sitePage)}`,
    });
  });

  it("offers nothing to submit for a text that waits, and links the header and footer", () => {
    expect(toPhiEditorTextRow({ ...item, submittedVersionId: 3, state: "submitted", place: { scope: "area", area: "app" } }))
      .toMatchObject({ canSubmit: false, canSendBack: true, pageHref: "/editor/phis/ui/pages?area=app&page=chrome" });
  });

  it("links a Module's Page by its identity, stored or not", () => {
    const place = { scope: "page", area: "public", pageScopeId: null, ownerModuleId: "@phis/dev/modules/site", presetKey: "home" };
    expect(toPhiEditorTextRow({ ...item, place }))
      .toMatchObject({ pageHref: `/editor/phis/ui/pages?area=public&page=${encodeURIComponent(homePage)}`, where: "public · home" });
  });

  it("links no Page a text names neither by its identity nor by its scope", () => {
    expect(toPhiEditorTextRow({ ...item, place: { scope: "page", area: "public", presetKey: "home" } }))
      .toMatchObject({ pageHref: "", where: "public · home" });
    expect(toPhiEditorTextRow({ ...item, place: null })).toMatchObject({ pageHref: "", where: "" });
  });

  it("takes Core's state for a withdrawn text and keeps Publish as its way back", () => {
    expect(toPhiEditorTextRow({ ...item, publishedVersionId: null, state: "withdrawn", withdrawn: true }))
      .toMatchObject({ state: "withdrawn", withdrawn: true, canPublish: true });
    expect(toPhiEditorTextRow({ ...item, submittedVersionId: 3, state: "submitted", withdrawn: true }))
      .toMatchObject({ state: "submitted", withdrawn: true });
    expect(() => toPhiEditorTextRow({ ...item, withdrawn: undefined })).toThrow(/withdrawn/);
  });

  it("offers to take off whatever has a version on the live Site, and nothing that has none", () => {
    expect(toPhiEditorTextRow(item).canTakeOffLive).toBe(true);
    expect(toPhiEditorTextRow({ ...item, publishedVersionId: 3, state: "published" }))
      .toMatchObject({ canTakeOffLive: true, canPublish: false, canSendBack: false });
    expect(toPhiEditorTextRow({ ...item, submittedVersionId: 3, state: "submitted" }).canTakeOffLive).toBe(true);
    expect(toPhiEditorTextRow({ ...item, publishedVersionId: null }).canTakeOffLive).toBe(false);
    expect(toPhiEditorTextRow({ ...item, publishedVersionId: null, state: "withdrawn", withdrawn: true }).canTakeOffLive)
      .toBe(false);
  });

  it("refuses a row of another shape instead of leaving it out", () => {
    expect(() => toPhiEditorTextRow({ ...item, state: "gone" })).toThrow(/state/);
    expect(() => toPhiEditorTextRow({ ...item, currentVersionId: "3" })).toThrow(/currentVersionId/);
    expect(toPhiEditorTextRow({ ...item, value: "" })).toMatchObject({ value: "", text: "" });
  });
});
