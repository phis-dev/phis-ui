"use client";

import type { PhiTableWidgetLabels } from "../../../../../components/widgets/label-types/table";
import { PHI_TABLE_WIDGET_DEFAULT_LABELS } from "../../../../../components/widgets/label-types/table";
import { formatPhiTableWidgetLabel } from "../../../../../components/widgets/label-types/table";
import { PHI_LAYOUT } from "../../../../../theme/phi-tokens";
import { PhiNameControl } from "../../../../../components/controls/phi-name-control";
import { PhiDescriptionHint } from "../../../../../components/controls/phi-description-tooltip-icon";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { PhiMultiSelectControl } from "../../../../../components/controls/phi-multi-select-control";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiWidgetFailure } from "../../../../../components/widgets/shared/widget-failure-client";
import { isPhiTableProviderRefusal } from "../../../../../components/widgets/client/shared/phi-table-provider-refusal";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiRenderableBlockRenderMode } from "../../../../../types/renderable-block";
import { usePhiConfirmDialog } from "../../../../../components/controls/phi-confirm-dialog";
import { PhiCascaderControl } from "../../../../../components/controls/phi-cascader-control";
import { PhiCollectionHeaderControl } from "../../../../../components/controls/phi-collection-header-control";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiPopoverControl } from "../../../../../components/controls/phi-popover-control";
import { PhiToolbarControl } from "../../../../../components/controls/phi-toolbar-control";
import { PhiConfirmControl } from "../../../../../components/controls/phi-confirm-control";
import { usePhiControlOptionsProvider } from "../../../../../components/controls/phi-options-provider";
import { PhiSelectControl } from "../../../../../components/controls/phi-select-control";
import { PhiLabeledControl } from "../../../../../components/controls/phi-labeled-control";
import { PhiSwitchControl } from "../../../../../components/controls/phi-switch-control";
import {
  readPhiTableControlValue,
  type PhiTableControlColumn,
  type PhiTableControlRowMove,
} from "../../../../../components/controls/phi-table-control";
import { PhiTextControl } from "../../../../../components/controls/phi-text-control";
import { PhiLink } from "../../../../../components/navigation/phi-link";
import { resolvePhiTableRowActionLink } from "../../../../../helpers/table-action-row-link";
import { PhiIcon } from "../../../../../components/shell/phi-icon";
import { usePhiConfig } from "../../../../../components/root/phi-config-provider";
import { usePhiSignalListener } from "../../../../../components/runtime/runtime-signal-bus";
import { usePhiRuntimePageConditionState } from "../../../../../components/runtime/runtime-page-condition-state";
import { findPhiSignalListenRoute, resolvePhiSignalListenFilter } from "../../../../../helpers/signal-listen-routes";
import { emitPhiSignalCapability, usePhiSignalEmitter, usePhiSignalIdentity } from "../../../../../components/runtime/runtime-signal-identity";
import { usePhiVisualAnchorParts } from "../../../../../components/runtime/runtime-visual-anchors";
import type { PhiVisualAnchorAddress } from "../../../../../types/visual-anchors";
import { usePhiApplicationFeedback } from "../../../../../components/runtime/use-phi-application-feedback";
import { usePhiTableBinding } from "../../../../../components/tables/client/phi-table-binding";
import { usePhiTableBindingParams } from "../../../../../components/tables/client/phi-table-binding-params";
import { PhiTableBindingControl } from "../../../../../components/tables/client/phi-table-binding-control";
import { applyPhiValueLabels, usePhiValueLabels } from "../../../../../components/widgets/client/shared/phi-value-labels";
import { usePhiSearchDraft } from "../../../../../components/widgets/client/shared/phi-search-draft";
import { usePhiTableFilterOptions } from "../../../../../components/tables/client/phi-table-filter-options";
import { fillPhiTableActionText, readPhiTableActionTexts, type PhiTableActionTexts } from "../../../../../components/widgets/client/shared/phi-action-texts";
import {
  isTableQueryNarrowedByReader,
  isTableQueryNarrowedSinceOpened,
  isTableRequiredFilterMissing,
} from "./reader-query";
import {
  listPhiTableConditionFilterKeys,
  pickPhiTableConditionFilterValues,
  resolvePhiTableConditionWidgets,
} from "./condition-state";
import { clearPhiDataDragPayload, readPhiDataDragPayload } from "../../../../../components/runtime/client/phi-data-dnd";
import {
  renderPhiValueContent,
  renderPhiValueWithInfo,
  renderPhiValueWithSecondary,
  renderPhiValueWithLead,
  type PhiRenderedValueLabels,
} from "../../../../../components/widgets/client/shared/phi-rendered-value";
import { formatPhiCountLabel, formatPhiTranslation } from "../../../../../helpers/translation-format";
import {
  readPhiTableFilters,
  readPhiTableQuery,
  readPhiTableRowOptions,
  type PhiTableActionDefinition,
  type PhiTableBindingToolDefinition,
  type PhiTableColumnDefinition,
  type PhiTableFilterDefinition,
  type PhiTableProviderMutationResult,
  type PhiTableProviderActionCapability,
  type PhiTableProviderBindingFieldDefinition,
  type PhiTableProviderFieldDefinition,
  type PhiTableProviderQueryResult,
  type PhiTableQuery,
  type PhiTableRowIdentity,
  type PhiTableSelectedRow,
  type PhiTableSummaryItemDefinition,
  type PhiTableSummaryValue,
  type PhiTableWidgetConfig,
  type PhiTableWidgetState,
} from "../../../../../types/table-widget";
import {
  readPhiTableColumnOrderSignalValue,
  readPhiTableBindingParamsSignalValue,
  readPhiTableExpansionSignalValue,
  readPhiTableActionSignalValue,
  isPhiTableQueryValue,
} from "../../../../../types/table-signal-values";
import {
  collectPhiRuntimeValueConditions,
  combinePhiRuntimeConditionExpressions,
  evaluatePhiRuntimeConditionExpression,
  readPhiRuntimeConditionStateSignalValue,
  type PhiRuntimeConditionExpression,
  type PhiRuntimeConditionSourceValues,
} from "../../../../../types/runtime-condition";
import {
  isPhiControllerSignalAddress,
  type PhiSignalValue,
} from "../../../../../types/signals";
import { resolvePhiButtonIcon } from "../../../../../components/widgets/client/shared/phi-button-icons";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiRevealOnceDialogControl } from "../../../../../components/controls/phi-reveal-once-dialog-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { PhiCompactGroupControl } from "../../../../../components/controls/phi-compact-group-control";
import { PhiDatePickerControl } from "../../../../../components/controls/phi-date-picker-control";
import { usePhiIntlLocale, usePhiIntlRenderedAt, usePhiIntlTimeZone } from "../../../../../components/root/phi-intl-locale";
import { resolvePhiTableLastDays } from "./default-last-days";
import { PHI_GREGORY_CALENDAR_ADAPTER_KEY } from "../../../../../types/calendar-keys";
import type { PhiTemporalValue } from "../../../../../types/calendar";
import { isPhiRecord } from "../../../../../helpers/is-record";

/**
 * The parts of a Table a Tour can point at, as `cms:<instanceId>:<part>` (design/TOURS.md): the filters
 * and search, the toolbar with its add button, the column heads, the actions column, the footer and the
 * pagination. A part the Table does not draw -- no filters, one page -- is simply not found, and the step
 * pointing at it does what its `ifMissing` says.
 */
const PHI_TABLE_VISUAL_ANCHOR_PARTS = ["filters", "toolbar", "header", "row-actions", "footer", "pagination"] as const;

type TableRow = Record<string, unknown>;
type DateRangeValue = { start?: string; end?: string };
/*
 * A select filter holds an option's value as its source names it: the static options are texts, and an
 * Options Provider may name its choices by number -- a category by its id.
 */
type TableFilterValue = string | number | boolean | readonly string[] | readonly number[] | DateRangeValue | undefined;
type ResolvedTableAction = PhiTableActionDefinition;
const PHI_TABLE_ACTION_BUTTON_STYLE = { whiteSpace: "nowrap" } as const;
const PHI_TABLE_ACTION_CLICK_GUARD_STYLE = { display: "inline-flex" } as const;

export type PhiTableWidgetClientProps = {
  config: PhiTableWidgetConfig;
  /** Where this draws, which decides who reads a failure of the source: the author, or only the log. */
  renderMode: PhiRenderableBlockRenderMode;
  externalSearch?: string;
  externalQuery?: PhiTableQuery;
  refreshKey?: string | number;
  onData?: (data: PhiTableProviderQueryResult) => void;
  onMutation?: (result: PhiTableProviderMutationResult) => void;
  onStateChange?: (state: PhiTableWidgetState) => void;
  labels?: PhiTableWidgetLabels;
  onAction?: (event: {
    action: PhiTableActionDefinition;
    row?: TableRow;
    actionValue?: string | number | boolean | readonly string[] | readonly number[] | null;
    selectedRowIdentities?: readonly PhiTableRowIdentity[];
  }) => boolean | void;
};

