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
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  buildPhiWellKnownFileUrl,
  PHI_WELL_KNOWN_PATH,
  readPhiWellKnownRefusal,
  readPhiWellKnownRows,
  setPhiWellKnownListedNames,
} from "../well-known";

const RESPONSE_OPTIONS = { subject: "Well-known file" };

async function query({ signal }: PhiTableProviderQueryRequest) {
  const rows = readPhiWellKnownRows(await readPhiTableProviderResponse<unknown>(
    await fetch(PHI_WELL_KNOWN_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  ));
  if (!rows) throw new PhiTableProviderError("invalid-response", "Well-known file list is invalid.");
  setPhiWellKnownListedNames(rows.map((row) => row.name));
  return { rows, total: rows.length };
}

/** `upload` and `replace` open the dialog Widget; removing is written here. */
async function mutate(request: PhiTableProviderMutationRequest) {
  if (request.kind === "action" && request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.kind !== "action" || request.actionKey !== "remove") {
    throw new PhiTableProviderError("action-not-supported", "Well-known files take a remove only.");
  }
  const response = await fetch(buildPhiWellKnownFileUrl(String(request.rowIdentity ?? "")), {
    ...createPhiTableProviderRequestInit(request.signal),
    method: "DELETE",
  });
  if (!response.ok) {
    const words = isPhiRecord(request.params?.words) ? request.params.words as Record<string, string> : {};
    const refused = readPhiWellKnownRefusal(await readPhiJsonPayload(response.clone()), words);
    // Gone already: accepted with the sentence, because only an accepted result reads the list again.
    if (refused.code === "not_found") {
      return { status: "accepted" as const, invalidation: "view" as const, message: refused.message };
    }
    if (refused.code !== "failed") {
      return { status: "rejected" as const, invalidation: "none" as const, errorCode: refused.code, message: refused.message };
    }
  }
  await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS);
  return { status: "accepted" as const, invalidation: "view" as const };
}

export const PhiAdminWellKnownTableProviderClient = createPhiTableProviderClient({
  key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.wellKnown,
  resources: PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS
    .find((descriptor) => descriptor.key === PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.wellKnown)?.resources ?? [],
  query,
  mutate,
});
