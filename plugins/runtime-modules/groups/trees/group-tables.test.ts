import { describe, expect, it } from "vitest";

import { PhiGroupMembershipFlags, PhiSiteGroupKind } from "../../../../constants/site-groups";
import { createPhiGroupsControllerAddress } from "../controller/address";
import { PHI_GROUPS_PAGE_OVERLAY_IDS, PHI_GROUPS_PAGE_WIDGET_IDS } from "../addresses";
import { PHI_GROUPS_COMPANY_ICON, PHI_GROUPS_RUNTIME_MODULE_ICONS } from "../icons";
import { PHI_GROUPS_FORM_IDS, PHI_GROUPS_EDIT_FORM_DESCRIPTOR, PHI_GROUPS_NESTING_FORM_DESCRIPTOR } from "../forms";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_GROUP_NESTING_LEVELS } from "../services/group-requests";
import {
  buildPhiGroupEditAction,
  buildPhiGroupMemberGroupsTable,
  buildPhiGroupMemberGroupsTableRoutes,
  buildPhiGroupMembersTable,
  buildPhiGroupSettingColumns,
  buildPhiGroupSpaceColumns,
} from "./group-tables";
import { createPhiSignalAddress } from "../../../../types/signals";

const labels = {
  columns: {
    showCompany: "Show company",
    showCompanyHint: "hint company",
    threads: "Threads",
    threadsHint: "hint threads",
    crossGroupThreads: "Across",
    crossGroupThreadsHint: "hint across",
    spaceUsed: "Space used",
    spaceQuota: "Space quota",
    spaceQuotaHint: "hint quota",
    spaceDefault: "Site default",
    storage: "Storage",
    storageHint: "New files go to this profile; existing files stay where they are.",
    name: "Name",
    email: "Email",
    company: "Company",
    level: "Level",
    source: "Source",
    since: "Since",
    state: "State",
    through: "Through",
    throughHint: "hint through",
  },
  actions: {
    edit: "Edit",
    remove: "Remove",
    unnest: "Remove member group",
    unnestConfirmTitle: "Remove?",
    unnestConfirmText: "text",
    unnestConfirmOk: "Remove",
    removeConfirmCancel: "Cancel",
  },
  levels: { member: "Member", author: "Author", editor: "Editor", manager: "Manager" },
  states: { active: "In service", retired: "Retired" },
  kind: { column: "Kind", team: "Team", company: "Company", project: "Project" },
  members: { title: "Members", description: "", empty: "None", footer: "%1" },
  memberGroups: { title: "Member groups", description: "", empty: "None", footer: "%1" },
  membership: { retired: "Retired group" },
  nesting: { title: "Add a member group", unavailable: "Not here" },
} as unknown as Parameters<typeof buildPhiGroupSettingColumns>[0];

describe("the group setting columns", () => {
  const columns = buildPhiGroupSettingColumns(labels);
  const byKey = Object.fromEntries(columns.map((column) => [column.key, column]));

  it("wear an icon alone as heading and keep the title as the accessible name", () => {
    expect(byKey.showMemberCompany).toMatchObject({
      title: "Show company", description: "hint company", titleIcon: PHI_GROUPS_COMPANY_ICON, titleDisplay: "icon",
    });
    expect(byKey.threads).toMatchObject({ titleIcon: "message", titleDisplay: "icon", title: "Threads" });
    expect(byKey.crossGroupThreads).toMatchObject({ titleIcon: "share-alt", titleDisplay: "icon" });
  });

  it("registers the company icon the heading names", () => {
    expect(PHI_GROUPS_COMPANY_ICON).toBe("module:@phis/ui/modules/groups/company");
    expect(PHI_GROUPS_RUNTIME_MODULE_ICONS.map((icon) => icon.name)).toEqual(["company"]);
  });

  it("lets only a Project's company switch move", () => {
    expect(byKey.showMemberCompany!.editor?.disabledWhen).toEqual({
      source: "row", valuePath: "kind", operator: "notEquals", value: String(PhiSiteGroupKind.Project),
    });
    expect(byKey.threads!.editor?.disabledWhen).toBeUndefined();
  });
});

