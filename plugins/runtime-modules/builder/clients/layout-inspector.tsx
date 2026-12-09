"use client";

import { useEffect } from "react";

import { usePhiBaseLayoutOwnSlotController } from "../../../../components/layouts/phi-layout-slot-state";
import type { PhiBackgroundControlProps } from "../../../../components/controls/phi-background-control";
import { PhiSurfaceControl } from "../../../../components/controls/phi-surface-control";
import type { PhiInspectorSurfaceLabels } from "./inspector-surface-labels";
import { PHI_INSPECTOR_WIDGET_DEFAULT_LABELS, type PhiInspectorWidgetLabels } from "../../../../components/widgets/label-types/inspector";
import { isPhiInspectorTranslateSwitchShown } from "./inspector-translate-switch";
import { PhiViewportVisibilityControl } from "../../../../components/controls/phi-viewport-visibility-control";
import { PhiPlacementMatrixControl } from "../../../../components/controls/phi-placement-matrix-control";
import type { PhiBackgroundWidgetLabels } from "../../../../components/widgets/label-types/background";
import type { PhiBorderWidgetLabels } from "../../../../components/widgets/label-types/border";
import { PhiInspectorSectionContent } from "./inspector-section-content";
import { PhiGridPlacementSettings } from "./grid-placement-settings";
import {
  resolvePhiLayoutSignalEndpoints,
  resolvePhiSignalEndpointCapabilities,
} from "../../../../components/widgets/signals/signal-endpoints";
import type { PhiPaddingWidgetLabels } from "../../../../components/widgets/label-types/padding";
import type { PhiAnchorWidgetPlacement } from "../../../../components/controls/phi-anchor-control-contract";
import type { PhiSignalsWidgetLabels } from "../../../../components/widgets/label-types/signals";
import type { PhiColorPickerLabels } from "../../../../components/widgets/label-types/color-picker";
import type { PhiIconPickerControlLabels } from "../../../../components/widgets/label-types/icon-picker";
import type { PhiCmsPaddingWidgetConfig } from "../../../../types/cms-config";
import type {
  PhiCmsConfigField,
  PhiRuntimeModuleDataProviderDescriptor,
} from "../../../../types/cms-plugins";
import type { PhiCalendarAdapterDescriptor } from "../../../../types/calendar";
import type { PhiVideoProviderDescriptor } from "../../../../types/video";
import type { PhiSurface } from "../../../../types/surface";
import { normalizePhiPaddingWidgetConfig } from "../../../../types/cms-config";
import {
  type PhiDeveloperBuilderMode,
  type PhiDeveloperBuilderNodeKind,
  type PhiDeveloperBuilderStructureNodeDraft,
} from "../developer-workspace-types";
import {
  isPhiInspectorConfigFieldVisible,
  PhiInspectorOwnAddressContext,
  renderPhiInspectorPaddingConfigControl,
  renderPhiInspectorConfigField,
  renderPhiInspectorSlotTextsField,
  renderPhiInspectorSwitchRow,
} from "./inspector-config-field";
import { hasPhiFlag } from "../../../../helpers/flags";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import {
  createPhiSignalAddress,
  type PhiSignalRoute,
} from "../../../../types/signals";
import {
  PhiInspectorSignalSection,
} from "./inspector-signal-section";
import type { PhiBuilderContainerMeta } from "../../../../types/builder";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";

const PHI_GAP_SM = "var(--phi-padding-sm)";

type PhiCmsChromeConfigField = Extract<PhiCmsConfigField, { type: "padding" | "grid-placement" | "column-count" }>;

function isPhiCmsChromeConfigField(field: PhiCmsConfigField): field is PhiCmsChromeConfigField {
  return (
    field.type === "padding"
    || field.type === "grid-placement"
    || field.type === "column-count"
  );
}

function isCanonicalPaddingField(field: Extract<PhiCmsConfigField, { type: "padding" }>) {
  return (
    (field.paddingKey ?? "padding") === "padding"
    && (field.gapKey ?? "gap") === "gap"
    && (field.paddingTopKey ?? "paddingTop") === "paddingTop"
    && (field.paddingRightKey ?? "paddingRight") === "paddingRight"
    && (field.paddingBottomKey ?? "paddingBottom") === "paddingBottom"
    && (field.paddingLeftKey ?? "paddingLeft") === "paddingLeft"
  );
}

