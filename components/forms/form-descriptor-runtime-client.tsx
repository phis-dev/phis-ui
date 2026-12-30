"use client";

import { readPhiRefusalText } from "../../helpers/client-json-request";
import { isPhiRecord } from "../../helpers/is-record";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { PhiSignalAddress, PhiSignalValue } from "../../types/signals";
import type { PhiFormDescriptor } from "../../types/form-descriptor";
import type { PhiTableRowIdentity } from "../../types/table-widget";
import type { PhiCmsFormWidgetConfig } from "./form-widget-config";
import { usePhiSignalListener } from "../runtime/runtime-signal-bus";
import { createPhiSignalCorrelationId } from "../runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../runtime/runtime-signal-identity";
import { isPhiControllerSignalAddress } from "../../types/signals";
import { readPhiRuntimeConditionStateSignalValue } from "../../types/runtime-condition";
import { collectPhiRuntimeValueConditions } from "../../types/runtime-condition";
import { PhiFormSubmitDisabledContext } from "./form-submit-disabled";
import { readPhiFormRecordOpenKey, usePhiFormRecordSource } from "./form-record-source";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../root/phi-intl-locale";
import { PhiFormControl, type PhiFormControlFormInstance, type PhiFormControlProps } from "../controls/phi-form-control";
import {
  readPhiRuntimeFormLabelsSignalValue,
  readPhiRuntimeFormValuesSignalValue,
  type PhiFormFieldTextOverride,
} from "./runtime-form-state";
import { resolvePhiFormErrorText, resolvePhiFormText } from "./form-descriptor-contract";
import { resolvePhiFormWidgetSuccessText } from "./form-success-text";
import { PHI_FORM_RECORD_TITLE_CAPABILITY, resolvePhiFormRecordTitle } from "./form-record-title";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";
import { PhiFormWidgetSubmitOutlet, usePhiFormWidgetSubmit } from "./phi-form-widget-frame";
import { usePhiRuntimeFormClient } from "./runtime-form-client";
import { PhiAlertControl } from "../controls/phi-alert-control";
import { usePhiRuntimeFormBinding } from "./runtime-form-binding";
import { usePhiRuntimePageConditionState } from "../runtime/runtime-page-condition-state";
import { usePhiApplicationFeedback } from "../runtime/use-phi-application-feedback";
import type { PhiFormGuardProps } from "./contracts";
import {
  PHI_FORM_GUARD_EXPIRED_CODE,
  requestPhiFormGuard,
  type PhiFormGuardLease,
} from "./form-guard-client";

import { usePhiFormRelayArea } from "./form-relay-area";
import { PhiSkeletonControl } from "../controls/phi-skeleton-control";
import { usePhiInDialogBody } from "../overlays/phi-dialog-body-context";

/** How long before its window closes a token is renewed rather than sent: the request takes time too. */
const PHI_FORM_GUARD_EXPIRY_MARGIN_MS = 60_000;

const EMPTY_FORM_VALUES: Record<string, unknown> = {};

export type PhiFormDescriptorRuntimeClientProps = {
  descriptor: PhiFormDescriptor;
  labels?: Readonly<Record<string, string>>;
  /** What the form already knows, read on the server for this render. */
  loadedInitialValues?: Record<string, unknown> | null;
  formId: string;
  formControllerAddress: PhiSignalAddress;
  widgetConfig?: PhiCmsFormWidgetConfig;
  /** The fields whose field type belongs to a Module that is not active in this Area. */
  unavailableFieldKeys?: readonly string[];
  /** The Media limits of the Add-on the Form's Module is bound to, for its Media fields (FORMS.md). */
  mediaLimits?: PhiFormControlProps["mediaLimits"];
  /** The Add-on the Form's Module is bound to, for fields that ask Core about its own things (FORMS.md). */
  addonId?: PhiFormControlProps["addonId"];
};

const PHI_FORM_DRAFT_EXCLUDED_FIELDS = new Set<string>([
  PHI_FORM_FIELD_PROVIDER_KEYS.password,
  PHI_FORM_FIELD_PROVIDER_KEYS.otp,
  PHI_FORM_FIELD_PROVIDER_KEYS.secretInstance,
  PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
  PHI_FORM_FIELD_PROVIDER_KEYS.honeypot,
]);

