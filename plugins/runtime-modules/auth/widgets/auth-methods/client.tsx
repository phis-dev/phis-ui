"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { usePhiRuntimePageConditionState } from "../../../../../components/runtime/runtime-page-condition-state";
import { normalizeLoginRedirectTarget } from "../../../../../components/widgets/login-redirect";
import type { PhiPublicAuthManifest } from "../../../../../types/auth-manifest";
import { PhiDividerControl } from "../../../../../components/controls/phi-divider-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PHI_SPACE } from "../../../../../theme/antd-css-var-contract";
import { PHI_LAYOUT } from "../../../../../theme/phi-tokens";
import { PhiIcon } from "../../../../../components/shell/phi-icon";
import { readPhiJsonError, requestPhiJson } from "../../../../../helpers/client-json-request";
import type { PhiAuthPasskeyMessages } from "../../../../../components/widgets/label-types/auth-workflow";
import { createPhiSignalCorrelationId, usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import { readPhiRuntimeConditionStateSignalValue } from "../../../../../types/runtime-condition";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignalRouteSet } from "../../../../../types/signals";
import { PHI_AUTH_MACHINE_STATEMENTS } from "../../machine";
import { usePhiWebAuthnSupported } from "../../webauthn-support";
import {
  getPhiPasskeyCredential,
  PHI_PASSKEY_OPTIONS_FRESH_MS,
  PHI_PASSKEY_SUGGESTION_RELEASE_MS,
  PhiPasskeyCeremonyError,
  preparePhiPasskeyOptions,
  readFreshPhiPasskeyOptions,
  requestPhiPasskeyOptions,
  verifyPhiPasskeyCredential,
  type PhiPreparedPasskeyOptions,
} from "../../passkey-ceremony";

type PhiAuthMethod = PhiPublicAuthManifest["methods"][number];

export type PhiAuthMethodsWidgetClientProps = {
  /** The external providers: each a round trip to another site's login. */
  methods: PhiAuthMethod[];
  /** Passwordless sign-in with a passkey, where the Site offers it; its `startPath` asks Core for options. */
  passkey: PhiAuthMethod | null;
  /** Whether a password form stands above this, which is the only reason to draw a separator. */
  withSeparator: boolean;
  signalRoutes?: PhiSignalRouteSet | null;
  labels: {
    separator: string;
    failed: string;
    unavailable: string;
    passkey: {
      signIn: string;
      disabled: string;
      tooManyAttempts: string;
      accountDisabled: string;
      errors: PhiAuthPasskeyMessages;
    };
  };
};

const PASSKEY_VERIFY_PATH = "/api/auth/passkey/login/verify";

