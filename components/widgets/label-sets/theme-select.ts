import "server-only";

import { definePhiLabelSet, getPhiLabelSet } from "../../../gateway/label-set";
import {
  PHI_TR_CTX_WEB_UI_LABEL,
  type PhiGlobalTranslatorOptions,
} from "../../../gateway/tr";
import {
  PHI_THEME_SELECT_DEFAULT_LABELS,
  type PhiThemeSelectLabels,
} from "../label-types/theme-select";

const PHI_THEME_SELECT_LABEL_SET = definePhiLabelSet({
  key: "widget:theme-select",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    group_site: PHI_THEME_SELECT_DEFAULT_LABELS.groupSite,
    group_sets: PHI_THEME_SELECT_DEFAULT_LABELS.groupSets,
    published: PHI_THEME_SELECT_DEFAULT_LABELS.published,
    draft: PHI_THEME_SELECT_DEFAULT_LABELS.draft,
    not_published_yet: PHI_THEME_SELECT_DEFAULT_LABELS.notPublishedYet,
    no_changes: PHI_THEME_SELECT_DEFAULT_LABELS.noChanges,
    revision: PHI_THEME_SELECT_DEFAULT_LABELS.revision,
    unsaved: PHI_THEME_SELECT_DEFAULT_LABELS.unsaved,
    derived_from: PHI_THEME_SELECT_DEFAULT_LABELS.derivedFrom,
  },
});

export async function getPhiThemeSelectLabels(
  options: PhiGlobalTranslatorOptions,
): Promise<PhiThemeSelectLabels> {
  const labels = await getPhiLabelSet(options, PHI_THEME_SELECT_LABEL_SET);
  return {
    groupSite: labels.group_site,
    groupSets: labels.group_sets,
    published: labels.published,
    draft: labels.draft,
    notPublishedYet: labels.not_published_yet,
    noChanges: labels.no_changes,
    revision: labels.revision,
    unsaved: labels.unsaved,
    derivedFrom: labels.derived_from,
  };
}
