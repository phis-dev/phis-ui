import { describe, expect, it } from "vitest";

import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { readPhiCmsNodeVisibleWhen, resolvePhiCmsNodeVisibility } from "../../../../helpers/cms-node-visibility";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { buildPhiDefaultPubResetPasswordPageTree } from "./phi-default-pub-reset-password-page-tree";

const PAGE = {
  id: 11,
  siteId: 1,
  areaMask: 1,
  path: "/reset-password",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 1,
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

/** The Widgets a visit is given, by the query its address carries. */
async function widgetsOfVisit(query: Record<string, string>) {
  const tree = await buildPhiDefaultPubResetPasswordPageTree({ page: PAGE, presetKey: "public-reset-password-page" });
  return tree.contentWidgets.filter((widget) => resolvePhiCmsNodeVisibility(
    readPhiCmsNodeVisibleWhen(widget.config),
    { path: PAGE.path, query },
  ) === "render");
}

describe("the reset-password Page", () => {
  it("asks for the mail without a token and announces nothing before it was sent", async () => {
    const widgets = await widgetsOfVisit({});
    expect(widgets.map((widget) => widget.label)).toEqual([
      "pub reset password request description widget",
      "pub reset password request widget",
    ]);
    expect(widgets[0]!.config).toMatchObject({ title: "Request a reset email" });
    expect(widgets[1]!.config).toMatchObject({ formId: PHI_SHARED_FORM_IDS.resetPassword });
  });

  it("offers a new password only with a token", async () => {
    const widgets = await widgetsOfVisit({ token: "abc" });
    expect(widgets.map((widget) => widget.label)).toEqual([
      "pub reset password description widget",
      "pub reset password confirm widget",
    ]);
    expect(widgets[0]!.config).toMatchObject({ title: "Choose a new password" });
    expect(widgets[1]!.config).toMatchObject({ execution: { mode: "handler", phase: "confirm" } });
  });
});
