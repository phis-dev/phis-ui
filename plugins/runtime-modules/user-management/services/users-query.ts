import {
  buildPhiTablePageParams,
  readPhiTableStringFilter,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import type { PhiTableQuery } from "../../../../types/table-widget";

/**
 * The users route's query for one Table page: the page, the search, the filters and the sort. Apart from
 * the Provider so what the Table asks the Core can be read without a request.
 *
 * `ladder` narrows the list to the people who stand on an Add-on's ladder -- their own grant or a Team's,
 * and the Admin always -- and `minLevel` to those at that level or above (phis-server `?ladder=&minLevel=`).
 * A level without a ladder means nothing and is not sent.
 */
export function buildPhiUserManagementUsersQueryParams(query: PhiTableQuery) {
  const params = buildPhiTablePageParams(query, 20);
  const search = query.search?.trim() ?? "";
  const accountType = readPhiTableStringFilter(query, "accountType");
  const enabled = readPhiTableStringFilter(query, "enabled");
  if (search) params.set("search", search);
  if (accountType) params.set("accountType", accountType);
  if (enabled) params.set("enabled", enabled);
  const ladder = readPhiTableStringFilter(query, "ladder");
  const minLevel = readPhiTableStringFilter(query, "minLevel");
  if (ladder) {
    params.set("ladder", ladder);
    if (minLevel && ["1", "3", "7", "15"].includes(minLevel)) params.set("minLevel", minLevel);
  }
  const primarySort = query.sorts?.[0];
  if (primarySort) {
    params.set("sortKey", primarySort.key);
    params.set("sortOrder", primarySort.direction === "descending" ? "descend" : "ascend");
  }
  return params;
}
