import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const gateway = vi.hoisted(() => ({ tr: vi.fn(), trBulk: vi.fn(), trStoredBulk: vi.fn() }));
vi.mock("../gateway/tr", () => ({ PHI_TR_CTX_WEB_UI_LABEL: "Web UI label", ...gateway }));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "key" }),
}));

import { trWidgetTexts } from "./translate";

const runtime = { site: { key: "acme" } } as never;

/*
 * The one road every node that translates its own text takes (`helpers/text-translation.ts`): whose store
 * answers is the text's source, and which of the three answers holds is the node's.
 */
describe("trWidgetTexts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gateway.trBulk.mockImplementation(async (_options: unknown, msgs: string[]) => msgs.map((msg) => (msg && msg !== "New" ? `de:${msg}` : "")));
  });

  it("translates, and keeps a text without an answer", async () => {
    expect(await trWidgetTexts("de", ["Scope", "", "New"], undefined, true, runtime)).toEqual(["de:Scope", "", "New"]);
    expect(gateway.trBulk.mock.calls[0]![0]).toMatchObject({ siteKey: "acme", locale: "de" });
    await trWidgetTexts("de", ["Scope"], "preset", true, runtime);
    expect(gateway.trBulk.mock.calls[1]![0]).not.toHaveProperty("siteKey");
  });

  it("leaves the texts as written and asks nobody", async () => {
    expect(await trWidgetTexts("de", ["Scope "], undefined, false, runtime)).toEqual(["Scope "]);
    expect(gateway.trBulk).not.toHaveBeenCalled();
    expect(gateway.trStoredBulk).not.toHaveBeenCalled();
  });

  it.each([[undefined, true], ["preset", false]] as const)("takes stored translations whole or not at all (source %s)", async (source, site) => {
    gateway.trStoredBulk.mockResolvedValue(["Geltungsbereich", "Haftung"]);
    expect(await trWidgetTexts("de", ["Scope", "Liability"], source, "stored", runtime)).toEqual(["Geltungsbereich", "Haftung"]);
    gateway.trStoredBulk.mockResolvedValue(["Geltungsbereich", null]);
    expect(await trWidgetTexts("de", ["Scope", "Liability"], source, "stored", runtime)).toEqual(["Scope", "Liability"]);
    expect("siteKey" in gateway.trStoredBulk.mock.calls[0]![0]).toBe(site);
    expect(gateway.trBulk).not.toHaveBeenCalled();
  });
});
