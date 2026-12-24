import { describe, expect, it } from "vitest";

import { parsePhiCmsOverlayConfig } from "./cms-overlay";
import {
  isStoredPhiCmsOverlayDeferredWhenClosed,
  parseStoredPhiCmsOverlayConfig,
} from "./cms-overlay-stored-config";

describe("parsePhiCmsOverlayConfig", () => {
  it("takes the defaults where nothing is stated", () => {
    const config = parsePhiCmsOverlayConfig({ title: "", placement: null, size: null, mask: undefined });
    expect(config).toMatchObject({
      title: null, placement: "right", closeMode: "immediate", openActionKey: null, mask: { appearance: "normal" },
    });
    expect(config.size).toBeUndefined();
  });

  it("reads the stated values", () => {
    expect(parsePhiCmsOverlayConfig({
      controlSize: "large", placement: "left", closeMode: "request", openActionKey: " edit ", pushDistance: 120,
      size: 400, minSize: { width: "20rem" }, maxSize: { width: "90vw", height: null },
      mask: { appearance: "blurred" }, surface: { tone: "dark" },
    })).toMatchObject({
      controlSize: "large", placement: "left", closeMode: "request", openActionKey: "edit", pushDistance: 120,
      size: { width: 400 }, minSize: { width: "20rem" }, maxSize: { width: "90vw" }, mask: { appearance: "blurred" },
    });
  });

  it.each([
    [{ title: 3 }, "title"],
    [{ controlSize: "wide" }, "controlSize"],
    [{ placement: "center" }, "placement"],
    [{ closeMode: "ask" }, "closeMode"],
    [{ openActionKey: ["edit"] }, "openActionKey"],
    [{ pushDistance: true }, "pushDistance"],
    [{ mask: "blurred" }, "mask"],
    [{ mask: { appearance: "dim" } }, "mask.appearance"],
    [{ size: true }, "size"],
    [{ size: { widht: 300 } }, "size.widht"],
    [{ minSize: { width: { compact: 300 } } }, "minSize.width"],
    [{ maxSize: [400] }, "maxSize"],
    [{ surface: "dark" }, "surface"],
    [{ surface: { tone: "night" } }, "surface.tone"],
    [{ headerTabs: {} }, "headerTabs"],
  ])("refuses %j naming %s", (stored, path) => {
    expect(() => parseStoredPhiCmsOverlayConfig(stored)).toThrowError(expect.objectContaining({ name: "PhiConfigError", path }));
  });

  it("checks a Drawer's control size although it does not use one", () => {
    expect(() => parsePhiCmsOverlayConfig({ controlSize: "wide" }, "drawer")).toThrow(/controlSize/);
    expect(parsePhiCmsOverlayConfig({ controlSize: "small" }, "drawer").controlSize).toBeUndefined();
  });

  it("leaves what is inside a Surface to the server's reading", () => {
    const stored = { surface: { tone: "night" }, mountPolicy: "eager" };
    expect(parsePhiCmsOverlayConfig(stored).surface).toBeNull();
    expect(() => parsePhiCmsOverlayConfig({ surface: "dark" })).toThrow(/surface/);
    // The server draws nothing of such an Overlay, so it is not mounted with the page either.
    expect(isStoredPhiCmsOverlayDeferredWhenClosed({ config: stored, overlayType: "modal" })).toBe(true);
    expect(isStoredPhiCmsOverlayDeferredWhenClosed({ config: { mountPolicy: "eager" }, overlayType: "modal" })).toBe(false);
  });
});