type PhiDeveloperBuilderLayoutInspectorWidgetClientProps = {
  section?: string;
  builderMode?: PhiDeveloperBuilderMode;
  selectedStructureNodeKind?: PhiDeveloperBuilderNodeKind | null;
  selectedStructureNodeTitle?: string | null;
  selectedStructureDefaultConfig?: Record<string, unknown> | null;
  selectedStructurePlugin?: PhiBuilderContainerMeta | null;
  currentDraft?: PhiDeveloperBuilderStructureNodeDraft | null;
  signalRouteScope?: PhiSignalRoute["scope"];
  selectedLayoutAnchor?: PhiAnchorWidgetPlacement | null;
  onLayoutAnchorChange?: (next: PhiAnchorWidgetPlacement) => void;
  onPaddingChange?: (next: PhiCmsPaddingWidgetConfig | null) => void;
  /** The whole next Surface, or `null` once nothing is left in it. */
  onSurfaceChange?: (next: PhiSurface | null) => void;
  /**
   * Every key one change of a field set answers, together: a padding control answers four sides and a
   * grid placement columns and placements at once, and each is one step to take back, not several.
   */
  onConfigPatch?: (patch: Record<string, unknown>) => void;
  /** Sets the node's `NoTranslate` flag; offered for a Layout that translates its own text. */
  onTranslateChange?: (translate: boolean) => void;
  paddingLabels?: PhiPaddingWidgetLabels;
  surfaceLabels?: PhiInspectorSurfaceLabels;
  gridLabels?: PhiInspectorWidgetLabels["grid"];
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  signalsLabels?: PhiSignalsWidgetLabels;
  colorPickerLabels?: PhiColorPickerLabels;
  iconPickerLabels?: PhiIconPickerControlLabels;
  /** The Inspector's own words in its field controls, from the `widget:inspector` label set. */
  fieldLabels?: PhiInspectorWidgetLabels["fields"];
  dataProviderDescriptors?: readonly PhiRuntimeModuleDataProviderDescriptor[];
  calendarAdapterDescriptors?: readonly PhiCalendarAdapterDescriptor[];
  videoProviderDescriptors?: readonly PhiVideoProviderDescriptor[];
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
};

