import { createPhiPresetCmsInstanceIdMap, type PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import type { PhiRuntimeDataProviderKey } from "../../../../types/runtime-data-provider";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes, type PhiCmsPresetPageNodes } from "../../../../helpers/cms-preset-nodes";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiCmsOverlayNode,
  PhiCmsPageNode,
  PhiResolvedCmsPageTree,
} from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiRecordFieldDefinition } from "../../../../types/record-widget";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { createPhiSignalAddress, createPhiSignalSubcontrolAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import type { PhiFormId } from "../../../../types/form-id";
import type { PhiCmsFormWidgetSuccessText } from "../../../../types/core-widget-placements";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess, type PhiViewerAccessPolicy } from "../../../../types/access";
import type { PhiSettingsPageShellPanel } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { PHI_TAXES_PAGE_PRESET_KEYS, PHI_TAXES_RUNTIME_MODULE_ID } from "../ids";
import { PHI_TAXES_RUNTIME_MODULE_FORMS } from "../forms";
import { buildPhiTaxesValueMaps, getPhiTaxesWordLabels } from "../labels";

/*
 * What every Taxes Page is built from: the base scaffold with the Page's Tables in its slots, the
 * dialogs those Tables open -- a Form's or a record's -- and, for a viewer Core would
 * refuse, one sentence instead of anything that reads.
 */

/** A Provider resource a Table, a record or a Form reads, with the words it is handed. */
type PhiTaxesSource = Record<"providerKey", PhiRuntimeDataProviderKey> & { resourceKey: string; params?: Record<string, unknown> };

/** The words every Page names alike, and the maps read by value. */
export async function loadPhiTaxesWords(runtime: PhiBlockRuntime) {
  const words = await getPhiTaxesWordLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return { words, maps: buildPhiTaxesValueMaps(words) };
}

/** The colour of a taxability or a mark as a Tag: what is charged quietly, what is not charged as a warning. */
export const PHI_TAXES_COLORS = {
  taxability: {
    taxable: "processing",
    "zero-rated": "default",
    exempt: "default",
    "outside-scope": "default",
    "reverse-charge": "warning",
    "not-registered": "warning",
  },
  marks: {
    "reverse-charge": "processing",
    sourced: "default",
    silent: "warning",
    "looks-ahead": "default",
    billed: "warning",
    "not-registered": "warning",
  },
} as const;

/** The ids of a Page's own nodes, derived from its preset identity as the dialogs derive theirs. */
export function createPhiTaxesPageIds<const TKey extends string>(presetKey: string, keys: readonly TKey[]) {
  return createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID, presetKey }, keys);
}

export function phiTaxesPageMeta(title: string, source: string, description: string, descriptionSource: string) {
  return {
    title: { msgId: 0, source, value: title },
    description: { msgId: 0, source: descriptionSource, value: description },
  };
}

/**
 * The Tables of the Settings page a write of another part changes. The parts derive their ids from the same
 * preset identity, so one can name another's Table.
 */
export function phiTaxesSettingsTableIds() {
  return createPhiTaxesPageIds(PHI_TAXES_PAGE_PRESET_KEYS.settings, ["widgetRates", "widgetRegistrations", "widgetChanges"]);
}

/** A Table's finished mutation tells another Table to read again; the reload listener takes no value. */
export function phiTaxesReloadOnMutation(routeKey: string, tableId: string) {
  return {
    routeKey,
    capabilityId: "mutationChange",
    scope: "page" as const,
    channel: "reload",
    action: "activate" as const,
    valueType: "none" as const,
    receiver: createPhiSignalAddress("cms", tableId),
  };
}

/** A Table's announcement of an action, to one receiver that decides by the action's key. */
export function phiTaxesTableActionRoute(routeKey: string, receiverId: string) {
  return {
    routeKey,
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver: createPhiSignalAddress("cms", receiverId),
  };
}

/** A Table's own reload input. */
export function phiTaxesTableReloadListen(routeKey: string, tableId: string) {
  return {
    routeKey,
    capabilityId: "reload",
    scope: "page" as const,
    channel: "reload",
    action: "activate" as const,
    valueType: "none" as const,
    receiver: createPhiSignalAddress("cms", tableId),
  };
}

