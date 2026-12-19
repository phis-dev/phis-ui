"use client";

import { useCallback, useMemo } from "react";

import { PhiStructureRegionLayout } from "../../../../components/layouts/phi-structure-region-layout";
import { hasPhiConfigFlag } from "../../../../helpers/flags";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import type { PhiDeveloperBuilderStructureCanvasProps } from "./structure-canvas";
import {
  usePhiDeveloperBuilderStateValue,
  usePhiDeveloperRegionDraft,
  usePhiDeveloperRegionDraftsValue,
} from "../developer-workspace-store";
import { usePhiBuilderRegionDraftHydration } from "./use-region-draft-hydration";
import type {
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderRegionDraft,
} from "../developer-workspace-types";
import type { PhiBuilderPageDraftsMapByScope } from "../page-presets.server";
import type { PhiBuilderPreviewRegionDraft } from "../preview-transport";
import type { PhiShellRegionTheme } from "../../../../helpers/shell-region-style";
import {
  getPhiBuilderRegionDraftKey,
  PHI_BUILDER_SHELL_REGION_KEYS,
} from "../region-keys";
import { usePhiBuilderModuleMetas } from "../plugin-meta-store";
import { buildPhiStructureRegionPickItems } from "../structure-region-pick-items";
import { PhiStructureDndProvider } from "../structure-dnd";
import {
  PHI_BUILDER_CHROME_WIDGET_DEFAULT_LABELS,
  type PhiBuilderChromeWidgetLabels,
} from "../../../../components/widgets/label-types/builder-chrome";
import {
  PHI_REGION_WIDGET_DEFAULT_LABELS,
  type PhiRegionWidgetLabels,
} from "../../../../components/widgets/label-types/region";
import { PhiStructureRegionScaffold } from "../widgets/structure-region/built-in";
import { readPhiBuilderShellPageBandFrame } from "../page-band-frame-drafts";

