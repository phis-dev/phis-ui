/** The words of the Theme workspace's Set select: its groups, its two Site entries and what they say about themselves. */
export type PhiThemeSelectLabels = {
  groupSite: string;
  groupSets: string;
  published: string;
  draft: string;
  notPublishedYet: string;
  noChanges: string;
  revision: string;
  unsaved: string;
  derivedFrom: string;
};

export const PHI_THEME_SELECT_DEFAULT_LABELS: PhiThemeSelectLabels = {
  groupSite: "Site",
  groupSets: "Sets",
  published: "Published",
  draft: "Draft",
  notPublishedYet: "Not published yet",
  noChanges: "No changes to the published Theme",
  revision: "Revision",
  unsaved: "Unsaved",
  derivedFrom: "Derived from",
};
