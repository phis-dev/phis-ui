import type { PhiBlockRuntime } from "../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../types/cms-plugins";
import { PHI_BUILDER_PREVIEW_SEARCH_PARAM, type PhiBuilderPreviewRegionDraft } from "./preview-transport";
import { loadPhiBuilderPreviewSnapshot } from "./preview-store";
import {
  buildPhiBuilderPagesDraftsByScope,
  buildPhiBuilderPageMetaForScope,
  resolvePhiBuilderCurrentPageScope,
  resolvePhiBuilderPageIsPresetAreaRoot,
  resolvePhiBuilderPagePresetRecord,
} from "./page-presets.server";
import {
  buildPhiBuilderPreviewRenderableTrees,
  buildPhiBuilderServerPreviewRegions,
} from "./render-root-node-preview.server";
import { preparePhiBuilderPreviewRuntime } from "./preview-runtime.server";
import type { PhiDeveloperBuilderArea } from "./developer-workspace-types";
import { PhiDeveloperBuilderPagesWorkspaceWidgetClient } from "./clients/pages-workspace";
import { resolvePhiPageRecordSampleBinding } from "../../../server-helpers/record-samples";
import {
  buildPhiBuilderRuntimeModuleIdsForArea,
  buildPhiBuilderStructureShellDraftsForArea,
} from "./area-shell-presets.server";
import { getPhiBuilderRegionDraftKey } from "./region-keys";
import { PhiCmsRegionType } from "../../../constants/phi-cms";
import { readPhiBuilderShellPageBandFrame } from "./page-band-frame-drafts";
import { resolvePhiBuilderCanvasRuntimeModuleSandbox } from "./runtime-module-sandbox.server";
import { PhiBuilderWorkspaceScopeBoundary } from "./clients/workspace-scope-boundary";
import { buildPhiBuilderModuleAuthoringCatalog } from "./module-authoring-catalog.server";
import { localizePhiBuilderModuleAuthoringCatalog } from "./plugin-meta-labels.server";
import { resolvePhiBuilderAuthoringPickerDataProviderKeysFromCatalog } from "./authoring-provider-keys";
import { PhiBuilderRuntimeModuleAuthoringBoundary } from "./clients/runtime-module-authoring-boundary";
import {
  PHI_BUILDER_RUNTIME_MODULES_SEARCH_PARAM,
  normalizePhiBuilderRuntimeModuleIdsSearchParam,
} from "../../../helpers/cms-scope-search-params";
import { getPhiBuilderChromeWidgetLabels } from "../../../components/widgets/label-sets/builder-chrome";
import { getPhiRegionWidgetLabels } from "../../../components/widgets/label-sets/region";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../components/widgets/label-sets/runtime-options";

