"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiConfirmControl } from "../../../../../components/controls/phi-confirm-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { PhiTagControl } from "../../../../../components/controls/phi-tag-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { usePhiIntlTimeZone } from "../../../../../components/root/phi-intl-locale";
import { createPhiSignalCorrelationId, usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { readPhiJsonError, readPhiJsonPayload, requestPhiJson } from "../../../../../helpers/client-json-request";
import { formatPhiDate } from "../../../../../helpers/format-date-time";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "../../../../../helpers/shared-pending-read";
import { formatPhiTranslation } from "../../../../../helpers/translation-format";
import type { PhiAuthProofLabels } from "../../proof/labels";
import { postPhiAuthWithProof, type PhiAuthProof, type PhiAuthProofStepState } from "../../proof/request";
import { PhiAuthProofStep } from "../../proof/step";
import { PhiAuthRecoveryCodeList } from "../../recovery-code-list";
import {
  PhiAuthEmailCodeStep,
  readPhiAuthEmailCodeRefusal,
  readPhiAuthEmailCodeWait,
  readPhiAuthEmailCodeSent,
  type PhiAuthEmailCodeSent,
} from "../auth-workflow/email-code-step";
import type { PhiAuthEmailCodeWidgetConfig } from "./config";

export type PhiAuthEmailCodeWidgetLabels = {
  turnOn: string;
  turnOff: string;
  turnOffTitle: string;
  turnOffFailed: string;
  on: string;
  off: string;
  /** "%1" is the account's address. */
  codesGoTo: string;
  resting: string;
  /** "%1" is the day from which the Site asks for more. */
  strongFrom: string;
  loadFailed: string;
  lastRequiredFactor: string;
  cancel: string;
  workflow: PhiAuthWorkflowBodyLabels;
  proof: PhiAuthProofLabels;
};

const SECURITY_PATH = "/api/auth/account/security";
const ENROLL_PATH = "/api/auth/workflow/email/enroll";
const CONFIRM_PATH = "/api/auth/workflow/email/confirm";
/** Core's factor type of the email code. */
const EMAIL_CODE_FACTOR_TYPE = 4;

type Account = {
  factorId: string | null;
  /** The next sign-in does not ask the email code: a stronger factor stands in front of it. */
  resting: boolean;
  /** The day the Site starts to ask for an authenticator app or a passkey, while it is still ahead. */
  strongFrom: string | null;
};

/** `GET account/security` as this Widget reads it; an answer lacking a field is an error. */
export function readPhiAuthEmailCodeAccount(payload: unknown, failed: string, now: number): Account {
  const record = isPhiRecord(payload) ? payload : null;
  const factors = record?.factors;
  const asked = record?.signInFactorMethods;
  const policy = isPhiRecord(record?.policy) && isPhiRecord(record.policy.factor) ? record.policy.factor : null;
  const requirement = policy?.requirement;
  const graceUntil = policy?.graceUntil;
  if (
    !Array.isArray(factors) || !Array.isArray(asked) ||
    (requirement !== null && requirement !== "second-factor" && requirement !== "strong-second-factor") ||
    (graceUntil !== null && typeof graceUntil !== "string")
  ) {
    throw new Error(failed);
  }
  const factor = factors.filter(isPhiRecord).find((entry) => entry.type === EMAIL_CODE_FACTOR_TYPE);
  const ahead = typeof graceUntil === "string" && Date.parse(graceUntil) > now;
  return {
    factorId: factor ? String(factor.id) : null,
    resting: Boolean(factor) && !asked.includes("email-otp"),
    strongFrom: requirement === "strong-second-factor" && ahead ? graceUntil as string : null,
  };
}

type Flow =
  | { kind: "proof"; step: PhiAuthProofStepState }
  | { kind: "code"; sent: PhiAuthEmailCodeSent }
  | { kind: "codes"; codes: string[] };

export function PhiAuthEmailCodeWidgetClient({
  config,
  address,
  locale,
  labels,
}: {
  config: PhiAuthEmailCodeWidgetConfig;
  /** The account's address, where the codes go. */
  address: string | null;
  locale: string;
  labels: PhiAuthEmailCodeWidgetLabels;
}) {
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  const timeZone = usePhiIntlTimeZone();
  const [account, setAccount] = useState<Account | null>(null);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetchPhiSharedRead(SECURITY_PATH, signal);
      const payload = await readPhiJsonPayload<unknown>(response);
      if (!response.ok) throw new Error(labels.loadFailed);
      setAccount(readPhiAuthEmailCodeAccount(payload, labels.loadFailed, Date.now()));
    } catch (caught) {
      if (!signal?.aborted) setError(caught instanceof Error ? caught.message : labels.loadFailed);
    }
  }, [labels.loadFailed]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void load(controller.signal));
    return () => controller.abort();
  }, [load]);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "reload" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action);
    if (!route) return;
    forgetPhiSharedReads();
    void load();
  }, [identity.receiver, listenRoutes, load]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  async function changed() {
    forgetPhiSharedReads();
    emitPhiSignalCapability(emitSignal, emitRoutes, "changed", null, createPhiSignalCorrelationId());
    await load();
  }

  async function turnOn(proof: PhiAuthProof | null = null) {
    setBusy(true);
    setError(null);
    const previous = flow?.kind === "proof" ? flow.step : null;
    try {
      const reply = await postPhiAuthWithProof<unknown>(ENROLL_PATH, proof, previous);
      if (reply.ok) {
        setFlow({ kind: "code", sent: readPhiAuthEmailCodeSent(reply.payload, labels.proof.failed) });
        return;
      }
      const wait = readPhiAuthEmailCodeWait(labels.workflow, proof, reply.step);
      if (wait) {
        setFlow(null);
        setError(wait);
        return;
      }
      if (reply.step.kind === "failed" && !reply.step.problem) {
        setFlow(null);
        setError(readPhiAuthEmailCodeRefusal(
          labels.workflow,
          { status: reply.step.status, payload: { code: reply.step.code, error: reply.step.message } },
          labels.proof.failed,
        ));
        return;
      }
      setFlow({ kind: "proof", step: reply.step });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.proof.failed);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    const failed = labels.workflow.errors.verifyFailed;
    const { ok, status, payload } = await requestPhiJson<{ complete?: unknown; recoveryCodes?: unknown }>(
      CONFIRM_PATH,
      { method: "POST", body: { code }, csrf: true },
    );
    // Core answers a signed-in account `{ complete: false, recoveryCodes? }`.
    if (!ok || payload?.complete !== false) {
      throw new Error(readPhiAuthEmailCodeRefusal(labels.workflow, { status, payload }, failed));
    }
    const codes = Array.isArray(payload.recoveryCodes)
      ? payload.recoveryCodes.filter((entry): entry is string => typeof entry === "string")
      : [];
    setFlow(codes.length > 0 ? { kind: "codes", codes } : null);
    await changed();
  }

  async function turnOff(factorId: string) {
    setError(null);
    try {
      const reply = await requestPhiJson(`/api/auth/account/factors/${encodeURIComponent(factorId)}`, {
        method: "DELETE",
        csrf: true,
        csrfUnavailableMessage: labels.turnOffFailed,
      });
      if (!reply.ok) {
        const code = (reply.payload as { code?: unknown } | null)?.code;
        throw new Error(code === "last_required_factor"
          ? labels.lastRequiredFactor
          : readPhiJsonError(reply.payload, labels.turnOffFailed));
      }
      await changed();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.turnOffFailed);
    }
  }

  const alert = error
    ? <PhiAlertControl level="error" showIcon title={error} dismissible onDismiss={() => setError(null)} />
    : null;

  if (!account) {
    return alert ?? <PhiSkeletonControl lines={3} />;
  }

  if (flow?.kind === "codes") {
    return (
      <PhiFlexControl vertical gap="middle">
        <PhiAlertControl
          level="success"
          showIcon
          title={labels.workflow.email.added}
          description={labels.workflow.recovery.description}
        />
        <PhiAuthRecoveryCodeList codes={flow.codes} />
        <PhiButtonControl type="primary" onClick={() => setFlow(null)} label={labels.workflow.recovery.acknowledge} />
      </PhiFlexControl>
    );
  }

  const cancel = (
    <PhiButtonControl type="link" disabled={busy} onClick={() => { setFlow(null); setError(null); }} label={labels.cancel} />
  );

  if (flow) {
    return (
      <PhiFlexControl vertical gap="middle" align="start">
        {alert}
        {flow.kind === "proof" ? (
          <>
            <PhiAuthProofStep step={flow.step} labels={labels.proof} busy={busy} onProof={(proof) => void turnOn(proof)} />
            {flow.step.kind === "failed"
              ? <PhiButtonControl onClick={() => void turnOn()} label={labels.workflow.passkey.retry} />
              : null}
          </>
        ) : (
          <PhiAuthEmailCodeStep purpose="enrolment" sent={flow.sent} labels={labels.workflow} onSubmit={confirm} />
        )}
        {cancel}
      </PhiFlexControl>
    );
  }

  const factorId = account.factorId;
  return (
    <PhiFlexControl vertical gap="middle" align="start">
      {alert}
      <PhiTagControl color={factorId && !account.resting ? "success" : "default"}>
        {factorId ? labels.on : labels.off}
      </PhiTagControl>
      {factorId && address ? (
        <PhiTypographyControl presentation="paragraph" type="secondary">
          {formatPhiTranslation(labels.codesGoTo, [address])}
        </PhiTypographyControl>
      ) : null}
      {account.resting ? <PhiAlertControl level="info" showIcon title={labels.resting} /> : null}
      {factorId && !account.resting && account.strongFrom ? (
        <PhiAlertControl
          level="warning"
          showIcon
          title={formatPhiTranslation(labels.strongFrom, [formatPhiDate(account.strongFrom, locale, timeZone)])}
        />
      ) : null}
      {factorId ? (
        <PhiConfirmControl
          title={labels.turnOffTitle}
          confirmLabel={labels.turnOff}
          cancelLabel={labels.cancel}
          onConfirm={() => void turnOff(factorId)}
          danger
          trigger={{ label: labels.turnOff, type: "link", danger: true }}
        />
      ) : (
        <PhiButtonControl type="primary" loading={busy} onClick={() => void turnOn()} label={labels.turnOn} />
      )}
    </PhiFlexControl>
  );
}
