import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiBaseRole } from "@phis/contracts/access";
import { PhiGroupMembershipFlags, PhiSiteGroupKind } from "@phis/contracts/site-groups";

import type { PhiGrantLadder, PhiGrantWords } from "../../ladder-grants";
import { projectPhiTeamAccessRows } from "../../ladder-grants-team";
import {
  readPhiGroupInvitationRows,
  readPhiGroupMemberRow,
  readPhiGroupNestingRows,
  readPhiSelectedGroupAbilities,
  shapePhiGroupCreateBody,
  shapePhiGroupInvitationBody,
  shapePhiGroupNestingBody,
  shapePhiGroupSpaceBody,
} from "./group-requests";
import { readPhiGroupsControllerRefusal } from "../controller/refusal";

const words: PhiGrantWords = {
  levels: { member: "Member", author: "Author", editor: "Editor", manager: "Manager" },
  none: "None",
  granted: "Granted",
  notGranted: "Not granted",
  level: "Highest level",
  personal: "Personal",
  team: "Team %1 (%2)",
  roles: {
    admin: "Admin", maintainer: "Maintainer", builder: "Builder", author: "Author",
    publisher: "Publisher", supporter: "Supporter", accountant: "Accountant", staff: "Staff",
  },
  roleDescriptions: { admin: "a", maintainer: "m", builder: "b", author: "u", publisher: "p", supporter: "s", accountant: "c", staff: "t" },
  errors: { failed: "The change was not saved.", self: "Not on yourself.", not_a_team: "Only a Team." },
};

const ladder = (grantableLevelMax: number, key = "@phis/shop"): PhiGrantLadder => ({
  ladder: key,
  label: key === "@phis/server/core:accounting" ? "Accounting" : key,
  levels: 15,
  levelDescriptions: { member: "Reads.", author: "Adds.", editor: "Changes.", manager: "Manages." },
  sourceLocale: "en",
  duties: [{ bit: 0, label: "Invoicing", description: "Sells on invoice." }],
  grantableLevelMax,
});

const team = {
  groupId: 7,
  coreRoleFlags: PhiBaseRole.Accountant,
  ladders: [{ ladder: "@phis/shop" as const, maxLevel: PhiGroupMembershipFlags.Editor, duties: [] }],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Team access, as each viewer is offered it", () => {
  const editable = (rows: ReturnType<typeof projectPhiTeamAccessRows>) =>
    Object.fromEntries(rows.map((row) => [row.key, row.editable]));

  it("lets the Admin change the Team's Core roles and every ladder", () => {
    const rows = editable(projectPhiTeamAccessRows({ team, ladders: [ladder(15), ladder(15, "@phis/licenses")], words }));
    expect(rows["role:accountant"]).toBe(true);
    // A Team never carries Admin, Maintainer or Staff (every member is Staff already), so they are not even rows.
    expect(rows["role:admin"]).toBeUndefined();
    expect(rows["role:maintainer"]).toBeUndefined();
    expect(rows["role:staff"]).toBeUndefined();
    expect(rows["level:@phis/shop"]).toBe(true);
    expect(rows["level:@phis/licenses"]).toBe(true);
  });

  it("lets an Add-on's Manager change their own ladder only, never Core roles", () => {
    const rows = editable(projectPhiTeamAccessRows({ team, ladders: [ladder(7), ladder(0, "@phis/licenses")], words }));
    expect(rows["role:accountant"]).toBe(false);
    expect(rows["level:@phis/shop"]).toBe(true);
    expect(rows["duty:@phis/shop:0"]).toBe(true);
    expect(rows["level:@phis/licenses"]).toBe(false);
    // A duty sits beside a Team level: on a ladder the Team holds nothing on, there is nothing to add it to.
    expect(rows["duty:@phis/licenses:0"]).toBe(false);
  });

  it("names each ladder row by Core's label for the ladder, a Core role by none", () => {
    const rows = projectPhiTeamAccessRows({ team, ladders: [ladder(15, "@phis/server/core:accounting"), ladder(15)], words });
    expect(rows.find((row) => row.key === "level:@phis/server/core:accounting")?.ladderLabel).toBe("Accounting");
    expect(rows.find((row) => row.key === "duty:@phis/shop:0")?.ladderLabel).toBe("@phis/shop");
    expect(rows.find((row) => row.key === "role:accountant")?.ladderLabel).toBeNull();
  });

  it("shows a Maintainer and a Team's own Manager what the Team carries, changeable nowhere", () => {
    const rows = projectPhiTeamAccessRows({ team, ladders: [ladder(0)], words });
    expect(rows.every((row) => !row.editable && row.valueOptions.length === 0)).toBe(true);
    expect(rows.find((row) => row.key === "role:accountant")?.value).toBe("on");
    expect(rows.find((row) => row.key === "level:@phis/shop")?.value).toBe("7");
  });
});

