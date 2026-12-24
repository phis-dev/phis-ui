"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { PhiTextControl } from "../../../../../components/controls/phi-text-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { readPhiJsonError, readPhiJsonPayload, type PhiJsonReply } from "../../../../../helpers/client-json-request";
import { readPhiCsrfToken } from "../../../../../helpers/csrf-token";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { formatPhiTranslation } from "../../../../../helpers/translation-format";
import type { PhiAuthProof, PhiAuthProofStepState } from "../../proof/request";

const SEND_PATH = "/api/auth/workflow/email/send";
/** The longest wait between two mails; a longer `Retry-After` is the hour's budget spent. */
const RESEND_WAIT_SECONDS = 60;

/** Core's answer to a code asked for: the masked address, and how long until the next may be asked. */
export type PhiAuthEmailCodeSent = { sentTo: string; resendAfter: number };

/** Core's `{ sentTo, expiresAt, resendAfter }`; an answer lacking one is an error. */
export function readPhiAuthEmailCodeSent(payload: unknown, failed: string): PhiAuthEmailCodeSent {
  if (
    !isPhiRecord(payload) ||
    typeof payload.sentTo !== "string" || !payload.sentTo ||
    typeof payload.expiresAt !== "string" ||
    typeof payload.resendAfter !== "number" || !Number.isFinite(payload.resendAfter) || payload.resendAfter < 0
  ) {
    throw new Error(failed);
  }
  return { sentTo: payload.sentTo, resendAfter: Math.ceil(payload.resendAfter) };
}

/** The sentence for a refused email-code request. `signIn`: a sign-in waits, which `401` and `409` end. */
export function readPhiAuthEmailCodeRefusal(
  labels: PhiAuthWorkflowBodyLabels,
  reply: { status: number; payload: unknown },
  fallback: string,
  { signIn = false }: { signIn?: boolean } = {},
): string {
  if (signIn && (reply.status === 401 || reply.status === 409)) return labels.signInTooLong;
  const code = isPhiRecord(reply.payload) ? reply.payload.code : null;
  if (code === "email_code_refused") return labels.email.wrongCode;
  if (code === "email_code_expired") return labels.email.expired;
  if (code === "email_code_not_sent") return labels.email.notSent;
  if (code === "too_many_attempts" || reply.status === 429) return labels.email.tooMany;
  return readPhiJsonError(reply.payload, fallback);
}

/**
 * The sentence for turning the code on refused as too soon: `429` with a short wait, to a request that
 * carried no proof. Core answers it while a code's mail is still on its way, which is no attempt too many.
 * `null` for every other refusal.
 */
export function readPhiAuthEmailCodeWait(
  labels: PhiAuthWorkflowBodyLabels,
  proof: PhiAuthProof | null,
  step: PhiAuthProofStepState,
): string | null {
  if (proof || step.kind !== "failed" || step.problem?.kind !== "too-many") return null;
  const { seconds } = step.problem;
  return seconds !== null && seconds <= RESEND_WAIT_SECONDS
    ? formatPhiTranslation(labels.email.resendWait, [String(seconds)])
    : null;
}

/** A reply with the wait Core names in `Retry-After`, or `null`. */
type SendReply = PhiJsonReply<unknown> & { retryAfter: number | null };

async function sendCode(purpose: "sign-in" | "enrolment", resend: boolean): Promise<SendReply> {
  const token = await readPhiCsrfToken({});
  const response = await fetch(SEND_PATH, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { accept: "application/json", "content-type": "application/json", "x-csrf-token": token },
    body: JSON.stringify({ purpose, resend }),
  });
  const seconds = Number(response.headers.get("retry-after"));
  return {
    ok: response.ok,
    status: response.status,
    payload: await readPhiJsonPayload<unknown>(response),
    retryAfter: Number.isInteger(seconds) && seconds > 0 ? seconds : null,
  };
}

