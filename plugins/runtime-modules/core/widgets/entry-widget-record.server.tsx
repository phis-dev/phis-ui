import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { PhiWidgetFailureServer } from "../../../../components/widgets/shared/widget-failure.server";
import { getPhiContentEntryReaderLabels } from "../../../../components/widgets/label-sets/content-entries";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import type { ComponentProps } from "react";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../../types/cms-plugins";
import type { PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import { readPhiRuntimeTreeRenderMode } from "../../render-mode";
import { readPhiBoundContentEntry } from "../content-entries/record-source.server";

/**
 * What the two Widgets of one bound entry start with: the reader's labels and the record, or the node that
 * stands in its place.
 */
export async function resolvePhiEntryWidgetRecord({
  config,
  runtime,
  registry,
  binding,
  widgetType,
  widgetId,
}: {
  config: Parameters<typeof readPhiRuntimeTreeRenderMode>[0] | null | undefined;
  runtime: PhiBlockRuntime;
  registry: Pick<PhiCmsRuntimeRenderRegistry, "recordProviderLoadersByKey" | "recordDeclarationsByKey"> | undefined;
  binding: Parameters<typeof readPhiBoundContentEntry>[0]["binding"];
  widgetType: ComponentProps<typeof PhiWidgetFailureServer>["widgetType"];
  widgetId: PhiCmsInstanceId | null | undefined;
}) {
  const labels = await getPhiContentEntryReaderLabels(buildPhiWidgetLabelTranslatorOptions(runtime));

  const bound = await readPhiBoundContentEntry({ registry, runtime, binding });
  if (bound.status === "unavailable") {
    return {
      fallback: (
        <PhiWidgetFailureServer
          renderMode={readPhiRuntimeTreeRenderMode(config ?? {})}
          widgetType={widgetType}
          widgetId={widgetId}
          title={labels.unavailable}
          description={bound.reason}
        />
      ),
    };
  }
  // No entry at that address is said to the reader: it is the page's content, not a broken binding.
  if (bound.status === "missing") {
    return { fallback: <PhiAlertControl level="info" showIcon title={labels.emptyTitle} description={labels.emptyText} /> };
  }
  return { fallback: null, labels, record: bound.record };
}
