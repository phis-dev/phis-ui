export type PhiAuthSecurityWidgetLabels = {
  /** The way out of either confirmation; each answers with the action's own word. */
  confirmCancel: string;
  errors: {
    unavailable: string;
    loadFailed: string;
    csrfFailed: string;
    factorRemoveFailed: string;
    /** Core's `last_required_factor` refusal of a removal. */
    lastRequiredFactor: string;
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
};

export function formatPhiAuthSecurityWidgetLabel(template: string, value: string | number) {
  return template.replace("%1", String(value));
}