/**
 * The emailed code: where it went, the field for it, and a new one asked for.
 *
 * Without `sent` it makes sure there is a live code as it appears (`resend: false`, which mails nothing
 * where one is live); an enrolment hands in what `enroll` answered. `onSubmit` sends the code where it
 * belongs and throws the sentence of a refusal.
 */
export function PhiAuthEmailCodeStep({
  purpose,
  sent: initial,
  signIn = false,
  labels,
  onSubmit,
}: {
  purpose: "sign-in" | "enrolment";
  sent?: PhiAuthEmailCodeSent;
  /** A sign-in waits for this code; `false` in the account's settings. */
  signIn?: boolean;
  labels: PhiAuthWorkflowBodyLabels;
  onSubmit: (code: string) => Promise<void>;
}) {
  const [sentTo, setSentTo] = useState<string | null>(initial?.sentTo ?? null);
  const [wait, setWait] = useState(initial?.resendAfter ?? 0);
  // Whether the first request is answered; the field stands after a failed send too, since the mail may yet arrive.
  const [settled, setSettled] = useState(Boolean(initial));
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first send is kept on the instance: a development double mount runs the effect twice.
  const firstRef = useRef<Promise<SendReply> | null>(null);
  const hasInitial = Boolean(initial);

  const take = useCallback((reply: SendReply) => {
    // Too soon for a new mail is no failure of the step: the wait is counted down.
    if (reply.status === 429 && reply.retryAfter !== null) {
      setWait(reply.retryAfter);
      setError(reply.retryAfter > RESEND_WAIT_SECONDS ? labels.email.tooMany : null);
      return;
    }
    if (!reply.ok) {
      setError(readPhiAuthEmailCodeRefusal(labels, reply, labels.email.notSent, { signIn }));
      return;
    }
    const answered = readPhiAuthEmailCodeSent(reply.payload, labels.email.notSent);
    setSentTo(answered.sentTo);
    setWait(answered.resendAfter);
    setError(null);
  }, [labels, signIn]);

  useEffect(() => {
    if (hasInitial) return undefined;
    let current = true;
    const request = firstRef.current ??= sendCode(purpose, false);
    request.then((reply) => {
      if (!current) return;
      take(reply);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : labels.email.notSent);
    }).finally(() => {
      if (current) setSettled(true);
    });
    return () => { current = false; };
  }, [hasInitial, labels.email.notSent, purpose, take]);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setSending(true);
    setError(null);
    try {
      const reply = await sendCode(purpose, true);
      take(reply);
      // The code typed so far belonged to the one this replaces.
      if (reply.ok) setCode("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.email.notSent);
    } finally {
      setSending(false);
    }
  }

  const complete = /^\d{6}$/.test(code);
  async function submit() {
    if (!complete || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(code);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.verifyFailed);
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  if (!settled) return <PhiSkeletonControl lines={3} />;

  return (
    <PhiFlexControl vertical gap="middle">
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      {sentTo ? (
        <PhiTypographyControl presentation="paragraph" type="secondary">
          {formatPhiTranslation(labels.email.sentTo, [sentTo])}
        </PhiTypographyControl>
      ) : null}
      <PhiTextControl
        value={code}
        inputType="digits"
        autoComplete="one-time-code"
        maxLength={6}
        ariaLabel={labels.email.title}
        placeholder={labels.challenge.codePlaceholder}
        allowClear={false}
        onChange={(next) => setCode(next ?? "")}
        onPressEnter={() => void submit()}
        disabled={busy}
      />
      <PhiButtonControl
        type="primary"
        loading={busy}
        disabled={!complete}
        onClick={() => void submit()}
        label={labels.verify}
      />
      <PhiButtonControl
        type="link"
        loading={sending}
        disabled={busy || wait > 0}
        onClick={() => void resend()}
        label={labels.email.resend}
      />
      {wait > 0 ? (
        <PhiTypographyControl type="secondary">
          {formatPhiTranslation(labels.email.resendWait, [String(wait)])}
        </PhiTypographyControl>
      ) : null}
    </PhiFlexControl>
  );
}
