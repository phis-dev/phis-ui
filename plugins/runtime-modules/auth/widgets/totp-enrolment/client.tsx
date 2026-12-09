"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiQrCodeControl } from "../../../../../components/controls/phi-qr-code-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { createPhiSignalCorrelationId, usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import { readPhiJsonError, requestPhiJson } from "../../../../../helpers/client-json-request";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { PhiAuthRecoveryCodeList } from "../../recovery-code-list";
import type { PhiAuthTotpEnrolmentWidgetConfig } from "./config";

type Enrollment = { factorId: string; manualKey: string; otpauthUri: string };

export type PhiAuthTotpEnrolmentWidgetLabels = {
  intro: string;
  recoveryDescription: string;
  setupFailed: string;
};

const ENROLL_PATH = "/api/auth/workflow/totp/enroll";

/** The recovery codes in the confirm Form's result (`{ ok, status, payload: { recoveryCodes } }`). */
function readRecoveryCodes(value: unknown): string[] | null {
  if (!isPhiRecord(value) || !isPhiRecord(value.payload)) return null;
  const codes = value.payload.recoveryCodes;
  return Array.isArray(codes) ? codes.filter((code): code is string => typeof code === "string") : null;
}

async function startEnrolment(failed: string): Promise<Enrollment> {
  const { ok, payload } = await requestPhiJson<Enrollment>(ENROLL_PATH, { method: "POST", csrf: true });
  if (!ok || !payload?.factorId || !payload.otpauthUri) throw new Error(readPhiJsonError(payload, failed));
  return payload;
}

export function PhiAuthTotpEnrolmentWidgetClient({
  config,
  labels,
}: {
  config: PhiAuthTotpEnrolmentWidgetConfig;
  labels: PhiAuthTotpEnrolmentWidgetLabels;
}) {
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  const setup = config.view === "setup";

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  /*
   * One enrolment per mount. The request is kept on the instance, not the effect: a development double
   * mount runs the effect twice, and a second request would replace the first pending factor while the
   * Form still held the first one's id.
   */
  const requestRef = useRef<Promise<Enrollment> | null>(null);
  const lifecycleRef = useRef({ generation: 0 });
  const confirmedRef = useRef(false);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "confirmed" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action &&
      candidate.valueSchema === signal.valueSchema);
    if (!route) return;
    // Set before anything renders: the same answer closes the dialog, and an unmount must not find it pending.
    confirmedRef.current = true;
    if (!setup) setRecoveryCodes(readRecoveryCodes(signal.value) ?? []);
  }, [identity.receiver, listenRoutes, setup]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  useEffect(() => {
    if (!setup) return undefined;
    // A development remount is the same mount: the deletion its cleanup scheduled is called off.
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = null;
    const lifecycle = lifecycleRef.current;
    const generation = ++lifecycle.generation;
    let current = true;
    const request = requestRef.current ??= startEnrolment(labels.setupFailed);
    request.then((started) => {
      if (!current) return;
      setEnrollment(started);
      emitPhiSignalCapability(
        emitSignal,
        emitRoutes,
        "enrolment",
        { values: { factorId: started.factorId } },
        createPhiSignalCorrelationId(),
      );
    }, (caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : labels.setupFailed);
    });
    return () => {
      current = false;
      /*
       * Closed before the code was confirmed: the pending factor goes again, through the account's factor
       * route, the only cancel Core has. Best effort -- a pending factor never counts as an authenticator,
       * and the next enrolment replaces it anyway. Deferred a task, so a development remount can call it off.
       */
      deleteTimerRef.current = setTimeout(() => {
        // Closing can beat the POST's response. Wait for its factor, then check again: an effect
        // replay may have taken ownership while this cleanup was waiting for the same request.
        void request.then((started) => {
          if (lifecycle.generation !== generation || confirmedRef.current) return;
          return requestPhiJson(`/api/auth/account/factors/${encodeURIComponent(started.factorId)}`, {
            method: "DELETE",
            csrf: true,
          });
        }).catch(() => undefined);
      }, 0);
    };
  }, [emitRoutes, emitSignal, labels.setupFailed, setup]);

  if (!setup) {
    return (
      <PhiFlexControl vertical gap="small">
        <PhiAlertControl level="success" showIcon title={labels.recoveryDescription} />
        {recoveryCodes === null
          ? <PhiSkeletonControl lines={4} />
          : <PhiAuthRecoveryCodeList codes={recoveryCodes} />}
      </PhiFlexControl>
    );
  }

  return (
    <PhiFlexControl vertical gap="middle" align="center">
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      <PhiTypographyControl presentation="paragraph" type="secondary">{labels.intro}</PhiTypographyControl>
      {enrollment ? (
        <>
          <PhiQrCodeControl value={enrollment.otpauthUri} type="svg" />
          <PhiTypographyControl copyable code>{enrollment.manualKey}</PhiTypographyControl>
        </>
      ) : error ? null : <PhiSkeletonControl lines={4} />}
    </PhiFlexControl>
  );
}
