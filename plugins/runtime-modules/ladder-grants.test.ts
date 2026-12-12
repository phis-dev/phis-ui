import { describe, expect, it } from "vitest";

import { PhiBaseRole } from "@phis/contracts/access";
import type { PhiTeamGrants, PhiUserStanding } from "@phis/contracts/levels";

import { readPhiGrantLadders, readPhiGrantRefusal, readPhiGrantWords, type PhiGrantLadder, type PhiGrantWords } from "./ladder-grants";
import {
  projectPhiLadderHolderRows,
  projectPhiUserAccessRows,
  readPhiUserAccessRowUserId,
  shapePhiGrantFormValues,
  shapePhiPersonalGrantChange,
} from "./ladder-grants-person";
import { applyPhiTeamAccessChange, projectPhiTeamAccessRows } from "./ladder-grants-team";

const WORDS: PhiGrantWords = readPhiGrantWords({
  levels: { member: "Member", author: "Author", editor: "Editor", manager: "Manager" },
  none: "None",
  granted: "Granted",
  notGranted: "Not granted",
  level: "Level",
  personal: "Personal",
  team: "Team %1 (%2)",
  roles: {
    admin: "Admin", maintainer: "Maintainer", builder: "Builder", author: "Author",
    publisher: "Publisher", supporter: "Supporter", accountant: "Accountant", staff: "Staff",
  },
  roleDescriptions: { admin: "a", maintainer: "m", builder: "b", author: "u", publisher: "p", supporter: "s", accountant: "Books and billing.", staff: "t" },
  errors: { failed: "Not saved.", self: "Not yourself." },
});

const SHOP = "@phis/shop";
const LICENSES = "@phis/licenses";

/** `GET /api/site/grants` as Core answers it for one viewer: what they may grant per ladder. */
function laddersFor(viewer: "admin" | "shopManager" | "maintainer"): PhiGrantLadder[] {
  return readPhiGrantLadders({
    ladders: [
      {
        ladder: SHOP,
        label: SHOP,
        levels: 15,
        levelDescriptions: { member: "Can read.", author: "Can add.", editor: "Can change.", manager: "Can manage." },
        sourceLocale: "en",
        duties: [{ bit: 0, label: "Invoicing", description: "Sell on account." }],
        grantableLevelMax: viewer === "admin" ? 15 : viewer === "shopManager" ? 7 : 0,
      },
      // Member, Editor and Manager: no Author.
      { ladder: LICENSES, label: LICENSES, levels: 1 | 4 | 8, levelDescriptions: { member: "Can read.", editor: "Can change.", manager: "Can manage." }, sourceLocale: "en", duties: [], grantableLevelMax: viewer === "admin" ? 15 : 0 },
    ],
  });
}

/** A Supporter through Team Support, Editor on the shop of their own with Invoicing, Author there through the Team. */
const STANDING: PhiUserStanding = {
  userId: 7,
  coreRoles: {
    flags: PhiBaseRole.Supporter | PhiBaseRole.Staff,
    origins: [
      { origin: { kind: "personal" }, flags: PhiBaseRole.Staff },
      { origin: { kind: "team", groupId: 3, groupName: "Support", teamLevel: 7 }, flags: PhiBaseRole.Supporter },
    ],
  },
  ladders: [{
    ladder: SHOP,
    level: 7,
    duties: 1,
    inactiveReason: null,
    origins: [
      { origin: { kind: "personal" }, level: 7, duties: 1 },
      { origin: { kind: "team", groupId: 3, groupName: "Support", teamLevel: 7 }, level: 3, duties: 0 },
    ],
  }],
};

const rowsFor = (viewer: "admin" | "shopManager" | "maintainer", standing = STANDING, self = false) =>
  projectPhiUserAccessRows({ standing, ladders: laddersFor(viewer), words: WORDS, self, inactiveHints: HINTS });

const byKey = <T extends { key: string }>(rows: readonly T[], key: string): T => rows.find((row) => row.key === key)!;

