import "server-only";

import { cookies } from "next/headers";

import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { PhiCmsLayoutRenderer } from "../../../../components/cms/phi-cms-layout-renderer";
import { getPhiMediaWidgetLabels } from "../../../../components/media/label-sets/media";
import { getPhiAuthoringToolsLabels } from "../../../../components/widgets/label-sets/authoring-tools";
import { getPhiReleaseLabels } from "../../../../components/widgets/label-sets/release";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { PHI_CMS_AREA_KEYS } from "../../../../constants/cms-areas";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import { readPhiCmsContentBindingsByWidgetType } from "../../../../server-helpers/cms-bound-content";
import { canPhiViewerAccess, PHI_VIEWER_ACCESS_PUBLISHING } from "../../../../types/access";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../../types/cms-plugins";
import type { PhiCmsAreaKey } from "../../../../constants/cms-areas";
import { resolvePhiRuntimeModuleSet, resolvePhiRuntimeRenderRegistry } from "../../resolver";
import {
  PHI_EDITOR_PAGES_AREA_PARAM,
  PHI_EDITOR_PAGES_PAGE_PARAM,
  PHI_EDITOR_PAGES_SHELL_VALUE,
} from "../ids";
import { getPhiEditorPagesLabels } from "../trees/editor-pages-label-set";
import {
  buildPhiEditorCanvasRegistry,
  listPhiEditorOffCanvasIds,
  PHI_EDITOR_SHELL_REGION_TYPES,
  toPhiEditorCanvasTree,
  toPhiEditorLiveDemandTree,
} from "./canvas.server";
import { PhiEditorPagesWorkspaceClient } from "./client";
import {
  buildPhiEditorPageTexts,
  listPhiEditorBoundWidgets,
  readPhiEditorCanvasModuleIds,
  readPhiEditorContents,
  readPhiEditorPageEntries,
  readPhiEditorPageSource,
  readPhiEditorTargetArea,
  resolvePhiEditorPageValue,
  toPhiEditorTargetRuntime,
  type PhiEditorPageSource,
} from "./source.server";

/** The Areas whose Pages have texts to edit; the Builder's own are its tools. */
const PHI_EDITOR_PAGES_AREAS = PHI_CMS_AREA_KEYS.filter((area) => area !== "builder");

export async function PhiEditorPagesWorkspaceWidget({
  runtime,
  registry,
}: {
  runtime: PhiBlockRuntime;
  registry: PhiCmsRuntimeRenderRegistry;
}) {
  try {
    return await renderWorkspace(runtime, registry);
  } catch (error) {
    // The reads below refuse in words; an async Widget that threw would take the whole Page with it.
    return <PhiAlertControl level="error" title={error instanceof Error ? error.message : String(error)} />;
  }
}

