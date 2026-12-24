"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { createPhiSignalCorrelationId, usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import type { PhiAuthPasskeyMessages } from "../../../../../components/widgets/label-types/auth-workflow";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { isPhiWebAuthnSupported } from "../../webauthn-support";
import {
  createPhiPasskeyCredential,
  readFreshPhiPasskeyOptions,
  readPhiPasskeyRefusal,
  type PhiPreparedPasskeyOptions,
} from "../../passkey-ceremony";
import type { PhiAuthProofLabels } from "../../proof/labels";
import { postPhiAuthWithProof, type PhiAuthProof, type PhiAuthProofStepState } from "../../proof/request";
import { PhiAuthProofStep } from "../../proof/step";
import type { PhiAuthPasskeyEnrolmentWidgetConfig } from "./config";

export type PhiAuthPasskeyEnrolmentWidgetLabels = {
  waiting: string;
  created: string;
  retry: string;
  errors: PhiAuthPasskeyMessages;
  proof: PhiAuthProofLabels;
};

const OPTIONS_PATH = "/api/auth/account/passkeys/register/options";

/** Whether the registration Form's result (`{ ok, status, payload: { recoveryCodes } }`) carries codes. */
function carriesRecoveryCodes(value: unknown): boolean {
  if (!isPhiRecord(value) || !isPhiRecord(value.payload)) return false;
  const codes = value.payload.recoveryCodes;
  return Array.isArray(codes) && codes.length > 0;
}

type Phase =
  | { kind: "waiting" }
  | { kind: "created" }
  | { kind: "failed"; message: string; retry: boolean }
  | { kind: "proof"; step: PhiAuthProofStepState; busy: boolean };

export function PhiAuthPasskeyEnrolmentWidgetClient({
  config,
  labels,
}: {
  config: PhiAuthPasskeyEnrolmentWidgetConfig;
  labels: PhiAuthPasskeyEnrolmentWidgetLabels;
}) {
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  const [phase, setPhase] = useState<Phase>({ kind: "waiting" });
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);
  const stepRef = useRef<PhiAuthProofStepState | null>(null);
  const runningRef = useRef(false);
  const activeRef = useRef(false);

  /*
   * One ceremony at a time: Core's options, the browser's prompt, and what it made handed to the Form.
   * The options are kept until a passkey was made, so a "Try again" opens the prompt from its own click
   * without a round trip in between (a browser may insist on that, `preparePhiPasskeyOptions`).
   */
  const run = useCallback(async (proof: PhiAuthProof | null = null) => {
    if (!activeRef.current || runningRef.current) return;
    runningRef.current = true;
    setPhase(stepRef.current ? { kind: "proof", step: stepRef.current, busy: true } : { kind: "waiting" });
    try {
      let options = readFreshPhiPasskeyOptions(preparedRef.current);
      if (!options) {
        // A finished session is asked for proof first; the step it answers is shown and the call repeated.
        const reply = await postPhiAuthWithProof<{ options?: unknown }>(OPTIONS_PATH, proof, stepRef.current);
        if (!activeRef.current) return;
        if (!reply.ok) {
          if (reply.step.kind === "failed" && !reply.step.problem) {
            stepRef.current = null;
            setPhase({ kind: "failed", message: readPhiPasskeyRefusal(labels.errors, reply.step), retry: true });
          } else {
            stepRef.current = reply.step;
            setPhase({ kind: "proof", step: reply.step, busy: false });
          }
          return;
        }
        if (!reply.payload.options) throw new Error(labels.errors.failed);
        options = reply.payload.options;
        stepRef.current = null;
        setPhase({ kind: "waiting" });
        preparedRef.current = { options, preparedAt: Date.now() };
      }
      const response = await createPhiPasskeyCredential(options, labels.errors);
      if (!activeRef.current) return;
      preparedRef.current = null;
      emitPhiSignalCapability(
        emitSignal,
        emitRoutes,
        "credential",
        { values: { response: JSON.stringify(response) } },
        createPhiSignalCorrelationId(),
      );
      // After the values: a Save pressed from here on finds them in the Form.
      emitPhiSignalCapability(emitSignal, emitRoutes, "ready", true, createPhiSignalCorrelationId());
      setPhase({ kind: "created" });
    } catch (caught) {
      if (!activeRef.current) return;
      const message = caught instanceof Error ? caught.message : labels.errors.failed;
      setPhase({ kind: "failed", message, retry: message !== labels.errors.unsupported });
    } finally {
      runningRef.current = false;
    }
  }, [emitRoutes, emitSignal, labels.errors]);

  // Started as the dialog opens; the ref keeps a development double mount from asking twice.
  const startedRef = useRef(false);
  useEffect(() => {
    activeRef.current = true;
    if (!startedRef.current) {
      startedRef.current = true;
      queueMicrotask(() => {
        if (!activeRef.current) return;
        if (!isPhiWebAuthnSupported()) {
          setPhase({ kind: "failed", message: labels.errors.unsupported, retry: false });
          return;
        }
        void run();
      });
    }
    // Unused options expire in Core. A late answer must not start a browser prompt or hand a
    // credential to a registration Form after its dialog has gone away.
    return () => { activeRef.current = false; };
  }, [labels.errors.unsupported, run]);

  // The Form's answer: recovery codes come with the account's first passkey only, and only then is there a dialog to open.
  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "registered" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action &&
      candidate.valueSchema === signal.valueSchema);
    if (!route || !carriesRecoveryCodes(signal.value)) return;
    emitPhiSignalCapability(emitSignal, emitRoutes, "recoveryCodes", signal.value, signal.correlationId);
    emitPhiSignalCapability(emitSignal, emitRoutes, "recovery", null, signal.correlationId);
  }, [emitRoutes, emitSignal, identity.receiver, listenRoutes]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  if (phase.kind === "proof") {
    return (
      <PhiFlexControl vertical gap="small" align="start">
        <PhiAuthProofStep step={phase.step} labels={labels.proof} busy={phase.busy} onProof={(proof) => void run(proof)} />
        {phase.step.kind === "failed" ? <PhiButtonControl onClick={() => void run()} label={labels.retry} /> : null}
      </PhiFlexControl>
    );
  }
  if (phase.kind === "created") {
    return <PhiAlertControl level="success" showIcon title={labels.created} />;
  }
  if (phase.kind === "failed") {
    return (
      <PhiFlexControl vertical gap="small" align="start">
        <PhiAlertControl level="error" showIcon title={phase.message} />
        {phase.retry ? <PhiButtonControl onClick={() => void run()} label={labels.retry} /> : null}
      </PhiFlexControl>
    );
  }
  return <PhiTypographyControl presentation="paragraph" type="secondary">{labels.waiting}</PhiTypographyControl>;
}