/** A saved dialog's Form tells a Table to read again; the reload listener takes no value. */
function phiTaxesReloadOnSuccess(routeKey: string, tableId: string) {
  return {
    routeKey,
    capabilityId: "submitSuccess",
    scope: "page" as const,
    channel: "reload",
    action: "activate" as const,
    valueType: "none" as const,
    receiver: createPhiSignalAddress("cms", tableId),
  };
}

/** A Form's or a record's input for the row a Table's action names. */
function phiTaxesRecordOpenListen(routeKey: string, receiverId: string) {
  return {
    routeKey,
    capabilityId: "recordOpen",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver: createPhiSignalAddress("cms", receiverId),
  };
}

function descriptorOf(formId: string) {
  const form = PHI_TAXES_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === formId);
  if (!form) throw new Error(`The Taxes Form "${formId}" is not registered.`);
  return form.descriptor;
}

/**
 * A Form dialog of a Taxes Page: a Form in a Modal, opened by a Table action. Opened on a row (`record`),
 * the Form reads the row through the Table's Provider as the dialog opens; a saved dialog closes, says
 * `savedMessage` and has the Tables named read again.
 *
 * `nodeKey` names the whole dialog: the Overlay, its Body and Footer, the Form (`<nodeKey>Form`, which a
 * Table that routes a row to it derives the same way) and the Footer's Command Toolbar.
 */
export type PhiTaxesFormDialog = {
  nodeKey: string;
  title: string;
  openActionKey: string;
  formId: PhiFormId;
  submitLabel: string;
  cancelLabel: string;
  /**
   * What a saved dialog says, translated: a text, or one with values of Core's answer in it
   * (FORMS.md, "Form Widget", `feedback`).
   */
  savedMessage?: PhiCmsFormWidgetSuccessText;
  /** The row's Provider resource, which the Form reads as the dialog opens on a row. */
  record?: { source: PhiTaxesSource };
  reloadTableIds?: readonly PhiCmsInstanceId[];
};

/** Declares one Form dialog of a Taxes Page (`PhiTaxesFormDialog`). */
export function phiTaxesFormDialog(dialog: PhiTaxesFormDialog): PhiTaxesFormDialog {
  return dialog;
}

/**
 * The nodes of one Form dialog, built as every Module's dialog is: `dialog` on `createPhiCmsPresetNodes`
 * gives the Overlay as wide as its Form, its Body and Footer and the Footer's Command Toolbar
 * (THIRD_PARTY_MODULES.md, "Dialogs"); the Form in the Body is placed here.
 *
 * The Footer presses the Form through its `submit` capability, so the Form draws no button of its own.
 * While it saves, its `submitting` keeps the dialog from being dismissed and shows on the Save button; a
 * save closes the dialog, and the Table hears it on its reload input (OVERLAYS.md, "Runtime and signaling").
 */
