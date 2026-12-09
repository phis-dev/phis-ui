import {
  collectPhiRuntimeValueConditions,
  type PhiRuntimeConditionExpression,
  type PhiRuntimeConditionSourceValues,
} from "../../../../../types/runtime-condition";
import type { PhiSignalSender } from "../../../../../types/signals";
import type { PhiTableFilterDefinition } from "../../../../../types/table-widget";

/**
 * What a condition of a Table can read about the Table itself (TABLES.md, "The Table's own state").
 *
 * A Table answers its own conditions as the Widget it is: a `widget` condition that names the Table's
 * own address (`cms:<id>`) reads these fields. It is the condition grammar's own word for what a Widget
 * found out, so a toolbar action can stand back while the Table has no rows without a source of its own
 * in `@phis/contracts/conditions`. No other Widget reports to a Table, and the Table reports this to no
 * other Widget: the state is for the Table's own columns, actions, editors, selection and rows.
 *
 * - `totalRows`: the rows the whole query has, as the reader counted them -- the footer's `totalRows`.
 *   It is there once the reader has answered: not before the first answer, not after a read that failed,
 *   not on a resource that pages without counting. Meanwhile the condition is unavailable and answers its
 *   `whenUnavailable`; a reload keeps the last count, so nothing flips while the Table reads again.
 * - `filters.<key>`: the value one of the Table's own filters holds now (`features.filters`, by its `key`;
 *   a date range by its `startKey` and `endKey`), as the query carries it -- a default from the first
 *   render, the reader's choice after. A filter that holds nothing is unavailable, so the leaf answers its
 *   `whenUnavailable`. Only the Table's own filters: a value pinned by the placement (`fixedFilters`) or
 *   handed in from outside is not the Table's state.
 */
const PHI_TABLE_CONDITION_STATE_FIELDS = ["totalRows"] as const;

/** The prefix of a filter's value in the Table's own state: `filters.<key>`. */
const PHI_TABLE_CONDITION_FILTERS_PREFIX = "filters.";

type PhiTableConditionStateField = (typeof PHI_TABLE_CONDITION_STATE_FIELDS)[number];

type PhiTableConditionFilterDefinition = Pick<PhiTableFilterDefinition, "key" | "type"> & {
  startKey?: string;
  endKey?: string;
};

/** The keys a Table's own filters hold their values under: each filter's `key`, a date range's two keys. */
export function listPhiTableConditionFilterKeys(
  filters: readonly PhiTableConditionFilterDefinition[] | undefined,
): string[] {
  return (filters ?? []).flatMap((filter) => filter.type === "dateRange"
    ? [filter.key, filter.startKey ?? "", filter.endKey ?? ""].filter(Boolean)
    : [filter.key]);
}

function resolvePhiTableConditionState(
  total: number | null | undefined,
  filters: Readonly<Record<string, unknown>>,
): Partial<Record<PhiTableConditionStateField, number>> & { filters: Record<string, unknown> } {
  return total == null ? { filters: { ...filters } } : { totalRows: total, filters: { ...filters } };
}

/**
 * The `widgets` source of a Table's conditions: its own state under the address it sends from. `filters`
 * are the values the query holds for the Table's own filter keys (`listPhiTableConditionFilterKeys`); a
 * key without a value is left out.
 */
export function resolvePhiTableConditionWidgets(
  sender: PhiSignalSender | undefined,
  total: number | null | undefined,
  filters: Readonly<Record<string, unknown>> = {},
): PhiRuntimeConditionSourceValues["widgets"] {
  return sender ? { [sender]: resolvePhiTableConditionState(total, filters) } : null;
}

/** The query's values of the Table's own filters, for `resolvePhiTableConditionWidgets`. */
export function pickPhiTableConditionFilterValues(
  queryFilters: Readonly<Record<string, unknown>> | undefined,
  filterKeys: readonly string[],
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const key of filterKeys) {
    const value = queryFilters?.[key];
    if (value !== undefined && value !== null && value !== "") values[key] = value;
  }
  return values;
}

/**
 * Why a Table refuses a condition it was configured with, or nothing.
 *
 * A `widget` condition in a Table reads the Table's own state, so it names a CMS address and one of
 * `PHI_TABLE_CONDITION_STATE_FIELDS` or `filters.<key>`. Anything else would wait for a report no Widget
 * sends a Table. Whether the address is this Table's own is checked where its id is known
 * (`checkPhiPresetTables`); whether `<key>` is one of its filters once its filters are read
 * (`readPhiTableConditionFilterProblem`).
 */
export function readPhiTableConditionProblem(
  expression: PhiRuntimeConditionExpression,
): string | undefined {
  for (const condition of collectPhiRuntimeValueConditions(expression)) {
    if (condition.source !== "widget") continue;
    if (!condition.widgetAddress?.startsWith("cms:")) {
      return "a `widget` condition naming this Table (`cms:<id>`)";
    }
    const filterKey = condition.valuePath.startsWith(PHI_TABLE_CONDITION_FILTERS_PREFIX)
      ? condition.valuePath.slice(PHI_TABLE_CONDITION_FILTERS_PREFIX.length)
      : null;
    if (filterKey !== null ? !/^[^.\s]+$/u.test(filterKey) : !(PHI_TABLE_CONDITION_STATE_FIELDS as readonly string[]).includes(condition.valuePath)) {
      return `a \`widget\` condition reading the Table's own state (${PHI_TABLE_CONDITION_STATE_FIELDS.join(", ")}, filters.<filter key>)`;
    }
  }
  return undefined;
}

/**
 * Why a Table refuses a condition reading `filters.<key>` with the filters it has, or nothing: the key has
 * to be one of its own (`listPhiTableConditionFilterKeys`), since no other value is ever in its state.
 */
export function readPhiTableConditionFilterProblem(
  expression: PhiRuntimeConditionExpression,
  filterKeys: ReadonlySet<string>,
): string | undefined {
  for (const condition of collectPhiRuntimeValueConditions(expression)) {
    if (condition.source !== "widget" || !condition.valuePath.startsWith(PHI_TABLE_CONDITION_FILTERS_PREFIX)) continue;
    const key = condition.valuePath.slice(PHI_TABLE_CONDITION_FILTERS_PREFIX.length);
    if (!filterKeys.has(key)) {
      return `a filter of this Table for "${condition.valuePath}" (${filterKeys.size > 0 ? [...filterKeys].map((entry) => `filters.${entry}`).join(", ") : "it has none"})`;
    }
  }
  return undefined;
}
