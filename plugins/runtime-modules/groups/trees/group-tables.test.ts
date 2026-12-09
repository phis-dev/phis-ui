import { describe, expect, it } from "vitest";

import { PhiSiteGroupKind } from "../../../../constants/site-groups";
import { PHI_GROUPS_COMPANY_ICON, PHI_GROUPS_RUNTIME_MODULE_ICONS } from "../icons";
import { PHI_GROUPS_FORM_IDS, PHI_GROUPS_EDIT_FORM_DESCRIPTOR } from "../forms";
import { buildPhiGroupEditAction, buildPhiGroupSettingColumns } from "./group-tables";

const labels = {
  columns: {
    showCompany: "Show company",
    showCompanyHint: "hint company",
    threads: "Threads",
    threadsHint: "hint threads",
    crossGroupThreads: "Across",
    crossGroupThreadsHint: "hint across",
  },
  actions: { edit: "Edit" },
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
