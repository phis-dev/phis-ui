"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PhisSecretInstanceInfo, PhisSecretKindViewV1 } from "@phis/contracts/addon";

import { PhiDialogControl } from "../../controls/phi-dialog-control";
import { PhiSecretInstanceDialog } from "../../controls/phi-secret-instance-dialog";
import { PhiSelectControl } from "../../controls/phi-select-control";
import { PhiTagControl } from "../../controls/phi-tag-control";
import { PhiTextControl } from "../../controls/phi-text-control";
import { PhiTypographyControl } from "../../controls/phi-typography-control";
import { PhiButtonControl } from "../../controls/phi-button-control";
import { PhiFlexControl } from "../../controls/phi-flex-control";
import { usePhiIntlLocale } from "../../root/phi-intl-locale";
import { usePhiSignalListener } from "../../runtime/runtime-signal-bus";
import { usePhiApplicationFeedback } from "../../runtime/use-phi-application-feedback";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../runtime/runtime-signal-identity";
import {
  grantPhiSecretInstance,
  listPhiSecretInstances,
  listPhiSecretKinds,
  mapPhiSecretInstanceNetworkError,
  revokePhiSecretInstanceGrant,
  withdrawPhiSecretInstance,
} from "../secret-instance-api";
import { fillPhiSecretInstanceText } from "../secret-instance-labels";
import { readPhiTableActionSignalValue } from "../../../types/table-signal-values";
import type { PhiCredentialsWidgetLabels } from "./labels";
import type { PhiSecretInstanceActionsWidgetConfig } from "../../widgets/config/secret-instance-actions";

type Open =
  | { kind: "create" }
  | { kind: "replace"; instance: PhisSecretInstanceInfo }
  | { kind: "withdraw"; instance: PhisSecretInstanceInfo }
  | { kind: "share"; instance: PhisSecretInstanceInfo };

/** Whether what was typed is the label, as the confirmation of a withdraw while something uses the credential. */
export function isPhiWithdrawLabelConfirmed(typed: string, label: string) {
  return typed.trim() === label;
}

export function PhiSecretInstanceActionsWidgetClient({
  config,
  labels,
}: {
  config?: PhiSecretInstanceActionsWidgetConfig;
  labels: PhiCredentialsWidgetLabels;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter();
  const { showMessage } = usePhiApplicationFeedback();
  const listenRoutes = useMemo(() => config?.signalRoutes?.listens ?? [], [config?.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config?.signalRoutes?.emits ?? [], [config?.signalRoutes?.emits]);

  const changed = useCallback(() => {
    emitPhiSignalCapability(emitSignal, emitRoutes, "changed", null);
  }, [emitRoutes, emitSignal]);

  usePhiSignalListener(useCallback((signal) => {
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "tableAction" && candidate.channel === signal.channel && candidate.action === signal.action);
    if (!route || (signal.receiver !== "broadcast" && signal.receiver !== identity.receiver)) return;
    const action = readPhiTableActionSignalValue(signal.value);
    if (!action) return;
    if (action.actionKey === "create") {
      setOpen({ kind: "create" });
      return;
    }
    const id = action.rowIdentity;
    if (typeof id !== "string" || !["replace", "withdraw", "share"].includes(action.actionKey)) return;
    // The row says which instance; what the dialog shows is read from Core, which is the one that knows.
    const refuse = (content: string) => showMessage({ level: "error", content }, { correlationId: signal.correlationId });
    void listPhiSecretInstances({}, { labels: labels.secret }).then((list) => {
      const instance = list.find((entry) => entry.id === id);
      if (instance) setOpen({ kind: action.actionKey as "replace" | "withdraw" | "share", instance });
      else refuse(labels.secret.errorNotFound);
    }).catch((failure: unknown) => refuse(mapPhiSecretInstanceNetworkError(failure, labels.secret).message));
  }, [identity.receiver, labels.secret, listenRoutes, showMessage]), useMemo(() => {
    if (listenRoutes.length === 0) return null;
    return {
      scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
      channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
    };
  }, [listenRoutes]), identity.receiver);

  const close = useCallback(() => setOpen(null), []);

  return (
    <>
      <PhiSecretInstanceDialog
        open={open?.kind === "create" || open?.kind === "replace"}
        mode={open?.kind === "replace" ? "replace" : "create"}
        instance={open?.kind === "replace" ? open.instance : null}
        labels={labels.secret}
        onClose={close}
        onSaved={() => {
          close();
          changed();
        }}
      />
      {open?.kind === "withdraw" ? (
        <WithdrawDialog instance={open.instance} labels={labels} onClose={close} onDone={() => { close(); changed(); }} />
      ) : null}
      {open?.kind === "share" ? (
        <ShareDialog instance={open.instance} labels={labels} onClose={close} onChanged={changed} />
      ) : null}
    </>
  );
}

function WithdrawDialog({
  instance,
  labels,
  onClose,
  onDone,
}: {
  instance: PhisSecretInstanceInfo;
  labels: PhiCredentialsWidgetLabels;
  onClose: () => void;
  onDone: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bound = instance.boundLabel != null;
  const confirmed = !bound || isPhiWithdrawLabelConfirmed(typed, instance.label);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await withdrawPhiSecretInstance(instance.id, labels.secret);
      onDone();
    } catch (failure) {
      setError(mapPhiSecretInstanceNetworkError(failure, labels.secret).message);
      setBusy(false);
    }
  };
  return (
    <PhiDialogControl
      open
      title={labels.withdrawTitle}
      mountPolicy="remount"
      onDismiss={onClose}
      alert={error ? { level: "error", showIcon: true, title: error } : null}
      actions={[
        { key: "cancel", label: labels.cancel, action: "cancel", onClick: onClose },
        { key: "withdraw", label: labels.withdrawOk, type: "primary", danger: true, disabled: !confirmed, loading: busy, onClick: () => void submit() },
      ]}
    >
      <PhiTypographyControl>{instance.label}</PhiTypographyControl>
      <PhiTypographyControl type="secondary">
        {bound ? fillPhiSecretInstanceText(labels.withdrawBoundText, instance.boundLabel ?? "") : labels.withdrawText}
      </PhiTypographyControl>
      {bound ? (
        <>
          <PhiTypographyControl type="secondary">{fillPhiSecretInstanceText(labels.typePrompt, instance.label)}</PhiTypographyControl>
          <PhiTextControl ariaLabel={labels.typeField} value={typed} autoComplete="off" onChange={(next) => setTyped(next ?? "")} />
        </>
      ) : null}
    </PhiDialogControl>
  );
}

