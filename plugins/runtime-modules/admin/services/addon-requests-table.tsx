"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiJsonPayload } from "../../../../helpers/client-json-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { createPhiTableProviderRequestInit } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
} from "../../../../types/table-widget";
import { readPhiAddonRequestRows } from "../addon-requests";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";

const API_PATH = "/api/site/admin/addon-requests";
const RESPONSE_OPTIONS = { subject: "Add-on request" };

async function query({ signal }: PhiTableProviderQueryRequest) {
  const rows = readPhiAddonRequestRows(await readPhiTableProviderResponse<unknown>(
    await fetch(API_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  ));
  if (!rows) throw new PhiTableProviderError("invalid-response", "Add-on request list is invalid.");
  return { rows, total: rows.length };
}

/** `add` opens the dialog (the Form writes); `withdraw` is the one write made here. */
async function mutate(request: PhiTableProviderMutationRequest) {
  if (request.kind === "action" && request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.kind !== "action" || request.actionKey !== "withdraw") {
    throw new PhiTableProviderError("action-not-supported", "Add-on requests take a withdraw only.");
  }
  const response = await fetch(`${API_PATH}?id=${encodeURIComponent(String(request.rowIdentity ?? ""))}`, {
    ...createPhiTableProviderRequestInit(request.signal),
    method: "DELETE",
  });
  if (response.status === 404 || response.status === 409) {
    const payload = await readPhiJsonPayload<{ code?: unknown }>(response.clone());
    const code = response.status === 404 ? "not_found" : String(payload?.code ?? "");
    const words = isPhiRecord(request.params?.words) ? request.params.words : {};
    const message = words[code];
    // Gone or closed already: accepted with the sentence, because only an accepted result reads the list again.
    if ((code === "not_found" || code === "closed") && typeof message === "string") {
      return { status: "accepted" as const, invalidation: "view" as const, message };
    }
  }
  await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS);
  return { status: "accepted" as const, invalidation: "view" as const };
}

export const PhiAdminAddonRequestsTableProviderClient = createPhiTableProviderClient({
  key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.addonRequests,
  resources: PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS
    .find((descriptor) => descriptor.key === PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.addonRequests)?.resources ?? [],
  query,
  mutate,
});
