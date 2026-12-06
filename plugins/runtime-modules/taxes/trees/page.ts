import { createPhiPresetCmsInstanceIdMap, type PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import type { PhiRuntimeDataProviderKey } from "../../../../types/runtime-data-provider";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import { PHI_DIALOG_BODY_CONFIG, resolvePhiDialogFormGeometry } from "../../../../helpers/cms-dialog";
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
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess, type PhiViewerAccessPolicy } from "../../../../types/access";
import { PHI_TAXES_RUNTIME_MODULE_ID } from "../ids";
import { PHI_TAXES_RUNTIME_MODULE_FORMS } from "../forms";
import { buildPhiTaxesValueMaps, getPhiTaxesWordLabels } from "../labels";
import { buildPhiTaxesFormDialogNodes, type PhiTaxesFormDialog } from "./form-dialog";

/*
 * What every Taxes Page is built from: the base scaffold with the Page's Tables in its slots, the
 * dialogs those Tables open -- a Form's (`form-dialog.ts`) or a record's -- and, for a viewer Core would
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
 * A Form dialog of a Taxes Page, as wide as its Form needs. Opened on a row (`record`), the Form reads the
 * row through the Table's Provider as the dialog opens; a saved dialog closes and the Table named reads
 * again.
 */
export function phiTaxesFormDialog(input: {
  nodeKey: string;
  title: string;
  openActionKey: string;
  formId: PhiTaxesFormDialog["formId"];
  submitLabel: string;
  cancelLabel: string;
  /** The row's Provider resource, and the Form's own id (`<nodeKey>Form`) the Table routes the row to. */
  record?: { source: PhiTaxesSource; formWidgetId: PhiCmsInstanceId };
  reloadTableId?: PhiCmsInstanceId;
}): PhiTaxesFormDialog {
  const emits = input.reloadTableId ? [phiTaxesReloadOnSuccess(`${input.nodeKey}-success`, input.reloadTableId)] : [];
  return {
    nodeKey: input.nodeKey,
    title: input.title,
    openActionKey: input.openActionKey,
    formId: input.formId,
    label: input.title,
    size: resolvePhiDialogFormGeometry(descriptorOf(input.formId)).size,
    submitLabel: input.submitLabel,
    cancelLabel: input.cancelLabel,
    configOverrides: input.record
      ? {
        source: input.record.source,
        openActionKey: input.openActionKey,
        signalRoutes: {
          emits,
          listens: [phiTaxesRecordOpenListen(`${input.nodeKey}-record-open`, input.record.formWidgetId)],
        },
      }
      : { signalRoutes: { emits } },
  } as PhiTaxesFormDialog;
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
 * A Page of Tables on the base scaffold: each section a Widget in a slot of the Page column, the Form
 * dialogs built as the Settings shell builds them, the record dialogs as the Billing documents' detail.
 * For a viewer Core refuses -- a Maintainer -- one sentence in place of all of it, and nothing read.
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
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId });
  if (!canPhiViewerAccess(runtime.viewer, access)) {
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

  const forms = formDialogs.map((dialog, index) =>
    buildPhiTaxesFormDialogNodes({ page, ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID, presetKey, dialog, sortOrder: index }));
  const overlays: PhiCmsOverlayNode[] = [...forms.map((form) => form.overlay)];
  const layoutNodes: PhiCmsLayoutNode[] = [scaffold.layoutNode, ...forms.flatMap((form) => form.layoutNodes)];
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
    ...forms.flatMap((form) => form.contentWidgets),
  ];

  recordDialogs.forEach((dialog, index) => {
    const overlayAddress = createPhiSignalAddress("cms", dialog.overlayId);
    const recordAddress = createPhiSignalAddress("cms", dialog.widgetId);
    overlays.push(nodes.overlay({
      id: dialog.overlayId,
      overlayType: "modal",
      bodyLayoutNodeId: dialog.layoutId,
      sortOrder: forms.length + index,
      label: dialog.label,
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
    }));
    layoutNodes.push(nodes.layout({
      id: dialog.layoutId,
      parentLayoutNodeId: null,
      creationPreset: { layoutKind: "verticalflex", preset: "panel" },
      typeKey: "flex-vertical",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: `${dialog.label} content`,
      config: { ...PHI_DIALOG_BODY_CONFIG, anchor: { horizontal: "left", vertical: "top" } },
    }));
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

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    regions: [scaffold.region],
    layoutNodes,
    overlays,
    contentWidgets,
  };
}
