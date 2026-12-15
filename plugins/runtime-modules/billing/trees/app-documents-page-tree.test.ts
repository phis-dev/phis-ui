import { describe, expect, it, vi } from "vitest";

/** Every label is a string saying its own path: the test reads the wiring, not the words. */
function labelsAt(path: string, own: Record<string, unknown> = {}): unknown {
  return new Proxy({}, {
    get: (_target, key) => key in own
      ? own[key as string]
      : (key === Symbol.toPrimitive ? () => path : typeof key === "symbol" || key === "then" ? undefined : labelsAt(`${path}.${key}`)),
    ownKeys: () => [],
    getOwnPropertyDescriptor: () => undefined,
  });
}

const KINDS = { invoice: "Invoice", "credit-note": "Credit note", reminder: "Reminder" };

vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://x", internalToken: "t" }),
}));
vi.mock("../labels", () => ({
  getPhiBillingAppDocumentsPageLabels: async () => labelsAt("labels"),
  getPhiBillingDocumentLabels: async () => labelsAt("documents", { kinds: KINDS }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { buildPhiBillingAppDocumentsPageTree } from "./app-documents-page-tree";

const PAGE = {
  id: 12,
  siteId: 1,
  areaMask: 4,
  path: "/billing",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 4,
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

describe("the App Billing page", () => {
  it("starts on the invoices, a kind the filter offers, and leaves the year open", async () => {
    const tree = await buildPhiBillingAppDocumentsPageTree({ page: PAGE, runtime: { locale: { current: "en" } } as never });
    const table = tree.contentWidgets.find((widget) => (widget.config as { features?: unknown } | null)?.features !== undefined)?.config as {
      features: { filters: Array<{ key: string; multiple?: boolean; defaultValue?: unknown; options: Array<{ value: string }> }> };
    };
    const kinds = table.features.filters.find((filter) => filter.key === "kinds");
    expect(kinds?.multiple).toBe(true);
    expect(kinds?.defaultValue).toEqual(["invoice"]);
    expect(kinds?.options.map((option) => option.value)).toContain("invoice");
    expect(table.features.filters.find((filter) => filter.key === "year")?.defaultValue).toBeUndefined();
  });
});
