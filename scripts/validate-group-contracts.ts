import assert from "node:assert/strict";

import { PhiGroupMembershipFlags } from "../constants/site-groups";
import { canPhiViewerManageSomeGroup } from "../plugins/runtime-modules/groups/page-visibility";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../plugins/runtime-modules/groups/data-providers";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../plugins/runtime-modules/groups/ids";
import { readSource } from "./lib/text.mjs";
import type { PhiTableProviderFieldDefinition } from "../types/table-widget";

const claim = (flags: number) => ({
  providerId: "@phis/server/core" as const,
  key: "docs-team",
  flags,
});

// ---------------------------------------------------------------------------
// Who is offered the company-display switch
// ---------------------------------------------------------------------------

/**
 * A control that can only ever be refused is worse than no control, so the column is left out rather
 * than shown disabled. Managing any listed group earns it; Maintainer and Admin administer every group
 * and so always have it.
 */
assert.equal(
  canPhiViewerManageSomeGroup({
    siteWide: false,
    groupClaims: [claim(PhiGroupMembershipFlags.Editor), claim(PhiGroupMembershipFlags.Author)],
  }),
  false,
  "An Editor is the highest level that manages nothing, and was the one this UI used to call a Manager.",
);
assert.equal(
  canPhiViewerManageSomeGroup({
    siteWide: false,
    groupClaims: [claim(PhiGroupMembershipFlags.Member), claim(PhiGroupMembershipFlags.Manager)],
  }),
  true,
);
assert.equal(
  canPhiViewerManageSomeGroup({ siteWide: true, groupClaims: [] }),
  true,
  "Maintainer and Admin administer every group.",
);

// ---------------------------------------------------------------------------
// What a group row lets anyone change
// ---------------------------------------------------------------------------

/**
 * The level decides authority; the flag decides display. Keeping the two apart is why the only
 * editable field on a group row is the company display, and why it is gated on what the control plane
 * said about this row rather than on a level the interface worked out.
 */
{
  const table = PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
    .find((descriptor) => descriptor.key === PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table);
  assert.ok(table && "resources" in table && table.resources, "The Groups table provider declares resources.");

  const resources = table.resources;
  for (const resourceKey of ["groups", "myGroups"]) {
    const resource = resources.find((entry) => entry.resourceKey === resourceKey);
    assert.ok(resource, `The ${resourceKey} resource stays declared.`);
    const fields: readonly PhiTableProviderFieldDefinition[] = resource.fields ?? [];
    const mutable = fields.filter((field) => field.mutable).map((field) => field.key);
    /*
     * The group's own flags: what the member list discloses, and what the group does with conversations.
     * A name, a key and a membership are not edited from a cell. Administration also sizes and places
     * the group's Space -- a write to Core's Space route, which decides who may, not to the group.
     */
    const spaceFields = resourceKey === "groups" ? ["spaceQuotaMegabytes", "spaceStorageProfile"] : [];
    assert.deepEqual(mutable, ["showMemberCompany", "threads", "crossGroupThreads", ...spaceFields],
      `Only the group flags${spaceFields.length > 0 ? " and the Space" : ""} are editable on a ${resourceKey} row.`);
    for (const key of mutable.filter((field) => !spaceFields.includes(field))) {
      const gate: unknown = fields.find((field) => field.key === key)?.mutableWhen;
      assert.deepEqual(
        gate,
        { match: "all", conditions: [{ source: "row", valuePath: "manages", operator: "truthy" }] },
        `The ${key} switch follows what the control plane said about this row.`,
      );
    }
  }

  const members = resources.find((entry) => entry.resourceKey === "groupMembers");
  assert.ok(members);
  const memberFields: readonly PhiTableProviderFieldDefinition[] = members.fields ?? [];
  const memberMutable = memberFields.filter((field) => field.mutable).map((field) => field.key);
  assert.deepEqual(memberMutable, ["membershipFlags"],
    "A membership row offers its level and nothing else about the person.");
}

// ---------------------------------------------------------------------------
// Retiring a group, and the way back
// ---------------------------------------------------------------------------

/**
 * Retiring ends a group's service; it is a command, not a value in a cell, so it is an action that
 * asks first. The way back is deliberately not offered beside it on the App: a retired group grants
 * nothing, so it leaves the actor's own list the moment it is retired -- and with it the Manager level
 * that would have allowed the return. Reactivation is therefore declared only on the Site-wide
 * resource, whose scope the control plane already restricts to Maintainer and Admin.
 */
{
  const table = PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
    .find((descriptor) => descriptor.key === PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table);
  const resources = (table && "resources" in table && table.resources) || [];
  const actionKeys = (resourceKey: string) =>
    (resources.find((entry) => entry.resourceKey === resourceKey)?.actions ?? []).map((action) => action.key);

  assert.ok(actionKeys("groups").includes("retire"), "Administration retires a group.");
  assert.ok(actionKeys("groups").includes("reactivate"), "Administration is where a group comes back.");
  assert.ok(actionKeys("myGroups").includes("retire"), "A Manager may end the group they run.");
  assert.ok(
    !actionKeys("myGroups").includes("reactivate"),
    "Reactivation is never offered where retired groups cannot appear.",
  );

  const retire = (resources.find((entry) => entry.resourceKey === "groups")?.actions ?? [])
    .find((action) => action.key === "retire");
  assert.equal(retire?.confirmation, "required", "Ending a group's service asks first.");
  assert.equal(retire?.intent, "destructive");

  for (const resourceKey of ["groups", "myGroups"]) {
    const fields = resources.find((entry) => entry.resourceKey === resourceKey)?.fields ?? [];
    assert.ok(
      fields.some((field) => field.key === "local"),
      `${resourceKey} says whether the row is Core-owned: a Directory group has no state to write here.`,
    );
  }
}

{
  const service = await readSource("plugins/runtime-modules/groups/services/table.tsx");
  assert.match(
    service,
    /"PATCH", RESPONSE_OPTIONS, \{ retired: request\.actionKey === "retire" \}\)/u,
    "Both actions write the same property; which one is the action's own name.",
  );
}

// ---------------------------------------------------------------------------
// One address for the resource
// ---------------------------------------------------------------------------

{
  const service = await readSource("plugins/runtime-modules/groups/services/table.tsx");
  assert.doesNotMatch(service, /api\/site\/admin\/groups/u,
    "Groups are read from one address; the scope says which question.");
  assert.match(service, /const SITE_SCOPE_PARAMS = \{ scope: "site", includeRetired: "1" \}/u,
    "Administration asks for retired groups; every other caller gets the ones in service.");

  const options = await readSource("plugins/runtime-modules/groups/services/options.ts");
  assert.doesNotMatch(options, /includeRetired/u,
    "A retired group disappears from selection, so an options provider never asks for one.");

  const forms = await readSource("plugins/runtime-modules/groups/forms.ts");
  assert.doesNotMatch(forms, /api\/site\/admin\/groups/u);
}

console.log("Group contracts validated.");
