export type PhiMarkdownWidgetLabels = {
  /** The copy button on a code block: its name and, while it says so, the tooltip. */
  copyCode: string;
  /** What the same button says for a moment after the code was copied. */
  copied: string;
};

export const PHI_MARKDOWN_WIDGET_DEFAULT_LABELS: PhiMarkdownWidgetLabels = {
  copyCode: "Copy code",
  copied: "Copied",
};
