"use client";

import { useEffect, useRef, useState } from "react";

import { PhiAlertControl } from "../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../components/controls/phi-flex-control";
import { usePhiFormFieldGroupAria } from "../../../components/controls/phi-labeled-control";
import { PhiTypographyControl } from "../../../components/controls/phi-typography-control";
import { resolvePhiFormText } from "../../../components/forms/form-descriptor-contract";
import type { PhiFormFieldProviderProps } from "../../../components/forms/form-provider-registry";
import type { PhiAuthPasskeyMessages } from "../../../components/widgets/label-types/auth-workflow";
import { requestPhiJson } from "../../../helpers/client-json-request";
import { isPhiRecord } from "../../../helpers/is-record";
import type { PhiFormTextDescriptor } from "../../../types/form-descriptor";
import { getPhiPasskeyCredential, readFreshPhiPasskeyOptions } from "./passkey-ceremony";
import { usePhiAuthResetProofOffer } from "./reset-proof-offer";

const OPTIONS_PATH = "/api/auth/password/reset/passkey-options";
/** How long Core keeps a passkey challenge; an answer older than that proves nothing any more. */
const CHALLENGE_LIFETIME_MS = 5 * 60 * 1000;

/**
 * The passkey proof of a password reset. Core says whether the link's account needs one; where it does not,
 * nothing is drawn. The options are asked for as the field appears, so the click opens the browser's prompt
 * at once, and what the browser answered is the field's value. It answers one submit: a refused one and an
 * expired challenge drop it, so the person confirms again without reloading.
 */
export function PhiAuthResetProofControl({
  field, value, onChange, disabled, labels, formConfig, formContext, size,
}: PhiFormFieldProviderProps) {
  const token = formContext?.getValues().token;
  const groupAria = usePhiFormFieldGroupAria();
  const issuedAtRef = useRef(0);
  const disabledRef = useRef(disabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const text = (entry: unknown) =>
    resolvePhiFormText(entry as PhiFormTextDescriptor, labels, formConfig);
  const config = field.config ?? {};
  const errors = isPhiRecord(config.errors) ? config.errors : {};
  const messages = Object.fromEntries(
    Object.entries(errors).map(([key, entry]) => [key, text(entry)]),
  ) as PhiAuthPasskeyMessages;

  async function loadOptions(): Promise<unknown> {
    const reply = await requestPhiJson<{ options?: unknown }>(OPTIONS_PATH, {
      method: "POST",
      csrf: true,
      csrfUnavailableMessage: messages.failed,
      body: { token },
    });
    // A link that opens nothing is the submit's to say.
    return reply.ok ? reply.payload?.options ?? null : null;
  }

  const { needed, preparedRef, prepare } = usePhiAuthResetProofOffer(token, loadOptions);
  const held = typeof value === "string" && value !== "";

  function drop() {
    onChange?.("");
    void prepare();
  }

  // The Form disables its fields while a submit is under way. One that leaves this field standing with its
  // answer was refused, and the challenge behind the answer is spent.
  useEffect(() => {
    const submitEnded = disabledRef.current && !disabled;
    disabledRef.current = disabled;
    if (submitEnded && held) drop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  useEffect(() => {
    if (!held) return undefined;
    const timer = setTimeout(() => {
      setError(messages.expired);
      drop();
    }, Math.max(0, issuedAtRef.current + CHALLENGE_LIFETIME_MS - Date.now()));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held]);

  // Given up with the field: a page left while the browser asks takes the prompt with it.
  const ceremonyRef = useRef<AbortController | null>(null);
  useEffect(() => () => ceremonyRef.current?.abort(), []);

  async function confirm() {
    const { signal } = ceremonyRef.current = new AbortController();
    setBusy(true);
    setError(null);
    try {
      const prepared = readFreshPhiPasskeyOptions(preparedRef.current);
      issuedAtRef.current = prepared ? preparedRef.current!.preparedAt : Date.now();
      const options = prepared ?? await loadOptions();
      // A challenge answers once, so the next press asks for a new one.
      preparedRef.current = null;
      if (!options) throw new Error(messages.failed);
      onChange?.(JSON.stringify(await getPhiPasskeyCredential(options, messages, { signal })));
    } catch (caught) {
      if (signal.aborted) return;
      setError(caught instanceof Error ? caught.message : messages.failed);
    } finally {
      setBusy(false);
    }
  }

  if (!needed) return null;
  if (held) {
    return (
      <PhiFlexControl vertical {...groupAria}>
        <PhiAlertControl level="success" showIcon title={text(config.done)} />
      </PhiFlexControl>
    );
  }
  return (
    <PhiFlexControl vertical gap="small" align="start" {...groupAria}>
      <PhiTypographyControl presentation="paragraph" type="secondary">{text(config.hint)}</PhiTypographyControl>
      {error ? <PhiAlertControl level="error" showIcon title={error} /> : null}
      <PhiButtonControl size={size} disabled={disabled} loading={busy} onClick={() => void confirm()} label={text(config.button)} />
    </PhiFlexControl>
  );
}