/** The identity a cell action sends: a non-empty text or a finite number, nothing else. */
function readTableCellActionIdentity(value: unknown): PhiTableRowIdentity | null {
  if (typeof value === "string") return value.trim() ? value : null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function renderTableValue(
  value: unknown,
  column: PhiTableColumnDefinition,
  row: Record<string, unknown> | undefined,
  labels: PhiRenderedValueLabels,
  valueLabels?: Readonly<Record<string, string>>,
  onCellAction?: (identity: PhiTableRowIdentity) => void,
  size?: import("../../../../../types/control").PhiControlSize,
): ReactNode {
  const lead = renderPhiValueWithLead(renderPhiValueContent(value, column.valueLabelsProvider ? applyPhiValueLabels(column, valueLabels) : column, labels), {
    icon: column.iconFieldKey ? row?.[column.iconFieldKey] : undefined,
    image: column.imageFieldKey ? row?.[column.imageFieldKey] : undefined,
  });
  // The cell as a button for the identity another field of the row holds; no such value, no button.
  const cellIdentity = column.cellAction && row && onCellAction
    ? readTableCellActionIdentity(readPhiTableControlValue(row, column.cellAction.identityFieldKey))
    : null;
  const button = cellIdentity == null ? lead : (
    <span style={PHI_TABLE_ACTION_CLICK_GUARD_STYLE} onClick={(event) => event.stopPropagation()}>
      <PhiButtonControl
        size={size}
        type="link"
        style={PHI_TABLE_ACTION_BUTTON_STYLE}
        ariaLabel={String(cellIdentity)}
        label={lead}
        onClick={() => onCellAction?.(cellIdentity)}
      />
    </span>
  );
  // The row's own hint after the value, its text from another field of the row (TABLES.md, "Columns").
  const content = column.info && row
    ? renderPhiValueWithInfo(button, readPhiTableControlValue(row, column.info.fieldKey))
    : button;
  // The second value under it, from another field of the same row (TABLES.md, "Columns").
  const secondary = column.secondary;
  return secondary && row
    ? renderPhiValueWithSecondary(
        content,
        renderPhiValueContent(readPhiTableControlValue(row, secondary.fieldKey), secondary, labels),
      )
    : content;
}

function renderTableSummaryItem(item: PhiTableSummaryItemDefinition, value: PhiTableSummaryValue | undefined) {
  const renderedValue = value == null ? "—" : String(value);
  if (!item.label) return renderedValue;
  return item.labelPlacement === "after"
    ? <>{renderedValue} {item.label}</>
    : <>{item.label} {renderedValue}</>;
}

/** The column heading, followed by its hint where the column has one. */
function buildTableColumnTitle(column: PhiTableColumnDefinition) {
  const heading = buildTableColumnHeading(column);
  if (!column.description) {
    return heading;
  }
  return (
    <PhiFlexControl align="center" gap={4} wrap={false}>
      {heading}
      <PhiDescriptionHint description={column.description} />
    </PhiFlexControl>
  );
}

/**
 * The column heading: its text, its icon, or the icon alone with the text as its name.
 *
 * An icon-only heading keeps the title in the tooltip and in `aria-label`, so a screen reader and a
 * hesitating pointer both still get the word the column was named after.
 */
function buildTableColumnHeading(column: PhiTableColumnDefinition) {
  if (!column.titleIcon) {
    return column.title;
  }
  const icon = <PhiIcon name={column.titleIcon} />;
  if (column.titleDisplay === "icon") {
    return (
      <PhiNameControl name={column.title}>{icon}</PhiNameControl>
    );
  }
  return (
    <PhiFlexControl align="center" gap={4} wrap={false}>
      {icon}
      <span>{column.title}</span>
    </PhiFlexControl>
  );
}

function buildDefaultFilterState(
  filters: readonly PhiTableFilterDefinition[] | undefined,
  now: { timeZone: string; at: number },
) {
  return Object.fromEntries((filters ?? []).flatMap((filter) => {
    if (filter.type === "dateRange" && filter.defaultValue === undefined && filter.defaultLastDays !== undefined) {
      return [[filter.key, resolvePhiTableLastDays(filter.defaultLastDays, now.timeZone, new Date(now.at))]];
    }
    return filter.defaultValue === undefined ? [] : [[filter.key, filter.defaultValue]];
  })) as Record<string, TableFilterValue>;
}

function buildQueryFilters(
  filters: readonly PhiTableFilterDefinition[] | undefined,
  values: Record<string, TableFilterValue>,
) {
  const result: Record<string, import("../../../../../types/table-widget").PhiTableQueryValue> = {};
  for (const filter of filters ?? []) {
    const value = values[filter.key];
    if (filter.type === "dateRange") {
      const range = isPhiRecord(value) ? value : null;
      const start = typeof range?.start === "string" ? range.start : "";
      const end = typeof range?.end === "string" ? range.end : "";
      if (start) result[filter.startKey] = start;
      if (end) result[filter.endKey] = end;
    } else if (
      (typeof value === "string" && value !== "") ||
      typeof value === "boolean" ||
      (Array.isArray(value) && value.length > 0)
    ) {
      result[filter.key] = Array.isArray(value) ? value.slice() : value;
    }
  }
  return result;
}

/** A date filter's stored "YYYY-MM-DD" as the picker's date value; anything else is no date. */
function toTableDateTemporal(value: unknown): PhiTemporalValue | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? { kind: "date", value: { calendar: "gregory", isoDate: value } }
    : null;
}

/** The picker's date as the filter's "YYYY-MM-DD"; a cleared date is "". */
function readTableDateIso(value: PhiTemporalValue | null): string {
  return value?.kind === "date" ? value.value.isoDate : "";
}

/** A multiple select filter's values, all of one kind as the query holds a list. */
function readTableFilterChoices(value: unknown): readonly string[] | readonly number[] {
  if (!Array.isArray(value)) return [];
  const numbers = value.filter((entry): entry is number => typeof entry === "number" && Number.isFinite(entry));
  return numbers.length > 0 && numbers.length === value.length
    ? numbers
    : value.filter((entry): entry is string => typeof entry === "string");
}

function readTableFilterValue(
  filter: PhiTableFilterDefinition,
  filters: PhiTableQuery["filters"],
): TableFilterValue {
  if (filter.type === "dateRange") {
    const start = filters?.[filter.startKey];
    const end = filters?.[filter.endKey];
    return {
      start: typeof start === "string" ? start : "",
      end: typeof end === "string" ? end : "",
    };
  }
  const value = filters?.[filter.key];
  if (filter.type === "boolean") return typeof value === "boolean" ? value : undefined;
  if (filter.type === "select" && filter.multiple) return readTableFilterChoices(value);
  if (filter.type === "select" && typeof value === "number" && Number.isFinite(value)) return value;
  return typeof value === "string" ? value : undefined;
}

function updateTableQueryFilters(
  current: PhiTableQuery["filters"],
  filter: PhiTableFilterDefinition,
  value: TableFilterValue,
) {
  const next = { ...(current ?? {}) };
  if (filter.type === "dateRange") {
    const range = isPhiRecord(value) ? value : {};
    const start = typeof range.start === "string" ? range.start : "";
    const end = typeof range.end === "string" ? range.end : "";
    if (start) next[filter.startKey] = start;
    else delete next[filter.startKey];
    if (end) next[filter.endKey] = end;
    else delete next[filter.endKey];
    return next;
  }
  if (
    (typeof value === "string" && value !== "") ||
    (typeof value === "number" && Number.isFinite(value)) ||
    typeof value === "boolean" ||
    (Array.isArray(value) && value.length > 0)
  ) {
    next[filter.key] = Array.isArray(value) ? value.slice() : value;
  } else {
    delete next[filter.key];
  }
  return next;
}

function readRowIdentity(row: TableRow, path: string): PhiTableRowIdentity | null {
  const value = readPhiTableControlValue(row, path);
  return typeof value === "string" || (typeof value === "number" && Number.isFinite(value)) ? value : null;
}

type PhiTableConditionSources = Omit<PhiRuntimeConditionSourceValues, "row">;

function findMatchingCondition(
  row: TableRow | null,
  expression: PhiRuntimeConditionExpression | undefined,
  sources: PhiTableConditionSources,
) {
  if (!expression) return null;
  const result = evaluatePhiRuntimeConditionExpression(expression, { ...sources, row });
  if (result === "not-matched") return null;
  return collectPhiRuntimeValueConditions(expression).find((condition) =>
    condition.reason && evaluatePhiRuntimeConditionExpression(condition, { ...sources, row }) === "matched") ?? expression;
}

function matchesAllConditions(
  row: TableRow | null,
  expression: PhiRuntimeConditionExpression | undefined,
  sources: PhiTableConditionSources,
) {
  return !expression || evaluatePhiRuntimeConditionExpression(expression, { ...sources, row }) === "matched";
}

function resolveTableActions(
  definitions: readonly PhiTableActionDefinition[] | undefined,
  capabilities: readonly PhiTableProviderActionCapability[] | undefined,
): ResolvedTableAction[] {
  const byKey = new Map(capabilities?.map((capability) => [capability.key, capability]) ?? []);
  const result: ResolvedTableAction[] = [];
  for (const definition of definitions ?? []) {
    if (definition.execution !== "provider") { result.push(definition); continue; }
    const capability = byKey.get(definition.key);
    if (!capability) continue;
    result.push({
      ...definition,
      visibleWhen: combinePhiRuntimeConditionExpressions("all", [capability.visibleWhen, definition.visibleWhen]),
      disabledWhen: combinePhiRuntimeConditionExpressions("any", [capability.disabledWhen, definition.disabledWhen]),
    });
  }
  return result;
}

/** The Table's own search box and the most a single select filter takes: 233, a step of the 144/233/377 sequence (owner, 2026-12-17). */
const PHI_TABLE_SEARCH_WIDTH = 233;

