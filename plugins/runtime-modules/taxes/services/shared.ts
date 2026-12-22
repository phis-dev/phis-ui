"use client";

import { PHIS_TAX_RATES_PROVIDER_KEY } from "@phis/contracts/taxes";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiJsonError, requestPhiJson, type PhiJsonReply, type PhiJsonRequestOptions } from "../../../../helpers/client-json-request";
import { PHI_TABLE_PROVIDER_REFUSED_CODE } from "../../../../components/widgets/client/shared/phi-table-provider-refusal";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { PhiTableProviderError, type PhiTableQuery } from "../../../../types/table-widget";

/** Core's Accounting > Taxes routes (phis-server docs/API.md), reached through the Site's `/api/site` door. */
export const PHI_TAXES_API_PATH = "/api/site/accounting/taxes";

/** What a list shows before the reader picks another size; Core answers at most 100. */
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

/** A refusal in Core's sentence (`{ error, code }`, phis-server TAXES.md "Admin routes"). */
export function readPhiTaxesRefusal(reply: PhiJsonReply<unknown>, subject: string) {
  return new PhiTableProviderError(
    "request-failed",
    readPhiJsonError(reply.payload, `${subject} failed with status ${reply.status}.`, ["error", "message"]),
  );
}

/**
 * A read of Core's. A `400` is a filter Core does not take -- a day that is no day -- and the reader may
 * be told so: the Table keeps its tools and says Core's sentence where its rows would be (TABLES.md,
 * "A refused read"). Every other failure is the source's.
 */
export async function readPhiTaxesJson(path: string, subject: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const reply = await requestPhiJson(path, signal ? { signal } : {});
  if (reply.status === 400) {
    throw new PhiTableProviderError(PHI_TABLE_PROVIDER_REFUSED_CODE, readPhiJsonError(reply.payload, `${subject} refused the filter.`));
  }
  if (!reply.ok) throw readPhiTaxesRefusal(reply, subject);
  if (!isPhiRecord(reply.payload)) {
    throw new PhiTableProviderError("invalid-response", `${subject}: the answer is not in the shape Core states.`);
  }
  return reply.payload;
}

/** A write to Core's: the answer, or Core's sentence as the refusal the Table shows. */
export async function writePhiTaxesJson(path: string, subject: string, options: PhiJsonRequestOptions) {
  const reply = await requestPhiJson(path, { method: "POST", ...options });
  if (!reply.ok) throw readPhiTaxesRefusal(reply, subject);
  return isPhiRecord(reply.payload) ? reply.payload : {};
}

/** The array a key of an answer holds, every record in it; anything else is a broken answer. */
export function readPhiTaxesList(payload: Record<string, unknown>, key: string, subject: string): Record<string, unknown>[] {
  const value = payload[key];
  if (!Array.isArray(value) || !value.every(isPhiRecord)) {
    throw new PhiTableProviderError("invalid-response", `${subject}: "${key}" is not in the shape Core states.`);
  }
  return value as Record<string, unknown>[];
}

export const readPhiTaxesText = (value: unknown) => (typeof value === "string" ? value : null);

/** A list's request: `limit` and the cursor the page was read with. */
export function buildPhiTaxesPageParams(query: PhiTableQuery) {
  const params = new URLSearchParams({
    limit: String(Math.min(MAX_PAGE_SIZE, query.pageSize && query.pageSize > 0 ? query.pageSize : DEFAULT_PAGE_SIZE)),
  });
  if (query.cursor) params.set("cursor", query.cursor);
  return params;
}

/** The cursor of the next page, as Core answered it; `null` at the end. */
export function readPhiTaxesCursor(payload: Record<string, unknown>) {
  return typeof payload.cursor === "string" && payload.cursor ? payload.cursor : null;
}

/** Today in the Site's time zone, as Core counts days: `YYYY-MM-DD`. */
export function readPhiTaxesToday(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** An amount of the payment contract (`PhisPaymentMoney`), which the `money` renderer draws. */
export function toPhiTaxesMoney(currency: string, minor: unknown) {
  return typeof minor === "string" && /^-?\d+$/u.test(minor) ? { currency, minor } : null;
}

export type PhiTaxesProfile = {
  key: string;
  providerKey: string;
  mode: string;
  state: string;
  rates: boolean;
};

/**
 * One request for readers that ask at once -- the Tables and filters of one Page: they share the one in
 * flight, and nothing is kept once it answered. It takes no signal, since one reader leaving must not fail
 * the others.
 */
export function sharePhiTaxesRead<T>(read: () => Promise<T>) {
  let pending: Promise<T> | null = null;
  return {
    load(): Promise<T> {
      if (pending) return pending;
      const next = read().finally(() => {
        if (pending === next) pending = null;
      });
      pending = next;
      return next;
    },
    /** After a write: the next reader asks again rather than joining a request sent before it. */
    forget() {
      pending = null;
    },
  };
}

const profilesRead = sharePhiTaxesRead(() => readPhiTaxesJson(`${PHI_TAXES_API_PATH}/profiles`, "The tax profiles"));

/** The Site's tax profiles, rates profiles marked; none of them carries credentials or grants. */
export async function loadPhiTaxesProfiles(): Promise<PhiTaxesProfile[]> {
  const payload = await profilesRead.load();
  return readPhiTaxesList(payload, "profiles", "The tax profiles").flatMap((profile) =>
    typeof profile.key === "string" && typeof profile.providerKey === "string"
      ? [{
        key: profile.key,
        providerKey: profile.providerKey,
        mode: typeof profile.mode === "string" ? profile.mode : "live",
        state: typeof profile.state === "string" ? profile.state : "disabled",
        rates: profile.providerKey === PHIS_TAX_RATES_PROVIDER_KEY,
      }]
      : []);
}

/**
 * The rates profile a rates Table reads: the one its filter names, else the first one the Site has that is
 * not retired -- the Provider's default, which it reports back as the filter's value (`resolvedQuery`).
 * `null` where the Site has no rates profile.
 */
export async function resolvePhiTaxesRatesProfile(query: PhiTableQuery) {
  const named = readPhiTableStringFilter(query, "profile");
  if (named) return { profile: named, defaulted: false };
  const profiles = (await loadPhiTaxesProfiles()).filter((profile) => profile.rates);
  const first = profiles.find((profile) => profile.state !== "retired") ?? profiles[0];
  return first ? { profile: first.key, defaulted: true } : null;
}

/** The profile's path segment; a key is the Site's own word, so it is encoded. */
export const phiTaxesProfilePath = (profile: string) => `${PHI_TAXES_API_PATH}/profiles/${encodeURIComponent(profile)}`;

/** A word the Page hands its Provider in the binding params, or the English one. */
export function readPhiTaxesParamText(params: Record<string, unknown> | undefined, key: string, fallback: string) {
  const value = params?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}
