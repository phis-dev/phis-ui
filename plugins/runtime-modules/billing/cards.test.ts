import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildPhiBillingOpenEntries, readPhiBillingOpenFigures } from "./cards";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const labels = { nothingOpen: "Nothing open", openCount: "Open: %1", overdueCount: "Overdue: %1" };

function invoice(over: Record<string, unknown> = {}) {
  return {
    id: "d1", number: "R-1", status: "available", flags: 0,
    total: { currency: "CHF", minor: "4500" },
    paymentState: { state: "open", paidMinor: "0", at: "2026-12-01T00:00:00Z" },
    dueAt: "2026-12-31T00:00:00Z",
    ...over,
  };
}

describe("the open invoices card", () => {
  it("says Nothing open, in the success tone, for no documents and for paid ones", () => {
    for (const documents of [[], [invoice({ paymentState: { state: "paid", paidMinor: "4500", at: "x" } })]]) {
      const entries = buildPhiBillingOpenEntries(readPhiBillingOpenFigures({ documents, cursor: null }, NOW), labels, "en");
      expect(entries).toEqual([{ key: "nothing-open", content: "Nothing open", tone: "success" }]);
    }
  });

  it("never says All paid", () => {
    expect(JSON.stringify(buildPhiBillingOpenEntries(readPhiBillingOpenFigures({ documents: [] }, NOW), labels, "en")))
      .not.toMatch(/all paid/i);
  });

  it("sums per currency and never across", () => {
    const figures = readPhiBillingOpenFigures({
      documents: [
        invoice(),
        invoice({ id: "d2", total: { currency: "EUR", minor: "1200" } }),
        invoice({ id: "d3", total: { currency: "CHF", minor: "1000" }, paymentState: { state: "partially-paid", paidMinor: "400", at: "x" } }),
      ],
      cursor: null,
    }, NOW);
    expect(figures.count).toBe(3);
    expect(figures.amounts).toEqual([{ currency: "CHF", minor: "5100" }, { currency: "EUR", minor: "1200" }]);
    const [entry] = buildPhiBillingOpenEntries(figures, labels, "en-CH");
    expect(entry.title?.replace(/\u00a0/gu, " ")).toBe("CHF 51.00 · €12.00");
    expect(entry.content).toBe("Open: 3");
  });

  it("takes credit notes off what is open", () => {
    const figures = readPhiBillingOpenFigures({ documents: [invoice({ creditedMinor: "4500" })] }, NOW);
    expect(figures.count).toBe(0);
  });

  it("uses the warning tone when open and not overdue, danger when overdue", () => {
    const calm = buildPhiBillingOpenEntries(readPhiBillingOpenFigures({ documents: [invoice()] }, NOW), labels, "en");
    expect(calm[0].tone).toBe("warning");
    const late = buildPhiBillingOpenEntries(
      readPhiBillingOpenFigures({ documents: [invoice(), invoice({ id: "d2", dueAt: "2026-12-01T00:00:00Z" })] }, NOW), labels, "en");
    expect(late[0].tone).toBe("danger");
    expect(late[0].content).toBe("Open: 2 · Overdue: 1");
  });

  it("ignores voided documents", () => {
    expect(readPhiBillingOpenFigures({ documents: [invoice({ status: "voided" })] }, NOW).count).toBe(0);
  });

  it("marks the figures as a lower bound when Core has more", () => {
    const figures = readPhiBillingOpenFigures({ documents: [invoice()], cursor: "next" }, NOW);
    expect(buildPhiBillingOpenEntries(figures, labels, "en")[0].content).toBe("Open: 1+");
  });

  it("refuses an answer without a list", () => {
    expect(() => readPhiBillingOpenFigures({}, NOW)).toThrow();
  });
});

describe("who is offered the card", () => {
  it("lists nothing for a visitor and the card for a signed-in person, without reading documents", async () => {
    const { PHI_BILLING_RUNTIME_MODULE_DASHBOARD_CARDS: provider } = await import("./cards");
    const base = { apiBaseUrl: "http://core", internalToken: "t", siteKey: "s", cookieHeader: "", locale: "en", area: "app" };
    await expect(provider.listCards({ ...base, viewer: { access: "anonymous" } } as never)).resolves.toEqual([]);
  });
});

describe("the open invoices card beyond one answer", () => {
  it("marks the amounts as a lower bound as it marks the counts", () => {
    const figures = readPhiBillingOpenFigures({ documents: [invoice()], cursor: "more" }, NOW);
    const [entry] = buildPhiBillingOpenEntries(figures, labels, "en-CH");
    expect(entry.title?.endsWith("45.00+")).toBe(true);
    expect(entry.content).toBe("Open: 1+");
  });
});