export function PhiTableWidgetClient({
  config: inputConfig,
  renderMode,
  externalSearch,
  externalQuery,
  refreshKey,
  onData,
  onMutation,
  onStateChange,
  labels = PHI_TABLE_WIDGET_DEFAULT_LABELS,
  onAction,
}: PhiTableWidgetClientProps) {
  const { token } = usePhiConfig();
  const { showMessage } = usePhiApplicationFeedback();
  /*
   * A signal can ask this Table to run an action that wants an answer first, and a signal has no
   * button on screen to hang a Popconfirm on. The Dialog is drawn by this Widget rather than asked
   * of `App.useApp()`, so that no page pays for Ant Design's message, notification and modal
   * runtimes just in case somebody one day asks a question.
   */
  const { confirm, confirmDialog } = usePhiConfirmDialog();
  const configKey = JSON.stringify(inputConfig);
  const config = useMemo(() => JSON.parse(configKey) as PhiTableWidgetConfig, [configKey]);
  const { presentation, features, source } = config;
  // One Options Provider names the values of every column that declares it (`valueLabelsProvider`), asked once.
  const valueLabels = usePhiValueLabels(presentation.columns.find((column) => column.valueLabelsProvider)?.valueLabelsProvider);
  /*
   * What the reader set, tagged with the configuration it was set against (`usePhiTableBindingParams`).
   * A Builder edit of the configured params or columns is a new starting point; the reader's earlier
   * choice belonged to the old one and would otherwise outlive it -- an order missing the new column,
   * which every reorder then refused.
   */
  const configuredBindingParams = useMemo<Record<string, unknown>>(
    () => isPhiRecord(source?.params) ? source.params : {},
    [source],
  );
  const { bindingParams, changeBindingParams } = usePhiTableBindingParams(configuredBindingParams);
  const resolvedSource = useMemo(() => source ? { ...source, params: bindingParams } : null, [bindingParams, source]);
  const resolvedControlSize = presentation.controlSize ??
    (features.tools?.mode !== "external" ? "small" : undefined);
  const siteTimeZone = usePhiIntlTimeZone();
  const readerLocale = usePhiIntlLocale();
  const renderedAt = usePhiIntlRenderedAt();
  const initialQuery = config.initialQuery ?? {};
  const defaultSorts = initialQuery.sorts ?? features.sorting?.defaultSorts ?? [];
  const initialFilters = {
    ...buildQueryFilters(features.filters, buildDefaultFilterState(features.filters, { timeZone: siteTimeZone, at: renderedAt })),
    ...(initialQuery.filters ?? {}),
  };
  const [searchDraft, setSearchDraft] = useState(initialQuery.search ?? "");
  const [openedFilters] = useState(initialFilters);
  // A value an action answered to be shown once (`reveal`), held only while its Dialog is open.
  const [revealed, setRevealed] = useState<{ title: string; description?: string; value: string } | null>(null);
  const [conditionControllerStates, setConditionControllerStates] = useState<
    Record<string, Record<string, unknown>>
  >({});
  const conditionPage = usePhiRuntimePageConditionState();
  const configuredColumnOrder = useMemo(
    () => presentation.columns.filter((column) => !column.hidden).map((column) => column.key),
    [presentation.columns],
  );
  const columnOrderSeed = configuredColumnOrder.join("\u0000");
  const [chosenColumnOrder, setChosenColumnOrder] =
    useState<{ seed: string; order: readonly string[] } | null>(null);
  const columnOrder = chosenColumnOrder?.seed === columnOrderSeed
    ? chosenColumnOrder.order
    : configuredColumnOrder;
  const signalIdentity = usePhiSignalIdentity();
  usePhiVisualAnchorParts(
    signalIdentity.receiver?.startsWith("cms:") ? signalIdentity.receiver as PhiVisualAnchorAddress : null,
    PHI_TABLE_VISUAL_ANCHOR_PARTS,
  );
  const emitSignal = usePhiSignalEmitter(signalIdentity.sender);
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);
  /*
   * `correlationId` is the exchange this output belongs to: present when the Table is answering a
   * signal it received, absent when the operator drove it from the Table itself, which begins one.
   */
  const emitCapability = useCallback((
    capabilityId: string,
    value: PhiSignalValue,
    correlationId?: string,
  ) => emitPhiSignalCapability(emitSignal, emitRoutes, capabilityId, value, correlationId), [emitRoutes, emitSignal]);
  const binding = usePhiTableBinding({
    source: resolvedSource,
    initialQuery: { ...initialQuery, sorts: defaultSorts, filters: initialFilters },
    externalQuery,
    fixedFilters: config.fixedFilters,
    externalSearch,
    defaultPageSize: features.pagination?.pageSize ?? 20,
    refreshKey,
    preserveSelectedRowIdentities: features.rowSelection?.preserveSelectedRowIdentities,
    initialExpandedRowIdentities: features.structure?.mode === "tree"
      ? features.structure.defaultExpandedRowIdentities ?? initialQuery.expandedRowIdentities ?? []
      : [],
    onData,
    onMutation: (result) => {
      onMutation?.(result);
      /*
       * What the Provider has to say about what it just did.
       *
       * A rejected mutation already speaks -- its message becomes the Table's error. An accepted one
       * had no way to, so an action whose whole purpose is to find something out (test a connection,
       * check a reference) finished in silence and left the reader guessing whether it ran.
       *
       * The Provider decides whether there is anything to say: no `message`, no announcement. That is
       * also why this hangs on the mutation and not on the reload that may follow it -- a Table that
       * spoke every time it refetched would say nothing worth reading.
       */
      if (result.status === "accepted" && result.message?.trim()) {
        showMessage({ level: "info", content: result.message.trim() });
      }
      // A value shown once never leaves the Table: the result goes on without it.
      const { revealValue: _shownOnce, ...announced } = result;
      emitCapability("mutationChange", announced as unknown as Record<string, unknown>);
    },
  });
  const {
    resource,
    bindingError,
    rows,
    total,
    hasMore,
    summary,
    loading,
    error,
    queryError,
    query,
    resolvedQuery,
    setQuery,
    changePage,
    selectedRowIdentities,
    setSelectedRowIdentities,
    expandedRowIdentities,
    setExpandedRowIdentities,
    reload,
    revalidate,
    executeAction,
    commitField,
    commitRow,
    isFieldMutationPending,
    moveRow,
    drop,
  } = binding;
  /*
   * What a condition on this Table can read besides its row: the Controllers that answered, the address
   * the Page was opened at -- the one a Page Widget can always read, where an Area Controller can only be
   * asked by mounting it at Page scope -- and the Table's own state, under its own address as a `widget`
   * condition reads a Widget's (`condition-state.ts`).
   */
  const conditionSender = signalIdentity.sender;
  const conditionFilterKeys = useMemo(() => listPhiTableConditionFilterKeys(features.filters), [features.filters]);
  const conditionFilters = useMemo(
    () => pickPhiTableConditionFilterValues(query.filters, conditionFilterKeys),
    [conditionFilterKeys, query.filters],
  );
  const conditionSources = useMemo<PhiTableConditionSources>(
    () => ({
      controllers: conditionControllerStates,
      page: conditionPage,
      widgets: resolvePhiTableConditionWidgets(conditionSender, total, conditionFilters),
    }),
    [conditionControllerStates, conditionFilters, conditionPage, conditionSender, total],
  );
  const toolbarActions = useMemo(() => resolveTableActions(features.actions?.toolbar, resource?.actions), [features.actions?.toolbar, resource?.actions]);
  const rowActions = useMemo(() => resolveTableActions(features.actions?.row, resource?.actions), [features.actions?.row, resource?.actions]);
  const bulkActions = useMemo(() => resolveTableActions(features.actions?.bulk, resource?.actions), [features.actions?.bulk, resource?.actions]);
  const configuredBindingFields = useMemo(() => (features.tools?.bindingFields ?? []).flatMap((tool) => {
    const field = resource?.bindingFields?.find((candidate) => candidate.key === tool.key);
    return field ? [{ field, tool }] : [];
  }), [features.tools?.bindingFields, resource?.bindingFields]);
  const emitStateChange = useEffectEvent((state: PhiTableWidgetState) => onStateChange?.(state));
  const conditionControllerAddresses = useMemo(() => new Set(
    [
      ...toolbarActions,
      ...rowActions,
      ...bulkActions,
    ].flatMap((action) => [action.visibleWhen, action.disabledWhen])
      .concat(presentation.columns.flatMap((column) => [column.editor?.disabledWhen, column.visibleWhen]))
      .concat(resource?.fields.map((field) => field.mutableWhen) ?? [])
      .concat([features.rowSelection?.disabledWhen])
      .concat([features.editing?.disabledWhen])
      .concat([presentation.row?.mutedWhen, presentation.row?.strongWhen])
      .flatMap(collectPhiRuntimeValueConditions)
      .flatMap((condition) => condition.source === "controller" && condition.controllerAddress
        ? [condition.controllerAddress]
        : []),
  ), [bulkActions, features.editing?.disabledWhen, features.rowSelection?.disabledWhen, presentation.columns, presentation.row?.mutedWhen, presentation.row?.strongWhen, resource?.fields, rowActions, toolbarActions]);

  const effectiveLoading = loading && !bindingError;

  useEffect(() => {
    if (features.search?.enabled !== true || query.search === searchDraft) return undefined;
    const timer = window.setTimeout(() => {
      setQuery((current) => ({ ...current, page: 1, cursor: null, search: searchDraft }));
    }, features.search.debounceMs ?? 250);
    return () => window.clearTimeout(timer);
  }, [features.search?.debounceMs, features.search?.enabled, query.search, searchDraft, setQuery]);

  const updateColumnOrder = useCallback((next: readonly string[], correlationId?: string) => {
    const known = new Set(configuredColumnOrder);
    if (next.length !== known.size || next.some((key) => !known.has(key)) || new Set(next).size !== next.length) return;
    setChosenColumnOrder({ seed: columnOrderSeed, order: next });
    emitCapability("columnsChange", { columnOrder: [...next] }, correlationId);
  }, [columnOrderSeed, configuredColumnOrder, emitCapability]);

  const updateExpandedRows = useCallback((next: readonly PhiTableRowIdentity[], correlationId?: string) => {
    setExpandedRowIdentities(next);
    emitCapability("expansionChange", { expandedRowIdentities: [...next] }, correlationId);
  }, [emitCapability, setExpandedRowIdentities]);

  /*
   * The named fields of the selected rows (`rowSelection.emitFields`). A row kept selected from another
   * page keeps what was last read of it, so turning the page does not announce a different selection.
   */
  const emitFields = features.rowSelection?.emitFields;
  const rowIdentityPath = resource?.rowIdentityPath ?? "id";
  const knownSelectedRowsRef = useRef(new Map<string, PhiTableSelectedRow>());
  const emittedSelectedRowsRef = useRef<string | null>(null);
  const emittedSelectionRef = useRef("[]");
  const seenSelectionRef = useRef("[]");
  const readSelectedRows = useCallback((identities: readonly PhiTableRowIdentity[]) => {
    if (!emitFields || emitFields.length === 0) return undefined;
    const known = knownSelectedRowsRef.current;
    const selectedRows = identities.flatMap((rowIdentity) => {
      const row = rows.find((candidate) => String(readRowIdentity(candidate, rowIdentityPath)) === String(rowIdentity));
      if (!row) {
        const last = known.get(String(rowIdentity));
        return last ? [last] : [];
      }
      return [{
        rowIdentity,
        values: Object.fromEntries(emitFields.map((field) => {
          const value = readPhiTableControlValue(row, field);
          return [field, isPhiTableQueryValue(value) ? value : null];
        })),
      }];
    });
    knownSelectedRowsRef.current = new Map(selectedRows.map((row) => [String(row.rowIdentity), row]));
    return selectedRows;
  }, [emitFields, rowIdentityPath, rows]);
  const emitSelection = useCallback((identities: readonly PhiTableRowIdentity[], correlationId?: string) => {
    const selectedRows = readSelectedRows(identities);
    emittedSelectedRowsRef.current = JSON.stringify(selectedRows ?? null);
    emittedSelectionRef.current = JSON.stringify(identities);
    emitCapability("selectionChange", {
      selectedRowIdentities: [...identities],
      ...(selectedRows ? { selectedRows } : {}),
    }, correlationId);
  }, [emitCapability, readSelectedRows]);

  const updateSelection = useCallback((next: readonly PhiTableRowIdentity[], correlationId?: string) => {
    setSelectedRowIdentities(next);
    emitSelection(next, correlationId);
  }, [emitSelection, setSelectedRowIdentities]);

  /*
   * Whatever changes the selection is announced here: a turned page, a binding tool or another source
   * clears it without going through `updateSelection`, and a receiver would still act on the old rows.
   * The same selection is also said again once what it carries has changed -- a row retired and read
   * back -- so a receiver that disables something on a field of it does not act on the old value.
   */
  useEffect(() => {
    // An effect still pending from before a press holds the older selection; only a new one is news.
    const selection = JSON.stringify(selectedRowIdentities);
    const changed = seenSelectionRef.current !== selection;
    seenSelectionRef.current = selection;
    if (selection === emittedSelectionRef.current) {
      if (!emitFields || emitFields.length === 0 || selectedRowIdentities.length === 0) return;
      const selectedRows = readSelectedRows(selectedRowIdentities);
      if (JSON.stringify(selectedRows ?? null) === emittedSelectedRowsRef.current) return;
    } else if (!changed) {
      return;
    }
    emitSelection(selectedRowIdentities);
  }, [emitFields, emitSelection, readSelectedRows, selectedRowIdentities]);

  /* A change to the params; the same params again change nothing and hand nothing on. */
  const updateBindingParams = useCallback((patch: Record<string, unknown>, correlationId?: string) => {
    const next = changeBindingParams(patch);
    if (!next) return;
    setQuery((current) => ({ ...current, page: 1, cursor: null }));
    setSelectedRowIdentities([]);
    setExpandedRowIdentities([]);
    emitCapability("bindingParamsChange", {
      params: Object.fromEntries(configuredBindingFields.flatMap(({ field }) => {
        const value = next[field.key];
        return value == null || typeof value === "string" || typeof value === "boolean" ||
          typeof value === "number" && Number.isFinite(value) ||
          Array.isArray(value) && value.every((entry) => typeof entry === "string" || typeof entry === "number" && Number.isFinite(entry))
          ? [[field.key, value]]
          : [];
      })),
    }, correlationId);
  }, [changeBindingParams, configuredBindingFields, emitCapability, setExpandedRowIdentities, setQuery, setSelectedRowIdentities]);

  useEffect(() => {
    if (!resource?.bindingFields?.length) return;
    const defaults: Record<string, unknown> = {};
    for (const field of resource.bindingFields) {
      if (bindingParams[field.key] === undefined && field.defaultValue !== undefined) {
        defaults[field.key] = field.defaultValue;
      }
    }
    if (Object.keys(defaults).length === 0) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) updateBindingParams(defaults);
    });
    return () => { cancelled = true; };
  }, [bindingParams, resource?.bindingFields, updateBindingParams]);

  const activateAction = useCallback((
    action: ResolvedTableAction,
    row?: TableRow,
    identities: readonly PhiTableRowIdentity[] = [],
    actionValue?: string | number | boolean | readonly string[] | readonly number[] | null,
    correlationId?: string,
    /*
     * The row a signal named, which need not be on the loaded page: the identity is what the action
     * acts on, so it is carried as sent rather than looked up among the rows that happen to be shown.
     */
    requestedRowIdentity?: PhiTableRowIdentity | null,
  ) => {
    if (onAction?.({ action: action as PhiTableActionDefinition, row, actionValue, selectedRowIdentities: identities }) === true) return;
    const rowIdentity = requestedRowIdentity !== undefined
      ? requestedRowIdentity
      : row && resource ? readRowIdentity(row, resource.rowIdentityPath) : null;
    const signalValue = {
      actionKey: action.key,
      rowIdentity,
      selectedRowIdentities: [...identities],
      ...(actionValue === undefined ? null : { actionValue }),
    };
    if (action.execution === "signal") {
      emitCapability("actionActivate", signalValue, correlationId);
      return;
    }
    if (action.execution === "link") return;
    if (!resource) return;
    // Read at the press: the answer may come after another row was pressed, and the Dialog names its own.
    const texts = readPhiTableActionTexts({ action, row, identity: rowIdentity ?? identities.length, locale: readerLocale, timeZone: siteTimeZone });
    void executeAction({
      kind: "action",
      actionKey: action.key,
      rowIdentity,
      selectedRowIdentities: identities,
      actionValue,
      query: resolvedQuery,
    }).then((result) => {
      if (action.reveal && result.status === "accepted" && typeof result.revealValue === "string" && result.revealValue) {
        setRevealed({
          title: fillPhiTableActionText(action.reveal.title, texts),
          description: fillPhiTableActionText(action.reveal.description, texts),
          value: result.revealValue,
        });
      }
    }).catch(() => undefined);
  }, [emitCapability, executeAction, onAction, readerLocale, resolvedQuery, resource, siteTimeZone]);

  usePhiSignalListener(useCallback((signal) => {
    const route = findPhiSignalListenRoute(listenRoutes, signal, signalIdentity.receiver);
    if (!route) return;
    if (route.capabilityId === "searchChange" && typeof signal.value === "string") {
      setSearchDraft(signal.value);
      setQuery((current) => ({ ...current, page: 1, cursor: null, search: signal.value as string }));
    } else if (route.capabilityId === "searchClear") {
      setSearchDraft("");
      setQuery((current) => ({ ...current, page: 1, cursor: null, search: "" }));
    } else if (route.capabilityId === "queryChange") {
      const next = readPhiTableQuery(signal.value);
      if (next) setQuery(next);
    } else if (route.capabilityId === "filtersChange") {
      const filters = readPhiTableFilters(signal.value);
      if (filters) setQuery((current) => ({ ...current, page: 1, cursor: null, filters }));
    } else if (route.capabilityId === "bindingParamsChange") {
      const next = readPhiTableBindingParamsSignalValue(signal.value);
      if (next) updateBindingParams(next.params, signal.correlationId);
    } else if (route.capabilityId === "reload") {
      // Told from outside that the data moved on: the rows stay while they are read again.
      revalidate();
    } else if (route.capabilityId === "selectionClear") {
      updateSelection([], signal.correlationId);
    } else if (route.capabilityId === "columnsChange") {
      const next = readPhiTableColumnOrderSignalValue(signal.value);
      if (next) updateColumnOrder(next.columnOrder, signal.correlationId);
    } else if (route.capabilityId === "expansionChange") {
      const next = readPhiTableExpansionSignalValue(signal.value);
      if (next) updateExpandedRows(next.expandedRowIdentities, signal.correlationId);
    } else if (route.capabilityId === "actionActivate") {
      const request = readPhiTableActionSignalValue(signal.value);
      if (!request) return;
      const action = [
        ...toolbarActions,
        ...rowActions,
        ...bulkActions,
      ].find((candidate) => candidate.key === request.actionKey);
      if (!action) return;
      const row = request.rowIdentity == null || !resource
        ? undefined
        : rows.find((candidate) => String(readPhiTableControlValue(candidate, resource.rowIdentityPath)) === String(request.rowIdentity));
      const execute = () => activateAction(
        action,
        row,
        request.selectedRowIdentities ?? [],
        request.actionValue,
        signal.correlationId,
        request.rowIdentity ?? null,
      );
      if (action.confirm) {
        const texts = readPhiTableActionTexts({
          action, row, identity: request.rowIdentity ?? request.selectedRowIdentities.length, locale: readerLocale, timeZone: siteTimeZone,
        });
        confirm({
          title: fillPhiTableActionText(action.confirm.title, texts),
          content: fillPhiTableActionText(action.confirm.description, texts),
          confirmLabel: action.confirm.okText,
          cancelLabel: action.confirm.cancelText,
          danger: action.mode === "danger",
          onConfirm: execute,
        });
      } else {
        execute();
      }
    } else if (
      route.capabilityId === "conditionStateChange" &&
      isPhiControllerSignalAddress(signal.sender) &&
      conditionControllerAddresses.has(signal.sender)
    ) {
      const next = readPhiRuntimeConditionStateSignalValue(signal.value);
      if (next) {
        setConditionControllerStates((current) => ({ ...current, [signal.sender!]: next.state }));
      }
    }
  }, [activateAction, bulkActions, conditionControllerAddresses, confirm, listenRoutes, readerLocale, resource, revalidate, rowActions, rows, setQuery, signalIdentity.receiver, siteTimeZone, toolbarActions, updateBindingParams, updateColumnOrder, updateExpandedRows, updateSelection]), useMemo(() => resolvePhiSignalListenFilter(listenRoutes), [listenRoutes]), signalIdentity.receiver);

  useEffect(() => {
    if (conditionControllerAddresses.size > 0) {
      emitCapability("conditionStateRequest", null);
    }
  }, [conditionControllerAddresses, emitCapability]);

  useEffect(() => {
    emitCapability("queryChange", resolvedQuery as Record<string, unknown>);
  }, [emitCapability, resolvedQuery]);

  useEffect(() => {
    const state: PhiTableWidgetState = {
      total: total ?? undefined,
      page: resolvedQuery.page,
      pageSize: resolvedQuery.pageSize,
      loading: effectiveLoading,
      errorCode: error?.code ?? null,
      query: resolvedQuery,
      bindingParams,
      selectedRowIdentities,
      columnOrder,
      expandedRowIdentities,
    };
    emitStateChange(state);
    emitCapability("stateChange", state as unknown as Record<string, unknown>);
  }, [bindingParams, columnOrder, effectiveLoading, emitCapability, error?.code, expandedRowIdentities, resolvedQuery, selectedRowIdentities, total]);

  const columns = useMemo<PhiTableControlColumn<TableRow>[]>(() => {
    // A column's `visibleWhen` is one answer for every row: the Table's own state, a Controller, the Page.
    const result: PhiTableControlColumn<TableRow>[] = presentation.columns.filter((column) =>
      !column.hidden && matchesAllConditions(null, column.visibleWhen, conditionSources)).map((column) => ({
      key: column.key,
      title: buildTableColumnTitle(column),
      fieldPath: column.fieldKey,
      sortField: column.sortField,
      sizing: column.sizing,
      align: column.align,
      fixed: column.sticky,
      ellipsis: column.ellipsis,
      sortable: column.sortable,
      editor: column.editor && features.editing?.mode === "cell"
        ? (() => {
            const field = resource?.fields.find((candidate) => candidate.key === column.fieldKey);
            return field && field.type !== "json"
              ? {
                  type: field.type,
                  control: column.editor?.control,
                  required: field.required,
                  disabled: loading,
                  constraints: field.constraints,
                  options: column.editor?.options ?? field.options,
                  prefix: column.editor?.prefix,
                }
              : undefined;
          })()
        : undefined,
      isEditorDisabled: column.editor && features.editing?.mode === "cell"
        ? (row) => {
            const field = resource?.fields.find((candidate) => candidate.key === column.fieldKey);
            return Boolean(findMatchingCondition(
              row,
              combinePhiRuntimeConditionExpressions("any", [
                features.editing?.disabledWhen,
                column.editor?.disabledWhen,
              ]),
              conditionSources,
            )) || !matchesAllConditions(row, field?.mutableWhen, conditionSources);
          }
        : undefined,
      isEditorLoading: column.editor && features.editing?.mode === "cell" && resource
        ? (row) => {
            const rowIdentity = readRowIdentity(row, resource.rowIdentityPath);
            return rowIdentity != null && isFieldMutationPending(rowIdentity, column.fieldKey);
          }
        : undefined,
      resolveEditorOptions: column.editor && features.editing?.mode === "cell"
        ? (() => {
            const field = resource?.fields.find((candidate) => candidate.key === column.fieldKey);
            return field?.rowOptionsPath ? (row: Record<string, unknown>) => readPhiTableRowOptions(row, field) : undefined;
          })()
        : undefined,
      onCommit: column.editor && features.editing?.mode === "cell" && resource ? (row, originalValue, proposedValue) => {
        const rowIdentity = readRowIdentity(row, resource.rowIdentityPath);
        if (rowIdentity == null) return;
        return commitField({
          kind: "field",
          rowIdentity,
          fieldKey: column.fieldKey,
          originalValue,
          proposedValue,
        }).then((result) => result.status !== "rejected", () => false);
      } : undefined,
      render: (value: unknown, row) => renderTableValue(
        value,
        column,
        row,
        labels,
        valueLabels,
        column.cellAction
          ? (identity) => activateAction(
              { key: column.cellAction!.actionKey, label: column.title, execution: "signal" },
              row,
              [],
              undefined,
              undefined,
              identity,
            )
          : undefined,
        resolvedControlSize,
      ),
    }));
    if (rowActions.length || features.rowReordering?.enabled) {
      result.push({
        key: "__actions__",
        role: "actions",
        fieldPath: resource?.rowIdentityPath ?? "id",
        title: labels.actions,
        fixed: "right",
        sizing: { mode: "content" },
        render: (_value, row) => {
          const renderedActions = rowActions.map((action) => {
              if (!matchesAllConditions(row, action.visibleWhen, conditionSources)) return null;
              const disabled = findMatchingCondition(row, action.disabledWhen, conditionSources);
              return (
                <TableAction
                  key={action.key}
                  action={resolvePhiTableRowActionLink(action, action.hrefPath ? readPhiTableControlValue(row, action.hrefPath) : undefined)}
                  disabled={Boolean(disabled)}
                  disabledReason={disabled && "reason" in disabled ? disabled.reason : undefined}
                  texts={readPhiTableActionTexts({
                    action, row, identity: resource ? readRowIdentity(row, resource.rowIdentityPath) : null, locale: readerLocale, timeZone: siteTimeZone,
                  })}
                  size={resolvedControlSize}
                  onActivate={() => activateAction(action, row)}
                />
              );
            });
          return features.actions?.rowLayout === "spaced"
            ? <PhiFlexControl align="center" gap="small" style={{ display: "inline-flex" }}>{renderedActions}</PhiFlexControl>
            : <PhiCompactGroupControl>{renderedActions}</PhiCompactGroupControl>;
        },
      });
    }
    return result;
  }, [activateAction, commitField, conditionSources, features.actions?.rowLayout, features.editing?.disabledWhen, features.editing?.mode, features.rowReordering?.enabled, isFieldMutationPending, labels, loading, presentation.columns, valueLabels, readerLocale, resolvedControlSize, resource, rowActions, siteTimeZone]);

  const resolveSummaryValue = useCallback((item: PhiTableSummaryItemDefinition): PhiTableSummaryValue | undefined => {
    if (item.value.source === "provider") return summary[item.value.fieldKey];
    // Without a count the Provider gives, there is none to show: the rows of this page are not it.
    if (item.value.fieldKey === "totalRows") return total ?? undefined;
    if (item.value.fieldKey === "pageRows") return rows.length;
    if (item.value.fieldKey === "selectedRows") return selectedRowIdentities.length;
    if (item.value.fieldKey === "page") return resolvedQuery.page ?? 1;
    if (total == null) return undefined;
    const pageSize = resolvedQuery.pageSize ?? rows.length;
    return pageSize > 0 ? Math.ceil(total / pageSize) : 0;
  }, [resolvedQuery.page, resolvedQuery.pageSize, rows.length, selectedRowIdentities.length, summary, total]);
  const footer = useMemo(() => {
    if (presentation.header === false) return undefined;
    // A Table with a header always ends in its bar (owner, 2026-12-09): `footerOmitted` only says why there is
    // nothing to count, and the bar then closes the Table empty, as tall as its rounded corner.
    if (!presentation.footer || presentation.footerOmitted) return { content: "" };
    // The first variant whose value holds says the line instead; see `PhiTableFooterVariant`.
    const variant = presentation.footer.variants?.find(({ when }) => {
      const held = Boolean(resolveSummaryValue({ key: "when", value: when.value }));
      return when.operator === "truthy" ? held : !held;
    });
    const template = variant?.template ?? presentation.footer.template;
    const values = (variant ? variant.values ?? [] : presentation.footer.values).map((binding) => {
      const value = resolveSummaryValue({ key: binding.key, value: binding.value });
      return typeof value === "number" ? value : value == null ? "—" : String(value);
    });
    // A count label counts `%1`; what is no number reads `other`. The further tokens are filled after.
    const count = values[0];
    const sentence = typeof template === "string"
      ? template
      : typeof count === "number" ? formatPhiCountLabel(template, count, readerLocale) : template.other;
    // An empty line keeps the Table's closing bar.
    return {
      align: presentation.footer.align,
      content: sentence.trim() ? formatPhiTranslation(sentence, values) : "",
    };
  }, [presentation.footer, presentation.footerOmitted, presentation.header, readerLocale, resolveSummaryValue]);
  const tableSummary = useMemo(() => presentation.summary ? {
    ...presentation.summary,
    rows: presentation.summary.rows.map((row) => ({
      key: row.key,
      cells: row.cells.map((cell) => ({
        key: cell.key,
        columnKey: cell.columnKey,
        throughColumnKey: cell.throughColumnKey,
        align: cell.align,
        content: renderTableSummaryItem(cell.item, resolveSummaryValue(cell.item)),
      })),
    })),
  } : undefined, [presentation.summary, resolveSummaryValue]);

  const structure = features.structure?.mode === "tree" ? features.structure : null;
  const childAcceptanceField = resource?.hierarchy?.canAcceptChildrenField;
  /*
   * Held, not written inline: the Control builds its columns from these, and a new object on every render
   * -- every keystroke in the search box -- built them again.
   */
  const treeControl = useMemo(() => structure ? {
    parentRowIdentityPath: structure.parentRowIdentityPath,
    expandColumnKey: structure.expandColumnKey,
    expandedRowIdentities,
    expandRowByClick: structure.expandRowByClick,
    indentSize: structure.indentSize,
    expandLabel: labels.expandRow,
    collapseLabel: labels.collapseRow,
    onExpandedRowIdentitiesChange: updateExpandedRows,
  } : undefined, [expandedRowIdentities, labels, structure, updateExpandedRows]);
  // Rows are moved in their own order only; while a query narrows or sorts them, moving is off.
  const rowOrderQueryActive = Boolean(resolvedQuery.search?.trim()) ||
    (resolvedQuery.sorts?.length ?? 0) > 0 ||
    Object.values(resolvedQuery.filters ?? {}).some((value) =>
      value !== undefined && value !== null && value !== "" && (!Array.isArray(value) || value.length > 0));
  const rowReorderingControl = useMemo(() => features.rowReordering?.enabled ? {
    enabled: !rowOrderQueryActive,
    dragLabel: labels.dragRow,
    moveUpLabel: labels.moveRowUp,
    moveDownLabel: labels.moveRowDown,
    canAcceptChildren: childAcceptanceField
      ? (row: TableRow) => readPhiTableControlValue(row, childAcceptanceField) === true
      : undefined,
    onMove: (move: PhiTableControlRowMove) => { void moveRow({ kind: "row-move", ...move }).catch(() => undefined); },
  } : undefined, [childAcceptanceField, features.rowReordering?.enabled, labels, moveRow, rowOrderQueryActive]);
  const rowEditingControl = useMemo(() => features.editing?.mode === "row" && resource ? {
    mode: "row" as const,
    editLabel: labels.editRow,
    saveLabel: labels.saveRow,
    cancelLabel: labels.cancelRow,
    isRowDisabled: (row: TableRow) => Boolean(findMatchingCondition(
      row,
      features.editing?.disabledWhen,
      conditionSources,
    )),
    onCommit: (row: TableRow, originalValues: Readonly<Record<string, unknown>>, patch: Readonly<Record<string, unknown>>) => {
      const rowIdentity = readRowIdentity(row, resource.rowIdentityPath);
      if (rowIdentity == null || Object.keys(patch).length === 0) return;
      return commitRow({ kind: "row", rowIdentity, originalValues, patch })
        .then((result) => result.status !== "rejected", () => false);
    },
  } : undefined, [commitRow, conditionSources, features.editing?.disabledWhen, features.editing?.mode, labels, resource]);
  const selfContainedTools = features.tools?.mode !== "external";
  const hasQueryTools = (features.search?.enabled ?? false) || (features.filters?.length ?? 0) > 0;
  // The Page's own words always; the generic "adjust the filters" only where a filter of the reader's is set.
  // Where a filter the list needs holds nothing, the Table says that instead of "no rows".
  const unfiltered = presentation.emptyState?.unfiltered &&
    isTableRequiredFilterMissing(presentation.emptyState.unfiltered.filterKeys, resolvedQuery, config.fixedFilters)
    ? presentation.emptyState.unfiltered
    : undefined;
  // Rows the reader searched or filtered away are not an empty list: the Page's words would say it is one.
  const nothingMatches = !unfiltered &&
    isTableQueryNarrowedSinceOpened(features.filters, resolvedQuery, openedFilters, config.fixedFilters);
  const emptyState = nothingMatches ? undefined : presentation.emptyState;
  const emptyDescription = unfiltered
    ? unfiltered.description
    : emptyState?.description ??
      (isTableQueryNarrowedByReader(features.filters, resolvedQuery, config.fixedFilters) ? labels.emptyDescription : undefined);
  const hasSelfContainedTools = selfContainedTools && (
    configuredBindingFields.length > 0 ||
    hasQueryTools ||
    features.tools?.reload === true ||
    (features.actions?.toolbar?.length ?? 0) > 0 ||
    (features.actions?.bulk?.length ?? 0) > 0
  );
  const resetQuery = () => {
    setSearchDraft(externalSearch ?? "");
    setQuery((current) => ({
      ...current,
      page: 1,
      cursor: null,
      search: externalSearch ?? "",
      sorts: defaultSorts,
      filters: initialFilters,
    }));
  };
  const collectionFilters = hasSelfContainedTools && (configuredBindingFields.length > 0 || hasQueryTools) ? (
    <PhiFlexControl align="end" gap={token.paddingSM} wrap>
      {configuredBindingFields.map(({ field, tool }) => (
        <TableBindingTool
          key={field.key}
          field={field}
          tool={tool}
          sourceConfig={bindingParams}
          value={bindingParams[field.key]}
          size={resolvedControlSize}
          onChange={(value) => updateBindingParams({ [field.key]: value })}
          onCreate={field.create && tool.create ? async (value) => {
            const result = await executeAction({
              kind: "action",
              actionKey: field.create!.actionKey,
              selectedRowIdentities: [],
              actionValue: value,
              query: resolvedQuery,
            });
            if (result.status !== "accepted" ||
              (typeof result.canonicalValue !== "string" && typeof result.canonicalValue !== "number")) {
              return null;
            }
            updateBindingParams({ [field.key]: result.canonicalValue });
            return result.canonicalValue;
          } : undefined}
        />
      ))}
      {features.filters?.map((filter) => {
        const control = (
          <TableFilter
            filter={filter}
            field={resource?.fields.find((field) => field.key === filter.key)}
            sourceConfig={bindingParams}
            value={readTableFilterValue(filter, resolvedQuery.filters)}
            labels={labels}
            size={resolvedControlSize}
            debounceMs={features.search?.debounceMs}
            onChange={(value) => {
              setQuery((current) => ({
                ...current,
                page: 1,
                cursor: null,
                filters: updateTableQueryFilters(current.filters, filter, value),
              }));
            }}
          />
        );
        // The description goes where every Control's goes: behind the glyph after a shown label, and
        // as the Control's own hover text where the label is dropped.
        if (filter.labelPlacement === "none") {
          return <PhiLabeledControl key={filter.key} description={filter.description}>{control}</PhiLabeledControl>;
        }
        if (filter.labelPlacement === "inline") {
          return <PhiLabeledControl key={filter.key} label={filter.label} description={filter.description}>{control}</PhiLabeledControl>;
        }
        return (
          <PhiFlexControl key={filter.key} vertical gap="small">
            <PhiFlexControl align="center" gap={token.paddingXXS}>
              <PhiTypographyControl type="secondary">{filter.label}</PhiTypographyControl>
              {filter.description ? <PhiDescriptionHint description={filter.description} /> : null}
            </PhiFlexControl>
            {control}
          </PhiFlexControl>
        );
      })}
      {features.search?.enabled ? (
        <PhiTextControl inputType="search" allowClear placeholder={features.search.placeholder ?? labels.search}
          value={searchDraft} size={resolvedControlSize}
          onChange={(value) => setSearchDraft(value ?? "")} style={{ width: PHI_TABLE_SEARCH_WIDTH }}
        />
      ) : null}
    </PhiFlexControl>
  ) : null;
  const collectionToolbar = hasSelfContainedTools && (
    toolbarActions.length > 0 ||
    bulkActions.length > 0 ||
    (hasQueryTools && features.tools?.reset !== false) ||
    features.tools?.reload === true
  ) ? (
    <PhiToolbarControl size={resolvedControlSize} compact>
      {toolbarActions.map((action) => {
        if (!matchesAllConditions(null, action.visibleWhen, conditionSources)) return null;
        const disabled = findMatchingCondition(null, action.disabledWhen, conditionSources);
        return <TableAction key={action.key} action={action} size={resolvedControlSize}
          disabled={Boolean(disabled)} disabledReason={disabled && "reason" in disabled ? disabled.reason : undefined}
          onActivate={() => activateAction(action, undefined, selectedRowIdentities)} />;
      })}
      {bulkActions.map((action) => {
        if (!matchesAllConditions(null, action.visibleWhen, conditionSources)) return null;
        const disabled = findMatchingCondition(null, action.disabledWhen, conditionSources);
        return <TableAction key={action.key} action={action} size={resolvedControlSize}
          disabled={selectedRowIdentities.length === 0 || Boolean(disabled)}
          disabledReason={disabled && "reason" in disabled ? disabled.reason : undefined}
          texts={[String(selectedRowIdentities.length)]}
          onActivate={() => activateAction(action, undefined, selectedRowIdentities)} />;
      })}
      {hasQueryTools && features.tools?.reset !== false ? (
        <PhiButtonControl icon={<PhiIcon name="rollback-outlined" size="inherit" />} ariaLabel={labels.reset} tooltip={labels.reset} size={resolvedControlSize} onClick={resetQuery} />
      ) : null}
      {features.tools?.reload ? (
        <PhiButtonControl icon={<PhiIcon name="reload" size="inherit" />} ariaLabel={labels.reload} tooltip={labels.reload} size={resolvedControlSize} onClick={reload} />
      ) : null}
    </PhiToolbarControl>
  ) : null;

  /*
   * The source's failures end the Table here: a Provider the Area does not offer, a read that failed.
   * A refused edit is not one of them -- it stays in `error` alone and is said above the rows to the
   * person who made it. Whether the configuration fits the resource is not asked here: that is checked
   * where the config is made (`checkPhiPresetTables`, the Builder's save), and a live Table trusts it.
   */
  const refusal = isPhiTableProviderRefusal(queryError) ? queryError : null;
  const sourceFailure = bindingError ?? (refusal ? null : queryError?.message) ?? null;
  if (sourceFailure) {
    return (
      <PhiWidgetFailure
        renderMode={renderMode}
        widgetType={PhiCmsWidgetType.Table}
        title={sourceFailure}
        error={queryError}
      />
    );
  }

  return (
    <PhiFlexControl
      vertical
      gap={selfContainedTools ? token.paddingSM : token.padding}
      style={{ minWidth: 0, width: "100%" }}
    >
      {confirmDialog}
      <PhiRevealOnceDialogControl
        value={revealed?.value ?? null}
        title={revealed?.title ?? ""}
        description={revealed?.description}
        labels={labels.reveal}
        onClose={() => setRevealed(null)}
      />
      <PhiCollectionHeaderControl
        title={presentation.title}
        description={presentation.description}
        filters={collectionFilters}
        toolbar={collectionToolbar}
      />
      {!selfContainedTools && bulkActions.length && selectedRowIdentities.length > 0 ? (
        <PhiAlertControl level="info" title={(
          <PhiFlexControl align="center" justify="space-between" gap="small" wrap>
            <span>{formatPhiTableWidgetLabel(labels.selected, selectedRowIdentities.length)}</span>
            <PhiFlexControl align="center" gap="small">{bulkActions.map((action) => {
              if (!matchesAllConditions(null, action.visibleWhen, conditionSources)) return null;
              const disabled = findMatchingCondition(null, action.disabledWhen, conditionSources);
              return <TableAction key={action.key} action={action} size={resolvedControlSize}
                disabled={Boolean(disabled)} disabledReason={disabled && "reason" in disabled ? disabled.reason : undefined}
                onActivate={() => activateAction(action, undefined, selectedRowIdentities)} />;
            })}</PhiFlexControl>
          </PhiFlexControl>
        )}
      />
      ) : null}
      {error && !isPhiTableProviderRefusal(error) ? <PhiAlertControl level="error" showIcon title={error.message} /> : null}
      <PhiTableBindingControl
        rows={rows}
        fields={resource?.fields ?? []}
        sourceConfig={bindingParams}
        /* Options an editor could not be given: the rows still stand, the author reads why. */
        renderDiagnostics={(warnings) => warnings.map((warning) => (
          <PhiWidgetFailure key={warning} renderMode={renderMode} widgetType={PhiCmsWidgetType.Table} title={warning} />
        ))}
        rowIdentityPath={resource?.rowIdentityPath ?? "id"}
        columns={columns}
        columnOrder={columnOrder}
        sortingMode={features.sorting?.mode ?? "none"}
        sorts={resolvedQuery.sorts ?? []}
        onSortsChange={(sorts) => setQuery((current) => ({ ...current, page: 1, cursor: null, sorts }))}
        columnReordering={features.columnReordering?.enabled === true}
        moveColumnLeftLabel={labels.moveColumnLeft}
        moveColumnRightLabel={labels.moveColumnRight}
        onColumnOrderChange={updateColumnOrder}
        rowSelection={features.rowSelection?.mode && features.rowSelection.mode !== "none" ? {
          mode: features.rowSelection.mode,
          selectedRowIdentities,
          preserveSelectedRowIdentities: features.rowSelection.preserveSelectedRowIdentities,
          isRowDisabled: (row) => Boolean(findMatchingCondition(
            row,
            features.rowSelection?.disabledWhen,
            conditionSources,
          )),
          onChange: updateSelection,
        } : undefined}
        /*
         * A row means itself, where both ends agree that it means something.
         *
         * The resource says whether its rows stand for things at all (`rowActivation`), because only it
         * knows; the placement says whether anything is chosen here. Either alone is not enough -- a
         * resource of records would offer a click that opens nothing.
         *
         * What the click does follows the mode, because the mode is what a selection means. With one
         * row at a time it replaces, which is the radio beside it doing what a person tried first. With
         * several it toggles, which is the checkbox beside it: the row is a larger target for the same
         * decision, not a second kind of decision.
         *
         * Compared as strings, for the reason the Control now writes its keys that way: an identity is
         * a number or a string depending on the resource, and the same row must not be able to be in a
         * selection twice.
         *
         * It goes through `updateSelection`, so it emits `selectionChange` like any other selection.
         * A Controller listening for a chosen conversation does not learn that a mouse was involved.
         */
        onRowActivate={features.rowSelection?.mode && features.rowSelection.mode !== "none" && resource?.rowActivation ? (row) => {
          const identity = readRowIdentity(row, resource.rowIdentityPath);
          if (identity == null || findMatchingCondition(
            row,
            features.rowSelection?.disabledWhen,
            conditionSources,
          )) {
            return;
          }
          if (features.rowSelection?.mode !== "multiple") {
            updateSelection([identity]);
            return;
          }
          const isSelected = selectedRowIdentities.some((current) => String(current) === String(identity));
          updateSelection(isSelected
            ? selectedRowIdentities.filter((current) => String(current) !== String(identity))
            : [...selectedRowIdentities, identity]);
        } : undefined}
        pagination={features.pagination?.enabled === false ? false : {
          page: resolvedQuery.page ?? 1,
          pageSize: resolvedQuery.pageSize ?? 20,
          /*
           * A cursor-paged list is paged back and forward even where it is counted: a count says how many
           * pages there are, not where page 7 begins, so no page number past the next is offered.
           */
          total: resource?.query.pagination === "cursor" ? undefined : total ?? undefined,
          hasMore,
          pageSizeOptions: features.pagination?.pageSizes,
          showSizeChanger: (features.pagination?.pageSizes?.length ?? 0) > 0,
          onChange: changePage,
        }}
        tree={treeControl}
        rowReordering={rowReorderingControl}
        rowStyle={presentation.row?.mutedWhen || presentation.row?.strongWhen ? (row) => ({
          ...(presentation.row?.mutedWhen ? {
            opacity: findMatchingCondition(row, presentation.row.mutedWhen, conditionSources) ? 0.5 : 1,
            transition: `opacity ${token.motionDurationMid}`,
          } : {}),
          ...(findMatchingCondition(row, presentation.row?.strongWhen, conditionSources)
            ? { fontWeight: token.fontWeightStrong }
            : {}),
        }) : undefined}
        editing={rowEditingControl}
        onExternalRowDragOver={resource?.dropTargets?.length ? (event) => {
          const payload = readPhiDataDragPayload(event.dataTransfer);
          if (!payload || !resource.dropTargets?.some((target) => target.payloadType === payload.payloadType)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        } : undefined}
        onExternalRowDrop={resource?.dropTargets?.length ? (event, row, placement) => {
          const payload = readPhiDataDragPayload(event.dataTransfer);
          if (!payload || !resource.dropTargets?.some((target) =>
            target.payloadType === payload.payloadType && (!target.modes || target.modes.includes(placement)))) return;
          const rowIdentity = readRowIdentity(row, resource.rowIdentityPath);
          if (rowIdentity == null) return;
          const parentIdentity = resource.hierarchy
            ? readPhiTableControlValue(row, resource.hierarchy.parentRowIdentityPath)
            : null;
          void drop({
            kind: "drop",
            ...payload,
            dropMode: placement,
            targetParentRowIdentity: placement === "child"
              ? rowIdentity
              : typeof parentIdentity === "string" || typeof parentIdentity === "number" ? parentIdentity : null,
            beforeRowIdentity: placement === "before" ? rowIdentity : null,
            afterRowIdentity: placement === "after" ? rowIdentity : null,
          }).catch(() => undefined).finally(clearPhiDataDragPayload);
        } : undefined}
        onExternalDragOver={resource?.dropTargets?.some((target) => !target.modes || target.modes.includes("append"))
          ? (event) => {
              const payload = readPhiDataDragPayload(event.dataTransfer);
              if (!payload || !resource.dropTargets?.some((target) => target.payloadType === payload.payloadType &&
                (!target.modes || target.modes.includes("append")))) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }
          : undefined}
        onExternalDrop={resource?.dropTargets?.some((target) => !target.modes || target.modes.includes("append"))
          ? (event) => {
              const payload = readPhiDataDragPayload(event.dataTransfer);
              if (!payload || !resource.dropTargets?.some((target) => target.payloadType === payload.payloadType &&
                (!target.modes || target.modes.includes("append")))) return;
              event.preventDefault();
              void drop({
                kind: "drop",
                ...payload,
                dropMode: "append",
                targetParentRowIdentity: null,
                beforeRowIdentity: null,
                afterRowIdentity: null,
              }).catch(() => undefined).finally(clearPhiDataDragPayload);
            }
          : undefined}
        loading={effectiveLoading}
        loadingRows={presentation.loadingRows}
        bordered={presentation.borders}
        surface={presentation.surface}
        striped={presentation.row?.striped}
        showHeader={presentation.header}
        stickyHeader={presentation.stickyHeader !== false}
        size={resolvedControlSize}
        emptyText={(
          <PhiFlexControl vertical gap="small">
            {/* A refused read says why where the rows would be, instead of the empty words. */}
            <PhiTypographyControl strong>{refusal?.message ?? unfiltered?.title ?? emptyState?.title ?? labels.emptyTitle}</PhiTypographyControl>
            {emptyDescription && !refusal ? <PhiTypographyControl type="secondary">{emptyDescription}</PhiTypographyControl> : null}
          </PhiFlexControl>
        )}
        layout={presentation.layout}
        footer={footer}
        summary={tableSummary}
      />
    </PhiFlexControl>
  );
}