export function PhiDeveloperBuilderShellsWorkspaceWidgetClient({
  serverPreviewRegions,
  structureShellDrafts,
  pageDraftsByScope: _pageDraftsByScope,
  previewRegionDrafts = null,
  shellTheme: _shellTheme,
  disabled: _disabled = false,
  targetArea,
  regionLabels = PHI_REGION_WIDGET_DEFAULT_LABELS,
  pickerLabels = PHI_BUILDER_CHROME_WIDGET_DEFAULT_LABELS.canvas.picker,
}: {
  serverPreviewRegions?: PhiDeveloperBuilderStructureCanvasProps["serverPreviewRegions"];
  structureShellDrafts?: Record<string, PhiDeveloperBuilderRegionDraft>;
  pageDraftsByScope?: PhiBuilderPageDraftsMapByScope;
  previewRegionDrafts?: Record<string, PhiBuilderPreviewRegionDraft> | null;
  shellTheme?: PhiShellRegionTheme;
  disabled?: boolean;
  targetArea: PhiDeveloperBuilderArea;
  regionLabels?: PhiRegionWidgetLabels;
  pickerLabels?: PhiBuilderChromeWidgetLabels["canvas"]["picker"];
}) {
  void _pageDraftsByScope;
  void _shellTheme;
  void _disabled;
  const area = usePhiDeveloperBuilderStateValue((state) => state.area);
  const pageKey = usePhiDeveloperBuilderStateValue((state) => state.pageKey);
  const builderMode = usePhiDeveloperBuilderStateValue((state) => state.builderMode);
  const builderModuleMetas = usePhiBuilderModuleMetas(targetArea);
  const pickItems = useMemo(
    () => buildPhiStructureRegionPickItems(builderModuleMetas.plugins),
    [builderModuleMetas.plugins],
  );
  const shellDraftKeys = useMemo(
    () => PHI_BUILDER_SHELL_REGION_KEYS.map((regionKey) => getPhiBuilderRegionDraftKey(area, regionKey, pageKey)),
    [area, pageKey],
  );
  usePhiBuilderRegionDraftHydration({
    draftKeys: shellDraftKeys,
    serverDrafts: structureShellDrafts,
    builderMode,
    previewRegionDrafts,
  });

  /*
   * What the left Sider is doing, read the same way the controller reads it.
   *
   * The canvas said "Sider full height" under the Sider whichever way the switch stood, so half the time
   * it named the state the Sider was not in. It is the switch's caption, not a description -- and the
   * switch is right there beside it, saying the same words while meaning the choice rather than the
   * state.
   */
  const siderLeftDraftKey = getPhiBuilderRegionDraftKey(area, "sider_left", pageKey);
  const siderLeftDraft = usePhiDeveloperRegionDraftsValue(useCallback(
    (drafts: Record<string, PhiDeveloperBuilderRegionDraft>) => drafts[siderLeftDraftKey] ?? null,
    [siderLeftDraftKey],
  ));
  /*
   * Whose shell this is: the base Module's, or the one an active Module brings in its place. Named under
   * the top Region, because editing it stores a structure for exactly that shell.
   */
  const shellOwnerModuleId = usePhiDeveloperBuilderStateValue((state) => state.areaPresetSourcesByArea[area]?.ownerModuleId ?? null);
  const shellOwnerTitle = usePhiDeveloperBuilderStateValue((state) => shellOwnerModuleId
    ? state.runtimeModuleDefinitions.find((definition) => definition.moduleId === shellOwnerModuleId)?.title ?? shellOwnerModuleId
    : null);
  const shellOwnerSubtitle = shellOwnerTitle
    ? regionLabels.structure.surface.shellOwner.replace("%1", shellOwnerTitle)
    : null;
  /*
   * The frames the Shell states for the Page bands (SHELL.md "The Shell's frame for a Page band"), drawn
   * as empty cards in the page placeholder, from the drafts as the author edits them.
   */
  const headerMainDraftKey = getPhiBuilderRegionDraftKey(area, "header_main", pageKey);
  const footerMainDraftKey = getPhiBuilderRegionDraftKey(area, "footer_main", pageKey);
  const headerMainConfig = (usePhiDeveloperRegionDraft(headerMainDraftKey) ?? structureShellDrafts?.[headerMainDraftKey])?.regionConfig;
  const footerMainConfig = (usePhiDeveloperRegionDraft(footerMainDraftKey) ?? structureShellDrafts?.[footerMainDraftKey])?.regionConfig;
  const pageBandFrames = useMemo(() => ({
    headerBottom: readPhiBuilderShellPageBandFrame("header_main", headerMainConfig),
    footerTop: readPhiBuilderShellPageBandFrame("footer_main", footerMainConfig),
  }), [footerMainConfig, headerMainConfig]);
  const siderLeftFullHeight = hasPhiConfigFlag(
    (siderLeftDraft ?? structureShellDrafts?.[siderLeftDraftKey])?.regionConfig,
    PhiCmsFlags.FullHeight,
  );

  const renderStructureRegion = (
    regionKey: "header_top" | "header_main" | "sider_left" | "footer_main" | "footer_bottom",
    title: string,
    subtitle?: string | null,
  ) => {
    const fallbackDraft = structureShellDrafts?.[getPhiBuilderRegionDraftKey(area, regionKey, pageKey)] ?? null;

    return (
      <PhiStructureRegionScaffold
        key={regionKey}
        config={{
          slotKind: "structure",
          regionKey,
          title,
          subtitle: subtitle ?? null,
          allowSelect: true,
          allowInsert: true,
          pickItems: [...pickItems],
          fallbackMinHeight: regionKey === "footer_main" || regionKey === "footer_bottom" ? 0 : undefined,
        }}
        structureDraftsByArea={{
          [area]: fallbackDraft,
        }}
        serverPreview={serverPreviewRegions?.[regionKey] ?? null}
        pickerLabels={pickerLabels}
        containerClassName="phi-builder-workspace-region-scaffold"
      />
    );
  };

  return (
    <PhiStructureDndProvider>
      <div style={{ minWidth: 0, width: "100%", minHeight: 0, flex: "1 1 auto" }}>
        <PhiStructureRegionLayout
        labels={regionLabels}
        pageBandFrames={pageBandFrames}
        headerTop={renderStructureRegion("header_top", regionLabels.regions.headerTop.title, shellOwnerSubtitle)}
        headerMain={renderStructureRegion("header_main", regionLabels.regions.headerMain.title)}
        siderLeft={renderStructureRegion(
          "sider_left",
          regionLabels.regions.siderLeft.title,
          siderLeftFullHeight
            ? regionLabels.structure.surface.siderSpansShell
            : regionLabels.structure.surface.siderBesideContent,
        )}
        footerMain={renderStructureRegion("footer_main", regionLabels.regions.footerMain.title)}
        footerBottom={renderStructureRegion("footer_bottom", regionLabels.regions.footerBottom.title)}
        style={{
          minWidth: 0,
          width: "100%",
          minHeight: 0,
          height: "100%",
          padding: 0,
          background: "var(--phi-color-fill-secondary)",
        }}
        />
      </div>
    </PhiStructureDndProvider>
  );
}
