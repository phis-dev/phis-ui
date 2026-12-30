import { formatPhisMoney } from "@phis/contracts/payments";

import { readPhiTableControlValue } from "../../../controls/phi-table-control";
import { formatPhiDate, formatPhiDateTime } from "../../../../helpers/format-date-time";
import { readPhiMoneyValue } from "../../../../helpers/money-amount";
import type { PhiTableActionDefinition, PhiTableActionTextValue, PhiTableRowIdentity } from "../../../../types/table-widget";

/** What the words of an action's `confirm` and `reveal` name: `%1` first, then `%2` onwards. */
export type PhiTableActionTexts = readonly (string | null)[];

function formatTextValue(value: unknown, renderer: PhiTableActionTextValue["renderer"], locale: string, timeZone: string) {
  if (renderer === "money") {
    const money = readPhiMoneyValue(value);
    return money ? formatPhisMoney(money, locale) : null;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value !== "string" || !value.trim()) return null;
  if (renderer === "datetime") return formatPhiDateTime(value, locale, timeZone);
  return renderer === "date" ? formatPhiDate(value, locale, timeZone) : value;
}

/**
 * Reads them from the row a Table action is pressed on, or the record a record action is run on. `%1` is its
 * identity, or how many rows a bulk action takes; the rest is what the action declares in `textValues`. A
 * row that holds none of a value, or an action that came without its row, says the value's `emptyText`, a
 * dash where there is none.
 */
export function readPhiTableActionTexts({ action, row, identity, locale, timeZone }: {
  action: Pick<PhiTableActionDefinition, "textValues">;
  row: Readonly<Record<string, unknown>> | undefined;
  identity: PhiTableRowIdentity | null | undefined;
  locale: string;
  timeZone: string;
}): PhiTableActionTexts {
  return [
    identity == null ? null : String(identity),
    ...(action.textValues ?? []).map(({ fieldKey, renderer, emptyText }) =>
      (row ? formatTextValue(readPhiTableControlValue(row, fieldKey), renderer, locale, timeZone) : null) ?? emptyText ?? "\u2014"),
  ];
}

/** Puts them into one sentence, whatever characters they hold; a token nothing answers stays as it is written. */
export function fillPhiTableActionText<T extends string | undefined>(template: T, texts: PhiTableActionTexts): T {
  return template?.replace(/%([1-9])/gu, (token, position: string) => texts[Number(position) - 1] ?? token) as T;
}
