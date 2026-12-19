"use client";

import type { PhiBackgroundControlProps } from "../../../../components/controls/phi-background-control";
import { PhiSurfaceControl } from "../../../../components/controls/phi-surface-control";
import type { PhiInspectorSurfaceLabels } from "./inspector-surface-labels";
import { PhiGeometryControl } from "../../../../components/controls/phi-geometry-control";
import { PhiViewportVisibilityControl } from "../../../../components/controls/phi-viewport-visibility-control";
import { PhiPaddingControl } from "../../../../components/controls/phi-padding-control";
import { PHI_GEOMETRY_WIDGET_DEFAULT_LABELS, type PhiGeometryWidgetLabels } from "../../../../components/widgets/label-types/geometry";
import { PHI_CMS_REGION_OFFSET_FROM_DEFAULT } from "../../../../helpers/region-offset-from";
import type { PhiBackgroundWidgetLabels } from "../../../../components/widgets/label-types/background";
import type { PhiBorderWidgetLabels } from "../../../../components/widgets/label-types/border";
import type { PhiColorPickerLabels } from "../../../../components/widgets/label-types/color-picker";
import type { PhiPaddingWidgetLabels } from "../../../../components/widgets/label-types/padding";
import { PhiInspectorSectionContent } from "./inspector-section-content";
import {
  getDefaultRegionDraft,
} from "../developer-region-drafts";
import type {
  PhiDeveloperBuilderMode,
  PhiDeveloperBuilderNodeKind,
  PhiDeveloperBuilderRegionDraft,
} from "../developer-workspace-types";
import {
  normalizePhiPaddingWidgetConfig,
  type PhiCmsPaddingWidgetConfig,
} from "../../../../types/cms-config";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import type { PhiInspectorRegionVisibilityLabels } from "../../../../components/widgets/label-types/inspector";
import { PHI_INSPECTOR_WIDGET_DEFAULT_LABELS } from "../../../../components/widgets/label-types/inspector";
import { PhiRegionVisibilityFields } from "./region-visibility-fields";
import { PhiRegionBandFrameFields } from "./region-band-frame-fields";
import type { PhiInspectorBandFrameLabels } from "../../../../components/widgets/label-types/inspector";
import type { PhiCmsPageBandFrame } from "../../../../types/cms-presets";
import { renderPhiInspectorConfigField } from "./inspector-config-field";
import { hasPhiConfigFlag, hasPhiFlag, readPhiFlags, withPhiConfigFlag } from "../../../../helpers/flags";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import { PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT, phiCmsRegionHasCollapseBar } from "../../../../helpers/region-collapse-bar-brand";
import { PHI_SPACING_SCALE_KEYS } from "../../../../components/widgets/config/spacing-options";
import { PHI_SPACING_SCALE_DEFAULT_LABELS } from "../../../../components/widgets/label-types/spacing-scale";
import { PHI_CMS_REGION_OFFSET_FROM_MODES, type PhiCmsRegionKey } from "../../../../types/cms-presets";
const PHI_GAP_SM = "var(--phi-padding-sm)";

const REGION_PADDING_KEYS = [
  "padding",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
] as const;

function patchRegionConfigPadding(
  regionConfig: Record<string, unknown> | null | undefined,
  padding: PhiCmsPaddingWidgetConfig | null,
) {
  const next = { ...(regionConfig ?? {}) };
  for (const key of REGION_PADDING_KEYS) {
    if (padding?.[key] == null) {
      delete next[key];
    } else {
      next[key] = padding[key];
    }
  }
  return next;
}

type PhiDeveloperBuilderRegionInspectorWidgetClientProps = {
  section?: string;
  builderMode?: PhiDeveloperBuilderMode;
  selectedStructureNodeKey?: string | null;
  selectedStructureNodeKind?: PhiDeveloperBuilderNodeKind | null;
  selectedRegionKey?: string | null;
  selectedRootRegionKey?: string | null;
  currentDraft?: PhiDeveloperBuilderRegionDraft | null;
  onDraftChange?: (patch: Partial<PhiDeveloperBuilderRegionDraft>) => void;
  geometryLabels?: PhiGeometryWidgetLabels;
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  colorPickerLabels?: PhiColorPickerLabels;
  paddingLabels?: PhiPaddingWidgetLabels;
  surfaceLabels?: PhiInspectorSurfaceLabels;
  visibilityLabels?: PhiInspectorRegionVisibilityLabels;
  bandFrameLabels?: PhiInspectorBandFrameLabels;
  /**
   * What the Area's Shell states for its Page bands (`pageBandFrame` of `header_main` and `footer_main`),
   * keyed by the band; the (i) of a Page's frame switch says it.
   */
  shellPageBandFrames?: Partial<Record<"header_bottom" | "footer_top", PhiCmsPageBandFrame>>;
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
};

