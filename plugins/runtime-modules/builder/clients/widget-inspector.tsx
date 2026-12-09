"use client";

import { PHI_TEXT_SOURCE_PRESET, isPhiAuthoredTextField, readPhiTextSource } from "../../../../helpers/text-source";
import { useEffect } from "react";

import { PhiGeometryControl } from "../../../../components/controls/phi-geometry-control";
import type { PhiBackgroundControlProps } from "../../../../components/controls/phi-background-control";
import { PhiSurfaceControl } from "../../../../components/controls/phi-surface-control";
import { usePhiBaseLayoutOwnSlotController } from "../../../../components/layouts/phi-layout-slot-state";
import type { PhiBackgroundWidgetLabels } from "../../../../components/widgets/label-types/background";
import type { PhiBorderWidgetLabels } from "../../../../components/widgets/label-types/border";
import type { PhiSurface } from "../../../../types/surface";
import type { PhiInspectorSurfaceLabels } from "./inspector-surface-labels";
import { PhiViewportVisibilityControl } from "../../../../components/controls/phi-viewport-visibility-control";
import type { PhiGeometryWidgetLabels } from "../../../../components/widgets/label-types/geometry";
import type { PhiSignalsWidgetLabels } from "../../../../components/widgets/label-types/signals";
import type { PhiColorPickerLabels } from "../../../../components/widgets/label-types/color-picker";
import type { PhiIconPickerControlLabels } from "../../../../components/widgets/label-types/icon-picker";
import type { PhiDeveloperBuilderMode, PhiDeveloperBuilderNodeKind } from "../developer-workspace-types";
import type { PhiCmsContentWidgetNode } from "../../../../types/cms";
import type { PhiCmsGeometryWidgetConfig } from "../../../../components/widgets/config/geometry";
import type { PhiRenderableBlockBase } from "../../../../types";
import type { PhiRuntimeModuleDataProviderDescriptor } from "../../../../types/cms-plugins";
import type { PhiCalendarAdapterDescriptor } from "../../../../types/calendar";
import type { PhiVideoProviderDescriptor } from "../../../../types/video";
import type { PhiRecordFieldDescriptor } from "../../../../types/record-provider";
import { mergeRenderableBlockDefaults } from "../../../../helpers/renderable-block-serialization";
import type { PhiBuilderWidgetMeta } from "../../../../types/builder";
import {
  mergePhiBuilderConfigDefaults,
  resolvePhiBuilderPluginDefaultConfig,
  resolvePhiBuilderWidgetDraftConfig,
} from "../plugin-metas";
import {
  createPhiSignalAddress,
  type PhiSignalPluginMeta,
  type PhiSignalRoute,
} from "../../../../types/signals";
import {
  resolvePhiSignalEndpointCapabilities,
  resolvePhiWidgetSignalEndpoints,
} from "../../../../components/widgets/signals/signal-endpoints";
import { PhiInspectorSectionContent } from "./inspector-section-content";
import {
  PhiInspectorSignalSection,
} from "./inspector-signal-section";
import {
  buildPhiInspectorConfigPathPatch,
  isPhiInspectorConfigFieldVisible,
  PhiInspectorOwnAddressContext,
  readPhiInspectorConfigPathValue,
  renderPhiInspectorConfigField,
  renderPhiInspectorSwitchRow,
  resolvePhiInspectorDimensionValue,
  resolvePhiInspectorFieldLock,
  type PhiInspectorWidgetReferenceOption,
} from "./inspector-config-field";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import { hasPhiFlag } from "../../../../helpers/flags";
import { PHI_INSPECTOR_WIDGET_DEFAULT_LABELS, type PhiInspectorWidgetLabels } from "../../../../components/widgets/label-types/inspector";
import { isPhiInspectorTranslateSwitchShown, resolvePhiInspectorTranslateSwitchIndex } from "./inspector-translate-switch";

