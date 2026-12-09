import { isPhiRecord } from "../../helpers/is-record";
import type { PhiCmsFormWidgetCardConfig } from "../../types/core-widget-placements";

/** An empty card config draws no box. The presentation selects the box and its treatment. */
export function readPhiFormWidgetCardConfig(value: unknown): PhiCmsFormWidgetCardConfig | null {
  if (!isPhiRecord(value)) return null;

  const { presentation, title, padding } = value;
  if (presentation !== "card" && presentation !== "panel" && presentation !== "wash") {
    return null;
  }

  return {
    presentation,
    title: typeof title === "string" && title.trim() ? title.trim() : null,
    padding: typeof padding === "number" || typeof padding === "string" ? padding : null,
  };
}