describe("the edit action", () => {
  it("is an icon signal action that is off wherever a condition says the group cannot be renamed", () => {
    const action = buildPhiGroupEditAction(labels, [
      { valuePath: "local", operator: "falsy" },
      { valuePath: "kind", operator: "equals", value: String(PhiSiteGroupKind.Team) },
    ]);
    expect(action).toMatchObject({ key: "edit", icon: "edit", display: "icon", execution: "signal" });
    expect(action.disabledWhen).toMatchObject({ match: "any" });
    expect(JSON.stringify(action.disabledWhen)).toContain('"value":"1"');
  });

  it("is backed by a Form that asks for the name only", () => {
    expect(PHI_GROUPS_EDIT_FORM_DESCRIPTOR.key).toBe(PHI_GROUPS_FORM_IDS.edit);
    expect(PHI_GROUPS_EDIT_FORM_DESCRIPTOR.fields.map((field) => field.key)).toEqual(["name"]);
  });
});

describe("the group Space columns", () => {
  const profile = (id: number, key: string, disabled = false) => ({
    id, key, providerId: "@phis/storage-s3/s3", local: false, disabled, spaces: 0,
  });
  const storage = {
    profiles: [profile(1, "local"), profile(2, "s3"), profile(3, "old", true), profile(4, "archive")],
    siteSpaceProfileId: 1,
    defaultUserProfileId: null,
    defaultGroupProfileId: null,
    allowedProfileIds: [1, 2, 3],
  };
  const byKey = (columns: ReturnType<typeof buildPhiGroupSpaceColumns>) =>
    Object.fromEntries(columns.map((column) => [column.key, column]));

  it("edits the quota in megabytes and offers the Site's offered, enabled Profiles by key", () => {
    const columns = byKey(buildPhiGroupSpaceColumns(labels, { groupSpacesEnabled: true, storage }));
    expect(columns.spaceQuotaMegabytes).toMatchObject({ editor: { prefix: "MB" }, emptyText: "Site default", description: "hint quota" });
    expect(columns.spaceStorageProfile).toMatchObject({
      title: "Storage",
      description: "New files go to this profile; existing files stay where they are.",
      editor: { control: "select", options: [{ value: "local", label: "local" }, { value: "s3", label: "s3" }] },
    });
    expect(columns.spaceUsedMegabytes?.editor).toBeUndefined();
  });

  it("shows the Profile as text where there is nothing to choose", () => {
    const columns = byKey(buildPhiGroupSpaceColumns(labels, {
      groupSpacesEnabled: true,
      storage: { ...storage, allowedProfileIds: [2, 3] },
    }));
    expect(columns.spaceStorageProfile).toBeDefined();
    expect(columns.spaceStorageProfile?.editor).toBeUndefined();
  });

  it("only reads where the Site has no Group Spaces", () => {
    const columns = byKey(buildPhiGroupSpaceColumns(labels, { groupSpacesEnabled: false, storage }));
    expect(columns.spaceQuotaMegabytes?.editor).toBeUndefined();
    expect(columns.spaceStorageProfile).toBeUndefined();
  });
});

describe("the member Table", () => {
  const columnKeys = (audience: "colleagues" | "administration") =>
    buildPhiGroupMembersTable({ labels, audience }).presentation.columns.map((column) => column.key);

  it("shows the member group a row comes through on both audiences, a Manager's App table included", () => {
    for (const audience of ["colleagues", "administration"] as const) {
      const through = buildPhiGroupMembersTable({ labels, audience }).presentation.columns
        .find((column) => column.key === "viaName");
      expect(through).toMatchObject({ fieldKey: "viaName", title: "Through", description: "hint through" });
    }
    // Where it comes from stays administration's; the App table names the group, not the source.
    expect(columnKeys("administration")).toEqual(expect.arrayContaining(["viaName", "sourceProviderId"]));
    expect(columnKeys("colleagues")).not.toContain("sourceProviderId");
  });

  it("removes a row on both audiences only where it is `manageable`, never by its source", () => {
    for (const audience of ["colleagues", "administration"] as const) {
      const remove = buildPhiGroupMembersTable({ labels, audience }).features.actions?.row?.[0];
      expect(remove?.disabledWhen).toMatchObject({
        match: "any",
        conditions: [{ source: "row", valuePath: "manageable", operator: "falsy" }],
      });
      expect(JSON.stringify(remove)).not.toContain('"local"');
    }
  });
});

