import { readPhiTeamGrants } from "@phis/contracts/levels";
import {
  createPhiTableProviderRequestInit,
  readPhiPositiveInteger,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { readPhiTableProviderResponse, type ReadPhiTableProviderResponseOptions, sendPhiTableProviderRequest } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { fetchPhiGrantLadders, readPhiGrantRefusal, readPhiGrantWordsParam, type PhiGrantWords } from "../../ladder-grants";
import { applyPhiTeamAccessChange, projectPhiTeamAccessRows } from "../../ladder-grants-team";
import { isPhiRecord } from "../../../../helpers/is-record";
import { forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import { createPhiKeyedSerializer } from "../../../../helpers/keyed-serializer";
import { readPhiGroupMembershipLevel, PhiSiteGroupKind } from "@phis/contracts/site-groups";
import { readPhiSiteGroupResponse } from "../../../../helpers/site-group-read";

/*
 * The grants Provider's two Groups administration resources: what a Team carries
 * (`/api/site/grants/teams`) and the join requests the Site's Maintainer or Admin decides
 * (`/api/site/groups/requests`). Here rather than in the Groups Provider, which the App Area registers
 * too: only the Admin Area places either.
 */
/** `POST /api/site/groups/requests?id=` (`PhiTeamJoinRequestDecision`) for the row action that decides it. */
export function shapePhiJoinRequestDecision(actionKey: string): { decision: "approve" | "decline" } | null {
  if (actionKey === "approve") return { decision: "approve" };
  if (actionKey === "decline") return { decision: "decline" };
  return null;
}

/** The answer of `GET /api/site/groups/requests` (`PhiTeamJoinRequest[]`) as rows. */
export function readPhiJoinRequestRows(payload: unknown) {
  const requests = isPhiRecord(payload) && Array.isArray(payload.requests) ? payload.requests : [];
  return requests.flatMap((entry) => {
    if (!isPhiRecord(entry) || !Number.isSafeInteger(entry.id)) return [];
    const displayName = typeof entry.displayName === "string" && entry.displayName.trim() ? entry.displayName.trim() : null;
    const email = typeof entry.email === "string" ? entry.email : "";
    return [{
      id: String(entry.id),
      groupId: Number.isSafeInteger(entry.groupId) ? String(entry.groupId) : "",
      groupName: typeof entry.groupName === "string" ? entry.groupName : "",
      person: displayName ?? email,
      email,
      level: String(readPhiGroupMembershipLevel(entry.level) ?? ""),
      requestedAt: typeof entry.requestedAt === "string" ? entry.requestedAt : null,
    }];
  });
}

const REQUESTS_PATH = "/api/site/groups/requests";
const TEAM_GRANTS_PATH = "/api/site/grants/teams";

type ApiResponse = { error?: unknown; message?: unknown };

const RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = { subject: "Groups", errorKeys: ["message", "error"] };

/** A grant route's answer, or the refusal in the reader's words: the Table shows it where the cell was edited. */
async function readGrantResponse(response: Response, words: PhiGrantWords) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new PhiTableProviderError("request-failed", readPhiGrantRefusal(payload, words));
  return payload as unknown;
}

/** Reads the Team's grants; a group of another kind carries none (`409 not_a_team`) and answers null. */
async function readTeamGrants(groupId: number, signal: AbortSignal, words: PhiGrantWords) {
  const response = await fetch(`${TEAM_GRANTS_PATH}?groupId=${groupId}`, createPhiTableProviderRequestInit(signal));
  if (response.status === 409) return null;
  const payload = await readGrantResponse(response, words);
  const team = readPhiTeamGrants((payload as { team?: unknown } | null)?.team).grants;
  if (!team) throw new PhiTableProviderError("invalid-response", "Team access response is invalid.");
  return team;
}

/** Whether Core names a kind for the group and it is not Team; unknown is left to the grants route to say. */
async function readOtherGroupKind(groupId: number) {
  const response = await readPhiSiteGroupResponse(groupId);
  const payload = response.ok ? await response.json().catch(() => null) as { group?: { kind?: unknown } } | null : null;
  const kind = payload?.group?.kind;
  return typeof kind === "number" && kind !== PhiSiteGroupKind.Team;
}

async function loadTeamAccess({ query, params, locale, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const groupId = readPhiPositiveInteger(query.filters?.groupId);
  if (!groupId) return { rows: [], total: 0 };
  const words = readPhiGrantWordsParam(params);
  // Only a Team carries access; another kind of group is not asked about it.
  if (await readOtherGroupKind(groupId)) return { rows: [], total: 0 };
  const [team, ladders] = await Promise.all([readTeamGrants(groupId, signal, words), fetchPhiGrantLadders(signal, locale)]);
  if (!team) return { rows: [], total: 0 };
  const rows = projectPhiTeamAccessRows({ team, ladders, words }).map((row) => ({ ...row, rowKey: `${groupId}|${row.key}` }));
  return { rows, total: rows.length };
}

async function loadJoinRequests({ signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const rows = readPhiJoinRequestRows(await readPhiTableProviderResponse<unknown>(
    await fetch(REQUESTS_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  ));
  return { rows, total: rows.length };
}

// The whole set is read and written back, so the changes of one Team take turns.
const serializeTeam = createPhiKeyedSerializer();

/** A cell of the Team access: the Team's grants read, the one change laid over them, the whole set written back. */
async function mutateTeamAccess(request: PhiTableProviderMutationRequest) {
  if (request.kind !== "field" || request.fieldKey !== "value") {
    throw new PhiTableProviderError("mutation-not-supported", "Only a Team access value is editable.");
  }
  const words = readPhiGrantWordsParam(request.params);
  const identity = String(request.rowIdentity ?? "");
  const separator = identity.indexOf("|");
  const groupId = readPhiPositiveInteger(identity.slice(0, separator));
  const rowKey = identity.slice(separator + 1);
  if (separator < 0 || !groupId || !rowKey) {
    throw new PhiTableProviderError("invalid-query", "A Team access change needs the Team and the row.");
  }
  await serializeTeam(String(groupId), async () => {
    const team = await readTeamGrants(groupId, request.signal, words);
    const next = team ? applyPhiTeamAccessChange(team, rowKey, request.proposedValue) : null;
    if (!next) throw new PhiTableProviderError("invalid-field-value", words.errors.failed!);
    const init = createPhiTableProviderRequestInit(request.signal);
    await readGrantResponse(await fetch(TEAM_GRANTS_PATH, {
      ...init,
      method: "PUT",
      headers: { ...init.headers, "content-type": "application/json" },
      body: JSON.stringify(next),
    }), words);
    forgetPhiSharedReads();
  });
  // A level set or cleared opens or closes the duties beside it, so the view is read again.
  return { status: "accepted" as const, invalidation: "view" as const };
}

async function mutateJoinRequests(request: PhiTableProviderMutationRequest) {
  const decision = request.kind === "action" ? shapePhiJoinRequestDecision(request.actionKey) : null;
  const id = request.kind === "action" ? readPhiPositiveInteger(request.rowIdentity) : null;
  if (!decision || !id) {
    throw new PhiTableProviderError("mutation-not-supported", "A join request is approved or declined, nothing else.");
  }
  const init = createPhiTableProviderRequestInit(request.signal);
  await sendPhiTableProviderRequest<ApiResponse>(`${REQUESTS_PATH}?id=${id}`, init, "POST", RESPONSE_OPTIONS, decision);
  return { status: "accepted" as const, invalidation: "view" as const };
}

/** The two resources' reads, for the grants Provider to dispatch to. */
export function queryPhiTeamAdministration(request: PhiTableProviderQueryRequest) {
  if (request.resourceKey === "teamAccess") return loadTeamAccess(request);
  if (request.resourceKey === "joinRequests") return loadJoinRequests(request);
  return null;
}

/** The two resources' changes, for the grants Provider to dispatch to. */
export function mutatePhiTeamAdministration(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey === "teamAccess") return mutateTeamAccess(request);
  if (request.resourceKey === "joinRequests") return mutateJoinRequests(request);
  return null;
}
