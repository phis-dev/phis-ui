import { buildPhiWidgetLabelTranslatorOptions } from "../../../components/widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../types/cms-plugins";
import type { PhiSignalRouteSet } from "../../../types/signals";
import { getPhiBorderWidgetLabels } from "../../../components/widgets/label-sets/border";
import { getPhiBackgroundWidgetLabels } from "../../../components/widgets/label-sets/background";
import { getPhiPaddingWidgetLabels } from "../../../components/widgets/label-sets/padding";
import { getPhiGeometryWidgetLabels } from "../../../components/widgets/label-sets/geometry";
import { getPhiSignalsWidgetLabels } from "../../../components/widgets/label-sets/signals";
import { getPhiInspectorWidgetLabels } from "../../../components/widgets/label-sets/inspector";
import { resolvePhiInspectorSurfaceLabels } from "./clients/inspector-surface-labels";
import { getPhiColorPickerLabels } from "../../../components/widgets/label-sets/color-picker";
import { getPhiIconPickerLabels } from "../../../components/widgets/label-sets/icon-picker";
import { getPhiMediaWidgetLabels } from "../../../components/media/label-sets/media";
import { PhiMediaPickerLabelsProvider } from "../../../components/media/phi-media-picker-labels";
import {
  PhiBuilderLayoutInspectorSectionWidgetClient,
  PhiBuilderRegionInspectorSectionWidgetClient,
  PhiBuilderWidgetInspectorSectionWidgetClient,
} from "./clients/inspector-section-widget";
import {
  buildPhiBuilderRuntimeModuleIdsForArea,
  buildPhiBuilderStructureShellDraftsForArea,
} from "./area-shell-presets.server";
import { getPhiBuilderRegionDraftKey } from "./region-keys";
import { PHI_CMS_PAGE_BAND_FRAME_HOSTS, readPhiCmsRegionPageBandFrame } from "../../../helpers/region-band-frame";
import type { PhiCmsPageBandFrame } from "../../../types/cms-presets";
import { resolvePhiBuilderAreaAsCmsArea } from "../../../constants/cms-areas";
import {
  PHI_BUILDER_AREA_SEARCH_PARAM,
  normalizePhiBuilderAreaSearchParam,
} from "../../../helpers/cms-scope-search-params";
import {
  resolvePhiRuntimeModuleAuthoringDataProviderDescriptors,
  resolvePhiRuntimeModuleSet,
} from "../../../plugins/runtime-modules/resolver";
import { PhiRuntimeModuleAuthoringDataProviderHost } from "../../../components/runtime/runtime-module-authoring-host";
import { PhiRuntimeModuleDataProviderClientHost } from "../../../components/runtime/runtime-module-data-provider-client-manifest";
import { resolvePhiBuilderAuthoringPickerDataProviderKeysFromCatalog } from "./authoring-provider-keys";

export type PhiBuilderInspectorSectionWidgetProps = {
  runtime: PhiBlockRuntime;
  registry: PhiCmsRuntimeRenderRegistry;
  view: "region" | "layout" | "widget";
  section?: string;
  signalRoutes?: PhiSignalRouteSet;
};

