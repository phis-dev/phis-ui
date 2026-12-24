import { describe, expect, it, vi } from "vitest";

import { requestPhiJson } from "../../../../helpers/client-json-request";
import type { PhiEditorPageText } from "./model";
import { savePhiEditorText } from "./requests";

vi.mock("../../../../helpers/client-json-request", async (original) => ({
  ...await original<typeof import("../../../../helpers/client-json-request")>(),
  requestPhiJson: vi.fn(),
}));

const text = { instanceId: "i", storage: "text", value: "Words", versionId: 1 } as PhiEditorPageText;

describe("a refused save", () => {
  it("is recognised where Core says the text begins like another one", async () => {
    vi.mocked(requestPhiJson).mockResolvedValue({
      ok: false, status: 400, payload: { error: "Hash collision detected for tr_site_msg: {\"siteId\":1}" },
    });
    await expect(savePhiEditorText(text, "public", { scope: "area" })).resolves.toMatchObject({ kind: "failed", sameStart: true });
  });

  it("keeps Core's words otherwise", async () => {
    vi.mocked(requestPhiJson).mockResolvedValue({ ok: false, status: 400, payload: { error: "value must be a string." } });
    await expect(savePhiEditorText(text, "public", { scope: "area" }))
      .resolves.toEqual({ kind: "failed", message: "value must be a string.", sameStart: false });
  });
});

describe("a cleared image", () => {
  const image = { instanceId: "i", storage: "asset", value: null, versionId: 3 } as PhiEditorPageText;

  it("is saved as no image, said as null", async () => {
    vi.mocked(requestPhiJson).mockResolvedValue({
      ok: true, status: 200, payload: { contentId: 1, versionId: 4, value: null },
    });
    await expect(savePhiEditorText(image, "public", { scope: "area" }))
      .resolves.toEqual({ kind: "saved", contentId: 1, versionId: 4, value: null });
    expect(vi.mocked(requestPhiJson).mock.lastCall![1]).toMatchObject({ body: { value: null, storage: "asset" } });
  });
});
