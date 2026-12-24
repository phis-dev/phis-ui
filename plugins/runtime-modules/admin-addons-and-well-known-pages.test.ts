import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
vi.mock("../../gateway/site-settings", () => ({
  getResolvedSiteAdminSettings: async () => ({ key: "site", name: "Site" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./admin/data-providers";
import { PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY } from "./admin/ids";
import { PHI_ADMIN_RUNTIME_MODULE_FORMS } from "./admin/forms";
import { PHI_ADMIN_RUNTIME_MODULE_ROUTES } from "./admin/presets";
import { readPhiAddonRequestRows } from "./admin/addon-requests";
import { buildPhiWellKnownFileUrl, encodePhiBase64, readPhiWellKnownRefusal } from "./admin/well-known";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { canPhiViewerAccess, PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import type { PhiCmsRoutePresetDescriptor } from "../../types/cms-module-descriptors";

const PAGE = {
  id: 43, siteId: 1, areaMask: 8, path: "/settings/general", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 8, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

function route(presetKey: string) {
  return PHI_ADMIN_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === presetKey)!;
}

async function loadTree(presetKey: string) {
  return route(presetKey).loadTree({ page: PAGE, runtime: { locale: { current: "en" }, site: { key: "site" } } } as never);
}

describe.each(["admin-settings-general-page", PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY])("the page %s", (presetKey) => {
  it("holds to the preset tree contract and binds its Tables to the Provider's resources", async () => {
    const tree = await loadTree(presetKey);
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: PHI_ADMIN_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
  });
});

describe("the Well-known files page", () => {
  const viewer = (flags: number) => ({
    access: "authenticated" as const, roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }],
  });

  it("shows its entry to the Admin and the Maintainer, not to other staff", () => {
    const policy = (route(PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY) as PhiCmsRoutePresetDescriptor).navigation![0]!.item.accessPolicy;
    expect(canPhiViewerAccess(viewer(PhiBaseRole.Admin), policy)).toBe(true);
    expect(canPhiViewerAccess(viewer(PhiBaseRole.Maintainer), policy)).toBe(true);
    expect(canPhiViewerAccess(viewer(PhiBaseRole.Builder), policy)).toBe(false);
  });

  it("holds its upload dialog Widget", async () => {
    const tree = await loadTree(PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY);
    expect(tree.contentWidgets.some((widget) => widget.widgetType === PhiCmsWidgetType.WellKnownActions)).toBe(true);
  });

  it("addresses a file by its path segments and sends its bytes as base64", () => {
    expect(buildPhiWellKnownFileUrl("a/b c.json")).toBe("/api/site/admin/well-known/a/b%20c.json");
    expect(encodePhiBase64(new TextEncoder().encode("hello"))).toBe("aGVsbG8=");
    const large = new Uint8Array(100_000).fill(65);
    expect(atob(encodePhiBase64(large))).toHaveLength(100_000);
  });

  it("says a refusal by its code", () => {
    const words = { failed: "Not saved.", markup_refused: "Refused XML." };
    expect(readPhiWellKnownRefusal({ code: "markup_refused" }, words).message).toBe("Refused XML.");
    expect(readPhiWellKnownRefusal({ error: "x" }, words).message).toBe("Not saved.");
  });
});

describe("an Add-on request row", () => {
  it("names its state from the flags", () => {
    const base = { id: "r", addonId: "@phis/shop", name: null, note: "", answer: null, requestedBy: { userId: 1, name: "Ada" }, createdAt: "2026-12-01T00:00:00Z", closedAt: null };
    expect(readPhiAddonRequestRows({ requests: [{ ...base, flags: 0 }, { ...base, flags: 2 }] })?.map((row) => [row.status, row.open]))
      .toEqual([["open", true], ["declined", false]]);
    expect(readPhiAddonRequestRows({ requests: [{ id: "r" }] })).toBeNull();
  });
});
