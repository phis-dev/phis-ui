export type PhiAuthSecurityWidgetLabels = {
  /** The way out of either confirmation; each answers with the action's own word. */
  confirmCancel: string;
  errors: {
    unavailable: string;
    loadFailed: string;
    csrfFailed: string;
    factorRemoveFailed: string;
  };
  authenticators: {
    title: string;
    add: string;
    empty: string;
    unnamed: string;
    lastUsed: string;
    neverUsed: string;
    required: string;
    removeConfirm: string;
    remove: string;
  };
  providers: {
    title: string;
    empty: string;
  };
};

export function formatPhiAuthSecurityWidgetLabel(template: string, value: string | number) {
  return template.replace("%1", String(value));
}