export function PhiAuthMethodsWidgetClient({
  methods,
  passkey,
  withSeparator,
  signalRoutes,
  labels,
}: PhiAuthMethodsWidgetClientProps) {
  const page = usePhiRuntimePageConditionState();
  const [startingMethod, setStartingMethod] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const emitRoutes = useMemo(() => signalRoutes?.emits ?? [], [signalRoutes?.emits]);
  const listenRoutes = useMemo(() => signalRoutes?.listens ?? [], [signalRoutes?.listens]);
  const webAuthn = usePhiWebAuthnSupported();
  const passkeyOffered = passkey !== null && webAuthn;
  /*
   * The passkey button stands wherever the browser can sign in with one, beside the suggestion in the
   * email field (Conditional UI) where the browser offers that too: the large providers show both, and
   * the suggestion alone was not found (owner, 2026-12-16; replaces the 2026-12-10 button-only-without-
   * suggestion rule).
   */
  const passkeyButton = passkeyOffered;
  const next = normalizeLoginRedirectTarget(page.query.next) ?? page.path;

  /*
   * Core's door for a passkey refuses in its own words when it is closed or busy; the passkey's own
   * refusals are the ceremony's (`readPhiPasskeyRefusal`).
   */
  const passkeyLabels = labels.passkey;
  const refusal = useCallback((payload: unknown, status: number) => {
    const code = payload && typeof payload === "object" ? (payload as { code?: unknown }).code : null;
    if (status === 429 || code === "too_many_attempts") return passkeyLabels.tooManyAttempts;
    if (code === "method_disabled") return passkeyLabels.disabled;
    if (code === "account_disabled") return passkeyLabels.accountDisabled;
    return null;
  }, [passkeyLabels]);

  /*
   * A passkey sign-in reports what Core answered the way the password Form reports its own, to the Auth
   * Controller, which decides where a finished sign-in goes. Nothing here navigates.
   */
  const finishPasskey = useCallback(async (response: Record<string, unknown>) => {
    const payload = await verifyPhiPasskeyCredential(PASSKEY_VERIFY_PATH, { response }, passkeyLabels.errors, refusal);
    emitPhiSignalCapability(emitSignal, emitRoutes, "submitSuccess", { ok: true, status: 200, payload }, createPhiSignalCorrelationId());
  }, [emitRoutes, emitSignal, passkeyLabels.errors, refusal]);

  /*
   * The options of the sign-in this page offers, asked for once it shows the button, and the passkey
   * waiting in the email field's suggestions (Conditional UI) with them. Core spends a challenge only
   * when an answer arrives, so the button's click uses the same options after giving the suggestion up.
   * `round` starts it again: after a try from the button, after a password that did not go in, after a
   * suggested passkey Core did not take, and before the waiting challenge gets too old to answer.
   */
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);
  const waitingRef = useRef<AbortController | null>(null);
  // The waiting suggestion's whole run, which never rejects: the button waits for it to wind down.
  const waitingRunRef = useRef<Promise<void> | null>(null);
  const [round, setRound] = useState(0);
  const [passwordBusy, setPasswordBusy] = useState(false);
  /*
   * Where signing in stands past its first step: a second step runs (this Widget is hidden then, not
   * unmounted, so it has to be told), or it is done and the way on is loading.
   */
  const [stepRunning, setStepRunning] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const passkeyStartPath = passkey?.startPath ?? null;
  useEffect(() => {
    if (!passkeyOffered || !passkeyStartPath || passwordBusy || stepRunning || signedIn) return undefined;
    const waiting = new AbortController();
    waitingRef.current = waiting;
    let answered = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    waiting.signal.addEventListener("abort", () => clearTimeout(expiry), { once: true });
    const run = (async () => {
      const prepared = await preparePhiPasskeyOptions(passkeyStartPath, passkeyLabels.errors, { body: { next }, refusal, signal: waiting.signal });
      if (waiting.signal.aborted) return;
      preparedRef.current = prepared;
      const { isPhiPasskeyAutofillAvailable } = await import("../../webauthn");
      if (waiting.signal.aborted || !(await isPhiPasskeyAutofillAvailable())) return;
      expiry = setTimeout(() => setRound((current) => current + 1), PHI_PASSKEY_OPTIONS_FRESH_MS);
      const response = await getPhiPasskeyCredential(prepared.options, passkeyLabels.errors, {
        signal: waiting.signal,
        conditional: true,
      });
      answered = true;
      clearTimeout(expiry);
      preparedRef.current = null;
      setStartingMethod("passkey");
      await finishPasskey(response);
    })().catch((caught: unknown) => {
      // Given up on purpose -- for the button, the password Form or a page that left -- says nothing.
      if (waiting.signal.aborted || (caught instanceof PhiPasskeyCeremonyError && caught.quiet)) return;
      setStartingMethod(null);
      setError(caught instanceof Error ? caught.message : passkeyLabels.errors.failed);
      // The challenge is spent: a next pick from the suggestions needs a request of its own.
      if (answered) setRound((current) => current + 1);
    });
    waitingRunRef.current = run;
    return () => {
      waiting.abort();
      if (waitingRef.current === waiting) waitingRef.current = null;
    };
  }, [finishPasskey, next, passkeyLabels.errors, passkeyOffered, passkeyStartPath, passwordBusy, refusal, round, signedIn, stepRunning]);

  /*
   * The password Form is submitting (its `submitting` arrives as `busy`), or signing in left its first
   * step (the Auth machine's statements, sent here for `visibleWhen`): the waiting suggestion goes. No
   * scope is filtered: what is addressed here arrives in the scope the Widget is registered in.
   */
  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    if (signal.valueSchema === PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState) {
      const state = readPhiRuntimeConditionStateSignalValue(signal.value)?.state;
      const awaiting = state?.[PHI_AUTH_MACHINE_STATEMENTS.awaitingCredentials];
      if (typeof awaiting === "boolean") setStepRunning(!awaiting);
      const complete = state?.[PHI_AUTH_MACHINE_STATEMENTS.complete];
      if (typeof complete === "boolean") setSignedIn(complete);
      return;
    }
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "busy" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action);
    if (route) setPasswordBusy(signal.value === true);
  }, [identity.receiver, listenRoutes]), useMemo(() => ({
    channels: Array.from(new Set(["condition", ...listenRoutes.map((route) => route.channel)])),
  }), [listenRoutes]), identity.receiver);

  // The button's own ceremony, given up when the Widget goes (the Overlay closed, the page left).
  const ceremonyRef = useRef<AbortController | null>(null);
  useEffect(() => () => ceremonyRef.current?.abort(), []);

  async function signInWithPasskey() {
    if (!passkeyStartPath) return;
    // One request at a time: the suggestion waiting in the email field is given up for the prompt, and
    // the prompt waits until the browser has let go of it (Safari keeps a second request pending otherwise).
    waitingRef.current?.abort();
    setStartingMethod("passkey");
    setError(null);
    const ceremony = new AbortController();
    ceremonyRef.current = ceremony;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // No longer than the ceremony itself would wait for it: a run that never ends must not hold the button.
      await Promise.race([
        waitingRunRef.current,
        new Promise<void>((resolve) => { timer = setTimeout(resolve, PHI_PASSKEY_SUGGESTION_RELEASE_MS); }),
      ]);
      clearTimeout(timer);
      const options = readFreshPhiPasskeyOptions(preparedRef.current) ??
        await requestPhiPasskeyOptions(passkeyStartPath, passkeyLabels.errors, { body: { next }, refusal });
      preparedRef.current = null;
      await finishPasskey(await getPhiPasskeyCredential(options, passkeyLabels.errors, { signal: ceremony.signal }));
    } catch (caught) {
      if (ceremony.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : passkeyLabels.errors.failed);
      setStartingMethod(null);
      setRound((current) => current + 1);
    } finally {
      clearTimeout(timer);
    }
  }

  async function startMethod(method: PhiAuthMethod) {
    waitingRef.current?.abort();
    setStartingMethod(method.methodKey);
    setError(null);
    try {
      /*
       * A button, not a Form: there is nothing to fill in, and the answer is an address off this Site
       * that only this click may follow (see below).
       */
      const { ok, payload } = await requestPhiJson<{ redirectUrl?: unknown }>(method.startPath, {
        method: "POST",
        body: { next },
        csrf: true,
        csrfUnavailableMessage: labels.unavailable,
      });
      if (!ok || typeof payload?.redirectUrl !== "string") {
        throw new Error(readPhiJsonError(payload, labels.failed));
      }
      /*
       * The one forward that does not go through the Runtime Controller, and the reason is the point of
       * that Controller: it refuses anything that is not a path on this Site, and this deliberately
       * leaves the Site. The address was minted by our own auth backend one line ago in answer to this
       * request -- it is not a value a page carried in, which is the case the refusal exists for.
       */
      window.location.assign(payload.redirectUrl);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : labels.failed);
      setStartingMethod(null);
      setRound((current) => current + 1);
    }
  }

  if (methods.length === 0 && !passkeyOffered) {
    return null;
  }

  // One width for every button, centred under the rule (see below).
  const buttonStyle = { maxWidth: PHI_LAYOUT.contentMaxNarrow, marginInline: "auto" } as const;

  /*
   * One slot, several things in it, so this Widget says how they stack.
   *
   * It used to hand the separator and the buttons to the slot as loose siblings and take whatever
   * direction the surrounding wrapper happened to have -- which put the first provider's button beside
   * the rule instead of under it. A Widget owns the arrangement inside its own leaf; the Layout owns
   * where the leaf goes ([LAYOUTING.md](../../../../../LAYOUTING.md)).
   */
  return (
    <PhiFlexControl vertical gap={PHI_SPACE.sm} style={{ width: "100%", minWidth: 0 }}>
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      {withSeparator && (passkeyButton || methods.length > 0) ? <PhiDividerControl plain>{labels.separator}</PhiDividerControl> : null}
      {passkeyButton && passkey ? (
        <PhiButtonControl
          key={passkey.methodKey}
          block
          icon={<PhiIcon name="antd:lock" />}
          loading={startingMethod === passkey.methodKey}
          disabled={signedIn || (startingMethod !== null && startingMethod !== passkey.methodKey)}
          onClick={() => void signInWithPasskey()}
          label={labels.passkey.signIn}
          style={buttonStyle}
        />
      ) : null}
      {methods.map((method) => (
        <PhiButtonControl
          key={method.methodKey}
          block
          icon={method.icon ? <PhiIcon name={method.icon} /> : undefined}
          loading={startingMethod === method.methodKey}
          disabled={startingMethod !== null && startingMethod !== method.methodKey}
          onClick={() => void startMethod(method)}
          label={method.label}
          /*
           * One width for every provider, centred under the rule. A row of sign-in buttons is read as a
           * set, and one of them wider than the next says they are different kinds of thing. The margin
           * centres rather than the stack does, because the rule and the error above want the column's
           * full width and would shrink to their own content if the stack centred everything.
           */
          style={buttonStyle}
        />
      ))}
    </PhiFlexControl>
  );
}
