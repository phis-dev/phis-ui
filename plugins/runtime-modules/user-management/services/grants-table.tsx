"use client";

import type { PhiUserStanding } from "@phis/contracts/levels";
import { isPhiRecord } from "../../../../helpers/is-record";
import {
  createPhiTableProviderRequestInit,
  readPhiPositiveInteger,
  readPhiTableStringFilter,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import {
  fetchPhiGrantLadders,
  readPhiGrantRefusal,
  readPhiGrantWordsParam,
  type PhiGrantWords,
} from "../../ladder-grants";
import { forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import { createPhiKeyedSerializer } from "../../../../helpers/keyed-serializer";
import { fetchPhiGrantViewerUserId } from "../../viewer-user-id";
import {
  projectPhiLadderHolderRows,
  projectPhiUserAccessRows,
  readPhiUserAccessRowUserId,
  shapePhiGrantFormValues,
  shapePhiPersonalGrantChange,
  type PhiLadderHolderInactiveHints,
  type PhiPersonalGrantRequest,
  type PhiUserAccessRow,
} from "../../ladder-grants-person";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { mutatePhiTeamAdministration, queryPhiTeamAdministration } from "./team-administration";
import { PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS, PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";

const STANDING_PATH = "/api/site/grants/standing";
const HOLDERS_PATH = "/api/site/grants/holders";
const PERSONAL_PATH = "/api/site/grants/personal";

// A person's grant is read and written back whole, so the changes of one person take turns.
const serializePerson = createPhiKeyedSerializer();

function readLocale(params: Record<string, unknown> | undefined) {
  if (typeof params?.locale !== "string" || !params.locale.trim()) {
    throw new PhiTableProviderError("invalid-query", "The grants Table needs the reader's language in its params.");
  }
  return params.locale;
}

/** The holders Table's hints beside a level that does not count as granted, one per reason, handed by the Page. */
function inactiveHintsOf(params: Record<string, unknown> | undefined): PhiLadderHolderInactiveHints {
  const hints = isPhiRecord(params?.inactiveHints) ? params.inactiveHints : null;
  const read = (reason: keyof PhiLadderHolderInactiveHints) => {
    const hint = hints?.[reason];
    if (typeof hint !== "string" || !hint.trim()) {
      throw new PhiTableProviderError("invalid-query", `The holders Table needs the "${reason}" hint in its params (inactiveHints).`);
    }
    return hint;
  };
  return { staff: read("staff"), role: read("role"), level: read("level") };
}

async function readJson(response: Response, words: PhiGrantWords) {
  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) throw new PhiTableProviderError("request-failed", readPhiGrantRefusal(payload, words));
  return payload;
}

async function loadAccess({ query, params, locale, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  // `params.self`: the viewer's own access, which no selection asks for (the own-roles view).
  const ownView = params?.self === true;
  const words = readPhiGrantWordsParam(params);
  const viewerUserId = await fetchPhiGrantViewerUserId();
  const userId = ownView ? viewerUserId : readPhiPositiveInteger(query.filters?.userId);
  // Nobody chosen is an empty list, not an error: the Table has nobody to show yet.
  if (!userId) return { rows: [], total: 0 };
  const [ladders, payload] = await Promise.all([
    fetchPhiGrantLadders(signal, locale),
    fetch(`${STANDING_PATH}?userId=${userId}`, createPhiTableProviderRequestInit(signal)).then((response) => readJson(response, words)),
  ]);
  const standing = isPhiRecord(payload) && isPhiRecord(payload.standing) ? payload.standing as PhiUserStanding : null;
  if (!standing || standing.userId !== userId) {
    throw new PhiTableProviderError("invalid-response", "The access answer names another person.");
  }
  const rows = projectPhiUserAccessRows({
    standing,
    ladders,
    words,
    self: viewerUserId === userId,
    ladderFilter: readPhiTableStringFilter(query, "ladder") || null,
    heldOnly: ownView,
    inactiveHints: inactiveHintsOf(params),
  });
  return { rows, total: rows.length };
}

async function loadHolders({ query, params, locale, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const key = readPhiTableStringFilter(query, "ladder");
  // No Add-on chosen yet: nothing to list.
  if (!key) return { rows: [], total: 0 };
  const words = readPhiGrantWordsParam(params);
  const inactiveHints = inactiveHintsOf(params);
  const [ladders, viewerUserId] = await Promise.all([fetchPhiGrantLadders(signal, locale), fetchPhiGrantViewerUserId()]);
  const ladder = ladders.find((candidate) => candidate.ladder === key);
  if (!ladder) return { rows: [], total: 0 };
  const payload = await readJson(
    await fetch(`${HOLDERS_PATH}?${new URLSearchParams({ ladder: key })}`, createPhiTableProviderRequestInit(signal)),
    words,
  );
  let rows: ReturnType<typeof projectPhiLadderHolderRows>;
  try {
    rows = projectPhiLadderHolderRows({ payload, ladder, words, viewerUserId, inactiveHints });
  } catch (cause) {
    throw new PhiTableProviderError("invalid-response", cause instanceof Error ? cause.message : "The holders answer is not understood.");
  }
  return { rows, total: rows.length };
}

async function send(request: PhiPersonalGrantRequest, words: PhiGrantWords, signal: AbortSignal) {
  await readJson(await fetch(PERSONAL_PATH, {
    ...createPhiTableProviderRequestInit(signal),
    method: request.method,
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(request.body),
  }), words);
  forgetPhiSharedReads();
}

async function mutateGrants(request: PhiTableProviderMutationRequest) {
  const administration = mutatePhiTeamAdministration(request);
  if (administration) return administration;
  const words = readPhiGrantWordsParam(request.params);
  if (request.resourceKey === PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access && request.kind === "action"
    && request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.resourceKey === PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access && request.kind === "field") {
    if (request.fieldKey !== "personal") {
      throw new PhiTableProviderError("invalid-field-value", "Only the own grant is changed here.");
    }
    /*
     * The change is made on what the person holds now, read again rather than taken from the cell: a
     * field change carries no row, and a level set from a stale row would put back duties somebody else
     * took away in the meantime.
     */
    const userId = readPhiUserAccessRowUserId(request.rowIdentity);
    if (!userId) throw new PhiTableProviderError("invalid-field-value", "The row this change belongs to is unknown.");
    await serializePerson(String(userId), async () => {
      const { rows } = await loadAccess({
        resourceKey: PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access,
        query: { filters: { userId } },
        params: request.params,
        // A change carries no reader's language; the Page states it beside the words.
        locale: readLocale(request.params),
        timeZone: "UTC",
        signal: request.signal,
      });
      const row = rows.find((candidate) => candidate.key === request.rowIdentity) as PhiUserAccessRow | undefined;
      if (!row?.editable) throw new PhiTableProviderError("field-read-only", words.errors.not_permitted ?? words.errors.failed!);
      const change = shapePhiPersonalGrantChange(row, request.proposedValue);
      if (change) await send(change, words, request.signal);
    });
    // Effective standing and origins move with it: the rows are read again.
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.resourceKey === PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.holders && request.kind === "action") {
    if (request.actionKey === "refresh") return { status: "accepted" as const, invalidation: "view" as const };
    if (request.actionKey === "grant") {
      const change = shapePhiGrantFormValues(request.actionValue);
      if (!change) throw new PhiTableProviderError("invalid-action-value", words.errors.invalid_grant ?? words.errors.failed!);
      await serializePerson(String(change.body.userId), () => send(change, words, request.signal));
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    if (request.actionKey === "revoke") {
      const userId = readPhiPositiveInteger(request.rowIdentity);
      const ladder = readPhiTableStringFilter(request.query, "ladder");
      if (!userId || !ladder) throw new PhiTableProviderError("invalid-action-value", "Taking a grant back needs the person and the Add-on.");
      await serializePerson(String(userId), () => send({ method: "DELETE", body: { userId, ladder } }, words, request.signal));
      return { status: "accepted" as const, invalidation: "view" as const };
    }
  }
  throw new PhiTableProviderError("mutation-not-supported", "The grants Table does not support this change.");
}

async function queryGrants(request: PhiTableProviderQueryRequest) {
  const administration = queryPhiTeamAdministration(request);
  if (administration) return administration;
  if (request.resourceKey === PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access) return loadAccess(request);
  if (request.resourceKey === PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.holders) return loadHolders(request);
  throw new PhiTableProviderError("resource-not-found", `Unknown grants resource "${request.resourceKey}".`);
}

const resources = PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants)?.resources ?? [];

export const PhiUserManagementGrantsTableProviderClient = createPhiTableProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants,
  resources,
  query: queryGrants,
  mutate: mutateGrants,
});
