import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getPhiSiteBuildId } from "../server-helpers/site-build-id";
import { loadPhiCmsOverlayZones } from "./overlay-zones";
import { renderPhiCmsRootErrorPage } from "./root-error-page";

/**
 * The Site's Actions that render answer a page of another build before rendering anything: what they
 * render names this build's Client modules, and Next hands it to that page all the same
 * (NEXT_INTEGRATION.md, "Versions side by side").
 */
describe("Server Actions that render, asked by a page of another build", () => {
  it("answer an Overlay's zones with the skew, and load no Area", async () => {
    const loadBridge = vi.fn(async () => null);
    const request = { area: "public", root: "en", path: null, overlayId: "o1" };
    await expect(loadPhiCmsOverlayZones(loadBridge, { ...request, build: "another" })).resolves.toEqual({ skew: true });
    await expect(loadPhiCmsOverlayZones(loadBridge, request)).resolves.toEqual({ skew: true });
    expect(loadBridge).not.toHaveBeenCalled();

    // The page's own build reaches the Area.
    await expect(loadPhiCmsOverlayZones(loadBridge, { ...request, build: getPhiSiteBuildId() })).resolves.toBeNull();
    expect(loadBridge).toHaveBeenCalledWith("public");
  });

  it("answer the root error page with the skew, and load no Area", async () => {
    const area = { loadBridge: vi.fn(async () => { throw new Error("not reached"); }), Boundary: () => null };
    await expect(renderPhiCmsRootErrorPage(area, { code: 404, build: "another" })).resolves.toEqual({ skew: true });
    // A request that is none names no build either, and no code.
    await expect(renderPhiCmsRootErrorPage(area, 404)).resolves.toBeNull();
    expect(area.loadBridge).not.toHaveBeenCalled();
  });
});
