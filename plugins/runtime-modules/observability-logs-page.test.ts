import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import { PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./observability/data-providers";
import { PHI_OBSERVABILITY_RUNTIME_MODULE_ROUTES } from "./observability/presets";

const PAGE = {
  id: 51,
  siteId: 1,
  areaMask: 8,
  path: "/logs",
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

const viewer = (flags: number) => ({
  access: "authenticated" as const,
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }],
  groupClaims: [],
});

async function loadTree(flags: number) {
  const route = PHI_OBSERVABILITY_RUNTIME_MODULE_ROUTES[0]!;
  return route.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, viewer: viewer(flags) } } as never);
}

type Column = { key: string; cellAction?: { actionKey: string; identityFieldKey: string } };
const columnsOf = (tree: Awaited<ReturnType<typeof loadTree>>) => {
  const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
  return (table.config as { presentation: { columns: Column[] }; features: { filters: { key: string; type: string }[] } });
};

describe("the Admin logs page and the account dialog on a User cell", () => {
  it("gives a Site administrator the User cell as a button and a read-only account dialog", async () => {
    const tree = await loadTree(PhiBaseRole.Admin);
    const user = columnsOf(tree).presentation.columns.find((column) => column.key === "userId");
    expect(user?.cellAction).toEqual({ actionKey: "user", identityFieldKey: "userId" });
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey).sort()).toEqual(["user", "view"]);
    const records = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Record);
    expect(records).toHaveLength(2);
    const userRecord = records.find((widget) => (widget.config as { openActionKey: string }).openActionKey === "user")!;
    const config = userRecord.config as {
      source: { resourceKey: string };
      presentation: { fields: { key: string; label: string }[] };
      actions?: unknown[];
    };
    expect(config.source.resourceKey).toBe("users");
    expect(config.presentation.fields.map((field) => field.key)).toEqual(["name", "email", "companyName", "customerNumber", "status", "roles", "id"]);
    expect(config.actions ?? []).toEqual([]);
    // Words come from the Module's Label Set, none written into the tree.
    expect(config.presentation.fields.every((field) => field.label.length > 0)).toBe(true);
  });

  it("names the role tags by the labels of every Core role, and leaves a tag it does not know alone", async () => {
    const tree = await loadTree(PhiBaseRole.Admin);
    const record = tree.contentWidgets.find((widget) => (widget.config as { openActionKey?: string }).openActionKey === "user")!;
    const roles = (record.config as { presentation: { fields: { key: string; valueMap?: Record<string, string> }[] } })
      .presentation.fields.find((field) => field.key === "roles")!;
    expect(roles.valueMap).toEqual({
      admin: "Admin", maintainer: "Maintainer", builder: "Builder", author: "Author",
      publisher: "Publisher", supporter: "Supporter", accountant: "Accountant", staff: "Staff",
    });
    expect(roles.valueMap).not.toHaveProperty("something-new");
  });

  it("leaves a Maintainer the number as text: no button, no dialog, no record", async () => {
    const tree = await loadTree(PhiBaseRole.Maintainer);
    const user = columnsOf(tree).presentation.columns.find((column) => column.key === "userId");
    expect(user).toBeDefined();
    expect(user?.cellAction).toBeUndefined();
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["view"]);
    expect(tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Record)).toHaveLength(1);
  });

  it("holds to the tree contract and to the resources the Provider declares, for both", async () => {
    for (const flags of [PhiBaseRole.Admin, PhiBaseRole.Maintainer]) {
      const tree = await loadTree(flags);
      expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: [] })).toEqual([]);
      expect(checkPhiPresetTables(tree, { dataProviders: PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    }
  });

  it("has no Request ID column but a Request ID filter, and shows both numbers in the log detail", async () => {
    const tree = await loadTree(PhiBaseRole.Admin);
    const table = columnsOf(tree);
    expect(table.presentation.columns.map((column) => column.key)).not.toContain("requestId");
    expect(table.features.filters.find((filter) => filter.key === "requestId")?.type).toBe("text");
    const detail = tree.contentWidgets.find((widget) => (widget.config as { openActionKey?: string }).openActionKey === "view"
      && widget.widgetType === PhiCmsWidgetType.Record)!;
    const keys = (detail.config as { presentation: { fields: { key: string }[] } }).presentation.fields.map((field) => field.key);
    expect(keys).toContain("requestId");
    expect(keys).toContain("userId");
  });
});
