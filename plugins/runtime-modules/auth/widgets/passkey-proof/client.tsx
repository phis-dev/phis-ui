"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiOtpControl } from "../../../../../components/controls/phi-otp-control";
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
import { fetchPhiSharedRead } from "../../../../../helpers/shared-pending-read";
import { requestPhiLogout } from "../../../../../helpers/logout";
import {
  getPhiPasskeyCredential,
  type PhiPreparedPasskeyOptions,
  readFreshPhiPasskeyOptions,
} from "../../passkey-ceremony";
import type { PhiAuthProofLabels } from "../../proof/labels";
import { usePhiWebAuthnSupported } from "../../webauthn-support";
import type { PhiAuthPasskeyProofWidgetConfig } from "./config";

export type PhiAuthPasskeyProofWidgetLabels = {
  intro: string;
  passkeyConfirmed: string;
  secondFactorRequired: string;
  factorTooNew: string;
  proof: PhiAuthProofLabels;
};

const SECURITY_PATH = "/api/auth/account/security";
const OPTIONS_PATH = "/api/auth/account/tokens/options";

type Offers = {
  totp: boolean;
  /** Core's challenge for the account's passkeys; `null` where it offers none. */
  passkey: PhiPreparedPasskeyOptions | null;
  /** Every passkey of the account was set up during this session. */
  tooNew: boolean;
};

type SecondFactorMethod = "totp" | "passkey";

/** What the account has and what the Site accepts: a method it has switched off is refused by the step-up. */
async function readSecondFactors(signal: AbortSignal) {
  const response = await fetchPhiSharedRead(SECURITY_PATH, signal);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !isPhiRecord(payload) || !Array.isArray(payload.factors)) throw new Error("security");
  const accepted = payload.secondFactorMethods;
  // The email code may stand in the list; a token is never made with it, so it is read past.
  if (!Array.isArray(accepted) || !accepted.every((method) => method === "totp" || method === "passkey" || method === "email-otp")) {
    throw new Error("security");
  }
  const methods = accepted as Array<SecondFactorMethod | "email-otp">;
  // Core's factor types: 1 a passkey, 2 an authenticator app.
  const factors = payload.factors.filter(isPhiRecord);
  return {
    totp: methods.includes("totp") && factors.some((factor) => factor.type === 2 && Boolean(factor.confirmedAt)),
    // Whether a passkey can be the proof at all: only then is Core asked for its challenge.
    passkey: methods.includes("passkey") && factors.some((factor) => factor.type === 1),
  };
}

async function readPasskeyOffer(): Promise<Pick<Offers, "passkey" | "tooNew">> {
  const reply = await requestPhiJson<{ options?: unknown; code?: unknown }>(OPTIONS_PATH, { method: "POST", csrf: true });
  if (reply.ok && reply.payload?.options) {
    return { passkey: { options: reply.payload.options, preparedAt: Date.now() }, tooNew: false };
  }
  if (reply.payload?.code === "factor_too_new") return { passkey: null, tooNew: true };
  if (reply.payload?.code === "second_factor_required") return { passkey: null, tooNew: false };
  throw new Error("options");
}

/**
 * The second factor a member token is made with: an authenticator code typed, or a passkey confirmed. What
 * was given goes to the Form beside it (`factor`), which sends it with the token's name and scopes.
 */
