"use client";

import { useCallback, useMemo, useState } from "react";

import { PhiDialogControl } from "../../../../../components/controls/phi-dialog-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiFileDropControl } from "../../../../../components/controls/phi-file-drop-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiFormControl, type PhiFormControlFormInstance } from "../../../../../components/controls/phi-form-control";
import { PhiIcon } from "../../../../../components/shell/phi-icon";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../../../components/forms/form-provider-contract";
import { phiFormLabel as label } from "../../../../../components/forms/form-descriptor-text";
import { usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import { usePhiApplicationFeedback } from "../../../../../components/runtime/use-phi-application-feedback";
import { requestPhiJson } from "../../../../../helpers/client-json-request";
import { createPhiFormId } from "../../../../../types/form-id";
import type { PhiFormDescriptor } from "../../../../../types/form-descriptor";
import { PHI_SHARED_PACKAGE_NAME } from "../../../../../types/signals";
import { readPhiTableActionSignalValue } from "../../../../../types/table-signal-values";
import {
  buildPhiWellKnownFileUrl,
  encodePhiBase64,
  hasPhiWellKnownDotSegment,
  isPhiWellKnownNameListed,
  PHI_WELL_KNOWN_CONTENT_TYPES,
  PHI_WELL_KNOWN_MAX_BYTES,
  readPhiWellKnownRefusal,
} from "../../well-known";
import type { PhiWellKnownActionsWidgetConfig } from "./config";

/** The Label Set's words by their keys, as `admin-well-known-label-set.ts` states them. */
type Labels = Readonly<Record<
  | "upload_title" | "replace_title" | "upload_ok" | "cancel" | "choose_file" | "chosen_file" | "file_missing"
  | "uploaded" | "field_name" | "field_name_hint" | "field_name_required" | "field_type" | "field_type_hint"
  | "field_type_auto" | "error_failed" | "error_file_too_large" | "error_invalid_name" | "replace_label"
  | "overwrite_title" | "overwrite_text",
  string
>> & Readonly<Record<string, string>>;

/** The dialog's fields. Never submitted as a Form: the dialog's own button sends the file with their values. */
function buildDescriptor(replace: boolean): PhiFormDescriptor {
  return {
    schemaVersion: 1,
    key: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "admin/well-known-file"),
    labelSetKey: "@phis/ui/modules/admin/labels/well-known",
    fields: [
      {
        key: "name",
        fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
        label: label("field_name", "Name"),
        description: label("field_name_hint", "The path after /.well-known/."),
        autoComplete: "off",
        // Replacing keeps the name; a new name is an upload of its own. `config.disabled`, because no
        // Control reads a field's `readOnly`.
        ...(replace ? { config: { disabled: true } } : {}),
        validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: label("field_name_required", "Name the file.") }],
      },
      {
        key: "contentType",
        fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
        label: label("field_type", "Content type"),
        description: label("field_type_hint", "Needed only where the name does not say it."),
        emptyOption: { label: label("field_type_auto", "From the file name") },
        options: PHI_WELL_KNOWN_CONTENT_TYPES.map((value) => ({ value, label: label(value, value) })),
      },
    ],
    layout: { gap: { compact: "sm", medium: "base" } },
  };
}

function ignoreSubmit() {
  // Nothing submits this Form: the dialog's button sends the file with what it holds.
}

export function PhiWellKnownActionsWidgetClient({
  config,
  labels,
}: {
  config?: PhiWellKnownActionsWidgetConfig;
  labels: Labels;
}) {
  // `name` empty: a new file; else the one being replaced.
  const [open, setOpen] = useState<{ name: string } | null>(null);
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter();
  const listenRoutes = useMemo(() => config?.signalRoutes?.listens ?? [], [config?.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config?.signalRoutes?.emits ?? [], [config?.signalRoutes?.emits]);

  usePhiSignalListener(useCallback((signal) => {
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "tableAction" && candidate.channel === signal.channel && candidate.action === signal.action);
    if (!route || (signal.receiver !== "broadcast" && signal.receiver !== identity.receiver)) return;
    const action = readPhiTableActionSignalValue(signal.value);
    if (action?.actionKey === "upload") setOpen({ name: "" });
    else if (action?.actionKey === "replace" && typeof action.rowIdentity === "string") setOpen({ name: action.rowIdentity });
  }, [identity.receiver, listenRoutes]), useMemo(() => {
    if (listenRoutes.length === 0) return null;
    return {
      scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
      channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
    };
  }, [listenRoutes]), identity.receiver);

  const close = useCallback(() => setOpen(null), []);
  const saved = useCallback(() => {
    setOpen(null);
    emitPhiSignalCapability(emitSignal, emitRoutes, "changed", null);
  }, [emitRoutes, emitSignal]);

  return open ? <UploadDialog name={open.name} labels={labels} onClose={close} onSaved={saved} /> : null;
}

