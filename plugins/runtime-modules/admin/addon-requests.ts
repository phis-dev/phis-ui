import { PhisSiteAddonRequestFlag } from "@phis/contracts/addon";

import { isPhiRecord } from "../../../helpers/is-record";

/** `GET /api/site/admin/addon-requests` as rows, or null where the answer is malformed. */
export function readPhiAddonRequestRows(payload: unknown) {
  if (!isPhiRecord(payload) || !Array.isArray(payload.requests)) return null;
  const rows = [];
  for (const request of payload.requests) {
    if (!isPhiRecord(request) || typeof request.id !== "string" || typeof request.addonId !== "string"
      || typeof request.flags !== "number") {
      return null;
    }
    const { flags } = request;
    const status = (flags & PhisSiteAddonRequestFlag.Fulfilled) !== 0 ? "fulfilled"
      : (flags & PhisSiteAddonRequestFlag.Declined) !== 0 ? "declined"
        : (flags & PhisSiteAddonRequestFlag.Withdrawn) !== 0 ? "withdrawn"
          : "open";
    const requestedBy = isPhiRecord(request.requestedBy) ? request.requestedBy.name : null;
    rows.push({
      id: request.id,
      addonId: request.addonId,
      name: typeof request.name === "string" ? request.name : "",
      note: typeof request.note === "string" ? request.note : "",
      answer: typeof request.answer === "string" ? request.answer : "",
      status,
      open: status === "open",
      requestedBy: typeof requestedBy === "string" ? requestedBy : "",
      createdAt: typeof request.createdAt === "string" ? request.createdAt : null,
      closedAt: typeof request.closedAt === "string" ? request.closedAt : null,
    });
  }
  return rows;
}