function TableAction({ action, disabled = false, disabledReason, texts = [], size, onActivate }: {
  action: ResolvedTableAction;
  disabled?: boolean;
  disabledReason?: string;
  texts?: PhiTableActionTexts;
  size?: import("../../../../../types/control").PhiControlSize;
  onActivate: () => void;
}) {
  const icon = action.icon ? resolvePhiButtonIcon(action.icon) : null;
  const display = action.display ?? "label";
  const showIcon = display !== "label";
  const showLabel = display !== "icon";
  const buttonType = action.mode === "primary" ? "primary" : "default";
  const danger = action.mode === "danger";
  /*
   * A row is clickable, and an action inside it must not also activate the row, so the click stops at
   * the element around the button. A confirmed action still gets a handler of its own: the button is
   * what opens the confirmation, and a button with nothing to call renders disabled.
   *
   * The element around it is exactly the button's box (`inline-flex`). As a block it was a line of the
   * surrounding text tall, and the button sat on that line's baseline: where the line was taller than
   * the button -- a Table in a Collapsible, whose panel sets a line height of 1.5 -- a toolbar action
   * stood lower than the Reload beside it, which has no such element. It keeps a box of its own because
   * a confirmation opens against it.
   */
  const content = (
    <span style={PHI_TABLE_ACTION_CLICK_GUARD_STYLE} onClick={(event) => event.stopPropagation()}>
      <PhiButtonControl
        size={size}
        type={buttonType}
        danger={danger}
        disabled={disabled}
        style={PHI_TABLE_ACTION_BUTTON_STYLE}
        icon={showIcon ? icon ?? undefined : undefined}
        ariaLabel={action.label}
        label={showLabel ? action.label : null}
        tooltip={disabledReason ?? (display === "icon" ? action.label : undefined)}
        onClick={() => {
          if (!action.confirm) onActivate();
        }}
      />
    </span>
  );
  if (action.execution === "link" && action.link) {
    return disabled ? content : <PhiLink href={action.link.href} external={action.link.external} newTab={action.link.newTab}>{content}</PhiLink>;
  }
  /*
   * Below the button, its right edge on the button's: the actions stand at a Table's right end, and a
   * confirmation beside them had nowhere to go on a phone -- placed to the left it ran past the window's
   * left edge, and Ant Design neither moves such a box sideways nor finds room for it on the right. Above
   * or below, it is flipped to where there is room and shifted along the edge into the window.
   */
  return action.confirm && !disabled ? (
    <PhiConfirmControl title={fillPhiTableActionText(action.confirm.title, texts)}
      description={action.confirm.alert ? (
        <PhiFlexControl vertical gap="small">
          {action.confirm.description ? (
            <span>{fillPhiTableActionText(action.confirm.description, texts)}</span>
          ) : null}
          <PhiAlertControl
            level={action.confirm.alert.level}
            title={fillPhiTableActionText(action.confirm.alert.title, texts)}
            description={fillPhiTableActionText(action.confirm.alert.description, texts)}
          />
        </PhiFlexControl>
      ) : fillPhiTableActionText(action.confirm.description, texts)}
      confirmLabel={action.confirm.okText} cancelLabel={action.confirm.cancelText}
      danger={danger} placement="bottomRight" onConfirm={onActivate}>
      {content}
    </PhiConfirmControl>
  ) : content;
}

