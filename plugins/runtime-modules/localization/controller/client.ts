"use client";

import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhiRuntimeControllerPlugin, PhiSignalAddress, PhiSignalValue } from "../../../../types";
import { createPhiRuntimeControllerClient } from "../../../../components/runtime/runtime-controller-client-factory";
import { usePhiSignalDispatcher, usePhiSignalListener } from "../../../../components/runtime/runtime-signal-bus";
import { readPhiTableActionSignalValue } from "../../../../types/table-signal-values";
import { readPhiOverlayCloseRequest } from "../../../../types/cms-overlay";
import { dispatchPhiSignalCapability } from "../../../../components/runtime/runtime-signal-identity";
import {
  PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION,
  type PhiLocalizationControllerConfig,
} from "../controller/definition";

function PhiLocalizationControllerMount({
  address,
  config,
}: {
  address: PhiSignalAddress;
  config: PhiLocalizationControllerConfig;
}) {
  const dispatchSignal = usePhiSignalDispatcher();
  const [pendingEdit, setPendingEdit] = useState<{
    value: NonNullable<ReturnType<typeof readPhiTableActionSignalValue>>;
    correlationId: string;
  } | null>(null);
  const submittingRef = useRef(false);
  const deliveredEditRef = useRef<string | null>(null);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  /* One declared output, delivered through every route the Page wrote for it. */
  const emitCapability = useCallback((
    capabilityId: string,
    value: PhiSignalValue,
    correlationId: string,
  ) => dispatchPhiSignalCapability(dispatchSignal, address, emitRoutes, capabilityId, value, correlationId), [address, dispatchSignal, emitRoutes]);

  const closeEditor = useCallback((correlationId: string) => {
    emitCapability("dialogClose", null, correlationId);
  }, [emitCapability]);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== address) return;
    if (signal.channel === "action" && signal.action === "activate") {
      const action = readPhiTableActionSignalValue(signal.value);
      if (!action || action.actionKey !== "edit" || action.rowIdentity == null) return;
      deliveredEditRef.current = null;
      setPendingEdit({ value: action, correlationId: signal.correlationId });
      emitCapability("dialogOpen", null, signal.correlationId);
      return;
    }

    if (signal.channel === "command" && signal.action === "activate" && (signal.value === "save" || signal.value === "cancel")) {
      if (signal.value === "save") {
        if (!submittingRef.current) emitCapability("formSubmit", null, signal.correlationId);
      } else if (!submittingRef.current) {
        emitCapability("formReset", null, signal.correlationId);
        closeEditor(signal.correlationId);
      }
      return;
    }

    if (signal.channel === "dialog" && signal.action === "close") {
      const request = readPhiOverlayCloseRequest(signal.value);
      if (request && !submittingRef.current) {
        emitCapability("formReset", null, signal.correlationId);
        closeEditor(signal.correlationId);
      }
      return;
    }

    if (signal.channel === "submitting" && signal.action === "change" && typeof signal.value === "boolean") {
      submittingRef.current = signal.value;
      emitCapability("saveSubmitting", signal.value, signal.correlationId);
      return;
    }

    if (signal.channel === "submit" && signal.action === "activate") {
      closeEditor(signal.correlationId);
      emitCapability("reload", null, signal.correlationId);
      return;
    }

    if (signal.channel === "state" && signal.action === "change" && signal.value === false) {
      submittingRef.current = false;
      deliveredEditRef.current = null;
      setPendingEdit(null);
    }
  }, [address, closeEditor, emitCapability]), {
    scopes: ["page", "area"],
    channels: ["command", "action", "dialog", "submitting", "submit", "state"],
  },
  /* The address this listener answers for; without it the bus holds every signal sent here. */
  address);

  useEffect(() => {
    if (!pendingEdit) return;
    const deliveryKey = `${pendingEdit.correlationId}:${String(pendingEdit.value.rowIdentity)}`;
    if (deliveredEditRef.current === deliveryKey) return;
    deliveredEditRef.current = deliveryKey;
    emitCapability("recordOpen", pendingEdit.value, pendingEdit.correlationId);
  }, [emitCapability, pendingEdit]);

  return null;
}

export const PHI_LOCALIZATION_RUNTIME_CONTROLLER_PLUGIN = {
  ...PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION,
  renderController: ({ address, config }) => createElement(PhiLocalizationControllerMount, { address, config }),
} satisfies PhiRuntimeControllerPlugin<PhiLocalizationControllerConfig>;

export const PhiLocalizationRuntimeControllerClient = createPhiRuntimeControllerClient(
  PHI_LOCALIZATION_RUNTIME_CONTROLLER_PLUGIN,
);
