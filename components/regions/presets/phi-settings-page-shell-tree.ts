import {
  PHI_CMS_COLLAPSIBLE_LAYOUT_MAX_SLOTS,
  PHI_CMS_DEFAULT_SLOT_INDEX,
} from "../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../helpers/cms-preset-nodes";
import { PHI_LAYOUT } from "../../../theme/phi-tokens";
import type { PhiCmsPageNode, PhiCmsContentWidgetNode, PhiCmsLayoutNode, PhiResolvedCmsPageTree } from "../../../types/cms";
import type { PhiRuntimeModuleId } from "../../../types/cms-module-descriptors";
import type { PhiRenderableBlockSize } from "../../../types/renderable-block";
import { createPhiPresetCmsInstanceIdMap } from "../../../types/cms-instance-id";
import type {
  PhiFormWidgetPlacement,
  PhiWidgetPlacementSignalRoutes,
} from "../../../types/core-widget-placements";
import type { PhiFormId } from "../../../types/form-id";
import type { PhiFormDescriptor } from "@phis/contracts/forms";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  createPhiSignalAddress,
  createPhiSignalSubcontrolAddress,
} from "../../../types/signals";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "./phi-base-page-layout";

export type PhiSettingsPageShellWidgetSection = {
  kind?: "widget";
  /** Preset-locally unique node key for the section's Widget instance id. */
  nodeKey: string;
  typeKey: string;
  label: string;
  config?: Record<string, unknown>;
};

/**
 * A descriptor-Form section: the shell places the generic `form` Widget in handler execution
 * mode and lets it carry its own submit, so every Settings form saves the same way without
 * per-Module signal plumbing.
 */
type PhiSettingsPageShellFormSectionBase = {
  kind: "form";
  /** Preset-locally unique node key for the section's Form Widget instance id. */
  nodeKey: string;
  formId: PhiFormId;
  label: string;
  initialValues?: Record<string, unknown>;
  /**
   * What this placement knows and the registered descriptor cannot.
   *
   * A Form is the same on every Site; which languages a Site offers is not, and the Page holds that
   * answer while it renders. It travels in the Form Widget's own config, where the options resolution
   * reads it under the field's own config -- so a list the Page had is in the HTML it sends.
   */
  formConfig?: Record<string, unknown>;
  /**
   * What a saved panel says, for a Form whose descriptor says nothing on success.
   *
   * Settings panels report through the application feedback instead of in place: a panel is one of
   * several, and a panel that saves on change has no success panel to show. Where the Form's own
   * descriptor has success wording, that wins -- it is more specific than "Saved" ever is.
   */
  savedMessage?: string;
  /**
   * Extra form Widget config keys (for example a `source` binding plus `openActionKey` for a
   * record-editing Settings form). `signalRoutes` entries are appended to whatever the shell
   * wires itself instead of replacing it.
   */
  configOverrides?: Omit<PhiFormWidgetPlacement, "signalRoutes"> & {
    signalRoutes?: PhiWidgetPlacementSignalRoutes;
  };
};

/**
 * A panel saves in one of two ways, and which one is a question about its contents.
 *
 * Several fields are a thought somebody finishes before it is written down, so they are saved
 * together with a Button. One control is the whole thought: flipping the switch, picking the
 * language -- the choice is the decision, and a Save beside it would only ask a second time.
 *
 * The Button is the Form Widget's own (`submit: "inline"`), not a Button Widget in the slot below:
 * only the Widget knows where the form's label column ends, so only a submit it draws lines up under
 * the inputs. What it says is the Form's -- its descriptor's `submit`, else its `actions.submitLabel`
 * -- so the panel states only that it is drawn.
 *
 * Such a panel is still an ordinary Form -- same descriptor, same handler Provider, same gateway. What
 * differs is one route, which the shell states because only it knows the Form's address: the Form's
 * own `stateChange` comes back to its `submit` channel, so a change submits. A Route decides the
 * channel, the action and the value type it sends under, which is why no Widget needed a new ability
 * for this.
 */
export type PhiSettingsPageShellFormSection = PhiSettingsPageShellFormSectionBase & {
  submitOnChange?: true;
};

export type PhiSettingsPageShellSection =
  | PhiSettingsPageShellWidgetSection
  | PhiSettingsPageShellFormSection;