export function PhiDeveloperBuilderLayoutInspectorWidgetClient({
  section,
  builderMode = "editor",
  selectedStructureNodeKind = null,
  selectedStructureDefaultConfig = null,
  selectedStructurePlugin = null,
  currentDraft = null,
  signalRouteScope = "layout",
  selectedLayoutAnchor = "center",
  onLayoutAnchorChange,
  onPaddingChange,
  onSurfaceChange,
  onConfigPatch,
  onTranslateChange,
  paddingLabels,
  surfaceLabels,
  gridLabels,
  backgroundLabels,
  borderLabels,
  signalsLabels,
  colorPickerLabels,
  iconPickerLabels,
  fieldLabels,
  dataProviderDescriptors = [],
  calendarAdapterDescriptors = [],
  videoProviderDescriptors = [],
  renderMediaPicker,
}: PhiDeveloperBuilderLayoutInspectorWidgetClientProps) {
  const isPreviewMode = builderMode === "preview";
  const isTargetKind = selectedStructureNodeKind === "layout";
  const resolvedLayoutAnchor = currentDraft?.anchor ?? selectedLayoutAnchor;
  const resolvedLayoutPadding = currentDraft?.padding ?? null;
  const currentDraftRecord = currentDraft?.config ?? null;
  const layoutDefaultConfigRecord = selectedStructureDefaultConfig;
  const currentLayoutConfigRecord = {
    ...(layoutDefaultConfigRecord ?? {}),
    ...(currentDraftRecord ?? {}),
  };
  const resolvedLayoutPaddingDefaults = normalizePhiPaddingWidgetConfig(layoutDefaultConfigRecord);
  const declaredFields = selectedStructurePlugin?.fields ?? [];
  const settingsFields = declaredFields.filter(
    (field) => !isPhiCmsChromeConfigField(field) && field.type !== "slot-texts"
      && isPhiInspectorConfigFieldVisible(field, currentLayoutConfigRecord),
  );
  const slotTextsFields = declaredFields.filter(
    (field): field is Extract<PhiCmsConfigField, { type: "slot-texts" }> =>
      field.type === "slot-texts" && isPhiInspectorConfigFieldVisible(field, currentLayoutConfigRecord),
  );
  /*
   * The slots a `slot-texts` field offers a line for: the occupied ones, named by their title where the
   * Layout has one -- the panel the author is looking at, not an index.
   */
  const occupiedSlotIndices = currentDraft
    ? new Set([...currentDraft.node.childLayouts, ...currentDraft.node.childWidgets].map((child) => child.slotIndex))
    : new Set<number>();
  const draftSlotTitles = Array.isArray(currentDraftRecord?.slotTitles) ? currentDraftRecord.slotTitles : [];
  const textSlots = (selectedStructurePlugin?.slots ?? [])
    .filter((slot) => occupiedSlotIndices.has(slot.slotIndex))
    .map((slot) => {
      const title = draftSlotTitles[slot.slotIndex];
      return { slotIndex: slot.slotIndex, label: typeof title === "string" && title.trim() ? title.trim() : slot.label };
    });
  const chromeFields = declaredFields
    .filter(isPhiCmsChromeConfigField)
    .filter((field) => isPhiInspectorConfigFieldVisible(field, currentLayoutConfigRecord))
    .filter((field): field is Extract<PhiCmsConfigField, { type: "padding" }> => field.type === "padding");
  const gridPlacementField =
    declaredFields
      .filter(isPhiCmsChromeConfigField)
      .filter((field) => isPhiInspectorConfigFieldVisible(field, currentLayoutConfigRecord))
      .find((field) => field.type === "grid-placement" || field.type === "column-count") ?? null;

  /*
   * The Settings panel hides itself when the layout declares nothing for it. It is the Drawer's first
   * panel and open by default, so it is mounted and can act; the Drawer itself lists one Collapse item
   * per section and cannot know what a section will render.
   *
   * Nothing is decided before the layout's plugin has arrived. A plugin that is not resolved yet
   * declares no fields, which reads exactly like a layout that declares none -- and at mount that is
   * the ordinary state, so the panel hid itself over a question it could not yet answer. "Not known"
   * is not "empty".
   */
  const settingsAnswerIsKnown = selectedStructurePlugin != null;
  const settingsHasContent = !settingsAnswerIsKnown || !isTargetKind || section !== "settings"
    || settingsFields.length > 0 || gridPlacementField != null
    || (slotTextsFields.length > 0 && textSlots.length > 0)
    || selectedStructurePlugin?.translatesOwnText === true;
  const ownSlot = usePhiBaseLayoutOwnSlotController();
  useEffect(() => {
    if (!ownSlot) return;
    if (!settingsHasContent) {
      if (ownSlot.state !== "hidden") ownSlot.hide();
      return;
    }
    if (ownSlot.state === "hidden") ownSlot.show();
  }, [ownSlot, settingsHasContent]);
  const gridOccupiedSlotIndices = gridPlacementField && currentDraft
    ? [...new Set([...currentDraft.node.childLayouts, ...currentDraft.node.childWidgets].map((child) => child.slotIndex))]
        .sort((left, right) => left - right)
    : [];
  const signalEndpoints = currentDraft == null
    ? []
    : resolvePhiLayoutSignalEndpoints({
        blockId: currentDraft.node.id,
        label: currentDraft.node.label ?? currentDraft.node.id,
        typeKey: currentDraft.node.widgetType,
        kind: "layout",
        runtimeSignals: selectedStructurePlugin?.runtimeSignals ?? null,
        routeScope: signalRouteScope,
      });
  const signalCapabilities = resolvePhiSignalEndpointCapabilities(signalEndpoints);
  // The padding fields a layout declares itself, each with its own panel in the Drawer.
  const declaredChromeSections = chromeFields.map((field) => ({
    field,
    section: {
      key: field.section ?? field.key,
      title: field.label,
      children: (
        <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
          {renderPhiInspectorPaddingConfigControl({
            field,
            disabled: isPreviewMode || (!onPaddingChange && !onConfigPatch),
            config: isCanonicalPaddingField(field)
              ? { ...(currentDraftRecord ?? {}), ...(resolvedLayoutPadding ?? {}) }
              : currentDraftRecord ?? {},
            defaultConfig: isCanonicalPaddingField(field)
              ? { ...(layoutDefaultConfigRecord ?? {}), ...(resolvedLayoutPaddingDefaults ?? {}) }
              : layoutDefaultConfigRecord,
            labels: paddingLabels,
            onChange: (padding, patch) => {
              if (isCanonicalPaddingField(field)) {
                onPaddingChange?.(padding);
                return;
              }

              onConfigPatch?.(Object.fromEntries(
                Object.entries(patch).map(([key, value]) => [key, value ?? null]),
              ));
            },
          })}
        </div>
      ),
    },
  }));
  return (
    <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
      {!isTargetKind ? (
        <PhiTypographyControl type="secondary">Select a layout to edit its geometry.</PhiTypographyControl>
      ) : (
        <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
          <PhiInspectorSectionContent
            sectionKey={section ?? "settings"}
            sections={[
              ...(settingsFields.length > 0 || gridPlacementField ||
                selectedStructurePlugin?.translatesOwnText || (slotTextsFields.length > 0 && textSlots.length > 0)
                ? [
                    {
                      key: "settings",
                      title: "Settings",
                      children: (
                        // The Layout's own address, for a field that writes it itself (`ownAddress`).
                        <PhiInspectorOwnAddressContext.Provider
                          value={currentDraft ? createPhiSignalAddress("cms", currentDraft.node.id) : null}
                        >
                          <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                            {settingsFields.map((field) =>
                              renderPhiInspectorConfigField({
                                field,
                                value: currentDraftRecord?.[field.key],
                                defaultValue: layoutDefaultConfigRecord?.[field.key],
                                config: currentDraftRecord ?? {},
                                defaultConfig: layoutDefaultConfigRecord,
                                disabled: isPreviewMode,
                                backgroundLabels,
                                borderLabels,
                                renderMediaPicker,
                                colorPickerLabels,
                                iconPickerLabels,
                                fieldLabels,
                                dataProviderDescriptors,
                                calendarAdapterDescriptors,
                                videoProviderDescriptors,
                                onChange: onConfigPatch,
                              }),
                            )}
                            {slotTextsFields.map((field) =>
                              renderPhiInspectorSlotTextsField({
                                field,
                                value: currentDraftRecord?.[field.key],
                                slots: textSlots,
                                disabled: isPreviewMode,
                                onChange: onConfigPatch,
                              }),
                            )}
                            {/* The same switch a Widget that translates its own text offers, under the same words. */}
                            {isPhiInspectorTranslateSwitchShown(selectedStructurePlugin, currentDraftRecord)
                              ? renderPhiInspectorSwitchRow({
                                key: "translate-text",
                                label: (fieldLabels ?? PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.fields).translateText,
                                checked: !hasPhiFlag(currentDraft?.node.flags ?? 0, PhiCmsFlags.NoTranslate),
                                disabled: isPreviewMode,
                                ...(onTranslateChange ? { onChange: onTranslateChange } : {}),
                              })
                              : null}
                            {gridPlacementField ? (
                              <PhiGridPlacementSettings
                                config={currentDraftRecord ?? {}}
                                defaultConfig={layoutDefaultConfigRecord}
                                occupiedSlotIndices={gridOccupiedSlotIndices}
                                labels={gridLabels}
                                withDistribution={gridPlacementField.type === "grid-placement"}
                                disabled={isPreviewMode}
                                onConfigChange={onConfigPatch ? (key, value) => onConfigPatch({ [key]: value }) : undefined}
                              />
                            ) : null}
                          </div>
                        </PhiInspectorOwnAddressContext.Provider>
                      ),
                    },
                  ]
                : []),
              {
                key: "anchor",
                title: "Anchor",
                children: (
                  <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%", justifyItems: "center" }}>
                    <PhiPlacementMatrixControl
                      mode="control"
                      disabled={isPreviewMode}
                      value={resolvedLayoutAnchor}
                      onChange={(next) => onLayoutAnchorChange?.(next)}
                    />
                  </div>
                ),
              },
              {
                key: "viewport",
                title: "Viewport",
                children: (
                  <PhiViewportVisibilityControl
                    disabled={isPreviewMode || !onConfigPatch}
                    value={
                      typeof currentDraftRecord?.viewportFlags === "number"
                        ? currentDraftRecord.viewportFlags
                        : 0
                    }
                    onChange={(viewportFlags) => onConfigPatch?.({ viewportFlags })}
                  />
                ),
              },
              ...[
                    {
                      key: "surface",
                      title: surfaceLabels?.section ?? "Surface",
                      children: (
                        <PhiSurfaceControl
                          disabled={isPreviewMode}
                          value={currentDraft?.surface ?? null}
                          onChange={(surface) => onSurfaceChange?.(surface)}
                          labels={surfaceLabels?.parts}
                          backgroundLabels={backgroundLabels}
                          borderLabels={borderLabels}
                          colorPickerLabels={colorPickerLabels}
                          renderMediaPicker={renderMediaPicker}
                        />
                      ),
                    },
                    ...declaredChromeSections.map((entry) => entry.section),
              ],
              {
                key: "signals",
                title: signalsLabels?.title ?? "Signals",
                children: (
                  <PhiInspectorSignalSection
                    labels={signalsLabels}
                    emits={signalCapabilities.emits}
                    listens={signalCapabilities.listens}
                  />
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
