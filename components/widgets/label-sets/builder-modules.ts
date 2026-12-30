import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { definePhiCountLabel, definePhiLabelSet, getPhiLabelSet } from "../../../gateway/label-set";
import {
  PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS,
  type PhiBuilderModulesPageLabels,
} from "../label-types/builder-modules";
import { PHI_CMS_AREA_KEYS, type PhiCmsAreaKey } from "../../../constants/cms-areas";

/** Every Area's name, `area_<key>`, from the registry: a new Area is named here without anybody adding it. */
const PHI_BUILDER_MODULES_AREA_LABELS = Object.fromEntries(
  PHI_CMS_AREA_KEYS.map((area) => [`area_${area}`, PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.areas[area]]),
) as Record<`area_${PhiCmsAreaKey}`, string>;

const PHI_BUILDER_MODULES_PAGE_LABEL_SET = definePhiLabelSet({
  key: "widget:builder-modules",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    column_active: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.columns.active,
    column_title: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.columns.title,
    column_description: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.columns.description,
    column_category: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.columns.category,
    column_eligible_areas: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.columns.eligibleAreas,
    action_details: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.actions.details,
    footer_modules: definePhiCountLabel(PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.footer.modules),
    category_foundation: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.foundation,
    category_workspace: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.workspace,
    category_content: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.content,
    category_media: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.media,
    category_commerce: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.commerce,
    category_identity: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.identity,
    category_communication: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.communication,
    category_events: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.events,
    category_analytics: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.analytics,
    category_integration: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.integration,
    category_operations: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.operations,
    category_other: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.categories.other,
    ...PHI_BUILDER_MODULES_AREA_LABELS,
    detail_title: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.title,
    detail_field: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.field,
    detail_value: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.value,
    detail_module_id: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.moduleId,
    detail_active_areas: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.activeAreas,
    detail_base_module: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.baseModule,
    detail_yes: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.yes,
    detail_no: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.detail.no,
    filter_area: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.filter.area,
    filter_all_areas: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.filter.allAreas,
    filter_show_foundation: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.filter.showFoundation,
    missing_category: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.missing.category,
    missing_hint: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.missing.hint,
    server_unavailable_category: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.serverUnavailable.category,
    server_unavailable_hint: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.serverUnavailable.hint,
    usage_title: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.title,
    usage_intro: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.intro,
    usage_area: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.area,
    usage_where: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.where,
    usage_blocks: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.blocks,
    usage_shell: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.shell,
    usage_sign_in: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.signIn,
    usage_confirm: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.confirm,
    usage_cancel: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.cancel,
    usage_footer: definePhiCountLabel(PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.usage.footer),
    public_routes_title: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.title,
    public_routes_intro: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.intro,
    public_routes_page: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.page,
    public_routes_wanted: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.wanted,
    public_routes_held_by: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.heldBy,
    public_routes_status: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.status,
    public_routes_live: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.live,
    public_routes_not_live: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.notLive,
    public_routes_address: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.address,
    public_routes_assign: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.assign,
    public_routes_cancel: PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.cancel,
    public_routes_footer: definePhiCountLabel(PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS.publicRoutes.footer),
  },
});

export async function getPhiBuilderModulesPageLabels(
  options: PhiGlobalTranslatorOptions,
): Promise<PhiBuilderModulesPageLabels> {
  const labels = await getPhiLabelSet(options, PHI_BUILDER_MODULES_PAGE_LABEL_SET);
  return {
    columns: {
      active: labels.column_active,
      title: labels.column_title,
      description: labels.column_description,
      category: labels.column_category,
      eligibleAreas: labels.column_eligible_areas,
    },
    actions: {
      details: labels.action_details,
    },
    footer: {
      modules: labels.footer_modules,
    },
    categories: {
      foundation: labels.category_foundation,
      workspace: labels.category_workspace,
      content: labels.category_content,
      media: labels.category_media,
      commerce: labels.category_commerce,
      identity: labels.category_identity,
      communication: labels.category_communication,
      events: labels.category_events,
      analytics: labels.category_analytics,
      integration: labels.category_integration,
      operations: labels.category_operations,
      other: labels.category_other,
    },
    areas: Object.fromEntries(PHI_CMS_AREA_KEYS.map((area) => [area, labels[`area_${area}`]])) as
      Record<PhiCmsAreaKey, string>,
    detail: {
      title: labels.detail_title,
      field: labels.detail_field,
      value: labels.detail_value,
      moduleId: labels.detail_module_id,
      activeAreas: labels.detail_active_areas,
      baseModule: labels.detail_base_module,
      yes: labels.detail_yes,
      no: labels.detail_no,
    },
    filter: {
      area: labels.filter_area,
      allAreas: labels.filter_all_areas,
      showFoundation: labels.filter_show_foundation,
    },
    missing: {
      category: labels.missing_category,
      hint: labels.missing_hint,
    },
    serverUnavailable: {
      category: labels.server_unavailable_category,
      hint: labels.server_unavailable_hint,
    },
    usage: {
      title: labels.usage_title,
      intro: labels.usage_intro,
      area: labels.usage_area,
      where: labels.usage_where,
      blocks: labels.usage_blocks,
      shell: labels.usage_shell,
      signIn: labels.usage_sign_in,
      confirm: labels.usage_confirm,
      cancel: labels.usage_cancel,
      footer: labels.usage_footer,
    },
    publicRoutes: {
      title: labels.public_routes_title,
      intro: labels.public_routes_intro,
      page: labels.public_routes_page,
      wanted: labels.public_routes_wanted,
      heldBy: labels.public_routes_held_by,
      status: labels.public_routes_status,
      live: labels.public_routes_live,
      notLive: labels.public_routes_not_live,
      address: labels.public_routes_address,
      assign: labels.public_routes_assign,
      cancel: labels.public_routes_cancel,
      footer: labels.public_routes_footer,
    },
  };
}
