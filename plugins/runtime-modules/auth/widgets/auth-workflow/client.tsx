"use client";

import { isPhiRecord } from "../../../../../helpers/is-record";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PhiAuthWorkflowBody } from "./body";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { requestPhiLogout } from "../../../../../helpers/logout";
import { usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  usePhiSignalIdentity,
} from "../../../../../components/runtime/runtime-signal-identity";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalRouteSet,
  type PhiSignalValue,
} from "../../../../../types/signals";
import type { PhiAuthWorkflow } from "../../../../../types/auth-manifest";
import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { PHI_AUTH_COMPLETE_WORKFLOW, PHI_AUTH_MACHINE_STATEMENTS } from "../../machine";
import type { PhiAuthProofLabels } from "../../proof/labels";

export type PhiAuthWorkflowWidgetClientProps = {
  signalRoutes?: PhiSignalRouteSet | null;
  labels: PhiAuthWorkflowBodyLabels;
  proofLabels: PhiAuthProofLabels;
  /** The step the server found pending while it rendered this; `null` where none was. */
  initialWorkflow: PhiAuthWorkflow | null;
};

/**
 * What the Auth Controller says the workflow is.
 *
 * This Widget used to read the login handler's answer itself and keep the result, which meant a reload
 * part-way through a second factor emptied it -- for a state Core would still have answered for. The
 * Controller holds it now, from `serverPreload` on the way in and from the same form answer afterwards,
 * and this draws whatever it is told. `initialWorkflow` is only the first frame, read by the server from the
 * same answer as that preload: the Controller's reply and every broadcast after it replace it.
 */
function readWorkflow(value: unknown): PhiAuthWorkflow | null {
  if (!isPhiRecord(value)) return null;
  const workflow = (value as { workflow?: unknown }).workflow;
  return isPhiRecord(workflow)
    ? workflow as PhiAuthWorkflow
    : null;
}

export function PhiAuthWorkflowWidgetClient({
  signalRoutes,
  labels,
  proofLabels,
  initialWorkflow,
}: PhiAuthWorkflowWidgetClientProps) {
  const identity = usePhiSignalIdentity();
  const emitSignal = usePhiSignalEmitter(identity.sender);
  const emitRoutes = useMemo(() => signalRoutes?.emits ?? [], [signalRoutes?.emits]);
  const [workflow, setWorkflow] = useState<PhiAuthWorkflow | null>(initialWorkflow);
  /** The sign-in lapsed before this step: said here, above the sign-in form that starts it again. */
  const [signInLapsed, setSignInLapsed] = useState(false);
  /** Counts the steps a second step led to; the state alone may stay what it was. */
  const [stepsTaken, setStepsTaken] = useState(0);
  const active = workflow != null && workflow.state !== "complete";
  const complete = workflow?.state === "complete";

  const emitCapability = useCallback((capabilityId: string, value: PhiSignalValue) => {
    emitPhiSignalCapability(emitSignal, emitRoutes, capabilityId, value);
  }, [emitRoutes, emitSignal]);

  /*
   * Both ways the Controller's answer arrives: the broadcast it sends whenever the workflow changes,
   * and the reply to the question below. A signal addressed to some other Widget is not this one's.
   */
  usePhiSignalListener(
    (signal) => {
      if (signal.receiver !== "broadcast" && signal.receiver !== identity.receiver) return;
      setWorkflow(readWorkflow(signal.value));
      setSignInLapsed(isPhiRecord(signal.value) && (signal.value as { signInLapsed?: unknown }).signInLapsed === true);
    },
    // No scope: a reply to this address arrives in the scope the Widget is registered in, "page" on a Page.
    useMemo(() => ({
      channels: ["workflow"],
      actions: ["change"] as const,
      valueSchemas: [PHI_SIGNAL_VALUE_SCHEMAS.authWorkflowState],
    }), []),
    /*
     * Answering for this address is not optional: the reply to the request below is addressed here, and
     * a reader that does not name what it reads for leaves the bus holding those signals forever.
     */
    identity.receiver ?? null,
  );

  /*
   * Asked once on mount, because a broadcast is not held for somebody who was not there.
   *
   * An Overlay body mounts on first open, long after the Controller said what it had, so without this
   * the second factor would be missing precisely where the Login is a modal.
   */
  useEffect(() => {
    emitCapability("authWorkflowRequest", null);
  }, [emitCapability]);

  /*
   * The machine's statement, passed on to the Widgets that arrange themselves around it.
   *
   * Not this Widget's opinion: `awaitingCredentials` is what the Auth machine publishes, and this only
   * carries it the last hop. `complete` goes with it, so nothing offers to sign somebody in who just did.
   * It goes through here because a Page node cannot ask an Area Controller --
   * the question would materialize that Controller at page scope, which it does not allow.
   */
  useEffect(() => {
    emitCapability("conditionStateChange", {
      state: {
        [PHI_AUTH_MACHINE_STATEMENTS.awaitingCredentials]: !active,
        [PHI_AUTH_MACHINE_STATEMENTS.complete]: complete,
      },
    });
  }, [active, complete, emitCapability]);

  if (!active || !workflow) {
    if (signInLapsed && !complete) {
      return <PhiAlertControl level="warning" showIcon title={labels.signInTooLong} />;
    }
    return null;
  }

  return (
    <PhiAuthWorkflowBody
      // A next step starts clean: nothing typed or chosen for the step before it survives.
      key={`${workflow.state}:${stepsTaken}`}
      mode={workflow.state === "factor-enrollment-required" ? "enroll" : "challenge"}
      methodKeys={workflow.methodKeys}
      offersRecovery={workflow.recoveryCodes}
      next={workflow.next}
      labels={labels}
      proofLabels={proofLabels}
      onWorkflow={(next) => {
        setWorkflow(next);
        setStepsTaken((count) => count + 1);
        // The Controller keeps where signing in stands; it reads this as the Form's `complete: false`.
        emitCapability("submitSuccess", { ok: true, payload: { complete: false, workflow: next } });
      }}
      onStartOver={async () => {
        await requestPhiLogout();
        // A fresh document: nothing rendered or held for the abandoned sign-in outlives it.
        window.location.reload();
      }}
      onComplete={({ area, next }) => {
        setWorkflow(PHI_AUTH_COMPLETE_WORKFLOW);
        emitCapability("submitSuccess", { ok: true, payload: { area, next } });
      }}
    />
  );
}