export function PhiFormDescriptorRuntimeClient({
  descriptor,
  labels,
  loadedInitialValues,
  formId,
  formControllerAddress,
  widgetConfig,
  unavailableFieldKeys,
  mediaLimits,
  addonId,
}: PhiFormDescriptorRuntimeClientProps) {
  const formClient = usePhiRuntimeFormClient({ controllerAddress: formControllerAddress });
  const formRef = useRef<PhiFormControlFormInstance | null>(null);
  const submitCorrelationRef = useRef<string | null>(null);
  const recordIdentityRef = useRef<string | number | null>(null);
  // Values that arrived through `valuesSet` before the form was there to take them.
  const pendingValuesRef = useRef<Record<string, unknown> | null>(null);
  const valuesRequestedRef = useRef(false);
  // The words `labelsSet` laid over the descriptor's, until a reset or a reload takes them back.
  const [textOverrides, setTextOverrides] = useState<Record<string, PhiFormFieldTextOverride>>({});
  const identity = usePhiSignalIdentity();
  // Where the placement says nothing about Enter, a dialog's body answers it (FORMS.md, `submitOnEnter`).
  const inDialogBody = usePhiInDialogBody();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const source = widgetConfig?.source ?? null;
  // A Table resource's or a Collection resource's, whichever Provider answers the source's key.
  const recordSource = usePhiFormRecordSource(source);
  /*
   * Sent with the record read, but held in a ref rather than made part of what starts one: a Form's
   * values are what somebody is editing, and a language switch that read the record again would throw
   * their edits away. The next read takes the language that is current then.
   */
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const intlRef = useRef({ locale, timeZone });
  useEffect(() => {
    intlRef.current = { locale, timeZone };
  }, [locale, timeZone]);
  const initialValuesInput = widgetConfig?.formConfig.initialValues;
  const initialValuesFromQueryInput = widgetConfig?.formConfig.initialValuesFromQuery;
  const page = usePhiRuntimePageConditionState();
  /*
   * What the address carries, for the fields the placement says it carries them for.
   *
   * A confirmation link is the only place a token exists, and the form that spends it must not ask the
   * visitor to copy it out of the address bar. Which parameter feeds which field is placement, not the
   * form's own business: the same form is reachable from a link, from an operator's tool, or from a
   * page that already knows the answer, and only the placement knows which.
   */
  const queryInitialValues = useMemo(() => {
    const mapping = initialValuesFromQueryInput &&
      typeof initialValuesFromQueryInput === "object" &&
      !Array.isArray(initialValuesFromQueryInput)
        ? initialValuesFromQueryInput as Record<string, unknown>
        : null;
    if (!mapping) return null;
    const values: Record<string, unknown> = {};
    for (const [fieldKey, parameter] of Object.entries(mapping)) {
      const value = typeof parameter === "string" ? page.query[parameter] : undefined;
      if (value !== undefined) values[fieldKey] = value;
    }
    return Object.keys(values).length > 0 ? values : null;
  }, [initialValuesFromQueryInput, page.query]);
  /*
   * What the author wrote, under what the address carries, under what the server read. The author's
   * values are placement -- a form opened with a name already filled in -- while the loaded ones are
   * the form's own, and a placement cannot be allowed to overwrite what it knows nothing about.
   */
  const configuredInitialValues = useMemo(() => {
    const authored = initialValuesInput &&
      typeof initialValuesInput === "object" &&
      !Array.isArray(initialValuesInput)
        ? initialValuesInput as Record<string, unknown>
        : null;
    if (!authored && !queryInitialValues && !loadedInitialValues) {
      return EMPTY_FORM_VALUES;
    }
    return { ...authored, ...queryInitialValues, ...loadedInitialValues };
  }, [initialValuesInput, loadedInitialValues, queryInitialValues]);
  // What the alert above the fields says, and whether a submit was refused with it or a record read failed.
  const [error, setError] = useState<{ text: string; ofSubmit: boolean } | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  /*
   * What a source read brought back, and nothing until one has. The placement's own values are not
   * state and must not be seeded into any.
   *
   * They were: this started as `useState(configuredInitialValues)`, and a `useState` initializer runs
   * once. From then on the Form was handed the values the page had been rendered with at mount, for
   * the rest of the tab's life -- while the Widget's props went on carrying whatever the Server last
   * said. A Settings panel that saves and then asks for its Page again got the new value in the
   * payload, wrote the mount-time one into the form, and looked as though the save had been undone.
   */
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  /*
   * What the Form starts from: the record over the placement's own values, never instead of them. A record
   * answers for the fields it carries, and a field it knows nothing about -- a choice the placement makes,
   * such as whether a reply may be an internal note -- keeps what the placement said.
   */
  const startValues = useMemo(
    () => (record ? { ...configuredInitialValues, ...record } : configuredInitialValues),
    [configuredInitialValues, record],
  );
  const [loading, setLoading] = useState(source !== null);
  // The row asked for could not be read, so there is no form to draw: not even an empty one to save.
  const [rowUnread, setRowUnread] = useState(false);
  const [recordKey, setRecordKey] = useState("inline");
  // Whether the record now in the form was actually read, not just asked for.
  const recordReadRef = useRef(false);
  const [conditionControllerStates, setConditionControllerStates] = useState<
    Record<string, Record<string, unknown>>
  >({});
  const conditionControllerAddresses = useMemo(() => new Set(
    [...descriptor.fields.flatMap((entry) => [entry.visibleWhen, entry.disabledWhen]), descriptor.submit?.disabledWhen]
      .flatMap(collectPhiRuntimeValueConditions)
      .flatMap((condition) => condition.source === "controller" && condition.controllerAddress
        ? [condition.controllerAddress]
        : []),
  ), [descriptor.fields, descriptor.submit]);
  const fieldKeys = useMemo(() => descriptor.fields.map((field) => field.key), [descriptor.fields]);
  const runtimeBinding = usePhiRuntimeFormBinding({
    formRef,
    fieldKeys,
    controllerAddress: formControllerAddress,
    scope: identity.scope ?? "page",
  });
  const emitCapability = useCallback((
    capabilityId: string,
    value: PhiSignalValue = null,
    correlationId?: string | null,
  ) => {
    emitPhiSignalCapability(
      emitSignal,
      widgetConfig?.signalRoutes?.emits,
      capabilityId,
      value,
      correlationId,
    );
  }, [emitSignal, widgetConfig]);

  /*
   * The title the record gives the dialog, where the placement takes one (`titleFromRecord`): announced
   * after every read, and empty as a row is asked for, so the last row's name does not stand over the
   * next one while it loads. Empty is the Overlay's own title.
   */
  const titleFromRecord = widgetConfig?.titleFromRecord ?? null;
  const formConfig = widgetConfig?.formConfig;
  const announceRecordTitle = useCallback((
    values: Record<string, unknown> | null,
    correlationId?: string | null,
  ) => {
    if (!titleFromRecord) return;
    emitCapability(
      PHI_FORM_RECORD_TITLE_CAPABILITY,
      resolvePhiFormRecordTitle(titleFromRecord, values, labels, formConfig),
      correlationId,
    );
  }, [emitCapability, formConfig, labels, titleFromRecord]);
  // For the read on mount, which must not run again because the words around it changed.
  const announceRecordTitleRef = useRef(announceRecordTitle);
  useEffect(() => {
    announceRecordTitleRef.current = announceRecordTitle;
  }, [announceRecordTitle]);

  /*
   * That the values now in the form have already been rejected, and nothing has changed since.
   *
   * It exists because a submit changes the state it is triggered by: validation writes its errors onto
   * the fields, Ant Design reports that as a field change, and a placement that reads "the state
   * changed" as "save this" asks for the same submit again -- which fails again, for the same reason,
   * as fast as the browser can manage. Set when validation refuses, cleared as soon as a value moves.
   */
  const rejectedRef = useRef(false);

  const requestSubmit = useCallback((correlationId = createPhiSignalCorrelationId()) => {
    submitCorrelationRef.current = correlationId;
    formRef.current?.submit();
  }, []);

  const requestReset = useCallback((correlationId = createPhiSignalCorrelationId()) => {
    formRef.current?.resetFields();
    rejectedRef.current = false;
    setTextOverrides({});
    setSucceeded(false);
    // The error of a row that could not be read is all there is to show for it.
    if (!rowUnread) setError(null);
    formClient.reset({ correlationId });
    emitCapability("resetValues", { values: startValues }, correlationId);
    emitCapability("stateChange", { dirty: false, valid: true }, correlationId);
    emitCapability("resetComplete", null, correlationId);
  }, [emitCapability, formClient, rowUnread, startValues]);

  const readRecord = useCallback(async (
    rowIdentity: PhiTableRowIdentity | null,
    signal: AbortSignal,
  ) => {
    if (!source) {
      return configuredInitialValues;
    }
    if (!recordSource.read) {
      throw new Error(recordSource.error ?? `Resource "${source.resourceKey}" is not a Form record read source.`);
    }
    return recordSource.read({
      resourceKey: source.resourceKey,
      rowIdentity,
      params: source.params,
      ...intlRef.current,
      signal,
    });
  }, [configuredInitialValues, recordSource, source]);

  /*
   * The one record read in flight. Every new read aborts the one before it, and unmount aborts the
   * last: two reads racing meant the slower one wrote `record` and `recordIdentityRef` last, so a Form
   * opened on row B could show row A and save into it.
   */
  const recordLoadRef = useRef<AbortController | null>(null);
  const beginRecordLoad = useCallback(() => {
    recordLoadRef.current?.abort();
    const abortController = new AbortController();
    recordLoadRef.current = abortController;
    return abortController;
  }, []);
  useEffect(() => () => {
    recordLoadRef.current?.abort();
    recordLoadRef.current = null;
  }, []);

  /*
   * `refresh` reads the row already in the form again: the form stays mounted and takes the new values in
   * place. `submitted` is what a save has just sent, so that only what was not typed over since is
   * replaced; null (a `reload`) replaces every value.
   */
  const loadRecord = useCallback(async (
    rowIdentity: PhiTableRowIdentity | null,
    correlationId?: string | null,
    refresh?: { submitted: Record<string, unknown> | null },
  ) => {
    setError(null);
    setRowUnread(false);
    if (!refresh?.submitted) {
      setTextOverrides({});
      setSucceeded(false);
    }
    /*
     * Another row takes nothing over from the one before: not its values, hidden identity fields among
     * them, and not its identity. A failed read would otherwise leave them ready to be saved. A re-read of
     * the same row keeps them.
     */
    const otherRow = rowIdentity !== recordIdentityRef.current;
    if (otherRow) {
      formRef.current = null;
      recordIdentityRef.current = null;
      recordReadRef.current = false;
      setRecord(null);
      setRecordKey("inline");
    }
    const inPlace = refresh !== undefined && !otherRow && recordReadRef.current;
    if (!inPlace) setLoading(true);
    const abortController = beginRecordLoad();
    const signal = abortController.signal;
    try {
      const values = await readRecord(rowIdentity, signal);
      if (signal.aborted) return;
      const form = inPlace ? formRef.current : null;
      if (form) {
        const submitted = refresh?.submitted;
        const next: Record<string, unknown> = { ...configuredInitialValues, ...values };
        form.setFields(descriptor.fields
          .filter(({ key }) => !submitted || !form.isFieldTouched(key) ||
            JSON.stringify(form.getFieldValue(key)) === JSON.stringify(submitted[key]))
          .map(({ key, initialValue }) => ({
            name: key,
            value: key in next ? next[key] : initialValue,
            touched: false,
            errors: [],
          })));
      }
      recordIdentityRef.current = rowIdentity;
      recordReadRef.current = true;
      rejectedRef.current = false;
      setRecord(values);
      setRecordKey(rowIdentity == null ? "singleton" : String(rowIdentity));
      announceRecordTitle(values, correlationId);
    } catch (readError) {
      if (!signal.aborted) {
        setError({ text: readError instanceof Error ? readError.message : "Form record loading failed.", ofSubmit: false });
        setRowUnread(!inPlace && !recordReadRef.current);
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [announceRecordTitle, beginRecordLoad, configuredInitialValues, descriptor.fields, readRecord]);

  useEffect(() => {
    if (!source || widgetConfig?.openActionKey) return;
    const abortController = beginRecordLoad();
    void readRecord(null, abortController.signal).then((values) => {
      if (abortController.signal.aborted) return;
      recordIdentityRef.current = null;
      recordReadRef.current = true;
      setRecord(values);
      setRecordKey("singleton");
      setRowUnread(false);
      setError(null);
      announceRecordTitleRef.current(values);
    }).catch((readError: unknown) => {
      if (!abortController.signal.aborted) {
        setError({ text: readError instanceof Error ? readError.message : "Form record loading failed.", ofSubmit: false });
        // Never read: the placement's defaults must not be there to save.
        setRowUnread(!recordReadRef.current);
      }
    }).finally(() => {
      if (!abortController.signal.aborted) setLoading(false);
    });
    return () => abortController.abort();
  }, [beginRecordLoad, readRecord, source, widgetConfig?.openActionKey]);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver && signal.receiver !== "broadcast") return;
    /*
     * What this form's own Controller says back is not an instruction to this form.
     *
     * Every form is bound to a Form Controller, and that Controller answers a command by sending it on
     * to the form it belongs to -- same channel, same action, addressed here. The binding applies those
     * answers; this listener is for what a Preset wired. Reading them as Preset signals made `reset`
     * into a loop with no end: the route called `requestReset`, which tells the Controller, which sent
     * the reset back here, which called `requestReset` again. Thousands of deliveries a second, one
     * blocked main thread -- the Users Page froze on Cancel and its edit form never left its skeleton.
     */
    if (signal.sender === formControllerAddress) return;
    const route = widgetConfig?.signalRoutes?.listens?.find((candidate) =>
      candidate.channel === signal.channel &&
      candidate.action === signal.action &&
      candidate.valueType === signal.valueType &&
      (candidate.valueType !== "json" || candidate.valueSchema === signal.valueSchema));
    if (!route) return;
    if (route.capabilityId === "recordOpen") {
      // A Table's row action or a Collection View's item action, whichever the route carries.
      const recordKey = readPhiFormRecordOpenKey(route.valueSchema, signal.value, widgetConfig?.openActionKey ?? "edit");
      if (recordKey == null) return;
      announceRecordTitle(null, signal.correlationId);
      void loadRecord(recordKey, signal.correlationId);
      emitCapability("conditionStateRequest", null, signal.correlationId);
    } else if (route.capabilityId === "close") {
      requestReset(signal.correlationId);
      emitCapability("cancel", null, signal.correlationId);
    } else if (route.capabilityId === "reload") {
      const rowIdentity = recordIdentityRef.current;
      if (source && (rowIdentity != null || !widgetConfig?.openActionKey)) {
        void loadRecord(rowIdentity, signal.correlationId, { submitted: null });
      }
    } else if (route.capabilityId === "submit") {
      /*
       * Asked again for values already refused, with nothing changed since, this is not a second
       * submit -- it is the first one arriving twice, and answering it is how the loop above spins. A
       * person pressing Save is not filtered here: they are asking to be shown the reason again, and
       * `requestSubmit` runs for them either way.
       */
      if (!rejectedRef.current) requestSubmit(signal.correlationId);
    } else if (route.capabilityId === "reset") {
      requestReset(signal.correlationId);
    } else if (route.capabilityId === "labelsSet") {
      const payload = readPhiRuntimeFormLabelsSignalValue(signal.value);
      if (!payload) {
        if (process.env.NODE_ENV !== "production") console.warn("Form `labelsSet` ignored: expected { labels: { <fieldKey>: { label?, controlLabel?, description? } | null } } of strings.");
        return;
      }
      setTextOverrides((current) => {
        const next = { ...current };
        for (const [fieldKey, words] of Object.entries(payload.labels)) {
          if (words) next[fieldKey] = words;
          else delete next[fieldKey];
        }
        return next;
      });
    } else if (route.capabilityId === "valuesSet") {
      const payload = readPhiRuntimeFormValuesSignalValue(signal.value);
      if (!payload) return;
      // A value moved, though nobody typed it (`onValuesChange` does not fire): a refused submit may be asked again.
      rejectedRef.current = false;
      if (formRef.current) {
        formRef.current.setFieldsValue(payload.values);
      } else {
        pendingValuesRef.current = { ...pendingValuesRef.current, ...payload.values };
      }
    } else if (
      route.capabilityId === "conditionStateChange" &&
      isPhiControllerSignalAddress(signal.sender) &&
      conditionControllerAddresses.has(signal.sender)
    ) {
      const next = readPhiRuntimeConditionStateSignalValue(signal.value);
      if (next) {
        setConditionControllerStates((current) => ({ ...current, [signal.sender!]: next.state }));
      }
    }
  }, [announceRecordTitle, conditionControllerAddresses, emitCapability, formControllerAddress, identity.receiver, loadRecord, requestReset, requestSubmit, source, widgetConfig]), useMemo(() => {
    const listenRoutes = widgetConfig?.signalRoutes?.listens ?? [];
    return listenRoutes.length === 0 ? null : {
      scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
      channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
      receiver: identity.receiver ?? undefined,
    };
  }, [identity.receiver, widgetConfig]));

  useEffect(() => {
    if (conditionControllerAddresses.size > 0) {
      emitCapability("conditionStateRequest");
    }
  }, [conditionControllerAddresses, emitCapability]);

  // Once per mount: asked again later, the answer would overwrite what was chosen in the meantime.
  useEffect(() => {
    if (valuesRequestedRef.current) return;
    valuesRequestedRef.current = true;
    emitCapability("valuesRequest");
  }, [emitCapability]);

  /*
   * The guard token of a form that declares one, asked for as soon as the form is in the browser.
   *
   * Its `issuedAt` is the moment the visitor was shown the form, which is what the server measures a
   * submit against: too fast is a bot, too late is expired. It is added to the values when they are
   * submitted rather than kept in hidden fields, so resetting the form after a success cannot empty it.
   * A request that failed is forgotten, and the next submit asks again.
   *
   * The answer names the window the token is good for. A submit after it has closed -- a form left open
   * past `maxSubmitMs` -- asks for a fresh token first, and a submit before a token is ready waits for
   * it, so neither is refused. A token the server still refused as expired (`form_expired`) is forgotten
   * and a fresh one asked for at once; that refused submit is not sent again by itself.
   */
  const guardRef = useRef<Promise<PhiFormGuardLease> | null>(null);
  const relayArea = usePhiFormRelayArea();
  const readGuard = useCallback(() => {
    const pending = guardRef.current ?? requestPhiFormGuard(formId, relayArea);
    guardRef.current = pending;
    pending.catch(() => {
      if (guardRef.current === pending) guardRef.current = null;
    });
    return pending;
  }, [formId, relayArea]);
  useEffect(() => {
    if (descriptor.guard && formId) void readGuard().catch(() => undefined);
  }, [descriptor.guard, formId, readGuard]);
  const renewGuard = useCallback(() => {
    guardRef.current = null;
    void readGuard().catch(() => undefined);
  }, [readGuard]);
  const readSubmittableGuard = useCallback(async (): Promise<PhiFormGuardProps> => {
    let lease = await readGuard();
    if (Date.now() >= lease.expiresAt - PHI_FORM_GUARD_EXPIRY_MARGIN_MS) {
      guardRef.current = null;
      lease = await readGuard();
    }
    const waitMs = lease.readyAt - Date.now();
    if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    return lease.props;
  }, [readGuard]);

  /*
   * What the Widget presses when it draws a submit: `requestSubmit`, the same call the `submit`
   * capability makes when a Button Widget outside asks for one. One path, so the two cannot disagree
   * about what submitting means -- the button shows the loading state of a submit somebody else
   * started, because there is only one submit to be in.
   */
  const submitSlot = usePhiFormWidgetSubmit(() => requestSubmit());

  /*
   * What has been typed, kept for as long as the tab is open, where the form asks for it.
   *
   * The long form is the case: somebody following the consent link to read the terms comes back to an
   * empty form otherwise. Session storage can be refused outright -- a private window, blocked site
   * data -- and a draft is a convenience, so every access is allowed to fail silently.
   */
  const draftStorageKey = descriptor.persistDraft ? `phi.form.draft:${descriptor.key}` : null;
  // What a draft must never hold: secrets, and the values the placement or the guard fills in.
  const readDraftValues = useCallback((values: Record<string, unknown>) => {
    const excluded = new Set(descriptor.fields
      .filter((field) => PHI_FORM_DRAFT_EXCLUDED_FIELDS.has(field.fieldProviderKey))
      .map((field) => field.key));
    return Object.fromEntries(Object.entries(values).filter(([key]) => !excluded.has(key)));
  }, [descriptor.fields]);
  const clearDraft = useCallback(() => {
    if (!draftStorageKey) return;
    try {
      window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      // A draft nobody can store is a draft nobody has to clear.
    }
  }, [draftStorageKey]);

  /*
   * Written into the mounted form rather than into this component's state: the server rendered the form
   * empty, and what is in session storage is known only to the browser. Handing it to React as state
   * would make the first client render disagree with the server's.
   */
  useEffect(() => {
    if (!draftStorageKey) return;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (isPhiRecord(parsed)) {
        formRef.current?.setFieldsValue(readDraftValues(parsed as Record<string, unknown>));
      }
    } catch {
      // Unreadable or unparseable: the form simply opens empty.
    }
  }, [draftStorageKey, readDraftValues]);

  /*
   * What the form says for itself when a submit is accepted, and nothing where it declares no success:
   * a form inside an Overlay that closes on `submitSuccess` would otherwise announce a result nobody
   * stays to read.
   */
  const success = descriptor.success;
  /*
   * The same outcome, said a second time where the reader is looking.
   *
   * Only where the placement asked for it: a Form on a Page of its own has the reader's attention and
   * says everything it needs to say in place, while a Settings panel is one of several and a switch
   * that saves on change shows nothing at all. What a success says is the descriptor's own words where
   * it has them, and otherwise the placement's; a failure says what went wrong, which only the answer
   * knows. A placement that states `error: "in-place"` keeps the failure in the Form instead.
   */
  const feedback = widgetConfig?.feedback ?? null;
  const { showMessage, showNotification } = usePhiApplicationFeedback();
  const report = useCallback((
    level: "success" | "error",
    content: string,
    correlationId: string | null,
  ) => {
    if (!feedback || !content || (level === "error" && feedback.error === "in-place")) {
      return;
    }
    const options = correlationId ? { correlationId } : undefined;
    if (feedback.mode === "notification") {
      showNotification({ level, title: content }, options);
      return;
    }
    showMessage({ level, content }, options);
  }, [feedback, showMessage, showNotification]);

  const successText = feedback?.successText;
  const reportSuccess = useCallback((correlationId: string | null = null, answer: unknown = null) => {
    clearDraft();
    /*
     * The placement's text may name values of the answer (`recordedSince`), filled after it was
     * translated exactly as a refusal's are; without the answer -- a Form that only signals -- it says
     * its `otherwise`.
     */
    report(
      "success",
      (success ? resolvePhiFormText(success.title, labels) : null) ??
        (successText ? resolvePhiFormWidgetSuccessText(successText, answer) : ""),
      correlationId,
    );
    if (!success) {
      return;
    }
    setSucceeded(true);
    if (success.reset) {
      formRef.current?.resetFields();
    }
  }, [clearDraft, successText, labels, report, success]);

  /*
   * Where the answer belongs is the placement's decision, and naming a place is choosing it: a Form
   * with a `feedback` config says it there and not also in place, because two answers to one submit
   * read as two things having happened. Field validation is untouched -- that is not an answer to a
   * submit, it is a question about a field, and it belongs next to the field either way. With
   * `error: "in-place"` a refusal has its one place in the Form and a success its one place outside.
   */
  const answersInPlace = feedback == null;
  const errorShown = error != null &&
    (answersInPlace || rowUnread || (error.ofSubmit && feedback?.error === "in-place"));
  /*
   * A form that has done its one job shows only what happened. Its fields go, and so does the Widget's
   * submit: the registration is withdrawn, which is what takes the button out of the frame.
   */
  const completed = succeeded && success?.complete === true;
  const submitWithdrawnRef = useRef(false);
  useEffect(() => {
    if (completed) {
      submitSlot?.register(null);
      submitWithdrawnRef.current = true;
    } else if (submitWithdrawnRef.current) {
      submitWithdrawnRef.current = false;
      submitSlot?.register({ submit: () => requestSubmit() });
    }
  }, [completed, requestSubmit, submitSlot]);
  const content = loading ? <PhiSkeletonControl lines={4} withTitle /> : (
    <>
      {errorShown ? <PhiAlertControl level="error" showIcon title={error.text} /> : null}
      {answersInPlace && succeeded && success ? (
        <PhiAlertControl
          level="success"
          showIcon
          title={resolvePhiFormText(success.title, labels)}
          description={success.text ? resolvePhiFormText(success.text, labels) : undefined}
        />
      ) : null}
      {completed || rowUnread ? null : (
        <>
      <PhiFormSubmitDisabledContext.Provider value={submitSlot?.setSubmitDisabled ?? null}>
        <PhiFormControl
          key={recordKey}
          descriptor={descriptor}
          labels={labels}
          formConfig={widgetConfig?.formConfig}
          initialValues={startValues}
          submitOnEnter={widgetConfig?.submitOnEnter ?? (inDialogBody ? true : null)}
          size={widgetConfig?.controlSize}
          onFormReady={(activeForm) => {
            formRef.current = activeForm;
            if (pendingValuesRef.current) {
              activeForm.setFieldsValue(pendingValuesRef.current);
              pendingValuesRef.current = null;
            }
          }}
          conditionControllerStates={conditionControllerStates}
          textOverrides={textOverrides}
          unavailableFieldKeys={unavailableFieldKeys}
          mediaLimits={mediaLimits}
          addonId={addonId}
          onValuesChange={(changed, all) => {
            // A value moved, so whatever validation refused before is no longer what is being asked.
            rejectedRef.current = false;
            runtimeBinding.onValuesChange(changed, all);
            /*
             * Announced only where somebody wired it: `emitCapability` walks the routes this Form was
             * given, so a Form nobody listens to that way pays a lookup and nothing else.
             */
            emitCapability("valuesChange", { values: all });
            if (draftStorageKey) {
              try {
                window.sessionStorage.setItem(draftStorageKey, JSON.stringify(readDraftValues(all)));
              } catch {
                // Storage refused; what was typed simply is not kept.
              }
            }
          }}
          onSubmittingChange={(submitting) => {
            submitSlot?.setSubmitting(submitting);
            emitCapability("submitting", submitting, submitCorrelationRef.current);
            if (!submitting) submitCorrelationRef.current = null;
          }}
          onValidationFailed={(value) => {
            rejectedRef.current = true;
            emitCapability("validationFailed", value, submitCorrelationRef.current);
            submitCorrelationRef.current = null;
          }}
          onStateChange={(state) => emitCapability("stateChange", state, submitCorrelationRef.current)}
          // A signal button's word, on the same `command` output the Widget's `actions` send theirs.
          onCommand={(command) => emitCapability("command", command)}
          onSubmit={async (values) => {
            runtimeBinding.publishSnapshot();
            const submitted = formRef.current?.getFieldsValue?.(true) ?? values;
            setError(null);
            setSucceeded(false);
            const correlationId = submitCorrelationRef.current;
            if (widgetConfig?.execution.mode === "signal") {
              emitCapability("submitValues", { values }, correlationId);
              emitCapability("submitSuccess", { ok: true, payload: null }, correlationId);
              reportSuccess(correlationId);
              return;
            }
            if (!formId) {
              const message = "Form submit handler is not configured.";
              setError({ text: message, ofSubmit: true });
              report("error", message, correlationId);
              emitCapability("submitError", { message }, correlationId);
              return;
            }
            try {
              const guard = descriptor.guard ? await readSubmittableGuard() : null;
              const result = await formClient.submit({
                formId,
                values: guard ? { ...values, ...guard } : values,
                phase: widgetConfig?.execution.phase ?? "submit",
                correlationId: correlationId ?? undefined,
              });
              if (!result.ok) {
                /*
                 * The code first: it is the only part of a refusal that can be said in the visitor's
                 * language, because the descriptor maps it to a label. The server's own words
                 * (`readPhiRefusalText`) stand in only where the code is absent or nothing maps it. A mapped
                 * text may name values of the same answer (`product`), filled after it is translated.
                 */
                const code = typeof result.payload?.code === "string" ? result.payload.code : null;
                if (code === PHI_FORM_GUARD_EXPIRED_CODE && descriptor.guard) renewGuard();
                const declared = code ? descriptor.errors?.[code] : undefined;
                const message = declared
                  ? resolvePhiFormErrorText(declared, result.payload, labels)
                  : readPhiRefusalText(result.payload) ?? "Form submission failed.";
                throw new Error(message);
              }
              emitCapability(
                "submitSuccess",
                { ok: result.ok, status: result.status, payload: result.payload ?? null },
                correlationId,
              );
              reportSuccess(correlationId, result.payload);
              const rowIdentity = recordIdentityRef.current;
              if (source && (rowIdentity != null || !widgetConfig?.openActionKey)) {
                void loadRecord(rowIdentity, correlationId, { submitted });
              }
            } catch (submitError) {
              const message = submitError instanceof Error ? submitError.message : "Form submission failed.";
              setError({ text: message, ofSubmit: true });
              report("error", message, correlationId);
              emitCapability("submitError", { message }, correlationId);
            }
          }}
        />
      </PhiFormSubmitDisabledContext.Provider>
      <PhiFormWidgetSubmitOutlet />
        </>
      )}
    </>
  );

  return content;
}
