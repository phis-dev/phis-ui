import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPhiTaxesProfiles } from "./shared";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { toPhiTaxesTransactionRecord, toPhiTaxesTransactionRow } from "./transactions-table";

import { PhisTaxRateFlag, PhisTaxRateSourceFeatureFlag } from "@phis/contracts/taxes";

import { PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION, toPhiTaxesRateRow } from "./rates-table";
import { PHI_TAXES_CHANGES_TABLE_PROVIDER_REGISTRATION, toPhiTaxesChangeRow } from "./changes-table";
import { PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION } from "./sources-table";
import { PHI_TAXES_TRANSACTIONS_TABLE_PROVIDER_REGISTRATION } from "./transactions-table";
import { PHI_TAXES_REPORT_TABLE_PROVIDER_REGISTRATION, resolvePhiTaxesReportPeriod, toPhiTaxesReportRow } from "./report-table";
import { PHI_TAXES_RECORDINGS_TABLE_PROVIDER_REGISTRATION } from "./recordings-table";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const signal = new AbortController().signal;
const WORDS = { reversal: "Reversal", reinstatement: "Reinstatement" };
const calls = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.map((call) => {
    const [url, init] = call as [unknown, RequestInit | undefined];
    return [String(url), init?.method ?? "GET", init?.body ? JSON.parse(String(init.body)) : undefined];
  });

