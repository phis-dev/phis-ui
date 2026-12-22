import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalReceiver,
} from "../types/signals";

/*
 * The Page-scoped signal routes preset trees write again and again. A listener matches on channel,
 * action, value type and schema alike, so one wrong field in a copy is a dead wire nothing reports.
 * Each returns the plain route object a tree stores.
 */

function pageSignalRoute<TAction extends "activate" | "close">(
  routeKey: string,
  capabilityId: string,
  channel: string,
  action: TAction,
  receiver: PhiSignalReceiver,
) {
  return {
    routeKey,
    capabilityId,
    scope: "page" as const,
    channel,
    action,
    valueType: "none" as const,
    receiver,
  };
}

function tableActionSignalRoute(
  routeKey: string,
  capabilityId: string,
  receiver: PhiSignalReceiver,
) {
  return {
    routeKey,
    capabilityId,
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver,
  };
}

/** A Table's announcement of an action, to one receiver that decides by the action's key. */
export function phiTableActionRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return tableActionSignalRoute(routeKey, "actionActivate", receiver);
}

/** The input of a record or Form for the row a Table's action names. */
export function phiRecordOpenRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return tableActionSignalRoute(routeKey, "recordOpen", receiver);
}

/** A dialog's input for the action that opens it. */
export function phiOpenOnActionRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return tableActionSignalRoute(routeKey, "open", receiver);
}

/** A block's own reload input. */
export function phiReloadListenRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return pageSignalRoute(routeKey, "reload", "reload", "activate", receiver);
}

/** A saved Form tells `receiver` to read again. */
export function phiReloadOnSubmitRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return pageSignalRoute(routeKey, "submitSuccess", "reload", "activate", receiver);
}

/** A Form's own submit input, for the dialog button that sends it. */
export function phiSubmitListenRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return pageSignalRoute(routeKey, "submit", "submit", "activate", receiver);
}

/** A dialog's own close input. */
export function phiDialogCloseListenRoute(routeKey: string, receiver: PhiSignalReceiver) {
  return pageSignalRoute(routeKey, "close", "dialog", "close", receiver);
}
