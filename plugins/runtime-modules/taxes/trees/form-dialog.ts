import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiCmsOverlayNode,
  PhiCmsPageNode,
} from "../../../../types/cms";
import type { PhiRuntimeModuleId } from "../../../../types/cms-module-descriptors";
import type { PhiRenderableBlockSize } from "../../../../types/renderable-block";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import type {
  PhiFormWidgetPlacement,
  PhiWidgetPlacementSignalRoutes,
} from "../../../../types/core-widget-placements";
import type { PhiFormId } from "../../../../types/form-id";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  createPhiSignalAddress,
  createPhiSignalSubcontrolAddress,
} from "../../../../types/signals";
import { PHI_DIALOG_BODY_CONFIG, PHI_DIALOG_COMMANDS_CONFIG } from "../../../../helpers/cms-dialog";

/**
 * One dialog of a Page: a Form in a Modal, opened by a Table action (or a Collection View's).
 *
 * A record that is created or edited from a Table is not a part of the page -- it is a row, and the place
 * to reach it is the Table it is in. So `+` in the Table's toolbar opens one, a row's action opens another,
 * and the page keeps its Tables.
 *
 * **The buttons are the Overlay's, not the Form's.** A Form Widget can draw its own submit, and every
 * panel Form does, because only the Widget knows where its label column ends. In a dialog that argument
 * is gone and a worse one takes its place: a dialog whose button sits in the body next to one whose
 * button sits in the footer are two different dialogs to a reader. So the Footer carries a Command
 * Toolbar, and it presses the Form through its `submit` capability -- which `form/config.ts` calls the
 * ordinary way in: "a form is submitted by whoever holds its `submit` capability".
 *
 * This is the Settings page shell's dialog (`PhiSettingsPageShellOverlay`, SETTINGS.md section 4), node
 * for node, for the Taxes pages, which are no Settings pages: each is a Table of its own on the base
 * scaffold. The shell keeps its builder inside itself; until it is shared from there, this restates it.
 */
export type PhiTaxesFormDialog = {
  /**
   * Preset-locally unique node key. The Overlay, its Body and Footer Layouts, the Form Widget and the
   * Footer's Command Toolbar all derive from it, so one key names the whole dialog: `<nodeKey>Form` is the
   * Form's, and a Table that routes a row's record to it derives that id the same way.
   */
  nodeKey: string;
  title: string;
  /**
   * The Table action that opens it.
   *
   * A Table names the action in the message rather than on the channel, so the Overlay is told which
   * one is its own (`openActionKey` in [OVERLAYS.md](../../../OVERLAYS.md)). Without it the only way to
   * point a row at a dialog is a Controller that forwards one signal.
   *
   * The route in the other direction is the Table's: it addresses this Overlay by the id derived from
   * `nodeKey`, which the caller derives the same way -- the preset identity is shared.
   */
  openActionKey: string;
  /**
   * Who announces that action: a Table (`tableAction`, the default) or a Collection View
   * (`collectionAction`, an item's or the toolbar's action). The Overlay listens under that schema and
   * filters by `openActionKey` either way.
   */
  openValueSchema?: typeof PHI_SIGNAL_VALUE_SCHEMAS.tableAction | typeof PHI_SIGNAL_VALUE_SCHEMAS.collectionAction;
  formId: PhiFormId;
  label: string;
  formConfig?: Record<string, unknown>;
  /** What the Form Widget's config says beyond the defaults, its routes included (appended, never replaced). */
  configOverrides?: Omit<PhiFormWidgetPlacement, "signalRoutes"> & {
    signalRoutes?: PhiWidgetPlacementSignalRoutes;
  };
  /** What a saved dialog says, for a Form whose descriptor says nothing on success. */
  savedMessage?: string;
  /**
   * What the Footer's two buttons say, where the dialog's verb is not the shared one.
   *
   * Absent, they are the shared `save` and `cancel` actions, whose words every Site already has in every
   * language. A dialog states its own only where "Save" would say the wrong thing.
   */
  submitLabel?: string;
  cancelLabel?: string;
  /**
   * The Modal's `size`, for a Form that needs more or less than the Modal's own default: a block's pair,
   * a dialog's width as `{ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }` (OVERLAYS.md, "Presentation config").
   */
  size?: PhiRenderableBlockSize;
};