function TableBindingTool({ field, tool, sourceConfig, value, size, onChange, onCreate }: {
  field: PhiTableProviderBindingFieldDefinition;
  tool: PhiTableBindingToolDefinition;
  sourceConfig: Record<string, unknown>;
  value: unknown;
  size?: import("../../../../../types/control").PhiControlSize;
  onChange: (value: string | number) => void;
  onCreate?: (value: string) => Promise<string | number | null>;
}) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const resolvedOptions = usePhiControlOptionsProvider<string | number>({
    options: field.options,
    optionsProvider: field.optionsProvider,
    sourceConfig,
  });
  const createConfig = tool.create;
  const createIcon = createConfig?.icon ? resolvePhiButtonIcon(createConfig.icon) : null;
  const createDisplay = createConfig?.display ?? "label";
  const disabled = Boolean(resolvedOptions.warning) || Boolean(
    tool.disabledWhen && (tool.disabledWhen.in
      ? tool.disabledWhen.in.some((value) => value === sourceConfig[tool.disabledWhen!.fieldKey])
      : sourceConfig[tool.disabledWhen.fieldKey] === tool.disabledWhen.equals),
  );
  const optionValues = useMemo(
    () => new Set(resolvedOptions.options.map((option) => option.value)),
    [resolvedOptions.options],
  );
  const displayOptions = useMemo(() => {
    const labels = new Map<string | number, string>(
      tool.optionLabels?.map((option) => [option.value, option.label] as const),
    );
    return resolvedOptions.options.map((option) => ({
      ...option,
      label: labels.get(option.value) ?? option.label,
    }));
  }, [resolvedOptions.options, tool.optionLabels]);
  useEffect(() => {
    if (
      resolvedOptions.value === undefined ||
      value === resolvedOptions.value ||
      resolvedOptions.valueMode !== "authoritative" && optionValues.has(value as string | number)
    ) {
      return;
    }
    onChange(resolvedOptions.value);
  }, [onChange, optionValues, resolvedOptions.value, resolvedOptions.valueMode, value]);
  const create = field.create && createConfig && onCreate ? (
    <PhiPopoverControl
      open={popoverOpen}
      onOpenChange={setPopoverOpen}
      trigger="click"
      content={(
        <PhiCompactGroupControl>
          <PhiTextControl
            value={draft}
            placeholder={createConfig.placeholder}
            size={size}
            onChange={(next) => setDraft(next ?? "")}
            onPressEnter={() => {
              if (!draft.trim() || creating) return;
              setCreating(true);
              void onCreate(draft.trim()).then((canonical) => {
                if (canonical != null) {
                  setDraft("");
                  setPopoverOpen(false);
                }
              }).finally(() => setCreating(false));
            }}
          />
          <PhiButtonControl
            size={size}
            type="primary"
            loading={creating}
            disabled={!draft.trim()}
            label={createConfig.submitLabel ?? createConfig.label}
            onClick={() => {
              if (!draft.trim()) return;
              setCreating(true);
              void onCreate(draft.trim()).then((canonical) => {
                if (canonical != null) {
                  setDraft("");
                  setPopoverOpen(false);
                }
              }).finally(() => setCreating(false));
            }}
          />
        </PhiCompactGroupControl>
      )}
    >
      <span style={{ display: "inline-flex" }}>
        <PhiButtonControl
          size={size}
          ariaLabel={createConfig.label}
          tooltip={createConfig.description}
          icon={createDisplay === "label" ? undefined : createIcon ?? undefined}
          label={createDisplay === "icon" ? undefined : createConfig.label}
          onClick={() => setPopoverOpen((current) => !current)}
        />
      </span>
    </PhiPopoverControl>
  ) : null;
  return (
    <PhiCompactGroupControl>
      {tool.control === "cascader" ? (
        <PhiCascaderControl
          label={tool.label}
          value={typeof value === "string" ? value : undefined}
          placeholder={tool.placeholder}
            disabled={disabled}
          options={displayOptions.map((option) => ({
            value: String(option.value),
            label: option.label,
          }))}
          allowRoot={tool.cascader?.allowRoot !== false}
          separator={tool.cascader?.separator ?? "/"}
          rootValue={tool.cascader?.rootValue ?? "/"}
          normalize={tool.cascader?.normalize ?? "raw"}
          size={size}
          style={{ minWidth: 280 }}
          onChange={(nextValue) => onChange(nextValue)}
        />
      ) : (
        <PhiSelectControl<string | number>
          label={tool.label}
          value={typeof value === "string" || typeof value === "number" ? value : undefined}
          placeholder={tool.placeholder}
          presentation={tool.control === "autocomplete" ? "autocomplete" : "select"}
          disabled={disabled}
          options={displayOptions}
          size={size}
          onChange={onChange}
          fitOptions
        />
      )}
      {create}
    </PhiCompactGroupControl>
  );
}

