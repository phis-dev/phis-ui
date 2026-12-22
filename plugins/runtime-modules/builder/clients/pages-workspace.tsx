"use client";

import { useEffect } from "react";

import { PhiDeveloperBuilderCanvasWidgetClient } from "./canvas-widget";
import type { PhiDeveloperBuilderStructureCanvasProps } from "./structure-canvas";
import type { PhiBuilderPageDraftsMapByScope, PhiBuilderPageMeta } from "../page-presets.server";
import type { PhiBuilderPreviewRegionDraft } from "../preview-transport";
import { getPhiBuilderPageDraftKey } from "../region-keys";
import {
  mergePhiDeveloperDeletedPageDrafts,
  mergePhiDeveloperPageMetaDrafts,
  setPhiDeveloperBuilderPageControllerSettings,
  usePhiDeveloperBuilderStateValue,
} from "../developer-workspace-store";
import { isPhiBuilderConstructedRootPage } from "../offered-page-catalog";
import type { PhiDeveloperBuilderArea } from "../developer-workspace-types";
import type { PhiBuilderChromeWidgetLabels } from "../../../../components/widgets/label-types/builder-chrome";
import type { PhiRegionWidgetLabels } from "../../../../components/widgets/label-types/region";

export function PhiDeveloperBuilderPagesWorkspaceWidgetClient({
  pageDraftsByScope,
  pageMeta,
  pageMetaArea,
  pageMetaPageKey,
  serverPreviewRegions,
  previewRegionDrafts = null,
  regionLabels,
  pickerLabels,
  shellPageBandFrames,
}: {
  pageDraftsByScope?: PhiBuilderPageDraftsMapByScope;
  pageMeta?: PhiBuilderPageMeta;
  pageMetaArea: PhiDeveloperBuilderArea;
  pageMetaPageKey: string;
  serverPreviewRegions?: PhiDeveloperBuilderStructureCanvasProps["serverPreviewRegions"];
  previewRegionDrafts?: Record<string, PhiBuilderPreviewRegionDraft> | null;
  regionLabels?: PhiRegionWidgetLabels;
  pickerLabels?: PhiBuilderChromeWidgetLabels["canvas"]["picker"];
  shellPageBandFrames?: PhiDeveloperBuilderStructureCanvasProps["shellPageBandFrames"];
}) {
  /*
   * A root the Builder constructs starts empty, the way a Page somebody just created does: the seed the
   * server sends is whatever Preset currently answers `/`, and its settings are that other Page's.
   */
  const constructedRoot = usePhiDeveloperBuilderStateValue((state) =>
    isPhiBuilderConstructedRootPage(state, pageMetaArea, pageMetaPageKey));
  // Dropping a draft takes these away again, and the Page's answer may read the same as before.
  const metaDraftKey = getPhiBuilderPageDraftKey(pageMetaArea, "page_meta", pageMetaPageKey);
  const metaDraftMissing = usePhiDeveloperBuilderStateValue((state) => state.pageMetaDrafts[metaDraftKey] == null);
  const controllerSettingsMissing = usePhiDeveloperBuilderStateValue(
    (state) => state.pageControllerSettings[metaDraftKey] == null,
  );

  useEffect(() => {
    mergePhiDeveloperPageMetaDrafts(pageMetaArea, {
      [getPhiBuilderPageDraftKey(pageMetaArea, "page_meta", pageMetaPageKey)]: {
        title: pageMeta?.title ?? null,
        description: pageMeta?.description ?? null,
        index: pageMeta?.index ?? true,
        shareImage: pageMeta?.shareImage ?? null,
      },
    });
    mergePhiDeveloperDeletedPageDrafts(pageMetaArea, {
      [getPhiBuilderPageDraftKey(pageMetaArea, "page_delete", pageMetaPageKey)]: pageMeta?.isDeleted === true,
    });
  }, [
    metaDraftMissing,
    pageMeta?.description,
    pageMeta?.index,
    pageMeta?.isDeleted,
    pageMeta?.shareImage,
    pageMeta?.title,
    pageMetaArea,
    pageMetaPageKey,
  ]);

  /*
   * What the Page tells its Controllers, carried into its next save. A constructed root starts empty in
   * this as in its regions: the settings the seed carries are the other Page's.
   */
  useEffect(() => {
    if (!pageMeta) return;
    setPhiDeveloperBuilderPageControllerSettings(
      getPhiBuilderPageDraftKey(pageMetaArea, "page_meta", pageMetaPageKey),
      constructedRoot ? [] : pageMeta.controllerSettings,
    );
  }, [constructedRoot, controllerSettingsMissing, pageMeta, pageMetaArea, pageMetaPageKey]);

  return (
    <div style={{ minWidth: 0, width: "100%", minHeight: 0, flex: "1 1 auto" }}>
      <PhiDeveloperBuilderCanvasWidgetClient
        workspace="pages"
        pageDraftsByScope={pageDraftsByScope}
        serverPreviewRegions={serverPreviewRegions}
        previewRegionDrafts={previewRegionDrafts}
        targetArea={pageMetaArea}
        regionLabels={regionLabels}
        pickerLabels={pickerLabels}
        shellPageBandFrames={shellPageBandFrames}
      />
    </div>
  );
}
