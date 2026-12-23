import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiBaseRole } from "@phis/contracts/access";
import { PhiGroupMembershipFlags } from "@phis/contracts/site-groups";

import type { PhiGrantWords } from "../../ladder-grants";
import {
  mutatePhiTeamAdministration,
  queryPhiTeamAdministration,
  readPhiJoinRequestRows,
  shapePhiJoinRequestDecision,
} from "./team-administration";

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
  roleDescriptions: { admin: "a", maintainer: "m", builder: "b", author: "u", publisher: "p", supporter: "s", accountant: "Books and billing.", staff: "t" },
  errors: {
    failed: "The change was not saved.", self: "Not on yourself.", not_a_team: "Only a Team.",
    role_required: "The Team needs the role first.",
  },
};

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

describe("join requests", () => {
  it("reads them as rows and decides them as Core takes a decision", () => {
    expect(readPhiJoinRequestRows({ requests: [{
      id: 5, groupId: 7, groupName: "Support", userId: 9, displayName: null, email: "c@example.org",
      level: 7, invitedByUserId: 2, requestedAt: "2026-12-08T10:00:00Z",
    }] })).toEqual([{
      id: "5", groupId: "7", groupName: "Support", person: "c@example.org", email: "c@example.org",
      level: "7", requestedAt: "2026-12-08T10:00:00Z",
    }]);
    expect(shapePhiJoinRequestDecision("approve")).toEqual({ decision: "approve" });
    expect(shapePhiJoinRequestDecision("decline")).toEqual({ decision: "decline" });
    expect(shapePhiJoinRequestDecision("delete")).toBeNull();
  });
});

describe("the grants Provider's Groups administration resources", () => {
  const signal = new AbortController().signal;

  it("reads a group of another kind as carrying no access, and writes a Team's whole grants", async () => {
    const ladders = { ladders: [{ ladder: "@phis/shop", label: "@phis/shop", sourceLocale: "en", duties: [], grantableLevelMax: 15 }] };
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/site/groups?groupId=8")) return json({ group: { kind: 3 } });
      if (url.startsWith("/api/site/groups?groupId=")) return json({ group: { kind: 1 } });
      if (url.startsWith("/api/site/grants/teams") && init?.method === "PUT") return json({ team: JSON.parse(String(init.body)) });
      if (url.startsWith("/api/site/grants/teams")) return json({ team });
      if (url.startsWith("/api/site/grants")) return json(ladders);
      return json({}, 404);
    });
    vi.stubGlobal("fetch", fetch);
    const params = { words };
    const company = await queryPhiTeamAdministration({ resourceKey: "teamAccess", query: { filters: { groupId: 8 } }, params, locale: "en", timeZone: "UTC", signal });
    expect(company?.rows).toEqual([]);
    // A group of another kind is not asked about what it carries.
    expect(fetch.mock.calls.some(([url]) => url.startsWith("/api/site/grants/teams"))).toBe(false);
    const access = await queryPhiTeamAdministration({ resourceKey: "teamAccess", query: { filters: { groupId: 7 } }, params, locale: "en", timeZone: "UTC", signal });
    const accountant = access!.rows.find((row) => (row as Record<string, unknown>).rowKey === "7|role:accountant");
    expect((accountant as Record<string, unknown> | undefined)?.value).toBe("on");

    await mutatePhiTeamAdministration({
      kind: "field", resourceKey: "teamAccess", rowIdentity: "7|level:@phis/shop", fieldKey: "value",
      originalValue: "7", proposedValue: "3", params, signal,
    } as never);
    const put = fetch.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      ...team,
      ladders: [{ ladder: "@phis/shop", maxLevel: 3, duties: [] }],
    });
  });

  it("surfaces a refused Team grant in the Page's words", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/site/grants/teams") && init?.method === "PUT") return json({ error: "self" }, 403);
      return json({ team });
    }));
    await expect(mutatePhiTeamAdministration({
      kind: "field", resourceKey: "teamAccess", rowIdentity: "7|role:supporter", fieldKey: "value",
      originalValue: "off", proposedValue: "on", params: { words }, signal,
    } as never)).rejects.toThrow("Not on yourself.");
  });

  it("surfaces Core's refusal of a Core ladder for a Team without its Area role", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/site/grants/teams") && init?.method === "PUT") {
        return json({ error: "role_required", ladder: "@phis/server/core:accounting" }, 409);
      }
      return json({ team });
    }));
    await expect(mutatePhiTeamAdministration({
      kind: "field", resourceKey: "teamAccess", rowIdentity: "7|level:@phis/server/core:accounting", fieldKey: "value",
      originalValue: "0", proposedValue: "7", params: { words }, signal,
    } as never)).rejects.toThrow("The Team needs the role first.");
  });

  it("decides a join request with its decision", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ id: 5, state: "approved" });
    });
    vi.stubGlobal("fetch", fetch);
    await mutatePhiTeamAdministration({ kind: "action", resourceKey: "joinRequests", actionKey: "approve", rowIdentity: "5", query: {}, signal } as never);
    expect(fetch.mock.calls[0]![0]).toBe("/api/site/groups/requests?id=5");
    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ decision: "approve" });
  });
});

describe("two quick changes of one Team's access", () => {
  it("write one after the other, so the second keeps what the first changed", async () => {
    let stored = team;
    const ladders = { ladders: [] };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/site/grants/teams") && init?.method === "PUT") {
        stored = JSON.parse(String(init.body));
        return json({ team: stored });
      }
      if (url.startsWith("/api/site/grants/teams")) return json({ team: stored });
      return json(ladders);
    }));
    const change = (rowKey: string, value: string) => mutatePhiTeamAdministration({
      resourceKey: "teamAccess", kind: "field", fieldKey: "value", rowIdentity: `7|${rowKey}`, originalValue: null,
      proposedValue: value, params: { words }, signal: new AbortController().signal,
    });
    await Promise.all([change("role:accountant", "off"), change("role:supporter", "on")]);
    expect(stored.coreRoleFlags).toBe(PhiBaseRole.Supporter);
  });
});