/*
 * A filter's width (TABLES.md, "Filter width"): `fixed` is its width, `content` the Control's own held in
 * its bounds. A select's own is as wide as its widest option (`fitOptions`), a text field's as it is drawn.
 */
function buildTableFilterStyle(filter: PhiTableFilterDefinition): CSSProperties | undefined {
  const sizing = "sizing" in filter ? filter.sizing : undefined;
  // A single select stops at the search box's width, so the filters of a row line up; a multi-select
  // starts at it and grows with its tags up to the reading measure (owner, 2026-12-17).
  const multiple = filter.type === "select" && filter.multiple === true;
  const selectMin = multiple ? `min(${PHI_TABLE_SEARCH_WIDTH}px, 100cqw)` : undefined;
  const selectMax = multiple
    ? PHI_LAYOUT.contentMax
    : filter.type === "select" || filter.type === "boolean" ? PHI_TABLE_SEARCH_WIDTH : undefined;
  if (!sizing) {
    return selectMin === undefined && selectMax === undefined ? undefined : { minWidth: selectMin, maxWidth: selectMax };
  }
  return sizing.mode === "fixed"
    ? { width: sizing.width }
    : { minWidth: sizing.minWidth ?? selectMin, maxWidth: sizing.maxWidth ?? selectMax };
}