const rate = (rest: Record<string, unknown> = {}) => ({
  id: "4b1f9a52-35c8-4a4f-9a52-4d9e0b8a1c11",
  country: "DE",
  region: null,
  category: "standard",
  taxability: "taxable",
  rate: "19",
  jurisdiction: "DE",
  label: "MwSt.",
  validFrom: "2026-01-01",
  validTo: null,
  flags: PhisTaxRateFlag.ReverseChargeEligible | PhisTaxRateFlag.Sourced,
  checkedAt: null,
  silentSince: "2026-11-30",
  ...rest,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the Taxes Providers", () => {
  it("read a rate row with its marks and the proposals' fields", () => {
    const row = toPhiTaxesRateRow(rate(), "ch-rates");
    expect(row).toMatchObject({
      profile: "ch-rates",
      marks: ["reverse-charge", "sourced", "silent"],
      flags: ["reverse-charge", "sourced"],
      rateId: rate().id,
      summary: "DE · standard · taxable 19 % · MwSt. (DE)",
    });
    // Each proposal Form says its own kind; a row that said one would overwrite the others'.
    expect(row).not.toHaveProperty("kind");
  });

  it("read the first rates profile's rows today, say so as the filter's value, and every row when asked", async () => {
    const fetch = vi.fn(async (url: string) => String(url).endsWith("/profiles")
      ? json({ profiles: [
        { key: "stripe", providerKey: "@phis/stripe/tax", mode: "live", state: "enabled" },
        { key: "ch-rates", providerKey: "@phis/server/taxes/rates", mode: "live", state: "enabled" },
      ] })
      : json({ on: "2026-12-06", rows: [rate()] }));
    vi.stubGlobal("fetch", fetch);
    const today = await PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "rates", query: {}, locale: "en", timeZone: "UTC", signal,
    });
    expect(today.resolvedQuery).toEqual({ filters: { profile: "ch-rates" } });
    const all = await PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "rates", query: { filters: { profile: "ch-rates", all: true, on: "2026-01-01" } }, locale: "en", timeZone: "UTC", signal,
    });
    expect(all.resolvedQuery).toBeUndefined();
    expect(calls(fetch).map(([url]) => url)).toEqual([
      "/api/site/accounting/taxes/profiles",
      "/api/site/accounting/taxes/profiles/ch-rates/rates",
      "/api/site/accounting/taxes/profiles/ch-rates/rates?all=1",
    ]);
    // The close proposal opens on the row listed.
    expect(await PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION.readRecord({
      resourceKey: "rates", rowIdentity: rate().id, locale: "en", timeZone: "UTC", signal,
    })).toMatchObject({ profile: "ch-rates", rateId: rate().id });
    // The proposal to change it opens on its values, without a day of its own: that one is picked.
    expect(await PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION.readRecord({
      resourceKey: "rate-change", rowIdentity: rate().id, locale: "en", timeZone: "UTC", signal,
    })).toEqual({
      id: rate().id,
      profile: "ch-rates",
      rateId: rate().id,
      summary: "DE · standard · taxable 19 % · MwSt. (DE)",
      taxability: "taxable",
      rate: "19",
      jurisdiction: "DE",
      label: "MwSt.",
      flags: ["reverse-charge", "sourced"],
    });
  });

  it("say a day Core does not take where the rows would be, and keep the Table", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "on is a date YYYY-MM-DD.", code: "invalid_input" }, 400)));
    await expect(PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "rates", query: { filters: { profile: "ch-rates", on: "tomorrow" } }, locale: "en", timeZone: "UTC", signal,
    })).rejects.toMatchObject({ code: "refused", message: "on is a date YYYY-MM-DD." });
  });

  it("read a change log by state and cursor, and confirm a change with how many sales were recorded since", async () => {
    const change = {
      id: "c1", profileKey: "ch-rates", kind: "close", state: "proposed", rateId: "r1", proposal: null, effectiveOn: "2026-12-31",
      sourceKey: null, proposedBy: "user", proposedByUserId: 12, proposedAt: "2026-12-06T10:00:00Z",
      decidedBy: null, decidedByUserId: null, decidedAt: null, reason: null,
    };
    expect(toPhiTaxesChangeRow(change)).toMatchObject({ summary: "r1", proposer: "#12", proposed: true, decider: null });
    const fetch = vi.fn(async (url: string) => String(url).includes("/confirm")
      ? json({ change: { ...change, state: "confirmed" }, openedRateId: null, recordedSince: 3 })
      : json({ changes: [change], cursor: "next" }));
    vi.stubGlobal("fetch", fetch);
    const listed = await PHI_TAXES_CHANGES_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "changes", query: { pageSize: 50, cursor: "this", filters: { profile: "ch-rates", state: "proposed" } },
      locale: "en", timeZone: "UTC", signal,
    });
    expect(listed.nextCursor).toBe("next");
    const confirmed = await PHI_TAXES_CHANGES_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "action", resourceKey: "changes", actionKey: "confirm", rowIdentity: "c1", query: {}, signal,
      params: { recordedSinceText: "%1 seit damals." },
    });
    expect(confirmed).toEqual({ status: "accepted", invalidation: "view", message: "3 seit damals." });
    expect(calls(fetch)).toEqual([
      ["/api/site/accounting/taxes/profiles/ch-rates/changes?limit=50&cursor=this&state=proposed", "GET", undefined],
      ["/api/site/accounting/taxes/changes/c1/confirm", "POST", {}],
    ]);
  });

  it("list the sources in their order with the schedule, their presets, check now and say a 429 in the reader's words", async () => {
    const sources = {
      sources: [
        { key: "tedb", providerKey: "@acme/tedb", providerAddonId: "@acme/tedb", position: 1, probedAt: null,
          probe: { accountIdentity: null, coverage: [{ country: "DE", categories: ["standard"] }], presets: [], flags: 0 } },
        { key: "stripe", providerKey: "@phis/stripe/tax-rates", providerAddonId: "@phis/stripe", position: 0, probedAt: null,
          probe: { accountIdentity: "acct_1", coverage: [{ country: "CH", categories: ["standard"] }],
            presets: [{ key: "ch", label: "Switzerland", asOf: "2026-01-01", countries: ["CH", "LI"] }],
            flags: PhisTaxRateSourceFeatureFlag.Billed } },
      ],
      schedule: { everyDays: 7, lastRunAt: null, lastResult: null },
    };
    let syncStatus = 429;
    const fetch = vi.fn(async (url: string) => String(url).endsWith("/sync")
      ? json(syncStatus === 429 ? { error: "too soon", code: "rate_limited" } : { result: { checked: 4, proposed: 1, pending: 0, silent: 2 } }, syncStatus)
      : json(sources));
    vi.stubGlobal("fetch", fetch);
    const request = { query: {}, locale: "en", timeZone: "UTC", signal, params: { neverAskedText: "never", everyDaysText: "every %1 days, %2" } };
    const listed = await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.query({ ...request, resourceKey: "sources" });
    expect(listed.rows.map((row) => [row.key, row.position, row.marks])).toEqual([["stripe", 1, ["billed"]], ["tedb", 2, []]]);
    expect(listed.summary).toEqual({ schedule: "every 7 days, never" });
    const presets = await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.query({ ...request, resourceKey: "presets" });
    expect(presets.rows).toEqual([{ id: "stripe:ch", source: "stripe", preset: "ch", label: "Switzerland", asOf: "2026-01-01", countries: ["CH", "LI"] }]);
    const sync = { kind: "action" as const, resourceKey: "sources", actionKey: "sync", query: {}, signal, params: { rateLimitedText: "Später." } };
    expect(await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.mutate(sync))
      .toEqual({ status: "rejected", invalidation: "none", errorCode: "rate_limited", message: "Später." });
    syncStatus = 200;
    expect(await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.mutate(sync)).toMatchObject({
      status: "accepted",
      message: "Checked: 4 rows confirmed, 1 changes proposed, 0 already pending, 2 without an answer.",
    });
  });

  it("write the whole order of the sources when one is dragged to its place", async () => {
    const fetch = vi.fn(async (url: string) => String(url).endsWith("/order")
      ? json({ sources: [] })
      : json({ sources: ["a", "b", "c"].map((key, position) => ({ key, providerKey: key, providerAddonId: key, position, probe: null, probedAt: null })),
        schedule: { everyDays: 7, lastRunAt: null, lastResult: null } }));
    vi.stubGlobal("fetch", fetch);
    await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.query({ resourceKey: "sources", query: {}, locale: "en", timeZone: "UTC", signal });
    await PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "row-move", resourceKey: "sources", movedRowIdentity: "c", targetParentRowIdentity: null,
      beforeRowIdentity: "a", afterRowIdentity: null, signal,
    });
    expect(calls(fetch).at(-1)).toEqual(["/api/site/settings/taxes/sources/order", "PUT", { keys: ["c", "a", "b"] }]);
  });

  it("read the journal live by default with the filters chosen, and one transaction's lines and reversals", async () => {
    const transaction = {
      id: "t1", kind: "sale", profileKey: "ch-rates", providerKey: "@phis/server/taxes/rates", mode: "live", reference: "2612-A",
      calculationId: "k1", reversesId: null, postedAt: "2026-12-06T10:00:00Z", currency: "CHF", basis: "net",
      customer: { country: "CH", postalCode: null, region: null, addressSource: "billing", taxIds: [], name: null, line1: null, line2: null, city: null },
      taxId: null, seller: { country: "CH", taxId: "CHE-123" }, evidence: { ipCountry: "CH", instrumentCountry: null },
      lines: [{ reference: "l1", taxCategory: "standard", amountMinor: "10000", taxMinor: "810", rate: "8.1", jurisdiction: "CH", taxability: "taxable" }],
      additions: [], base: { currency: "CHF", minor: "10000" }, tax: { currency: "CHF", minor: "810" }, total: { currency: "CHF", minor: "10810" },
      payment: { paymentId: "p1", refundId: null }, flags: 0, createdAt: "2026-12-06T10:00:01Z",
    };
    const fetch = vi.fn(async (url: string) => String(url).includes("/transactions/t1")
      ? json({ transaction, reversals: [
        { ...transaction, id: "t2", kind: "reversal", reference: "CN-1", reversesId: "t1", tax: { currency: "CHF", minor: "810" } },
        { ...transaction, id: "t3", kind: "reinstatement", reference: "CN-1-BACK", reversesId: "t2", tax: { currency: "CHF", minor: "810" } },
      ] })
      : json({ transactions: [transaction], cursor: null }));
    vi.stubGlobal("fetch", fetch);
    const listed = await PHI_TAXES_TRANSACTIONS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "transactions", query: { filters: { from: "2026-12-01", to: "2026-12-31", addon: "@phis/shop" } }, locale: "en", timeZone: "UTC", signal,
    });
    expect(listed.rows[0]).toMatchObject({ profile: "ch-rates", country: "CH", jurisdictions: ["CH"], paymentId: "p1" });
    const record = await PHI_TAXES_TRANSACTIONS_TABLE_PROVIDER_REGISTRATION.readRecord({
      resourceKey: "transactions", rowIdentity: "t1", locale: "en", timeZone: "UTC", signal,
      params: { reversalText: "Storno", reinstatementText: "Wiedereinsetzung" },
    });
    expect(record.lines).toContain("8.1 %");
    expect(String(record.reversals).split("\n")).toEqual([
      expect.stringContaining("Storno · CN-1 · "),
      expect.stringContaining("Wiedereinsetzung · CN-1-BACK · "),
    ]);
    expect(record.seller).toBe("CH · CHE-123");
    expect(String(calls(fetch)[0]![0])).toBe("/api/site/accounting/taxes/transactions?limit=50&from=2026-12-01&to=2026-12-31&addon=%40phis%2Fshop");
  });

  it("read a report for this month unless a period is chosen, its sums as amounts", async () => {
    expect(resolvePhiTaxesReportPeriod({}, "Europe/Zurich", new Date("2026-12-06T23:30:00Z")))
      .toEqual({ from: "2026-12-01", to: "2026-12-07", defaulted: true });
    expect(toPhiTaxesReportRow({
      profileKey: "ch-rates", jurisdiction: "CH", rate: "8.1", currency: "CHF", taxability: "taxable",
      sales: { baseMinor: "10000", taxMinor: "810" }, reversals: { baseMinor: "0", taxMinor: "0" }, net: { baseMinor: "10000", taxMinor: "810" }, lines: 1,
    })).toMatchObject({ salesTax: { currency: "CHF", minor: "810" }, netBase: { currency: "CHF", minor: "10000" }, lines: 1 });
    const fetch = vi.fn(async () => json({ from: "2026-11-01", to: "2026-11-30", rows: [] }));
    vi.stubGlobal("fetch", fetch);
    const result = await PHI_TAXES_REPORT_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "report", query: { filters: { from: "2026-11-01", to: "2026-11-30", profile: "ch-rates" } }, locale: "en", timeZone: "UTC", signal,
    });
    expect(result.resolvedQuery).toBeUndefined();
    expect(String(calls(fetch)[0]![0])).toBe("/api/site/accounting/taxes/report?from=2026-11-01&to=2026-11-30&profile=ch-rates");
  });

  it("retry a failed recording of a capture or of one refund", async () => {
    const fetch = vi.fn(async (url: string) => String(url).includes("/retry")
      ? json({ retried: 1 })
      : json({ recordings: [
        { paymentId: "p1", refundId: null, consumerAddonId: "@phis/shop", reference: "A", state: "failed", attempts: 5,
          lastError: "down", factAt: "2026-12-01T00:00:00Z", createdAt: "2026-12-01T00:00:00Z", nextAttemptAt: null },
        { paymentId: "p1", refundId: "r9", consumerAddonId: "@phis/shop", reference: "A", state: "failed", attempts: 5,
          lastError: "down", factAt: "2026-12-02T00:00:00Z", createdAt: "2026-12-02T00:00:00Z", nextAttemptAt: null },
      ], cursor: null }));
    vi.stubGlobal("fetch", fetch);
    const listed = await PHI_TAXES_RECORDINGS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "recordings", query: {}, locale: "en", timeZone: "UTC", signal,
    });
    expect(listed.rows.map((row) => [row.id, row.refund, row.failed])).toEqual([["p1:", "", true], ["p1:r9", "r9", true]]);
    for (const rowIdentity of ["p1:", "p1:r9"]) {
      await PHI_TAXES_RECORDINGS_TABLE_PROVIDER_REGISTRATION.mutate({
        kind: "action", resourceKey: "recordings", actionKey: "retry", rowIdentity, query: {}, signal,
      });
    }
    expect(calls(fetch).slice(1)).toEqual([
      ["/api/site/accounting/taxes/recordings/p1/retry", "POST", { refundId: null }],
      ["/api/site/accounting/taxes/recordings/p1/retry", "POST", { refundId: "r9" }],
    ]);
    expect(calls(fetch)[0]![0]).toBe("/api/site/accounting/taxes/recordings?limit=50");
  });
});

