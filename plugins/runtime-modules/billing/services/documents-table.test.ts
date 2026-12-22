import { afterEach, describe, expect, it, vi } from "vitest";

import { PhisBillingDocumentFlag, PhisBillingNumberSeriesFlag } from "@phis/contracts/billing";
import { formatPhisMoney } from "@phis/contracts/payments";

import {
  PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION,
  toPhiBillingDocumentRecord,
  toPhiBillingDocumentRow,
  toPhiBillingDunningRow,
  toPhiBillingOwnDocumentRecord,
  toPhiBillingSettlementRecord,
} from "./documents-table";
import { toPhiBillingSeriesRow } from "./series-table";

const document = (rest: Record<string, unknown> = {}) => ({
  id: "0b6c8a52-35c8-4a4f-9a52-4d9e0b8a1c11",
  kind: "invoice",
  number: "PHI-2600042",
  label: "PhiVoice AI Pro, yearly",
  issuer: { kind: "merchant", name: "Phisys AG", taxId: null },
  source: { kind: "addon", addonId: "@phis/shop" },
  issuedAt: "2026-11-27T10:00:00.000Z",
  total: { currency: "CHF", minor: "3600" },
  presentment: null,
  status: "available",
  file: { contentType: "application/pdf", byteSize: 20480, sha256: "x" },
  rendering: null,
  paymentState: { state: "paid", paidMinor: "3600", at: "2026-11-27T10:00:00.000Z" },
  subject: "user:5",
  consumerAddonId: "@phis/shop",
  reference: "2611-ABCDEF",
  payment: null,
  subscription: null,
  correctsId: null,
  retainUntil: "2036-12-31T23:00:00.000Z",
  flags: 0,
  createdAt: "2026-11-27T10:00:00.000Z",
  version: 1,
  ...rest,
});

