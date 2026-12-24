import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PhiGroupMembershipFlags } from "../../constants/site-groups";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./user-management/data-providers";
import {
  PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS,
  PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_PRESET_KEY,
} from "./user-management/ids";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES } from "./user-management/presets";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS } from "./user-management/forms";
import { PHI_USER_MANAGEMENT_GRANT_FORMS, PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID } from "./user-management/forms-grant";
import { PHI_USER_MANAGEMENT_INTRA_ROUTES } from "./user-management/presets-intra";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION } from "./user-management/definition";
import { PHI_AUTH_RUNTIME_MODULE_ROUTES } from "./auth/presets";
import { PHI_AUTH_RUNTIME_MODULE_FORMS } from "./auth/forms";
import {
  PHI_TEAM_INVITATION_FORM_HANDLER_PROVIDER_DESCRIPTORS,
  PHI_TEAM_INVITATION_FORM_ID,
} from "./auth/team-invitation";
import { createPhiDefaultAreaRuntimeModuleIds } from "./area-module-defaults";
import { parsePhiTableWidgetConfig } from "./core/widgets/table/config";
import { resolvePhiTableConditionWidgets } from "./core/widgets/table/condition-state";
import { evaluatePhiRuntimeConditionExpression } from "../../types/runtime-condition";
import { createPhiSignalAddress } from "../../types/signals";

const page = (path: string, areaMask: number): PhiCmsPageNode => ({
  id: 41,
  siteId: 1,
  areaMask,
  path,
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: areaMask,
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
});

const RUNTIME = { locale: { current: "en" }, site: { key: "site" } } as never;

/** The Staff access page's viewers: an Admin, a Manager of one role, and Staff who manage none. */
const viewerRuntime = (viewer: Record<string, unknown>) =>
  ({ locale: { current: "en" }, site: { key: "site" }, viewer: { access: "authenticated", roleClaims: [], groupClaims: [], levelClaims: [], ...viewer } }) as never;
const ADMIN_RUNTIME = viewerRuntime({ roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Admin }] });
const MANAGER_RUNTIME = viewerRuntime({
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Staff }],
  levelClaims: [{ ladder: "@phis/shop", level: PhiGroupMembershipFlags.Manager, duties: 0 }],
});
const STAFF_RUNTIME = viewerRuntime({
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Staff }],
  levelClaims: [{ ladder: "@phis/shop", level: PhiGroupMembershipFlags.Editor, duties: 0 }],
});