const PHI_GAP_SM = "var(--phi-padding-sm)";

type PhiDeveloperBuilderWidgetInspectorWidgetClientProps = {
  section?: string;
  builderMode?: PhiDeveloperBuilderMode;
  selectedStructureNodeKey?: string | null;
  selectedStructureNodeKind?: PhiDeveloperBuilderNodeKind | null;
  selectedStructureNodeTitle?: string | null;
  selectedStructureWidgetMeta?: PhiBuilderWidgetMeta | null;
  currentDraft?: PhiCmsContentWidgetNode | null;
  widgetReferenceOptions?: PhiInspectorWidgetReferenceOption[];
  signalRouteScope?: PhiSignalRoute["scope"];
  onConfigChange?: (next: Record<string, unknown>) => void;
  onGeometryChange?: (next: PhiCmsGeometryWidgetConfig) => void;
  /** The whole next Surface, or `null` once nothing is left in it. */
  onSurfaceChange?: (next: PhiSurface | null) => void;
  /** Sets the node's `NoTranslate` flag; offered for a Widget that translates its own text. */
  onTranslateChange?: (translate: boolean) => void;
  geometryLabels?: PhiGeometryWidgetLabels;
  surfaceLabels?: PhiInspectorSurfaceLabels;
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
  signalsLabels?: PhiSignalsWidgetLabels;
  colorPickerLabels?: PhiColorPickerLabels;
  iconPickerLabels?: PhiIconPickerControlLabels;
  /** The Inspector's own words in its field controls, from the `widget:inspector` label set. */
  fieldLabels?: PhiInspectorWidgetLabels["fields"];
  dataProviderDescriptors?: readonly PhiRuntimeModuleDataProviderDescriptor[];
  calendarAdapterDescriptors?: readonly PhiCalendarAdapterDescriptor[];
  videoProviderDescriptors?: readonly PhiVideoProviderDescriptor[];
  /** The declared fields of the record the edited Page is about; empty on a Page that is about none. */
  pageRecordFields?: readonly PhiRecordFieldDescriptor[];
};