describe("the invitation controls", () => {
  it("stand where Core answered `can.invite` for this viewer, whatever the kind", () => {
    // A Team's Manager, or the Admin.
    const none = { team: false, canInvite: false, canAdd: false, canNest: false };
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Team, can: { invite: true, add: true } }))
      .toEqual({ ...none, team: true, canInvite: true, canAdd: true });
    // A Maintainer looks after Teams without inviting into them.
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Team, can: { invite: false } }))
      .toEqual({ ...none, team: true });
    // A Company's Manager invites and adds nobody directly.
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Company, can: { invite: true, add: false } }))
      .toEqual({ ...none, canInvite: true });
    expect(readPhiSelectedGroupAbilities(null)).toEqual(none);
  });

  it("reads invitation states and offers Withdraw only while one is open", () => {
    const rows = readPhiGroupInvitationRows({
      invitations: [
        { id: 1, email: "a@example.org", level: 1, state: "sent", invitedByUserId: 2, createdAt: "2026-12-08T10:00:00Z", expiresAt: "2026-12-15T10:00:00Z" },
        { id: 2, email: "b@example.org", level: 7, state: "requested", invitedByUserId: 2, createdAt: null, expiresAt: null },
        { id: 3, email: "c@example.org", level: 3, state: "expired" },
        { id: 4, email: "d@example.org", level: 3, state: "lost-in-the-post" },
      ],
    });
    expect(rows.map((row) => [row.id, row.state, row.open, row.level])).toEqual([
      ["1", "sent", true, "1"],
      ["2", "requested", false, "7"],
      ["3", "expired", false, "3"],
    ]);
  });

  it("sends an invitation as Core reads it: numbers, a level up to Editor", () => {
    expect(shapePhiGroupInvitationBody({ email: " x@example.org ", level: "3" }, 12))
      .toEqual({ groupId: 12, email: "x@example.org", level: 3 });
    expect(shapePhiGroupInvitationBody({ email: "x@example.org", level: "15" }, 12)).toBeNull();
    expect(shapePhiGroupInvitationBody({ email: "x@example.org", level: "2" }, 12)).toBeNull();
    expect(shapePhiGroupInvitationBody({ email: "", level: "1" }, 12)).toBeNull();
    expect(shapePhiGroupInvitationBody({ email: "x@example.org", level: "1" }, null)).toBeNull();
  });

  it("tells a refusal in the Page's words and never shows Core's code", () => {
    expect(readPhiGroupsControllerRefusal(new Error("not_a_team"), words.errors)).toBe("Only a Team.");
    expect(readPhiGroupsControllerRefusal(new Error("whatever_else"), words.errors)).toBe("The change was not saved.");
  });
});

