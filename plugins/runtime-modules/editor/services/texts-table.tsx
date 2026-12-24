"use client";

import { useCallback, useMemo, useRef, type ReactNode } from "react";

import {
  buildPhiTablePageParams,
  createPhiTableProviderRequestInit,
  readPhiTableStringFilter,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import {
  PhiTableProviderClient,
  type PhiTableProviderRegistration,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  readPhiTableProviderResponse,
  sendPhiTableProviderRequest,
  type ReadPhiTableProviderResponseOptions,
} from "../../../../components/widgets/client/shared/phi-table-provider-response";
import {
  createPhiResponseReader,
  requirePhiField,
} from "../../../../components/widgets/config/strict-config-reader";
import { readPhiJsonPayload, readPhiRefusalText } from "../../../../helpers/client-json-request";
import { PHI_EDITOR_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY, PHI_EDITOR_TEXTS_RESOURCE_KEY } from "../ids";
import { readPhiEditorContentStates } from "../pages-workspace/model";
import { toPhiEditorTextRow, type PhiEditorTextRow } from "./texts-rows";

const PHI_EDITOR_TEXTS_RESOURCES = PHI_EDITOR_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY)?.resources ?? [];

const TEXTS_API_PATH = "/api/site/editor/texts";
const CONTENT_API_PATH = "/api/site/editor/content";
const RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = { subject: "Texts" };

/**
 * Takes a text's submission or its live version back. A refusal (`4xx`) means the row may no longer say what
 * is so: its sentence is shown and the list read again.
 */
async function deletePhiEditorText(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, method: "DELETE" });
  if (response.status >= 400 && response.status < 500) {
    const message = readPhiRefusalText(await readPhiJsonPayload(response))
      ?? `Texts request failed with status ${response.status}.`;
    return { status: "accepted" as const, invalidation: "resource" as const, message };
  }
  await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS);
  return { status: "accepted" as const, invalidation: "resource" as const };
}

/** Core's Texts list for the Table, its dialog's record, and the acts of a row. */
export function PhiEditorTextsTableProviderClient({ children }: { children: ReactNode }) {
  const rowsRef = useRef(new Map<number, PhiEditorTextRow>());

  const query = useCallback(async (request: PhiTableProviderQueryRequest) => {
    if (request.resourceKey !== PHI_EDITOR_TEXTS_RESOURCE_KEY) {
      throw new PhiTableProviderError("resource-not-found", `Unknown texts resource "${request.resourceKey}".`);
    }
    const params = buildPhiTablePageParams(request.query);
    const search = request.query.search?.trim() ?? "";
    if (search) params.set("search", search);
    for (const key of ["state", "area"] as const) {
      const value = readPhiTableStringFilter(request.query, key);
      if (value && value !== "all") params.set(key, value);
    }
    const sort = request.query.sorts?.[0];
    if (sort) {
      params.set("sortKey", sort.key);
      params.set("sortOrder", sort.direction === "descending" ? "descend" : "ascend");
    }
    const answer = createPhiResponseReader(
      await readPhiTableProviderResponse<unknown>(
        await fetch(`${TEXTS_API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(request.signal)),
        RESPONSE_OPTIONS,
      ),
      "The Texts list",
    );
    const list = answer.record.rows;
    if (!Array.isArray(list)) answer.fail("rows", "a list");
    const rows = (list as unknown[]).map(toPhiEditorTextRow);
    for (const row of rows) rowsRef.current.set(row.id, row);
    return { rows, total: requirePhiField(answer, "total", "a whole number", answer.integer) };
  }, []);

  const readRow = useCallback((rowIdentity: string | number | null) => {
    const row = rowIdentity == null ? null : rowsRef.current.get(Number(rowIdentity));
    if (!row) {
      throw new PhiTableProviderError(
        "record-not-loaded",
        "That text is no longer in the current view. Reload the Table and try again.",
      );
    }
    return row;
  }, []);

  /*
   * The dialog's record, read anew for each opening: it saves against the version it names, and the list's
   * may be written past by then -- a save that ran into that is solved by opening the text again.
   */
  const readRecord = useCallback(async ({ rowIdentity, signal }: PhiTableProviderRecordRequest) => {
    const row = readRow(rowIdentity);
    const params = new URLSearchParams({ instanceIds: row.instanceId });
    const state = readPhiEditorContentStates(await readPhiTableProviderResponse<unknown>(
      await fetch(`${CONTENT_API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
      RESPONSE_OPTIONS,
    )).get(row.instanceId);
    if (!state || state.currentVersionId === null || typeof state.value !== "string") {
      throw new PhiTableProviderError("request-failed", "That text is no longer there. Reload the Table.");
    }
    return { ...row, value: state.value, baseVersionId: state.currentVersionId };
  }, [readRow]);

  const mutate = useCallback(async (request: PhiTableProviderMutationRequest) => {
    if (request.kind !== "action") {
      throw new PhiTableProviderError("mutation-not-supported", "Texts are edited in their dialog.");
    }
    if (request.actionKey === "refresh") {
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    const row = readRow(request.rowIdentity ?? null);
    const init = createPhiTableProviderRequestInit(request.signal);
    const item = { items: [{ contentId: row.id, versionId: row.baseVersionId }] };
    if (request.actionKey === "submit") {
      await sendPhiTableProviderRequest(`${CONTENT_API_PATH}/submit`, init, "POST", RESPONSE_OPTIONS, item);
    } else if (request.actionKey === "publish") {
      await sendPhiTableProviderRequest(`${CONTENT_API_PATH}/publish`, init, "POST", RESPONSE_OPTIONS, item);
    } else if (request.actionKey === "sendBack") {
      await sendPhiTableProviderRequest(
        `${CONTENT_API_PATH}/submit?contentId=${row.id}`,
        init,
        "DELETE",
        RESPONSE_OPTIONS,
      );
    } else if (request.actionKey === "withdrawSubmission") {
      return deletePhiEditorText(`${CONTENT_API_PATH}/submit?contentId=${row.id}`, init);
    } else if (request.actionKey === "takeOffLive") {
      return deletePhiEditorText(`${CONTENT_API_PATH}/publish?contentId=${row.id}`, init);
    } else {
      throw new PhiTableProviderError("action-not-supported", `"${request.actionKey}" does not apply to a text.`);
    }
    return { status: "accepted" as const, invalidation: "resource" as const };
  }, [readRow]);

  const registration = useMemo<PhiTableProviderRegistration>(() => ({
    key: PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
    resources: PHI_EDITOR_TEXTS_RESOURCES,
    query,
    readRecord,
    mutate,
  }), [mutate, query, readRecord]);

  return <PhiTableProviderClient registration={registration}>{children}</PhiTableProviderClient>;
}
