"use client";

import { PhisBillingNumberSeriesFlag } from "@phis/contracts/billing";
import { formatPhisMoney, PHIS_PAYMENT_CURRENCY_EXPONENTS } from "@phis/contracts/payments";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiJsonError, requestPhiJson } from "../../../../helpers/client-json-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_SETTINGS_PARAM_KEYS as PARAMS,
  PHI_BILLING_SETTINGS_RESOURCE_KEYS as RESOURCES,
} from "../ids";
import { loadPhiBillingSeries } from "./series-table";

/*
 * The Site's billing settings (phis-server `GET/PUT /api/site/accounting/billing-settings`, Admin and
 * Accountant): the delivery default and Core's dunning. Core reads and writes them as one value under a
 * version; the Page shows them as four Tables edited cell by cell. Every commit writes the whole value as
 * last read with the one change laid over it, under the version it was read at. Where somebody saved in
 * between Core answers 409: the change is refused, the value read again, and the reader told to reload.
 */

export const PHI_BILLING_SETTINGS_API_PATH = "/api/site/accounting/billing-settings";

/** `PhisBillingDunningLevelFlag` (phis-server `src/lib/billing/dunning-rules.ts`), Core's own and in no contract. */
export const PhiBillingDunningLevelFlag = { Disabled: 1 << 0, Interest: 1 << 1 } as const;
/** `PhisBillingDunningFlag`: the Site's `dunning.flags`. */
export const PhiBillingDunningFlag = { FeeTaxable: 1 << 0 } as const;

type Channel = "email" | "paper";
type Level = { level: number; graceDays: number; fees: Record<string, string>; delivery: Channel | null; flags: number };
type Suggestion = {
  country: string;
  currency: string;
  fees: [string, string, string];
  interestRate: string | null;
  dunningFlags: number;
  note: string;
};
export type PhiBillingSettingsView = {
  delivery: Channel;
  /** The Site's payment term for invoices in days, 0 to 90. */
  dueDays: number;
  dunning: { series: string | null; interestRate: string | null; flags: number; levels: Level[] };
  missing: string[];
  suggestions: Suggestion[];
  version: number;
  updatedAt: string | null;
};

const CHANNELS: ReadonlySet<unknown> = new Set(["email", "paper"]);
const LEVEL_COUNT = 3;
// What a fees Table shows before the reader picks another size.
const DEFAULT_PAGE_SIZE = 10;

function isLevel(value: unknown): value is Level {
  return isPhiRecord(value) && typeof value.level === "number" && typeof value.graceDays === "number" &&
    isPhiRecord(value.fees) && Object.values(value.fees).every((minor) => typeof minor === "string") &&
    (value.delivery === null || CHANNELS.has(value.delivery)) && typeof value.flags === "number";
}

function isSuggestion(value: unknown): value is Suggestion {
  return isPhiRecord(value) && typeof value.country === "string" && typeof value.currency === "string" &&
    Array.isArray(value.fees) && value.fees.length === LEVEL_COUNT && value.fees.every((minor) => typeof minor === "string") &&
    (value.interestRate === null || typeof value.interestRate === "string") &&
    typeof value.dunningFlags === "number" && typeof value.note === "string";
}

/** Core's answer as the Provider reads it, or an error naming the shape it is not. */
export function readPhiBillingSettingsView(value: unknown): PhiBillingSettingsView {
  const dunning = isPhiRecord(value) ? value.dunning : null;
  if (!isPhiRecord(value) || !CHANNELS.has(value.delivery) || !Number.isInteger(value.dueDays) || !isPhiRecord(dunning) ||
    (dunning.series !== null && typeof dunning.series !== "string") ||
    (dunning.interestRate !== null && typeof dunning.interestRate !== "string") ||
    typeof dunning.flags !== "number" ||
    !Array.isArray(dunning.levels) || dunning.levels.length !== LEVEL_COUNT || !dunning.levels.every(isLevel) ||
    !Array.isArray(value.missing) || !Array.isArray(value.suggestions) || !value.suggestions.every(isSuggestion) ||
    typeof value.version !== "number" || (value.updatedAt !== null && typeof value.updatedAt !== "string")) {
    throw new PhiTableProviderError("invalid-response", "The billing settings answer is not in the shape Core states.");
  }
  return value as unknown as PhiBillingSettingsView;
}