/** One of the Table's own filters, drawn in its Collection Header. Exported for its tests. */
export function TableFilter({ filter, field, sourceConfig, value, size, onChange, debounceMs = 250, labels = PHI_TABLE_WIDGET_DEFAULT_LABELS }: {
  filter: PhiTableFilterDefinition;
  field?: PhiTableProviderFieldDefinition;
  sourceConfig?: Record<string, unknown>;
  value: TableFilterValue;
  size?: import("../../../../../types/control").PhiControlSize;
  onChange: (value: TableFilterValue) => void;
  /** How long a typed filter waits for the next key. */
  debounceMs?: number;
  labels?: PhiTableWidgetLabels;
}) {
  // A label with nowhere to go still has something to say: it becomes the Control's placeholder, so a
  // cleared filter reads as the question it asks rather than as an empty box.
  const hiddenLabelPlaceholder = filter.labelPlacement === "none" ? filter.label : undefined;
  // Searched and named as a Form field's choices are (`usePhiTableFilterOptions`).
  const resolvedOptions = usePhiTableFilterOptions({ filter, field, sourceConfig, value });
  const siteTimeZone = usePhiIntlTimeZone();
  const style = buildTableFilterStyle(filter);
  const required = filter.type === "select" && filter.required === true && !filter.multiple;
  const firstOption = resolvedOptions.options[0]?.value;
  const held = typeof value === "string" || typeof value === "number" ? String(value) : "";
  const holdsOption = resolvedOptions.options.some((option) => String(option.value) === held);
  // A required select always holds a choice: the first option once options arrive, and again when the
  // held one is no longer offered. It goes through `onChange` as a person's pick does.
  useEffect(() => {
    if (required && firstOption !== undefined && !holdsOption && !resolvedOptions.warning) onChange(firstOption);
  }, [required, firstOption, holdsOption, resolvedOptions.warning, onChange]);
  if (filter.type === "select") {
    return filter.multiple ? (
      <PhiMultiSelectControl<string | number> allowClear value={readTableFilterChoices(value)}
        disabled={Boolean(resolvedOptions.warning)} options={resolvedOptions.options} size={size}
        placeholder={hiddenLabelPlaceholder} onChange={(next) => onChange(readTableFilterChoices(next))}
        style={style}
      />
    ) : (
      <PhiSelectControl<string | number> allowClear={!required}
        value={typeof value === "string" || typeof value === "number" ? value : undefined}
        disabled={Boolean(resolvedOptions.warning)} options={resolvedOptions.options} size={size}
        onSearch={resolvedOptions.onSearch} filterOptionsLocally={resolvedOptions.filterOptionsLocally}
        placeholder={hiddenLabelPlaceholder} onChange={onChange} fitOptions style={style}
      />
    );
  }
  if (filter.type === "boolean") {
    if (filter.control === "switch") {
      // A switch answers yes or no and nothing else, so an absent value reads as off. Its label stands
      // beside it as text, not as its name -- so the filter's label is also its accessible name.
      return <PhiSwitchControl checked={value === true} size={size === "large" ? undefined : size}
        ariaLabel={filter.label} onChange={(next) => onChange(next)} />;
    }
    return <PhiSelectControl allowClear value={typeof value === "boolean" ? String(value) : undefined}
      options={[{ value: "true", label: labels.yes }, { value: "false", label: labels.no }]}
      size={size} placeholder={hiddenLabelPlaceholder}
      onChange={(next) => onChange(next === undefined ? undefined : next === "true")}
      fitOptions style={style} />;
  }
  if (filter.type === "date") {
    return <PhiDatePickerControl adapterKey={PHI_GREGORY_CALENDAR_ADAPTER_KEY}
      selection={{ mode: "single", value: toTableDateTemporal(value) }}
      selectionMode="single" precision="date" timeZone={siteTimeZone} allowClear
      placeholder={filter.placeholder ?? hiddenLabelPlaceholder}
      controlSize={size} ariaLabel={filter.label}
      onChange={(next) => onChange(next.mode === "single" ? readTableDateIso(next.value) : "")}
    />;
  }
  if (filter.type === "dateRange") {
    const range = isPhiRecord(value) ? value : {};
    return <PhiDatePickerControl adapterKey={PHI_GREGORY_CALENDAR_ADAPTER_KEY}
      selection={{
        mode: "range",
        start: toTableDateTemporal(range.start),
        end: toTableDateTemporal(range.end),
      }}
      selectionMode="range" precision="date" timeZone={siteTimeZone} allowClear
      rangePlaceholders={[filter.startPlaceholder ?? "", filter.endPlaceholder ?? ""]}
      controlSize={size} ariaLabel={filter.label}
      onChange={(next) => onChange(next.mode === "range"
        ? { start: readTableDateIso(next.start), end: readTableDateIso(next.end) }
        : { start: "", end: "" })}
    />;
  }
  return <TableTextFilter value={typeof value === "string" ? value : ""}
    placeholder={filter.placeholder ?? hiddenLabelPlaceholder}
    size={size} style={style} debounceMs={debounceMs} onChange={onChange} />;
}

/** A typed filter: the box follows the keys, the query follows once they stop, as with the search. */
function TableTextFilter({ value, placeholder, size, style, debounceMs, onChange }: {
  value: string;
  placeholder?: string;
  size?: import("../../../../../types/control").PhiControlSize;
  style?: CSSProperties;
  debounceMs: number;
  onChange: (value: string) => void;
}) {
  const { draft, setDraft } = usePhiSearchDraft({ query: value, onQueryChange: onChange, debounceMs });
  return <PhiTextControl value={draft} placeholder={placeholder} size={size} style={style}
    onChange={(next) => setDraft(next ?? "")} />;
}
