import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import type { PhiCmsPresetPageNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiFormDescriptor } from "../../../../types";
import type { PhiFormId } from "../../../../types/form-id";
import type { PhiCmsInstanceId } from "@phis/contracts/cms";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiControllerSignalAddress, type PhiSignalAddress, type PhiSignalRoute } from "../../../../types/signals";
import type { getPhiGroupFormLabels } from "../labels";

type PhiGroupLabels = Awaited<ReturnType<typeof getPhiGroupFormLabels>>;

/**
 * How the dialog's Form hands over what was entered: `handler` relays to Core and reports its success to
 * the Controller on `submit`; `signal` hands the values to the Controller on its own channel, for a write
 * whose body Core reads as numbers (`createValues`, `inviteValues`, `nestValues`), which the Controller
 * carries out.
 */
export type PhiGroupDialogSubmit =
  | { mode: "handler"; valuesRequest?: boolean }
  | {
    mode: "signal";
    channel: "createValues" | "inviteValues" | "editValues" | "nestValues";
    /**
     * The Form starts with values the Controller holds: it asks on this channel when it mounts and the
     * Controller answers on `values` (`editValuesRequest` for the edit Form).
     */
    valuesRequest?: { channel: string };
  };

/**
 * A dialog of the Groups Pages: its Form in the body, Cancel and the Form's own submit in the footer.
 * Both buttons speak to their receiver directly -- the dialog closes, the Form submits -- so nothing has to
 * relay them. The Form's answer goes to the Controller, which reloads and closes the dialog. One builder
 * for both Pages, so the administration and the App dialogs cannot drift apart.
 */
export function buildPhiGroupFormDialog({
  nodes,
  labels,
  controllerAddress,
  workflow,
  ids,
  text,
  formId,
  descriptor,
  openActionKey,
  overlayAddress,
  formAddress,
  sortOrder,
  submit,
}: {
  nodes: PhiCmsPresetPageNodes;
  labels: PhiGroupLabels;
  controllerAddress: PhiControllerSignalAddress;
  /** The route key prefix, `admin-groups-create`. */
  workflow: string;
  ids: { overlay: PhiCmsInstanceId; body: PhiCmsInstanceId; footer: PhiCmsInstanceId; form: PhiCmsInstanceId; commands: PhiCmsInstanceId };
  text: { title: string; submit: string };
  formId: PhiFormId;
  descriptor: PhiFormDescriptor;
  openActionKey: string;
  overlayAddress: PhiSignalAddress;
  formAddress: PhiSignalAddress;
  sortOrder: number;
  submit: PhiGroupDialogSubmit;
}) {
  const built = nodes.dialog({
    id: ids.overlay,
    bodyLayoutNodeId: ids.body,
    sortOrder,
    label: `${workflow}-modal`,
    // The dialog takes the width its Form needs.
    body: { form: { descriptor } },
    config: {
      title: text.title,
      // Opened afresh each time, so a dialog cancelled half filled starts empty again.
      mountPolicy: "remount",
      closeMode: "immediate",
      openActionKey,
      signalRoutes: {
        listens: [{
          routeKey: `${workflow}-open`,
          capabilityId: "open",
          scope: "page",
          channel: "action",
          action: "activate",
          valueType: "json",
          valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
          receiver: overlayAddress,
        }, {
          routeKey: `${workflow}-close`,
          capabilityId: "close",
          scope: "page",
          channel: "dialog",
          action: "close",
          valueType: "none",
          receiver: overlayAddress,
        }],
      },
    },
    commands: {
      footerLayoutNodeId: ids.footer,
      widgetId: ids.commands,
      label: text.submit,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: `${workflow}-commands`,
        textSource: PHI_TEXT_SOURCE_PRESET,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: labels.actions.cancel, icon: "close" },
          { key: "save", emits: [{ capabilityId: "submit", value: null }], label: text.submit, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [{
            routeKey: `${workflow}-cancel`,
            capabilityId: "close",
            scope: "page",
            channel: "dialog",
            action: "close",
            valueType: "none",
            receiver: overlayAddress,
          }, {
            routeKey: `${workflow}-commands-submit`,
            capabilityId: "submit",
            scope: "page",
            channel: "submit",
            action: "activate",
            valueType: "none",
            receiver: formAddress,
          }],
        },
      },
    },
  });
  const valuesRequestChannel = submit.mode === "signal"
    ? submit.valuesRequest?.channel ?? null
    : submit.valuesRequest ? "values" : null;
  const valuesRequestRoute: PhiSignalRoute[] = valuesRequestChannel ? [{
    // Opened on a selected group, the Form starts in it.
    routeKey: `${workflow}-values-request`,
    capabilityId: "valuesRequest",
    scope: "page",
    channel: valuesRequestChannel,
    action: "reload",
    valueType: "none",
    receiver: controllerAddress,
  }] : [];
  const emits: PhiSignalRoute[] = submit.mode === "signal"
    ? [{
      routeKey: `${workflow}-submit-values`,
      capabilityId: "submitValues",
      scope: "page",
      channel: submit.channel,
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      receiver: controllerAddress,
    }, ...valuesRequestRoute]
    : [{
      // A write belongs in the lists right away, and the dialog it came from is done.
      routeKey: `${workflow}-success`,
      capabilityId: "submitSuccess",
      scope: "page",
      channel: "submit",
      action: "activate",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
      receiver: controllerAddress,
    }, ...valuesRequestRoute];
  return {
    ...built,
    widgets: [
      nodes.widget({
        id: ids.form,
        parentLayoutNodeId: ids.body,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        label: text.title,
        config: {
          formId,
          formConfig: {},
          execution: submit.mode === "signal" ? { mode: "signal", phase: "submit" } : { mode: "handler" },
          signalRoutes: {
            emits,
            listens: [...(valuesRequestChannel ? [{
              routeKey: `${workflow}-values`,
              capabilityId: "valuesSet",
              scope: "page" as const,
              channel: "values",
              action: "change" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
              receiver: formAddress,
            }] : []), {
              routeKey: `${workflow}-submit`,
              capabilityId: "submit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: formAddress,
            }],
          },
        },
      }),
      ...built.widgets,
    ],
  };
}