describe("group nesting", () => {
  it("offers member groups exactly where Core's `can.nest` says so", () => {
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Company, can: { nest: true } }).canNest).toBe(true);
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Project, can: { nest: false } }).canNest).toBe(false);
    expect(readPhiSelectedGroupAbilities({ kind: PhiSiteGroupKind.Project, can: { nest: "yes" } }).canNest).toBe(false);
  });

  const member = (over: Record<string, unknown>) => ({
    userId: 5, displayName: "Ada", membershipFlags: 3, sourceProviderId: "@phis/shop",
    sourceConnectionKey: "local", via: null, editable: true, ...over,
  });

  it("decides a member row by Core's `editable` and the viewer's `manages`, never by its source", () => {
    // An Add-on group the Site administers: its provider stays the Add-on's, and the row is still written here.
    expect(readPhiGroupMemberRow(member({}), 7, true)).toMatchObject({ editable: true, manageable: true, membershipFlags: "3", viaName: null });
    expect(readPhiGroupMemberRow(member({}), 7, false)).toMatchObject({ editable: true, manageable: false });
    expect(readPhiGroupMemberRow(member({ sourceProviderId: "@phis/server/core", editable: false }), 7, true))
      .toMatchObject({ manageable: false });
    expect(readPhiGroupMemberRow(member({}), 7, true)).not.toHaveProperty("local");
    // `editable` is read strictly: an answer that does not say is no row.
    expect(readPhiGroupMemberRow(member({ editable: undefined }), 7, true)).toBeNull();
    expect(readPhiGroupMemberRow(member({ editable: 1 }), 7, true)).toBeNull();
    expect(readPhiGroupMemberRow(member({ via: { groupId: "x", name: "B" } }), 7, true)).toBeNull();
  });

  it("names each row of one person apart, and keeps the pair at the front of the identity", () => {
    const direct = readPhiGroupMemberRow(member({}), 7, true);
    const through = readPhiGroupMemberRow(member({
      sourceProviderId: "@phis/server/core", sourceConnectionKey: "nested", via: { groupId: 9, name: "Customers" }, editable: false,
    }), 7, true);
    expect(direct?.membershipKey).toBe("7:5:@phis/shop:local:");
    expect(through?.membershipKey).toBe("7:5:@phis/server/core:nested:9");
    expect(through).toMatchObject({ viaName: "Customers", manageable: false });
    expect(through).not.toHaveProperty("via");
    expect(through?.membershipKey.split(":", 2)).toEqual(["7", "5"]);
  });

  it("reads the member groups of a group as rows, and a malformed answer as none", () => {
    const edge = {
      groupId: 7, memberGroupId: 9, name: "Customers", key: "customers", providerId: "@phis/server/core",
      kind: PhiSiteGroupKind.Company, retired: false, level: PhiGroupMembershipFlags.Author, editable: true,
    };
    expect(readPhiGroupNestingRows({ memberGroups: [edge], memberOf: [] })).toEqual([{
      edgeKey: "7:9", groupId: "7", memberGroupId: "9", name: "Customers", key: "customers",
      providerId: "@phis/server/core", kind: String(PhiSiteGroupKind.Company), level: "3",
      retired: false, state: "active", editable: true,
    }]);
    expect(readPhiGroupNestingRows({ memberGroups: [{ ...edge, retired: true, editable: false }] })?.[0])
      .toMatchObject({ state: "retired", editable: false });
    expect(readPhiGroupNestingRows({ memberGroups: [{ ...edge, level: PhiGroupMembershipFlags.Manager }] })).toBeNull();
    expect(readPhiGroupNestingRows({ memberGroups: [{ ...edge, editable: "yes" }] })).toBeNull();
    expect(readPhiGroupNestingRows({})).toBeNull();
  });

  it("adds a member group as Core reads it: numbers, a level up to Editor, never Manager", () => {
    expect(shapePhiGroupNestingBody({ memberGroupId: "9", level: "7" }, 7)).toEqual({ groupId: 7, memberGroupId: 9, level: 7 });
    expect(shapePhiGroupNestingBody({ memberGroupId: "9", level: "15" }, 7)).toBeNull();
    expect(shapePhiGroupNestingBody({ memberGroupId: "9", level: "2" }, 7)).toBeNull();
    expect(shapePhiGroupNestingBody({ memberGroupId: "", level: "1" }, 7)).toBeNull();
    expect(shapePhiGroupNestingBody({ memberGroupId: "9", level: "1" }, null)).toBeNull();
  });
});

