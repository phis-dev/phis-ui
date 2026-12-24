import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
/* The words, stubbed with their keys: a Label Set asks Core for them, which wants an installation. */
vi.mock("../../../gateway/label-set", async (original) => ({
  ...(await original<typeof import("../../../gateway/label-set")>()),
  getPhiLabelSet: async () => new Proxy({}, { get: (_target, key) => key === "then" ? undefined : String(key) }),
}));
vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";

import { PhiCmsPageType, PhiCmsStatus } from "../../../constants/phi-cms";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../types/cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../types/access";
import { buildPhiDefaultBuilderPagePresetTree } from "./trees/phi-default-builder-area-preset-tree";

const PAGE = {
  id: 1, siteId: 1, areaMask: 8, path: "/phis/ui/pages", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 8, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

async function toolbarButtons(flags: number) {
  const tree: PhiResolvedCmsPageTree = await buildPhiDefaultBuilderPagePresetTree({
    page: PAGE,
    ownerModuleId: "@phis/ui/modules/builder",
    presetKey: "builder-pages-page",
    runtime: {
      locale: { current: "en" },
      site: { key: "s", theme: null },
      viewer: {
        access: "authenticated",
        roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }],
        groupClaims: [],
      },
    } as never,
  });
  // The command toolbar is the one with Live preview; dialog footers save too.
  const toolbar = tree.contentWidgets
    .map((widget) => (widget.config as { buttons?: { key: string; hidden?: boolean }[] } | undefined)?.buttons)
    .find((buttons) => buttons?.some((button) => button.key === "preview"));
  if (!toolbar) throw new Error("No command toolbar.");
  return toolbar;
}

describe("the Builder toolbar by role", () => {
  it.each([
    ["Publisher", PhiBaseRole.Builder | PhiBaseRole.Publisher],
    ["Maintainer", PhiBaseRole.Maintainer],
    ["Admin", PhiBaseRole.Admin],
  ])("offers a %s Publish", async (_name, flags) => {
    const keys = (await toolbarButtons(flags)).map((button) => button.key);
    expect(keys).toContain("publish");
    expect(keys).not.toContain("submit");
  });

  it("offers a Builder without the publish right Submit instead", async () => {
    const keys = (await toolbarButtons(PhiBaseRole.Builder)).map((button) => button.key);
    expect(keys).toContain("submit");
    expect(keys).not.toContain("publish");
  });

  it("keeps Withdraw out of sight until something is submitted", async () => {
    const withdraw = (await toolbarButtons(PhiBaseRole.Builder)).find((button) => button.key === "withdraw");
    expect(withdraw?.hidden).toBe(true);
  });
});