export async function PhiDeveloperBuilderPagesWorkspaceWidget({
  runtime,
  registry,
}: {
  runtime: PhiBlockRuntime;
  registry: PhiCmsRuntimeRenderRegistry;
  disabled?: boolean;
}) {
  const snapshot = loadPhiBuilderPreviewSnapshot(
    runtime.request?.searchParams?.[PHI_BUILDER_PREVIEW_SEARCH_PARAM],
  );
  const pageDraftsByScopePromise = buildPhiBuilderPagesDraftsByScope(
    runtime,
    registry.runtimeModuleCatalog,
  );
  const currentScope = await resolvePhiBuilderCurrentPageScope(runtime, registry.runtimeModuleCatalog);
  const previewArea = (snapshot?.area ?? currentScope.area) as PhiDeveloperBuilderArea;
  const previewPageKey = snapshot?.pageKey ?? currentScope.pageKey;
  const pageMetaPromise = buildPhiBuilderPageMetaForScope(
    runtime,
    previewArea,
    previewPageKey,
    registry.runtimeModuleCatalog,
  );
  const moduleIdsPromise = buildPhiBuilderRuntimeModuleIdsForArea(
    runtime,
    previewArea,
    registry.runtimeModuleCatalog,
  );
  const labelsPromise = getPhiBuilderChromeWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const regionLabelsPromise = getPhiRegionWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const [pageDraftsByScope, pageMeta, moduleIds, chromeLabels, regionLabels] = await Promise.all([
    pageDraftsByScopePromise,
    pageMetaPromise,
    moduleIdsPromise,
    labelsPromise,
    regionLabelsPromise,
  ]);
  const requestedModuleIds = normalizePhiBuilderRuntimeModuleIdsSearchParam(
    runtime.request?.searchParams?.[PHI_BUILDER_RUNTIME_MODULES_SEARCH_PARAM],
  );
  const sandbox = await resolvePhiBuilderCanvasRuntimeModuleSandbox({
    catalog: registry.runtimeModuleCatalog,
    area: previewArea,
    moduleIds: snapshot?.runtimeModuleIds ?? requestedModuleIds ?? moduleIds,
    trees: buildPhiBuilderPreviewRenderableTrees(snapshot),
    viewer: runtime.viewer,
    serverCapabilities: registry.serverCapabilities,
  });
  const authoringCatalog = await localizePhiBuilderModuleAuthoringCatalog(
    runtime,
    buildPhiBuilderModuleAuthoringCatalog({
      catalog: registry.runtimeModuleCatalog,
      area: previewArea,
      activeModuleIds: sandbox.moduleSet.activeModuleIds,
      viewer: runtime.viewer,
    }),
  );
  /*
   * A template of a route about a record is previewed with the first sample its Provider offers; the
   * Editor canvas keeps showing each Widget's own content. A Provider with no samples leaves the Page
   * about no record, and the template previews with its Widgets' own content as well.
   */
  const pageRecord = await resolvePhiBuilderPagePresetRecord(
    runtime,
    previewArea,
    previewPageKey,
    registry.runtimeModuleCatalog,
  );
  /*
   * The Shell's main bands as the Builder reads them, for the frame they state around the Page's bands
   * in the Preview tab (SHELL.md "The Shell's frame for a Page band"). Only where there is a preview.
   */
  /*
   * The Area's root is drawn without the Shell, so its bands stand in no frame of the Shell's
   * (SHELL.md "Where the Shell is not drawn"); the Shell's drafts are then not read at all.
   */
  const isAreaRoot = await resolvePhiBuilderPageIsPresetAreaRoot(runtime, previewArea, previewPageKey, registry.runtimeModuleCatalog);
  const shellDrafts = isAreaRoot
    ? {}
    : await buildPhiBuilderStructureShellDraftsForArea(runtime, previewArea, registry.runtimeModuleCatalog);
  const shellRegionConfigs = {
    header_main: shellDrafts[getPhiBuilderRegionDraftKey(previewArea, "header_main")]?.regionConfig ?? null,
    footer_main: shellDrafts[getPhiBuilderRegionDraftKey(previewArea, "footer_main")]?.regionConfig ?? null,
  };
  const shellRegions = snapshot && !isAreaRoot
    ? [
      { regionType: PhiCmsRegionType.HeaderMain, config: shellRegionConfigs.header_main },
      { regionType: PhiCmsRegionType.Footer, config: shellRegionConfigs.footer_main },
    ]
    : null;
  // The same frames for the Editor canvas, which draws the Page's bands in them on the client.
  const shellPageBandFrames = {
    header_bottom: readPhiBuilderShellPageBandFrame("header_main", shellRegionConfigs.header_main),
    footer_top: readPhiBuilderShellPageBandFrame("footer_main", shellRegionConfigs.footer_main),
  };
  const sampleRecord = pageRecord
    ? await resolvePhiPageRecordSampleBinding({ registry: sandbox.registry, runtime, pageRecord })
    : null;
  const previewRuntime = {
    ...runtime,
    page: {
      ...(runtime.page ?? {}),
      path: runtime.page?.path ?? "",
      pageType: runtime.page?.pageType ?? 0,
      titleMsgId: runtime.page?.titleMsgId ?? null,
      descriptionMsgId: runtime.page?.descriptionMsgId ?? null,
      title: pageMeta.title ?? runtime.page?.title ?? null,
      description: pageMeta.description ?? runtime.page?.description ?? null,
      ...(sampleRecord ? { record: sampleRecord } : {}),
    },
  };

  return (
    <PhiBuilderRuntimeModuleAuthoringBoundary
      targetArea={previewArea}
      catalog={authoringCatalog}
      pickerDataProviderKeys={resolvePhiBuilderAuthoringPickerDataProviderKeysFromCatalog(
        registry.runtimeModuleCatalog,
      )}
    >
      <PhiBuilderWorkspaceScopeBoundary
        kind="pages"
        targetArea={previewArea}
        targetPageKey={previewPageKey}
      >
        <PhiDeveloperBuilderPagesWorkspaceWidgetClient
          pageDraftsByScope={pageDraftsByScope}
          pageMeta={pageMeta}
          pageMetaArea={previewArea}
          pageMetaPageKey={previewPageKey}
          serverPreviewRegions={buildPhiBuilderServerPreviewRegions({
            snapshot,
            shellRegions,
            prepareRuntime: () => preparePhiBuilderPreviewRuntime({
              runtime: previewRuntime,
              targetArea: previewArea,
              runtimeModuleCatalog: registry.runtimeModuleCatalog,
              activeModuleIds: sandbox.moduleSet.activeModuleIds,
            }),
            registry: sandbox.registry,
          })}
          previewRegionDrafts={(snapshot?.regionDrafts ?? null) as Record<string, PhiBuilderPreviewRegionDraft> | null}
          shellPageBandFrames={shellPageBandFrames}
          regionLabels={regionLabels}
          pickerLabels={chromeLabels.canvas.picker}
        />
      </PhiBuilderWorkspaceScopeBoundary>
    </PhiBuilderRuntimeModuleAuthoringBoundary>
  );
}
