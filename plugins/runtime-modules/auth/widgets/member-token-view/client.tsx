"use client";

import { useCallback, useMemo, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import { usePhiSignalIdentity } from "../../../../../components/runtime/runtime-signal-identity";
import { isPhiRecord } from "../../../../../helpers/is-record";
import type { PhiAuthMemberTokenViewWidgetConfig } from "./config";

export type PhiAuthMemberTokenViewWidgetLabels = {
  once: string;
};

/** The token in the create Form's result (`{ ok, status, payload: { token, view } }`). */
function readIssuedToken(value: unknown): string | null {
  if (!isPhiRecord(value) || !isPhiRecord(value.payload)) return null;
  return typeof value.payload.token === "string" ? value.payload.token : null;
}

export function PhiAuthMemberTokenViewWidgetClient({
  config,
  labels,
}: {
  config: PhiAuthMemberTokenViewWidgetConfig;
  labels: PhiAuthMemberTokenViewWidgetLabels;
}) {
  const identity = usePhiSignalIdentity();
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  // Held by this mount alone: the dialog is mounted afresh each time, and nothing keeps the token.
  const [token, setToken] = useState<string | null>(null);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "issued" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action &&
      candidate.valueSchema === signal.valueSchema);
    if (!route) return;
    setToken(readIssuedToken(signal.value));
  }, [identity.receiver, listenRoutes]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  return (
    <PhiFlexControl vertical gap="small">
      <PhiAlertControl level="warning" showIcon title={labels.once} />
      {token === null
        ? <PhiSkeletonControl lines={2} />
        : <PhiTypographyControl copyable code>{token}</PhiTypographyControl>}
    </PhiFlexControl>
  );
}