const answer = (documents: unknown[], cursor: string | null = null) =>
  new Response(JSON.stringify({ documents, cursor }), { status: 200, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the billing documents Provider", () => {
  it("reads the person's own documents a page at a time by cursor, with the kinds and year chosen", async () => {
    const fetch = vi.fn(async () => answer([document()], "next-page"));
    vi.stubGlobal("fetch", fetch);
    const result = await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "own",
      query: { pageSize: 50, cursor: "this-page", filters: { kinds: ["invoice", "receipt"], year: "2026" } },
      locale: "en",
      timeZone: "UTC",
    } as never);
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe(
      "/api/site/account/billing-documents?limit=50&cursor=this-page&kinds=invoice%2Creceipt&year=2026",
    );
    expect(result.nextCursor).toBe("next-page");
    expect(result.rows[0]).toMatchObject({ number: "PHI-2600042", issuerName: "Phisys AG", paymentState: "paid", available: true, marks: [] });
  });

  it("asks Accounting with the person, the period as instants and the rest of the filters", async () => {
    const fetch = vi.fn(async () => answer([]));
    vi.stubGlobal("fetch", fetch);
    await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "site",
      query: {
        pageSize: 200,
        search: " PHI-26 ",
        filters: { userId: 5, issuerKind: "provider", status: ["failed"], from: "2026-01-01", to: "2026-01-31", paymentState: "" },
      },
      locale: "en",
      timeZone: "UTC",
    } as never);
    const url = new URL(String((fetch.mock.calls[0] as unknown[])[0]), "https://site.test");
    expect(url.pathname).toBe("/api/site/accounting/billing-documents");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: "100",
      q: "PHI-26",
      userId: "5",
      issuerKind: "provider",
      status: "failed",
      from: "2026-01-01T00:00:00.000Z",
      // Core's `to` is exclusive: the whole last day counts.
      to: "2026-02-01T00:00:00.000Z",
    });
  });

  it("marks a document's bits, and says which invoice a credit note belongs to", () => {
    const credit = toPhiBillingDocumentRow(document({
      id: "c1",
      kind: "credit-note",
      number: "PHI-2600043",
      correctsId: "0b6c8a52-35c8-4a4f-9a52-4d9e0b8a1c11",
      correctsNumber: "PHI-2600042",
      status: "voided",
      flags: PhisBillingDocumentFlag.Voided | PhisBillingDocumentFlag.Detached,
    }) as never, { forInvoiceText: "Zu Rechnung %1" });
    expect(credit).toMatchObject({
      correctsNumber: "PHI-2600042",
      correctsLabel: "Zu Rechnung PHI-2600042",
      marks: ["voided", "detached"],
      available: false,
    });
  });

  it("writes the staff record's content out, and offers Retry only for a Provider's document given up", () => {
    const record = toPhiBillingDocumentRecord({
      document: document({
        status: "failed",
        source: { kind: "provider", addonId: "@phis/stripe" },
        content: {
          locale: "en",
          currency: "CHF",
          basis: "final",
          seller: { name: "Phisys AG", addressLines: ["Weg 1"], postalCode: "8000", city: "Zürich", country: "CH", taxId: null },
          buyer: null,
          lines: [{ description: "Pro", quantity: "1", unit: null, unitMinor: "3600", lineMinor: "3600", taxRate: null, taxCategory: "standard", servicePeriod: null }],
          totals: { net: { currency: "CHF", minor: "3600" }, taxes: [], total: { currency: "CHF", minor: "3600" } },
          servicePeriod: null,
          notes: null,
          payment: { dueAt: "2026-12-27T00:00:00.000Z", reference: null, iban: null, swissQr: null },
        },
      }) as never,
      corrections: [document({ id: "c1", number: "PHI-2600043" }) as never],
      corrected: null,
      series: { label: "Invoices", template: "PHI-{YY}{xxxxx}" },
      voidReason: null,
    }, "en");
    expect(record).toMatchObject({
      seller: "Phisys AG · Weg 1 · 8000 Zürich, CH",
      buyer: null,
      // The day it falls on in the Site's zone, as the `date` renderer takes it.
      dueAt: "2026-12-27",
      seriesLabel: "Invoices (PHI-{YY}{xxxxx})",
      correctionNumbers: ["PHI-2600043"],
      fileLabel: "PDF, 20 KB",
      retryable: true,
    });
    expect(String(record.lines)).toContain("Pro");
  });

  it("marks a list row for Retry only where a Provider's document was given up", () => {
    const source = { kind: "provider", addonId: "@phis/stripe" };
    const retryable = (status: string) => toPhiBillingDocumentRow(document({ status, source }) as never).retryable;
    expect(retryable("failed")).toBe(true);
    expect(retryable("issued")).toBe(false);
  });

  it("says how far a document is paid: what is open, overdue past its due date, credited, and where to pay it online", () => {
    const now = Date.parse("2026-12-06T12:00:00.000Z");
    const open = document({
      total: { currency: "CHF", minor: "10000" },
      creditedMinor: "2000",
      paymentState: { state: "partially-paid", paidMinor: "3000", at: "2026-12-01T10:00:00.000Z" },
      dueAt: "2026-12-10T00:00:00.000Z",
      payPath: "/api/v1/addons/phis/shop/pay?documentId=x",
    });
    const params = { openText: "%1 open" };
    expect(toPhiBillingDocumentRow(open as never, params, "en", "UTC", now)).toMatchObject({
      paymentState: "partially-paid",
      paymentStatus: "partially-paid",
      dueAt: "2026-12-10",
      openAmount: { currency: "CHF", minor: "5000" },
      openLabel: `${formatPhisMoney({ currency: "CHF", minor: "5000" }, "en")} open`,
      credited: { currency: "CHF", minor: "2000" },
      payPath: "/api/v1/addons/phis/shop/pay?documentId=x",
      settleable: true,
    });
    // Past its due date, still open: overdue.
    expect(toPhiBillingDocumentRow(open as never, params, "en", "UTC", Date.parse("2026-12-11T00:00:00.000Z")))
      .toMatchObject({ paymentStatus: "overdue", paymentState: "partially-paid" });
    // Paid: nothing open, nothing to record, and Core answers no payPath.
    expect(toPhiBillingDocumentRow(document({ creditedMinor: "0" }) as never, params, "en", "UTC", now)).toMatchObject({
      paymentStatus: "paid", openAmount: null, openLabel: null, credited: null, payPath: null, settleable: false,
    });
    // A Provider's document is never recorded by hand.
    expect(toPhiBillingDocumentRow(document({
      issuer: { kind: "provider", name: "Stripe", taxId: null },
      paymentState: { state: "open", paidMinor: "0", at: "2026-11-27T10:00:00.000Z" },
    }) as never, params, "en", "UTC", now)).toMatchObject({ paymentStatus: "open", settleable: false });
  });

  it("writes the money received, a write-off and an invoice's reminders into the staff record", () => {
    const record = toPhiBillingDocumentRecord({
      document: document({
        paymentState: { state: "written-off", paidMinor: "1000", at: "2026-12-05T10:00:00.000Z" },
        settlements: [{
          at: "2026-12-01T10:00:00.000Z", minor: "1000", method: "transfer", paymentId: null, reference: "BANK-1",
          recordedBy: "s-7", recordedByName: "Grace Hopper", recordedAt: "2026-12-01T11:00:00.000Z",
        }, {
          // Recorded by the issuer on its own, or by a member without a display name: nobody is named.
          at: "2026-12-02T10:00:00.000Z", minor: "500", method: "cash", paymentId: null, reference: null,
          recordedBy: "s-8", recordedByName: null, recordedAt: "2026-12-02T11:00:00.000Z",
        }],
        writtenOff: { at: "2026-12-05T10:00:00.000Z", reason: "Insolvent", recordedBy: "s-7", recordedByName: "Grace Hopper" },
      }) as never,
      corrections: [document({
        id: "r1",
        kind: "reminder",
        number: "M-2600001",
        dueAt: "2026-12-20T00:00:00.000Z",
        content: { reminder: { level: 1, openMinor: "2600" } },
      }) as never],
      corrected: null,
      series: null,
      voidReason: null,
    }, "en", { methodTexts: { transfer: "Bank transfer", cash: "Cash" }, recordedByText: "Recorded by %1", reminderText: "Level %1, due %2" }, "UTC");
    // By the name Core answers, never the subject.
    expect(record.settlementLines).toBe([
      `Dec 1, 2026 · ${formatPhisMoney({ currency: "CHF", minor: "1000" }, "en")} · Bank transfer · BANK-1 · Recorded by Grace Hopper`,
      `Dec 2, 2026 · ${formatPhisMoney({ currency: "CHF", minor: "500" }, "en")} · Cash`,
    ].join("\n"));
    expect(record.writtenOffLine).toBe("Dec 5, 2026 · Insolvent · Recorded by Grace Hopper");
    expect(record.reminderLines).toBe("M-2600001 · Level 1, due Dec 20, 2026");
    expect(record.paymentStatus).toBe("written-off");
  });

  it("opens the payment and write-off Forms on what is open, today, and a key of their own", async () => {
    const open = document({ paymentState: { state: "open", paidMinor: "600", at: "2026-11-27T10:00:00.000Z" }, creditedMinor: "0" });
    const record = toPhiBillingSettlementRecord(open as never, "en", "UTC", "key-1");
    expect(record).toMatchObject({
      id: open.id,
      document: "PHI-2600042 · PhiVoice AI Pro, yearly",
      total: formatPhisMoney({ currency: "CHF", minor: "3600" }, "en"),
      open: formatPhisMoney({ currency: "CHF", minor: "3000" }, "en"),
      // The money field's value, in the document's currency, which the hidden `currency` field fixes.
      currency: "CHF",
      amount: { currency: "CHF", minor: "3000" },
      method: "transfer",
      reference: null,
      idempotencyKey: "key-1",
    });
    expect(record.at).toMatch(/^\d{4}-\d{2}-\d{2}$/u);

    // Read through the Provider, each opening has a key of its own.
    const fetch = vi.fn(async () => new Response(JSON.stringify({ document: open, corrections: [], corrected: null, series: null, voidReason: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetch);
    const read = () => PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.readRecord({
      resourceKey: "settlement", rowIdentity: open.id, locale: "en", timeZone: "UTC", signal: new AbortController().signal,
    });
    const [first, second] = await Promise.all([read(), read()]);
    expect(fetch.mock.calls[0]).toEqual([`/api/site/accounting/billing-documents/${open.id}`, expect.anything()]);
    expect(first.idempotencyKey).toEqual(expect.any(String));
    expect(first.idempotencyKey).not.toBe(second.idempotencyKey);
  });

  it("says while Core renders a document's file how often it tried, when it tries next, and why it failed", () => {
    const record = (rendering: unknown) => toPhiBillingDocumentRecord({
      document: document({ status: "pending", file: null, rendering }) as never,
      corrections: [],
      corrected: null,
      series: null,
      voidReason: null,
    }, "en", { renderingText: "Rendering: %1 tries, next %2" }, "UTC");
    const pending = record({ state: "pending", renderer: null, attempts: 2, error: "The renderer timed out.", nextAttemptAt: "2026-12-06T14:00:00.000Z" });
    expect(pending.renderingLine).toBe("Rendering: 2 tries, next Dec 6, 2026, 2:00 PM");
    expect(pending.renderingError).toBe("The renderer timed out.");
    for (const done of [null, { state: "rendered", renderer: "@phis/pdf", attempts: 1, error: null, nextAttemptAt: null }]) {
      expect(record(done)).toMatchObject({ renderingLine: null, renderingError: null });
    }
  });

  it("reads the person's own document with how to pay it, its lines and totals", async () => {
    const own = document({
      paymentState: { state: "open", paidMinor: "0", at: "2026-11-27T10:00:00.000Z" },
      creditedMinor: "0",
      dueAt: "2026-12-27T00:00:00.000Z",
      content: {
        locale: "en",
        currency: "CHF",
        basis: "final",
        seller: { name: "Phisys AG", addressLines: [], postalCode: null, city: null, country: "CH", taxId: null },
        buyer: null,
        lines: [{ description: "Pro", quantity: "1", unit: null, unitMinor: "3600", lineMinor: "3600", taxRate: "8.1", taxCategory: "standard", servicePeriod: null }],
        totals: {
          net: { currency: "CHF", minor: "3330" },
          taxes: [{ rate: "8.1", jurisdiction: "CH", taxability: "taxable", base: { currency: "CHF", minor: "3330" }, tax: { currency: "CHF", minor: "270" } }],
          total: { currency: "CHF", minor: "3600" },
        },
        servicePeriod: null,
        notes: null,
        payment: {
          dueAt: "2026-12-27T00:00:00.000Z",
          reference: "210000000003139471430009017",
          referenceType: "qr-reference",
          iban: "CH4431999123000889012",
          bic: "POFICHBEXXX",
          paymentCode: { scheme: "swiss-qr-bill", payload: "SPC\n0200\n1" },
          payRoute: null,
        },
        reminder: null,
      },
    });
    expect(toPhiBillingOwnDocumentRecord(own as never, "en", { taxText: "Tax %1 on %2: %3" }, "UTC")).toMatchObject({
      dueAt: "2026-12-27",
      openAmount: { currency: "CHF", minor: "3600" },
      iban: "CH44 3199 9123 0008 8901 2",
      bic: "POFICHBEXXX",
      paymentReference: "21 00000 00003 13947 14300 09017",
      paymentCode: "SPC\n0200\n1",
      net: { currency: "CHF", minor: "3330" },
      taxLines: `Tax 8.1% CH on ${formatPhisMoney({ currency: "CHF", minor: "3330" }, "en")}: ${formatPhisMoney({ currency: "CHF", minor: "270" }, "en")}`,
    });
    // A Provider's document has no content: the row, and nothing of how to pay it.
    expect(toPhiBillingOwnDocumentRecord(document({ content: null }) as never, "en")).toMatchObject({ iban: null, paymentCode: null, lines: null, net: null });

    const fetch = vi.fn(async () => new Response(JSON.stringify({ document: own }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const record = await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.readRecord({
      resourceKey: "own", rowIdentity: own.id, locale: "en", timeZone: "UTC", signal: new AbortController().signal,
    });
    expect(fetch.mock.calls[0]).toEqual([`/api/site/account/billing-documents/${own.id}`, expect.anything()]);
    expect((record as Record<string, unknown>).iban).toBe("CH44 3199 9123 0008 8901 2");
  });

  it("says how a document reaches its buyer, and what Accounting may still do about it", () => {
    const paper = toPhiBillingDocumentRow(document({ delivery: { channel: "paper", at: null } }) as never, {
      deliveryPendingText: "Noch nicht versandt",
    });
    expect(paper).toMatchObject({
      delivery: "paper", deliveredAt: null, deliveryLine: "Noch nicht versandt", printPending: true, toEmail: true, toPaper: false,
    });
    const sent = toPhiBillingDocumentRow(document({ delivery: { channel: "email", at: "2026-12-07T09:14:00.000Z" } }) as never, undefined, "en", "UTC");
    expect(sent).toMatchObject({ delivery: "email", deliveredAt: "2026-12-07T09:14:00.000Z", printPending: false, toEmail: false, toPaper: false });
    expect(sent.deliveryLine).toMatch(/^Sent /u);
    // Still to go out by e-mail: it may go on paper instead; a voided one goes nowhere.
    expect(toPhiBillingDocumentRow(document({ delivery: { channel: "email", at: null } }) as never)).toMatchObject({ toPaper: true, printPending: false });
    expect(toPhiBillingDocumentRow(document({ status: "voided", delivery: { channel: "paper", at: null } }) as never))
      .toMatchObject({ printPending: false, toEmail: false });
    // A document Core does not deliver says nothing about it.
    expect(toPhiBillingDocumentRow(document({ delivery: null }) as never)).toMatchObject({ delivery: null, deliveryLine: null, printPending: false });
    expect(toPhiBillingDocumentRow(document({ flags: PhisBillingDocumentFlag.IssuedByCore | PhisBillingDocumentFlag.DunningEnded }) as never).marks)
      .toEqual(["issuedByCore", "dunningEnded"]);
  });

  it("reads the documents to print and the dunning list, running or ended, and changes a document's delivery", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes("/dunning")) {
        return new Response(JSON.stringify({
          rows: [{
            invoice: document({ paymentState: { state: "open", paidMinor: "0", at: null }, dueAt: "2026-11-01T00:00:00.000Z" }),
            level: 1,
            reminders: [document({ id: "r1", kind: "reminder", number: "MAH-1" })],
            next: { action: "wait", reason: "not-due", at: "2026-12-15T00:00:00.000Z" },
          }],
          cursor: null,
        }), { status: 200 });
      }
      if (url.endsWith("/delivery")) return new Response(JSON.stringify({ document: document() }), { status: 200 });
      return answer([document({ delivery: { channel: "paper", at: null } })]);
    });
    vi.stubGlobal("fetch", fetch);
    const toPrint = await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "to-print", query: { pageSize: 50 }, locale: "en", timeZone: "UTC",
    } as never);
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe("/api/site/accounting/billing-documents/to-print?limit=50");
    expect(toPrint.rows[0]).toMatchObject({ printPending: true });
    const ended = await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "dunning", query: { pageSize: 50, filters: { ended: true } }, locale: "en", timeZone: "UTC",
      params: { levelTexts: { 1: "Zahlungserinnerung" }, nextAtText: "Am %1" },
    } as never);
    expect(String((fetch.mock.calls[1] as unknown[])[0])).toBe("/api/site/accounting/dunning?limit=50&state=ended");
    expect(ended.rows[0]).toMatchObject({ level: "1", reminderNumbers: ["MAH-1"], next: "not-due", settleable: true });
    expect(ended.rows[0]!.nextLine).toMatch(/^Am /u);
    await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "dunning", query: { pageSize: 50, filters: {} }, locale: "en", timeZone: "UTC",
    } as never);
    expect(String((fetch.mock.calls[2] as unknown[])[0])).toBe("/api/site/accounting/dunning?limit=50&state=running");
    const result = await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "action", resourceKey: "to-print", actionKey: "markSent", rowIdentity: "doc-1", query: {}, signal: new AbortController().signal,
    } as never);
    expect(result).toEqual({ status: "accepted", invalidation: "view" });
    const [url, init] = fetch.mock.calls[3] as unknown as [string, RequestInit];
    expect(url).toBe("/api/site/accounting/billing-documents/doc-1/delivery");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ action: "sent" });
  });

  it("names the next step of an invoice in dunning: the level it reminds of, or nothing once it ended", () => {
    const entry = (next: unknown) => ({ invoice: document(), level: 2, reminders: [], next }) as never;
    expect(toPhiBillingDunningRow(entry({ action: "remind", level: 3, at: null }), { levelTexts: { 3: "Letzte Mahnung" } }))
      .toMatchObject({ next: "remind", nextLine: "Letzte Mahnung", level: "2" });
    expect(toPhiBillingDunningRow(entry({ action: "end", at: null }))).toMatchObject({ next: "end", nextLine: null });
    expect(toPhiBillingDunningRow(entry(null))).toMatchObject({ next: null, nextLine: null });
  });

  it("opens a document in a tab of its own and downloads one in place, through the address Core signs", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ url: "/api/site/billing-documents/x/file?s=1", expiresAt: "2026-11-27T10:05:00.000Z" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    const open = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("window", { open, location: { assign } });
    const request = (actionKey: string) => ({ kind: "action", resourceKey: "own", actionKey, rowIdentity: "x" }) as never;
    await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.mutate(request("open"));
    await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.mutate(request("download"));
    expect(fetch.mock.calls.map((call) => [(call as unknown[])[0], JSON.parse(String(((call as unknown[])[1] as RequestInit).body))])).toEqual([
      ["/api/site/account/billing-documents/x/open", { disposition: "inline" }],
      ["/api/site/account/billing-documents/x/open", { disposition: "attachment" }],
    ]);
    expect(open).toHaveBeenCalledWith("/api/site/billing-documents/x/file?s=1", "_blank", "noopener,noreferrer");
    expect(assign).toHaveBeenCalledWith("/api/site/billing-documents/x/file?s=1");
  });
});