describe("one person's access", () => {
  it("lists Core roles with their origins, never editable here", () => {
    const rows = rowsFor("admin");
    const supporter = byKey(rows, "7/role:supporter");
    expect(supporter).toMatchObject({ kind: "role", personal: "off", effective: "on", origins: "Team Support (Editor)", editable: false });
    expect(byKey(rows, "7/role:staff")).toMatchObject({ personal: "on", origins: "Personal" });
    expect(rows.some((row) => row.key === "7/role:admin")).toBe(false);
  });

  it("reads each ladder with Core's label for it, and leaves out one without", () => {
    const read = readPhiGrantLadders({ ladders: [
      { ladder: "@phis/server/core:accounting", label: "Buchhaltung", levels: 1 | 8, levelDescriptions: { member: "Can read.", manager: "Can manage." }, sourceLocale: null, duties: [], grantableLevelMax: 15 },
      { ladder: SHOP, levels: 15, sourceLocale: "en", duties: [], grantableLevelMax: 15 },
    ] });
    expect(read.map((ladder) => [ladder.ladder, ladder.label, ladder.levels])).toEqual([["@phis/server/core:accounting", "Buchhaltung", 9]]);
  });

  it("leaves out a ladder without the levels it offers, or with levels that are none", () => {
    const read = readPhiGrantLadders({ ladders: [
      { ladder: SHOP, label: "Shop", sourceLocale: "en", duties: [], grantableLevelMax: 15 },
      { ladder: LICENSES, label: "Licenses", levels: 8, sourceLocale: "en", duties: [], grantableLevelMax: 15 },
    ] });
    expect(read).toEqual([]);
  });

  it("leaves out a ladder whose level descriptions are not exactly its offered levels", () => {
    const ladder = (levelDescriptions: unknown) => ({ ladder: LICENSES, label: "Licenses", levels: 1 | 8, levelDescriptions, sourceLocale: "en", duties: [], grantableLevelMax: 15 });
    const read = (levelDescriptions: unknown) => readPhiGrantLadders({ ladders: [ladder(levelDescriptions)] });
    expect(read({ member: "Can read.", manager: "Can manage." })).toHaveLength(1);
    expect(read(undefined)).toEqual([]);
    expect(read({ member: "Can read." })).toEqual([]);
    expect(read({ member: "Can read.", manager: " " })).toEqual([]);
    expect(read({ member: "Can read.", editor: "Can change.", manager: "Can manage." })).toEqual([]);
  });

  it("fills the level row's description with each offered level's, a Team's only up to Editor", () => {
    const person = rowsFor("admin");
    expect(byKey(person, `7/level:${SHOP}`).description).toBe("Member: Can read. Author: Can add. Editor: Can change. Manager: Can manage.");
    expect(byKey(person, `7/level:${LICENSES}`).description).toBe("Member: Can read. Editor: Can change. Manager: Can manage.");
    const team = projectPhiTeamAccessRows({ team: { groupId: 3, coreRoleFlags: 0, ladders: [] }, ladders: laddersFor("admin"), words: WORDS });
    expect(byKey(team, `level:${SHOP}`).description).toBe("Member: Can read. Author: Can add. Editor: Can change.");
    expect(byKey(team, `level:${LICENSES}`).description).toBe("Member: Can read. Editor: Can change.");
  });

  it("names each row's ladder by its label, a Core role by none", () => {
    const rows = rowsFor("admin");
    expect(byKey(rows, `7/level:${SHOP}`).ladderLabel).toBe(SHOP);
    expect(byKey(rows, `7/duty:${SHOP}:0`).ladderLabel).toBe(SHOP);
    expect(byKey(rows, "7/role:staff").ladderLabel).toBeNull();
  });

  it("shows each ladder's level and duties with where they come from", () => {
    const rows = rowsFor("admin");
    expect(byKey(rows, `7/level:${SHOP}`)).toMatchObject({
      personal: "7", effective: "7", origins: "Personal: Editor · Team Support (Editor): Author",
    });
    expect(byKey(rows, `7/duty:${SHOP}:0`)).toMatchObject({
      subject: "Invoicing", description: "Sell on account.", personal: "on", effective: "on", origins: "Personal",
    });
    // A ladder the person holds nothing on is listed, so a first grant can be made.
    expect(byKey(rows, `7/level:${LICENSES}`)).toMatchObject({ personal: "0", effective: "0", origins: "" });
  });

  it("lets the Admin change every ladder, up to Manager", () => {
    const rows = rowsFor("admin");
    expect(byKey(rows, `7/level:${LICENSES}`).editable).toBe(true);
    expect(byKey(rows, `7/level:${SHOP}`).personalOptions.map((option) => option.value)).toEqual(["0", "1", "3", "7", "15"]);
    // Only the levels a ladder offers: Licenses has no Author.
    expect(byKey(rows, `7/level:${LICENSES}`).personalOptions.map((option) => option.value)).toEqual(["0", "1", "7", "15"]);
  });

  it("lets an Add-on's Manager change their own ladder only, up to Editor", () => {
    const rows = rowsFor("shopManager");
    expect(byKey(rows, `7/level:${SHOP}`)).toMatchObject({ editable: true });
    expect(byKey(rows, `7/level:${SHOP}`).personalOptions.map((option) => option.value)).toEqual(["0", "1", "3", "7"]);
    expect(byKey(rows, `7/duty:${SHOP}:0`).editable).toBe(true);
    expect(byKey(rows, `7/level:${LICENSES}`)).toMatchObject({ editable: false, personalOptions: [] });
  });

  it("keeps a Manager's own grant the Admin's", () => {
    const manager: PhiUserStanding = {
      ...STANDING,
      ladders: [{ ladder: SHOP, level: 15, duties: 0, inactiveReason: null, origins: [{ origin: { kind: "personal" }, level: 15, duties: 0 }] }],
    };
    expect(byKey(rowsFor("shopManager", manager), `7/level:${SHOP}`).editable).toBe(false);
    expect(byKey(rowsFor("admin", manager), `7/level:${SHOP}`).editable).toBe(true);
    // A Manager holds every duty.
    expect(byKey(rowsFor("admin", manager), `7/duty:${SHOP}:0`).effective).toBe("on");
  });

  it("gives a Maintainer, who manages no ladder, nothing to change", () => {
    expect(rowsFor("maintainer").filter((row) => row.editable)).toEqual([]);
  });

  it("offers nobody a change of their own access", () => {
    expect(rowsFor("admin", STANDING, true).filter((row) => row.editable)).toEqual([]);
  });

  it("offers a duty only beside a level of the person's own", () => {
    const teamOnly: PhiUserStanding = { ...STANDING, ladders: [{ ...STANDING.ladders[0]!, origins: [STANDING.ladders[0]!.origins[1]!] }] };
    expect(byKey(rowsFor("admin", teamOnly), `7/duty:${SHOP}:0`).editable).toBe(false);
  });

  it("shows an Admin holding every level and duty", () => {
    const admin: PhiUserStanding = { userId: 1, coreRoles: { flags: PhiBaseRole.Admin, origins: [] }, ladders: [] };
    const rows = projectPhiUserAccessRows({ standing: admin, ladders: laddersFor("admin"), words: WORDS, self: false, inactiveHints: HINTS });
    expect(byKey(rows, `1/level:${SHOP}`).effective).toBe("15");
    expect(byKey(rows, `1/duty:${SHOP}:0`).effective).toBe("on");
  });

  it("tags a level that does not count with Core's reason and keeps the heldOnly view to what the person holds", () => {
    const reduced: PhiUserStanding = { ...STANDING, ladders: [{ ...STANDING.ladders[0]!, inactiveReason: "level" }] };
    const rows = projectPhiUserAccessRows({
      standing: reduced, ladders: laddersFor("admin"), words: WORDS, self: true, heldOnly: true, inactiveHints: HINTS,
    });
    expect(byKey(rows, `7/level:${SHOP}`)).toMatchObject({ levelState: "reduced", inactiveHint: HINTS.level, editable: false });
    expect(byKey(rows, `7/duty:${SHOP}:0`)).toMatchObject({ levelState: "", inactiveHint: "" });
    // A ladder the person holds nothing on is not listed in the own-roles view.
    expect(rows.some((row) => row.ladder === LICENSES)).toBe(false);
    expect(rowsFor("admin").some((row) => row.ladder === LICENSES)).toBe(true);
    const staff: PhiUserStanding = { ...STANDING, ladders: [{ ...STANDING.ladders[0]!, inactiveReason: "staff" }] };
    expect(byKey(projectPhiUserAccessRows({ standing: staff, ladders: laddersFor("admin"), words: WORDS, self: true, inactiveHints: HINTS }), `7/level:${SHOP}`).levelState).toBe("inactive");
  });

  it("narrows to one ladder without the Core roles for the Add-on page", () => {
    const rows = projectPhiUserAccessRows({ standing: STANDING, ladders: laddersFor("admin"), words: WORDS, self: false, ladderFilter: SHOP, inactiveHints: HINTS });
    expect(rows.map((row) => row.key)).toEqual([`7/level:${SHOP}`, `7/duty:${SHOP}:0`]);
    expect(readPhiUserAccessRowUserId(rows[0]!.key)).toBe(7);
  });
});