/*
 * The value as last read or written: the version a write names, and what the Tables that did not ask again
 * since were drawn from. One Page's four Tables ask at once; they share the one request.
 */
let current: PhiBillingSettingsView | null = null;
let pending: Promise<PhiBillingSettingsView> | null = null;

async function readSettings(): Promise<PhiBillingSettingsView> {
  pending ??= (async () => {
    try {
      const reply = await requestPhiJson(PHI_BILLING_SETTINGS_API_PATH);
      if (!reply.ok) {
        throw new PhiTableProviderError("request-failed",
          readPhiJsonError(reply.payload, `The billing settings failed with status ${reply.status}.`, ["error", "message"]));
      }
      current = readPhiBillingSettingsView(reply.payload);
      return current;
    } finally {
      pending = null;
    }
  })();
  return await pending;
}

/** Forgets the value read, for a test that starts from nothing. */
export function resetPhiBillingSettingsCache() {
  current = null;
  pending = null;
}

function paramText(params: Record<string, unknown> | undefined, key: string, fallback: string) {
  const value = params?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

function exponentOf(currency: string) {
  return PHIS_PAYMENT_CURRENCY_EXPONENTS[currency as keyof typeof PHIS_PAYMENT_CURRENCY_EXPONENTS];
}

/** Minor units as the major amount is typed, without grouping: `"2000"` CHF is `"20.00"`. */
export function formatPhiBillingFeeMajor(minor: string, currency: string) {
  const exponent = exponentOf(currency) ?? 2;
  const digits = minor.replace(/^0+(?=\d)/u, "").padStart(exponent + 1, "0");
  return exponent === 0 ? digits : `${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
}

/**
 * A fee as typed in the currency's major unit -- `20`, `20.5`, `20,50` -- in minor units; `""` and `0` for
 * none (null); undefined for anything else: more decimals than the currency has, a sign, a letter.
 */
export function readPhiBillingFeeMinor(text: string, currency: string): string | null | undefined {
  const exponent = exponentOf(currency);
  if (exponent === undefined) return undefined;
  const value = text.trim().replace(",", ".");
  if (!value) return null;
  const match = /^(\d{1,12})(?:\.(\d*))?$/u.exec(value);
  if (!match || (match[2] ?? "").length > exponent) return undefined;
  const minor = `${match[1]}${(match[2] ?? "").padEnd(exponent, "0")}`.replace(/^0+(?=\d)/u, "");
  return minor === "0" ? null : minor;
}

/** A level's fees as one line, in the reader's language: `CHF 20.00 · EUR 5.00`. */
function formatFees(fees: Readonly<Record<string, string>>, locale: string) {
  return Object.keys(fees).sort().map((currency) => formatPhisMoney({ currency, minor: fees[currency]! }, locale)).join(" · ");
}

/** The series a setting may name: the open ones that number reminders, the one it names now, and none. */
async function readSeriesOptions(view: PhiBillingSettingsView, params: Record<string, unknown> | undefined, signal: AbortSignal) {
  const { series } = await loadPhiBillingSeries(signal);
  const open = series.filter((entry) => (entry.flags & PhisBillingNumberSeriesFlag.Closed) === 0 && entry.kinds.includes("reminder"));
  const options: { value: string; label: string; disabled?: boolean }[] =
    open.map((entry) => ({ value: entry.key, label: `${entry.label} (${entry.key})` }));
  const named = view.dunning.series;
  if (named && !options.some((option) => option.value === named)) {
    // A series closed since, or numbering no reminders any more: shown as it is named, never chosen again.
    options.push({ value: named, label: named, disabled: true });
  }
  return [{ value: "", label: paramText(params, PARAMS.noSeriesText, "None: Core does not remind yet") }, ...options];
}

export function toPhiBillingSettingsSiteRow(view: PhiBillingSettingsView, seriesOptions: readonly unknown[]) {
  return {
    id: "site",
    delivery: view.delivery,
    dueDays: view.dueDays,
    series: view.dunning.series ?? "",
    seriesOptions,
    interestRate: view.dunning.interestRate ?? "",
    feeTaxable: (view.dunning.flags & PhiBillingDunningFlag.FeeTaxable) !== 0,
    state: view.missing.length > 0 ? [...view.missing] : ["ready"],
    updatedAt: view.updatedAt,
  };
}

export function toPhiBillingSettingsLevelRows(view: PhiBillingSettingsView, locale: string) {
  return view.dunning.levels.map((level, index) => ({
    id: String(index + 1),
    level: String(index + 1),
    // Only the payment reminder can be switched off (Core refuses Disabled on the others).
    switchable: index === 0,
    active: (level.flags & PhiBillingDunningLevelFlag.Disabled) === 0,
    graceDays: level.graceDays,
    delivery: level.delivery ?? "invoice",
    interest: (level.flags & PhiBillingDunningLevelFlag.Interest) !== 0,
    fees: formatFees(level.fees, locale),
  }));
}

/**
 * The fees by currency, every currency a payment accepts: those with a fee first, then those a country's
 * suggestion names, then the rest, each group alphabetical -- so the Table opens on what is set and any
 * other currency is a search away.
 */
export function toPhiBillingSettingsFeeRows(view: PhiBillingSettingsView, search = "") {
  const used = new Set(view.dunning.levels.flatMap((level) => Object.keys(level.fees)));
  const suggested = new Set(view.suggestions.map((suggestion) => suggestion.currency));
  const rank = (currency: string) => used.has(currency) ? 0 : suggested.has(currency) ? 1 : 2;
  const needle = search.trim().toUpperCase();
  return Object.keys(PHIS_PAYMENT_CURRENCY_EXPONENTS)
    .filter((currency) => !needle || currency.includes(needle))
    .sort((left, right) => rank(left) - rank(right) || left.localeCompare(right))
    .map((currency) => ({
      currency,
      ...Object.fromEntries(view.dunning.levels.map((level, index) => {
        const minor = level.fees[currency];
        return [`level${index + 1}`, minor ? formatPhiBillingFeeMajor(minor, currency) : ""];
      })),
      used: used.has(currency),
    }));
}

export function toPhiBillingSettingsSuggestionRows(view: PhiBillingSettingsView, locale: string, params?: Record<string, unknown>) {
  const notes = params?.[PARAMS.noteTexts];
  return view.suggestions.map((suggestion) => {
    const note = isPhiRecord(notes) ? notes[suggestion.country] : undefined;
    return {
      country: suggestion.country,
      currency: suggestion.currency,
      fees: suggestion.fees.map((minor) => formatPhisMoney({ currency: suggestion.currency, minor }, locale)).join(" · "),
      interestRate: suggestion.interestRate === null
        ? paramText(params, PARAMS.baseRateText, "Tied to the base rate: enter it yourself")
        : `${suggestion.interestRate} %`,
      feeTaxable: (suggestion.dunningFlags & PhiBillingDunningFlag.FeeTaxable) !== 0,
      note: typeof note === "string" && note.trim() ? note : suggestion.note,
    };
  });
}

async function querySettings(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const view = await readSettings();
  switch (request.resourceKey) {
    case RESOURCES.site:
      return { rows: [toPhiBillingSettingsSiteRow(view, await readSeriesOptions(view, request.params, request.signal))] };
    case RESOURCES.levels:
      return { rows: toPhiBillingSettingsLevelRows(view, request.locale) };
    case RESOURCES.fees: {
      const rows = toPhiBillingSettingsFeeRows(view, request.query.search ?? "");
      const pageSize = request.query.pageSize && request.query.pageSize > 0 ? request.query.pageSize : DEFAULT_PAGE_SIZE;
      const page = request.query.page && request.query.page > 0 ? request.query.page : 1;
      return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
    }
    case RESOURCES.suggestions:
      return { rows: toPhiBillingSettingsSuggestionRows(view, request.locale, request.params) };
    default:
      throw new PhiTableProviderError("resource-not-found", `Unknown billing settings resource "${request.resourceKey}".`);
  }
}

/** The value as Core takes it on `PUT`: every field it reads, nothing it answers besides. */
export function toPhiBillingSettingsInput(view: PhiBillingSettingsView) {
  return {
    version: view.version,
    delivery: view.delivery,
    dueDays: view.dueDays,
    dunning: {
      series: view.dunning.series,
      interestRate: view.dunning.interestRate,
      flags: view.dunning.flags,
      levels: view.dunning.levels.map(({ graceDays, fees, delivery, flags }) => ({ graceDays, fees: { ...fees }, delivery, flags })),
    },
  };
}

function rejected(errorCode: string, message: string): PhiTableProviderMutationResult {
  return { status: "rejected", invalidation: "none", errorCode, message };
}

function withFlag(flags: number, bit: number, on: boolean) {
  return on ? flags | bit : flags & ~bit;
}

/**
 * The value with one cell's change laid over it, or the sentence why the change is none Core could take.
 * Pure, so the rules are tested as rules.
 */
export function applyPhiBillingSettingsChange(
  view: PhiBillingSettingsView,
  change: { resourceKey: string; rowIdentity: string; fieldKey: string; value: unknown },
  params?: Record<string, unknown>,
): PhiBillingSettingsView | { refused: string } {
  const next: PhiBillingSettingsView = {
    ...view,
    dunning: { ...view.dunning, levels: view.dunning.levels.map((level) => ({ ...level, fees: { ...level.fees } })) },
  };
  const { resourceKey, rowIdentity, fieldKey, value } = change;
  const invalid = { refused: `"${fieldKey}" cannot take this value.` };
  if (resourceKey === RESOURCES.site) {
    if (fieldKey === "delivery" && CHANNELS.has(value)) next.delivery = value as Channel;
    else if (fieldKey === "dueDays" && typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 90) next.dueDays = value;
    else if (fieldKey === "series" && typeof value === "string") next.dunning.series = value.trim() || null;
    else if (fieldKey === "interestRate" && typeof value === "string") {
      const rate = value.trim().replace(",", ".");
      if (rate && (!/^\d{1,3}(\.\d{1,4})?$/u.test(rate) || Number(rate) <= 0 || Number(rate) > 100)) {
        return { refused: paramText(params, PARAMS.rateInvalidText, "Enter the rate in per cent a year, more than 0 and at most 100: 5 or 9.12. Empty for none.") };
      }
      next.dunning.interestRate = rate || null;
    } else if (fieldKey === "feeTaxable" && typeof value === "boolean") {
      next.dunning.flags = withFlag(next.dunning.flags, PhiBillingDunningFlag.FeeTaxable, value);
    } else return invalid;
    return next;
  }
  if (resourceKey === RESOURCES.levels) {
    const level = next.dunning.levels[Number(rowIdentity) - 1];
    if (!level) return invalid;
    if (fieldKey === "active" && typeof value === "boolean" && rowIdentity === "1") {
      level.flags = withFlag(level.flags, PhiBillingDunningLevelFlag.Disabled, !value);
    } else if (fieldKey === "graceDays" && typeof value === "number" && Number.isInteger(value)) level.graceDays = value;
    else if (fieldKey === "delivery" && (value === "invoice" || CHANNELS.has(value))) {
      level.delivery = value === "invoice" ? null : value as Channel;
    } else if (fieldKey === "interest" && typeof value === "boolean") {
      level.flags = withFlag(level.flags, PhiBillingDunningLevelFlag.Interest, value);
    } else return invalid;
    return next;
  }
  if (resourceKey === RESOURCES.fees) {
    const level = /^level([123])$/u.exec(fieldKey);
    if (!level || typeof value !== "string") return invalid;
    const minor = readPhiBillingFeeMinor(value, rowIdentity);
    if (minor === undefined) {
      return { refused: paramText(params, PARAMS.feeInvalidText, "Enter the fee as an amount in the currency, such as 20 or 20.00. Empty for none.") };
    }
    const fees = next.dunning.levels[Number(level[1]) - 1]!.fees;
    if (minor === null) delete fees[rowIdentity];
    else fees[rowIdentity] = minor;
    return next;
  }
  return invalid;
}

/**
 * A country's suggestion laid over the value, never applied by itself: its fees in its currency level by
 * level (none where it suggests none), its rate where it states one -- where the law ties the rate to a
 * base rate the rate the Site holds stays -- and whether a fee carries VAT. Every other currency's fees,
 * the grace periods, the ways and the levels' interest stay as they are.
 */
export function applyPhiBillingSettingsSuggestion(view: PhiBillingSettingsView, suggestion: Suggestion): PhiBillingSettingsView {
  return {
    ...view,
    dunning: {
      ...view.dunning,
      interestRate: suggestion.interestRate ?? view.dunning.interestRate,
      flags: withFlag(view.dunning.flags, PhiBillingDunningFlag.FeeTaxable,
        (suggestion.dunningFlags & PhiBillingDunningFlag.FeeTaxable) !== 0),
      levels: view.dunning.levels.map((level, index) => {
        const fees = { ...level.fees };
        const minor = suggestion.fees[index] ?? "0";
        if (minor === "0") delete fees[suggestion.currency];
        else fees[suggestion.currency] = minor;
        return { ...level, fees };
      }),
    },
  };
}

/** Writes the value; Core's answer becomes the value read. A conflict reads it again and refuses the change. */
async function writeSettings(next: PhiBillingSettingsView, params: Record<string, unknown> | undefined, signal: AbortSignal) {
  const reply = await requestPhiJson(PHI_BILLING_SETTINGS_API_PATH, { method: "PUT", body: toPhiBillingSettingsInput(next), signal });
  if (reply.ok) {
    current = readPhiBillingSettingsView(reply.payload);
    return null;
  }
  if (reply.status === 409) {
    await readSettings();
    return rejected("conflict", paramText(params, PARAMS.conflictText,
      "Somebody saved the billing settings in the meantime. Reload the Tables and make your change again."));
  }
  return rejected("refused", readPhiJsonError(reply.payload, `Saving the billing settings failed with status ${reply.status}.`, ["error", "message"]));
}

async function mutateSettings(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  const view = current ?? await readSettings();
  if (request.kind === "action") {
    if (request.resourceKey !== RESOURCES.suggestions || request.actionKey !== "apply") {
      throw new PhiTableProviderError("action-not-supported", `Unsupported billing settings action "${request.actionKey}".`);
    }
    const suggestion = view.suggestions.find((entry) => entry.country === request.rowIdentity);
    if (!suggestion) throw new PhiTableProviderError("invalid-action-value", "Apply names one country's suggestion.");
    const refusal = await writeSettings(applyPhiBillingSettingsSuggestion(view, suggestion), request.params, request.signal);
    if (refusal) return refusal;
    return {
      status: "accepted",
      invalidation: "view",
      message: paramText(request.params, PARAMS.appliedText, "Applied the suggestion for %1. Reload the Tables above to see it.")
        .replace("%1", suggestion.country),
    };
  }
  if (request.kind !== "field") {
    throw new PhiTableProviderError("mutation-not-supported", "The billing settings are changed one cell at a time.");
  }
  const next = applyPhiBillingSettingsChange(view, {
    resourceKey: request.resourceKey,
    rowIdentity: String(request.rowIdentity),
    fieldKey: request.fieldKey,
    value: request.proposedValue,
  }, request.params);
  if ("refused" in next) return rejected("invalid-field-value", next.refused);
  const refusal = await writeSettings(next, request.params, request.signal);
  if (refusal) return refusal;
  // What follows from the change -- what the dunning still misses, a level's fees line -- is Core's to answer.
  return { status: "accepted", invalidation: "view" };
}

const resources = PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.settings)?.resources ?? [];

/** The registration itself, apart from the component, so the requests it makes can be read in a test. */
export const PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.settings,
  resources,
  query: querySettings,
  mutate: mutateSettings,
};

export const PhiBillingSettingsTableProviderClient = createPhiTableProviderClient(PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION);
