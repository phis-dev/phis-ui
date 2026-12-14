import "server-only";

import { PhisBillingDocumentFlag, type PhisBillingDocument } from "@phis/contracts/billing";
import { formatPhisMoney } from "@phis/contracts/payments";
import type { PhiTimelineEntry } from "@phis/contracts/timeline";

import { definePhiDashboardCardRead } from "../../../gateway/dashboard-card-memo";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../gateway/label-set";
import { fetchPhiSiteApi } from "../../../gateway/site-api-request";
import { PHI_TR_CTX_WEB_UI_LABEL } from "../../../gateway/tr";
import { PHI_VIEWER_ACCESS_AUTHENTICATED } from "../../../types/access";
import {
  createPhiDashboardCardId,
  type PhiDashboardCardContext,
  type PhiDashboardCardDescriptor,
  type PhiDashboardCardId,
  type PhiDashboardCardPayload,
  type PhiDashboardCardProvider,
} from "../../../types/dashboard-cards";
import { PHI_BILLING_PAGE_PRESET_KEYS, PHI_BILLING_RUNTIME_MODULE_ID, PHI_BILLING_RUNTIME_MODULE_IDENTITY } from "./ids";

/**
 * The Billing Module's card on the App Dashboard: what the signed-in person still has to pay.
 *
 * It is offered to everybody signed in and then also says that nothing is open -- a person with no
 * invoice at all is told so rather than left without the card. The figures come from the person's own
 * route (`GET /api/site/account/billing-documents`, the one the page "Invoices and receipts" reads),
 * asked once with the viewer's session at the size Core allows. A document counts as open where its
 * payment state leaves something open (`open`, `partially-paid`), less what a credit note took off and
 * what was paid; it is overdue where it is open past its due date. Amounts are summed per currency and
 * never across currencies.
 *
 * It is a `list` card with one line, not a `stat` card: only an entry carries a tone, and the line is
 * red where something is overdue and green where nothing is open.
 */

const PHI_BILLING_CARD_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_BILLING_RUNTIME_MODULE_IDENTITY, {
  key: "cards:billing",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    eyebrow: "Billing",
    title: "Open invoices",
    description: "What is still to be paid",
    nothingOpen: "Nothing open",
    // %1: how many documents are open.
    openCount: definePhiMessageLabel("Open: %1"),
    // %1: how many of them are past their due date.
    overdueCount: definePhiMessageLabel("Overdue: %1"),
    openMeta: "Open the page to see and pay them",
  },
});

export const PHI_BILLING_OPEN_CARD_ID = createPhiDashboardCardId(PHI_BILLING_RUNTIME_MODULE_ID, "open-invoices");

/** What Core answers at most for one list (`limit`). */
const ACCOUNT_LIST_LIMIT = 100;
const OPEN_STATES: ReadonlySet<string> = new Set(["open", "partially-paid"]);

type Labels = Awaited<ReturnType<typeof readLabels>>;

function readLabels(context: PhiDashboardCardContext) {
  return getPhiLabelSet({
    apiBaseUrl: context.apiBaseUrl,
    internalToken: context.internalToken,
    locale: context.locale,
  }, PHI_BILLING_CARD_LABEL_SET);
}

export type PhiBillingOpenFigures = {
  /** Open documents read. */
  count: number;
  overdue: number;
  /** Open minor units per currency, in the order the currencies first appeared. */
  amounts: Array<{ currency: string; minor: string }>;
  /** More documents than one answer holds: the figures are a lower bound. */
  more: boolean;
};

