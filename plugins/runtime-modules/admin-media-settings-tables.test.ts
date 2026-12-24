import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
const siteUsage = vi.hoisted(() => ({ quotaBytes: null as number | null, usedBytes: 0, reservedBytes: 0 }));
vi.mock("../../gateway/site-media-settings", () => ({
  getResolvedSiteMediaSettings: async () => ({
    siteUsage: {
      ...siteUsage,
      spaces: {
        site: { usedBytes: 1048576, reservedBytes: 0 },
        user: { usedBytes: 0, reservedBytes: 0 },
        group: { usedBytes: 0, reservedBytes: 0 },
        addon: { usedBytes: 0, reservedBytes: 0 },
      },
    },
    userSpacesEnabled: true,
    groupSpacesEnabled: true,
    defaultUserQuotaBytes: null,
    defaultGroupQuotaBytes: null,
    defaultAddonQuotaBytes: null,
    maxGroupQuotaBytes: null,
    maxObjectBytes: 134217728,
    addonSpaces: [],
    storage: {
      profiles: [
        { id: 1, key: "local", providerId: "@phis/server/storage-local", local: true, disabled: false, spaces: 2 },
        { id: 2, key: "s3", providerId: "@phis/storage-s3/s3", local: false, disabled: false, spaces: 0 },
      ],
      siteSpaceProfileId: 1,
      defaultUserProfileId: null,
      defaultGroupProfileId: 2,
      allowedProfileIds: [2],
    },
  }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import { parsePhiTableWidgetConfig } from "./core/widgets/table/config";
import { buildPhiDefaultAdminMediaSettingsPageTree } from "./asset/trees/phi-default-admin-media-settings-page-tree";

const PAGE = {
  id: 1,
  siteId: 1,
  areaMask: 2,
  path: "/settings/authentication",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 2,
  accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null,
  descriptionMsgId: null,
  heroRootLayoutNodeId: null,
  headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null,
  drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null,
  layoutConfig: {},
} satisfies PhiCmsPageNode;

/*
 * Beside the module system rather than inside the asset Module, for the reason the Auth test is: it reads
 * the asset preset with the Core Table's reader, which a Module may not reach. A Table config the reader
 * refuses renders nothing, and one whose profile cell lost its choices could not be edited at all.
 */
describe("the Admin media settings page", () => {
  it("builds Space tables the Table's reader accepts, with the Site's offered Profiles as choices", async () => {
    const tree = await buildPhiDefaultAdminMediaSettingsPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, site: { key: "site" } } as never,
    });
    const tables = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/table"));
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      const parsed = parsePhiTableWidgetConfig(table.config);
      const profile = parsed.presentation.columns.find((column) => column.key === "storageProfileId");
      // Offered only: the list restricts the Site to Profile 2, and every Profile is still named.
      expect(profile?.editor?.options).toEqual([{ value: "2", label: "s3" }]);
      expect(profile?.valueMap?.["1"]).toBe("local");
    }
  });

  it.each([
    ["without a limit", null, 1048576, 0, ["Limit: %1", "Used: %1"], false],
    ["within the limit", 4194304, 1048576, 0, ["Limit: %1, set by the operator", "Used: %1 (%2)"], false],
    ["over the limit", 524288, 1048576, 0, ["Limit: %1, set by the operator", "Used: %1 (%2)"], true],
    ["filled by running uploads", 2097152, 1048576, 1048576, ["Limit: %1, set by the operator", "Used: %1 (%2)"], true],
  ])("states the Site's storage %s", async (_name, quotaBytes, usedBytes, reservedBytes, head, full) => {
    Object.assign(siteUsage, { quotaBytes, usedBytes, reservedBytes });
    const tree = await buildPhiDefaultAdminMediaSettingsPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, site: { key: "site" } } as never,
    });
    const widget = tree.contentWidgets.find((entry) =>
      (entry.config as { asideItems?: { text: string }[] }).asideItems?.[0]?.text.startsWith("Limit"));
    const items = (widget!.config as { asideItems: { text: string; values?: string[] }[] }).asideItems;
    expect(items.slice(0, 2).map((item) => item.text)).toEqual(head);
    expect(items.map((item) => item.text)).toContain("Site Space, with CDN files: %1");
    expect(items.some((item) => item.text === "The limit is reached. New uploads are refused.")).toBe(full);
    if (quotaBytes === 4194304) expect(items[1]!.values).toEqual(["1 MB", "25 %"]);
  });
});
