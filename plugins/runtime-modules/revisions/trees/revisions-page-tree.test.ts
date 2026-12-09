import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
// Every label is its own path; the Page's wiring is what is read here, not its wording.
// Never a thenable: an async getter returning it would otherwise wait on its `then` forever.
const labelsOf = (path = ""): unknown => new Proxy(() => path, {
  get: (_target, key) => (typeof key === "string" && key !== "then" ? labelsOf(path ? `${path}.${key}` : key) : undefined),
  apply: () => path,
  toPrimitive: () => path,
} as ProxyHandler<() => string>);
vi.mock("../../../../components/widgets/label-sets/builder-chrome", () => ({
  getPhiBuilderChromeWidgetLabels: async () => labelsOf(),
}));
vi.mock("../../../../components/widgets/label-sets/revisions", () => ({
  getPhiBuilderRevisionsWidgetLabels: async () => labelsOf(),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { buildPhiDefaultBuilderRevisionsPageTree } from "./phi-default-builder-revisions-page-tree";

const PAGE = {
  id: 1,
  siteId: 1,
  areaMask: 2,
  path: "/revisions",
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

describe("the Builder Revisions history Table", () => {
  it("disables its scope select for an Area's structure and its Modules alike", async () => {
    const tree = await buildPhiDefaultBuilderRevisionsPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, site: { key: "site", timeZone: "UTC" } } as never,
    });
    const tables = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/table"));
    type Binding = { key: string; disabledWhen?: unknown };
    const bindings = tables.flatMap((table) => (
      (table.config as { features?: { tools?: { bindingFields?: Binding[] } } }).features?.tools?.bindingFields ?? []
    ));
    const scope = bindings.find((binding) => binding.key === "scopeKey");

    expect(scope?.disabledWhen).toEqual({ fieldKey: "kind", in: ["area", "modules"] });
  });
});
