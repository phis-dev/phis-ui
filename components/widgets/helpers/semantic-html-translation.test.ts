import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const translate = vi.hoisted(() => ({
  trBulk: vi.fn(),
  trBulkForLocale: vi.fn(async (_locale: string, msgs: string[]) => msgs.map((msg) => `de:${msg}`)),
  trStoredBulkForLocale: vi.fn(),
}));
vi.mock("../../../server-helpers/translate", () => translate);

import { translateSemanticHtml } from "./semantic-html-translation";

const html = "<h2>Liability</h2><p>We are <strong>liable</strong>.</p>";

describe("an HTML fragment's translation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for every block", async () => {
    expect(await translateSemanticHtml(html, undefined, "de")).toBe("<h2>de:Liability</h2><p>de:We are <strong>liable</strong>.</p>");
  });

  it("takes stored translations whole or not at all", async () => {
    translate.trStoredBulkForLocale.mockResolvedValue(["Haftung", "Wir <strong>haften</strong>."]);
    expect(await translateSemanticHtml(html, undefined, "de", undefined, true)).toBe("<h2>Haftung</h2><p>Wir <strong>haften</strong>.</p>");
    translate.trStoredBulkForLocale.mockResolvedValue(["Haftung", null]);
    expect(await translateSemanticHtml(html, undefined, "de", undefined, true)).toBe(html);
    expect(translate.trBulkForLocale).not.toHaveBeenCalled();
  });
});
