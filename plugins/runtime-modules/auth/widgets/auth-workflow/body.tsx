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
import type { PhiAuthSecondFactorMethodKey } from "../../../../../types/auth-manifest";
import { readPhiJsonError, requestPhiJson } from "../../../../../helpers/client-json-request";
import { usePhiWebAuthnSupported } from "../../webauthn-support";
import { PhiAuthRecoveryCodeList } from "../../recovery-code-list";
import {
  createPhiPasskeyCredential,
  getPhiPasskeyCredential,
  PhiPasskeyCeremonyError,
  preparePhiPasskeyOptions,
  readFreshPhiPasskeyOptions,
  requestPhiPasskeyOptions,
  verifyPhiPasskeyCredential,
  type PhiPreparedPasskeyOptions,
} from "../../passkey-ceremony";

type Enrollment = {
  factorId: string;
  manualKey: string;
  otpauthUri: string;
};

/** Core's answer to a finished second step: `complete`, where to go, and the codes of a first factor. */
type CompletedStep = {
  complete?: boolean;
  area?: string;
  next?: string;
  recoveryCodes?: string[];
};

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
  onComplete,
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
  onComplete: (payload: { area: string | null; next: string }) => Promise<void> | void;
  /**
   * Gives up a sign-in that waits for this step. Only the sign-in passes it: somebody adding a factor in
   * their settings is signed in and has nothing to abandon.
   */
  onStartOver?: () => Promise<void>;
}) {
  const webAuthn = usePhiWebAuthnSupported();
  const offersTotp = methodKeys.includes("totp");
  const offersPasskey = methodKeys.includes("passkey") && webAuthn;
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  /** The enrolment's choice once made; without a passkey on offer there is nothing to choose. */
  const [enrolWith, setEnrolWith] = useState<"totp" | null>(null);
  const [code, setCode] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<{
    title: string;
    codes: string[];
    area: string | null;
    next: string;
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

  async function startOver() {
    setBusy(true);
    setError(null);
    try {
      await onStartOver?.();
    } catch {
      setError(labels.errors.signOutFailed);
      setBusy(false);
    }
  }

  async function finish(payload: CompletedStep, title: string) {
    const area = payload.area?.trim() || null;
    const next = payload.next ?? fallbackNext;
    if (Array.isArray(payload.recoveryCodes) && payload.recoveryCodes.length > 0) {
      setRecovery({ title, codes: payload.recoveryCodes, area, next });
      return;
    }
    await onComplete({ area, next });
  }

  async function startEnrollment() {
    setEnrolWith("totp");
    setBusy(true);
    setError(null);
    try {
      const { ok, payload } = await requestPhiJson<Enrollment>("/api/auth/workflow/totp/enroll", {
        method: "POST",
        csrf: true,
      });
      if (!ok || !payload?.factorId || !payload.otpauthUri) {
        throw new Error(readPhiJsonError(payload, labels.errors.setupFailed));
      }
      setEnrollment(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.setupFailed);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    setBusy(true);
    setError(null);
    try {
      const enrolling = mode === "enroll";
      const { ok, payload } = await requestPhiJson<CompletedStep>(
        enrolling ? "/api/auth/workflow/totp/confirm" : "/api/auth/workflow/verify",
        {
          method: "POST",
          body: enrolling
            ? { factorId: enrollment?.factorId, code }
            : { methodKey: recoveryMode ? "recovery-code" : "totp", code },
          csrf: true,
        },
      );
      // Core answers `{ complete: true, area, next }`; nothing else finishes the step.
      if (!ok || payload?.complete !== true) {
        throw new Error(readPhiJsonError(payload, labels.errors.verifyFailed));
      }
      await finish(payload, labels.recovery.title);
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
  async function runPasskey() {
    setBusy(true);
    setError(null);
    const messages = labels.passkey.errors;
    try {
      const options = readFreshPhiPasskeyOptions(preparedRef.current) ??
        await requestPhiPasskeyOptions(passkeyPaths.options, messages);
      preparedRef.current = null;
      const response = mode === "enroll"
        ? await createPhiPasskeyCredential(options, messages)
        : await getPhiPasskeyCredential(options, messages);
      const payload = await verifyPhiPasskeyCredential<CompletedStep>(passkeyPaths.verify, { response }, messages);
      if (payload.complete !== true) throw new PhiPasskeyCeremonyError(messages.failed);
      await finish(payload, labels.passkey.added);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : messages.failed);
      // A next try gets options of its own, asked for now rather than on the click.
      prepare();
    } finally {
      setBusy(false);
    }
  }

  if (recovery) {
    return (
      <PhiFlexControl vertical gap="middle">
        <PhiAlertControl
          level="success"
          showIcon
          title={recovery.title}
          description={labels.recovery.description}
        />
        <PhiAuthRecoveryCodeList codes={recovery.codes} />
        <PhiButtonControl
          type="primary"
          onClick={() => void onComplete({ area: recovery.area, next: recovery.next })}
          label={labels.recovery.acknowledge}
        />
      </PhiFlexControl>
    );
  }

  const startOverLink = onStartOver ? (
    <PhiButtonControl type="link" disabled={busy} onClick={() => void startOver()} label={labels.startOver} />
  ) : null;

  if (mode === "enroll") {
    // Two ways to meet the Site's requirement: the choice comes first, the authenticator's setup after it.
    if (offersPasskey && enrolWith === null) {
      return (
        <PhiFlexControl vertical gap="middle" align="center">
          <PhiTypographyControl presentation="title" level={4}>{labels.passkey.chooseTitle}</PhiTypographyControl>
          <PhiTypographyControl presentation="paragraph" type="secondary">{labels.passkey.chooseIntro}</PhiTypographyControl>
          {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
          <PhiButtonControl type="primary" loading={busy} onClick={() => void runPasskey()} label={labels.passkey.setUp} />
          {offersTotp ? (
            <PhiButtonControl disabled={busy} onClick={() => void startEnrollment()} label={labels.enroll.title} />
          ) : null}
          {startOverLink}
        </PhiFlexControl>
      );
    }
    return (
      <PhiFlexControl vertical gap="middle" align="center">
        <PhiTypographyControl presentation="title" level={4}>{labels.enroll.title}</PhiTypographyControl>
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

  // The code input is the authenticator's or, asked for, the recovery code's; a passkey is a button.
  const codeInput = recoveryMode || offersTotp;
  return (
    <PhiFlexControl vertical gap="middle">
      <PhiTypographyControl presentation="title" level={4}>{labels.challenge.title}</PhiTypographyControl>
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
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
        onClick={() => {
          setRecoveryMode((current) => !current);
          setCode("");
          setError(null);
        }}
        label={recoveryMode
          ? offersTotp ? labels.challenge.useAuthenticator : labels.passkey.use
          : labels.challenge.useRecovery}
      /> : null}
      {startOverLink}
    </PhiFlexControl>
  );
}
