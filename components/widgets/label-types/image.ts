export type PhiImageWidgetLabels = {
  emptyTitle: string;
  emptyDescription: string;
  /** The canvas placeholder of a picture bound to a record field; the field's key follows it. */
  recordSource: string;
};

export const PHI_IMAGE_WIDGET_DEFAULT_LABELS: PhiImageWidgetLabels = {
  emptyTitle: "Image",
  emptyDescription: "No image source configured.",
  recordSource: "From the record:",
};
