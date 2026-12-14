"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhisSecretInstanceInfo } from "@phis/contracts/addon";

import { PHI_SPACE } from "../../theme/antd-css-var-contract";
import type { PhiControlSize } from "../../types/control";
import {
  listPhiSecretInstances,
  mapPhiSecretInstanceNetworkError,
  readPhiSecretInstanceStatus,
  type PhiSecretInstanceStatus,
} from "../secrets/secret-instance-api";
import {
  PHI_SECRET_INSTANCE_DEFAULT_LABELS,
  fillPhiSecretInstanceText,
  type PhiSecretInstanceLabels,
} from "../secrets/secret-instance-labels";
import { PhiIcon } from "../shell/phi-icon";
import { PhiButtonControl } from "./phi-button-control";
import type { PhiControlOption } from "./phi-control-options";
import { PhiFlexControl } from "./phi-flex-control";
import { PhiSecretInstanceDialog } from "./phi-secret-instance-dialog";
import { PhiSelectControl, type PhiSelectControlProps } from "./phi-select-control";
import { PhiTagControl } from "./phi-tag-control";
import { PhiTypographyControl } from "./phi-typography-control";

const STATUS_COLORS: Readonly<Record<PhiSecretInstanceStatus, string>> = {
  active: "success",
  unused: "default",
  withdrawn: "warning",
};

export type PhiSecretInstancePickerProps = {
  /** The Add-on the instances belong to: the one whose Form this stands in. */
  addonId: string | null | undefined;
  /** The kind of credential (`PhisAddonSecretKind.key`) the picker lists and creates. */
  kind: string | null | undefined;
  /** The chosen instance's id, a UUID; null or absent for none. */
  value?: string | null;
  /**
   * An instance was chosen, or created in the dialog and chosen at once (`instance` is then its metadata;
   * never a value). `null` where the choice was cleared.
   */
  onChange: (id: string | null, instance?: PhisSecretInstanceInfo) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  size?: PhiControlSize;
  getPopupContainer?: PhiSelectControlProps["getPopupContainer"];
  /** Translated words; what is left out stays English. */
  labels?: Partial<PhiSecretInstanceLabels>;
};

/**
 * The instances of one kind an Add-on may use, as a select of "label, version, state", with a New button
 * beside it: that opens `PhiSecretInstanceDialog`, and what it creates is chosen at once. The list holds
 * only instances that exist -- an entry that opened a dialog was a choice that chose nothing. The picker
 * reads and writes Core's routes under `/api/site/admin/secrets` and holds metadata only; the value it
 * hands on is an instance id, never a secret. A withdrawn instance is listed and cannot
 * be chosen. What the signed-in person may see is Core's to decide: the list is what Core answers.
 */
export function PhiSecretInstancePicker({
  addonId,
  kind,
  value = null,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  size,
  getPopupContainer,
  labels: statedLabels,
}: PhiSecretInstancePickerProps) {
  const labels = useMemo<PhiSecretInstanceLabels>(
    () => ({ ...PHI_SECRET_INSTANCE_DEFAULT_LABELS, ...statedLabels }),
    [statedLabels],
  );
  // The words are read when a request ends; a caller handing a new object each render must not restart it.
  const labelsRef = useRef(labels);
  useEffect(() => {
    labelsRef.current = labels;
  });
  const [instances, setInstances] = useState<readonly PhisSecretInstanceInfo[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!addonId || !kind) return undefined;
    const controller = new AbortController();
    listPhiSecretInstances({ addonId, kind }, { labels: labelsRef.current, signal: controller.signal })
      .then((list) => {
        setInstances(list);
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setFailure(mapPhiSecretInstanceNetworkError(error, labelsRef.current).message || labelsRef.current.loadFailed);
      });
    return () => controller.abort();
  }, [addonId, kind, reload]);

  const statusLabel = useCallback((status: PhiSecretInstanceStatus) =>
    status === "active" ? labels.statusActive : status === "withdrawn" ? labels.statusWithdrawn : labels.statusUnused,
  [labels]);

  const options = useMemo<PhiControlOption<string>[]>(() => (instances ?? []).map((instance) => ({
    value: instance.id,
    label: `${instance.label} · ${fillPhiSecretInstanceText(labels.version, String(instance.version))} · ${statusLabel(readPhiSecretInstanceStatus(instance))}`,
    disabled: instance.state === "withdrawn",
  })), [instances, labels, statusLabel]);

  const chosen = value ? instances?.find((instance) => instance.id === value) ?? null : null;
  const handleChange = useCallback((next: string | undefined | null) => {
    if (!next) {
      onChange(null);
      return;
    }
    onChange(next, instances?.find((instance) => instance.id === next));
  }, [instances, onChange]);

  if (!addonId) return <PhiTypographyControl type="secondary">{labels.noAddon}</PhiTypographyControl>;
  if (!kind) return <PhiTypographyControl type="secondary">{labels.noKind}</PhiTypographyControl>;

  return (
    <PhiFlexControl vertical gap={4} style={{ width: "100%", minWidth: 0 }}>
      <PhiFlexControl align="center" gap={PHI_SPACE.xs} style={{ width: "100%", minWidth: 0 }}>
        <PhiSelectControl
          id={id}
          ariaLabel={ariaLabel}
          size={size}
          value={value ?? undefined}
          placeholder={instances === null && !failure ? labels.loading : labels.choose}
          disabled={disabled}
          allowClear
          options={options}
          getPopupContainer={getPopupContainer}
          style={{ flex: 1, minWidth: 0 }}
          onChange={handleChange as (next: string) => void}
        />
        {/* The Select's size, so the two stand as one row of controls. */}
        <PhiButtonControl
          label={labels.newCredential}
          ariaLabel={labels.createTitle}
          icon={<PhiIcon name="plus" size="inherit" />}
          size={size}
          disabled={disabled}
          onClick={() => setDialogOpen(true)}
        />
        {chosen ? (
          <PhiTagControl color={STATUS_COLORS[readPhiSecretInstanceStatus(chosen)]}>
            {statusLabel(readPhiSecretInstanceStatus(chosen))}
          </PhiTagControl>
        ) : null}
      </PhiFlexControl>
      {failure ? <PhiTypographyControl type="danger" role="alert">{failure}</PhiTypographyControl> : null}
      {dialogOpen ? (
        <PhiSecretInstanceDialog
          open
          mode="create"
          addonId={addonId}
          kind={kind}
          labels={statedLabels}
          onClose={() => setDialogOpen(false)}
          onSaved={(saved) => {
            setDialogOpen(false);
            setInstances((current) => [...(current ?? []), saved]);
            setReload((count) => count + 1);
            onChange(saved.id, saved);
          }}
        />
      ) : null}
    </PhiFlexControl>
  );
}
