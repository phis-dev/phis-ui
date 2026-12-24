import type { PhiCountLabel } from "../../../helpers/translation-format";

export type PhiBuilderRevisionsWidgetLabels = {
  kindLabel: string;
  scopeLabel: string;
  kindOptions: {
    area: string;
    modules: string;
    page: string;
    navigation: string;
    theme: string;
  };
  pagePlaceholder: string;
  navigationPlaceholder: string;
  themePlaceholder: string;
  /** The footer's count of the revisions the page shows. */
  revisionCount: PhiCountLabel;
  selectedLabel: string;
  systemLabel: string;
  publishedLabel: string;
  draftLabel: string;
  deletedLabel: string;
  presetUpdateLabel: string;
  messages: {
    fallbackFromRevision: string;
    pageDeleted: string;
    pageMetaChanged: string;
    pageNodesChanged: string;
    pageSaved: string;
    areaNodesChanged: string;
    areaSaved: string;
    /** %1 is the list of changed Modules, each written with `moduleAdded` or `moduleRemoved`. */
    areaModulesChanged: string;
    areaModulesSaved: string;
    moduleAdded: string;
    moduleRemoved: string;
    /** Appended to a Working Draft rewritten in place: %1 the message, %2 when, %3 by whom. */
    lastSaved: string;
    navigationOverlayChanged: string;
    navigationSaved: string;
    themeChanged: string;
    themeSaved: string;
    titleField: string;
    descriptionField: string;
    indexingField: string;
    titleAndDescriptionFields: string;
    /** What joins two field names when a save changed more than one of them. */
    fieldConjunction: string;
  };
  columns: {
    revision: string;
    created: string;
    by: string;
    message: string;
    actions: string;
  };
  actions: {
    review: string;
    restore: string;
    delete: string;
    deleteSelected: string;
    /** The Builder's one irreversible command, offered on the Revisions page. */
    deleteArea: string;
    /** Takes a Module's Page back to its preset by deleting the Site's override. */
    resetPage: string;
    /** Why that button is greyed out: what is shown is not a Module's Page. */
    resetPageUnavailable: string;
  };
  /** The dialog that deletes an Area's own shell, and the field that has to be written out. */
  deleteArea: {
    title: string;
    /** What is lost, until the Controller names the Area in it when the dialog opens. */
    warning: string;
    survives: string;
    /** Above the Area key the dialog shows to be typed, which the Controller writes in as it opens. */
    typeToConfirm: string;
    field: string;
    fieldRequired: string;
    confirm: string;
    cancel: string;
  };
  confirm: {
    restoreTitle: string;
    restoreDescription: string;
    deleteTitle: string;
    deleteDescription: string;
    deleteSelectedTitle: string;
    deleteSelectedDescription: string;
    resetPageTitle: string;
    resetPageDescription: string;
  };
};

export const PHI_BUILDER_REVISIONS_WIDGET_DEFAULT_LABELS: PhiBuilderRevisionsWidgetLabels = {
  kindLabel: "Type",
  scopeLabel: "Scope",
  kindOptions: {
    area: "Area",
    modules: "Modules",
    page: "Page",
    navigation: "Navigation",
    theme: "Theme",
  },
  pagePlaceholder: "Select page",
  navigationPlaceholder: "Select navigation key",
  themePlaceholder: "Select theme",
  revisionCount: { one: "%1 revision", other: "%1 revisions" },
  selectedLabel: "selected",
  systemLabel: "System",
  publishedLabel: "Published",
  draftLabel: "Draft",
  deletedLabel: "Deleted",
  presetUpdateLabel: "Preset update v%1 available",
  messages: {
    fallbackFromRevision: "From revision %1",
    pageDeleted: "Page deleted from revision %1",
    pageMetaChanged: "Changed %1 from revision %2",
    pageNodesChanged: "Changed %1 nodes from revision %2",
    pageSaved: "Saved page draft from revision %1",
    areaNodesChanged: "Changed %1 nodes from revision %2",
    areaSaved: "Saved area draft from revision %1",
    areaModulesChanged: "Modules changed: %1 from revision %2",
    areaModulesSaved: "Saved module selection from revision %1",
    moduleAdded: "+ %1",
    moduleRemoved: "− %1",
    lastSaved: "%1 · last saved %2 by %3",
    navigationOverlayChanged: "Changed navigation overlay (%1 overrides, %2 hidden) from revision %3",
    navigationSaved: "Saved navigation draft from revision %1",
    themeChanged: "Based on %1 v%2, %3 custom overrides from revision %4",
    themeSaved: "Saved theme draft from revision %1",
    titleField: "title",
    descriptionField: "description",
    indexingField: "indexing",
    titleAndDescriptionFields: "title and description",
    fieldConjunction: " and ",
  },
  columns: {
    revision: "Revision",
    created: "Created",
    by: "By",
    message: "Message",
    actions: "Actions",
  },
  actions: {
    review: "Review",
    restore: "Restore",
    delete: "Delete",
    deleteSelected: "Delete selected",
    deleteArea: "Clear Area",
    resetPage: "Reset to preset",
    resetPageUnavailable: "Only a Module's Page has a preset to go back to. Choose one under Page.",
  },
  deleteArea: {
    title: "Clear this Area back to its preset?",
    warning: "The structure this Site stored for the Area is cleared -- its Shell, drafts and published alike. What is live changes at once, the shell's preset takes the Area back, and no revision is left to restore it from. It cannot be undone. The Module selection is kept.",
    survives: "The Area keeps its Module selection, its Pages, its Navigation and its Theme. Only its Shell goes back to the preset.",
    typeToConfirm: "Type this Area key to confirm:",
    field: "Area key",
    fieldRequired: "Write the Area key out to confirm.",
    confirm: "Clear Area",
    cancel: "Cancel",
  },
  confirm: {
    restoreTitle: "Restore revision #%1?",
    restoreDescription: "This creates a new draft from the selected revision. Publishing a restored Page or Shell publishes today's texts, not the texts of that time.",
    deleteTitle: "Delete revision #%1?",
    deleteDescription: "Revisions are deleted permanently.",
    deleteSelectedTitle: "Delete %1 selected revisions?",
    deleteSelectedDescription: "Selected revisions are deleted permanently.",
    resetPageTitle: "Take this Page back to its Module's preset?",
    resetPageDescription:
      "The Site's own version of this Page is deleted with all its revisions, and the Module's preset is live at once. Texts written for the preset's own blocks stay.",
  },
};