/** The node keys one dialog derives its Layouts and Widgets from (see `PhiTaxesFormDialog.nodeKey`). */
function listPhiTaxesFormDialogNodeKeys(nodeKey: string) {
  return {
    layouts: [`${nodeKey}Body`, `${nodeKey}Footer`],
    widgets: [`${nodeKey}Form`, `${nodeKey}Commands`],
  };
}

/**
 * The nodes of one Form dialog (`PhiTaxesFormDialog`): the Modal Overlay, its Body and Footer Layouts --
 * top-level nodes with no parent, because they belong to the Overlay and not to the page, and because they
 * are the padding owners the Modal shell deliberately has none of (OVERLAYS.md, "Padding ownership") --
 * the Form Widget in the Body and the Command Toolbar in the Footer.
 */
export function buildPhiTaxesFormDialogNodes({
  page,
  ownerModuleId,
  presetKey,
  dialog,
  sortOrder,
}: {
  page: PhiCmsPageNode;
  ownerModuleId: PhiRuntimeModuleId;
  presetKey: string;
  dialog: PhiTaxesFormDialog;
  /** The Overlay's place among the page's Overlays. */
  sortOrder: number;
}): { overlay: PhiCmsOverlayNode; layoutNodes: PhiCmsLayoutNode[]; contentWidgets: PhiCmsContentWidgetNode[] } {
  const nodes = createPhiCmsPresetNodes(page);
  const identity = { domain: "page" as const, ownerModuleId, presetKey };
  const keys = listPhiTaxesFormDialogNodeKeys(dialog.nodeKey);
  const layouts = createPhiPresetCmsInstanceIdMap(identity, keys.layouts);
  const widgets = createPhiPresetCmsInstanceIdMap(identity, keys.widgets);
  const overlayId = createPhiPresetCmsInstanceIdMap(identity, [dialog.nodeKey])[dialog.nodeKey]!;
  const bodyId = layouts[`${dialog.nodeKey}Body`]!;
  const footerId = layouts[`${dialog.nodeKey}Footer`]!;
  const formId = widgets[`${dialog.nodeKey}Form`]!;
  const commandsId = widgets[`${dialog.nodeKey}Commands`]!;
  const overlayAddress = createPhiSignalAddress("cms", overlayId);
  const formAddress = createPhiSignalAddress("cms", formId);
  const submitButtonAddress = createPhiSignalSubcontrolAddress("cms", commandsId, "submit");
  const { signalRoutes: extraSignalRoutes, ...configOverrides } = dialog.configOverrides ?? {};

  const layoutNodes: PhiCmsLayoutNode[] = [
    nodes.layout({
      id: bodyId,
      parentLayoutNodeId: null,
      creationPreset: { layoutKind: "verticalflex", preset: "panel" },
      typeKey: "flex-vertical",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: dialog.title,
      config: {
        ...PHI_DIALOG_BODY_CONFIG,
      },
    }),
    nodes.layout({
      id: footerId,
      parentLayoutNodeId: null,
      // Empty config on purpose: the actions Footer takes its canonical padding from this preset alone.
      creationPreset: { layoutKind: "flex", preset: "overlay-actions" },
      typeKey: "flex",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: dialog.title,
      config: {},
    }),
  ];

  const contentWidgets: PhiCmsContentWidgetNode[] = [
    nodes.widget({
      id: formId,
      parentLayoutNodeId: bodyId,
      typeKey: "form",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: dialog.label,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        formId: dialog.formId,
        formConfig: { ...dialog.formConfig },
        /*
         * No `submit` of its own. The Footer's Command Toolbar presses this Form through its
         * `submit` capability, and a second button inside the body would be a second way to do the
         * same thing in the same dialog.
         */
        feedback: {
          mode: "message",
          ...(dialog.savedMessage ? { successText: dialog.savedMessage } : {}),
        },
        execution: { mode: "handler" },
        source: null,
        ...configOverrides,
        signalRoutes: {
          emits: [
            // A dialog that saved is a dialog that is finished; what else the save means is the
            // caller's route, which is how the Table hears that it should reload.
            {
              routeKey: `${dialog.nodeKey}-success-close`,
              capabilityId: "submitSuccess",
              scope: "page",
              channel: "dialog",
              action: "close",
              valueType: "none",
              receiver: overlayAddress,
            },
            /*
             * While the save is under way the dialog refuses a reader's dismissal, and the Save
             * button shows that it is working -- the two things a Controller would otherwise be
             * mounted for (OVERLAYS.md, "Runtime and signaling").
             */
            {
              routeKey: `${dialog.nodeKey}-busy`,
              capabilityId: "submitting",
              scope: "page",
              channel: "busy",
              action: "change",
              valueType: "boolean",
              receiver: overlayAddress,
            },
            {
              routeKey: `${dialog.nodeKey}-submit-loading`,
              capabilityId: "submitting",
              scope: "page",
              channel: "loading",
              action: "change",
              valueType: "boolean",
              receiver: submitButtonAddress,
            },
            ...(extraSignalRoutes?.emits ?? []),
          ],
          listens: [
            {
              routeKey: `${dialog.nodeKey}-submit`,
              capabilityId: "submit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: formAddress,
            },
            ...(extraSignalRoutes?.listens ?? []),
          ],
        },
      },
    }),
    nodes.widget({
      id: commandsId,
      parentLayoutNodeId: footerId,
      typeKey: "command-toolbar",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: dialog.title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: `${dialog.nodeKey}-commands`,
        ...PHI_DIALOG_COMMANDS_CONFIG,
        buttons: [
          {
            key: "cancel",
            emits: [{ capabilityId: "close", value: null }],
            ...(dialog.cancelLabel ? { label: dialog.cancelLabel } : { action: "cancel" }),
            icon: "close",
          },
          {
            key: "submit",
            emits: [{ capabilityId: "submit", value: null }],
            ...(dialog.submitLabel ? { label: dialog.submitLabel } : { action: "save" }),
            variant: "primary",
          },
        ],
        signalRoutes: {
          emits: [
            {
              routeKey: `${dialog.nodeKey}-cancel`,
              capabilityId: "close",
              scope: "page",
              channel: "dialog",
              action: "close",
              valueType: "none",
              receiver: overlayAddress,
            },
            {
              routeKey: `${dialog.nodeKey}-commands-submit`,
              capabilityId: "submit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: formAddress,
            },
          ],
          listens: [
            {
              routeKey: `${dialog.nodeKey}-commands-submit-loading`,
              capabilityId: "loading",
              scope: "page",
              channel: "loading",
              action: "change",
              valueType: "boolean",
              receiver: submitButtonAddress,
            },
          ],
        },
      },
    }),
  ];

  const overlay = nodes.overlay({
    id: overlayId,
    overlayType: "modal",
    bodyLayoutNodeId: bodyId,
    footerPresentation: "actions",
    footerLayoutNodeId: footerId,
    sortOrder,
    label: dialog.title,
    config: {
      title: dialog.title,
      ...(dialog.size === undefined ? {} : { size: dialog.size }),
      /*
       * `remount` rather than `lazy-keep`: a dialog that creates a record and one that edits a row
       * both start from what they were given, and a body kept from the last time would open showing
       * the record somebody looked at before.
       */
      mountPolicy: "remount",
      /*
       * `immediate`, because nothing is mounted to answer a close request; while the Form saves, its
       * `submitting` route sets this Overlay `busy`, and a busy Overlay does not take a dismissal.
       */
      closeMode: "immediate",
      openActionKey: dialog.openActionKey,
      signalRoutes: {
        listens: [
          /*
           * The Table's own action channel, or the Collection View's, filtered by `openActionKey`.
           * Without the filter this Overlay would open for every action announced, delete included.
           */
          {
            routeKey: `${dialog.nodeKey}-open`,
            capabilityId: "open",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: dialog.openValueSchema ?? PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: overlayAddress,
          },
          {
            routeKey: `${dialog.nodeKey}-close`,
            capabilityId: "close",
            scope: "page",
            channel: "dialog",
            action: "close",
            valueType: "none",
            receiver: overlayAddress,
          },
          {
            routeKey: `${dialog.nodeKey}-busy`,
            capabilityId: "busy",
            scope: "page",
            channel: "busy",
            action: "change",
            valueType: "boolean",
            receiver: overlayAddress,
          },
        ],
      },
    },
  });

  return { overlay, layoutNodes, contentWidgets };
}
