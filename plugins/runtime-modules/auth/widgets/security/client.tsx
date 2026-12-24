"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { PhiBlockRuntime } from "../../../../../types";
import { PhiTagControl } from "../../../../../components/controls/phi-tag-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiCardControl } from "../../../../../components/controls/phi-card-control";
import { PhiEntryListControl } from "../../../../../components/controls/phi-entry-list-control";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiConfirmControl } from "../../../../../components/controls/phi-confirm-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { usePhiIntlTimeZone } from "../../../../../components/root/phi-intl-locale";
import { formatPhiDateTime } from "../../../../../helpers/format-date-time";
import { PHI_LAYOUT_GAP } from "../../../../../theme/antd-css-var-contract";
import { readPhiJsonError, readPhiJsonPayload, requestPhiJson } from "../../../../../helpers/client-json-request";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "../../../../../helpers/shared-pending-read";
import {
  formatPhiAuthSecurityWidgetLabel,
  type PhiAuthSecurityWidgetLabels,
} from "../../../../../components/widgets/label-types/security";
import { createPhiSignalCorrelationId, usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import type { PhiAuthSecurityWidgetConfig } from "./config";

type SecurityPayload = {
  /** What the Site asks of this account: a second factor, or an authenticator app or a passkey; `null`: nothing. */
  policy: { factor: { requirement: "second-factor" | "strong-second-factor" | null } };
  factors: Array<{
    id: string;
    type: number;
    label: string | null;
    confirmedAt: string | null;
    createdAt: string | null;
    lastUsedAt: string | null;
  }>;
};

export function PhiAuthSecurityWidgetClient({
  apiPath = "/api/auth/account/security",
  runtime,
  labels,
  config,
}: {
  apiPath?: string;
  /** The Widget's padding, as the account avatar applies it, around every state it draws; and its routes. */
  config?: PhiAuthSecurityWidgetConfig;
  /** The page's locale, which dates are written in; the browser's own language is not the Site's. */
  runtime: Pick<PhiBlockRuntime, "locale">;
  labels: PhiAuthSecurityWidgetLabels;
}) {
  const [payload, setPayload] = useState<SecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const listenRoutes = useMemo(() => config?.signalRoutes?.listens ?? [], [config?.signalRoutes?.listens]);
  const emitRoutes = useMemo(() => config?.signalRoutes?.emits ?? [], [config?.signalRoutes?.emits]);
  const pageLocale = runtime.locale.current;
  const timeZone = usePhiIntlTimeZone();

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetchPhiSharedRead(apiPath, signal);
      const ok = response.ok;
      const next = await readPhiJsonPayload<SecurityPayload>(response);
      /*
       * The HTTP status is the answer. The body is the account's state and carries no `ok` of its own:
       * asking it for one refused every answer, and the panel said "could not be loaded" to everybody.
       */
      if (!ok || !next || !Array.isArray(next.factors) || next.policy?.factor?.requirement === undefined) {
        throw new Error(labels.errors.loadFailed);
      }
      setPayload(next);
      setError(null);
    } catch (caught) {
      if (!signal?.aborted) setError(caught instanceof Error ? caught.message : labels.errors.loadFailed);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [apiPath, labels.errors.loadFailed]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void load(controller.signal));
    return () => controller.abort();
  }, [load]);

  // `reload`: the enrolment dialog confirmed a device, and the list is read again.
  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== identity.receiver) return;
    const route = listenRoutes.find((candidate) =>
      candidate.capabilityId === "reload" &&
      candidate.channel === signal.channel &&
      candidate.action === signal.action);
    if (route) void load();
  }, [identity.receiver, listenRoutes, load]), useMemo(() => listenRoutes.length === 0 ? null : {
    scopes: Array.from(new Set(listenRoutes.map((route) => route.scope))),
    channels: Array.from(new Set(listenRoutes.map((route) => route.channel))),
  }, [listenRoutes]), identity.receiver);

  /*
   * The removal is one delete behind a confirm, which no Form expresses: there is nothing to fill
   * in. The answer is the list read again, because the server decides what remains.
   */
  async function removeAndReload(path: string, failedMessage: string) {
    try {
      const reply = await requestPhiJson(path, {
        method: "DELETE",
        csrf: true,
        csrfUnavailableMessage: labels.errors.csrfFailed,
      });
      if (!reply.ok) {
        // The last required factor has words of this page's own; any other refusal says what Core said.
        const code = (reply.payload as { code?: unknown } | null)?.code;
        throw new Error(code === "last_required_factor"
          ? labels.errors.lastRequiredFactor
          : readPhiJsonError(reply.payload, failedMessage));
      }
      forgetPhiSharedReads();
      // The recovery codes beside this panel depend on which factors are left.
      emitPhiSignalCapability(emitSignal, emitRoutes, "changed", null, createPhiSignalCorrelationId());
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : failedMessage);
    }
  }

  function removeFactor(factorId: string) {
    return removeAndReload(
      `/api/auth/account/factors/${encodeURIComponent(factorId)}`,
      labels.errors.factorRemoveFailed,
    );
  }

  const padding = config?.padding;
  if (loading || !payload) {
    return (
      <PhiFlexControl vertical style={{ padding }}>
        {loading
          ? <PhiSkeletonControl lines={8} withTitle />
          : <PhiAlertControl level="error" showIcon title={error ?? labels.errors.unavailable} />}
      </PhiFlexControl>
    );
  }

  return (
    /*
     * The parts stand the Theme's Layout gap apart (`PHI_LAYOUT_GAP`, 13 unless the Theme says otherwise),
     * the step a Layout that states no gap of its own takes. `large` was Ant Design's `paddingLG`, 55 on
     * this scale, and the paragraph's own margin came on top of it (owner, 2026-11-26).
     */
    <PhiFlexControl vertical gap={PHI_LAYOUT_GAP} style={{ padding }}>
      {/* No heading and no intro: the Settings panel this stands in is titled and described by its own (i) hint. */}
      {error ? <PhiAlertControl level="error" showIcon title={error} dismissible onDismiss={() => setError(null)} /> : null}
      <PhiCardControl
        title={labels.authenticators.title}
        toolbar={(
          <PhiButtonControl
            type="primary"
            size="small"
            label={labels.authenticators.add}
            // The Page's enrolment dialog opens; a new exchange, so a correlation of its own.
            onClick={() => emitPhiSignalCapability(emitSignal, emitRoutes, "addAuthenticator", null, createPhiSignalCorrelationId())}
          />
        )}
      >
        <PhiEntryListControl
          emptyDescription={labels.authenticators.empty}
          entries={payload.factors
            .filter((factor) => factor.type === 2 && factor.confirmedAt)
            .map((factor) => ({
              key: String(factor.id),
              title: factor.label ?? labels.authenticators.unnamed,
              description: factor.lastUsedAt
                ? formatPhiAuthSecurityWidgetLabel(
                    labels.authenticators.lastUsed,
                    formatPhiDateTime(factor.lastUsedAt, pageLocale, timeZone),
                  )
                : labels.authenticators.neverUsed,
              status: payload.policy.factor.requirement !== null
                ? <PhiTagControl color="blue">{labels.authenticators.required}</PhiTagControl>
                : null,
              action: (
                <PhiConfirmControl
                  title={labels.authenticators.removeConfirm}
                  confirmLabel={labels.authenticators.remove}
                  cancelLabel={labels.confirmCancel}
                  onConfirm={() => void removeFactor(factor.id)}
                  danger
                  trigger={{ label: labels.authenticators.remove, type: "link", danger: true }}
                />
              ),
            }))}
        />
      </PhiCardControl>
    </PhiFlexControl>
  );
}
