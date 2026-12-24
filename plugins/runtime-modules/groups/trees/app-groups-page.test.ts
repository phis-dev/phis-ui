import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { checkPhiPresetTreeContract } from "../../../../helpers/preset-tree-contract-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { PHI_APP_GROUPS_PAGE_WIDGET_IDS } from "../addresses";
import { PHI_GROUPS_RUNTIME_MODULE_FORMS } from "../forms";
import { buildPhiDefaultAppGroupsPageTree } from "./phi-default-app-groups-page-tree";

const PAGE = {
  id: 44, siteId: 1, areaMask: 2, path: "/groups", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 2, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

describe("the App's Groups page of somebody who manages a group", () => {
  it("shows Add a member only while the selected group takes a direct add", async () => {
    const tree = await buildPhiDefaultAppGroupsPageTree({
      page: PAGE,
      runtime: {
        locale: { current: "en" },
        site: { key: "site" },
        viewer: {
          access: "authenticated",
          roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Admin }],
          groupClaims: [],
        },
      },
    } as never);
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: PHI_GROUPS_RUNTIME_MODULE_FORMS })).toEqual([]);
    const form = tree.contentWidgets.find((widget) => widget.id === PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm)!;
    expect(form.config.visibleWhen).toMatchObject({ source: "controller", valuePath: "selectedGroupCanAdd" });
  });
});
