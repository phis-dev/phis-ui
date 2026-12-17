import "server-only";

import { definePhiLabelSet, getPhiLabelSet } from "../../../gateway/label-set";
import {
  PHI_TR_CTX_WEB_UI_LABEL,
  type PhiGlobalTranslatorOptions,
} from "../../../gateway/tr";
import {
  PHI_MARKDOWN_WIDGET_DEFAULT_LABELS,
  type PhiMarkdownWidgetLabels,
} from "../label-types/markdown";

const PHI_MARKDOWN_WIDGET_LABEL_SET = definePhiLabelSet({
  key: "widget:markdown",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    copy_code: PHI_MARKDOWN_WIDGET_DEFAULT_LABELS.copyCode,
    copied: PHI_MARKDOWN_WIDGET_DEFAULT_LABELS.copied,
  },
});

export async function getPhiMarkdownWidgetLabels(
  options: PhiGlobalTranslatorOptions,
): Promise<PhiMarkdownWidgetLabels> {
  const labels = await getPhiLabelSet(options, PHI_MARKDOWN_WIDGET_LABEL_SET);
  return { copyCode: labels.copy_code, copied: labels.copied };
}
