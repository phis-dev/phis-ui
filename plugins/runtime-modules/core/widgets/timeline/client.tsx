"use client";

import { useMemo, useState } from "react";
import { PhiTimelineEntryFlag, type PhiTimelineEntry } from "@phis/contracts/timeline";

import type { PhiTimelineTimeFormat, PhiTimelineWidgetConfig } from "./config";
import type { PhiCmsInstanceId } from "../../../../../types/cms-instance-id";
import { createPhiSignalAddress } from "../../../../../types/signals";
import { layPhiCollectionBindingParams } from "../../../../../components/widgets/client/shared/phi-collection-binding-params";
import { readPhiTableBindingParamsSignalValue } from "../../../../../types/table-signal-values";
import { formatPhiDate, formatPhiDateTime, formatPhiRelativeTime } from "../../../../../helpers/format-date-time";
import { PhiTimelineControl, type PhiTimelineControlItem } from "../../../../../components/controls/phi-timeline-control";
import { usePhiControlSignalController } from "../../../../../components/widgets/client/shared/phi-control-signals";
import { usePhiTimelineProviderEntries } from "../../../../../components/widgets/client/shared/phi-timeline-provider";
import { PhiWidgetFailure } from "../../../../../components/widgets/shared/widget-failure-client";
import { usePhiIntlRenderedAt, usePhiIntlTimeZone } from "../../../../../components/root/phi-intl-locale";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { readPhiRuntimeTreeRenderMode } from "../../../render-mode";

function formatEntryTime(
  entry: PhiTimelineEntry,
  format: PhiTimelineTimeFormat,
  locale: string,
  timeZone: string,
  renderedAt: number,
) {
  /* Words the entry states are shown as written; a date is formatted for the reader. */
  if (entry.time) return entry.time;
  if (!entry.at) return undefined;
  if (format === "relative") return formatPhiRelativeTime(entry.at, locale, renderedAt);
  return format === "datetime"
    ? formatPhiDateTime(entry.at, locale, timeZone)
    : formatPhiDate(entry.at, locale, timeZone);
}

export function PhiTimelineWidget({
  config,
  blockId,
  locale = "en",
}: {
  config?: PhiTimelineWidgetConfig | null;
  blockId?: PhiCmsInstanceId | null;
  /** The page's locale, which a date is formatted in; never the browser's. */
  locale?: string;
}) {
  /*
   * Params a signal chose, over the stored ones. Kept with the binding they were chosen for, so a
   * Provider changed in the Inspector starts from its own stored params again.
   */
  const timeZone = usePhiIntlTimeZone();
  const renderedAt = usePhiIntlRenderedAt();
  const storedBinding = config?.entriesProvider ?? null;
  const [chosen, setChosen] = useState<{ providerKey: string; params: Record<string, unknown> } | null>(null);
  const binding = useMemo(() => storedBinding
    ? {
        ...storedBinding,
        params: chosen?.providerKey === storedBinding.providerKey
          ? { ...storedBinding.params, ...chosen.params }
          : storedBinding.params,
      }
    : null, [chosen, storedBinding]);
  const provided = usePhiTimelineProviderEntries(binding);
  usePhiControlSignalController<string>({
    key: config?.key ?? "timeline",
    sender: blockId == null ? null : createPhiSignalAddress("cms", blockId),
    signalRoutes: config?.signalRoutes,
    typeKey: "timeline-reload",
    onReceiveCapability: (capabilityId, signal) => {
      if (capabilityId === "reload") {
        provided.reload();
        return true;
      }
      if (capabilityId === "bindingParamsChange" && storedBinding) {
        const next = readPhiTableBindingParamsSignalValue(signal.value);
        if (!next) return false;
        setChosen((current) => {
          const chosenParams = current?.providerKey === storedBinding.providerKey ? current.params : {};
          // The same set again is no change: handing `current` back asks the Provider nothing.
          return layPhiCollectionBindingParams({ ...storedBinding.params, ...chosenParams }, next.params)
            ? { providerKey: storedBinding.providerKey, params: { ...chosenParams, ...next.params } }
            : current;
        });
        return true;
      }
      return false;
    },
  });
  const entries = config?.entriesProvider ? provided.entries : config?.entries ?? [];
  const format = config?.timeFormat ?? "date";
  const items = entries.map((entry): PhiTimelineControlItem => ({
    key: entry.key,
    title: entry.title,
    content: entry.content,
    time: formatEntryTime(entry, format, locale, timeZone, renderedAt),
    icon: entry.icon,
    tone: entry.tone,
    pending: ((entry.flags ?? 0) & PhiTimelineEntryFlag.Pending) !== 0,
  }));

  /*
   * A Provider that is not there or did not answer leaves nothing to draw, and an empty Timeline would
   * say there was nothing to tell. The config carries where it draws, so the author reads why and a
   * reader is shown nothing.
   */
  if (provided.error) {
    return (
      <PhiWidgetFailure
        renderMode={readPhiRuntimeTreeRenderMode(config ?? {})}
        widgetType={PhiCmsWidgetType.Timeline}
        widgetId={blockId}
        title={provided.error}
      />
    );
  }

  return <PhiTimelineControl items={items} placement={config?.placement} />;
}
