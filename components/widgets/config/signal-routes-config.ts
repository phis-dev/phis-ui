import { isPhiRecord } from "../../../helpers/is-record";
import { readPhiSignalRouteSet, type PhiSignalRouteSet } from "../../../types/signals";
import { createPhiConfigReader } from "./strict-config-reader";

const SIGNAL_ROUTE_SIDES = ["emits", "listens"] as const;

/**
 * A config's `signalRoutes`, read strictly. `readPhiSignalRouteSet` answers `null` for no routes and for
 * a route nobody can read alike; here the second is a `PhiConfigError` naming the route, so one typo does
 * not quietly unwire the whole block.
 */
export function readPhiConfigSignalRoutes(config: Record<string, unknown>): PhiSignalRouteSet | null {
  const value = config.signalRoutes;
  const routes = readPhiSignalRouteSet(value);
  if (routes) {
    return routes;
  }

  const reader = createPhiConfigReader(config);
  if (value == null || value === "") {
    return null;
  }
  if (!isPhiRecord(value)) {
    return reader.fail("signalRoutes", "an object with emits and listens", value);
  }

  const routeKeys = new Set<string>();
  for (const side of SIGNAL_ROUTE_SIDES) {
    const list = value[side];
    if (list == null) continue;
    if (!Array.isArray(list)) {
      return reader.fail(`signalRoutes.${side}`, "a list of routes", list);
    }
    list.forEach((entry, index) => {
      const route = readPhiSignalRouteSet({ [side]: [entry] })?.[side]?.[0];
      if (!route) {
        reader.fail(`signalRoutes.${side}[${index}]`, "a complete signal route", entry);
      } else if (routeKeys.has(route.routeKey)) {
        reader.fail(`signalRoutes.${side}[${index}].routeKey`, "a key no other route has", route.routeKey);
      } else {
        routeKeys.add(route.routeKey);
      }
    });
  }
  return null;
}