describe("creating a group", () => {
  it("states the kind as the number Core reads", () => {
    expect(shapePhiGroupCreateBody({ key: "support", name: "Support", kind: "1" }))
      .toEqual({ key: "support", name: "Support", kind: 1 });
    expect(shapePhiGroupCreateBody({ key: "support", name: "Support", kind: "4" })).toBeNull();
    expect(shapePhiGroupCreateBody({ key: "support", name: "Support" })).toBeNull();
    // The App creates Projects and nothing else, whatever the values say.
    expect(shapePhiGroupCreateBody({ key: "p", name: "P", kind: "1" }, PhiSiteGroupKind.Project))
      .toEqual({ key: "p", name: "P", kind: 3 });
  });
});

describe("a group Space edit, as Core's Space route takes it", () => {
  it("states a quota in bytes, an emptied one as the Site default, and the Profile by its key", () => {
    expect(shapePhiGroupSpaceBody("spaceQuotaMegabytes", 1.5)).toEqual({ quotaBytes: 1_572_864 });
    expect(shapePhiGroupSpaceBody("spaceQuotaMegabytes", null)).toEqual({ quotaBytes: null });
    expect(shapePhiGroupSpaceBody("spaceQuotaMegabytes", -1)).toBeNull();
    expect(shapePhiGroupSpaceBody("spaceStorageProfile", " s3 ")).toEqual({ storageProfile: "s3" });
    expect(shapePhiGroupSpaceBody("spaceStorageProfile", "")).toBeNull();
    expect(shapePhiGroupSpaceBody("threads", true)).toBeNull();
  });
});

