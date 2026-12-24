"use client";

import { useCallback, useMemo, useRef, type ReactNode } from "react";

import {
  createPhiTableProviderRequestInit,
  readPhiTableRows,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
} from "../../../../types/table-widget";
import {
  PhiTableProviderClient,
  type PhiTableProviderRegistration,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  readPhiTableProviderResponse,
  type ReadPhiTableProviderResponseOptions,
} from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { PHI_EDITOR_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY, PHI_EDITOR_RELEASES_RESOURCE_KEY } from "../ids";
import { buildPhiReleaseRows, type PhiReleaseRow } from "./releases-rows";

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const PHI_EDITOR_RELEASES_RESOURCES = PHI_EDITOR_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY)?.resources ?? [];

const RELEASES_API_PATH = "/api/site/editor/releases";
const RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = { subject: "Releases" };

/** The words the Provider writes itself, what an act can tell the Publisher among them, in the reader's language (the Page's Label Sets). */
type ReleaseMessages = {
  submissionChanged: string;
  withdrawnOneText: string;
  withdrawnTexts: string;
  image: string;
  published: string;
  sentBack: string;
};

function readMessages(params: Record<string, unknown> | undefined): ReleaseMessages {
  const labels = params?.labels as Partial<ReleaseMessages> | undefined;
  if (!labels?.submissionChanged || !labels.withdrawnOneText || !labels.withdrawnTexts || !labels.image
    || !labels.published || !labels.sentBack) {
    throw new PhiTableProviderError("request-failed", "Releases table parameters are missing.");
  }
  return labels as ReleaseMessages;
}

/**
 * The Publisher's queue for a Table, and its two acts: publish what was submitted, or send it back.
 *
 * A refusal keeps its reason: Core answers `403` to anybody who may not publish and `409` to a version
 * somebody wrote past, and that sentence is what the Table shows.
 */
export function PhiEditorReleasesTableProviderClient({ children }: { children: ReactNode }) {
  const rowsRef = useRef(new Map<string, PhiReleaseRow>());

  const query = useCallback(async ({ resourceKey, params, signal }: PhiTableProviderQueryRequest) => {
    if (resourceKey !== PHI_EDITOR_RELEASES_RESOURCE_KEY) {
      throw new PhiTableProviderError("resource-not-found", `Unknown releases resource "${resourceKey}".`);
    }
    const result = await readPhiTableProviderResponse<{ items?: unknown }>(
      await fetch(RELEASES_API_PATH, createPhiTableProviderRequestInit(signal)),
      RESPONSE_OPTIONS,
    );
    const rows = buildPhiReleaseRows(readPhiTableRows(result?.items), readMessages(params).image);
    rowsRef.current = new Map(rows.map((row) => [row.id, row]));
    // The acts stay here; the Table gets the words.
    const visible = rows.map((row) => {
      const { publish, reject, ...rest } = row;
      void publish;
      void reject;
      return rest;
    });
    // The footer counts what waits; the texts under a Page or Shell are part of that one release.
    const waiting = visible.filter((row) => row.parentId === null).length;
    return { rows: visible, total: waiting, page: 1, pageSize: Math.max(visible.length, 1) };
  }, []);

  const mutate = useCallback(async (request: PhiTableProviderMutationRequest) => {
    if (request.kind !== "action") {
      throw new PhiTableProviderError("mutation-not-supported", "Releases are acted on, not edited.");
    }
    if (request.actionKey === "refresh") {
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    const row = rowsRef.current.get(String(request.rowIdentity));
    if (!row) {
      throw new PhiTableProviderError(
        "record-not-loaded",
        "That item is no longer in the current view. Reload the Table and try again.",
      );
    }
    const act = request.actionKey === "publish" ? row.publish : request.actionKey === "reject" ? row.reject : null;
    if (!act) {
      throw new PhiTableProviderError("action-not-supported", `"${request.actionKey}" does not apply to this item.`);
    }
    const messages = readMessages(request.params);
    const response = await fetch(act.path, {
      method: act.method,
      cache: "no-store",
      credentials: "include",
      headers: {
        accept: "application/json",
        ...(act.body ? { "content-type": "application/json" } : {}),
      },
      ...(act.body ? { body: JSON.stringify(act.body) } : {}),
      signal: request.signal,
    });
    // What was listed is not what is submitted any more: the list is read again, and the act repeated by hand.
    if (response.status === 409) {
      const refusal = (await response.clone().json().catch(() => null)) as { code?: unknown } | null;
      if (refusal?.code === "submission_changed") {
        return { status: "accepted" as const, invalidation: "resource" as const, message: messages.submissionChanged };
      }
    }
    const answer = await readPhiTableProviderResponse<{ withdrawnContents?: unknown }>(response, RESPONSE_OPTIONS);
    const offline = Array.isArray(answer?.withdrawnContents) ? answer.withdrawnContents.length : 0;
    // Either act takes the row out of the queue, so the whole list is read again.
    const done = request.actionKey === "publish" ? messages.published : messages.sentBack;
    return {
      status: "accepted" as const,
      invalidation: "resource" as const,
      // Texts a release took offline are what has to be said; otherwise that the act went through.
      message: offline === 0
        ? done
        : offline === 1
          ? messages.withdrawnOneText
          : messages.withdrawnTexts.replace("{count}", String(offline)),
    };
  }, []);

  const registration = useMemo<PhiTableProviderRegistration>(() => ({
    key: PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY,
    resources: PHI_EDITOR_RELEASES_RESOURCES,
    query,
    mutate,
  }), [mutate, query]);

  return <PhiTableProviderClient registration={registration}>{children}</PhiTableProviderClient>;
}