function buildPhiTaxesFormDialogNodes(
  nodes: PhiCmsPresetPageNodes,
  presetKey: string,
  dialog: PhiTaxesFormDialog,
  sortOrder: number,
) {
  const key = dialog.nodeKey;
  const ids = createPhiTaxesPageIds(presetKey, [key, `${key}Body`, `${key}Footer`, `${key}Form`, `${key}Commands`]);
  const formWidgetId = ids[`${key}Form`];
  const commandsId = ids[`${key}Commands`];
  const overlayAddress = createPhiSignalAddress("cms", ids[key]);
  const formAddress = createPhiSignalAddress("cms", formWidgetId);
  const saveAddress = createPhiSignalSubcontrolAddress("cms", commandsId, "submit");

  const built = nodes.dialog({
    id: ids[key],
    bodyLayoutNodeId: ids[`${key}Body`],
    sortOrder,
    label: dialog.title,
    body: { label: dialog.title, form: { descriptor: descriptorOf(dialog.formId) } },
    config: {
      title: dialog.title,
      // A dialog that adds and one that changes a row both start from what they were given.
      mountPolicy: "remount",
      // Nothing is mounted to answer a close request; while the Form saves, the dialog is busy and stays.
      closeMode: "immediate",
      openActionKey: dialog.openActionKey,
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
        ],
      },
    },
    commands: {
      footerLayoutNodeId: ids[`${key}Footer`],
      widgetId: commandsId,
      label: dialog.title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: `${key}-commands`,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: dialog.cancelLabel, icon: "close" },
          { key: "submit", emits: [{ capabilityId: "submit", value: null }], label: dialog.submitLabel, variant: "primary" },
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

  const form = nodes.widget({
    id: formWidgetId,
    parentLayoutNodeId: ids[`${key}Body`],
    typeKey: "form",
    slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
    sortOrder: 0,
    label: dialog.title,
    flags: PhiCmsFlags.NoTranslate,
    config: {
      formId: dialog.formId,
      formConfig: {},
      // The Footer presses the Form; a second button in the Body would be a second way to do the same.
      submit: "external",
      feedback: { mode: "message", ...(dialog.savedMessage ? { successText: dialog.savedMessage } : {}) },
      execution: { mode: "handler" },
      ...(dialog.record
        ? { source: dialog.record.source, openActionKey: dialog.openActionKey }
        : { source: null }),
      signalRoutes: {
        emits: [
          { routeKey: `${key}-success-close`, capabilityId: "submitSuccess", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          ...(dialog.reloadTableIds ?? []).map((tableId, index) =>
            phiTaxesReloadOnSuccess(`${key}-success${index === 0 ? "" : `-${index}`}`, tableId)),
          { routeKey: `${key}-busy`, capabilityId: "submitting", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          { routeKey: `${key}-submit-loading`, capabilityId: "submitting", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: saveAddress },
        ],
        listens: [
          { routeKey: `${key}-submit`, capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none", receiver: formAddress },
          ...(dialog.record ? [phiTaxesRecordOpenListen(`${key}-record-open`, formWidgetId)] : []),
        ],
      },
    },
  });

  return { overlay: built.overlay, layoutNodes: built.layouts, contentWidgets: [form, ...built.widgets] };
}

/** A record dialog: one row read through its Provider and shown as named values, nothing edited. */
export type PhiTaxesRecordDialog = {
  /** The dialog's key in its route keys. */
  key: string;
  overlayId: PhiCmsInstanceId;
  layoutId: PhiCmsInstanceId;
  widgetId: PhiCmsInstanceId;
  title: string;
  label: string;
  openActionKey: string;
  source: PhiTaxesSource;
  fields: readonly PhiRecordFieldDefinition[];
};

/**
 * One part of the Settings page `Taxes` -- Rates and Registrations, Changes, Sources: its Collapsible panels
 * as the shared Settings shell takes them, and the dialogs its Tables open, which the page places beside the
 * panels (`buildPhiTaxesDialogNodes`).
 */
export type PhiTaxesSettingsParts = {
  panels: readonly PhiSettingsPageShellPanel[];
  formDialogs: readonly PhiTaxesFormDialog[];
  recordDialogs?: readonly PhiTaxesRecordDialog[];
};

/**
 * The dialogs of a Taxes Page: the Form dialogs built on the shared `dialog` (`buildPhiTaxesFormDialogNodes`),
 * the record dialogs as the Billing documents' detail. The Settings page `Taxes` places them beside its
 * panels, every other Page beside its Tables.
 */
export function buildPhiTaxesDialogNodes({
  nodes,
  presetKey,
  formDialogs = [],
  recordDialogs = [],
}: {
  nodes: PhiCmsPresetPageNodes;
  presetKey: string;
  formDialogs?: readonly PhiTaxesFormDialog[];
  recordDialogs?: readonly PhiTaxesRecordDialog[];
}) {
  const forms = formDialogs.map((dialog, index) => buildPhiTaxesFormDialogNodes(nodes, presetKey, dialog, index));
  const overlays: PhiCmsOverlayNode[] = [...forms.map((form) => form.overlay)];
  const layoutNodes: PhiCmsLayoutNode[] = [...forms.flatMap((form) => form.layoutNodes)];
  const contentWidgets: PhiCmsContentWidgetNode[] = [...forms.flatMap((form) => form.contentWidgets)];

  recordDialogs.forEach((dialog, index) => {
    const overlayAddress = createPhiSignalAddress("cms", dialog.overlayId);
    const recordAddress = createPhiSignalAddress("cms", dialog.widgetId);
    const built = nodes.dialog({
      id: dialog.overlayId,
      bodyLayoutNodeId: dialog.layoutId,
      sortOrder: forms.length + index,
      label: dialog.label,
      body: { label: `${dialog.label} content`, config: { anchor: { horizontal: "left", vertical: "top" } } },
      config: {
        title: dialog.title,
        size: { width: 960 },
        maxSize: { width: "90vw" },
        mountPolicy: "lazy-keep",
        openActionKey: dialog.openActionKey,
        signalRoutes: {
          emits: [{
            routeKey: `${dialog.key}-open-change`,
            capabilityId: "openChange",
            scope: "page",
            channel: "state",
            action: "change",
            valueType: "boolean",
            receiver: recordAddress,
          }],
          listens: [{
            routeKey: `${dialog.key}-open`,
            capabilityId: "open",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: overlayAddress,
          }],
        },
      },
    });
    overlays.push(built.overlay);
    layoutNodes.push(...built.layouts);
    contentWidgets.push(nodes.widget({
      id: dialog.widgetId,
      parentLayoutNodeId: dialog.layoutId,
      typeKey: "record",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      flags: PhiCmsFlags.NoTranslate,
      label: dialog.label,
      config: {
        source: dialog.source,
        openActionKey: dialog.openActionKey,
        presentation: { appearance: "grid", columns: 2, fields: dialog.fields },
        signalRoutes: {
          listens: [phiTaxesRecordOpenListen(`${dialog.key}-record-open`, dialog.widgetId), {
            routeKey: `${dialog.key}-closed`,
            capabilityId: "close",
            scope: "page",
            channel: "state",
            action: "change",
            valueType: "boolean",
            receiver: recordAddress,
          }],
        },
      },
    }));
  });

  return { overlays, layoutNodes, contentWidgets };
}

/**
 * The tree a viewer Core refuses is given -- a Maintainer, or an Accountant on a Settings page: one sentence
 * in place of everything, and nothing read.
 */
export function buildPhiTaxesDeniedPageTree({
  page,
  regionId,
  pageMeta,
  denied,
}: {
  page: PhiCmsPageNode;
  regionId: number;
  pageMeta: PhiResolvedCmsPageTree["pageMeta"];
  denied: { widgetId: PhiCmsInstanceId; label: string; text: string };
}): PhiResolvedCmsPageTree {
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId });
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    overlays: [],
    contentWidgets: [nodes.widget({
      id: denied.widgetId,
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      typeKey: "simple-text",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: denied.label,
      flags: PhiCmsFlags.NoTranslate,
      config: { text: denied.text, tone: "secondary" },
    })],
  };
}

