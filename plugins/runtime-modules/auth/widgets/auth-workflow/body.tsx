"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PhiTextControl } from "../../../../../components/controls/phi-text-control";
import { PhiOtpControl } from "../../../../../components/controls/phi-otp-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { PhiQrCodeControl } from "../../../../../components/controls/phi-qr-code-control";
import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import type { PhiAuthSecondFactorMethodKey, PhiAuthWorkflow } from "../../../../../types/auth-manifest";
import { readPhiJsonError, requestPhiJson } from "../../../../../helpers/client-json-request";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { usePhiWebAuthnSupported } from "../../webauthn-support";
import type { PhiAuthProofLabels } from "../../proof/labels";
import { postPhiAuthWithProof, type PhiAuthProof, type PhiAuthProofStepState } from "../../proof/request";
import { PhiAuthProofStep } from "../../proof/step";
import { PhiAuthRecoveryCodeList } from "../../recovery-code-list";
import {
  createPhiPasskeyCredential,
  getPhiPasskeyCredential,
  PhiPasskeyCeremonyError,
  preparePhiPasskeyOptions,
  readFreshPhiPasskeyOptions,
  readPhiPasskeyRefusal,
  requestPhiPasskeyOptions,
  verifyPhiPasskeyCredential,
  type PhiPreparedPasskeyOptions,
} from "../../passkey-ceremony";
import {
  PhiAuthEmailCodeStep,
  readPhiAuthEmailCodeRefusal,
  readPhiAuthEmailCodeWait,
  readPhiAuthEmailCodeSent,
  type PhiAuthEmailCodeSent,
} from "./email-code-step";

type Enrollment = {
  factorId: string;
  manualKey: string;
  otpauthUri: string;
};

/** Core's answer to a second step: `complete`, where to go, and the codes of a first factor -- or the step after it. */
type CompletedStep = {
  complete?: boolean;
  area?: string;
  next?: string;
  recoveryCodes?: string[];
  workflow?: unknown;
};

const SECOND_FACTOR_METHOD_KEYS: ReadonlySet<unknown> = new Set(["totp", "passkey", "email-otp"]);

/**
 * The step Core asks next (`{ complete: false, workflow }`): the second step was right and not yet enough.
 * `null` for anything short of a whole workflow that waits.
 */
function readNextStep(payload: CompletedStep | null): PhiAuthWorkflow | null {
  const workflow = payload?.complete === false ? payload.workflow : null;
  return isPhiRecord(workflow) &&
    (workflow.state === "factor-enrollment-required" || workflow.state === "factor-challenge-required") &&
    Array.isArray(workflow.methodKeys) && workflow.methodKeys.every((key) => SECOND_FACTOR_METHOD_KEYS.has(key)) &&
    typeof workflow.recoveryCodes === "boolean" &&
    typeof workflow.next === "string"
    ? workflow as PhiAuthWorkflow
    : null;
}

/** A waiting sign-in Core no longer holds answers these. */
const isSignInOver = (status: number) => status === 401 || status === 409;

/**
 * Which of the two things this is, which is not the same question as what state a Session is in.
 *
 * It used to take a `PhiAuthWorkflow`, and the App settings surface had to invent one to add an
 * authenticator -- a value describing an authentication in progress, written by a browser for somebody
 * who had finished signing in an hour ago. That was never a state Core could have answered for: adding
 * a device voluntarily is not a step in signing in, and `GET /api/v1/auth/workflow` answers `complete`
 * for exactly those people.
 *
 * So this asks for what it actually uses: the mode, the methods Core lists for it (`methodKeys`) and
 * where a finished step goes.
 */
export type PhiAuthWorkflowBodyMode = "enroll" | "challenge";

const PASSKEY_PATHS = {
  enroll: { options: "/api/auth/account/passkeys/register/options", verify: "/api/auth/account/passkeys/register/verify" },
  challenge: { options: "/api/auth/workflow/passkey/options", verify: "/api/auth/workflow/passkey/verify" },
} as const;

