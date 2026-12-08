import {
  buildPhiTablePageParams,
  readPhiTableStringFilter,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import type { PhiTableQuery } from "../../../../types/table-widget";

/**
 * The users route's query for one Table page: the page, the search, the filters and the sort. Apart from
 * the Provider so what the Table asks the Core can be read without a request.
 *
 * No Add-on filter: the Add-on roles it filtered by are gone with 0.12; who holds which level or duty of an
 * Add-on's ladder is the grant administration's to show.
 */
export function buildPhiUserManagementUsersQueryParams(query: PhiTableQuery) {
  const params = buildPhiTablePageParams(query, 20);
  const search = query.search?.trim() ?? "";
  const accountType = readPhiTableStringFilter(query, "accountType");
  const enabled = readPhiTableStringFilter(query, "enabled");
  if (search) params.set("search", search);
  if (accountType) params.set("accountType", accountType);
  if (enabled) params.set("enabled", enabled);
  const primarySort = query.sorts?.[0];
  if (primarySort) {
    params.set("sortKey", primarySort.key);
    params.set("sortOrder", primarySort.direction === "descending" ? "descend" : "ascend");
  }
  return params;
}
