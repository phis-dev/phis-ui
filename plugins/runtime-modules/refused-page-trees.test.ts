import { describe, expect, it, vi } from "vitest";

/** Every label is its own key: the test reads the tree, not the words. */
function words(): Record<string, string> {
  return new Proxy({}, { get: (_target, key) => (key === "then" || typeof key === "symbol" ? undefined : key) });
}

vi.mock("server-only", () => ({}));
vi.mock("./billing/labels", () => ({
  getPhiBillingAccountingDocumentsPageLabels: async () => words(),
  getPhiBillingDocumentLabels: async () => words(),
  getPhiBillingSeriesPageLabels: async () => words(),
  getPhiBillingSettingsPageLabels: async () => words(),
  getPhiBillingDunningPageLabels: async () => words(),
  getPhiBillingToPrintPageLabels: async () => words(),
}));
vi.mock("./intra/trees/intra-customer-file-label-set", () => ({
  getPhiIntraCustomerFilePageLabels: async () => words(),
}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://x", internalToken: "t" }),
}));

import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../components/regions/presets/phi-base-page-layout";
import { createPhiCmsPresetNodes } from "../../helpers/cms-preset-nodes";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import type { PhiCmsInstanceId } from "../../types/cms-instance-id";
import { buildPhiDefaultIntraCustomerFilePageTree } from "./intra/trees/phi-default-intra-customer-file-page-tree";
import { buildPhiBillingAccountingDocumentsPageTree } from "./billing/trees/accounting-documents-page-tree";
import { buildPhiBillingAccountingDunningPageTree } from "./billing/trees/accounting-dunning-page-tree";
import { buildPhiBillingAccountingSeriesPageTree } from "./billing/trees/accounting-series-page-tree";
import { buildPhiBillingAccountingSettingsPageTree } from "./billing/trees/accounting-settings-page-tree";
import { buildPhiBillingAccountingToPrintPageTree } from "./billing/trees/accounting-to-print-page-tree";
import { buildPhiTaxesPageTree } from "./taxes/trees/page";

const PAGE = {
  id: 12,
  siteId: 1,
  areaMask: 8,
  path: "/x",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 8,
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

const CASES = [
  ["accounting documents", buildPhiBillingAccountingDocumentsPageTree, -586, "EQJUq1G-5_8EWAYx" as PhiCmsInstanceId, "pageTitle"],
  ["accounting series", buildPhiBillingAccountingSeriesPageTree, -587, "EQIKtR_LIisq3DpB" as PhiCmsInstanceId, "pageTitle"],
  ["accounting dunning", buildPhiBillingAccountingDunningPageTree, -588, "EQJYHREHle67zx3z" as PhiCmsInstanceId, "pageTitle"],
  ["accounting to print", buildPhiBillingAccountingToPrintPageTree, -589, "EQK9fJpqGJjR1iQ3" as PhiCmsInstanceId, "pageTitle"],
  ["accounting settings", buildPhiBillingAccountingSettingsPageTree, -590, "EQKKh1P_9JYGGfRy" as PhiCmsInstanceId, "pageTitle"],
  ["intra customer file", buildPhiDefaultIntraCustomerFilePageTree, -459, "EQLmWkoiryprswqd" as PhiCmsInstanceId, "title"],
] as const;

describe("the Page a viewer Core refuses is given", () => {
  it.each(CASES)("is one sentence on the base scaffold: %s", async (_name, build, regionId, widgetId, labelKey) => {
    const tree = await build({ page: PAGE, runtime: { locale: { current: "en" }, viewer: { access: "anonymous", roleClaims: [], groupClaims: [] } } as never });
    const nodes = createPhiCmsPresetNodes(PAGE);
    const scaffold = buildPhiBasePageContentScaffold({ page: PAGE, regionId });

    expect(tree).toStrictEqual({
      page: nodes.page({ pageType: PhiCmsPageType.Standard }),
      pageMeta: tree.pageMeta,
      regions: [scaffold.region],
      layoutNodes: [scaffold.layoutNode],
      overlays: [],
      contentWidgets: [nodes.widget({
        id: widgetId,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "simple-text",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: labelKey,
        flags: PhiCmsFlags.NoTranslate,
        config: { text: "notStaff", tone: "secondary" },
      })],
    });
    expect(tree.pageMeta?.title?.value).toBe(labelKey);
  });

  it("is the same sentence for a Taxes Page", () => {
    const pageMeta = {
      title: { msgId: 0, source: "Taxes", value: "Taxes" },
      description: { msgId: 0, source: "Taxes", value: "Taxes" },
    };
    const tree = buildPhiTaxesPageTree({
      page: PAGE,
      runtime: { viewer: { access: "anonymous", roleClaims: [], groupClaims: [] } } as never,
      presetKey: "x",
      regionId: -1,
      access: { allOf: [{ kind: "authenticated" }] } as never,
      denied: { widgetId: "w" as never, label: "title", text: "notStaff" },
      pageMeta,
      sections: [],
    });
    const nodes = createPhiCmsPresetNodes(PAGE);
    const scaffold = buildPhiBasePageContentScaffold({ page: PAGE, regionId: -1 });

    expect(tree).toStrictEqual({
      page: nodes.page({ pageType: PhiCmsPageType.Standard }),
      pageMeta,
      regions: [scaffold.region],
      layoutNodes: [scaffold.layoutNode],
      overlays: [],
      contentWidgets: [nodes.widget({
        id: "w" as never,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "simple-text",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "title",
        flags: PhiCmsFlags.NoTranslate,
        config: { text: "notStaff", tone: "secondary" },
      })],
    });
  });
});
