import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiNoLabels, PhiServerBlockBaseProps } from "../../../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../../../types/cms-plugins";
import type { PhiCmsInstanceId } from "../../../../../types/cms-instance-id";
import { resolvePhiEntryWidgetRecord } from "../entry-widget-record.server";
import { buildPhiEntryViews } from "../entry-list/view.server";
import { normalizePhiEntryHeaderWidgetConfig, type PhiEntryHeaderWidgetConfig } from "./config";

export type PhiEntryHeaderWidgetProps = PhiServerBlockBaseProps<PhiNoLabels, PhiEntryHeaderWidgetConfig> & {
  /** Where the record binding is answered; absent outside a page render, where nothing is bound. */
  registry?: Pick<PhiCmsRuntimeRenderRegistry, "recordProviderLoadersByKey" | "recordDeclarationsByKey">;
  widgetId?: PhiCmsInstanceId | null;
};

/**
 * The opening of one published entry, read while the page is drawn (`CONTENT_ENTRIES.md`).
 *
 * Through its record binding (`types/record-provider.ts`), like the body beside it: one Provider and the
 * same parameters are answered once per request, so the two cost Core one read between them. Only the
 * meta is prepared: the body is not parsed for a header.
 */
export async function PhiEntryHeaderWidget({ config, runtime, registry, widgetId }: PhiEntryHeaderWidgetProps) {
  const settings = normalizePhiEntryHeaderWidgetConfig(config);
  const resolved = await resolvePhiEntryWidgetRecord({
    config,
    runtime,
    registry,
    binding: settings.entry,
    widgetType: PhiCmsWidgetType.EntryHeader,
    widgetId,
  });
  if (resolved.fallback) return resolved.fallback;

  const [view] = await buildPhiEntryViews({
    kind: resolved.record.kind,
    entries: [resolved.record.entry],
    runtime,
    parts: settings.show,
    body: "none",
  });

  /*
   * On the entry's detail Page its title is the Page's (`content-entry-public-page-trees.ts`), and the page
   * frame's `h1` already says it; a header a Site places on a Page of its own stands under that Page's
   * title instead. Told apart by the words, which is what a reader would hear twice.
   */
  const pageTitle = view.title.trim() !== "" && view.title.trim() === runtime.page?.title?.trim();

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiCmsWidgetType.EntryHeader}
      componentProps={{ entry: view, parts: settings.show, pageTitle, align: settings.align }}
    />
  );
}