/** Nothing the Page builder may call: it also runs with no request, when the Presets' texts are collected. */
function refuseCore() {
  const fetchMock = vi.fn(async (input: unknown) => {
    throw new Error(`no Core while the page is built: ${String(input)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

type Widget = { widgetType: string; config: Record<string, unknown> };
const tables = (widgets: readonly Widget[]) => widgets.filter((widget) => widget.widgetType.endsWith("/table"));
const resourceOf = (widget: Widget) => (widget.config.source as { resourceKey: string }).resourceKey;

describe("the Users page's access dialog", () => {
  const route = PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === "admin-users-page")!;

  it("opens one person's access from a row, for whoever reads the list, and filters by an Add-on's ladder", async () => {
    refuseCore();
    const tree = await route.loadTree({ page: page("/users", 8), runtime: RUNTIME } as never);
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    const [users, , access] = tables(tree.contentWidgets as Widget[]);
    expect(resourceOf(access!)).toBe(PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access);
    const features = users!.config.features as { filters: { key: string }[]; actions: { row: { key: string; visibleWhen?: unknown }[] } };
    expect(features.filters.map((filter) => filter.key)).toEqual(["accountType", "enabled", "ladder", "minLevel"]);
    // A Maintainer reads a person's access too; what they may change, the rows say.
    const accessAction = features.actions.row.find((action) => action.key === "access")!;
    expect(accessAction.visibleWhen).toBeUndefined();
    // The words a row carries are the Page's, handed to the Provider with the reader's language.
    expect((access!.config.source as { params: Record<string, unknown> }).params).toMatchObject({
      locale: "en",
      words: { none: "None", levels: { editor: "Editor" } },
    });
  });

  it("reads the users list again after a change in the access dialog", async () => {
    refuseCore();
    const tree = await route.loadTree({ page: page("/users", 8), runtime: RUNTIME } as never);
    const [users, , access] = tables(tree.contentWidgets as Widget[]);
    expect((access!.config.signalRoutes as { emits: unknown[] }).emits).toEqual([expect.objectContaining({
      capabilityId: "mutationChange", channel: "reload", receiver: createPhiSignalAddress("cms", (users as unknown as { id: number }).id),
    })]);
  });

  it("shows the account type with the Core roles, and the levels, both gone while the list shows customers", async () => {
    refuseCore();
    const tree = await route.loadTree({ page: page("/users", 8), runtime: RUNTIME } as never);
    const [users] = tables(tree.contentWidgets as Widget[]);
    const config = parsePhiTableWidgetConfig(users!.config);
    const column = (key: string) => config.presentation.columns.find((entry) => entry.key === key)!;
    expect(column("accountType")).toMatchObject({
      fieldKey: "accountTags",
      renderer: "tags",
      valueMap: { staff: "Staff", customer: "Customer", accountant: "Accountant", admin: "Admin" },
    });
    expect(column("roleTags")).toMatchObject({ fieldKey: "levelTags", renderer: "tags" });
    // The Level words travel with the Table, so the Provider writes "Accounting: Manager".
    expect((users!.config.source as { params: Record<string, unknown> }).params).toMatchObject({
      words: { levels: { manager: "Manager" } },
    });
    const sender = createPhiSignalAddress("cms", (users as unknown as { id: number }).id);
    const visible = (accountType: string | undefined) => evaluatePhiRuntimeConditionExpression(column("accountType").visibleWhen!, {
      widgets: resolvePhiTableConditionWidgets(sender, 3, accountType === undefined ? {} : { accountType }),
    });
    expect(column("roleTags").visibleWhen).toEqual(column("accountType").visibleWhen);
    expect(visible("staff")).toBe("matched");
    expect(visible("customer")).toBe("not-matched");
    // Every account: the filter holds nothing, and both show.
    expect(visible(undefined)).toBe("matched");
  });
});

describe("the Access page", () => {
  const route = PHI_USER_MANAGEMENT_INTRA_ROUTES.find((entry) => entry.presetKey === PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_PRESET_KEY)!;

  it("is a Settings entry of the Internal Area the Module now serves, on by default there", () => {
    expect(route.area).toBe("intra");
    expect(route.path).toBe("/settings/access");
    expect(route.navigation?.[0]).toMatchObject({ navKey: "intra:sidebar", anchor: "settings" });
    // No policy can say "Manager of some Add-on"; the Page offers only what the viewer may grant on.
    expect(route.navigation?.[0]?.item.accessPolicy).toBeUndefined();
    expect(PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION.eligibleAreas).toContain("intra");
    expect(createPhiDefaultAreaRuntimeModuleIds("intra")).toContain(PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION.moduleId);
  });

  it("is built without Core, lists the holders of a grantable Add-on and the selected person's own grant", async () => {
    const fetchMock = refuseCore();
    const tree = await route.loadTree({ page: page("/settings/access", 512), runtime: ADMIN_RUNTIME } as never);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_USER_MANAGEMENT_GRANT_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    const [holders, access] = tables(tree.contentWidgets as Widget[]);
    expect([resourceOf(holders!), resourceOf(access!)]).toEqual(["holders", "access"]);
    const filter = (holders!.config.features as { filters: { key: string; optionsProvider: { params: unknown } }[] }).filters[0]!;
    expect(filter).toMatchObject({ key: "ladder", optionsProvider: { params: { grantable: true } } });
    // The grant goes through the Controller, which the Page configures with the Table's params.
    expect(tree.controllerSettings?.[0]?.config).toMatchObject({ grants: { params: { locale: "en" }, done: "Access granted." } });
  });

  it("reads each of its two Tables again after a change in the other", async () => {
    const tree = await route.loadTree({ page: page("/settings/access", 512), runtime: ADMIN_RUNTIME } as never);
    const [holders, access] = tables(tree.contentWidgets as Widget[]);
    const mutationTargets = (widget: Widget) => (widget.config.signalRoutes as { emits: { capabilityId: string; channel: string; receiver: string }[] }).emits
      .filter((entry) => entry.capabilityId === "mutationChange")
      .map((entry) => [entry.channel, entry.receiver]);
    const address = (widget: Widget) => createPhiSignalAddress("cms", (widget as unknown as { id: number }).id);
    expect(mutationTargets(holders!)).toEqual([["reload", address(access!)]]);
    expect(mutationTargets(access!)).toEqual([["reload", address(holders!)]]);
  });

  it("names the selected person's columns by what they say: granted personally, counts as", async () => {
    const tree = await route.loadTree({ page: page("/settings/access", 512), runtime: ADMIN_RUNTIME } as never);
    const [, access] = tables(tree.contentWidgets as Widget[]);
    const columns = (access!.config.presentation as { columns: { key: string; title: string }[] }).columns;
    const titles = columns.filter((column) => ["personal", "effective"].includes(column.key)).map((column) => column.title);
    expect(titles).toEqual(["Granted personally", "Counts as"]);
  });

  it("gives a Manager of any role the management page, the own-roles view to everybody else", async () => {
    refuseCore();
    const manager = await route.loadTree({ page: page("/settings/access", 512), runtime: MANAGER_RUNTIME } as never);
    expect(tables(manager.contentWidgets as Widget[]).map(resourceOf)).toEqual(["holders", "access"]);
    const own = await route.loadTree({ page: page("/settings/access", 512), runtime: STAFF_RUNTIME } as never);
    expect(own.pageMeta?.title?.value).toBe("Access");
    expect(own.pageMeta?.description?.value).toBe("Your roles on this Site. A Manager of a role changes them.");
    expect(checkPhiPresetTreeContract(own, { forms: PHI_USER_MANAGEMENT_GRANT_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(own, { dataProviders: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    // One read-only Table of their own roles: no holders Table, no Role select, no dialog, no Form, no Controller.
    const widgets = own.contentWidgets as Widget[];
    expect(widgets).toHaveLength(1);
    const [access] = tables(widgets);
    expect(resourceOf(access!)).toBe("access");
    expect(access!.config.source).toMatchObject({ params: { self: true } });
    const features = access!.config.features as { editing: { mode: string }; filters?: unknown; actions?: unknown };
    expect(features.editing.mode).toBe("none");
    expect(features.filters).toBeUndefined();
    expect(features.actions).toBeUndefined();
    const columns = (access!.config.presentation as { columns: { key: string; editor?: unknown; title: string }[] }).columns;
    expect(columns.map((column) => column.key)).toEqual(["ladder", "subject", "personal", "effective", "origins"]);
    expect(columns.some((column) => column.editor)).toBe(false);
    expect(own.overlays).toEqual([]);
    expect(own.controllerSettings ?? []).toEqual([]);
  });

  it("grants from a Form that hands its values on, since Core takes the grant as numbers", async () => {
    refuseCore();
    const tree = await route.loadTree({ page: page("/settings/access", 512), runtime: ADMIN_RUNTIME } as never);
    const form = (tree.contentWidgets as Widget[]).find((widget) => widget.widgetType.endsWith("/form"))!;
    expect(form.config).toMatchObject({ formId: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID, execution: { mode: "signal" } });
    const definition = PHI_USER_MANAGEMENT_GRANT_FORMS.find((entry) => entry.formId === PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID)!;
    expect(definition.submitHandlerKey).toBeNull();
    expect(definition.areas).toEqual(["intra"]);
    // Everything the Form offers depends on the Add-on chosen first.
    const dependent = definition.descriptor.fields.filter((field) =>
      field.optionsProvider?.dependencies?.some((dependency) => dependency.valuePath === "ladder"));
    expect(dependent.map((field) => field.key)).toEqual(["userId", "level", "duties"]);
  });
});

describe("the Team invitation page", () => {
  const route = PHI_AUTH_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === "public-team-invitation-page")!;

  it("answers the address in Core's mail, through the catch-all, in the Public Area", () => {
    expect(route).toMatchObject({ area: "public", path: "/team-invitation" });
  });

  it("accepts with the token alone, a write behind a CSRF token, and previews the invitation first", () => {
    const form = PHI_AUTH_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === PHI_TEAM_INVITATION_FORM_ID)!;
    expect(form.descriptor.fields.map((field) => field.key)).toEqual(["token"]);
    expect(PHI_TEAM_INVITATION_FORM_HANDLER_PROVIDER_DESCRIPTORS).toEqual([
      expect.objectContaining({ phase: "submit", method: "POST", upstreamPath: "/api/v1/auth/team-invitation/accept", requiresCsrf: true, credentialPolicy: "none" }),
      expect.objectContaining({ phase: "preview", method: "GET", upstreamPath: "/api/v1/auth/team-invitation", credentialPolicy: "none" }),
    ]);
  });

  it("shows the Form only while the preview says the invitation is open, and asks for the link without a token", async () => {
    refuseCore();
    const tree = await route.loadTree({ page: page("/team-invitation", 1), runtime: RUNTIME } as never);
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    const widgets = tree.contentWidgets as Widget[];
    const form = widgets.find((widget) => widget.widgetType.endsWith("/form"))!;
    expect(form.config).toMatchObject({
      formId: PHI_TEAM_INVITATION_FORM_ID,
      formConfig: { initialValuesFromQuery: { token: "token" } },
      visibleWhen: { source: "widget", valuePath: "status", operator: "equals", value: "open" },
    });
    expect(widgets.find((widget) => widget.widgetType.endsWith("/form-preview"))!.config).toMatchObject({
      formId: PHI_TEAM_INVITATION_FORM_ID,
      tokenParam: "token",
    });
    // The card says what happens next, so it stands only while there is a next: not beside a refusal.
    const cards = widgets.filter((widget) => "asideItems" in widget.config);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.config).toMatchObject({ visibleWhen: form.config.visibleWhen });
    // The sentence asking to accept stands with them: it is the one description, and never beside a refusal.
    const described = widgets.filter((widget) => "description" in widget.config);
    expect(described).toEqual(cards);
    const preview = widgets.find((widget) => widget.widgetType.endsWith("/form-preview"))!;
    expect((preview.config.signalRoutes as { emits: { receiver: string }[] }).emits).toHaveLength(2);
  });
});