export function PhiAuthPasskeyProofWidgetClient({
  config,
  labels,
}: {
  config: PhiAuthPasskeyProofWidgetConfig;
  labels: PhiAuthPasskeyProofWidgetLabels;
}) {
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  const webAuthn = usePhiWebAuthnSupported();
  const [offers, setOffers] = useState<Offers | null>(null);
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);

  const give = useCallback((factor: Record<string, unknown> | null) => {
    emitPhiSignalCapability(emitSignal, emitRoutes, "factor", { values: { factor } }, createPhiSignalCorrelationId());
  }, [emitRoutes, emitSignal]);

  useEffect(() => {
    const controller = new AbortController();
    readSecondFactors(controller.signal).then(async (security) => {
      if (controller.signal.aborted) return;
      const offer = security.passkey ? await readPasskeyOffer() : { passkey: null, tooNew: false };
      if (controller.signal.aborted) return;
      preparedRef.current = offer.passkey;
      setOffers({ totp: security.totp, ...offer });
    }).catch(() => {
      if (!controller.signal.aborted) setError(labels.proof.failed);
    });
    return () => controller.abort();
  }, [labels.proof.failed]);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "rejected" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action &&
      candidate.valueSchema === signal.valueSchema);
    if (!route) return;
    // The challenge is spent once Core saw an answer to it, and a code works once.
    setConfirmed(false);
    setCode("");
    give(null);
    if (offers?.passkey) {
      readPasskeyOffer().then((offer) => { preparedRef.current = offer.passkey; }, () => undefined);
    }
  }, [give, identity.receiver, listenRoutes, offers?.passkey]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  // Given up with the Widget: a dialog closed over the browser's prompt takes the prompt with it.
  const ceremonyRef = useRef<AbortController | null>(null);
  useEffect(() => () => ceremonyRef.current?.abort(), []);

  async function confirmPasskey() {
    const { signal } = ceremonyRef.current = new AbortController();
    setBusy(true);
    setError(null);
    try {
      let options = readFreshPhiPasskeyOptions(preparedRef.current);
      if (!options) options = (await readPasskeyOffer()).passkey?.options;
      if (!options) throw new Error(labels.proof.passkeyErrors.failed);
      preparedRef.current = null;
      const response = await getPhiPasskeyCredential(options, labels.proof.passkeyErrors, { signal });
      give({ method: "passkey", response });
      setCode("");
      setConfirmed(true);
    } catch (caught) {
      if (signal.aborted) return;
      setError(caught instanceof Error ? caught.message : labels.proof.passkeyErrors.failed);
    } finally {
      setBusy(false);
    }
  }

  function changeCode(next: string) {
    setCode(next);
    setConfirmed(false);
    give(/^\d{6}$/.test(next) ? { method: "totp", code: next } : null);
  }

  async function signInAgain() {
    setBusy(true);
    try {
      await requestPhiLogout();
      window.location.reload();
    } catch {
      setError(labels.proof.signOutFailed);
      setBusy(false);
    }
  }

  if (!offers) {
    return error
      ? <PhiAlertControl level="error" showIcon title={error} />
      : <PhiSkeletonControl lines={2} />;
  }
  const offersPasskey = Boolean(offers.passkey) && webAuthn;
  if (!offers.totp && !offersPasskey) {
    return (
      <PhiFlexControl vertical gap="small" align="start">
        <PhiAlertControl level="info" showIcon title={offers.tooNew ? labels.factorTooNew : labels.secondFactorRequired} />
        {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
        {offers.tooNew
          ? <PhiButtonControl type="primary" loading={busy} onClick={() => void signInAgain()} label={labels.proof.signIn} />
          : null}
      </PhiFlexControl>
    );
  }
  return (
    <PhiFlexControl vertical gap="small" align="start">
      <PhiTypographyControl presentation="paragraph" type="secondary">{labels.intro}</PhiTypographyControl>
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      {offersPasskey ? (
        confirmed
          ? <PhiAlertControl level="success" showIcon title={labels.passkeyConfirmed} />
          : <PhiButtonControl loading={busy} onClick={() => void confirmPasskey()} label={labels.proof.confirmPasskey} />
      ) : null}
      {offers.totp ? (
        <PhiFlexControl vertical gap="small" align="start">
          {/* The cells draw no words of their own; no Form holds them, so the caption stands here. */}
          <PhiTypographyControl>{labels.proof.code}</PhiTypographyControl>
          <PhiOtpControl ariaLabel={labels.proof.code} length={6} value={code} onChange={changeCode} />
        </PhiFlexControl>
      ) : null}
    </PhiFlexControl>
  );
}