describe("the member-groups Table", () => {
  const controllerAddress = createPhiGroupsControllerAddress();
  const table = buildPhiGroupMemberGroupsTable({ labels, controllerAddress });

  it("reads the memberGroups resource with name, kind, source, level and state", () => {
    expect(table.source).toEqual({ providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: "memberGroups" });
    expect(table.presentation.columns.map((column) => column.key)).toEqual(["name", "kind", "providerId", "level", "state"]);
  });

  it("offers its `+` only where Core lets this viewer nest into a group in service", () => {
    const add = table.features.actions?.toolbar?.[0];
    expect(add).toMatchObject({ key: "nest", execution: "signal" });
    expect(add?.disabledWhen).toMatchObject({ match: "any", conditions: [
      { source: "controller", valuePath: "selectedGroupCanNest", operator: "falsy" },
      { source: "controller", valuePath: "selectedGroupRetired", operator: "truthy" },
    ] });
  });

  it("removes an edge only where it is `editable`, and asks first", () => {
    const remove = table.features.actions?.row?.[0];
    expect(remove).toMatchObject({ key: "delete", execution: "provider", confirm: { title: "Remove?" } });
    expect(remove?.disabledWhen).toMatchObject({ conditions: [{ source: "row", valuePath: "editable", operator: "falsy" }] });
  });

  it("opens the nest dialog, asks for and hears the Controller, and tells it about a removed edge", () => {
    const tableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetMemberGroupsTable);
    const overlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayNest);
    const routes = buildPhiGroupMemberGroupsTableRoutes("admin-groups", tableAddress, overlayAddress, controllerAddress);
    expect(routes.emits?.map((route) => [route.routeKey, route.capabilityId])).toEqual([
      ["admin-groups-nest-action", "actionActivate"],
      ["admin-groups-member-groups-condition-request", "conditionStateRequest"],
      ["admin-groups-member-groups-mutation", "mutationChange"],
    ]);
    expect(routes.listens?.map((route) => route.capabilityId)).toEqual(["filtersChange", "reload", "conditionStateChange"]);
  });

  it("is backed by a resource filtered by the selected group, with a remove gated on `editable`", () => {
    const provider = PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
      .find((descriptor) => descriptor.key === PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table);
    const resource = provider && "resources" in provider
      ? provider.resources?.find((entry) => entry.resourceKey === "memberGroups")
      : undefined;
    expect(resource?.rowIdentityPath).toBe("edgeKey");
    expect(resource?.query.filterFields).toEqual(["groupId"]);
    expect(resource?.actions?.map((action) => action.key)).toEqual(["nest", "delete"]);
    const level = resource?.fields.find((field) => field.key === "level");
    expect(level && "options" in level ? level.options?.map((option) => option.value) : null).toEqual(["1", "3", "7"]);
  });
});

describe("the member-group Form", () => {
  it("asks for a group and a level, and never offers Manager", () => {
    expect(PHI_GROUPS_NESTING_FORM_DESCRIPTOR.key).toBe(PHI_GROUPS_FORM_IDS.nesting);
    expect(PHI_GROUPS_NESTING_FORM_DESCRIPTOR.fields.map((field) => field.key)).toEqual(["memberGroupId", "level"]);
    const level = PHI_GROUPS_NESTING_FORM_DESCRIPTOR.fields.find((field) => field.key === "level");
    const values = (level?.options ?? []).map((option) => option.value);
    expect(values).toEqual(PHI_GROUP_NESTING_LEVELS.map(String));
    expect(values).not.toContain(String(PhiGroupMembershipFlags.Manager));
    const group = PHI_GROUPS_NESTING_FORM_DESCRIPTOR.fields.find((field) => field.key === "memberGroupId");
    expect(group?.optionsProvider).toEqual({ providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.groupOptions });
  });
});
