import { createPhiPresetCmsInstanceIdMap, type PhiCmsPresetInstanceIdentity } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import type { PhiCmsPresetPageNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsFormWidgetSuccessText } from "../../../../types/core-widget-placements";
import { createPhiSignalAddress, createPhiSignalSubcontrolAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { PHI_BILLING_FORM_IDS, PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS, PHI_BILLING_SETTLEMENT_RESOURCE_KEY } from "../ids";
import { PHI_BILLING_RUNTIME_MODULE_FORMS } from "../forms";

type PhiPresetCmsInstanceIdScope = Omit<PhiCmsPresetInstanceIdentity, "nodeKey">;

/*
 * The payment and write-off dialogs of Accounting's document lists -- Documents and Dunning -- built once:
 * each list's row action opens a Form dialog on the document's `settlement` record.
 */

/** The nodes of one Form dialog, by its key: the Overlay, its Body and Footer, the Form and the Footer's toolbar. */
function formDialogIds(preset: PhiPresetCmsInstanceIdScope, key: string) {
  return createPhiPresetCmsInstanceIdMap(preset, [key, `${key}Body`, `${key}Footer`, `${key}Form`, `${key}Commands`]);
}

/** A Table's one action announcement, routed to one receiver. */
export function phiBillingTableActionRoute(routeKey: string, receiver: ReturnType<typeof createPhiSignalAddress>) {
  return {
    routeKey,
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver,
  };
}

/**
 * A Form dialog of the Page, opened by a Table row action on one document: `dialog` on the preset nodes
 * gives the Overlay as wide as its Form, its Body, Footer and the Footer's Command Toolbar (THIRD_PARTY_MODULES.md,
 * "Dialogs"; the reference is `phis-licenses`, `src/trees/form-dialog.ts`), and the Form placed in the Body
 * reads the row's `settlement` record as the dialog opens, names the document in the title, and on success
 * says so, closes the dialog and has the Table read again.
 */
export function buildPhiBillingDocumentFormDialog(nodes: PhiCmsPresetPageNodes, preset: PhiPresetCmsInstanceIdScope, input: {
  key: string;
  /** What the Table's routes to this dialog are named by: `<prefix>-open-<key>`, `<prefix>-record-<key>`. */
  routePrefix: string;
  sortOrder: number;
  actionKey: string;
  formId: (typeof PHI_BILLING_FORM_IDS)[keyof typeof PHI_BILLING_FORM_IDS];
  title: string;
  titleOf: { key: string; fallback: string };
  submitLabel: string;
  cancelLabel: string;
  savedMessage: PhiCmsFormWidgetSuccessText;
  tableAddress: ReturnType<typeof createPhiSignalAddress>;
}) {
  const { key } = input;
  const ids = formDialogIds(preset, key);
  const overlayAddress = createPhiSignalAddress("cms", ids[key]);
  const formAddress = createPhiSignalAddress("cms", ids[`${key}Form`]);
  const saveAddress = createPhiSignalSubcontrolAddress("cms", ids[`${key}Commands`], "submit");
  const form = PHI_BILLING_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === input.formId);
  if (!form) throw new Error(`The billing Form "${input.formId}" is not registered.`);
  const dialog = nodes.dialog({
    id: ids[key],
    bodyLayoutNodeId: ids[`${key}Body`],
    sortOrder: input.sortOrder,
    label: input.title,
    body: { label: input.title, form },
    config: {
      // Until the record names the document.
      title: input.title,
      // Every opening reads the document anew, and with it a new idempotency key.
      mountPolicy: "remount",
      // Nothing is mounted to answer a close request; while the Form saves, the dialog is busy and stays.
      closeMode: "immediate",
      openActionKey: input.actionKey,
      signalRoutes: {
        listens: [
          // The Table's own action channel, filtered by `openActionKey`: without it the dialog would open for every action.
          {
            routeKey: `${key}-open`,
            capabilityId: "open",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: overlayAddress,
          },
          { routeKey: `${key}-close`, capabilityId: "close", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          { routeKey: `${key}-busy`, capabilityId: "busy", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          { routeKey: `${key}-title`, capabilityId: "title", scope: "page", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
        ],
      },
    },
    commands: {
      footerLayoutNodeId: ids[`${key}Footer`],
      widgetId: ids[`${key}Commands`],
      label: input.title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: `${key}-commands`,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: input.cancelLabel, icon: "close" },
          { key: "submit", emits: [{ capabilityId: "submit", value: null }], label: input.submitLabel, variant: "primary" },
        ],
        signalRoutes: {
          emits: [
            { routeKey: `${key}-cancel`, capabilityId: "close", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
            { routeKey: `${key}-commands-submit`, capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none", receiver: formAddress },
          ],
          listens: [
            { routeKey: `${key}-commands-submit-loading`, capabilityId: "loading", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: saveAddress },
          ],
        },
      },
    },
  });
  const formWidget = nodes.widget({
    id: ids[`${key}Form`],
    parentLayoutNodeId: ids[`${key}Body`],
    typeKey: "form",
    slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
    sortOrder: 0,
    label: input.title,
    flags: PhiCmsFlags.NoTranslate,
    config: {
      formId: input.formId,
      formConfig: {},
      // The Footer presses the Form; a second button in the Body would be a second way to do the same.
      submit: "external",
      feedback: { mode: "message", successText: input.savedMessage },
      execution: { mode: "handler" },
      source: { providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents, resourceKey: PHI_BILLING_SETTLEMENT_RESOURCE_KEY },
      openActionKey: input.actionKey,
      titleFromRecord: { template: { kind: "label", key: input.titleOf.key, fallback: input.titleOf.fallback }, field: "document" },
      signalRoutes: {
        emits: [
          { routeKey: `${key}-success-close`, capabilityId: "submitSuccess", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          // The Table's reload listener takes no value, and a listener matches on the value type too.
          { routeKey: `${key}-success-reload`, capabilityId: "submitSuccess", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: input.tableAddress },
          { routeKey: `${key}-busy-emit`, capabilityId: "submitting", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          { routeKey: `${key}-submit-loading`, capabilityId: "submitting", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: saveAddress },
          { routeKey: `${key}-record-title`, capabilityId: "recordTitle", scope: "page", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
        ],
        listens: [
          { routeKey: `${key}-submit`, capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none", receiver: formAddress },
          {
            routeKey: `${key}-record-open`,
            capabilityId: "recordOpen",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: formAddress,
          },
        ],
      },
    },
  });
  return {
    overlay: dialog.overlay,
    layouts: dialog.layouts,
    widgets: [...dialog.widgets, formWidget],
    // The Table's one announcement reaches the dialog and its Form; each decides by the action's key.
    tableEmits: [
      phiBillingTableActionRoute(`${input.routePrefix}-open-${key}`, overlayAddress),
      phiBillingTableActionRoute(`${input.routePrefix}-record-${key}`, formAddress),
    ],
  };
}