/**
 * One dialog of a Settings page: a Form in a Modal, opened by a Table action.
 *
 * A Settings page states its parts in panels, but a record that is created and edited is not a part of
 * the page -- it is a row, and the place to reach it is the Table it is in. A panel per Form turns one
 * section into three, two of which are empty most of the time and describe a thing the reader is not
 * looking at. So `+` in the Table's toolbar opens one, the row's edit action opens the other, and the
 * page keeps one panel for the providers.
 *
 * **The buttons are the Overlay's, not the Form's.** A Form Widget can draw its own submit, and every
 * panel Form does, because only the Widget knows where its label column ends. In a dialog that argument
 * is gone and a worse one takes its place: a dialog whose button sits in the body next to one whose
 * button sits in the footer are two different dialogs to a reader. So the Footer carries a Command
 * Toolbar, and it presses the Form through its `submit` capability -- which `form/config.ts` calls the
 * ordinary way in: "a form is submitted by whoever holds its `submit` capability".
 */
export type PhiSettingsPageShellOverlay = {
  /**
   * Preset-locally unique node key. The Overlay, its Body and Footer Layouts, the Form Widget and the
   * Footer's Command Toolbar all derive from it, so one key names the whole dialog.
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
   * The route in the other direction is the Table's: it addresses this Overlay by the id the shell
   * derives from `nodeKey`, which the caller derives the same way -- the preset identity is shared.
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
  /** What the Form Widget's config says beyond the shell's defaults, its routes included. */
  configOverrides?: PhiSettingsPageShellFormSectionBase["configOverrides"];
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
   * The Form the dialog holds, as `nodes.dialog` takes it (`body.form`): the dialog is then as wide as
   * that Form needs (`resolvePhiDialogFormGeometry`). Give it wherever the descriptor is at hand.
   */
  form?: { descriptor: PhiFormDescriptor };
  /**
   * The Modal's `size`, stated: a block's pair, a dialog's width as `{ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }`
   * (OVERLAYS.md, "Presentation config"). It wins over the width `form` gives. With neither, the dialog
   * states no width and the Modal takes its own.
   */
  size?: PhiRenderableBlockSize;
};

/**
 * One Collapsible panel of a Settings page: the panel title becomes the Collapsible slot title, the
 * optional description the hint behind it (`slotDescriptions`), and the sections stack vertically
 * inside the panel.
 */
export type PhiSettingsPageShellPanel = {
  /** Preset-locally unique node key for the panel's Layout node. */
  nodeKey: string;
  title: string;
  /**
   * What the panel is for, in a sentence: shown as the (i) behind its title, so it can be read before the
   * panel is opened and does not stand between the title and the fields once it is.
   */
  description?: string;
  sections: readonly PhiSettingsPageShellSection[];
};

/**
 * The one shared Settings page shell (SETTINGS.md section 4): every mounted Settings page composes
 * its tree through this builder. Navigation between Settings pages lives in the persistent Area
 * sidebar (the Settings container's children), so the shell renders content only: the page content
 * region roots on the shared base page scaffold, one Collapsible fills its slot, and every panel is
 * one of the Collapsible's slots. Modules pass their panels; they never build Settings layout
 * themselves.
 *
 * The Collapsible has no maximum width: a panel's Tables take the width of the Page. A panel's Form
 * keeps its own measure (`maxFormWidth`, the reading measure) and its Controls the width their field
 * type gives them (FORMS.md, "Control widths"), so a Form in a wide panel does not stretch across it.
 *
 * Each panel wraps its sections in a vertical Layout because a sequential slot renders exactly one
 * child node, while a panel may hold several sections at once.
 */
