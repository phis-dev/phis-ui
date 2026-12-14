"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhisSecretInstanceInfo, PhisSecretKindViewV1 } from "@phis/contracts/addon";

import { PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../helpers/cms-dialog";
import {
  createPhiSecretInstance,
  listPhiSecretKinds,
  mapPhiSecretInstanceNetworkError,
  replacePhiSecretInstance,
} from "../secrets/secret-instance-api";
import {
  buildPhiSecretInstanceFormDescriptor,
  buildPhiSecretInstanceFormValues,
  readPhiSecretInstanceFormRequest,
} from "../secrets/secret-instance-form";
import {
  PHI_SECRET_INSTANCE_DEFAULT_LABELS,
  fillPhiSecretInstanceText,
  type PhiSecretInstanceLabels,
} from "../secrets/secret-instance-labels";
import { PhiDialogControl } from "./phi-dialog-control";
import { PhiFormControl, type PhiFormControlHandle } from "./phi-form-control";
import { usePhiIntlLocale } from "../root/phi-intl-locale";
import { PhiSelectControl } from "./phi-select-control";
import { PhiSkeletonControl } from "./phi-skeleton-control";
import { PhiTypographyControl } from "./phi-typography-control";

export type PhiSecretInstanceDialogProps = {
  open: boolean;
  /** `create` asks for a new set of values, `replace` writes the whole set of `instance` again. */
  mode: "create" | "replace";
  /**
   * Create: the Add-on whose kinds are offered, and `kind` the one to create (without it, the dialog
   * offers a choice of the kinds the caller may manage). Replace: `instance` says both.
   */
  addonId?: string | null;
  kind?: string | null;
  /** Replace: the instance, from the list; its Public fields prefill the form, nothing secret does. */
  instance?: PhisSecretInstanceInfo | null;
  /** Translated words; what is left out stays English. */
  labels?: Partial<PhiSecretInstanceLabels>;
  /**
   * The instance was written. What is handed back is its metadata -- the id, kind, label, version -- and
   * never a value: the values went from this form to Core and were dropped with the form.
   */
  onSaved: (instance: PhisSecretInstanceInfo) => void;
  onClose: () => void;
};

type KindState =
  | { phase: "loading" }
  | { phase: "failed"; message: string }
  | { phase: "ready"; kinds: readonly PhisSecretKindViewV1[] };

const kindOptionValue = (view: PhisSecretKindViewV1) => `${view.addonId}\u0000${view.kind.key}`;

/**
 * The Core-owned dialog that creates or replaces a secret instance (design: operator-managed secret
 * instances). Its fields are generated from the kind's fields (`buildPhiSecretInstanceFormDescriptor`):
 * secrets are password inputs or, for a `Multiline` field, text areas the browser neither completes nor
 * spell-checks; Public fields are plain inputs, prefilled on a replace; a secret field is never prefilled
 * and on a replace says `stored` while it is empty.
 *
 * Submitting posts from the browser to Core's route (`/api/site/admin/secrets/instances`) and to nothing
 * else: no signal, store, URL or log holds a value. The form is unmounted when the dialog closes
 * (`mountPolicy: "remount"`), which drops what it held; a refusal keeps the form open so it can be
 * corrected. What `onSaved` receives is metadata only.
 */
export function PhiSecretInstanceDialog({
  open,
  mode,
  addonId = null,
  kind = null,
  instance = null,
  labels: statedLabels,
  onSaved,
  onClose,
}: PhiSecretInstanceDialogProps) {
  const labels = useMemo<PhiSecretInstanceLabels>(
    () => ({ ...PHI_SECRET_INSTANCE_DEFAULT_LABELS, ...statedLabels }),
    [statedLabels],
  );
  const labelsRef = useRef(labels);
  useEffect(() => {
    labelsRef.current = labels;
  });
  const scopeAddonId = mode === "replace" ? instance?.ownerAddonId ?? null : addonId;
  // The kinds' words in the page's language: Core translates them from the manifest's source language.
  const locale = usePhiIntlLocale();
  const [state, setState] = useState<KindState>({ phase: "loading" });
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const formRef = useRef<PhiFormControlHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    listPhiSecretKinds({ addonId: scopeAddonId, locale }, { labels: labelsRef.current, signal: controller.signal })
      .then((kinds) => setState({ phase: "ready", kinds }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ phase: "failed", message: mapPhiSecretInstanceNetworkError(error, labelsRef.current).message });
      });
    return () => {
      controller.abort();
      // Closed (or pointed elsewhere): the next opening starts from nothing.
      setState({ phase: "loading" });
      setChosenKey(null);
      setError(null);
    };
  }, [locale, open, scopeAddonId]);

  const view = useMemo(() => {
    if (state.phase !== "ready") return null;
    const wanted = mode === "replace" ? instance?.kind ?? null : kind;
    if (wanted) return state.kinds.find((entry) => entry.kind.key === wanted && (scopeAddonId == null || entry.addonId === scopeAddonId)) ?? null;
    return state.kinds.find((entry) => kindOptionValue(entry) === chosenKey) ?? null;
  }, [chosenKey, instance?.kind, kind, mode, scopeAddonId, state]);

  const needsChoice = mode === "create" && !kind && state.phase === "ready";
  const title = mode === "create"
    ? labels.createTitle
    : `${labels.replaceTitle}${instance ? `: ${instance.label}` : ""}`;
  const descriptor = useMemo(
    () => view ? buildPhiSecretInstanceFormDescriptor(view.kind, mode, labels) : null,
    [labels, mode, view],
  );
  const initialValues = useMemo(
    () => view ? buildPhiSecretInstanceFormValues(view.kind, mode === "replace" ? instance : null) : null,
    [instance, mode, view],
  );

  const submit = useCallback(async (values: Record<string, unknown>) => {
    if (!view) return;
    setError(null);
    const request = readPhiSecretInstanceFormRequest(view.kind, values);
    try {
      const saved = mode === "create"
        ? await createPhiSecretInstance({ addonId: view.addonId, kind: view.kind.key, ...request }, labels)
        : await replacePhiSecretInstance(instance!.id, request, labels);
      // The form held the values; drop them before anything else sees the answer.
      formRef.current?.reset();
      onSaved(saved);
    } catch (failure) {
      // Core's refusal in its fixed words; the form stays as it was, to be corrected.
      setError(mapPhiSecretInstanceNetworkError(failure, labels).message);
    }
  }, [instance, labels, mode, onSaved, view]);

  const notes = view ? [
    view.kind.description,
    ...(mode === "replace" ? [labels.replaceNote] : []),
    ...(mode === "replace" && instance?.boundLabel ? [fillPhiSecretInstanceText(labels.replaceAffects, instance.boundLabel)] : []),
  ] : [];
  const alertTitle = state.phase === "failed" ? state.message : error;

  return (
    <PhiDialogControl
      open={open}
      title={title}
      size={{ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }}
      maxSize={{ width: "90vw" }}
      mountPolicy="remount"
      onDismiss={onClose}
      alert={alertTitle ? { level: "error", showIcon: true, title: alertTitle } : null}
      actions={[
        { key: "cancel", label: labels.cancel, action: "cancel", onClick: onClose },
        {
          key: "save",
          label: mode === "create" ? labels.save : labels.replaceSave,
          action: "save",
          type: "primary",
          disabled: !view,
          loading: submitting,
          onClick: () => formRef.current?.submit(),
        },
      ]}
    >
      {state.phase === "loading" ? <PhiSkeletonControl lines={4} /> : null}
      {state.phase === "ready" && state.kinds.length === 0 ? (
        <PhiTypographyControl type="secondary">{labels.noKinds}</PhiTypographyControl>
      ) : null}
      {needsChoice && state.phase === "ready" && state.kinds.length > 0 ? (
        <PhiSelectControl
          ariaLabel={labels.fieldKind}
          placeholder={labels.fieldKind}
          value={chosenKey ?? undefined}
          options={state.kinds.map((entry) => ({
            value: kindOptionValue(entry),
            label: `${entry.addonName}: ${entry.kind.label}`,
            description: entry.kind.description,
          }))}
          onChange={setChosenKey}
        />
      ) : null}
      {notes.map((note) => (
        <PhiTypographyControl key={note} type="secondary">{note}</PhiTypographyControl>
      ))}
      {view && descriptor && initialValues ? (
        <PhiFormControl
          key={`${mode}:${instance?.id ?? ""}:${kindOptionValue(view)}`}
          ref={formRef}
          descriptor={descriptor}
          initialValues={initialValues}
          submitOnEnter
          disabled={submitting}
          onSubmittingChange={setSubmitting}
          onSubmit={submit}
        />
      ) : null}
    </PhiDialogControl>
  );
}