describe("a number series row", () => {
  it("reads its bits as the state and the yes/no a condition reads, and offers its id to the replacing Form", () => {
    const row = toPhiBillingSeriesRow({
      id: "s1",
      key: "invoice",
      label: "Invoices",
      template: "PHI-{YY}{xxxxx}",
      reset: "yearly",
      kinds: ["invoice"],
      sources: ["@phis/shop"],
      next: "PHI-2600001",
      flags: PhisBillingNumberSeriesFlag.Used,
      createdAt: "2026-11-27T10:00:00.000Z",
      closedAt: null,
    });
    expect(row).toMatchObject({ state: "used", used: true, closed: false, replaces: "s1", kinds: ["invoice"], numbers: ["invoice"] });
    // The customer number series names no kinds; the Table shows it numbering customers.
    expect(toPhiBillingSeriesRow({ ...row, key: "customer", kinds: [], sources: [] } as never)).toMatchObject({ kinds: [], numbers: ["customer"] });
    expect(toPhiBillingSeriesRow({ ...row, kinds: [], sources: [], flags: PhisBillingNumberSeriesFlag.Closed | PhisBillingNumberSeriesFlag.Used } as never))
      .toMatchObject({ state: "closed", closed: true });
  });
});

describe("the billing documents rows", () => {
  it("show nothing to pay for a voided or failed document, whatever its payment state says", () => {
    const paymentState = { state: "open", paidMinor: "0", at: "2026-11-27T10:00:00.000Z" };
    for (const status of ["voided", "failed"]) {
      expect(toPhiBillingDocumentRow(document({ status, paymentState, dueAt: "2026-01-01T00:00:00.000Z" }) as never))
        .toMatchObject({ openAmount: null, openLabel: null, paymentStatus: null, settleable: false });
    }
  });

  it("ask for a period as days of the Site's time zone", async () => {
    const fetch = vi.fn(async () => answer([]));
    vi.stubGlobal("fetch", fetch);
    await PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "site",
      query: { filters: { from: "2026-03-01", to: "2026-03-31" } },
      locale: "en",
      timeZone: "Europe/Zurich",
      signal: new AbortController().signal,
    });
    const url = new URL(String((fetch.mock.calls[0] as unknown[])[0]), "https://site.test");
    expect(url.searchParams.get("from")).toBe("2026-02-28T23:00:00.000Z");
    // Past the change to summer time.
    expect(url.searchParams.get("to")).toBe("2026-03-31T22:00:00.000Z");
  });
});
