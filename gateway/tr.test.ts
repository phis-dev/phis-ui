import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { clearPhiTranslationCache } from "../helpers/translation-cache";
import { tr, trBulk, trStoredBulk } from "./tr";

const options = { apiBaseUrl: "http://phis.test", internalToken: "token", locale: "de", siteKey: "acme" };

function answer(body: Record<string, unknown>) {
  return vi.fn(async (_url: string | URL, _init?: RequestInit) => Response.json(body));
}

describe("tr and trBulk", () => {
  afterEach(() => {
    clearPhiTranslationCache();
    vi.unstubAllGlobals();
  });

  it("keeps a translation and does not ask again", async () => {
    const fetchMock = answer({ translation: "Startseite" });
    vi.stubGlobal("fetch", fetchMock);

    expect(await tr(options, "Home")).toBe("Startseite");
    expect(await tr(options, "Home")).toBe("Startseite");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.cache).toBe("no-store");
  });

  // Core hands back source text when a provider fails; kept without expiry, it would outlive the outage.
  it("hands on a provisional answer without keeping it", async () => {
    const fetchMock = answer({ translation: "Home", provisional: true });
    vi.stubGlobal("fetch", fetchMock);

    expect(await tr(options, "Home")).toBe("Home");
    await tr(options, "Home");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not keep a provisional batch", async () => {
    const fetchMock = answer({ translations: ["Home", "Weg"], provisional: true });
    vi.stubGlobal("fetch", fetchMock);

    expect(await trBulk(options, ["Home", "Away"])).toEqual(["Home", "Weg"]);
    await trBulk(options, ["Home", "Away"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // An empty message is answered in its place, so the answers after it stay on their own messages.
  it("answers an empty message in its place without asking for it", async () => {
    const fetchMock = answer({ translations: ["Titel", "Weg"] });
    vi.stubGlobal("fetch", fetchMock);

    expect(await trBulk(options, ["Title", "", "  ", "Away"])).toEqual(["Titel", "", "", "Weg"]);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { msgs: string[] };
    expect(body.msgs).toEqual(["Title", "Away"]);
    expect(await trBulk(options, ["", " "])).toEqual(["", ""]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not keep an answer read before the cache was cleared", async () => {
    let release: () => void = () => {};
    const fetchMock = vi.fn(async (_url: string | URL, _init?: RequestInit) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return Response.json({ translation: "Alt" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const pending = tr(options, "Home");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    clearPhiTranslationCache({ scope: "acme" });
    release();
    expect(await pending).toBe("Alt");

    vi.stubGlobal("fetch", answer({ translation: "Neu" }));
    expect(await tr(options, "Home")).toBe("Neu");
  });
});

describe("trStoredBulk", () => {
  afterEach(() => {
    clearPhiTranslationCache();
    vi.unstubAllGlobals();
  });

  it("asks for what is held only, and answers null where nothing is", async () => {
    const fetchMock = answer({ translations: ["Haftung", null] });
    vi.stubGlobal("fetch", fetchMock);

    expect(await trStoredBulk(options, ["Liability", "", "Scope", "Liability"], undefined, "html")).toEqual(["Haftung", "", null, "Haftung"]);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      locale: "de", msgs: ["Liability", "Scope"], format: "html", stored: true,
    });
  });

  it("keeps both answers until the Site's store changes", async () => {
    const fetchMock = answer({ translations: ["Haftung", null] });
    vi.stubGlobal("fetch", fetchMock);
    await trStoredBulk(options, ["Liability", "Scope"]);
    expect(await trStoredBulk(options, ["Scope", "Liability"])).toEqual([null, "Haftung"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearPhiTranslationCache({ scope: "acme" });
    vi.stubGlobal("fetch", answer({ translations: ["Haftung", "Geltungsbereich"] }));
    expect(await trStoredBulk(options, ["Liability", "Scope"])).toEqual(["Haftung", "Geltungsbereich"]);
  });

  it("never takes what a translating read kept, nor hands it its own", async () => {
    vi.stubGlobal("fetch", answer({ translations: ["Scope"] }));
    expect(await trBulk(options, ["Scope"])).toEqual(["Scope"]);
    const stored = answer({ translations: [null] });
    vi.stubGlobal("fetch", stored);
    expect(await trStoredBulk(options, ["Scope"])).toEqual([null]);
    expect(stored).toHaveBeenCalledTimes(1);
    expect(await trBulk(options, ["Scope"])).toEqual(["Scope"]);
    expect(stored).toHaveBeenCalledTimes(1);
  });

  it("refuses an answer that leaves a message out", async () => {
    vi.stubGlobal("fetch", answer({ translations: ["Haftung"] }));
    await expect(trStoredBulk(options, ["Liability", "Scope"])).rejects.toThrow(/every message/);
  });

  it("asks nothing in the source language", async () => {
    const fetchMock = answer({});
    vi.stubGlobal("fetch", fetchMock);
    expect(await trStoredBulk({ ...options, locale: "en", sourceLocale: "en" }, ["Scope"])).toEqual(["Scope"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