/**
 * A Page of Tables on the base scaffold: each section a Widget in a slot of the Page column, beside it its
 * dialogs (`buildPhiTaxesDialogNodes`). For a viewer Core refuses -- a Maintainer -- one sentence in place
 * of all of it, and nothing read.
 */
export function buildPhiTaxesPageTree({
  page,
  runtime,
  presetKey,
  regionId,
  access,
  denied,
  pageMeta,
  sections,
  formDialogs = [],
  recordDialogs = [],
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
  presetKey: string;
  regionId: number;
  access: PhiViewerAccessPolicy;
  denied: { widgetId: PhiCmsInstanceId; label: string; text: string };
  pageMeta: PhiResolvedCmsPageTree["pageMeta"];
  sections: readonly { id: PhiCmsInstanceId; typeKey: string; label: string; config: Record<string, unknown> }[];
  formDialogs?: readonly PhiTaxesFormDialog[];
  recordDialogs?: readonly PhiTaxesRecordDialog[];
}): PhiResolvedCmsPageTree {
  if (!canPhiViewerAccess(runtime.viewer, access)) return buildPhiTaxesDeniedPageTree({ page, regionId, pageMeta, denied });
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId });
  const dialogs = buildPhiTaxesDialogNodes({ nodes, presetKey, formDialogs, recordDialogs });
  const overlays = dialogs.overlays;
  const layoutNodes: PhiCmsLayoutNode[] = [scaffold.layoutNode, ...dialogs.layoutNodes];
  const contentWidgets: PhiCmsContentWidgetNode[] = [
    ...sections.map((section, index) => nodes.widget({
      id: section.id,
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      typeKey: section.typeKey,
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + index,
      sortOrder: index,
      // The Module's Label Sets, translated already.
      flags: PhiCmsFlags.NoTranslate,
      label: section.label,
      config: section.config,
    })),
    ...dialogs.contentWidgets,
  ];

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    regions: [scaffold.region],
    layoutNodes,
    overlays,
    contentWidgets,
  };
}