function ShareDialog({
  instance: initial,
  labels,
  onClose,
  onChanged,
}: {
  instance: PhisSecretInstanceInfo;
  labels: PhiCredentialsWidgetLabels;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [granted, setGranted] = useState<string[]>(initial.grantedTo);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // Without the kinds nothing is known about who could receive it, which is not the same as nobody.
  const [candidatesFailed, setCandidatesFailed] = useState(false);
  const locale = usePhiIntlLocale();

  useEffect(() => {
    const controller = new AbortController();
    listPhiSecretKinds({ addonId: initial.ownerAddonId, locale }, { labels: labels.secret, signal: controller.signal })
      .then((kinds: PhisSecretKindViewV1[]) => {
        setCandidates(kinds.find((view) => view.kind.key === initial.kind)?.consumers ?? []);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setCandidatesFailed(true);
        setError(mapPhiSecretInstanceNetworkError(failure, labels.secret).message);
      });
    return () => controller.abort();
  }, [initial.kind, initial.ownerAddonId, labels.secret, locale]);

  const run = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
      onChanged();
    } catch (failure) {
      setError(mapPhiSecretInstanceNetworkError(failure, labels.secret).message);
    }
  };
  const open = candidates.filter((id) => !granted.includes(id));
  return (
    <PhiDialogControl
      open
      title={`${labels.shareTitle}: ${initial.label}`}
      mountPolicy="remount"
      onDismiss={onClose}
      alert={error ? { level: "error", showIcon: true, title: error } : null}
      actions={[{ key: "close", label: labels.shareClose, action: "cancel", onClick: onClose }]}
    >
      <PhiTypographyControl type="secondary">{labels.shareText}</PhiTypographyControl>
      <PhiTypographyControl strong>{labels.shareWith}</PhiTypographyControl>
      {granted.length === 0 ? <PhiTypographyControl type="secondary">{labels.shareNone}</PhiTypographyControl> : null}
      {granted.map((addonId) => (
        <PhiFlexControl key={addonId} align="center" justify="space-between" gap={8}>
          <PhiTagControl>{addonId}</PhiTagControl>
          <PhiButtonControl
            label={labels.shareRevoke}
            danger
            onClick={() => void run(async () => {
              await revokePhiSecretInstanceGrant(initial.id, addonId, labels.secret);
              setGranted((current) => current.filter((id) => id !== addonId));
            })}
          />
        </PhiFlexControl>
      ))}
      {candidatesFailed ? null : candidates.length === 0 ? <PhiTypographyControl type="secondary">{labels.shareNoCandidates}</PhiTypographyControl> : (
        <PhiFlexControl align="center" gap={8}>
          <PhiSelectControl
            ariaLabel={labels.shareChoose}
            placeholder={labels.shareChoose}
            value={chosen}
            options={open.map((id) => ({ value: id, label: id }))}
            style={{ minWidth: 220 }}
            onChange={setChosen}
          />
          <PhiButtonControl
            label={labels.shareGrant}
            type="primary"
            disabled={!chosen}
            onClick={() => void run(async () => {
              if (!chosen) return;
              await grantPhiSecretInstance(initial.id, chosen, labels.secret);
              setGranted((current) => [...current, chosen]);
              setChosen(undefined);
            })}
          />
        </PhiFlexControl>
      )}
    </PhiDialogControl>
  );
}
