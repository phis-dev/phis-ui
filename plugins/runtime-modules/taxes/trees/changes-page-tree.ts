import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_PARAM_KEYS,
  PHI_TAXES_PROFILE_SCOPES,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { PHI_TAXES_STAFF_ACCESS } from "../access";
import { getPhiTaxesChangesPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  phiTaxesFormDialog,
  phiTaxesPageMeta,
  phiTaxesTableActionRoute,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.changes;
const SYNTHETIC_REGION_ID = -602;

const IDS = createPhiTaxesPageIds(PRESET_KEY, [
  "widgetChanges",
  "overlayConfirmOn",
  "overlayConfirmOnForm",
  "overlayReject",
  "overlayRejectForm",
]);

const STATE_COLORS = { proposed: "warning", confirmed: "success", rejected: "default", superseded: "default" } as const;

/**
 * The Accounting page `Changes` of the Taxes Module, for Admin and Accountant: a rates profile's change
 * log (`GET .../profiles/:key/changes`), newest first, a page at a time, filtered by state. Nothing of a
 * rate table changes until a person decides here; the same person may have proposed it (owner, 2026-12-06).
 *
 * - Confirm (row, asks first): applies the change from the day proposed and says how many sales were
 *   recorded at the old row since then -- correcting them is the accountant's decision.
 * - Confirm on another day (row): a Form opening on the day proposed; Core applies it from the day given.
 * - Reject (row): a Form for the reason, which the log keeps.
 *
 * A close is proposed from the row on the Rates page. Opening a row and replacing one need a request of
 * nested fields (`row`, `changes`) that a Form does not send; they wait for that decision.
 */
export async function buildPhiTaxesChangesPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words }] = await Promise.all([
    getPhiTaxesChangesPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const source = {
    providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.changes,
    resourceKey: RESOURCES.changes,
    // The words a Confirm answers with, in the reader's language.
    params: {
      [PHI_TAXES_PARAM_KEYS.confirmedText]: labels.confirmed,
      [PHI_TAXES_PARAM_KEYS.recordedSinceText]: labels.recorded_since,
    },
  };
  const kinds = { open: labels.kind_open, replace: labels.kind_replace, close: labels.kind_close };
  const states = {
    proposed: labels.state_proposed,
    confirmed: labels.state_confirmed,
    rejected: labels.state_rejected,
    superseded: labels.state_superseded,
  };
  const actors = { operator: labels.by_operator, user: labels.by_user, source: labels.by_source };
  const proposedOnly = { source: "row" as const, valuePath: "proposed", operator: "truthy" as const };

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetChanges, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Changes", labels.page_description,
      "Every change of a rates profile's table: proposed by a person or a rate source, confirmed or rejected by a person."),
    sections: [{
      id: IDS.widgetChanges,
      typeKey: "table",
      label: labels.table_label,
      config: {
        source,
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: [
            { key: "kind", fieldKey: "kind", title: labels.column_change, valueMap: kinds, sizing: { mode: "content" } },
            { key: "summary", fieldKey: "summary", title: labels.column_proposal, sizing: { mode: "fill", minWidth: 220 } },
            { key: "effectiveOn", fieldKey: "effectiveOn", title: labels.column_from, renderer: "date", sizing: { mode: "content" } },
            {
              key: "state",
              fieldKey: "state",
              title: labels.column_state,
              renderer: "badge",
              valueMap: states,
              tagColorMap: STATE_COLORS,
              sizing: { mode: "content" },
            },
            {
              key: "proposedBy",
              fieldKey: "proposedBy",
              title: labels.column_proposed_by,
              valueMap: actors,
              secondary: { fieldKey: "proposer" },
              sizing: { mode: "content" },
            },
            { key: "proposedAt", fieldKey: "proposedAt", title: labels.column_proposed, renderer: "datetime", sizing: { mode: "content" } },
            {
              key: "decidedBy",
              fieldKey: "decidedBy",
              title: labels.column_decided_by,
              valueMap: actors,
              secondary: { fieldKey: "decider" },
              sizing: { mode: "content" },
            },
            { key: "decidedAt", fieldKey: "decidedAt", title: labels.column_decided, renderer: "datetime", sizing: { mode: "content" } },
            { key: "reason", fieldKey: "reason", title: labels.column_reason, sizing: { mode: "fill", minWidth: 160 } },
          ],
          emptyState: { title: labels.empty_title, description: labels.empty_text },
          footer: { template: labels.footer, values: [{ key: "rows", value: { source: "core", fieldKey: "pageRows" } }] },
          controlSize: "small",
        },
        features: {
          filters: [
            {
              key: "profile",
              type: "select",
              label: words.filter_profile,
              optionsProvider: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles, params: { scope: PHI_TAXES_PROFILE_SCOPES.rates } },
            },
            { key: "state", type: "select", label: labels.filter_state, options: Object.entries(states).map(([value, label]) => ({ value, label })) },
          ],
          pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
          sorting: { mode: "none" },
          tools: { mode: "self-contained", reload: true },
          actions: {
            row: [
              {
                key: "confirm",
                label: labels.action_confirm,
                icon: "check",
                display: "icon",
                mode: "primary",
                execution: "provider",
                confirm: { title: labels.confirm_title, description: labels.confirm_text, okText: labels.confirm_ok, cancelText: words.confirm_cancel },
              },
              { key: "confirmOn", label: labels.action_confirm_on, icon: "calendar", display: "icon", execution: "signal", visibleWhen: proposedOnly },
              { key: "reject", label: labels.action_reject, icon: "close", display: "icon", mode: "danger", execution: "signal", visibleWhen: proposedOnly },
            ],
          },
        },
        signalRoutes: {
          // One announcement, every dialog and Form listening; each decides by the action's key.
          emits: [
            phiTaxesTableActionRoute("taxes-changes-open-confirm-on", IDS.overlayConfirmOn),
            phiTaxesTableActionRoute("taxes-changes-record-confirm-on", IDS.overlayConfirmOnForm),
            phiTaxesTableActionRoute("taxes-changes-open-reject", IDS.overlayReject),
            phiTaxesTableActionRoute("taxes-changes-record-reject", IDS.overlayRejectForm),
          ],
          listens: [phiTaxesTableReloadListen("taxes-changes-reload", IDS.widgetChanges)],
        },
      },
    }],
    formDialogs: [
      phiTaxesFormDialog({
        nodeKey: "overlayConfirmOn",
        title: labels.confirm_on_title,
        openActionKey: "confirmOn",
        formId: PHI_TAXES_FORM_IDS.changeConfirm,
        submitLabel: labels.confirm_on_submit,
        cancelLabel: words.dialog_cancel,
        // What the plain Confirm says, with the count Core answers (`recordedSince`).
        savedMessage: { template: labels.recorded_since, params: ["recordedSince"], otherwise: labels.confirmed },
        record: { source },
        reloadTableId: IDS.widgetChanges,
      }),
      phiTaxesFormDialog({
        nodeKey: "overlayReject",
        title: labels.reject_title,
        openActionKey: "reject",
        formId: PHI_TAXES_FORM_IDS.changeReject,
        submitLabel: labels.reject_submit,
        cancelLabel: words.dialog_cancel,
        savedMessage: labels.rejected,
        record: { source },
        reloadTableId: IDS.widgetChanges,
      }),
    ],
  });
}