export async function PhiBuilderInspectorSectionWidget({
  runtime,
  registry,
  view,
  section,
  signalRoutes,
}: PhiBuilderInspectorSectionWidgetProps) {
  const area =
    normalizePhiBuilderAreaSearchParam(
      runtime.request?.searchParams?.[PHI_BUILDER_AREA_SEARCH_PARAM],
    ) ?? "public";
  const moduleIds = await buildPhiBuilderRuntimeModuleIdsForArea(
    runtime,
    area,
    registry.runtimeModuleCatalog,
  );
  const moduleSet = await resolvePhiRuntimeModuleSet({
    catalog: registry.runtimeModuleCatalog,
    area: resolvePhiBuilderAreaAsCmsArea(area),
    moduleIds,
    serverCapabilities: registry.serverCapabilities,
  });
  const builderModuleSet = await resolvePhiRuntimeModuleSet({
    catalog: registry.runtimeModuleCatalog,
    area: "builder",
    serverCapabilities: registry.serverCapabilities,
  });
  const targetDataProviderDescriptors =
    resolvePhiRuntimeModuleAuthoringDataProviderDescriptors({ moduleSet });
  const builderDataProviderDescriptors =
    resolvePhiRuntimeModuleAuthoringDataProviderDescriptors({ moduleSet: builderModuleSet });
  const authoringDataProviderKeys = [
    ...new Set([
      ...builderDataProviderDescriptors.map((descriptor) => descriptor.key),
      ...targetDataProviderDescriptors.map((descriptor) => descriptor.key),
    ]),
  ];
  const [
    backgroundLabels,
    borderLabels,
    paddingLabels,
    geometryLabels,
    signalsLabels,
    colorPickerLabels,
    iconPickerLabels,
    inspectorLabels,
    mediaPickerLabels,
  ] = await Promise.all([
    getPhiBackgroundWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiBorderWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiPaddingWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiGeometryWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiSignalsWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiColorPickerLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiIconPickerLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiInspectorWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getPhiMediaWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
  ]);
  const surfaceLabels = resolvePhiInspectorSurfaceLabels(inspectorLabels);
  /*
   * What the Area's Shell states for its Page bands, as the Builder reads the Shell (its draft, then what
   * is published, then the installed preset), for the (i) beside a Page's frame switch. Only the Region
   * view asks; a frame that cannot be read is said in the Region's place on the canvas, not here.
   */
  const shellPageBandFrames: Partial<Record<"header_bottom" | "footer_top", PhiCmsPageBandFrame>> = {};
  if (view === "region") {
    const shellDrafts = await buildPhiBuilderStructureShellDraftsForArea(runtime, area, registry.runtimeModuleCatalog);
    for (const [band, host] of Object.entries(PHI_CMS_PAGE_BAND_FRAME_HOSTS) as Array<[keyof typeof PHI_CMS_PAGE_BAND_FRAME_HOSTS, typeof PHI_CMS_PAGE_BAND_FRAME_HOSTS[keyof typeof PHI_CMS_PAGE_BAND_FRAME_HOSTS]]>) {
      try {
        const frame = readPhiCmsRegionPageBandFrame(host, shellDrafts[getPhiBuilderRegionDraftKey(area, host)]?.regionConfig);
        if (frame) shellPageBandFrames[band] = frame;
      } catch {
        // Said where the Shell's Region is drawn; the switch then reads as if the Shell stated none.
      }
    }
  }

  return (
    // The pickers the Inspector's image and background fields open say their words in the reader's language.
    <PhiMediaPickerLabelsProvider labels={mediaPickerLabels}>
      <PhiRuntimeModuleAuthoringDataProviderHost
        providerKeys={authoringDataProviderKeys}
      >
        <PhiRuntimeModuleDataProviderClientHost
          providerKeys={resolvePhiBuilderAuthoringPickerDataProviderKeysFromCatalog(
            registry.runtimeModuleCatalog,
          )}
          mode="live"
        >
          {view === "region" ? (
            <PhiBuilderRegionInspectorSectionWidgetClient
              section={section}
              signalRoutes={signalRoutes}
              geometryLabels={geometryLabels}
              backgroundLabels={backgroundLabels}
              borderLabels={borderLabels}
              paddingLabels={paddingLabels}
              surfaceLabels={surfaceLabels}
              visibilityLabels={inspectorLabels.regionVisibility}
              bandFrameLabels={inspectorLabels.bandFrame}
              shellPageBandFrames={shellPageBandFrames}
              colorPickerLabels={colorPickerLabels}
            />
          ) : view === "layout" ? (
            <PhiBuilderLayoutInspectorSectionWidgetClient
              section={section}
              signalRoutes={signalRoutes}
              signalsLabels={signalsLabels}
              backgroundLabels={backgroundLabels}
              borderLabels={borderLabels}
              paddingLabels={paddingLabels}
              surfaceLabels={surfaceLabels}
              gridLabels={inspectorLabels.grid}
              colorPickerLabels={colorPickerLabels}
              iconPickerLabels={iconPickerLabels}
              fieldLabels={inspectorLabels.fields}
            />
          ) : (
            <PhiBuilderWidgetInspectorSectionWidgetClient
              section={section}
              signalRoutes={signalRoutes}
              geometryLabels={geometryLabels}
              surfaceLabels={surfaceLabels}
              backgroundLabels={backgroundLabels}
              borderLabels={borderLabels}
              signalsLabels={signalsLabels}
              colorPickerLabels={colorPickerLabels}
              iconPickerLabels={iconPickerLabels}
              fieldLabels={inspectorLabels.fields}
            />
          )}
        </PhiRuntimeModuleDataProviderClientHost>
      </PhiRuntimeModuleAuthoringDataProviderHost>
    </PhiMediaPickerLabelsProvider>
  );
}
