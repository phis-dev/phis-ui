import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_LOCALIZATION_RUNTIME_MODULE_ID } from "../ids";
import {
  PHI_CMS_DEFAULT_SLOT_INDEX,
} from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { getPhiAdminLocalesPageLabels } from "./admin-locales-label-set";
import { getPhiAdminLocalesWidgetLabels } from "../../../../components/widgets/label-sets/admin-locales";
import { PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_LOCALIZATION_FORM_IDS } from "../forms";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";

const SYNTHETIC_ADMIN_LOCALES_REGION_IDS = {
  regionContent: -461,
} as const;

const SYNTHETIC_ADMIN_LOCALES_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: PHI_LOCALIZATION_RUNTIME_MODULE_ID,
  presetKey: "admin-locales-page",
}, [
  "layoutGrid",
]);

export const SYNTHETIC_ADMIN_LOCALES_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: PHI_LOCALIZATION_RUNTIME_MODULE_ID,
  presetKey: "admin-locales-page",
}, [
  "widgetLocales",
  "widgetSiteLocalesForm",
]);

export async function buildPhiDefaultAdminLocalesPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, widgetLabels] = await Promise.all([getPhiAdminLocalesPageLabels(translator), getPhiAdminLocalesWidgetLabels(translator)]);

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_ADMIN_LOCALES_REGION_IDS.regionContent,
  });

  const nodes = createPhiCmsPresetNodes(page);
  /*
   * What every site translation starts from, as the Table's heading: the list is the place the source
   * language matters, and a heading saying "Site translations" on a page called Locales told nothing.
   * Under the column's own word, "Source", so the heading and the column name the same thing.
   * Shown and not edited -- a Site's source language is fixed when the Site is created, and the Site
   * config carries it, so no request is needed to name it.
   */
  const sourceLocale = runtime.site.availableLocales.find((option) => option.code === runtime.site.sourceLocale);
  const sourceLocaleText = sourceLocale ? `${sourceLocale.label} (${sourceLocale.code})` : runtime.site.sourceLocale;
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Locales", value: labels.pageTitle },
      description: { msgId: 0, source: "Manage site languages and site-specific translations.", value: labels.pageDescription },
    },
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [
      scaffold.layoutNode,
      // The Region carries the padding, the base scaffold the background; this grid only arranges the slots inside it.
      nodes.layout({
        id: SYNTHETIC_ADMIN_LOCALES_LAYOUT_IDS.layoutGrid,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        creationPreset: { layoutKind: "grid", preset: "panel" },
        typeKey: "grid",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: labels.contentLabel,
        config: {
          // One slot a row at every width: the form and the list stand under one another.
          columns: { compact: 1, medium: 1, wide: 1 },
          padding: 0,
        },
      }),
    ],
    contentWidgets: [
      nodes.widget({
        id: SYNTHETIC_ADMIN_LOCALES_WIDGET_IDS.widgetSiteLocalesForm,
        parentLayoutNodeId: SYNTHETIC_ADMIN_LOCALES_LAYOUT_IDS.layoutGrid,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "site locale settings form",
        config: {
          formId: PHI_LOCALIZATION_FORM_IDS.siteLocales,
          /*
           * The Form's own submit, not a Button Widget in the slot below.
           *
           * Only the Widget knows where its label column ends, so only a submit it draws stands under
           * the inputs; a Button beside it stands in the Layout's box and lands next to that column at
           * every width, which is what the offset in this grid used to guess at. Already translated,
           * from the page's own label set.
           */
          submit: "inline",
          submitOnEnter: true,
          /*
           * The quietest of the three boxes, because of what stands beside it.
           *
           * This Form shares a grid with the locales Table, and a Table draws its own frame on the
           * Theme's container ground. A `card` here would put a second framed panel next to it and read
           * as two competing boxes; nothing at all left the fields sitting straight on the page, which
           * is transparent under this Page's base Layout. `wash` sets them off and stays below the
           * Table: the Theme's quietest filling, no frame, the chrome inset.
           */
          card: { presentation: "wash" },
          formConfig: {
            initialValues: {},
          },
          source: {
            providerKey: PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "siteLocaleSettings",
          },
          execution: { mode: "handler" },
          signalRoutes: {
            emits: [{
              routeKey: "admin-locales-settings-submit-reload-table",
              capabilityId: "submitSuccess",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOCALES_WIDGET_IDS.widgetLocales),
            }],
          },
        },
      }),
      nodes.widget({
        id: SYNTHETIC_ADMIN_LOCALES_WIDGET_IDS.widgetLocales,
        parentLayoutNodeId: SYNTHETIC_ADMIN_LOCALES_LAYOUT_IDS.layoutGrid,
        typeKey: "table",
        slotIndex: 1,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.widgetLabel,
        config: {
          source: {
            providerKey: PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "siteTranslations",
          },
          presentation: {
            title: `${widgetLabels.columns.source}: ${sourceLocaleText}`,
            borders: true,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              {
                key: "source",
                fieldKey: "source",
                title: widgetLabels.columns.source,
                sticky: "left",
                sortable: true,
                sizing: { mode: "content", maxWidth: "30%" },
                // The context under the text; none, no second line.
                secondary: { fieldKey: "sourceContext" },
              },
              {
                key: "translation",
                fieldKey: "translation",
                title: widgetLabels.columns.translation,
                sortable: true,
                sizing: { mode: "fill", minWidth: 320 },
                // A translation is as long as its source: several lines, wrapped, not one cut-off row.
                editor: { control: "textarea" },
              },
              { key: "updatedAt", fieldKey: "updatedAt", title: widgetLabels.columns.updated, renderer: "datetime", sortable: true, sizing: { mode: "content" }, secondary: { fieldKey: "lastUsedOn", renderer: "date" } },
            ],
            emptyState: { title: widgetLabels.empty.title, description: widgetLabels.empty.text },
            controlSize: "small",
            footer: {
              template: widgetLabels.footer,
              values: [
                { key: "filteredTranslations", value: { source: "core", fieldKey: "totalRows" } },
                { key: "localeTranslations", value: { source: "provider", fieldKey: "localeTotal" } },
              ],
              align: "start",
            },
          },
          features: {
            search: { enabled: true, placeholder: widgetLabels.searchPlaceholder },
            filters: [{
              key: "locale",
              type: "select",
              label: widgetLabels.languageLabel,
              /*
               * No label over the select: a list of languages beside a search box on a page called
               * Locales does not need to be told what it is. The word stays as the placeholder, where
               * it reads as the question the empty filter asks and goes away once one is chosen.
               */
              labelPlacement: "none",
              // What the list under it is, said by the choice that decides it rather than under the heading.
              description: widgetLabels.translationsDescription,
              optionsProvider: { providerKey: PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS.adminSiteLocales },
            }],
            pagination: { enabled: true, pageSize: 25, pageSizes: [25, 50, 100] },
            sorting: { mode: "single" },
            rowSelection: {
              mode: "multiple",
              preserveSelectedRowIdentities: false,
              disabledWhen: { source: "row", valuePath: "protected", operator: "truthy" },
            },
            editing: {
              mode: "cell",
              disabledWhen: { source: "row", valuePath: "protected", operator: "truthy" },
            },
            // No reset: one language choice and a search box are cleared faster by hand than found again.
            tools: { mode: "self-contained", reload: true, reset: false },
            actions: {
              bulk: [{
                key: "deleteSelected",
                label: widgetLabels.deleteSelectedLabel,
                icon: "antd:delete",
                display: "icon",
                mode: "danger",
                execution: "provider",
                confirm: {
                  title: widgetLabels.delete.selectedTitle,
                  description: widgetLabels.delete.selectedDescription,
                  okText: widgetLabels.actions.delete,
                },
              }],
              row: [
                {
                  key: "delete",
                  label: widgetLabels.actions.delete,
                  icon: "antd:delete",
                  display: "icon",
                  mode: "danger",
                  execution: "provider",
                  confirm: {
                    title: widgetLabels.delete.title,
                    description: widgetLabels.delete.description,
                    okText: widgetLabels.actions.delete,
                  },
                },
              ],
            },
          },
          initialQuery: { filters: {} },
          signalRoutes: {
            listens: [{
                routeKey: "admin-locales-table-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOCALES_WIDGET_IDS.widgetLocales),
            }],
          },
        },
      }),
    ],
  };
}