export function buildPhiSettingsPageShellTree({
  page,
  ownerModuleId,
  presetKey,
  regionId,
  label,
  panels,
  overlays = [],
}: {
  page: PhiCmsPageNode;
  ownerModuleId: PhiRuntimeModuleId;
  presetKey: string;
  regionId: number;
  label: string;
  panels: readonly PhiSettingsPageShellPanel[];
  overlays?: readonly PhiSettingsPageShellOverlay[];
}): PhiResolvedCmsPageTree {
  const nodes = createPhiCmsPresetNodes(page);
  if (panels.length > PHI_CMS_COLLAPSIBLE_LAYOUT_MAX_SLOTS) {
    throw new Error(
      `Settings page "${presetKey}" declares ${panels.length} panels; the Collapsible Layout supports at most ${PHI_CMS_COLLAPSIBLE_LAYOUT_MAX_SLOTS}.`,
    );
  }

  const identity = { domain: "page" as const, ownerModuleId, presetKey };
  const layouts = createPhiPresetCmsInstanceIdMap(identity, [
    "settingsPanels",
    ...panels.map((panel) => panel.nodeKey),
    // An Overlay zone Layout is a top-level node, not a child of the page: it belongs to the dialog.
    ...overlays.flatMap((overlay) => [`${overlay.nodeKey}Body`, `${overlay.nodeKey}Footer`]),
  ]);
  const widgets = createPhiPresetCmsInstanceIdMap(identity, [
    ...panels.flatMap((panel) => panel.sections.map((section) => section.nodeKey)),
    ...overlays.flatMap((overlay) => [`${overlay.nodeKey}Form`, `${overlay.nodeKey}Commands`]),
  ]);
  const overlayIds = createPhiPresetCmsInstanceIdMap(
    identity,
    overlays.map((overlay) => overlay.nodeKey),
  );

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId,
  });
  /*
   * The dialogs. Their Body and Footer Layouts are top-level nodes with no parent, because they belong to
   * the Overlay and not to the page -- and because they are the padding owners the Modal shell
   * deliberately has none of (OVERLAYS.md, "Padding ownership"). The Form in each body is placed with the
   * other Widgets below; the Footer's Command Toolbar comes with the dialog.
   */
  const dialogs = overlays.map((overlay, overlayIndex) => {
    const overlayAddress = createPhiSignalAddress("cms", overlayIds[overlay.nodeKey]!);
    const formAddress = createPhiSignalAddress("cms", widgets[`${overlay.nodeKey}Form`]!);
    return nodes.dialog({
      id: overlayIds[overlay.nodeKey]!,
      bodyLayoutNodeId: layouts[`${overlay.nodeKey}Body`]!,
      sortOrder: overlayIndex,
      label: overlay.title,
      body: { label: overlay.title, ...(overlay.form ? { form: overlay.form } : {}) },
      config: {
        title: overlay.title,
        // A stated width wins; a Form handed over gives the one it needs; neither states none.
        size: overlay.size ?? (overlay.form ? undefined : null),
        /*
         * `remount` rather than `lazy-keep`: a dialog that creates a record and one that edits a row
         * both start from what they were given, and a body kept from the last time would open showing
         * the provider somebody looked at before.
         */
        mountPolicy: "remount",
        /*
         * `immediate`, because nothing is mounted to answer a close request; while the Form saves, its
         * `submitting` route sets this Overlay `busy`, and a busy Overlay does not take a dismissal.
         */
        closeMode: "immediate",
        openActionKey: overlay.openActionKey,
        signalRoutes: {
          listens: [
            /*
             * The Table's own action channel, or the Collection View's, filtered by `openActionKey`.
             * Without the filter this Overlay would open for every action announced, delete included.
             */
            {
              routeKey: `${overlay.nodeKey}-open`,
              capabilityId: "open",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: overlay.openValueSchema ?? PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiSignalAddress("cms", overlayIds[overlay.nodeKey]!),
            },
            {
              routeKey: `${overlay.nodeKey}-close`,
              capabilityId: "close",
              scope: "page",
              channel: "dialog",
              action: "close",
              valueType: "none",
              receiver: createPhiSignalAddress("cms", overlayIds[overlay.nodeKey]!),
            },
            {
              routeKey: `${overlay.nodeKey}-busy`,
              capabilityId: "busy",
              scope: "page",
              channel: "busy",
              action: "change",
              valueType: "boolean",
              receiver: createPhiSignalAddress("cms", overlayIds[overlay.nodeKey]!),
            },
          ],
        },
      },
      commands: {
        footerLayoutNodeId: layouts[`${overlay.nodeKey}Footer`]!,
        widgetId: widgets[`${overlay.nodeKey}Commands`]!,
        label: overlay.title,
        footerLabel: overlay.title,
        flags: PhiCmsFlags.NoTranslate,
        config: {
          key: `${overlay.nodeKey}-commands`,
          buttons: [
            {
              key: "cancel",
              emits: [{ capabilityId: "close", value: null }],
              ...(overlay.cancelLabel ? { label: overlay.cancelLabel } : { action: "cancel" }),
              icon: "close",
            },
            {
              key: "submit",
              emits: [{ capabilityId: "submit", value: null }],
              ...(overlay.submitLabel ? { label: overlay.submitLabel } : { action: "save" }),
              variant: "primary",
            },
          ],
          signalRoutes: {
            emits: [
              {
                routeKey: `${overlay.nodeKey}-cancel`,
                capabilityId: "close",
                scope: "page",
                channel: "dialog",
                action: "close",
                valueType: "none",
                receiver: overlayAddress,
              },
              {
                routeKey: `${overlay.nodeKey}-commands-submit`,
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
                routeKey: `${overlay.nodeKey}-commands-submit-loading`,
                capabilityId: "loading",
                scope: "page",
                channel: "loading",
                action: "change",
                valueType: "boolean",
                receiver: createPhiSignalSubcontrolAddress("cms", widgets[`${overlay.nodeKey}Commands`]!, "submit"),
              },
            ],
          },
        },
      },
    });
  });

  const layoutNodes: PhiCmsLayoutNode[] = [
    scaffold.layoutNode,
    // The Region carries the padding, the base scaffold the background; the Collapsible only stacks the panels.
    nodes.layout({
      id: layouts.settingsPanels,
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      creationPreset: { layoutKind: "collapsible", preset: "panel" },
      typeKey: "collapsible",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      // The panel titles arrive in the reader's language already, from each Module's own label set.
      flags: PhiCmsFlags.NoTranslate,
      label,
      config: {
        slotTitles: panels.map((panel) => panel.title),
        ...(panels.some((panel) => panel.description)
          ? { slotDescriptions: panels.map((panel) => panel.description ?? "") }
          : {}),
        accordion: true,
        defaultOpenSlotKeys: ["slot_0"],
        titleStrong: true,
        /*
         * No maximum: the panels run the width of the Page (owner, 2026-12-09). They stopped at the
         * reading measure once, which held titles and forms in one column -- and cramped every Table a
         * panel holds (taxes, billing, groups), whose columns are what needs the room. What keeps a
         * panel readable now is each of its parts: a Form stops at its own measure (`maxFormWidth`
         * below) and its Controls at the width their type gives them (FORMS.md, "Control widths"); a
         * panel's description is the (i) behind its title, not a line of text across the panel.
         */
        margin: 0,
        padding: 0,
      },
    }),
    ...panels.map((panel, panelIndex) =>
      nodes.layout({
        id: layouts[panel.nodeKey]!,
        parentLayoutNodeId: layouts.settingsPanels,
        creationPreset: { layoutKind: "verticalflex", preset: "panel" },
        typeKey: "flex-vertical",
        slotIndex: panelIndex,
        label: panel.title,
        config: {
          padding: 0,
          /*
           * A panel reads from its left edge, as its title does. A vertical flex centres by default, and
           * a part narrower than the column -- a Description's entries -- stood in the middle of it.
           */
          anchor: { horizontal: "left", vertical: "top" },
        },
      }),
    ),
    // The dialogs' zones (`dialogs` above).
    ...dialogs.flatMap((dialog) => dialog.layouts),
  ];

  const contentWidgets: PhiCmsContentWidgetNode[] = [
    ...panels.flatMap((panel) => {
      const panelLayoutId = layouts[panel.nodeKey]!;
      let panelSlot = 0;

      const buildPanelWidget = (input: {
        id: PhiCmsContentWidgetNode["id"];
        typeKey: string;
        label: string;
        config: Record<string, unknown>;
      }) =>
        nodes.widget({
          id: input.id,
          parentLayoutNodeId: panelLayoutId,
          typeKey: input.typeKey,
          slotIndex: panelSlot,
          sortOrder: panelSlot++,
          label: input.label,
          flags: PhiCmsFlags.NoTranslate,
          config: input.config,
        });

      return [
        ...panel.sections.flatMap((section): PhiCmsContentWidgetNode[] => {
          if (section.kind !== "form") {
            return [buildPanelWidget({
              id: widgets[section.nodeKey]!,
              typeKey: section.typeKey,
              label: section.label,
              config: section.config ?? {},
            })];
          }

          const formAddress = createPhiSignalAddress("cms", widgets[section.nodeKey]!);
          const { signalRoutes: extraSignalRoutes, ...configOverrides } = section.configOverrides ?? {};
          return [
            buildPanelWidget({
              id: widgets[section.nodeKey]!,
              typeKey: "form",
              label: section.label,
              config: {
                formId: section.formId,
                formConfig: {
                  ...(section.initialValues ? { initialValues: section.initialValues } : {}),
                  ...section.formConfig,
                },
                // What the button says is the Form's own `actions.submitLabel`; the panel draws it.
                ...(section.submitOnChange ? {} : { submit: "inline", submitOnEnter: true }),
                /*
                 * Every Settings panel reports what a save did, because nothing else here does: the
                 * panel may be collapsed, it may be one of six, and a switch has no success panel.
                 */
                feedback: {
                  mode: "message",
                  ...(section.savedMessage ? { successText: section.savedMessage } : {}),
                },
                execution: { mode: "handler" },
                source: null,
                /*
                 * The Form's own measure, now that the panel has none. The label column is a share of the
                 * Form's width, so a Form across a wide panel would set its labels a third of the screen
                 * away from their fields; at the reading measure it keeps them as they were, and the
                 * Controls inside stop at their type's width rather than filling the row.
                 */
                maxFormWidth: PHI_LAYOUT.readingMax,
                ...configOverrides,
                signalRoutes: {
                  emits: [
                    ...(section.submitOnChange ? [{
                      routeKey: `${section.nodeKey}-change-submit`,
                      capabilityId: "stateChange",
                      scope: "page",
                      channel: "submit",
                      action: "activate",
                      valueType: "none",
                      receiver: formAddress,
                    }] : []),
                    ...(extraSignalRoutes?.emits ?? []),
                  ],
                  listens: [
                    /*
                     * Only a save-on-change panel listens for a submit, because only it is sent one. A
                     * Form Widget's own Button presses the form directly -- one call, no channel --
                     * so a Settings form that carries its own Save has nothing to hear.
                     */
                    ...(section.submitOnChange ? [{
                      routeKey: `${section.nodeKey}-submit`,
                      capabilityId: "submit",
                      scope: "page",
                      channel: "submit",
                      action: "activate",
                      valueType: "none",
                      receiver: formAddress,
                    }] : []),
                    ...(extraSignalRoutes?.listens ?? []),
                  ],
                },
              },
            }),
          ];
        }),
      ];
    }),
    ...overlays.flatMap((overlay, overlayIndex): PhiCmsContentWidgetNode[] => {
      const overlayAddress = createPhiSignalAddress("cms", overlayIds[overlay.nodeKey]!);
      const formAddress = createPhiSignalAddress("cms", widgets[`${overlay.nodeKey}Form`]!);
      const { signalRoutes: extraSignalRoutes, ...configOverrides } = overlay.configOverrides ?? {};
      return [
        nodes.widget({
          id: widgets[`${overlay.nodeKey}Form`]!,
          parentLayoutNodeId: layouts[`${overlay.nodeKey}Body`]!,
          typeKey: "form",
          slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
          sortOrder: 0,
          label: overlay.label,
          flags: PhiCmsFlags.NoTranslate,
          config: {
            formId: overlay.formId,
            formConfig: { ...overlay.formConfig },
            /*
             * No `submit` of its own. The Footer's Command Toolbar presses this Form through its
             * `submit` capability, and a second button inside the body would be a second way to do the
             * same thing in the same dialog.
             */
            feedback: {
              mode: "message",
              ...(overlay.savedMessage ? { successText: overlay.savedMessage } : {}),
            },
            execution: { mode: "handler" },
            source: null,
            ...configOverrides,
            signalRoutes: {
              emits: [
                // A dialog that saved is a dialog that is finished; what else the save means is the
                // caller's route, which is how the Table hears that it should reload.
                {
                  routeKey: `${overlay.nodeKey}-success-close`,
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
                  routeKey: `${overlay.nodeKey}-busy`,
                  capabilityId: "submitting",
                  scope: "page",
                  channel: "busy",
                  action: "change",
                  valueType: "boolean",
                  receiver: overlayAddress,
                },
                {
                  routeKey: `${overlay.nodeKey}-submit-loading`,
                  capabilityId: "submitting",
                  scope: "page",
                  channel: "loading",
                  action: "change",
                  valueType: "boolean",
                  receiver: createPhiSignalSubcontrolAddress("cms", widgets[`${overlay.nodeKey}Commands`]!, "submit"),
                },
                ...(extraSignalRoutes?.emits ?? []),
              ],
              listens: [
                {
                  routeKey: `${overlay.nodeKey}-submit`,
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
        ...dialogs[overlayIndex]!.widgets,
      ];
    }),
  ];

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: label, value: label },
      description: null,
    },
    overlays: dialogs.map((dialog) => dialog.overlay),
    regions: [scaffold.region],
    layoutNodes,
    contentWidgets,
  };
}
