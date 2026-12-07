import type { getPhiBillingDocumentLabels } from "../labels";
import { PHI_BILLING_DOCUMENT_PARAM_KEYS } from "../ids";
import type { PhiTableActionDefinition, PhiTableColumnDefinition, PhiTableFooterConfig } from "../../../../types/table-widget";

type Labels = Awaited<ReturnType<typeof getPhiBillingDocumentLabels>>;

/*
 * What both document Tables share -- the App's of the person's own and Accounting's of the whole Site:
 * the columns and their words, the colours of a state, and the two acts that open a document through
 * Core's signed address.
 */

const STATUS_COLORS = { pending: "processing", available: "success", voided: "default", failed: "error" } as const;
const PAYMENT_COLORS = {
  open: "warning",
  "partially-paid": "processing",
  overdue: "error",
  paid: "success",
  "written-off": "default",
} as const;
const MARK_COLORS = {
  voided: "default",
  credited: "processing",
  detached: "warning",
  issuedByCore: "default",
  dunningEnded: "error",
} as const;
const DELIVERY_COLORS = { email: "default", paper: "processing" } as const;

/**
 * The columns of a document list: date, kind, number, description, issuer, total, state, payment and due
 * date. The payment is Core's state, or overdue past the due date, with what is still open under it.
 */
export function buildPhiBillingDocumentColumns(labels: Labels, extra: readonly PhiTableColumnDefinition[] = []): PhiTableColumnDefinition[] {
  return [
    { key: "issuedAt", fieldKey: "issuedAt", title: labels.columns.date, renderer: "datetime", sizing: { mode: "content" } },
    { key: "kind", fieldKey: "kind", title: labels.columns.kind, valueMap: labels.kinds, sizing: { mode: "content" } },
    { key: "number", fieldKey: "number", title: labels.columns.number, renderer: "code", sizing: { mode: "content" } },
    {
      key: "label",
      fieldKey: "label",
      title: labels.columns.label,
      // A credit note or a reminder says which invoice it belongs to, under its own line.
      secondary: { fieldKey: "correctsLabel" },
      sizing: { mode: "fill", minWidth: 200 },
    },
    { key: "issuer", fieldKey: "issuerName", title: labels.columns.issuer, sizing: { mode: "content" } },
    {
      key: "total",
      fieldKey: "total",
      title: labels.columns.total,
      description: labels.columns.totalHint,
      renderer: "money",
      align: "right",
      secondary: { fieldKey: "presentment", renderer: "money" },
      sizing: { mode: "content" },
    },
    {
      key: "status",
      fieldKey: "status",
      title: labels.columns.state,
      renderer: "badge",
      valueMap: labels.statuses,
      tagColorMap: STATUS_COLORS,
      sizing: { mode: "content" },
    },
    {
      key: "paymentState",
      fieldKey: "paymentStatus",
      title: labels.columns.payment,
      renderer: "badge",
      valueMap: labels.paymentStatuses,
      tagColorMap: PAYMENT_COLORS,
      secondary: { fieldKey: "openLabel" },
      sizing: { mode: "content" },
    },
    { key: "dueAt", fieldKey: "dueAt", title: labels.columns.due, renderer: "date", sizing: { mode: "content" } },
    ...extra,
  ];
}

/** The marks of a document -- voided, credited, detached -- as tags, for staff. */
export function buildPhiBillingDocumentMarksColumn(labels: Labels): PhiTableColumnDefinition {
  return {
    key: "marks",
    fieldKey: "marks",
    title: labels.columns.marks,
    renderer: "tags",
    valueMap: labels.marks,
    tagColorMap: MARK_COLORS,
    sizing: { mode: "content" },
  };
}

/** The line under a document list: how many documents this page of it shows (a list read by cursor counts no whole). */
export function buildPhiBillingDocumentFooter(labels: Labels): PhiTableFooterConfig {
  return { template: labels.footer, values: [{ key: "rows", value: { source: "core", fieldKey: "pageRows" } }] };
}

/** What the Provider is told by the Page: the words it writes into a row (`services/documents-table.tsx`). */
export function buildPhiBillingDocumentParams(labels: Labels) {
  return {
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.forInvoiceText]: labels.forInvoice,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.openText]: labels.openText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.methodTexts]: labels.methods,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.reminderText]: labels.reminderText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.recordedByText]: labels.recordedByText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.taxText]: labels.taxText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.renderingText]: labels.renderingText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.deliverySentText]: labels.delivery.sentText,
    [PHI_BILLING_DOCUMENT_PARAM_KEYS.deliveryPendingText]: labels.delivery.pendingText,
  };
}

/** How a document reaches its buyer, for staff: the way as a tag, and under it when it went out or that it waits. */
export function buildPhiBillingDocumentDeliveryColumn(labels: Labels): PhiTableColumnDefinition {
  return {
    key: "delivery",
    fieldKey: "delivery",
    title: labels.delivery.column,
    description: labels.delivery.hint,
    renderer: "badge",
    valueMap: labels.delivery.channels,
    tagColorMap: DELIVERY_COLORS,
    secondary: { fieldKey: "deliveryLine" },
    sizing: { mode: "content" },
  };
}

/**
 * Accounting's acts on a document's delivery, each asking first: mark one on paper as sent once printed and
 * posted, and send one still to go out by email instead of by post or the other way. Each shows only where
 * the row says it applies; Core refuses the rest.
 */
export function buildPhiBillingDocumentDeliveryActions(labels: Labels): PhiTableActionDefinition[] {
  const act = (key: "markSent" | "deliverByEmail" | "deliverOnPaper", icon: string, when: string): PhiTableActionDefinition => ({
    key,
    label: labels.delivery.actions[key],
    icon,
    display: "icon",
    execution: "provider",
    visibleWhen: { source: "row", valuePath: when, operator: "truthy" },
    confirm: {
      title: labels.delivery.confirm[key].title,
      description: labels.delivery.confirm[key].text,
      okText: labels.delivery.confirm[key].ok,
      cancelText: labels.delivery.cancel,
    },
  });
  return [
    act("markSent", "check", "printPending"),
    act("deliverByEmail", "mail", "toEmail"),
    act("deliverOnPaper", "file-text", "toPaper"),
  ];
}

/** Open (in a tab of its own) and Download, each through a signed address Core gives for the one document. */
export function buildPhiBillingDocumentOpenActions(labels: Labels): PhiTableActionDefinition[] {
  return [
    { key: "open", label: labels.actions.open, icon: "eye", display: "icon", execution: "provider" },
    { key: "download", label: labels.actions.download, icon: "download", display: "icon", execution: "provider" },
  ];
}

export const PHI_BILLING_DOCUMENT_COLORS = { status: STATUS_COLORS, payment: PAYMENT_COLORS, marks: MARK_COLORS, delivery: DELIVERY_COLORS } as const;
