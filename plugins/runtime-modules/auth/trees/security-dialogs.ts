import type { PhiCmsInstanceId } from "@phis/contracts/cms";

import { PhiCmsFlags } from "../../../../constants/phi-cms";
import type { PhiCmsPresetPageNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsContentWidgetNode } from "../../../../types/cms";
import type { PhiFormDescriptor } from "../../../../types";
import type { PhiFormId } from "../../../../types/form-id";
import type { PhiProviderResourceSource } from "../../../../types/runtime-data-provider";
import {
  createPhiSignalAddress,
  createPhiSignalSubcontrolAddress,
  type PhiSignalRoute,
} from "../../../../types/signals";
import {
  phiDialogCloseListenRoute,
  phiOpenOnActionRoute,
  phiRecordOpenRoute,
  phiSubmitListenRoute,
} from "../../../../helpers/preset-signal-routes";

/**
 * A dialog of the Security Page: what a panel's Widget asks for -- adding an authenticator app, and next a
 * passkey -- as an Overlay of the Page, built with `nodes.dialog` like every other dialog.
 *
 * The shape, which the next one copies by calling this rather than by copying it:
 * - **Opened by a panel's Widget.** The Widget emits a capability of its own (`addAuthenticator`); the
 *   caller routes it to `open` here (`dialog/activate`, no value). A dialog opened by another dialog's
 *   Form (the recovery codes after a confirmation) is opened the same way, from that Form's `submitSuccess`.
 *   A panel that is a Table opens it by an action instead (`openActionKey`): the Table announces every
 *   action on its `actionActivate`, and the dialog -- and a Form that edits the row (`form.record`) --
 *   decides by the action's key whether it was meant (OVERLAYS.md).
 * - **Its body is the caller's Widgets, then at most one Form.** Display Widgets stand above the Form and
 *   hand it what nobody types (`valuesSet`, the enrolment's `factorId`); the Form is a registered one,
 *   submitted through its handler by the Form relay.
 * - **Its footer is a Command Toolbar.** With a Form: Cancel, which closes, and the Form's verb, which
 *   presses the Form's `submit`; while the Form submits the dialog refuses a dismissal and the button
 *   shows that it is working. Without one: a single button that closes it.
 * - **A Form that went through closes its dialog**, and tells whoever else needs to know through the
 *   caller's routes (`successRoutes`): the list in the panel reads itself again, a next dialog opens.
 *
 * No Controller: every step is a route the Page states (OVERLAYS.md, "A dialog needs no Controller unless
 * it keeps state"). Each dialog is `remount`, so it starts afresh every time it opens.
 */
export type PhiSecurityDialogIds = {
  overlay: PhiCmsInstanceId;
  body: PhiCmsInstanceId;
  footer: PhiCmsInstanceId;
  commands: PhiCmsInstanceId;
  /** The Form Widget's id, where the dialog holds a Form. */
  form?: PhiCmsInstanceId;
};

export type PhiSecurityDialogBodyWidget = {
  id: PhiCmsInstanceId;
  typeKey: string;
  label: string;
  config: Record<string, unknown>;
};

export type PhiSecurityDialogInput = {
  nodes: PhiCmsPresetPageNodes;
  /** The route key prefix, `security-totp`. */
  workflow: string;
  ids: PhiSecurityDialogIds;
  sortOrder: number;
  /** Already in the reader's language. */
  title: string;
  /**
   * The Table action that opens it, where a Table is the panel: the dialog listens to the Table's action
   * announcements and opens for this key only. Without it, `open` takes no value.
   */
  openActionKey?: string;
  /** What stands in the body above the Form. */
  bodyWidgets: readonly PhiSecurityDialogBodyWidget[];
  form?: {
    formId: PhiFormId;
    descriptor: PhiFormDescriptor;
    label: string;
    /** The footer button that submits it. */
    submitLabel: string;
    /**
     * The Form sends something a body Widget has to make first (a passkey, a pending factor): the submit is
     * greyed out until that Widget says so on its `ready` output, routed to the footer's submit button.
     */
    submitAwaitsReady?: boolean;
    /** Who hears that the submit was refused, besides the reader. */
    errorRoutes?: readonly Omit<PhiSignalRoute, "capabilityId" | "scope">[];
    /** Where the Form's success goes besides closing this dialog, in order. */
    successRoutes?: readonly Omit<PhiSignalRoute, "capabilityId" | "scope">[];
    /** What the Form hears besides its footer's submit: `valuesSet` from a Widget above it. */
    listens?: readonly PhiSignalRoute[];
    /**
     * The row it edits, read through the Table's Provider when the dialog opens on the dialog's
     * `openActionKey` (the Table routes its `actionActivate` to the Form as well).
     */
    record?: { source: PhiProviderResourceSource };
  };
  /** The single footer button of a dialog without a Form, which closes it. */
  closeLabel?: string;
};

