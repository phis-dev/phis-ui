import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../types/access";
import type { PhiCmsPageNode } from "../../../types/cms";
import { checkPhiPresetTables } from "../../../helpers/preset-table-check";
import { checkPhiPresetTreeContract } from "../../../helpers/preset-tree-contract-check";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS } from "./forms";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES } from "./presets";
import { PHI_USER_MANAGEMENT_FORM_IDS } from "./forms";

const PAGE = {
  id: 30, siteId: 1, areaMask: 2, path: "/users", pageType: PhiCmsPageType.Standard, status: PhiCmsStatus.Published,
  flags: 0, visibilityMask: 2, accessPolicy: PHI_VIEWER_ACCESS_ANYONE, titleMsgId: null, descriptionMsgId: null,
  heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null, siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null, contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

type Column = { key: string; fieldKey?: string; title?: string; renderer?: string; sortable?: boolean; sizing?: { mode: string; width?: number } };

describe("the Users Table's customer number column", () => {
  it("follows the name, shows the code of the field the Provider names, sized by its content and not sortable", async () => {
    const route = PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === "admin-users-page")!;
    const tree = await route.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, site: { key: "site" } } } as never);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    const table = tree.contentWidgets.find((widget) => (widget.config.source as { resourceKey?: string } | undefined)?.resourceKey === "users")!;
    const columns = (table.config as { presentation: { columns: Column[] } }).presentation.columns;
    const keys = columns.map((column) => column.key);
    expect(keys[keys.indexOf("name") + 1]).toBe("customerNumber");
    expect(columns.find((column) => column.key === "customerNumber")).toMatchObject({
      fieldKey: "customerNumber", title: "Customer number", renderer: "code", sizing: { mode: "content" },
    });
    expect(columns.find((column) => column.key === "customerNumber")?.sortable).toBeFalsy();
  });

  it("is a field of the Provider's users resource", () => {
    const provider = PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((entry) => entry.key === PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table)!;
    const users = provider.resources!.find((entry) => entry.resourceKey === "users")!;
    expect(users.fields.find((field) => field.key === "customerNumber")).toMatchObject({ type: "string" });
  });

  it("names the edit dialog by the customer number its record gives, in the form's own label", async () => {
    const route = PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === "admin-users-page")!;
    const tree = await route.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, site: { key: "site" } } } as never);
    // The Form's title goes to an Overlay that listens for it (the preset contract refuses a title nobody takes).
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS })).toEqual([]);
    const edit = tree.contentWidgets.find((widget) => widget.config.formId === PHI_USER_MANAGEMENT_FORM_IDS.edit)!;
    expect(edit.config.titleFromRecord).toEqual({
      template: { kind: "label", key: "editTitleWithNumber", fallback: "Edit user · %1" },
      field: "customerNumber",
    });
    const create = tree.contentWidgets.find((widget) => widget.config.formId === PHI_USER_MANAGEMENT_FORM_IDS.create)!;
    expect(create.config.titleFromRecord).toBeUndefined();
  });
});
