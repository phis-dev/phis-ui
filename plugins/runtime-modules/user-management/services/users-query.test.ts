import { describe, expect, it } from "vitest";

import { buildPhiUserManagementUsersQueryParams } from "./users-query";

describe("the users route's query", () => {
  it("sends the page, the search, the filters it knows and the sort", () => {
    const params = buildPhiUserManagementUsersQueryParams({
      page: 2,
      pageSize: 50,
      search: " ada ",
      filters: { accountType: "staff", enabled: "enabled" },
      sorts: [{ key: "name", direction: "descending" }],
    });
    expect(Object.fromEntries(params)).toEqual({
      page: "2",
      pageSize: "50",
      search: "ada",
      accountType: "staff",
      enabled: "enabled",
      sortKey: "name",
      sortOrder: "descend",
    });
  });

  it("asks for no Add-on: the role filter left with the Add-on roles", () => {
    const params = buildPhiUserManagementUsersQueryParams({ filters: { addonRole: "@acme/market" } });
    expect(params.has("addonId")).toBe(false);
    expect(params.has("addonRole")).toBe(false);
  });
});