export function buildPhiSecurityDialog(input: PhiSecurityDialogInput) {
  const { nodes, workflow, ids, form } = input;
  const overlayAddress = createPhiSignalAddress("cms", ids.overlay);
  if (form && !ids.form) throw new Error(`Security dialog "${workflow}" holds a Form but names no id for it.`);
  if (form?.record && !input.openActionKey) {
    throw new Error(`Security dialog "${workflow}" edits a row but names no Table action that opens it.`);
  }
  const formAddress = ids.form ? createPhiSignalAddress("cms", ids.form) : null;
  const closeRoute = phiDialogCloseListenRoute(`${workflow}-cancel`, overlayAddress) satisfies PhiSignalRoute;

  const dialog = nodes.dialog({
    id: ids.overlay,
    bodyLayoutNodeId: ids.body,
    sortOrder: input.sortOrder,
    label: input.title,
    // A dialog with a Form is as wide as the Form needs; one without keeps the reading measure.
    body: { label: input.title, ...(form ? { form: { descriptor: form.descriptor } } : {}) },
    config: {
      title: input.title,
      mountPolicy: "remount",
      closeMode: "immediate",
      // A click beside it would throw away what it shows; the close button and Escape still close it.
      flags: PhiCmsFlags.MaskKeepsOpen,
      ...(input.openActionKey ? { openActionKey: input.openActionKey } : {}),
      signalRoutes: {
        listens: [
          input.openActionKey
            // The Table's own action channel, filtered by `openActionKey`: without it the dialog would open for every action.
            ? phiOpenOnActionRoute(`${workflow}-open`, overlayAddress)
            : { routeKey: `${workflow}-open`, capabilityId: "open", scope: "page", channel: "dialog", action: "activate", valueType: "none", receiver: overlayAddress },
          phiDialogCloseListenRoute(`${workflow}-close`, overlayAddress),
          ...(form ? [{ routeKey: `${workflow}-busy`, capabilityId: "busy", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress } satisfies PhiSignalRoute] : []),
        ],
      },
    },
    commands: {
      footerLayoutNodeId: ids.footer,
      widgetId: ids.commands,
      label: input.title,
      footerLabel: input.title,
      flags: PhiCmsFlags.NoTranslate,
      config: form && formAddress ? {
        key: `${workflow}-commands`,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], action: "cancel", icon: "close" },
          {
            key: "submit",
            emits: [{ capabilityId: "submit", value: null }],
            label: form.submitLabel,
            variant: "primary",
            // Greyed out until a body Widget has what the Form sends (`submitAwaitsReady`).
            ...(form.submitAwaitsReady ? { disabled: true } : {}),
          },
        ],
        signalRoutes: {
          emits: [
            closeRoute,
            phiSubmitListenRoute(`${workflow}-commands-submit`, formAddress),
          ],
          listens: [...(form.submitAwaitsReady ? [{
            routeKey: `${workflow}-commands-submit-enabled`,
            capabilityId: "enabled",
            scope: "page",
            channel: "enabled",
            action: "change",
            valueType: "boolean",
            receiver: createPhiSignalSubcontrolAddress("cms", ids.commands, "submit"),
          } satisfies PhiSignalRoute] : []), {
            routeKey: `${workflow}-commands-submit-loading`,
            capabilityId: "loading",
            scope: "page",
            channel: "loading",
            action: "change",
            valueType: "boolean",
            receiver: createPhiSignalSubcontrolAddress("cms", ids.commands, "submit"),
          }],
        },
      } : {
        key: `${workflow}-commands`,
        buttons: [
          { key: "close", emits: [{ capabilityId: "close", value: null }], label: input.closeLabel ?? input.title, variant: "primary" },
        ],
        signalRoutes: { emits: [closeRoute] },
      },
    },
  });

  let slot = 0;
  const bodyWidgets: PhiCmsContentWidgetNode[] = input.bodyWidgets.map((widget) => nodes.widget({
    id: widget.id,
    parentLayoutNodeId: ids.body,
    typeKey: widget.typeKey,
    slotIndex: slot,
    sortOrder: slot++,
    label: widget.label,
    flags: PhiCmsFlags.NoTranslate,
    config: widget.config,
  }));
  const formWidgets: PhiCmsContentWidgetNode[] = form && ids.form && formAddress ? [nodes.widget({
    id: ids.form,
    parentLayoutNodeId: ids.body,
    typeKey: "form",
    slotIndex: slot,
    sortOrder: slot,
    label: form.label,
    flags: PhiCmsFlags.NoTranslate,
    config: {
      formId: form.formId,
      formConfig: {},
      // No button of its own: the footer presses it, and a second one in the body would be the same press twice.
      execution: { mode: "handler" },
      ...(form.record && input.openActionKey
        ? { source: form.record.source, openActionKey: input.openActionKey }
        : { source: null }),
      signalRoutes: {
        emits: [
          // The caller's first: a Widget in this body that has to hear the answer hears it before the close.
          ...(form.successRoutes ?? []).map((route): PhiSignalRoute => ({ ...route, capabilityId: "submitSuccess", scope: "page" })),
          ...(form.errorRoutes ?? []).map((route): PhiSignalRoute => ({ ...route, capabilityId: "submitError", scope: "page" })),
          { routeKey: `${workflow}-success-close`, capabilityId: "submitSuccess", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          { routeKey: `${workflow}-submitting-busy`, capabilityId: "submitting", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          {
            routeKey: `${workflow}-submit-loading`,
            capabilityId: "submitting",
            scope: "page",
            channel: "loading",
            action: "change",
            valueType: "boolean",
            receiver: createPhiSignalSubcontrolAddress("cms", ids.commands, "submit"),
          },
        ],
        listens: [
          phiSubmitListenRoute(`${workflow}-submit`, formAddress),
          ...(form.record ? [phiRecordOpenRoute(`${workflow}-record`, formAddress) satisfies PhiSignalRoute] : []),
          ...(form.listens ?? []),
        ],
      },
    },
  })] : [];

  return {
    overlay: dialog.overlay,
    layouts: dialog.layouts,
    widgets: [...bodyWidgets, ...formWidgets, ...dialog.widgets],
    overlayAddress,
    formAddress,
  };
}