describe("the Groups Provider", () => {
  const signal = new AbortController().signal;

  it("never writes a group's kind, which is fixed when the group is made", async () => {
    const fetch = vi.fn(async () => json({}));
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    for (const resourceKey of ["groups", "myGroups"]) {
      await expect(provider.mutate({
        kind: "field", resourceKey, rowIdentity: "7", fieldKey: "kind", originalValue: "1", proposedValue: "2", signal,
      } as never)).rejects.toMatchObject({ code: "mutation-not-supported" });
    }
    expect(fetch).not.toHaveBeenCalled();
    const kind = provider.resources.find((resource) => resource.resourceKey === "groups")
      ?.fields.find((field) => field.key === "kind");
    expect(kind && "mutable" in kind ? kind.mutable : undefined).toBeUndefined();
  });

  it("creates with the kind as a number", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ group: { id: 3 } });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    await provider.mutate({
      kind: "action", resourceKey: "groups", actionKey: "create", query: {}, signal,
      actionValue: { key: "accounting", name: "Accounting", kind: "1" },
    } as never);
    expect(fetch.mock.calls[0]![0]).toBe("/api/site/groups");
    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ key: "accounting", name: "Accounting", kind: 1 });
  });

  it("asks for no invitations of a group this viewer may not invite into, and joins one read of the group", async () => {
    const fetch = vi.fn(async (url: string) => {
      void url;
      return json({ group: { kind: PhiSiteGroupKind.Company, can: { invite: false } } });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const [rows, record] = await Promise.all([
      provider.query({ resourceKey: "invitations", query: { filters: { groupId: 5 } }, signal } as never),
      provider.readRecord!({ resourceKey: "group", rowIdentity: 5, signal } as never),
    ]);
    expect((rows as { rows: unknown[] }).rows).toEqual([]);
    expect(record.team).toBe(false);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/site/groups?groupId=5&page=1&pageSize=1"]);
  });

  it("lists a Company's invitations where Core lets this viewer invite", async () => {
    const fetch = vi.fn(async (url: string) => url.includes("/invitations")
      ? json({ invitations: [{ id: 2, email: "c@example.org", level: 1, state: "sent" }] })
      : json({ group: { kind: PhiSiteGroupKind.Company, can: { invite: true, add: false } } }));
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const result = await provider.query({ resourceKey: "invitations", query: { filters: { groupId: 5 } }, signal } as never);
    expect((result as { rows: unknown[] }).rows).toHaveLength(1);
  });

  it("refuses an invitation by Core's code, which the Controller says in the Page's words", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "too_many_invitations", message: "Too many." }, 429)));
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    await expect(provider.mutate({
      kind: "action", resourceKey: "invitations", actionKey: "invite", query: {}, signal,
      actionValue: { groupId: 3, values: { email: "a@example.org", level: "1" } },
    } as never)).rejects.toThrow("too_many_invitations");
  });

  it("withdraws an invitation by its group and id", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ id: 4, state: "revoked" });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    await provider.mutate({ kind: "action", resourceKey: "invitations", actionKey: "revoke", rowIdentity: "4", query: { filters: { groupId: 3 } }, signal } as never);
    expect(fetch.mock.calls[0]![0]).toBe("/api/site/groups/invitations?groupId=3&id=4");
    expect(fetch.mock.calls[0]![1]?.method).toBe("DELETE");
  });

  it("sizes and places a group's Space through Core's Space route, in bytes and by Profile key", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ space: { address: "group:7" } });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const edit = (fieldKey: string, proposedValue: unknown) => provider.mutate({
      kind: "field", resourceKey: "groups", rowIdentity: "7", fieldKey, originalValue: null, proposedValue, signal,
    } as never);
    expect(await edit("spaceQuotaMegabytes", 50)).toMatchObject({ status: "accepted", invalidation: "view" });
    await edit("spaceQuotaMegabytes", null);
    await edit("spaceStorageProfile", "s3");
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))])).toEqual([
      ["/api/site/media/spaces/group:7", "PATCH", { quotaBytes: 50 * 1_048_576 }],
      ["/api/site/media/spaces/group:7", "PATCH", { quotaBytes: null }],
      ["/api/site/media/spaces/group:7", "PATCH", { storageProfile: "s3" }],
    ]);
    // The App's own list carries no Space edit; it never reaches Core's Space route.
    await expect(provider.mutate({
      kind: "field", resourceKey: "myGroups", rowIdentity: "7", fieldKey: "spaceQuotaMegabytes", originalValue: null, proposedValue: 5, signal,
    } as never)).rejects.toMatchObject({ code: "mutation-not-supported" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("shows administration a group's Space in megabytes, and the App its bytes as before", async () => {
    const row = { id: 7, membershipFlags: null, kind: 3, retired: false, spaceUsedBytes: 3 * 1_048_576, spaceQuotaBytes: null };
    const fetch = vi.fn(async (url: string) => {
      void url;
      return json({ rows: [row], total: 1 });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const admin = await provider.query({ resourceKey: "groups", query: { page: 1, pageSize: 25 }, signal } as never);
    expect(admin.rows[0]).toMatchObject({ spaceUsedMegabytes: 3, spaceQuotaMegabytes: null });
    const mine = await provider.query({ resourceKey: "myGroups", query: { page: 1, pageSize: 25 }, signal } as never);
    expect(mine.rows[0]).not.toHaveProperty("spaceUsedMegabytes");
  });

  it("lists a group's members as one row per membership row, each with its own identity", async () => {
    const fetch = vi.fn(async (url: string) => {
      void url;
      return json({
        group: { id: 7, manages: true },
        members: [
          { userId: 5, membershipFlags: 1, sourceProviderId: "@phis/server/core", sourceConnectionKey: "local", via: null, editable: true },
          { userId: 5, membershipFlags: 3, sourceProviderId: "@phis/server/core", sourceConnectionKey: "nested", via: { groupId: 9, name: "Customers" }, editable: false },
        ],
        total: 2,
      });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const result = await provider.query({ resourceKey: "groupMembers", query: { page: 1, pageSize: 25, filters: { groupId: 7 } }, signal } as never);
    expect((result.rows as Record<string, unknown>[]).map((row) => [row.membershipKey, row.manageable, row.viaName])).toEqual([
      ["7:5:@phis/server/core:local:", true, null],
      ["7:5:@phis/server/core:nested:9", false, "Customers"],
    ]);
    fetch.mockImplementation(async () => json({ group: { manages: true }, members: [{ userId: 5, membershipFlags: 1 }], total: 1 }));
    await expect(provider.query({ resourceKey: "groupMembers", query: { page: 1, pageSize: 25, filters: { groupId: 7 } }, signal } as never))
      .rejects.toMatchObject({ code: "invalid-response" });
  });

  it("writes a membership by the pair at the front of a longer row identity", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({});
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    await provider.mutate({ kind: "action", resourceKey: "groupMembers", actionKey: "delete", rowIdentity: "7:5:@phis/shop:local:", query: {}, signal } as never);
    await provider.mutate({
      kind: "field", resourceKey: "groupMembers", rowIdentity: "7:5:@phis/server/core:local:", fieldKey: "membershipFlags",
      originalValue: "1", proposedValue: "3", signal,
    } as never);
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/site/groups?groupId=7&userId=5", "DELETE"],
      ["/api/site/groups?groupId=7&userId=5", "PUT"],
    ]);
  });

  it("lists, adds and removes member groups through Core's nesting route", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      if (url.startsWith("/api/site/groups/nesting?groupId=7") && !init?.method) {
        return json({ memberGroups: [{
          groupId: 7, memberGroupId: 9, name: "Customers", key: "customers", providerId: "@phis/server/core",
          kind: 2, retired: false, level: 1, editable: true,
        }], memberOf: [] });
      }
      return json(init?.method === "DELETE" ? { removed: true } : { edge: {} });
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const listed = await provider.query({ resourceKey: "memberGroups", query: { filters: { groupId: 7 } }, signal } as never);
    expect(listed).toMatchObject({ total: 1, rows: [{ edgeKey: "7:9", name: "Customers", level: "1", editable: true }] });
    expect(await provider.query({ resourceKey: "memberGroups", query: { filters: {} }, signal } as never)).toEqual({ rows: [], total: 0 });

    await provider.mutate({
      kind: "action", resourceKey: "memberGroups", actionKey: "nest", query: {}, signal,
      actionValue: { values: { memberGroupId: "9", level: "3" }, groupId: 7 },
    } as never);
    await provider.mutate({ kind: "action", resourceKey: "memberGroups", actionKey: "delete", rowIdentity: "7:9", query: {}, signal } as never);
    expect(fetch.mock.calls.slice(1).map(([url, init]) => [url, init?.method, init?.body ? JSON.parse(String(init.body)) : null])).toEqual([
      ["/api/site/groups/nesting", "PUT", { groupId: 7, memberGroupId: 9, level: 3 }],
      ["/api/site/groups/nesting?groupId=7&memberGroupId=9", "DELETE", null],
    ]);
    // Manager never leaves here.
    await expect(provider.mutate({
      kind: "action", resourceKey: "memberGroups", actionKey: "nest", query: {}, signal,
      actionValue: { values: { memberGroupId: "9", level: "15" }, groupId: 7 },
    } as never)).rejects.toMatchObject({ code: "invalid-action-value" });
  });

  it("hands a refused nesting to the Controller by Core's code, which the Page words", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "nesting_cycle", message: "That would close a circle." }, 409)));
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    const refusal = await provider.mutate({
      kind: "action", resourceKey: "memberGroups", actionKey: "nest", query: {}, signal,
      actionValue: { values: { memberGroupId: "9", level: "1" }, groupId: 7 },
    } as never).catch((error: unknown) => error);
    expect(readPhiGroupsControllerRefusal(refusal, { failed: "Not saved.", nesting_cycle: "A circle." })).toBe("A circle.");
  });

  it("leaves a group as the signed-in account", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      return url === "/api/auth/me" ? json({ user: { id: 42 } }) : json({});
    });
    vi.stubGlobal("fetch", fetch);
    const { PHI_GROUPS_TABLE_PROVIDER_REGISTRATION: provider } = await import("./table");
    await provider.mutate({ kind: "action", resourceKey: "myGroups", actionKey: "leave", rowIdentity: "7", query: {}, signal } as never);
    const leave = fetch.mock.calls.find(([, init]) => init?.method === "DELETE");
    expect(leave?.[0]).toBe("/api/site/groups?groupId=7&userId=42");
  });
});