describe("a changed own grant", () => {
  const rows = rowsFor("admin");

  it("takes the grant back for no level, and sends nothing where there was none", () => {
    expect(shapePhiPersonalGrantChange(byKey(rows, `7/level:${SHOP}`), "0")).toEqual({ method: "DELETE", body: { userId: 7, ladder: SHOP } });
    expect(shapePhiPersonalGrantChange(byKey(rows, `7/level:${LICENSES}`), "0")).toBeNull();
  });

  it("sets a level beside the duties the person holds of their own", () => {
    expect(shapePhiPersonalGrantChange(byKey(rows, `7/level:${SHOP}`), "3")).toEqual({
      method: "PUT", body: { userId: 7, grant: { ladder: SHOP, level: 3, duties: 1 } },
    });
  });

  it("switches one duty beside the person's level", () => {
    expect(shapePhiPersonalGrantChange(byKey(rows, `7/duty:${SHOP}:0`), "off")).toEqual({
      method: "PUT", body: { userId: 7, grant: { ladder: SHOP, level: 7, duties: 0 } },
    });
  });

  it("refuses what is no level, and changes no role", () => {
    expect(shapePhiPersonalGrantChange(byKey(rows, `7/level:${SHOP}`), "5")).toBeNull();
    expect(shapePhiPersonalGrantChange(byKey(rows, "7/role:staff"), "off")).toBeNull();
  });

  it("reads the grant Form's values into numbers", () => {
    expect(shapePhiGrantFormValues({ ladder: SHOP, userId: "12", level: "7", duties: 1 })).toEqual({
      method: "PUT", body: { userId: 12, grant: { ladder: SHOP, level: 7, duties: 1 } },
    });
    expect(shapePhiGrantFormValues({ ladder: SHOP, userId: "12", level: "7" })?.body).toMatchObject({ grant: { duties: 0 } });
    expect(shapePhiGrantFormValues({ ladder: SHOP, userId: "x", level: "7" })).toBeNull();
    expect(shapePhiGrantFormValues({ ladder: "", userId: "12", level: "7" })).toBeNull();
  });

  it("says a refusal in the reader's words", () => {
    expect(readPhiGrantRefusal({ error: "self" }, WORDS)).toBe("Not yourself.");
    expect(readPhiGrantRefusal({ error: "something_else" }, WORDS)).toBe("Not saved.");
  });
});

