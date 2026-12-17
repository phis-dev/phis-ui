import { describe, expect, it, vi } from "vitest";

import { writePhiClipboardText } from "./phi-clipboard";

describe("writePhiClipboardText", () => {
  it("answers true once the text is on the clipboard", async () => {
    const writeText = vi.fn(async () => undefined);
    expect(await writePhiClipboardText("PHV-ABCD-EFGH", { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith("PHV-ABCD-EFGH");
  });

  it("answers false where the browser refuses or has no clipboard", async () => {
    expect(await writePhiClipboardText("PHV-1", { writeText: async () => { throw new Error("denied"); } })).toBe(false);
    expect(await writePhiClipboardText("PHV-1", undefined)).toBe(false);
  });
});
