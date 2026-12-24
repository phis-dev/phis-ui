"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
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
import { requestPhiJson } from "../../../../../helpers/client-json-request";
import { isPhiRecord } from "../../../../../helpers/is-record";
import type { PhiAuthProofLabels } from "../../proof/labels";
import {
  postPhiAuthWithProof,
  type PhiAuthProof,
  type PhiAuthProofReply,
  type PhiAuthProofStepState,
} from "../../proof/request";
import { PhiAuthProofStep } from "../../proof/step";
import { PhiAuthRecoveryCodeList } from "../../recovery-code-list";
import type { PhiAuthTotpEnrolmentWidgetConfig } from "./config";

type Enrollment = { factorId: string; manualKey: string; otpauthUri: string };

export type PhiAuthTotpEnrolmentWidgetLabels = {
  intro: string;
  recoveryDescription: string;
  recoveryReplaced: string;
  setupFailed: string;
  regenerate: string;
  secondFactorRequired: string;
  proof: PhiAuthProofLabels;
};

const ENROLL_PATH = "/api/auth/workflow/totp/enroll";
const REGENERATE_PATH = "/api/auth/account/recovery-codes/regenerate";

/** The recovery codes in the confirm Form's result (`{ ok, status, payload: { recoveryCodes } }`). */
function readRecoveryCodes(value: unknown): string[] | null {
  if (!isPhiRecord(value) || !isPhiRecord(value.payload)) return null;
  const codes = value.payload.recoveryCodes;
  return Array.isArray(codes) ? codes.filter((code): code is string => typeof code === "string") : null;
}

async function startEnrolment(
  failed: string,
  proof: PhiAuthProof | null,
  previous: PhiAuthProofStepState | null,
): Promise<PhiAuthProofReply<Enrollment>> {
  const reply = await postPhiAuthWithProof<Enrollment>(ENROLL_PATH, proof, previous);
  if (reply.ok && (!reply.payload.factorId || !reply.payload.otpauthUri)) throw new Error(failed);
  return reply;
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
  const regenerate = config.view === "regenerate";

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  /*
   * One enrolment per mount. The request is kept on the instance, not the effect: a development double
   * mount runs the effect twice, and a second request would replace the first pending factor while the
   * Form still held the first one's id.
   */
  const requestRef = useRef<Promise<PhiAuthProofReply<Enrollment>> | null>(null);
  // The step Core answered instead of the enrolment, and the proof the next attempt carries.
  const [step, setStep] = useState<PhiAuthProofStepState | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const proofRef = useRef<{ proof: PhiAuthProof; previous: PhiAuthProofStepState } | null>(null);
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
    const request = requestRef.current ??= startEnrolment(
      labels.setupFailed,
      proofRef.current?.proof ?? null,
      proofRef.current?.previous ?? null,
    );
    request.then((reply) => {
      if (!current) return;
      setBusy(false);
      if (!reply.ok) {
        if (reply.step.kind === "failed" && !reply.step.problem) setError(reply.step.message ?? labels.setupFailed);
        else setStep(reply.step);
        return;
      }
      const started = reply.payload;
      setStep(null);
      setEnrollment(started);
      emitPhiSignalCapability(
        emitSignal,
        emitRoutes,
        "enrolment",
        { values: { factorId: started.factorId } },
        createPhiSignalCorrelationId(),
      );
      emitPhiSignalCapability(emitSignal, emitRoutes, "ready", true, createPhiSignalCorrelationId());
    }, (caught: unknown) => {
      if (!current) return;
      setBusy(false);
      setError(caught instanceof Error ? caught.message : labels.setupFailed);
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
        void request.then((reply) => {
          if (!reply.ok || lifecycle.generation !== generation || confirmedRef.current) return;
          return requestPhiJson(`/api/auth/account/factors/${encodeURIComponent(reply.payload.factorId)}`, {
            method: "DELETE",
            csrf: true,
          });
        }).catch(() => undefined);
      }, 0);
    };
  }, [attempt, emitRoutes, emitSignal, labels.setupFailed, setup]);

  const prove = useCallback((proof: PhiAuthProof) => {
    if (!step) return;
    proofRef.current = { proof, previous: step };
    requestRef.current = null;
    setBusy(true);
    setAttempt((current) => current + 1);
  }, [step]);

  async function makeCodes(proof: PhiAuthProof | null) {
    setBusy(true);
    setError(null);
    try {
      const reply = await postPhiAuthWithProof<{ recoveryCodes?: unknown }>(REGENERATE_PATH, proof, step);
      if (!reply.ok) {
        if (reply.step.kind === "failed" && !reply.step.problem) {
          setStep(null);
          setError(reply.step.code === "second_factor_required"
            ? labels.secondFactorRequired
            : reply.step.message ?? labels.proof.failed);
        } else {
          setStep(reply.step);
        }
        return;
      }
      setStep(null);
      const correlationId = createPhiSignalCorrelationId();
      // The codes first: the dialog that shows them opens with them waiting.
      emitPhiSignalCapability(emitSignal, emitRoutes, "recoveryCodes", { ok: true, status: 200, payload: { ...reply.payload } }, correlationId);
      emitPhiSignalCapability(emitSignal, emitRoutes, "recovery", null, correlationId);
      emitPhiSignalCapability(emitSignal, emitRoutes, "changed", null, correlationId);
      emitPhiSignalCapability(emitSignal, emitRoutes, "done", null, correlationId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.proof.failed);
    } finally {
      setBusy(false);
    }
  }

  if (regenerate) {
    return (
      <PhiFlexControl vertical gap="middle">
        {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
        {step
          ? (
            <PhiAuthProofStep
              step={step}
              labels={{ ...labels.proof, intro: labels.proof.renewIntro }}
              busy={busy}
              onProof={(proof) => void makeCodes(proof)}
            />
          )
          : <PhiButtonControl type="primary" loading={busy} onClick={() => void makeCodes(null)} label={labels.regenerate} />}
        {step?.kind === "failed"
          ? <PhiButtonControl onClick={() => void makeCodes(null)} label={labels.regenerate} />
          : null}
      </PhiFlexControl>
    );
  }

  if (!setup) {
    return (
      <PhiFlexControl vertical gap="small">
        {/* A new set replaces every earlier one, after an authenticator app as after "Generate new codes". */}
        <PhiAlertControl level="success" showIcon title={labels.recoveryDescription} description={labels.recoveryReplaced} />
        {recoveryCodes === null
          ? <PhiSkeletonControl lines={4} />
          : <PhiAuthRecoveryCodeList codes={recoveryCodes} />}
      </PhiFlexControl>
    );
  }

  return (
    <PhiFlexControl vertical gap="middle" align="center">
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      {step ? <PhiAuthProofStep step={step} labels={labels.proof} busy={busy} onProof={prove} /> : null}
      {step ? null : <PhiTypographyControl presentation="paragraph" type="secondary">{labels.intro}</PhiTypographyControl>}
      {enrollment ? (
        <>
          <PhiQrCodeControl value={enrollment.otpauthUri} type="svg" />
          <PhiTypographyControl copyable code>{enrollment.manualKey}</PhiTypographyControl>
        </>
      ) : error || step ? null : <PhiSkeletonControl lines={4} />}
    </PhiFlexControl>
  );
}
