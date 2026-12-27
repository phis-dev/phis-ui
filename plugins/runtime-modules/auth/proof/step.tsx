"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiOtpControl } from "../../../../components/controls/phi-otp-control";
import { PhiTextControl } from "../../../../components/controls/phi-text-control";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { requestPhiLogout } from "../../../../helpers/logout";
import { formatPhiTranslation } from "../../../../helpers/translation-format";
import {
  getPhiPasskeyCredential,
  preparePhiPasskeyOptions,
  readFreshPhiPasskeyOptions,
  requestPhiPasskeyOptions,
  type PhiPreparedPasskeyOptions,
} from "../passkey-ceremony";
import { usePhiWebAuthnSupported } from "../webauthn-support";
import type { PhiAuthProofLabels } from "./labels";
import {
  PHI_AUTH_PROOF_PASSKEY_OPTIONS_PATH,
  type PhiAuthProof,
  type PhiAuthProofProblem,
  type PhiAuthProofStepState,
} from "./request";

function readProblemText(labels: PhiAuthProofLabels, problem: PhiAuthProofProblem) {
  if (problem.kind === "password") return labels.wrongPassword;
  if (problem.kind === "factor") return labels.wrongFactor;
  return problem.seconds === null
    ? labels.tooMany
    : formatPhiTranslation(labels.tooManyWait, [String(problem.seconds)]);
}

/**
 * What Core asks before a factor is added, drawn where the action was asked for: one way to confirm for
 * each of `methods`, or the way to sign in again or to change the password first. The caller repeats its
 * call with what `onProof` hands it.
 */
export function PhiAuthProofStep({
  step,
  labels,
  busy,
  onProof,
}: {
  step: PhiAuthProofStepState;
  labels: PhiAuthProofLabels;
  busy: boolean;
  onProof: (proof: PhiAuthProof) => void;
}) {
  const webAuthn = usePhiWebAuthnSupported();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const methods = step.kind === "proof" ? step.methods : [];
  const offersPasskey = methods.includes("passkey") && webAuthn;

  // Options asked for as the button appears, so the click opens the browser's prompt at once.
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);
  const prepare = useCallback((signal?: AbortSignal) => {
    preparedRef.current = null;
    preparePhiPasskeyOptions(PHI_AUTH_PROOF_PASSKEY_OPTIONS_PATH, labels.passkeyErrors, signal ? { signal } : {}).then(
      (prepared) => { preparedRef.current = prepared; },
      () => undefined,
    );
  }, [labels.passkeyErrors]);
  useEffect(() => {
    if (!offersPasskey) return undefined;
    const controller = new AbortController();
    prepare(controller.signal);
    return () => controller.abort();
  }, [offersPasskey, prepare]);

  // Given up with the step: what the browser answers after it left would prove nothing to anybody.
  const ceremonyRef = useRef<AbortController | null>(null);
  useEffect(() => () => ceremonyRef.current?.abort(), []);

  async function confirmWithPasskey() {
    const { signal } = ceremonyRef.current = new AbortController();
    setWorking(true);
    setError(null);
    try {
      const options = readFreshPhiPasskeyOptions(preparedRef.current) ??
        await requestPhiPasskeyOptions(PHI_AUTH_PROOF_PASSKEY_OPTIONS_PATH, labels.passkeyErrors);
      preparedRef.current = null;
      const response = await getPhiPasskeyCredential(options, labels.passkeyErrors, { signal });
      onProof({ factor: { method: "passkey", response } });
    } catch (caught) {
      if (!signal.aborted) setError(caught instanceof Error ? caught.message : labels.passkeyErrors.failed);
    } finally {
      // A next try needs a challenge of its own: this one is spent once Core saw an answer to it.
      if (!signal.aborted) prepare();
      setWorking(false);
    }
  }

  async function signInAgain() {
    setWorking(true);
    setError(null);
    try {
      await requestPhiLogout();
      // The Area refuses the signed-out visitor this Page and sends them to sign in, with the way back.
      window.location.reload();
    } catch {
      setError(labels.signOutFailed);
      setWorking(false);
    }
  }

  const disabled = busy || working;
  const problem = (step.kind === "proof" || step.kind === "failed") && step.problem
    ? readProblemText(labels, step.problem)
    : null;
  const message = error ?? problem ?? (step.kind === "failed" ? step.message ?? labels.failed : null);
  const alert = message ? <PhiAlertControl level="error" showIcon title={message} /> : null;

  if (step.kind === "sign-in" || step.kind === "password-change") {
    return (
      <PhiFlexControl vertical gap="small" align="start">
        <PhiAlertControl
          level="info"
          showIcon
          title={step.kind === "sign-in" ? labels.signInNeeded : labels.passwordChangeNeeded}
        />
        {alert}
        <PhiButtonControl
          type="primary"
          loading={working}
          // A Page a password change is owed on asks for it as it loads.
          onClick={() => step.kind === "sign-in" ? void signInAgain() : window.location.reload()}
          label={step.kind === "sign-in" ? labels.signIn : labels.changePassword}
        />
      </PhiFlexControl>
    );
  }
  if (step.kind === "failed") return alert;

  return (
    <PhiFlexControl vertical gap="middle">
      <PhiTypographyControl presentation="paragraph" type="secondary">{labels.intro}</PhiTypographyControl>
      {alert}
      {!webAuthn && methods.length === 1 && methods[0] === "passkey"
        ? <PhiAlertControl level="info" showIcon title={labels.passkeyUnsupported} />
        : null}
      {offersPasskey ? (
        <PhiButtonControl type="primary" loading={working} disabled={busy} onClick={() => void confirmWithPasskey()} label={labels.confirmPasskey} />
      ) : null}
      {methods.includes("totp") ? (
        <PhiFlexControl vertical gap="small" align="start">
          <PhiOtpControl ariaLabel={labels.code} length={6} value={code} onChange={setCode} disabled={disabled} />
          <PhiButtonControl
            loading={busy}
            disabled={disabled || !/^\d{6}$/.test(code)}
            onClick={() => { setError(null); onProof({ factor: { method: "totp", code } }); setCode(""); }}
            label={labels.confirmCode}
          />
        </PhiFlexControl>
      ) : null}
      {methods.includes("password") ? (
        <PhiFlexControl vertical gap="small" align="start">
          <PhiTextControl
            presentation="password"
            autoComplete="current-password"
            ariaLabel={labels.password}
            placeholder={labels.password}
            allowClear={false}
            value={password}
            disabled={disabled}
            onChange={(next) => setPassword(next ?? "")}
            onPressEnter={() => { if (password) { setError(null); onProof({ password }); } }}
          />
          <PhiButtonControl
            loading={busy}
            disabled={disabled || !password}
            onClick={() => { setError(null); onProof({ password }); }}
            label={labels.confirmPassword}
          />
        </PhiFlexControl>
      ) : null}
    </PhiFlexControl>
  );
}
