import { PhisBillingDocumentFlag, phisBillingOpenMinor, type PhisBillingDocument } from "@phis/contracts/billing";

/** The payment states that leave something open: the ones a payment is recorded for or written off. */
export const PHI_BILLING_OPEN_STATES: ReadonlySet<string> = new Set(["open", "partially-paid"]);

export type PhiBillingOpenDocument = Pick<PhisBillingDocument, "total" | "paymentState"> & {
  status?: string;
  flags?: number;
  creditedMinor?: string;
};

/** A voided or failed document asks for no money. Core keeps its payment state, so that alone does not say. */
export function isPhiBillingDocumentDead(document: { status?: string; flags?: number }) {
  return document.status === "voided" || document.status === "failed" ||
    ((document.flags ?? 0) & PhisBillingDocumentFlag.Voided) !== 0;
}

/** What is still open of a document, in minor units; null for nothing. Throws on amounts it cannot read. */
export function readPhiBillingOpenMinor(document: PhiBillingOpenDocument): string | null {
  const state = document.paymentState;
  if (!state || !PHI_BILLING_OPEN_STATES.has(state.state) || isPhiBillingDocumentDead(document)) return null;
  const open = phisBillingOpenMinor({
    total: document.total,
    creditedMinor: document.creditedMinor ?? "0",
    paymentState: state,
  });
  return open === "0" ? null : open;
}