export function PhiDeveloperBuilderWidgetInspectorWidgetClient({
  section,
  builderMode = "editor",
  selectedStructureNodeKey = null,
  selectedStructureNodeKind = null,
  selectedStructureNodeTitle = null,
  selectedStructureWidgetMeta = null,
  currentDraft = null,
  widgetReferenceOptions = [],
  signalRouteScope = "widget",
  onConfigChange,
  onGeometryChange,
  onSurfaceChange,
  onTranslateChange,
  geometryLabels,
  surfaceLabels,
  backgroundLabels,
  borderLabels,
  renderMediaPicker,
  signalsLabels,
  colorPickerLabels,
  iconPickerLabels,
  fieldLabels,
  dataProviderDescriptors = [],
  calendarAdapterDescriptors = [],
  videoProviderDescriptors = [],
  pageRecordFields = [],
}: PhiDeveloperBuilderWidgetInspectorWidgetClientProps) {
  const isPreviewMode = builderMode === "preview";
  const isTargetKind = selectedStructureNodeKind === "widget";
  const currentWidgetConfig = resolvePhiBuilderWidgetDraftConfig<PhiRenderableBlockBase>(
    selectedStructureWidgetMeta,
    currentDraft?.config as Record<string, unknown> | null | undefined,
  );
  const currentBlockConfig = mergeRenderableBlockDefaults(
    currentWidgetConfig as Partial<PhiRenderableBlockBase> | null | undefined,
  );
  const widgetDefaultConfigRecord = resolvePhiBuilderPluginDefaultConfig(selectedStructureWidgetMeta);
  const currentWidgetSettingsConfigRecord = mergePhiBuilderConfigDefaults(
    widgetDefaultConfigRecord,
    currentDraft?.config as Record<string, unknown> | null | undefined,
  );
  const runtimeSignals: PhiSignalPluginMeta | null | undefined =
    selectedStructureWidgetMeta?.runtimeSignals ?? null;
  const currentWidgetConfigRecord = currentWidgetConfig as Record<string, unknown>;
  const signalEndpoints = currentDraft
    ? resolvePhiWidgetSignalEndpoints({
        blockId: currentDraft.id,
        label: currentDraft.label ?? currentDraft.id,
        typeKey: selectedStructureWidgetMeta?.typeKey,
        config: currentWidgetConfigRecord,
        runtimeSignals,
        signalSubcontrols: selectedStructureWidgetMeta?.signalSubcontrols,
        surfacePolicy: selectedStructureWidgetMeta?.surface,
        routeScope: signalRouteScope,
      })
    : [];
  const signalCapabilities = resolvePhiSignalEndpointCapabilities(signalEndpoints);
  const settingsFields = (selectedStructureWidgetMeta?.fields ?? []).filter(
    (field) => isPhiInspectorConfigFieldVisible(field, currentWidgetSettingsConfigRecord),
  );
  /*
   * Only a Widget that asks for a Surface (`surface: "frame"` or `"own"`) gets the Surface section; for
   * the rest the panel hides itself, the way the Layout Settings panel does when there is nothing to set.
   * Nothing is decided before the Widget's metadata has arrived -- not known is not "none".
   */
  const surfaceSectionHidden = section === "surface" && isTargetKind
    && selectedStructureWidgetMeta != null && (selectedStructureWidgetMeta.surface ?? "none") === "none";
  const ownSlot = usePhiBaseLayoutOwnSlotController();
  useEffect(() => {
    if (!ownSlot || section !== "surface") return;
    if (surfaceSectionHidden) {
      if (ownSlot.state !== "hidden") ownSlot.hide();
      return;
    }
    if (ownSlot.state === "hidden") ownSlot.show();
  }, [ownSlot, section, surfaceSectionHidden]);
  const translateSwitchIndex = resolvePhiInspectorTranslateSwitchIndex(settingsFields);
  const renderSettingsField = (field: (typeof settingsFields)[number]) => {
    const lock = resolvePhiInspectorFieldLock(
      field,
      selectedStructureWidgetMeta?.fields ?? [],
      currentWidgetSettingsConfigRecord,
    );
    return renderPhiInspectorConfigField({
      field,
      value: lock ? lock.value : readPhiInspectorConfigPathValue(currentWidgetSettingsConfigRecord, field.key),
      defaultValue: readPhiInspectorConfigPathValue(widgetDefaultConfigRecord, field.key),
      config: currentWidgetSettingsConfigRecord,
      defaultConfig: widgetDefaultConfigRecord,
      disabled: isPreviewMode || lock != null,
      widgetReferenceOptions,
      backgroundLabels,
      borderLabels,
      renderMediaPicker,
      colorPickerLabels,
      iconPickerLabels,
      fieldLabels,
      dataProviderDescriptors,
      calendarAdapterDescriptors,
      videoProviderDescriptors,
      pageRecordFields,
      onChange: (next) => {
        const patch = buildPhiInspectorConfigPathPatch(currentWidgetSettingsConfigRecord, next);
        /*
         * An author writing into a Preset's text makes the Widget's words the Site's: from here on the
         * Site's store translates them, not the global one (`helpers/text-source.ts`).
         */
        if (
          readPhiTextSource(currentWidgetSettingsConfigRecord.textSource) === PHI_TEXT_SOURCE_PRESET
          && isPhiAuthoredTextField(field)
        ) {
          patch.textSource = undefined;
        }
        onConfigChange?.(patch);
      },
    });
  };
  const geometryValue: PhiCmsGeometryWidgetConfig = {
    sticky: false,
    offsetTop: 0,
    size: resolvePhiInspectorDimensionValue(currentBlockConfig.size ?? null) ?? undefined,
    minSize: resolvePhiInspectorDimensionValue(currentBlockConfig.minSize ?? null) ?? undefined,
    maxSize: resolvePhiInspectorDimensionValue(currentBlockConfig.maxSize ?? null) ?? undefined,
    zIndex: typeof currentBlockConfig.zIndex === "number" ? currentBlockConfig.zIndex : 0,
    viewportFlags: currentBlockConfig.viewportFlags,
  };
  return (
    <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
      {!isTargetKind || !currentDraft ? (
        <PhiTypographyControl type="secondary">Select a widget to edit its geometry.</PhiTypographyControl>
      ) : (
        <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
          <PhiInspectorSectionContent
            sectionKey={section ?? "settings"}
            sections={[
              {
                key: "settings",
                title: "Settings",
                children: selectedStructureWidgetMeta == null ? (
                  <PhiTypographyControl type="danger">
                    Widget metadata for {selectedStructureNodeKey ?? selectedStructureNodeTitle ?? "this widget"} is not available from the active Canvas modules.
                  </PhiTypographyControl>
                ) : settingsFields.length === 0 ? (
                  <PhiTypographyControl type="secondary">
                    This widget does not declare configurable settings.
                  </PhiTypographyControl>
                ) : (
                  // The Widget's own address, for a field that writes it itself (`ownAddress`).
                  <PhiInspectorOwnAddressContext.Provider value={createPhiSignalAddress("cms", currentDraft.id)}>
                    <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                      {/* Where the translate switch stands: `resolvePhiInspectorTranslateSwitchIndex`. */}
                      {settingsFields.slice(0, translateSwitchIndex).map(renderSettingsField)}
                      {isPhiInspectorTranslateSwitchShown(selectedStructureWidgetMeta, currentDraft?.config as Record<string, unknown> | null | undefined)
                        ? renderPhiInspectorSwitchRow({
                          key: "translate-text",
                          label: (fieldLabels ?? PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.fields).translateText,
                          checked: !hasPhiFlag(currentDraft?.flags ?? 0, PhiCmsFlags.NoTranslate),
                          disabled: isPreviewMode,
                          ...(onTranslateChange ? { onChange: onTranslateChange } : {}),
                        })
                        : null}
                      {settingsFields.slice(translateSwitchIndex).map(renderSettingsField)}
                    </div>
                  </PhiInspectorOwnAddressContext.Provider>
                ),
              },
              {
                key: "geometry",
                title: geometryLabels?.title ?? "Geometry",
                children: (
                  <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                    <PhiGeometryControl
                      mode="control"
                      disabled={isPreviewMode}
                      showSticky={false}
                      showOffsetTop={false}
                      showViewport={false}
                      value={geometryValue}
                      onChange={(geometry) => onGeometryChange?.(geometry)}
                      labels={geometryLabels}
                    />
                  </div>
                ),
              },
              {
                key: "viewport",
                title: geometryLabels?.fields.viewport ?? "Viewport",
                children: (
                  <PhiViewportVisibilityControl
                    disabled={isPreviewMode || !onGeometryChange}
                    value={geometryValue.viewportFlags}
                    labels={geometryLabels?.viewport}
                    onChange={(viewportFlags) =>
                      onGeometryChange?.({
                        ...geometryValue,
                        viewportFlags,
                      })
                    }
                  />
                ),
              },
              {
                key: "surface",
                title: surfaceLabels?.section ?? "Surface",
                children: (
                  <PhiSurfaceControl
                    disabled={isPreviewMode}
                    value={currentBlockConfig.surface ?? null}
                    onChange={(surface) => onSurfaceChange?.(surface)}
                    labels={surfaceLabels?.parts}
                    backgroundLabels={backgroundLabels}
                    borderLabels={borderLabels}
                    colorPickerLabels={colorPickerLabels}
                    renderMediaPicker={renderMediaPicker}
                  />
                ),
              },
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