export function PhiDeveloperBuilderRegionInspectorWidgetClient({
  section,
  builderMode = "editor",
  selectedStructureNodeKind = null,
  selectedRegionKey = null,
  currentDraft = null,
  onDraftChange,
  geometryLabels,
  backgroundLabels,
  borderLabels,
  colorPickerLabels,
  paddingLabels,
  surfaceLabels,
  visibilityLabels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.regionVisibility,
  bandFrameLabels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.bandFrame,
  shellPageBandFrames,
  renderMediaPicker,
}: PhiDeveloperBuilderRegionInspectorWidgetClientProps) {
  const isPreviewMode = builderMode === "preview";
  const effectiveDraft = currentDraft ?? (selectedRegionKey ? getDefaultRegionDraft(selectedRegionKey) : null);

  /*
   * Which edge the selected Region can stick to, if any. The Header bands and the Siders stick at the top;
   * `footer_bottom` sticks at the bottom (`phiCmsRegionFooterSticks`); every other Region ignores the flag,
   * so it is not offered there.
   */
  const stickyEdge: "top" | "bottom" | null = selectedRegionKey == null
    ? null
    : selectedRegionKey === "footer_bottom"
      ? "bottom"
      : selectedRegionKey.startsWith("header_") || selectedRegionKey.startsWith("sider_")
        ? "top"
        : null;

  function updateDraft(patch: Partial<PhiDeveloperBuilderRegionDraft>) {
    if (!selectedRegionKey || !effectiveDraft || !onDraftChange) {
      return;
    }

    onDraftChange(patch);
  }

  return (
    <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
      {!selectedRegionKey || !effectiveDraft || selectedStructureNodeKind !== "region" ? (
        <PhiTypographyControl type="secondary">Select a region to edit its shell properties.</PhiTypographyControl>
      ) : (
        <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
          <PhiInspectorSectionContent
            sectionKey={section ?? "geometry"}
            sections={[
              {
                key: "geometry",
                title: "Geometry",
                children: (
                  <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                    <PhiGeometryControl
                      mode="control"
                      disabled={isPreviewMode}
                      showViewport={false}
                      showProfiles={false}
                      showSticky={stickyEdge !== null}
                      showOffsetTop={stickyEdge === "top"}
                      value={effectiveDraft}
                      onChange={(geometry) => updateDraft(geometry)}
                      labels={geometryLabels}
                    />
                    {/* SHELL.md "`header_bottom` and `header_main`": only `header_bottom` reads where its offset counts from. */}
                    {selectedRegionKey === "header_bottom" ? renderPhiInspectorConfigField({
                      field: {
                        key: "offsetFrom",
                        type: "choice",
                        label: (geometryLabels ?? PHI_GEOMETRY_WIDGET_DEFAULT_LABELS).fields.offsetFrom,
                        options: PHI_CMS_REGION_OFFSET_FROM_MODES.map((value) => ({
                          value,
                          label: (geometryLabels ?? PHI_GEOMETRY_WIDGET_DEFAULT_LABELS).offsetFromOptions[value],
                        })),
                      },
                      value: effectiveDraft.regionConfig?.offsetFrom ?? PHI_CMS_REGION_OFFSET_FROM_DEFAULT,
                      defaultValue: PHI_CMS_REGION_OFFSET_FROM_DEFAULT,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange || !effectiveDraft.sticky,
                      onChange: (patch) => {
                        const next = { ...(effectiveDraft.regionConfig ?? {}) };
                        // Absent is `window`: a band that counts from the window's top stores nothing.
                        if (patch.offsetFrom == null || patch.offsetFrom === PHI_CMS_REGION_OFFSET_FROM_DEFAULT) {
                          delete next.offsetFrom;
                        } else {
                          next.offsetFrom = patch.offsetFrom;
                        }
                        updateDraft({ regionConfig: next });
                      },
                    }) : null}
                    {stickyEdge === "bottom" ? renderPhiInspectorConfigField({
                      field: { key: "offsetBottom", type: "length", label: geometryLabels?.fields.offsetBottom ?? "Offset bottom", min: 0 },
                      value: effectiveDraft.regionConfig?.offsetBottom,
                      defaultValue: undefined,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange || !effectiveDraft.sticky,
                      onChange: (patch) => {
                        const next = { ...(effectiveDraft.regionConfig ?? {}) };
                        if (patch.offsetBottom == null || patch.offsetBottom === 0) {
                          delete next.offsetBottom;
                        } else {
                          next.offsetBottom = patch.offsetBottom;
                        }
                        updateDraft({ regionConfig: next });
                      },
                    }) : null}
                    {/* SHELL.md "Brand in the Sider's collapse bar": a Sider folds to a bar only when it is Collapsible. */}
                    {selectedRegionKey === "sider_left" || selectedRegionKey === "sider_right" ? renderPhiInspectorConfigField({
                      field: { key: "collapsible", type: "boolean", label: visibilityLabels.siderCollapsible },
                      value: hasPhiConfigFlag(effectiveDraft.regionConfig, PhiCmsFlags.Collapsible),
                      defaultValue: false,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange,
                      onChange: (patch) => {
                        updateDraft({
                          regionConfig: withPhiConfigFlag(effectiveDraft.regionConfig, PhiCmsFlags.Collapsible, patch.collapsible === true),
                        });
                      },
                    }) : null}
                    {/* SHELL.md "Brand in the Sider's collapse bar": only a Collapsible Sider has a bar. */}
                    {phiCmsRegionHasCollapseBar(selectedRegionKey as PhiCmsRegionKey, effectiveDraft.regionConfig) ? renderPhiInspectorConfigField({
                      field: {
                        key: "collapseBarBrand",
                        type: "choice",
                        label: visibilityLabels.siderBrand,
                        description: visibilityLabels.siderBrandDescription,
                        options: [
                          { value: "none", label: visibilityLabels.siderBrandNone },
                          { value: "logo", label: visibilityLabels.siderBrandLogo },
                          { value: "wordmark", label: visibilityLabels.siderBrandWordmark },
                          { value: "lockup", label: visibilityLabels.siderBrandLockup },
                        ],
                      },
                      value: effectiveDraft.regionConfig?.collapseBarBrand ?? "none",
                      defaultValue: "none",
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange,
                      onChange: (patch) => {
                        const next = { ...(effectiveDraft.regionConfig ?? {}) };
                        // Absent is `none`: a Sider that shows nothing stores nothing.
                        if (patch.collapseBarBrand == null || patch.collapseBarBrand === "none") {
                          delete next.collapseBarBrand;
                        } else {
                          next.collapseBarBrand = patch.collapseBarBrand;
                        }
                        updateDraft({ regionConfig: next });
                      },
                    }) : null}
                    {/* The distance to the Brand: only where there is a Brand to put at it. */}
                    {phiCmsRegionHasCollapseBar(selectedRegionKey as PhiCmsRegionKey, effectiveDraft.regionConfig)
                      && (effectiveDraft.regionConfig?.collapseBarBrand ?? "none") !== "none" ? renderPhiInspectorConfigField({
                      field: {
                        key: "collapseBarBrandInset",
                        type: "choice",
                        label: visibilityLabels.siderBrandInset,
                        description: visibilityLabels.siderBrandInsetDescription,
                        options: PHI_SPACING_SCALE_KEYS.map((key) => ({
                          value: key,
                          label: (paddingLabels?.scaleSizes ?? PHI_SPACING_SCALE_DEFAULT_LABELS)[key],
                        })),
                      },
                      value: effectiveDraft.regionConfig?.collapseBarBrandInset ?? PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT,
                      defaultValue: PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange,
                      onChange: (patch) => {
                        const next = { ...(effectiveDraft.regionConfig ?? {}) };
                        // Absent is `base`: a Brand at the default distance stores nothing.
                        if (patch.collapseBarBrandInset == null || patch.collapseBarBrandInset === PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT) {
                          delete next.collapseBarBrandInset;
                        } else {
                          next.collapseBarBrandInset = patch.collapseBarBrandInset;
                        }
                        updateDraft({ regionConfig: next });
                      },
                    }) : null}
                    {selectedRegionKey === "content" ? renderPhiInspectorConfigField({
                      field: { key: "heroOverlap", type: "length", label: visibilityLabels.heroOverlap, min: 0 },
                      value: effectiveDraft.regionConfig?.heroOverlap,
                      defaultValue: undefined,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange,
                      onChange: (patch) => {
                        const next = { ...(effectiveDraft.regionConfig ?? {}) };
                        if (patch.heroOverlap == null || patch.heroOverlap === 0) {
                          delete next.heroOverlap;
                        } else {
                          next.heroOverlap = patch.heroOverlap;
                        }
                        updateDraft({ regionConfig: next });
                      },
                    }) : null}
                  </div>
                ),
              },
              {
                key: "viewport",
                title: geometryLabels?.fields.viewport ?? "Viewport",
                children: (
                  <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                    <PhiViewportVisibilityControl
                      disabled={isPreviewMode || !onDraftChange}
                      value={effectiveDraft.viewportFlags}
                      labels={geometryLabels?.viewport}
                      onChange={(viewportFlags) => updateDraft({ viewportFlags })}
                    />
                    {/* SHELL.md "The Sider on a phone": `sider_left` alone, the Area's navigation column. */}
                    {selectedRegionKey === "sider_left" ? renderPhiInspectorConfigField({
                      field: { key: "mobileDrawer", type: "boolean", label: visibilityLabels.siderMobileDrawer },
                      // On unless the Sider says it keeps its column (`MobileColumn`).
                      value: !hasPhiFlag(readPhiFlags(effectiveDraft.regionConfig?.flags), PhiCmsFlags.MobileColumn),
                      defaultValue: true,
                      config: effectiveDraft.regionConfig ?? {},
                      disabled: isPreviewMode || !onDraftChange,
                      onChange: (patch) => {
                        const flags = readPhiFlags(effectiveDraft.regionConfig?.flags);
                        updateDraft({
                          regionConfig: {
                            ...(effectiveDraft.regionConfig ?? {}),
                            flags: patch.mobileDrawer === false
                              ? flags | PhiCmsFlags.MobileColumn
                              : flags & ~PhiCmsFlags.MobileColumn,
                          },
                        });
                      },
                    }) : null}
                  </div>
                ),
              },
              {
                key: "visibility",
                title: PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.sections.visibility,
                children: (
                  <PhiRegionVisibilityFields
                    regionKey={selectedRegionKey}
                    regionConfig={effectiveDraft.regionConfig}
                    disabled={isPreviewMode || !onDraftChange}
                    labels={visibilityLabels}
                    onChange={(regionConfig) => updateDraft({ regionConfig })}
                  />
                ),
              },
              {
                key: "padding",
                title: paddingLabels?.title ?? "Padding",
                children: (
                  <PhiPaddingControl
                    mode="control"
                    disabled={isPreviewMode}
                    value={normalizePhiPaddingWidgetConfig(effectiveDraft.regionConfig)}
                    showGap={false}
                    onChange={(padding) => updateDraft({
                      regionConfig: patchRegionConfigPadding(effectiveDraft.regionConfig, padding),
                    })}
                    labels={paddingLabels}
                  />
                ),
              },
              {
                key: "surface",
                title: surfaceLabels?.section ?? "Surface",
                children: (
                  <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
                    <PhiSurfaceControl
                      disabled={isPreviewMode}
                      value={effectiveDraft.surface ?? null}
                      onChange={(surface) => updateDraft({ surface })}
                      labels={surfaceLabels?.parts}
                      backgroundLabels={backgroundLabels}
                      borderLabels={borderLabels}
                      colorPickerLabels={colorPickerLabels}
                      renderMediaPicker={renderMediaPicker}
                    />
                    {/* SHELL.md "The Shell's frame for a Page band": the Shell's default, or the Page's switch. */}
                    <PhiRegionBandFrameFields
                      regionKey={selectedRegionKey}
                      regionConfig={effectiveDraft.regionConfig}
                      regionSurface={effectiveDraft.surface ?? null}
                      rootSurface={effectiveDraft.rootNode?.config?.surface}
                      shellFrame={selectedRegionKey === "header_bottom" || selectedRegionKey === "footer_top"
                        ? shellPageBandFrames?.[selectedRegionKey]
                        : undefined}
                      disabled={isPreviewMode}
                      onChange={onDraftChange ? (regionConfig) => updateDraft({ regionConfig }) : undefined}
                      labels={bandFrameLabels}
                      paddingLabels={paddingLabels}
                      surfaceLabels={surfaceLabels}
                      backgroundLabels={backgroundLabels}
                      borderLabels={borderLabels}
                      colorPickerLabels={colorPickerLabels}
                      renderMediaPicker={renderMediaPicker}
                    />
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
