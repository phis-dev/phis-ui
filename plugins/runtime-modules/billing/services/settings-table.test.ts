import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyPhiBillingSettingsChange,
  applyPhiBillingSettingsSuggestion,
  formatPhiBillingFeeMajor,
  PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION,
  readPhiBillingFeeMinor,
  resetPhiBillingSettingsCache,
  toPhiBillingSettingsFeeRows,
  toPhiBillingSettingsInput,
  toPhiBillingSettingsLevelRows,
  toPhiBillingSettingsSuggestionRows,
  type PhiBillingSettingsView,
} from "./settings-table";

const view = (rest: Partial<PhiBillingSettingsView> = {}): PhiBillingSettingsView => ({
  delivery: "email",
  dueDays: 30,
  dunning: {
    series: null,
    interestRate: null,
    flags: 0,
    levels: [1, 2, 3].map((level) => ({ level, graceDays: 14, fees: {}, delivery: null, flags: 0 })),
  },
  missing: ["series"],
  suggestions: [
    { country: "CH", currency: "CHF", fees: ["0", "2000", "3000"], interestRate: "5", dunningFlags: 1, note: "Art. 104 CO." },
    { country: "DE", currency: "EUR", fees: ["0", "250", "500"], interestRate: null, dunningFlags: 0, note: "§ 288 BGB." },
  ],
  version: 3,
  updatedAt: "2026-12-07T10:00:00.000Z",
  ...rest,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => resetPhiBillingSettingsCache());
afterEach(() => vi.unstubAllGlobals());

describe("the billing settings Provider", () => {
  it("reads a fee as typed in the currency's major unit, and writes it back so", () => {
    expect(readPhiBillingFeeMinor("20", "CHF")).toBe("2000");
    expect(readPhiBillingFeeMinor("20,5", "CHF")).toBe("2050");
    expect(readPhiBillingFeeMinor("0.5", "EUR")).toBe("50");
    expect(readPhiBillingFeeMinor("1500", "JPY")).toBe("1500");
    expect(readPhiBillingFeeMinor("", "CHF")).toBeNull();
    expect(readPhiBillingFeeMinor("0.00", "CHF")).toBeNull();
    expect(readPhiBillingFeeMinor("2.505", "CHF")).toBeUndefined();
    expect(readPhiBillingFeeMinor("1.5", "JPY")).toBeUndefined();
    expect(readPhiBillingFeeMinor("-2", "CHF")).toBeUndefined();
    expect(readPhiBillingFeeMinor("20", "XXX")).toBeUndefined();
    expect(formatPhiBillingFeeMajor("2000", "CHF")).toBe("20.00");
    expect(formatPhiBillingFeeMajor("5", "CHF")).toBe("0.05");
    expect(formatPhiBillingFeeMajor("1500", "JPY")).toBe("1500");
  });

  it("lays one cell's change over the value, and refuses what Core could not take", () => {
    const base = view();
    const series = applyPhiBillingSettingsChange(base, { resourceKey: "site", rowIdentity: "site", fieldKey: "series", value: "reminder" });
    expect("refused" in series ? null : series.dunning.series).toBe("reminder");
    const taxable = applyPhiBillingSettingsChange(base, { resourceKey: "site", rowIdentity: "site", fieldKey: "feeTaxable", value: true });
    expect("refused" in taxable ? null : taxable.dunning.flags).toBe(1);
    expect(applyPhiBillingSettingsChange(base, { resourceKey: "site", rowIdentity: "site", fieldKey: "interestRate", value: "abc" }, { rateInvalidText: "Satz?" }))
      .toEqual({ refused: "Satz?" });
    const days = applyPhiBillingSettingsChange(base, { resourceKey: "site", rowIdentity: "site", fieldKey: "dueDays", value: 45 });
    expect("refused" in days ? null : days.dueDays).toBe(45);
    for (const bad of [91, -1, 1.5, "30"]) {
      expect(applyPhiBillingSettingsChange(base, { resourceKey: "site", rowIdentity: "site", fieldKey: "dueDays", value: bad })).toHaveProperty("refused");
    }
    const off = applyPhiBillingSettingsChange(base, { resourceKey: "levels", rowIdentity: "1", fieldKey: "active", value: false });
    expect("refused" in off ? null : off.dunning.levels[0]!.flags).toBe(1);
    // Only the payment reminder is switched off.
    expect(applyPhiBillingSettingsChange(base, { resourceKey: "levels", rowIdentity: "2", fieldKey: "active", value: false })).toHaveProperty("refused");
    const post = applyPhiBillingSettingsChange(base, { resourceKey: "levels", rowIdentity: "3", fieldKey: "delivery", value: "paper" });
    expect("refused" in post ? null : post.dunning.levels[2]!.delivery).toBe("paper");
    const fee = applyPhiBillingSettingsChange(base, { resourceKey: "fees", rowIdentity: "USD", fieldKey: "level2", value: "7.50" });
    expect("refused" in fee ? null : fee.dunning.levels[1]!.fees).toEqual({ USD: "750" });
    // The value read is never changed in place.
    expect(base.dunning.levels[1]!.fees).toEqual({});
  });

  it("applies a country's suggestion to its currency, its rate where it states one, and the VAT bit, and leaves the rest", () => {
    const base = view();
    base.dunning.levels[1]!.fees = { EUR: "900", USD: "500" };
    base.dunning.interestRate = "8";
    const ch = applyPhiBillingSettingsSuggestion(base, base.suggestions[0]!);
    expect(ch.dunning.levels.map((level) => level.fees)).toEqual([{}, { EUR: "900", USD: "500", CHF: "2000" }, { CHF: "3000" }]);
    expect([ch.dunning.interestRate, ch.dunning.flags]).toEqual(["5", 1]);
    const de = applyPhiBillingSettingsSuggestion(ch, base.suggestions[1]!);
    // Germany ties the rate to the base rate: the rate held stays; fees carry no VAT there.
    expect([de.dunning.interestRate, de.dunning.flags]).toEqual(["5", 0]);
    expect(de.dunning.levels[1]!.fees).toEqual({ EUR: "250", USD: "500", CHF: "2000" });
  });

  it("shows the levels, the fees with those in use first, and the suggestions in the Page's words", () => {
    const base = view();
    base.dunning.levels[0]!.flags = 1;
    base.dunning.levels[2] = { level: 3, graceDays: 10, fees: { USD: "500" }, delivery: "paper", flags: 2 };
    expect(toPhiBillingSettingsLevelRows(base, "en").map((row) => [row.id, row.switchable, row.active, row.delivery, row.interest]))
      .toEqual([["1", true, false, "invoice", false], ["2", false, true, "invoice", false], ["3", false, true, "paper", true]]);
    const fees = toPhiBillingSettingsFeeRows(base);
    expect(fees.slice(0, 3).map((row) => row.currency)).toEqual(["USD", "CHF", "EUR"]);
    expect(fees[0]).toMatchObject({ level1: "", level3: "5.00", used: true });
    expect(toPhiBillingSettingsFeeRows(base, "gb").map((row) => row.currency)).toEqual(["GBP"]);
    const suggestions = toPhiBillingSettingsSuggestionRows(base, "en", { noteTexts: { CH: "Art. 104 OR." }, baseRateText: "Basiszins" });
    expect(suggestions.map((row) => [row.country, row.interestRate, row.feeTaxable, row.note]))
      .toEqual([["CH", "5 %", true, "Art. 104 OR."], ["DE", "Basiszins", false, "§ 288 BGB."]]);
  });

  it("writes the whole value under the version read, and on a conflict reads it again and refuses the change", async () => {
    const saved = view({ version: 4, dunning: { ...view().dunning, interestRate: "5" } });
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") return fetch.mock.calls.length === 2 ? json(saved) : json({ error: "stale", code: "invalid_state" }, 409);
      return json(fetch.mock.calls.length > 3 ? saved : view());
    });
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION.query({ resourceKey: "levels", query: {}, locale: "en", timeZone: "UTC", signal } as never);
    const accepted = await PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "field", resourceKey: "site", rowIdentity: "site", fieldKey: "interestRate", originalValue: "", proposedValue: "5", signal,
    } as never);
    expect(accepted).toEqual({ status: "accepted", invalidation: "view" });
    const [url, init] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("/api/site/accounting/billing-settings");
    expect(JSON.parse(String(init.body))).toEqual(toPhiBillingSettingsInput({ ...view(), dunning: { ...view().dunning, interestRate: "5" } }));
    expect(JSON.parse(String(init.body)).version).toBe(3);
    // The next change names the version Core answered; somebody saved in between.
    const refused = await PHI_BILLING_SETTINGS_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "field", resourceKey: "fees", rowIdentity: "CHF", fieldKey: "level2", originalValue: "", proposedValue: "20", signal,
      params: { conflictText: "Inzwischen gespeichert." },
    } as never);
    expect(JSON.parse(String((fetch.mock.calls[2] as unknown as [string, RequestInit])[1].body)).version).toBe(4);
    expect(refused).toEqual({ status: "rejected", invalidation: "none", errorCode: "conflict", message: "Inzwischen gespeichert." });
    // ...and the value was read again for the next one.
    expect((fetch.mock.calls[3] as unknown as [string, RequestInit?])[1]?.method ?? "GET").toBe("GET");
  });
});