/** What the route answered, reduced to what is open. Throws where the answer is not Core's shape. */
export function readPhiBillingOpenFigures(answer: unknown, now = Date.now()): PhiBillingOpenFigures {
  const record = (answer ?? {}) as { documents?: unknown; cursor?: unknown };
  if (!Array.isArray(record.documents)) {
    throw new Error("Core answered the person's billing documents without a list.");
  }
  const totals = new Map<string, bigint>();
  let count = 0;
  let overdue = 0;
  for (const row of record.documents as Array<Partial<PhisBillingDocument> & { creditedMinor?: string; dueAt?: string | null }>) {
    const state = row?.paymentState;
    if (!state || !OPEN_STATES.has(state.state)) continue;
    if (row.status === "voided" || row.status === "failed") continue;
    if (typeof row.flags === "number" && (row.flags & PhisBillingDocumentFlag.Voided) !== 0) continue;
    let open: bigint;
    try {
      open = BigInt(row.total!.minor) - BigInt(row.creditedMinor ?? "0") - BigInt(state.paidMinor);
    } catch {
      throw new Error(`Core answered billing document "${String(row.number)}" without readable amounts.`);
    }
    if (open <= BigInt(0)) continue;
    const currency = String(row.total!.currency);
    totals.set(currency, (totals.get(currency) ?? BigInt(0)) + open);
    count += 1;
    const due = typeof row.dueAt === "string" ? Date.parse(row.dueAt) : Number.NaN;
    if (Number.isFinite(due) && due < now) overdue += 1;
  }
  return {
    count,
    overdue,
    amounts: [...totals].map(([currency, minor]) => ({ currency, minor: minor.toString() })),
    more: typeof record.cursor === "string",
  };
}

/** The card's one line: the amounts per currency and how many are open and overdue, or "Nothing open". */
export function buildPhiBillingOpenEntries(
  figures: PhiBillingOpenFigures,
  labels: Pick<Labels, "nothingOpen" | "openCount" | "overdueCount">,
  locale: string,
): PhiTimelineEntry[] {
  if (figures.count === 0) {
    return [{ key: "nothing-open", content: labels.nothingOpen, tone: "success" }];
  }
  const format = (value: number) => `${new Intl.NumberFormat(locale).format(value)}${figures.more ? "+" : ""}`;
  const counts = [labels.openCount.replace("%1", format(figures.count))];
  if (figures.overdue > 0) counts.push(labels.overdueCount.replace("%1", format(figures.overdue)));
  return [{
    key: "open",
    title: figures.amounts.map((money) => formatPhisMoney(money, locale)).join(" · "),
    content: counts.join(" · "),
    tone: figures.overdue > 0 ? "danger" : "warning",
  }];
}

/** The person's documents, read once per Dashboard. */
const readOpenFigures = definePhiDashboardCardRead(async (context) => readPhiBillingOpenFigures(
  await fetchPhiSiteApi<unknown>({
    context: "PHI_BILLING_OPEN_CARD",
    apiBaseUrl: context.apiBaseUrl,
    internalToken: context.internalToken,
    siteKey: context.siteKey,
    locale: context.locale,
    cookieHeader: context.cookieHeader,
    path: "/api/site/account/billing-documents",
    searchParams: { limit: String(ACCOUNT_LIST_LIMIT) },
    failure: "Failed to read your billing documents",
  }),
));

export const PHI_BILLING_RUNTIME_MODULE_DASHBOARD_CARDS: PhiDashboardCardProvider = {
  async listCards(context): Promise<readonly PhiDashboardCardDescriptor[]> {
    // The route is the person's own and refuses a visitor.
    if (context.viewer.access !== "authenticated") return [];
    const labels = await readLabels(context);
    return [{
      cardId: PHI_BILLING_OPEN_CARD_ID,
      form: "list",
      eyebrow: labels.eyebrow,
      title: labels.title,
      description: labels.description,
      mark: "antd:file-text",
      target: { ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID, presetKey: PHI_BILLING_PAGE_PRESET_KEYS.appDocuments },
      accessPolicy: PHI_VIEWER_ACCESS_AUTHENTICATED,
    }];
  },

  async resolveCard(cardId: PhiDashboardCardId, context): Promise<PhiDashboardCardPayload> {
    if (cardId !== PHI_BILLING_OPEN_CARD_ID) {
      throw new Error(`Unknown Billing Dashboard card "${cardId}".`);
    }
    const [labels, figures] = await Promise.all([readLabels(context), readOpenFigures(context)]);
    return {
      cardId,
      entries: buildPhiBillingOpenEntries(figures, labels, context.locale),
      description: labels.description,
      meta: figures.count > 0 ? labels.openMeta : undefined,
      error: null,
      resolvedAt: new Date().toISOString(),
    };
  },
};
