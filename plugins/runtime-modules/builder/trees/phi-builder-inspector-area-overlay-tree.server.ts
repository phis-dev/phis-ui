import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import { PHI_SPACE } from "../../../../theme/antd-css-var-contract";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  createPhiSignalAddress,
  createPhiSignalSubcontrolAddress,
  type PhiSignalRoute,
} from "../../../../types/signals";
import type { PhiBlockRuntime } from "../../../../types/widget-runtime";
import {
  createPhiBuilderControllerAddress,
  PHI_BUILDER_CONTROLLER_INSTANCE_KEY,
  PHI_BUILDER_CONTROLLER_TYPE,
} from "../controller/address";
import {
  PHI_BUILDER_EFFECTS_CAPABILITY_SECTIONS,
  resolvePhiBuilderEffectsCapabilityId,
} from "../controller/definition";
import { createPhiRuntimeFormControllerAddress } from "../../../../components/forms/runtime-form-controller-address";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  PHI_BUILDER_EFFECTS_FORM_WIDGET_IDS,
  PHI_BUILDER_INSPECTOR_LAYOUT_IDS,
  PHI_BUILDER_INSPECTOR_OVERLAY_IDS,
  PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS,
  PHI_BUILDER_INSPECTOR_WIDGET_IDS,
} from "../inspector-overlay-addresses";
import { PHI_BUILDER_EFFECTS_SECTIONS } from "../effects-form-values";
import { PHI_BUILDER_EFFECTS_FORM_IDS } from "../page-meta-form";
import { PHI_BUILDER_SIGNAL_WIRING_FORM_ID } from "../signal-wiring-form";
import { getPhiEffectsWidgetLabels } from "../../../../components/widgets/label-sets/effects";
import { getPhiInspectorWidgetLabels } from "../../../../components/widgets/label-sets/inspector";
import { getPhiSignalsWidgetLabels } from "../../../../components/widgets/label-sets/signals";
import type { PhiInspectorWidgetLabels } from "../../../../components/widgets/label-types/inspector";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { PHI_INSPECTOR_DRAWER_BODY_INSET, PHI_INSPECTOR_TABLE_PRESENTATION } from "../../../../helpers/cms-inspector-drawer";

const PHI_BUILDER_INSPECTOR_SECTIONS = {
  region: [
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.regionGeometry, "builder-region-geometry-inspector", "geometry"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.regionViewport, "builder-region-viewport-inspector", "viewport"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.regionVisibility, "builder-region-visibility-inspector", "visibility"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.regionPadding, "builder-region-padding-inspector", "padding"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.regionSurface, "builder-region-surface-inspector", "surface"],
  ],
  layout: [
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutSettings, "builder-layout-settings-inspector", "settings"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutAnchor, "builder-layout-anchor-inspector", "anchor"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutPadding, "builder-layout-padding-inspector", "padding"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutViewport, "builder-layout-viewport-inspector", "viewport"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutSurface, "builder-layout-surface-inspector", "surface"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.layoutSignals, "builder-layout-signals-inspector", "signals"],
  ],
  widget: [
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.widgetSettings, "builder-widget-settings-inspector", "settings"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.widgetGeometry, "builder-widget-geometry-inspector", "geometry"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.widgetViewport, "builder-widget-viewport-inspector", "viewport"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.widgetSurface, "builder-widget-surface-inspector", "surface"],
    [PHI_BUILDER_INSPECTOR_SECTION_WIDGET_IDS.widgetSignals, "builder-widget-signals-inspector", "signals"],
  ],
} as const;

function resolveBuilderInspectorSectionTitle(
  labels: PhiInspectorWidgetLabels,
  sectionKey: keyof PhiInspectorWidgetLabels["sections"],
) {
  return labels.sections[sectionKey];
}