async function renderWorkspace(runtime: PhiBlockRuntime, registry: PhiCmsRuntimeRenderRegistry) {
  const searchParams = runtime.request?.searchParams ?? {};
  const requestedArea = searchParams[PHI_EDITOR_PAGES_AREA_PARAM];
  const area: PhiCmsAreaKey = PHI_EDITOR_PAGES_AREAS.find((key) => key === requestedArea) ?? "public";
  const sourceLocale = runtime.site.sourceLocale;
  const read = {
    ...readPhiServerApiCredentials(),
    siteKey: runtime.site.key,
    // The Editor shows the source language, in the canvas and in the fields.
    locale: sourceLocale,
    cookieHeader: (await cookies()).toString(),
  };
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, releaseLabels, toolsLabels, mediaLabels, target] = await Promise.all([
    getPhiEditorPagesLabels(translator),
    getPhiReleaseLabels(translator),
    getPhiAuthoringToolsLabels(translator),
    getPhiMediaWidgetLabels(translator),
    readPhiEditorTargetArea(read, area, registry.runtimeModuleCatalog, registry.serverCapabilities),
  ]);
  const pages = await readPhiEditorPageEntries(read, target);
  const pageValue = resolvePhiEditorPageValue(searchParams[PHI_EDITOR_PAGES_PAGE_PARAM] ?? null, pages);
  // A Page the list does not hold is said to be missing; no other Page is opened in its place.
  let source: PhiEditorPageSource | null = null;
  let sourceError: string | null = null;
  try {
    source = pageValue === null ? null : await readPhiEditorPageSource(read, target, runtime, pageValue, pages);
  } catch (error) {
    // Said beside the picker, so another Page can still be opened; never an empty Page.
    sourceError = error instanceof Error ? error.message : String(error);
  }
  const shell = pageValue === PHI_EDITOR_PAGES_SHELL_VALUE;

  const bindings = readPhiCmsContentBindingsByWidgetType(registry.runtimeModuleCatalog);
  const bound = source?.tree ? listPhiEditorBoundWidgets(source.tree, bindings) : [];
  const states = await readPhiEditorContents(read, bound.map(({ widget }) => widget.id));
  const texts = buildPhiEditorPageTexts(bound, states);

  let canvas = null;
  let offCanvasIds: string[] = [];
  if (source?.tree) {
    const tree = toPhiEditorCanvasTree(source.tree);
    const targetRuntime = toPhiEditorTargetRuntime(runtime, area, source.path);
    const moduleSet = await resolvePhiRuntimeModuleSet({
      catalog: registry.runtimeModuleCatalog,
      // The catalog is the Editor Area's, so the set is resolved as that Area's.
      area: "editor",
      moduleIds: await readPhiEditorCanvasModuleIds(
        read,
        area,
        [...registry.runtimeModuleCatalog.values()].map((entry) => entry.definition),
      ),
      serverCapabilities: registry.serverCapabilities,
    });
    const resolved = await resolvePhiRuntimeRenderRegistry({
      catalog: registry.runtimeModuleCatalog,
      moduleSet,
      trees: [tree, toPhiEditorLiveDemandTree(source.tree)],
      serverCapabilities: registry.serverCapabilities,
    });
    const regionTypes = shell
      ? PHI_EDITOR_SHELL_REGION_TYPES
      : tree.regions.map((region) => region.regionType);
    offCanvasIds = listPhiEditorOffCanvasIds(tree, regionTypes, texts.map((text) => text.instanceId));
    canvas = (
      <PhiCmsLayoutRenderer
        tree={tree}
        runtime={targetRuntime}
        regionTypes={[...regionTypes]}
        registry={buildPhiEditorCanvasRegistry(tree, resolved, labels.placeholder)}
      />
    );
  }

  const selected = pages.find((page) => page.value === pageValue);
  // What the Module wrote and the Site's source language differ: say which language is asked for.
  const shippedLocale = source?.shippedModuleId
    ? target.catalog.sourceLocaleByModuleId.get(source.shippedModuleId)
    : undefined;
  const languageName = (locale: string) =>
    new Intl.DisplayNames([runtime.locale.current], { type: "language" }).of(locale) ?? locale;
  const shippedNotes = source?.shippedModuleId && texts.length > 0
    ? [
        shell ? labels.shippedShell : labels.shippedPage,
        ...(shippedLocale && new Intl.Locale(shippedLocale).language !== new Intl.Locale(sourceLocale).language
          ? [labels.shippedLanguage
              .replace("%1", languageName(shippedLocale))
              .replace("%2", languageName(sourceLocale))]
          : []),
      ]
    : [];
  return (
    <PhiEditorPagesWorkspaceClient
      key={`${area}:${pageValue ?? ""}`}
      labels={labels}
      releaseLabels={releaseLabels}
      toolsLabels={toolsLabels}
      mediaLabels={mediaLabels}
      area={area}
      areaOptions={PHI_EDITOR_PAGES_AREAS.map((key) => ({ value: key, label: labels.areas[key] ?? key }))}
      pageValue={pageValue}
      pageOptions={[
        { value: PHI_EDITOR_PAGES_SHELL_VALUE, label: labels.shell },
        ...pages.map((page) => ({
          value: page.value,
          label: page.shipped
            ? labels.shippedOption.replace("%1", page.address)
            : page.published ? page.address : labels.notPublishedOption.replace("%1", page.address),
        })),
      ]}
      texts={texts}
      place={source?.place ?? { scope: "area" }}
      notPublished={selected != null && !selected.published}
      shippedNotes={shippedNotes}
      sourceError={sourceError}
      publishes={canPhiViewerAccess(runtime.viewer, PHI_VIEWER_ACCESS_PUBLISHING)}
      // The library the image picker reads, as the Modules declare it for authoring surfaces.
      pickerProviderKeys={[...registry.runtimeModuleCatalog.values()]
        .flatMap((entry) => entry.definition.dataProviders ?? [])
        .filter((descriptor) => descriptor.availableToAuthoringChrome)
        .map((descriptor) => descriptor.key)}
      canvas={canvas}
      offCanvasIds={offCanvasIds}
    />
  );
}