const HINTS = { role: "The role this level needs is missing.", level: "No longer offered.", staff: "Not staff." };
const HINT = HINTS.role;

describe("everybody on one ladder", () => {
  const payload = {
    ladder: SHOP,
    holders: [
      { userId: 7, displayName: "Ada", level: 7, duties: 1, origins: [{ origin: { kind: "personal" }, level: 7, duties: 1 }] },
      { userId: 8, displayName: "Bo", level: 3, duties: 0, origins: [{ origin: { kind: "team", groupId: 3, groupName: "Support", teamLevel: 3 }, level: 3, duties: 0 }] },
      { userId: 9, displayName: "Cy", level: 15, duties: 0, origins: [{ origin: { kind: "personal" }, level: 15, duties: 0 }] },
    ],
  };
  const holders = (viewer: "admin" | "shopManager" | "maintainer", viewerUserId: number | null = 1) =>
    projectPhiLadderHolderRows({ payload, ladder: laddersFor(viewer)[0]!, words: WORDS, viewerUserId, inactiveHints: HINTS });

  it("names duties by the ladder's words and a Manager with all of them", () => {
    expect(holders("admin").map((row) => [row.displayName, row.level, row.duties])).toEqual([
      ["Ada", "7", ["Invoicing"]], ["Bo", "3", []], ["Cy", "15", ["Invoicing"]],
    ]);
  });

  it("lets a ladder's Manager take back own grants below Manager, never a Team's or their own", () => {
    expect(holders("shopManager").map((row) => row.removable)).toEqual([true, false, false]);
    expect(holders("shopManager", 7).map((row) => row.removable)).toEqual([false, false, false]);
    expect(holders("admin").map((row) => row.removable)).toEqual([true, false, true]);
    expect(holders("maintainer").map((row) => row.removable)).toEqual([false, false, false]);
  });

  const holder = { userId: 7, displayName: "Ada", level: 7, duties: 0, origins: [{ origin: { kind: "personal" }, level: 7, duties: 0 }] };
  const project = (entry: Record<string, unknown>) => projectPhiLadderHolderRows({
    payload: { ladder: SHOP, holders: [entry] }, ladder: laddersFor("admin")[0]!, words: WORDS, viewerUserId: 1, inactiveHints: HINTS,
  });

  it("marks a level Core calls inactive, with its tag state and the hint of its reason, and a level that counts with neither", () => {
    expect(project({ ...holder, inactive: true, inactiveReason: "role" })[0])
      .toMatchObject({ inactive: true, inactiveReason: "role", levelState: "inactive", inactiveHint: HINT });
    expect(project({ ...holder, inactive: true, inactiveReason: "staff" })[0])
      .toMatchObject({ inactive: true, inactiveReason: "staff", levelState: "inactive", inactiveHint: HINTS.staff });
    // A level no longer offered still counts, as the lower level Core answers: reduced, not inactive.
    expect(project({ ...holder, level: 1, inactive: true, inactiveReason: "level" })[0])
      .toMatchObject({ level: "1", inactive: true, inactiveReason: "level", levelState: "reduced", inactiveHint: HINTS.level });
    expect(project({ ...holder, inactive: false, inactiveReason: null })[0]).toMatchObject({ inactiveReason: null, levelState: "" });
    expect(project({ ...holder, inactive: false })[0]).toMatchObject({ inactive: false, levelState: "", inactiveHint: "" });
    // Absent is a level that counts.
    expect(project(holder)[0]).toMatchObject({ inactive: false, levelState: "", inactiveHint: "" });
  });

  it("refuses an inactive that is not true or false rather than showing the level as counting", () => {
    expect(() => project({ ...holder, inactive: "yes" })).toThrow(/#7.*inactive/u);
    expect(() => project({ ...holder, inactive: null })).toThrow(/inactive/u);
    expect(() => project({ ...holder, inactive: 1 })).toThrow(/inactive/u);
    expect(() => project({ ...holder, inactive: true })).toThrow(/#7.*inactiveReason/u);
    expect(() => project({ ...holder, inactive: true, inactiveReason: "other" })).toThrow(/inactiveReason/u);
  });
});

describe("what a Team carries", () => {
  const team: PhiTeamGrants = {
    groupId: 3,
    coreRoleFlags: PhiBaseRole.Supporter,
    ladders: [{ ladder: SHOP, maxLevel: 7, duties: [{ duty: 0, minTeamLevel: 7 }] }],
  };

  it("gives a role row its description", () => {
    const rows = projectPhiTeamAccessRows({ team, ladders: laddersFor("admin"), words: WORDS });
    expect(rows.find((row) => row.key === "role:accountant")?.description).toBe("Books and billing.");
  });

  it("offers Core roles to the Admin alone, never Admin, Maintainer or Staff", () => {
    const admin = projectPhiTeamAccessRows({ team, ladders: laddersFor("admin"), words: WORDS });
    const roles = admin.filter((row) => row.kind === "role");
    expect(roles.map((row) => row.key)).not.toContain("role:admin");
    expect(roles.map((row) => row.key)).not.toContain("role:maintainer");
    // Every member of a Team is Staff already: a Team carrying it would say nothing, and Core refuses it.
    expect(roles.map((row) => row.key)).not.toContain("role:staff");
    expect(applyPhiTeamAccessChange(team, "role:staff", "on")).toBeNull();
    expect(roles.every((row) => row.editable)).toBe(true);
    const manager = projectPhiTeamAccessRows({ team, ladders: laddersFor("shopManager"), words: WORDS });
    expect(manager.filter((row) => row.kind === "role" && row.editable)).toEqual([]);
  });

  it("caps a Team's level at Editor and lets an Add-on's Manager set their own ladder only", () => {
    const manager = projectPhiTeamAccessRows({ team, ladders: laddersFor("shopManager"), words: WORDS });
    expect(byKey(manager, `level:${SHOP}`)).toMatchObject({ value: "7", editable: true });
    expect(byKey(manager, `level:${SHOP}`).valueOptions.map((option) => option.value)).toEqual(["0", "1", "3", "7"]);
    expect(byKey(manager, `duty:${SHOP}:0`)).toMatchObject({ value: "7", editable: true });
    expect(byKey(manager, `level:${LICENSES}`).editable).toBe(false);
    const maintainer = projectPhiTeamAccessRows({ team, ladders: laddersFor("maintainer"), words: WORDS });
    expect(maintainer.filter((row) => row.editable)).toEqual([]);
  });

  it("offers a Team only the levels its ladder offers, and every Team level for a duty", () => {
    const admin = projectPhiTeamAccessRows({ team, ladders: laddersFor("admin"), words: WORDS });
    expect(byKey(admin, `level:${LICENSES}`).valueOptions.map((option) => option.value)).toEqual(["0", "1", "7"]);
    const withDuty = readPhiGrantLadders({ ladders: [{
      ladder: LICENSES, label: LICENSES, levels: 1 | 8, levelDescriptions: { member: "Can read.", manager: "Can manage." }, sourceLocale: "en", grantableLevelMax: 15,
      duties: [{ bit: 0, label: "Block", description: "" }],
    }] });
    const rows = projectPhiTeamAccessRows({ team: { ...team, ladders: [{ ladder: LICENSES, maxLevel: 1, duties: [] }] }, ladders: withDuty, words: WORDS });
    expect(byKey(rows, `level:${LICENSES}`).valueOptions.map((option) => option.value)).toEqual(["0", "1"]);
    expect(byKey(rows, `duty:${LICENSES}:0`).valueOptions.map((option) => option.value)).toEqual(["0", "1", "3", "7", "15"]);
  });

  it("changes one cell of the whole object Core replaces", () => {
    expect(applyPhiTeamAccessChange(team, "role:accountant", "on")?.coreRoleFlags).toBe(PhiBaseRole.Supporter | PhiBaseRole.Accountant);
    expect(applyPhiTeamAccessChange(team, "role:admin", "on")).toBeNull();
    expect(applyPhiTeamAccessChange(team, `level:${SHOP}`, "15")).toBeNull();
    expect(applyPhiTeamAccessChange(team, `level:${SHOP}`, "0")?.ladders).toEqual([]);
    expect(applyPhiTeamAccessChange(team, `level:${LICENSES}`, "1")?.ladders).toContainEqual({ ladder: LICENSES, maxLevel: 1, duties: [] });
    expect(applyPhiTeamAccessChange(team, `duty:${SHOP}:0`, "0")?.ladders[0]?.duties).toEqual([]);
    expect(applyPhiTeamAccessChange(team, `duty:${LICENSES}:0`, "1")).toBeNull();
  });
});