function UploadDialog({
  name,
  labels,
  onClose,
  onSaved,
}: {
  name: string;
  labels: Labels;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState<PhiFormControlFormInstance | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A new upload whose name is listed: asked about before it is sent.
  const [overwrite, setOverwrite] = useState<{ file: File; fileName: string; contentType: unknown } | null>(null);
  const { showMessage } = usePhiApplicationFeedback();
  const descriptor = useMemo(() => buildDescriptor(name !== ""), [name]);
  const initialValues = useMemo(() => ({ name }), [name]);

  const chooseFile = (next: File) => {
    setError(next.size > PHI_WELL_KNOWN_MAX_BYTES ? labels.error_file_too_large : null);
    setFile(next.size > PHI_WELL_KNOWN_MAX_BYTES ? null : next);
    // A new file is usually stored under its own name.
    if (!name && form && !form.getFieldsValue(true).name) form.setFieldsValue({ name: next.name });
  };

  const upload = async () => {
    if (!file) {
      setError(labels.file_missing);
      return;
    }
    const values = form?.getFieldsValue(true) ?? {};
    // Replacing sends the row's own name, whatever the field holds.
    const fileName = name || (typeof values.name === "string" ? values.name.trim() : "");
    if (!fileName) {
      setError(labels.field_name_required);
      return;
    }
    if (hasPhiWellKnownDotSegment(fileName)) {
      setError(labels.error_invalid_name);
      return;
    }
    const next = { file, fileName, contentType: values.contentType };
    if (!name && isPhiWellKnownNameListed(fileName)) {
      setError(null);
      setOverwrite(next);
      return;
    }
    await send(next);
  };

  const send = async ({ file, fileName, contentType }: { file: File; fileName: string; contentType: unknown }) => {
    setOverwrite(null);
    setBusy(true);
    setError(null);
    try {
      const reply = await requestPhiJson(buildPhiWellKnownFileUrl(fileName), {
        method: "PUT",
        body: {
          contentBase64: encodePhiBase64(new Uint8Array(await file.arrayBuffer())),
          ...(contentType ? { contentType } : {}),
        },
      });
      if (!reply.ok) {
        const words = Object.fromEntries(
          Object.entries(labels).flatMap(([key, text]) => key.startsWith("error_") ? [[key.slice("error_".length), text]] : []),
        );
        setError(readPhiWellKnownRefusal(reply.payload, words).message);
        setBusy(false);
        return;
      }
      showMessage({ level: "success", content: labels.uploaded });
      onSaved();
    } catch {
      setError(labels.error_failed);
      setBusy(false);
    }
  };

  return (
    <PhiDialogControl
      open
      title={name ? labels.replace_title.replace("%1", name) : labels.upload_title}
      mountPolicy="remount"
      onDismiss={onClose}
      alert={error ? { level: "error", showIcon: true, title: error } : null}
      actions={[
        { key: "cancel", label: labels.cancel, action: "cancel", onClick: onClose },
        { key: "upload", label: labels.upload_ok, type: "primary", loading: busy, onClick: () => void upload() },
      ]}
    >
      <PhiFlexControl vertical gap={12}>
        <PhiFlexControl align="center" gap={8}>
          <PhiFileDropControl onFile={chooseFile} disabled={busy}>
            {/* A click without an answer of its own still enables the Button: the drop control takes the click. */}
            <PhiButtonControl
              label={labels.choose_file}
              icon={<PhiIcon name="upload" />}
              disabled={busy}
              onClick={() => undefined}
            />
          </PhiFileDropControl>
          {file ? <PhiTypographyControl type="secondary">{labels.chosen_file.replace("%1", file.name)}</PhiTypographyControl> : null}
        </PhiFlexControl>
        <PhiFormControl
          descriptor={descriptor}
          labels={labels}
          initialValues={initialValues}
          submitOnEnter={false}
          disabled={busy}
          onFormReady={setForm}
          onSubmit={ignoreSubmit}
        />
      </PhiFlexControl>
      {overwrite ? (
        <PhiDialogControl
          open
          title={labels.overwrite_title.replace("%1", overwrite.fileName)}
          onDismiss={() => setOverwrite(null)}
          actions={[
            { key: "cancel", label: labels.cancel, action: "cancel", onClick: () => setOverwrite(null) },
            { key: "replace", label: labels.replace_label, type: "primary", onClick: () => void send(overwrite) },
          ]}
        >
          <PhiTypographyControl>{labels.overwrite_text}</PhiTypographyControl>
        </PhiDialogControl>
      ) : null}
    </PhiDialogControl>
  );
}
