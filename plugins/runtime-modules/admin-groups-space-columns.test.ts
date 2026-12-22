import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
vi.mock("../../gateway/site-media-settings", () => ({
  getResolvedSiteMediaSettings: async () => ({
    userSpacesEnabled: false,
    groupSpacesEnabled: true,
    storage: {
      profiles: [
        { id: 1, key: "local", providerId: "@phis/server/storage-local", local: true, disabled: false, spaces: 2 },
        { id: 2, key: "s3", providerId: "@phis/storage-s3/s3", local: false, disabled: false, spaces: 0 },
        { id: 3, key: "paused", providerId: "@phis/storage-s3/s3", local: false, disabled: true, spaces: 1 },
      ],
      siteSpaceProfileId: 1,
      defaultUserProfileId: null,
      defaultGroupProfileId: null,
      allowedProfileIds: [],
    },
  }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import { parsePhiTableWidgetConfig } from "./core/widgets/table/config";
import { buildPhiDefaultAdminGroupsPageTree } from "./groups/trees/phi-default-admin-groups-page-tree";
import { PHI_GROUPS_PAGE_WIDGET_IDS, PHI_APP_GROUPS_PAGE_WIDGET_IDS } from "./groups/addresses";
import { buildPhiDefaultAppGroupsPageTree } from "./groups/trees/phi-default-app-groups-page-tree";

const PAGE = {
  id: 1,
  siteId: 1,
  areaMask: 2,
  path: "/groups",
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
 * Beside the module system rather than inside the groups Module, as the Admin media settings test is: it
 * reads the Page with the Core Table's reader, which a Module may not reach. A column the reader refuses
 * takes the whole groups list with it.
 */
describe("the Admin groups page", () => {
  it("edits a group Space's quota and offers the Site's enabled Profiles in its storage cell", async () => {
    const tree = await buildPhiDefaultAdminGroupsPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, site: { key: "site" } } as never,
    });
    const table = tree.contentWidgets.find((widget) => widget.id === PHI_GROUPS_PAGE_WIDGET_IDS.widgetGroupsTable);
    const columns = parsePhiTableWidgetConfig(table!.config).presentation.columns;
    const quota = columns.find((column) => column.key === "spaceQuotaMegabytes");
    const storage = columns.find((column) => column.key === "spaceStorageProfile");
    expect(quota?.editor?.prefix).toBe("MB");
    expect(storage?.description).toBe("New files go to this profile; existing files stay where they are.");
    expect(storage?.editor?.options).toEqual([{ value: "local", label: "local" }, { value: "s3", label: "s3" }]);
  });

  it("tells the Controller about a decided join request, which reloads members and counts", async () => {
    const tree = await buildPhiDefaultAdminGroupsPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, site: { key: "site" } } as never,
    });
    const requests = tree.contentWidgets.find((widget) => widget.id === PHI_GROUPS_PAGE_WIDGET_IDS.widgetRequestsTable);
    expect(parsePhiTableWidgetConfig(requests!.config).signalRoutes?.emits)
      .toEqual([expect.objectContaining({ capabilityId: "mutationChange", channel: "mutation" })]);
  });
});

describe("the App groups page", () => {
  it("offers the membership Form only to somebody who manages a group", async () => {
    const build = (groupClaims: unknown[]) => buildPhiDefaultAppGroupsPageTree({
      page: PAGE,
      runtime: {
        locale: { current: "en" },
        site: { key: "site" },
        viewer: { access: "authenticated", roleClaims: [], groupClaims, levelClaims: [] },
      } as never,
    });
    const tree = await build([]);
    expect(tree.contentWidgets.some((widget) => widget.id === PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm)).toBe(false);
  });
});
