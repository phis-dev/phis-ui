import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_PROFILE_SCOPES,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { PHI_TAXES_STAFF_ACCESS } from "../access";
import { getPhiTaxesRatesPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  PHI_TAXES_COLORS,
  phiTaxesFormDialog,
  phiTaxesPageMeta,
  phiTaxesTableActionRoute,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.rates;
const SYNTHETIC_REGION_ID = -601;

const IDS = createPhiTaxesPageIds(PRESET_KEY, [
  "widgetRates",
  "widgetRegistrations",
  "overlayOpen",
  "overlayReplace",
  "overlayReplaceForm",
  "overlayClose",
  "overlayCloseForm",
  "overlayAdd",
  "overlayEnd",
  "overlayEndForm",
]);

/**
 * The Accounting page `Rates` of the Taxes Module, for Admin and Accountant: a rates profile's table and its
 * registrations, each a Table whose profile filter starts on the Site's first rates profile.
 *
 * - Rates (`GET .../profiles/:key/rates`): the rows that apply on a day -- today unless another is named --
 *   or every row, with their marks: reverse charge, following the sources, no source answering. A row is
 *   never edited: `+` proposes a new row, a row's Propose a change and Propose closing propose replacing it
 *   from a day and closing it (`POST .../changes`, `open`, `replace`, `close`), each a change that waits for
 *   a person's confirmation on the Changes page.
 * - Registrations (`GET`, `POST .../registrations`, `POST .../registrations/:id/end`): Add opens a Form for
 *   one registration per jurisdiction named; End opens one for the row's last day, which Core refuses while
 *   a taxable row depends on it.
 */
export async function buildPhiTaxesRatesPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words, maps }] = await Promise.all([
    getPhiTaxesRatesPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const rates = { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates, resourceKey: RESOURCES.rates };
  const rateChange = { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates, resourceKey: RESOURCES.rateChange };
  const registrations = { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates, resourceKey: RESOURCES.registrations };
  const profileFilter = {
    key: "profile",
    type: "select" as const,
    label: words.filter_profile,
    optionsProvider: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles, params: { scope: PHI_TAXES_PROFILE_SCOPES.rates } },
  };

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetRates, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Rates", labels.page_description,
      "A rates profile's rows and the registrations its taxable rows need."),
    sections: [
      {
        id: IDS.widgetRates,
        typeKey: "table",
        label: labels.rates_title,
        config: {
          source: rates,
          presentation: {
            title: labels.rates_title,
            description: labels.rates_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "country", fieldKey: "country", title: words.column_country, renderer: "code", sizing: { mode: "content" } },
              { key: "region", fieldKey: "region", title: words.column_region, renderer: "code", sizing: { mode: "content" } },
              { key: "category", fieldKey: "category", title: words.column_category, renderer: "code", sizing: { mode: "content" } },
              {
                key: "taxability",
                fieldKey: "taxability",
                title: words.column_taxability,
                renderer: "badge",
                valueMap: maps.taxabilities,
                tagColorMap: PHI_TAXES_COLORS.taxability,
                sizing: { mode: "content" },
              },
              { key: "rate", fieldKey: "rate", title: words.column_rate, description: words.column_rate_hint, align: "right", sizing: { mode: "content" } },
              { key: "jurisdiction", fieldKey: "jurisdiction", title: words.column_jurisdiction, renderer: "code", sizing: { mode: "content" } },
              { key: "label", fieldKey: "label", title: words.column_label, sizing: { mode: "fill", minWidth: 120 } },
              { key: "validFrom", fieldKey: "validFrom", title: words.column_valid_from, renderer: "date", sizing: { mode: "content" } },
              { key: "validTo", fieldKey: "validTo", title: words.column_valid_to, renderer: "date", sizing: { mode: "content" } },
              {
                key: "marks",
                fieldKey: "marks",
                title: words.column_marks,
                renderer: "tags",
                valueMap: maps.marks,
                tagColorMap: PHI_TAXES_COLORS.marks,
                sizing: { mode: "content" },
              },
              { key: "checkedAt", fieldKey: "checkedAt", title: labels.column_checked, renderer: "datetime", sizing: { mode: "content" } },
            ],
            emptyState: { title: labels.rates_empty_title, description: labels.rates_empty_text },
            footer: { template: labels.rates_footer, values: [{ key: "rows", value: { source: "core", fieldKey: "totalRows" } }] },
            controlSize: "small",
          },
          features: {
            filters: [
              profileFilter,
              { key: "on", type: "text", label: labels.filter_on, description: labels.filter_on_hint, placeholder: "YYYY-MM-DD" },
              { key: "all", type: "boolean", control: "switch", label: labels.filter_all, labelPlacement: "inline", defaultValue: false },
            ],
            pagination: { enabled: false },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              toolbar: [{ key: "open", label: labels.action_open, icon: "plus", display: "icon", mode: "primary", execution: "signal" }],
              row: [
                { key: "replace", label: labels.action_replace, icon: "edit", display: "icon", execution: "signal" },
                { key: "close", label: labels.action_close, icon: "stop", display: "icon", execution: "signal" },
              ],
            },
          },
          signalRoutes: {
            // One announcement, every dialog and Form listening; each decides by the action's key.
            emits: [
              phiTaxesTableActionRoute("taxes-rates-open-open", IDS.overlayOpen),
              phiTaxesTableActionRoute("taxes-rates-open-replace", IDS.overlayReplace),
              phiTaxesTableActionRoute("taxes-rates-record-replace", IDS.overlayReplaceForm),
              phiTaxesTableActionRoute("taxes-rates-open-close", IDS.overlayClose),
              phiTaxesTableActionRoute("taxes-rates-record-close", IDS.overlayCloseForm),
            ],
            listens: [phiTaxesTableReloadListen("taxes-rates-reload", IDS.widgetRates)],
          },
        },
      },
      {
        id: IDS.widgetRegistrations,
        typeKey: "table",
        label: labels.registrations_title,
        config: {
          source: registrations,
          presentation: {
            title: labels.registrations_title,
            description: labels.registrations_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "jurisdiction", fieldKey: "jurisdiction", title: words.column_jurisdiction, renderer: "code", sizing: { mode: "content" } },
              { key: "kind", fieldKey: "kind", title: labels.column_kind, valueMap: maps.registrationKinds, sizing: { mode: "content" } },
              { key: "taxId", fieldKey: "taxId", title: labels.column_tax_id, renderer: "code", sizing: { mode: "fill", minWidth: 120 } },
              { key: "activeFrom", fieldKey: "activeFrom", title: labels.column_active_from, renderer: "date", sizing: { mode: "content" } },
              { key: "expiresAt", fieldKey: "expiresAt", title: labels.column_expires_at, renderer: "date", sizing: { mode: "content" } },
            ],
            emptyState: { title: labels.registrations_empty_title, description: labels.registrations_empty_text },
            footer: { template: labels.registrations_footer, values: [{ key: "rows", value: { source: "core", fieldKey: "totalRows" } }] },
            controlSize: "small",
          },
          features: {
            filters: [profileFilter],
            pagination: { enabled: false },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              toolbar: [{ key: "add", label: labels.action_add, icon: "plus", display: "icon", mode: "primary", execution: "signal" }],
              row: [{
                key: "end",
                label: labels.action_end,
                icon: "stop",
                display: "icon",
                execution: "signal",
                disabledWhen: { source: "row", valuePath: "ended", operator: "truthy" },
              }],
            },
          },
          signalRoutes: {
            // One announcement, every dialog and Form listening; each decides by the action's key.
            emits: [
              phiTaxesTableActionRoute("taxes-registrations-open-add", IDS.overlayAdd),
              phiTaxesTableActionRoute("taxes-registrations-open-end", IDS.overlayEnd),
              phiTaxesTableActionRoute("taxes-registrations-record-end", IDS.overlayEndForm),
            ],
            listens: [phiTaxesTableReloadListen("taxes-registrations-reload", IDS.widgetRegistrations)],
          },
        },
      },
    ],
    formDialogs: [
      // A proposal changes nothing of the table, so the rates are not read again: it waits on Changes.
      phiTaxesFormDialog({
        nodeKey: "overlayOpen",
        title: labels.open_title,
        openActionKey: "open",
        formId: PHI_TAXES_FORM_IDS.changeOpen,
        submitLabel: labels.propose_submit,
        cancelLabel: words.dialog_cancel,
        savedMessage: labels.proposed_open,
      }),
      phiTaxesFormDialog({
        nodeKey: "overlayReplace",
        title: labels.replace_title,
        openActionKey: "replace",
        formId: PHI_TAXES_FORM_IDS.changeReplace,
        submitLabel: labels.propose_submit,
        cancelLabel: words.dialog_cancel,
        savedMessage: labels.proposed_replace,
        record: { source: rateChange },
      }),
      phiTaxesFormDialog({
        nodeKey: "overlayClose",
        title: labels.close_title,
        openActionKey: "close",
        formId: PHI_TAXES_FORM_IDS.changeClose,
        submitLabel: labels.propose_submit,
        cancelLabel: words.dialog_cancel,
        savedMessage: labels.proposed_close,
        record: { source: rates },
      }),
      phiTaxesFormDialog({
        nodeKey: "overlayAdd",
        title: labels.add_title,
        openActionKey: "add",
        formId: PHI_TAXES_FORM_IDS.registrationAdd,
        submitLabel: labels.add_submit,
        cancelLabel: words.dialog_cancel,
        // Core answers the new ids, a list: nothing in it reads as a value of a sentence.
        savedMessage: labels.registrations_added,
        reloadTableId: IDS.widgetRegistrations,
      }),
      phiTaxesFormDialog({
        nodeKey: "overlayEnd",
        title: labels.end_title,
        openActionKey: "end",
        formId: PHI_TAXES_FORM_IDS.registrationEnd,
        submitLabel: labels.end_submit,
        cancelLabel: words.dialog_cancel,
        savedMessage: labels.registration_ended,
        record: { source: registrations },
        reloadTableId: IDS.widgetRegistrations,
      }),
    ],
  });
}