/**
 * The Builder's own Overlays: three Inspector Drawers, the Effects editor, and Signal wiring.
 *
 * They are a Module contribution rather than part of the Builder Area shell preset, and that is the
 * whole point of this file. A shell preset is a starting point an operator may save over -- and the
 * saved snapshot then becomes the only source of truth for that Area, which is what
 * `/builder/phis/ui/shells` promises. The Inspectors are not shell content an operator authors; they
 * are the tool doing the authoring. Declared in the shell, they disappeared the moment somebody saved
 * the Builder Area's own shell: the Drawers no longer existed, the Controller's `dialog/activate` had
 * nobody to reach, and every Inspector click did nothing at all.
 *
 * Contributed here, they are composed onto whatever Area tree is resolved -- code preset or saved
 * snapshot alike -- for as long as the Builder Module is active in the Builder Area.
 */
export async function buildPhiBuilderInspectorAreaOverlayTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labelOptions = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [inspectorLabels, signalsLabels, effectsLabels] = await Promise.all([
    getPhiInspectorWidgetLabels(labelOptions),
    getPhiSignalsWidgetLabels(labelOptions),
    getPhiEffectsWidgetLabels(labelOptions),
  ]);

  const nodes = createPhiCmsPresetNodes(page);
  const dialogRoutes = (name: string, routeKey: string, overlayId: (typeof PHI_BUILDER_INSPECTOR_OVERLAY_IDS)[keyof typeof PHI_BUILDER_INSPECTOR_OVERLAY_IDS]) => [
    { routeKey: `${routeKey}-open`, capabilityId: `${name}Open`, scope: "area", channel: "dialog", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", overlayId) },
    { routeKey: `${routeKey}-close`, capabilityId: `${name}Close`, scope: "area", channel: "dialog", action: "close", valueType: "none", receiver: createPhiSignalAddress("cms", overlayId) },
  ] satisfies PhiSignalRoute[];
  const effectsFormRoutes = PHI_BUILDER_EFFECTS_CAPABILITY_SECTIONS.flatMap((section) => {
    const formId = PHI_BUILDER_EFFECTS_FORM_WIDGET_IDS[section];
    return [
      {
        routeKey: `builder-controller-effects-${section}-values`,
        capabilityId: resolvePhiBuilderEffectsCapabilityId(section, "Values"),
        scope: "area",
        channel: "values",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
        receiver: createPhiRuntimeFormControllerAddress(`widget-${formId}`),
      },
      { routeKey: `builder-controller-effects-${section}-submit`, capabilityId: resolvePhiBuilderEffectsCapabilityId(section, "Submit"), scope: "area", channel: "submit", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", formId) },
      { routeKey: `builder-controller-effects-${section}-reset`, capabilityId: resolvePhiBuilderEffectsCapabilityId(section, "Reset"), scope: "area", channel: "reset", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", formId) },
    ] satisfies PhiSignalRoute[];
  });
  const signalWiringForm = createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringForm);
  const effectsDialog = nodes.dialog({
    id: PHI_BUILDER_INSPECTOR_OVERLAY_IDS.effectsEditor,
    headerLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsHeader,
    bodyLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsBody,
    sortOrder: 10,
    label: "Builder effects",
    body: {
      typeKey: "stack",
      config: {
        mountPolicy: "eager",
        slotTransition: "fade-over",
        defaultActiveSlotKey: "slot_0",
      },
    },
    config: {
      title: effectsLabels.modalTitle,
      // No width of its own: the `medium` Modal's.
      size: null,
      controlSize: "medium",
      mountPolicy: "eager",
      closeMode: "request",
      signalRoutes: {
        emits: [
          { routeKey: "builder-effects-visibility", capabilityId: "openChange", scope: "area", channel: "effectsVisibility", action: "change", valueType: "boolean", receiver: createPhiBuilderControllerAddress() },
          { routeKey: "builder-effects-close-request", capabilityId: "closeRequest", scope: "area", channel: "effects", action: "close", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.overlayCloseRequest, receiver: createPhiBuilderControllerAddress() },
        ],
        listens: [
          { routeKey: "builder-effects-open", capabilityId: "open", scope: "area", channel: "dialog", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.effectsEditor) },
          { routeKey: "builder-effects-close", capabilityId: "close", scope: "area", channel: "dialog", action: "close", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.effectsEditor) },
        ],
      },
    },
    commands: {
      footerLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsFooter,
      widgetId: PHI_BUILDER_INSPECTOR_WIDGET_IDS.effectsCommands,
      label: "Builder effects commands",
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: "builder-effects-commands",
        textSource: PHI_TEXT_SOURCE_PRESET,
        /*
         * The two buttons as one group, the way the Area settings footer states it: they are the two
         * ends of a single decision, and a gap between them reads as two unrelated offers. Wrapping
         * follows from that and is not stated -- a compact group does not wrap.
         */
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "command", value: "cancel" }], label: effectsLabels.cancel, variant: "normal", icon: "close" },
          { key: "save", emits: [{ capabilityId: "command", value: "save" }], label: effectsLabels.save, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [{ routeKey: "builder-effects-command", capabilityId: "command", scope: "area", channel: "effects", action: "activate", valueType: "string", receiver: createPhiBuilderControllerAddress() }],
          listens: [{
            routeKey: "builder-effects-save-loading",
            capabilityId: "loading",
            scope: "area",
            channel: "effectsSubmitting",
            action: "change",
            valueType: "boolean",
            receiver: createPhiSignalSubcontrolAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.effectsCommands, "save"),
          }],
        },
      },
    },
  });

  /*
   * Signal wiring. The Modal, its Form and its footer actions are declared here rather than built as a
   * React Modal of its own -- the wiring surface predates the overlay contract and was dropped during the
   * overlay consolidation because of it.
   */
  const signalWiringDialog = nodes.dialog({
    id: PHI_BUILDER_INSPECTOR_OVERLAY_IDS.signalWiring,
    bodyLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.signalWiringBody,
    sortOrder: 11,
    label: "Builder signal wiring",
    config: {
      title: signalsLabels.routes.modalTitle,
      // No width of its own: the `medium` Modal's.
      size: null,
      controlSize: "medium",
      mountPolicy: "eager",
      closeMode: "request",
      signalRoutes: {
        emits: [
          { routeKey: "builder-signal-wiring-close-request", capabilityId: "closeRequest", scope: "area", channel: "signalWiring", action: "close", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.overlayCloseRequest, receiver: createPhiBuilderControllerAddress() },
        ],
        listens: [
          { routeKey: "builder-signal-wiring-open", capabilityId: "open", scope: "area", channel: "dialog", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.signalWiring) },
          { routeKey: "builder-signal-wiring-close", capabilityId: "close", scope: "area", channel: "dialog", action: "close", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.signalWiring) },
        ],
      },
    },
    commands: {
      footerLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.signalWiringFooter,
      widgetId: PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringCommands,
      label: "Builder signal wiring commands",
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: "builder-signal-wiring-commands",
        textSource: PHI_TEXT_SOURCE_PRESET,
        /*
         * The two buttons as one group, the way the Area settings footer states it: they are the two
         * ends of a single decision, and a gap between them reads as two unrelated offers. Wrapping
         * follows from that and is not stated -- a compact group does not wrap.
         */
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "command", value: "cancel" }], label: signalsLabels.routes.cancel, variant: "normal", icon: "close" },
          /*
           * The primary action reads "Apply", not "Save": it commits one route into the draft, and the
           * Page is saved separately. It sets `icon: "save"` itself so the button keeps that mark, and the
           * label and variant stay its own.
           */
          { key: "apply", emits: [{ capabilityId: "command", value: "apply" }], label: signalsLabels.routes.apply, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [{ routeKey: "builder-signal-wiring-command", capabilityId: "command", scope: "area", channel: "signalWiring", action: "activate", valueType: "string", receiver: createPhiBuilderControllerAddress() }],
          listens: [],
        },
      },
    },
  });

  return {
    page,
    /*
     * Whom the Builder Controller answers into among what this contribution holds: the three Inspector
     * drawers, the Effects editor and its Forms, the wiring dialog with its Form and route Table. The
     * Area runs the Controller; this setting joins the Shell's when the two are composed.
     */
    controllerSettings: [{
      type: PHI_BUILDER_CONTROLLER_TYPE,
      instanceKey: PHI_BUILDER_CONTROLLER_INSTANCE_KEY,
      mountScope: "area",
      config: {
        signalRoutes: {
          emits: [
            ...dialogRoutes("regionInspector", "builder-controller-region-inspector", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.regionInspector),
            ...dialogRoutes("layoutInspector", "builder-controller-layout-inspector", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.layoutInspector),
            ...dialogRoutes("widgetInspector", "builder-controller-widget-inspector", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.widgetInspector),
            ...dialogRoutes("effectsDialog", "builder-controller-effects", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.effectsEditor),
            ...effectsFormRoutes,
            {
              routeKey: "builder-controller-effects-submitting",
              capabilityId: "effectsSubmitting",
              scope: "area",
              channel: "effectsSubmitting",
              action: "change",
              valueType: "boolean",
              receiver: createPhiSignalSubcontrolAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.effectsCommands, "save"),
            },
            ...dialogRoutes("signalWiring", "builder-controller-signal-wiring", PHI_BUILDER_INSPECTOR_OVERLAY_IDS.signalWiring),
            { routeKey: "builder-controller-signal-wiring-submit", capabilityId: "signalWiringSubmit", scope: "area", channel: "submit", action: "activate", valueType: "none", receiver: signalWiringForm },
            { routeKey: "builder-controller-signal-wiring-reset", capabilityId: "signalWiringReset", scope: "area", channel: "reset", action: "activate", valueType: "none", receiver: signalWiringForm },
            { routeKey: "builder-controller-signal-wiring-routes-reload", capabilityId: "signalWiringRoutesReload", scope: "area", channel: "reload", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringRoutes) },
          ],
        },
      },
    }],
    regions: [],
    overlays: [
      ...([
      [PHI_BUILDER_INSPECTOR_OVERLAY_IDS.regionInspector, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorHeader, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorBody, "Region inspector", "region"],
      [PHI_BUILDER_INSPECTOR_OVERLAY_IDS.layoutInspector, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorHeader, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorBody, "Layout inspector", "layout"],
      [PHI_BUILDER_INSPECTOR_OVERLAY_IDS.widgetInspector, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorHeader, PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorBody, "Widget inspector", "widget"],
    ] as const).map(([id, headerLayoutNodeId, bodyLayoutNodeId, title, view], index) => nodes.overlay({
      id,
      overlayType: "drawer",
      headerLayoutNodeId,
      bodyLayoutNodeId,
      sortOrder: index,
      label: title,
      config: {
        title: null,
        placement: "right",
        size: { width: 377 },
        mountPolicy: "lazy-keep",
        surface: { background: { base: { kind: "none" }, filter: "glass" } },
        mask: { appearance: "transparent" },
        signalRoutes: {
          emits: [{ routeKey: `builder-${view}-inspector-visibility`, capabilityId: "openChange", scope: "area", channel: "inspectorVisibility", action: "change", valueType: "boolean", receiver: createPhiBuilderControllerAddress() }],
          listens: [
            { routeKey: `builder-${view}-inspector-open`, capabilityId: "open", scope: "area", channel: "dialog", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", id) },
            { routeKey: `builder-${view}-inspector-close`, capabilityId: "close", scope: "area", channel: "dialog", action: "close", valueType: "none", receiver: createPhiSignalAddress("cms", id) },
          ],
        },
      },
      })),
      effectsDialog.overlay,
      signalWiringDialog.overlay,
    ],
    layoutNodes: [
      ...([[
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorHeader,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorHeader,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorHeader,
      ]] as const).map(([id]) => nodes.layout({
        creationPreset: { layoutKind: "flex", preset: "panel" },
        typeKey: "flex",
        id,
        parentLayoutNodeId: null,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "Builder inspector header",
        config: {
          anchor: { horizontal: "left", vertical: "middle" },
          padding: 0,
          paddingLeft: PHI_SPACE.lg,
        },
      })),
      ...([[
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.region,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.layout,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.widget,
      ]] as const).map(([id, sections], index) => nodes.layout({
        typeKey: "collapsible",
        id,
        parentLayoutNodeId: null,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The section titles are the Inspector label set's, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "Builder inspector sections",
        config: {
          ghost: true,
          // One section at a time: the Drawer is long enough that two open sections push the second
          // one past the fold. Settings stays the section that opens with the Drawer, so it mounts
          // and can hide its own slot when the layout declares nothing for it.
          accordion: true,
          ...PHI_INSPECTOR_DRAWER_BODY_INSET,
          slotTitles: sections.map(([, , sectionKey]) =>
            resolveBuilderInspectorSectionTitle(inspectorLabels, sectionKey)
          ),
          defaultOpenSlotKeys: ["slot_0"],
          /*
           * A section opened by name: the Builder Tour opens one after another while it describes them
           * (`builder/tour.ts`). `slot_<index>` in the order of `PHI_BUILDER_INSPECTOR_SECTIONS`.
           */
          signalRoutes: {
            listens: [{ routeKey: `builder-inspector-section-open-${index}`, capabilityId: "slotOpen", scope: "area", channel: "slot", action: "open", valueType: "string", receiver: createPhiSignalAddress("cms", id) }],
          },
        },
      })),
      nodes.layout({
        creationPreset: { layoutKind: "flex", preset: "panel" },
        typeKey: "flex",
        id: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsHeader,
        parentLayoutNodeId: null,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "Builder effects header",
        config: { anchor: { horizontal: "center", vertical: "bottom" }, gap: 0, padding: 0 },
      }),
      ...effectsDialog.layouts,
      ...signalWiringDialog.layouts,
    ],
    contentWidgets: [
      ...([[
        PHI_BUILDER_INSPECTOR_WIDGET_IDS.regionInspectorHeaderWidget,
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorHeader,
      ], [
        PHI_BUILDER_INSPECTOR_WIDGET_IDS.layoutInspectorHeaderWidget,
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorHeader,
      ], [
        PHI_BUILDER_INSPECTOR_WIDGET_IDS.widgetInspectorHeaderWidget,
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorHeader,
      ]] as const).map(([id, parentLayoutNodeId]) => nodes.widget({
        typeKey: "builder-inspector-header",
        id,
        parentLayoutNodeId,
        slotIndex: 0,
        label: "Builder inspector header",
        config: {},
      })),
      ...([[
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.regionInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.region,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.layoutInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.layout,
      ], [
        PHI_BUILDER_INSPECTOR_LAYOUT_IDS.widgetInspectorBody,
        PHI_BUILDER_INSPECTOR_SECTIONS.widget,
      ]] as const).flatMap(([parentLayoutNodeId, sections]) => sections.map(([id, typeKey, sectionKey], slotIndex) => nodes.widget({
        typeKey,
        id,
        parentLayoutNodeId,
        slotIndex,
        sortOrder: 0,
        label: `Builder ${resolveBuilderInspectorSectionTitle(inspectorLabels, sectionKey)}`,
        config: {
          signalRoutes: {
            emits: [{
              routeKey: `${typeKey}-change`,
              capabilityId: "change",
              scope: "area",
              channel: "inspector",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.builderInspector,
              receiver: createPhiBuilderControllerAddress(),
            }],
          },
        },
      }))),
      nodes.widget({
        typeKey: "tab-bar",
        id: PHI_BUILDER_INSPECTOR_WIDGET_IDS.effectsTabs,
        parentLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsHeader,
        slotIndex: 0,
        label: "Builder effects tabs",
        config: {
          key: "builder-effects-tabs",
          // The Tab bar fills the inline axis, which leaves the header's centre anchor nothing to centre; its content's width does.
          size: { width: "fit-content" },
          value: "0",
          valueMode: "stack-slot-index",
          controlSize: "small",
          signalRoutes: {
            emits: [
              { routeKey: "builder-effects-stack-meta-request", capabilityId: "stackMeta", scope: "area", channel: "stackMeta", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsBody) },
              { routeKey: "builder-effects-stack-slot-change", capabilityId: "activeSlotIndex", scope: "area", channel: "activeSlotIndex", action: "change", valueType: "number", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsBody) },
            ],
            listens: [
              { routeKey: "builder-effects-stack-meta-response", capabilityId: "stackMeta", scope: "area", channel: "stackMeta", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.stackMeta, receiver: "broadcast" },
            ],
          },
        },
      }),
      ...PHI_BUILDER_EFFECTS_SECTIONS.map((section, slotIndex) => {
        const id = PHI_BUILDER_EFFECTS_FORM_WIDGET_IDS[section];
        return nodes.widget({
          typeKey: "form",
          id,
          parentLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsBody,
          slotIndex,
          sortOrder: 0,
          /*
           * The caption of the tab above, not just a name for the node.
           *
           * A Stack publishes the labels of its children through `stackMeta` (`resolvePhiStackSlotMeta`)
           * and the tab bar reads them from there -- it has no `slotTitles` of its own, that vocabulary
           * belongs to the Collapsible. So the three tabs are named here, from the Effects set, and were
           * three English words written into this preset for as long as they were only node names.
           */
          label: effectsLabels.sections[
            section === "appearance" ? "transparency" : section === "transitions" ? "transitions" : "viewportEffects"
          ],
          config: {
            formId: PHI_BUILDER_EFFECTS_FORM_IDS[section],
            formConfig: {},
            /*
             * The Form takes the width of the Modal, because the Modal already chose one.
             *
             * Unstated, the parser answers with the house measure `PHI_LAYOUT.contentMax` -- 610, the
             * width a labelled form wants where it stands on a page and the page is wider than any form
             * should be. A `medium` Modal leaves 688 inside the body's `base` padding, so that cap left
             * 78 over, and the Stack's centred anchor split it into 39 of empty ground on either side:
             * the fields stood 55 from the sides and 16 from the top, which reads as a padding nobody
             * wrote. Here the placement is the answer the cap is for -- a box whose width is already the
             * decision -- so the Form really does take its slot.
             */
            maxFormWidth: "100%",
            execution: { mode: "signal" },
            source: null,
            signalRoutes: {
              emits: [
                { routeKey: `builder-effects-${section}-values`, capabilityId: "submitValues", scope: "area", channel: `effectsForm:${section}`, action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues, receiver: createPhiBuilderControllerAddress() },
                { routeKey: `builder-effects-${section}-validation`, capabilityId: "validationFailed", scope: "area", channel: `effectsFormValidation:${section}`, action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValidity, receiver: createPhiBuilderControllerAddress() },
                /*
                 * Appearance alone says its values on the way, because it alone can be shown on the way.
                 *
                 * A transparency is a style the node simply has, so the canvas can draw the value under
                 * the finger. A transition and a viewport effect are motions: showing one means replaying
                 * it, which is what the preview button on the node is for, and a message per keystroke
                 * would only restart an animation nobody has finished describing.
                 */
                ...(section === "appearance"
                  ? [{ routeKey: `builder-effects-${section}-live`, capabilityId: "valuesChange", scope: "area", channel: `effectsPreview:${section}`, action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues, receiver: createPhiBuilderControllerAddress() } satisfies PhiSignalRoute]
                  : []),
              ],
              listens: [
                { routeKey: `builder-effects-${section}-submit-form`, capabilityId: "submit", scope: "area", channel: "submit", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", id) },
                { routeKey: `builder-effects-${section}-reset-form`, capabilityId: "reset", scope: "area", channel: "reset", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", id) },
              ],
            },
          },
        });
      }),
      ...effectsDialog.widgets,
      nodes.widget({
        typeKey: "form",
        id: PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringForm,
        parentLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.signalWiringBody,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "Signal wiring",
        config: {
          formId: PHI_BUILDER_SIGNAL_WIRING_FORM_ID,
          formConfig: {},
          // The same answer the Effects Forms give, for the same reason: this Modal is `medium` too, so
          // the house cap of 610 would leave 78 of its 688 over and the fields would sit 55 from the
          // sides against 16 from the top.
          maxFormWidth: "100%",
          execution: { mode: "signal" },
          source: null,
          signalRoutes: {
            emits: [
              { routeKey: "builder-signal-wiring-values", capabilityId: "submitValues", scope: "area", channel: "signalWiringForm", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues, receiver: createPhiBuilderControllerAddress() },
              // The values while they are edited: the four selects cascade, and their options read the session these keep current.
              { routeKey: "builder-signal-wiring-live", capabilityId: "valuesChange", scope: "area", channel: "signalWiringValues", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues, receiver: createPhiBuilderControllerAddress() },
            ],
            listens: [
              { routeKey: "builder-signal-wiring-submit-form", capabilityId: "submit", scope: "area", channel: "submit", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringForm) },
              { routeKey: "builder-signal-wiring-reset-form", capabilityId: "reset", scope: "area", channel: "reset", action: "activate", valueType: "none", receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringForm) },
            ],
          },
        },
      }),
      nodes.widget({
        typeKey: "table",
        id: PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringRoutes,
        parentLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.signalWiringBody,
        // The vertical Flex Layout has sequential slots: one child per slot, so the Table takes the slot
        // after the Form rather than sharing its own. Sharing one displaced the Form entirely, and with
        // it the Form instance the overlay waits for before it opens.
        slotIndex: 1,
        sortOrder: 0,
        // The Builder's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "Signal routes",
        config: {
          /*
           * Deliberately queried WITHOUT the provider's session key: these rows are the routes the block
           * actually carries, read from the draft config, not a staged copy. The wiring Form writes
           * directly, so a staging session would only be a second truth to keep in step.
           */
          source: {
            providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalRoutesTable,
            resourceKey: "signalRoutes",
          },
          initialQuery: { page: 1, pageSize: 20, filters: { direction: "emit" } },
          presentation: {
            // An inspector's Table: lines only (BUILDER.md "Inspector contract").
            ...PHI_INSPECTOR_TABLE_PRESENTATION,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "capabilityId", fieldKey: "capabilityId", title: signalsLabels.routes.capability, renderer: "code", sizing: { mode: "content" } },
              { key: "channel", fieldKey: "channel", title: signalsLabels.routes.channel, sizing: { mode: "content" } },
              { key: "action", fieldKey: "action", title: signalsLabels.routes.action, sizing: { mode: "content" } },
              { key: "valueType", fieldKey: "valueType", title: signalsLabels.routes.valueType, sizing: { mode: "content" } },
              { key: "receiver", fieldKey: "receiver", title: signalsLabels.routes.receiver, renderer: "code", sizing: { mode: "fill", minWidth: 220 } },
            ],
            /*
             * The empty state reuses the route vocabulary rather than inventing a sentence: this Widget
             * has no routes yet, which is a normal starting point and not an error.
             */
            emptyState: { title: signalsLabels.routes.title },
            footer: {
              template: signalsLabels.routes.footer,
              values: [{ key: "routes", value: { source: "core", fieldKey: "totalRows" } }],
              align: "start",
            },
            controlSize: "small",
          },
          features: {
            pagination: { enabled: false },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: false },
            actions: {
              row: [{ key: "delete", label: signalsLabels.routes.delete, icon: "delete", display: "icon", execution: "signal" }],
            },
          },
          signalRoutes: {
            emits: [{
              routeKey: "builder-signal-wiring-route-action",
              capabilityId: "actionActivate",
              scope: "area",
              channel: "signalWiringRoutes",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiBuilderControllerAddress(),
            }],
            listens: [{
              routeKey: "builder-signal-wiring-routes-reload",
              capabilityId: "reload",
              scope: "area",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: createPhiSignalAddress("cms", PHI_BUILDER_INSPECTOR_WIDGET_IDS.signalWiringRoutes),
            }],
          },
        },
      }),
      ...signalWiringDialog.widgets,
    ],
  };
}
