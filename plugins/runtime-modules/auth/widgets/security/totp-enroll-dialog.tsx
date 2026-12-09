"use client";

import { useEffect, useRef, useState } from "react";

import { PhiDialogControl } from "../../../../../components/controls/phi-dialog-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiOtpControl } from "../../../../../components/controls/phi-otp-control";
import { PhiQrCodeControl } from "../../../../../components/controls/phi-qr-code-control";
import { PhiSkeletonControl } from "../../../../../components/controls/phi-skeleton-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { readPhiJsonError, requestPhiJson } from "../../../../../helpers/client-json-request";

type Enrollment = { factorId: string; manualKey: string; otpauthUri: string };

/**
 * Adding an authenticator, as a Dialog over the Security panel rather than a swap of the panel's content.
 *
 * Two steps in one Dialog: the QR code, the manual key and the code to confirm, then -- when Core hands
 * out recovery codes -- those, which are shown once and closed with one button. Opening starts the
 * enrolment (Core creates a pending factor); Cancel and every other dismissal before confirmation delete
 * that pending factor again through the account's factor route, which is the only cancel Core has.
 */
export function PhiAuthTotpEnrollDialog({
  open,
  labels,
  cancelLabel,
  onClose,
  onEnrolled,
}: {
  open: boolean;
  labels: PhiAuthWorkflowBodyLabels;
  cancelLabel: string;
  onClose: () => void;
  /** A device is confirmed and, where there were codes, they have been acknowledged. */
  onEnrolled: () => Promise<void> | void;
}) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    const controller = new AbortController();
    void (async () => {
      try {
        const { ok, payload } = await requestPhiJson<Enrollment>("/api/auth/workflow/totp/enroll", {
          method: "POST",
          csrf: true,
          signal: controller.signal,
        });
        if (!ok || !payload?.factorId || !payload.otpauthUri) {
          throw new Error(readPhiJsonError(payload, labels.errors.setupFailed));
        }
        setEnrollment(payload);
      } catch (caught) {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : labels.errors.setupFailed);
        }
      }
    })();
    return () => controller.abort();
  }, [open, labels.errors.setupFailed]);

  function reset() {
    setEnrollment(null);
    setCode("");
    setError(null);
    setRecoveryCodes(null);
    setBusy(false);
  }

  async function cancel() {
    const pending = enrollment;
    reset();
    onClose();
    if (!pending) return;
    // Best effort: a pending factor never counts as an authenticator, so a refusal leaves nothing behind that is used.
    await requestPhiJson(`/api/auth/account/factors/${encodeURIComponent(pending.factorId)}`, {
      method: "DELETE",
      csrf: true,
    }).catch(() => undefined);
  }

  async function finish() {
    reset();
    onClose();
    await onEnrolled();
  }

  async function confirm() {
    if (!enrollment) return;
    setBusy(true);
    setError(null);
    try {
      const { ok, payload } = await requestPhiJson<{ recoveryCodes?: string[] }>(
        "/api/auth/workflow/totp/confirm",
        { method: "POST", body: { factorId: enrollment.factorId, code }, csrf: true },
      );
      // The HTTP status is the answer; Core's reply for a signed-in account carries no `ok` of its own.
      if (!ok) throw new Error(readPhiJsonError(payload, labels.errors.verifyFailed));
      if (Array.isArray(payload?.recoveryCodes) && payload.recoveryCodes.length > 0) {
        setRecoveryCodes(payload.recoveryCodes);
        return;
      }
      await finish();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.errors.verifyFailed);
    } finally {
      setBusy(false);
    }
  }

  const recovering = recoveryCodes !== null;
  return (
    <PhiDialogControl
      open={open}
      title={recovering ? labels.recovery.title : labels.enroll.title}
      alert={error
        ? { level: "error", showIcon: true, title: error }
        : recovering
          ? { level: "success", showIcon: true, title: labels.recovery.title, description: labels.recovery.description }
          : null}
      mask={{ appearance: "normal", allowOutsideInteraction: false, closable: false }}
      onDismiss={() => void (recovering ? finish() : cancel())}
      actions={recovering
        ? [{ key: "done", type: "primary", label: labels.recovery.acknowledge, onClick: () => void finish() }]
        : [
          { key: "cancel", label: cancelLabel, onClick: () => void cancel() },
          {
            key: "confirm",
            type: "primary",
            label: labels.verify,
            loading: busy,
            disabled: !enrollment || !/^\d{6}$/.test(code),
            onClick: () => void confirm(),
          },
        ]}
    >
      {recovering ? (
        <PhiFlexControl vertical gap="small">
          {recoveryCodes.map((recoveryCode) => (
            <PhiTypographyControl key={recoveryCode} copyable code>{recoveryCode}</PhiTypographyControl>
          ))}
        </PhiFlexControl>
      ) : (
        <PhiFlexControl vertical gap="middle" align="center">
          <PhiTypographyControl presentation="paragraph" type="secondary">{labels.enroll.intro}</PhiTypographyControl>
          {enrollment ? (
            <>
              <PhiQrCodeControl value={enrollment.otpauthUri} type="svg" />
              <PhiTypographyControl copyable code>{enrollment.manualKey}</PhiTypographyControl>
              <PhiOtpControl
                ariaLabel={labels.enroll.codeAriaLabel}
                length={6}
                value={code}
                onChange={setCode}
                disabled={busy}
              />
            </>
          ) : error ? null : <PhiSkeletonControl lines={4} />}
        </PhiFlexControl>
      )}
    </PhiDialogControl>
  );
}