export function PhiAuthWorkflowBody({
  mode,
  methodKeys,
  offersRecovery = true,
  next: fallbackNext,
  labels,
  proofLabels,
  onComplete,
  onWorkflow,
  onStartOver,
}: {
  mode: PhiAuthWorkflowBodyMode;
  /** The second-factor methods Core offers for this step; a passkey is drawn only where the browser has one. */
  methodKeys: readonly PhiAuthSecondFactorMethodKey[];
  /** `false` where the Site has recovery codes off: the challenge offers none. */
  offersRecovery?: boolean;
  /** Where a finished step goes when the server's answer does not name somewhere itself. */
  next: string;
  labels: PhiAuthWorkflowBodyLabels;
  /** The words of the proof Core asks of an enrolment that is not part of a young sign-in. */
  proofLabels: PhiAuthProofLabels;
  onComplete: (payload: { area: string | null; next: string }) => Promise<void> | void;
  /** Takes the step Core asks after this one. */
  onWorkflow: (workflow: PhiAuthWorkflow) => void;
  /**
   * Gives up a sign-in that waits for this step. Only the sign-in passes it: somebody adding a factor in
   * their settings is signed in and has nothing to abandon.
   */
  onStartOver?: () => Promise<void>;
}) {
  const webAuthn = usePhiWebAuthnSupported();
  const offersTotp = methodKeys.includes("totp");
  const offersPasskey = methodKeys.includes("passkey") && webAuthn;
  const offersEmail = methodKeys.includes("email-otp");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  /** The enrolment's choice once made; without a passkey on offer there is nothing to choose. */
  const [enrolWith, setEnrolWith] = useState<"totp" | "email" | null>(null);
  /** The code the email enrolment sent. */
  const [emailSent, setEmailSent] = useState<PhiAuthEmailCodeSent | null>(null);
  const [code, setCode] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What Core asked before it would start the chosen enrolment, and which one that was. */
  const [proving, setProving] = useState<{ action: "totp" | "passkey" | "email"; step: PhiAuthProofStepState } | null>(null);
  const [recovery, setRecovery] = useState<{
    title: string;
    replaced: boolean;
    codes: string[];
    area: string | null;
    next: string;
    /** The step that follows once the codes are kept, where Core asks one. */
    step: PhiAuthWorkflow | null;
  } | null>(null);

  /*
   * The passkey's options, asked for as the button appears so the click opens the browser's prompt at
   * once (`preparePhiPasskeyOptions`). One request per step shown; a failure leaves it to the click.
   */
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);
  const passkeyPaths = PASSKEY_PATHS[mode];
  const prepare = useCallback((signal?: AbortSignal) => {
    preparedRef.current = null;
    preparePhiPasskeyOptions(passkeyPaths.options, labels.passkey.errors, signal ? { signal } : {}).then(
      (prepared) => { preparedRef.current = prepared; },
      () => undefined,
    );
  }, [labels.passkey.errors, passkeyPaths.options]);
  useEffect(() => {
    if (!offersPasskey) return undefined;
    // A double mount (development) or a step that left cancels this one's request, not just ignores it.
    const controller = new AbortController();
    prepare(controller.signal);
    return () => controller.abort();
  }, [offersPasskey, prepare]);

  /*
   * The passkey ceremony under way, up to the browser's answer. The person may leave it for a recovery code
   * or for another account, and it goes with the step: the browser's prompt closes and nothing is said.
   */
  const ceremonyRef = useRef<AbortController | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => () => ceremonyRef.current?.abort(), []);

  function leavePasskey() {
    if (!ceremonyRef.current) return;
    ceremonyRef.current.abort();
    ceremonyRef.current = null;
    setAsking(false);
    setBusy(false);
  }

  function toggleRecovery() {
    if (ceremonyRef.current) {
      leavePasskey();
      // Its options are used up; the way back to the passkey needs its own.
      if (!preparedRef.current) prepare();
    }
    setRecoveryMode((current) => !current);
    setCode("");
    setError(null);
  }

  async function startOver() {
    leavePasskey();
    setBusy(true);
    setError(null);
    try {
      await onStartOver?.();
    } catch {
      setError(labels.errors.signOutFailed);
      setBusy(false);
    }
  }

  async function finish(payload: CompletedStep, title: string, replaced: boolean) {
    const step = readNextStep(payload);
    const area = payload.area?.trim() || null;
    const next = payload.next ?? fallbackNext;
    if (Array.isArray(payload.recoveryCodes) && payload.recoveryCodes.length > 0) {
      setRecovery({ title, replaced, codes: payload.recoveryCodes, area, next, step });
      return;
    }
    if (step) {
      onWorkflow(step);
      return;
    }
    await onComplete({ area, next });
  }

  /**
   * A refused enrolment start: the proof step where Core asks one, else its sentence. `true` where the
   * step is shown.
   */
  function refuseEnrollment(action: "totp" | "passkey" | "email", step: PhiAuthProofStepState, sentence: string) {
    if (step.kind === "failed" && !step.problem) {
      setProving(null);
      setError(isSignInOver(step.status) ? labels.signInTooLong : sentence);
      return;
    }
    setProving({ action, step });
  }

  async function startEnrollment(proof: PhiAuthProof | null = null) {
    setEnrolWith("totp");
    setBusy(true);
    setError(null);
    try {
      const reply = await postPhiAuthWithProof<Enrollment>(
        "/api/auth/workflow/totp/enroll",
        proof,
        proving?.step ?? null,
      );
      if (!reply.ok) {
        refuseEnrollment("totp", reply.step, (reply.step.kind === "failed" && reply.step.message) || labels.errors.setupFailed);
        return;
      }
      if (!reply.payload.factorId || !reply.payload.otpauthUri) throw new Error(labels.errors.setupFailed);
      setProving(null);
      setEnrollment(reply.payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.setupFailed);
    } finally {
      setBusy(false);
    }
  }

  async function startEmailEnrollment(proof: PhiAuthProof | null = null) {
    setBusy(true);
    setError(null);
    try {
      const reply = await postPhiAuthWithProof<unknown>("/api/auth/workflow/email/enroll", proof, proving?.step ?? null);
      if (!reply.ok) {
        const wait = readPhiAuthEmailCodeWait(labels, proof, reply.step);
        if (wait) {
          setError(wait);
          return;
        }
        const refused = reply.step.kind === "failed" ? reply.step : null;
        refuseEnrollment("email", reply.step, readPhiAuthEmailCodeRefusal(
          labels,
          { status: refused?.status ?? 0, payload: { code: refused?.code, error: refused?.message } },
          labels.errors.setupFailed,
        ));
        return;
      }
      setEmailSent(readPhiAuthEmailCodeSent(reply.payload, labels.errors.setupFailed));
      setProving(null);
      setEnrolWith("email");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.setupFailed);
    } finally {
      setBusy(false);
    }
  }

  /** The emailed code, typed: the answer to a challenge, or what turns the email code on. */
  async function submitEmailCode(emailCode: string) {
    const enrolling = mode === "enroll";
    const { ok, status, payload } = await requestPhiJson<CompletedStep>(
      enrolling ? "/api/auth/workflow/email/confirm" : "/api/auth/workflow/verify",
      { method: "POST", body: enrolling ? { code: emailCode } : { methodKey: "email-otp", code: emailCode }, csrf: true },
    );
    if (!ok || !payload || (payload.complete !== true && !readNextStep(payload))) {
      throw new Error(readPhiAuthEmailCodeRefusal(labels, { status, payload }, labels.errors.verifyFailed, { signIn: true }));
    }
    await finish(payload, labels.email.added, false);
  }

  async function submitCode() {
    setBusy(true);
    setError(null);
    try {
      const enrolling = mode === "enroll";
      const { ok, status, payload } = await requestPhiJson<CompletedStep>(
        enrolling ? "/api/auth/workflow/totp/confirm" : "/api/auth/workflow/verify",
        {
          method: "POST",
          body: enrolling
            ? { factorId: enrollment?.factorId, code }
            : { methodKey: recoveryMode ? "recovery-code" : "totp", code },
          csrf: true,
        },
      );
      // Core answers `{ complete: true, area, next }`, or the step it asks next; nothing else moves on.
      if (!ok || !payload || (payload.complete !== true && !readNextStep(payload))) {
        throw new Error(isSignInOver(status)
          ? labels.signInTooLong
          : readPhiJsonError(payload, labels.errors.verifyFailed));
      }
      // Core makes a new set with every confirmed authenticator app, whatever the account held before.
      await finish(payload, labels.recovery.title, enrolling);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.verifyFailed);
    } finally {
      setBusy(false);
    }
  }

  /*
   * The passkey, either way round: a challenge asks the browser for one of the account's passkeys, an
   * enrolment registers a new one -- and with the account's first, Core answers recovery codes as it does
   * for a first authenticator app.
   */
  async function runPasskey(proof: PhiAuthProof | null = null) {
    const ceremony = new AbortController();
    const { signal } = ceremony;
    ceremonyRef.current = ceremony;
    setAsking(true);
    setBusy(true);
    setError(null);
    const messages = labels.passkey.errors;
    try {
      let options = readFreshPhiPasskeyOptions(preparedRef.current);
      if (!options && mode === "enroll") {
        const reply = await postPhiAuthWithProof<{ options?: unknown }>(passkeyPaths.options, proof, proving?.step ?? null);
        if (signal.aborted) return;
        if (!reply.ok) {
          refuseEnrollment(
            "passkey",
            reply.step,
            readPhiPasskeyRefusal(messages, reply.step.kind === "failed" ? reply.step : null),
          );
          return;
        }
        if (!reply.payload.options) throw new PhiPasskeyCeremonyError(messages.failed);
        options = reply.payload.options;
        preparedRef.current = { options, preparedAt: Date.now() };
      }
      options ??= await requestPhiPasskeyOptions(passkeyPaths.options, messages, { signal });
      setProving(null);
      // An enrolment keeps its options until the browser made the passkey: asking again would ask the proof again.
      if (mode !== "enroll") preparedRef.current = null;
      const response = mode === "enroll"
        ? await createPhiPasskeyCredential(options, messages, { signal })
        : await getPhiPasskeyCredential(options, messages, { signal });
      if (signal.aborted) return;
      // The rest is Core's answer, which the step waits for as for any other.
      ceremonyRef.current = null;
      setAsking(false);
      preparedRef.current = null;
      const payload = await verifyPhiPasskeyCredential<CompletedStep>(passkeyPaths.verify, { response }, messages);
      if (payload.complete !== true && !readNextStep(payload)) throw new PhiPasskeyCeremonyError(messages.failed);
      // A passkey gets codes only where the account had none to use.
      await finish(payload, labels.passkey.added, false);
    } catch (caught) {
      if (signal.aborted) return;
      setError(caught instanceof Error ? caught.message : messages.failed);
      // A next try gets options of its own, asked for now rather than on the click.
      if (!preparedRef.current) prepare();
    } finally {
      // Whoever left the ceremony has said what the step does now.
      if (!signal.aborted) {
        ceremonyRef.current = null;
        setAsking(false);
        setBusy(false);
      }
    }
  }

  if (recovery) {
    return (
      <PhiFlexControl vertical gap="middle">
        <PhiAlertControl
          level="success"
          showIcon
          title={recovery.title}
          description={recovery.replaced
            ? `${labels.recovery.description} ${labels.recovery.replaced}`
            : labels.recovery.description}
        />
        <PhiAuthRecoveryCodeList codes={recovery.codes} />
        <PhiButtonControl
          type="primary"
          onClick={() => recovery.step
            ? onWorkflow(recovery.step)
            : void onComplete({ area: recovery.area, next: recovery.next })}
          label={labels.recovery.acknowledge}
        />
      </PhiFlexControl>
    );
  }

  const startOverLink = onStartOver ? (
    <PhiButtonControl type="link" disabled={busy && !asking} onClick={() => void startOver()} label={labels.startOver} />
  ) : null;

  if (mode === "enroll") {
    // Where an email code does not do, the title says what does.
    const strongTitle = !offersEmail && methodKeys.includes("passkey") ? labels.strongFactorTitle : null;
    if (proving) {
      const retry = (proof: PhiAuthProof | null) => void (proving.action === "totp"
        ? startEnrollment(proof)
        : proving.action === "email" ? startEmailEnrollment(proof) : runPasskey(proof));
      return (
        <PhiFlexControl vertical gap="middle">
          {/* What is being set up stays in view: the step stands where the choice and the setup stood. */}
          <PhiTypographyControl presentation="title" level={4}>
            {proving.action === "totp"
              ? labels.enroll.title
              : proving.action === "email" ? labels.email.title : labels.passkey.setUp}
          </PhiTypographyControl>
          {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
          <PhiAuthProofStep step={proving.step} labels={proofLabels} busy={busy} onProof={retry} />
          {proving.step.kind === "failed" ? <PhiButtonControl onClick={() => retry(null)} label={labels.passkey.retry} /> : null}
          {startOverLink}
        </PhiFlexControl>
      );
    }
    if (enrolWith === "email" && emailSent) {
      return (
        <PhiFlexControl vertical gap="middle">
          <PhiTypographyControl presentation="title" level={4}>{labels.email.title}</PhiTypographyControl>
          <PhiAuthEmailCodeStep purpose="enrolment" sent={emailSent} signIn labels={labels} onSubmit={submitEmailCode} />
          {startOverLink}
        </PhiFlexControl>
      );
    }
    // More than one way to meet the requirement: the choice comes first, the chosen set-up after it.
    if ((offersPasskey || offersEmail) && enrolWith === null) {
      return (
        <PhiFlexControl vertical gap="middle" align="center">
          <PhiTypographyControl presentation="title" level={4}>{strongTitle ?? labels.passkey.chooseTitle}</PhiTypographyControl>
          <PhiTypographyControl presentation="paragraph" type="secondary">{labels.passkey.chooseIntro}</PhiTypographyControl>
          {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
          {offersPasskey ? (
            <PhiButtonControl type="primary" loading={busy} onClick={() => void runPasskey()} label={labels.passkey.setUp} />
          ) : null}
          {offersTotp ? (
            <PhiButtonControl
              type={offersPasskey ? "default" : "primary"}
              disabled={busy}
              onClick={() => void startEnrollment()}
              label={labels.enroll.title}
            />
          ) : null}
          {offersEmail ? (
            <PhiButtonControl disabled={busy} onClick={() => void startEmailEnrollment()} label={labels.email.setUp} />
          ) : null}
          {startOverLink}
        </PhiFlexControl>
      );
    }
    return (
      <PhiFlexControl vertical gap="middle" align="center">
        <PhiTypographyControl presentation="title" level={4}>
          {enrolWith === null && strongTitle ? strongTitle : labels.enroll.title}
        </PhiTypographyControl>
        <PhiTypographyControl presentation="paragraph" type="secondary">
          {labels.enroll.intro}
        </PhiTypographyControl>
        {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
        {!enrollment ? (
          <PhiButtonControl type="primary" loading={busy} onClick={() => void startEnrollment()} label={labels.enroll.start} />
        ) : (
          <>
            <PhiQrCodeControl value={enrollment.otpauthUri} type="svg" />
            <PhiTypographyControl copyable code>{enrollment.manualKey}</PhiTypographyControl>
            <PhiOtpControl
              ariaLabel={labels.enroll.codeAriaLabel}
              length={6}
              value={code}
              onChange={setCode}
              disabled={busy}
            />
            <PhiButtonControl
              type="primary"
              loading={busy}
              disabled={!/^\d{6}$/.test(code)}
              onClick={() => void submitCode()}
              label={labels.verify}
            />
          </>
        )}
        {startOverLink}
      </PhiFlexControl>
    );
  }

  // The code input is the authenticator's or, asked for, the recovery code's; a passkey is a button, and
  // the emailed code (only ever asked alone) has its own step.
  const codeInput = recoveryMode || offersTotp;
  return (
    <PhiFlexControl vertical gap="middle">
      <PhiTypographyControl presentation="title" level={4}>{labels.challenge.title}</PhiTypographyControl>
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      {offersEmail && !recoveryMode ? (
        <PhiAuthEmailCodeStep purpose="sign-in" signIn labels={labels} onSubmit={submitEmailCode} />
      ) : null}
      {offersPasskey && !recoveryMode ? (
        <PhiButtonControl type="primary" loading={busy} onClick={() => void runPasskey()} label={labels.passkey.use} />
      ) : null}
      {codeInput ? (
        <>
          <PhiTextControl
            value={code}
            inputType={recoveryMode ? "text" : "digits"}
            autoComplete="one-time-code"
            maxLength={recoveryMode ? 11 : 6}
            placeholder={recoveryMode ? labels.challenge.recoveryPlaceholder : labels.challenge.codePlaceholder}
            allowClear={false}
            onChange={(nextValue) => setCode(nextValue ?? "")}
            onPressEnter={() => { if (code && !busy) void submitCode(); }}
            disabled={busy}
          />
          <PhiButtonControl
            type={offersPasskey && !recoveryMode ? "default" : "primary"}
            loading={busy}
            onClick={() => void submitCode()}
            label={labels.verify}
          />
        </>
      ) : null}
      {offersRecovery ? <PhiButtonControl
        type="link"
        onClick={toggleRecovery}
        label={recoveryMode
          ? offersEmail ? labels.email.title : offersTotp ? labels.challenge.useAuthenticator : labels.passkey.use
          : labels.challenge.useRecovery}
      /> : null}
      {startOverLink}
    </PhiFlexControl>
  );
}
