import { describe, expect, it } from "vitest";

import { validatePhiTableWidgetBinding } from "../../helpers/table-widget-binding";
import { parsePhiTableWidgetConfig } from "./core/widgets/table/config";
import { buildPhiGroupTeamAccessTable } from "./groups/trees/group-administration-tables";
import type { PhiTableProviderResourceDescriptor } from "../../types/table-widget";
import type { PhiGrantWords } from "./ladder-grants";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./user-management/data-providers";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "./user-management/ids";
import { buildPhiLadderHoldersTable, buildPhiUserAccessTable } from "./user-management/trees/grants-tables";

/*
 * The grant Tables of User Management and of Groups side by side (here, as neither Module may reach the
 * other): a role by its name, its key in the hint beside it; an inactive level tagged and explained.
 */

const words: PhiGrantWords = {
  levels: { member: "Member", author: "Author", editor: "Editor", manager: "Manager" },
  none: "None",
  granted: "Granted",
  notGranted: "Not granted",
  level: "Level",
  personal: "Personal",
  team: "Team %1 (%2)",
  roles: {},
  roleDescriptions: {},
  errors: { failed: "Not saved." },
};

/** Every label as its own key: the builders only place them. A footer keeps its count's `%1`. */
const named = <T,>(prefix = ""): T => new Proxy({}, {
  get: (_, key) => `${prefix}${String(key)}${String(key).endsWith("_footer") ? " %1" : ""}`,
}) as T;
const grants = { labels: named(), words } as never;
/** The Groups labels are grouped (`teamAccess.title`, `grantWords.none`): each group names its own. */
const groupLabels = new Proxy({}, {
  get: (_, group) => {
    const labels = named<Record<string, unknown>>(`${String(group)}.`);
    // `teamAccess.kinds` is a map (value to label), not a single label.
    return group === "teamAccess" ? new Proxy(labels, { get: (target, key) => key === "kinds" ? { role: "Role", level: "Level", duty: "Duty" } : target[key as string] }) : labels;
  },
}) as never;

const resourceOf = (key: string) => PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants)!
  .resources?.find((resource) => resource.resourceKey === key) as PhiTableProviderResourceDescriptor;

/** The Table as its Widget reads it, held to its resource where the config is made. */
function bound(table: { source: { resourceKey: string }; presentation: unknown; features: unknown }) {
  const config = parsePhiTableWidgetConfig({ source: table.source, presentation: table.presentation, features: table.features });
  expect(validatePhiTableWidgetBinding(config, resourceOf(table.source.resourceKey))).toEqual([]);
  return config.presentation.columns;
}

describe("the grant Tables", () => {
  it("name a person's role by Core's label and give its key in the hint beside it", () => {
    const role = bound(buildPhiUserAccessTable({ grants, locale: "en", ladderColumn: true, emptyText: "None" }))
      .find((column) => column.key === "ladder");
    expect(role).toMatchObject({ fieldKey: "ladderLabel", info: { fieldKey: "ladder" } });
    expect(role?.secondary).toBeUndefined();
  });

  it("name a Team's role the same way", () => {
    const role = bound(buildPhiGroupTeamAccessTable({ labels: groupLabels })).find((column) => column.key === "ladder");
    expect(role).toMatchObject({ fieldKey: "ladderLabel", info: { fieldKey: "ladder" } });
    expect(role?.secondary).toBeUndefined();
  });

  it("explain every heading with a hint from the label set", () => {
    const holders = bound(buildPhiLadderHoldersTable({ grants, locale: "en" }));
    expect(Object.fromEntries(holders.map((column) => [column.key, column.description]))).toEqual({
      displayName: "column_name_hint",
      level: "column_level_hint",
      duties: "column_duties_hint",
      origins: "column_origin_hint",
    });
    const access = bound(buildPhiUserAccessTable({ grants, locale: "en", ladderColumn: true, emptyText: "none" }));
    expect(Object.fromEntries(access.map((column) => [column.key, column.description]))).toEqual({
      ladder: "column_role_hint",
      subject: "column_what_hint",
      personal: "column_own_hint",
      effective: "column_effective_hint",
      origins: "column_origin_hint",
    });
  });

  it("keep the holders Table's role filter always chosen, never cleared", () => {
    const table = buildPhiLadderHoldersTable({ grants, locale: "en" });
    expect(table.features.filters).toMatchObject([{ key: "ladder", type: "select", required: true, description: "ladder_filter_hint" }]);
  });

  it("tag an inactive or reduced holder's level and explain it by its reason, the hints' words handed to the Provider", () => {
    const table = buildPhiLadderHoldersTable({ grants, locale: "en" });
    expect(table.source.params).toMatchObject({
      locale: "en",
      inactiveHints: { role: "holders_inactive_hint", level: "holders_inactive_level_hint", staff: "holders_inactive_staff_hint" },
    });
    const level = bound(table).find((column) => column.key === "level");
    expect(level).toMatchObject({
      renderer: "badge",
      secondary: {
        fieldKey: "levelState",
        renderer: "badge",
        valueMap: { inactive: "holders_inactive", reduced: "holders_reduced" },
        tagColorMap: { inactive: "warning", reduced: "warning" },
      },
      info: { fieldKey: "inactiveHint" },
    });
  });
});
