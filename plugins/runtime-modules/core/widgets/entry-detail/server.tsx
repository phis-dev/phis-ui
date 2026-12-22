import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiNoLabels, PhiServerBlockBaseProps } from "../../../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../../../types/cms-plugins";
import type { PhiCmsInstanceId } from "../../../../../types/cms-instance-id";
import { resolvePhiEntryWidgetRecord } from "../entry-widget-record.server";
import { buildPhiEntryViews } from "../entry-list/view.server";
import { normalizePhiEntryDetailWidgetConfig, type PhiEntryDetailWidgetConfig } from "./config";

export type PhiEntryDetailWidgetProps = PhiServerBlockBaseProps<PhiNoLabels, PhiEntryDetailWidgetConfig> & {
  /** Where the record binding is answered; absent outside a page render, where nothing is bound. */
  registry?: Pick<PhiCmsRuntimeRenderRegistry, "recordProviderLoadersByKey" | "recordDeclarationsByKey">;
  widgetId?: PhiCmsInstanceId | null;
};

/**
 * The text of one published entry, read while the page is drawn (`CONTENT_ENTRIES.md`).
 *
 * It reads through its record binding (`types/record-provider.ts`), and the content entry Provider asks
 * the detail Page's own question (`loadPhiContentEntryPage`), so on a detail route the entry the tree
 * already read is answered from the request memo rather than asked for again. On a detail
 * route the tree has also already answered 404 where there is none, so an entry missing here is one that
 * expired between the two reads or a slug a Site typed into a Page of its own. Both say so rather than
 * draw an empty Page.
 */
export async function PhiEntryDetailWidget({ config, runtime, registry, widgetId }: PhiEntryDetailWidgetProps) {
  const settings = normalizePhiEntryDetailWidgetConfig(config);
  const resolved = await resolvePhiEntryWidgetRecord({
    config,
    runtime,
    registry,
    binding: settings.entry,
    widgetType: PhiCmsWidgetType.EntryDetail,
    widgetId,
  });
  if (resolved.fallback) return resolved.fallback;

  const [view] = await buildPhiEntryViews({
    kind: resolved.record.kind,
    entries: [resolved.record.entry],
    runtime,
    parts: settings.show,
  });

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiCmsWidgetType.EntryDetail}
      componentProps={{ entry: view, labels: resolved.labels, parts: settings.show }}
    />
  );
}
