"use client";

import { useMemo, type ReactNode } from "react";

import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import type { PhiSignalRouteSet } from "../../../../types/signals";
import type { PhiTableProviderQueryRequest } from "../../../../types/table-widget";
import {
  PhiTableProviderClient,
  type PhiTableProviderRegistration,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import { getPhiDeveloperSelectedSignalRoutes } from "../signal-route-selection";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../../../../plugins/runtime-modules/builder/data-providers";

function resolveSignalRouteRows(routes: PhiSignalRouteSet | null | undefined) {
  return [
    ...(routes?.emits ?? []).map((route) => ({ direction: "emit", ...route })),
    ...(routes?.listens ?? []).map((route) => ({ direction: "listen", ...route })),
  ];
}

function filterSignalRouteRows(
  rows: ReturnType<typeof resolveSignalRouteRows>,
  query: PhiTableProviderQueryRequest["query"],
) {
  const direction = query.filters?.direction;
  const directionRows = direction === "emit" || direction === "listen"
    ? rows.filter((row) => row.direction === direction)
    : rows;
  const normalized = query.search?.trim().toLowerCase();
  if (!normalized) return directionRows;
  return directionRows.filter((row) => [
    row.direction,
    row.routeKey,
    row.capabilityId,
    row.channel,
    row.action,
    row.valueType,
    row.receiver,
  ].some((value) => String(value ?? "").toLowerCase().includes(normalized)));
}

export function PhiBuilderSignalRoutesTableProviderClient({ children }: { children: ReactNode }) {
  const registration = useMemo<PhiTableProviderRegistration>(() => {
    const query = async (request: PhiTableProviderQueryRequest) => {
      if (request.resourceKey !== "signalRoutes") {
        throw new Error(`Unknown Builder Table resource "${request.resourceKey}".`);
      }
      // The routes the block carries, read from the draft: the wiring Form writes there directly.
      const rows = filterSignalRouteRows(resolveSignalRouteRows(getPhiDeveloperSelectedSignalRoutes()), request.query);
      const pageSize = request.query.pageSize && request.query.pageSize > 0 ? request.query.pageSize : 20;
      const page = request.query.page && request.query.page > 0 ? request.query.page : 1;
      return {
        rows: rows.slice((page - 1) * pageSize, page * pageSize),
        total: rows.length,
      };
    };

    const descriptor = PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((candidate) =>
      candidate.key === PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalRoutesTable);
    return {
      key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalRoutesTable,
      resources: descriptor?.kind === "table" ? descriptor.resources : [],
      query,
    };
  }, []);

  return <PhiTableProviderClient registration={registration}>{children}</PhiTableProviderClient>;
}