describe("the Taxes reads of one Page", () => {
  it("share the request in flight and ask again once it answered", async () => {
    const fetch = vi.fn(async () => json({ profiles: [] }));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([loadPhiTaxesProfiles(), loadPhiTaxesProfiles()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadPhiTaxesProfiles();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("date a reversal by the day in the Site's time zone", () => {
    const record = toPhiTaxesTransactionRecord({}, [{ kind: "reversal", postedAt: "2026-12-31T23:30:00.000Z", reference: "CN-1" }], "en", "Europe/Zurich", WORDS);
    expect(record.reversals).toContain("2027-01-01");
  });

  it("read a reinstatement's row and record, and offer its kind to the Table", () => {
    expect(toPhiTaxesTransactionRow({ id: "t3", kind: "reinstatement", reversesId: "t2" }))
      .toMatchObject({ kind: "reinstatement", reversesId: "t2" });
    expect(JSON.stringify(PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS))
      .toContain('"options":[{"value":"sale","label":"sale"},{"value":"reversal","label":"reversal"},{"value":"reinstatement","label":"reinstatement"}]');
  });

  it("refuse a related transaction of no kind that answers one", () => {
    expect(() => toPhiTaxesTransactionRecord({}, [{ kind: "sale" }], "en", "UTC", WORDS)).toThrow();
  });
});
