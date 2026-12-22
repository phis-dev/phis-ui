import { describe, expect, it } from "vitest";

import type { PhiGrantWords } from "../../ladder-grants";
import { readPhiGrantWordsParam } from "../../ladder-grants";
import { projectPhiUserManagementUserRow } from "./users-rows";

/* The Users Table's rows: the account type with the Core roles, and the levels as words. */

const words: PhiGrantWords = {
  levels: { member: "Member", author: "Author", editor: "Editor", manager: "Manager" },
  none: "None",
  granted: "Granted",
  notGranted: "Not granted",
  level: "Level",
  personal: "Personal",
  team: "Team %1 (%2)",
  roles: { admin: "Admin", maintainer: "Maintainer", builder: "Builder", author: "Author", publisher: "Publisher", supporter: "Supporter", accountant: "Accountant", staff: "Staff" },
  roleDescriptions: { admin: "a", maintainer: "m", builder: "b", author: "u", publisher: "p", supporter: "s", accountant: "Books and billing.", staff: "t" },
  errors: { failed: "Not saved." },
};

describe("a row of the Users Table", () => {
  it("shows the Staff type only for Staff without a Core role, else the roles alone", () => {
    expect(projectPhiUserManagementUserRow({ id: 9, accountType: "staff", effectiveRoleTags: ["staff"], levels: [] }, words).accountTags)
      .toEqual(["staff"]);
    expect(projectPhiUserManagementUserRow({ id: 10, accountType: "staff", effectiveRoleTags: ["admin", "staff"], levels: [] }, words).accountTags)
      .toEqual(["admin"]);
    expect(projectPhiUserManagementUserRow({ id: 11, accountType: "customer", effectiveRoleTags: [], levels: [] }, words).accountTags)
      .toEqual(["customer"]);
  });

  it("hands on the customer number Core answered, and null where the Site has no prefix", () => {
    expect(projectPhiUserManagementUserRow({ id: 9, customerNumber: "PHI-0000009", levels: [] }, words).customerNumber).toBe("PHI-0000009");
    expect(projectPhiUserManagementUserRow({ id: 9, customerNumber: null, levels: [] }, words).customerNumber).toBeNull();
  });

  it("lists the effective Core roles but Staff", () => {
    const row = projectPhiUserManagementUserRow({
      id: 10, accountType: "staff", effectiveRoleTags: ["accountant", "staff"], levels: [],
    }, words);
    expect(row.accountTags).toEqual(["accountant"]);
  });

  it("writes each level as the ladder's label and the level's word, in the order Core answered", () => {
    const row = projectPhiUserManagementUserRow({
      id: 10,
      accountType: "staff",
      effectiveRoleTags: ["accountant"],
      levels: [
        { ladder: "@phis/server/core:accounting", label: "Accounting", level: 15 },
        { ladder: "@phis/shop", label: "Shop", level: 7 },
      ],
    }, words);
    expect(row.levelTags).toEqual(["Accounting: Manager", "Shop: Editor"]);
    expect(row.levels).toHaveLength(2);
  });

  it("refuses an answer without levels or with a malformed one, and a Table without the words", () => {
    expect(() => projectPhiUserManagementUserRow({ id: 10, accountType: "staff" }, words)).toThrow(/levels are invalid/u);
    expect(() => projectPhiUserManagementUserRow({ id: 10, levels: [{ ladder: "@phis/shop", level: "7" }] }, words)).toThrow(/level entry/u);
    expect(() => readPhiGrantWordsParam({})).toThrow(/grant words/u);
    expect(readPhiGrantWordsParam({ words }).levels.manager).toBe("Manager");
  });
});
