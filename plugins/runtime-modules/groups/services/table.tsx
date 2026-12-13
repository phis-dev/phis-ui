"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  buildPhiTablePageParams,
  createPhiTableProviderRequestInit,
  readPhiPositiveInteger,
  readPhiTableRows,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { normalizePhiGroupMembershipFlags, PhiSiteGroupKind } from "../../../../constants/site-groups";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_GROUPS_OPTIONS_REVISION } from "../services/options-revision";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../../../../plugins/runtime-modules/groups/data-providers";
import {
  readPhiTableProviderResponse,
  type ReadPhiTableProviderResponseOptions,
} from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { fetchPhiGrantViewerUserId } from "../../viewer-user-id";
import {
  readPhiGroupEditableFlag,
  readPhiGroupInvitationRows,
  readPhiGroupMemberRow,
  readPhiGroupNestingRows,
  readPhiSelectedGroupAbilities,
  shapePhiGroupCreateBody,
  shapePhiGroupInvitationBody,
  shapePhiGroupNestingBody,
  shapePhiGroupSpaceBody,
  withPhiGroupSpaceSizes,
} from "./group-requests";

/*
 * The Site-session administration surface. `groups:v1` is the capability a Module speaks to; this is
 * the door a browser session reaches, and both end in the same typed control-plane functions.
 */
/*
 * One address for the resource; the scope says which question is being asked. `?scope=site` is every
 * group on the Site and needs Maintainer or Admin; the bare route is the groups this actor is in.
 */
const API_PATH = "/api/site/groups";
const INVITATIONS_PATH = "/api/site/groups/invitations";
// Which groups are members of a group, and the edges written and removed one at a time (0.15).
const NESTING_PATH = "/api/site/groups/nesting";
// A group's Space by its address, which names it before it exists: Core makes it on the first write.
const SPACES_PATH = "/api/site/media/spaces";
// Administration is the one surface that asks for retired groups: the key stays taken, so the place
// that reports a name collision has to be able to show what is holding the name.
const SITE_SCOPE_PARAMS = { scope: "site", includeRetired: "1" };
// What a list shows before the reader picks another size; the Pages name the same number.
const DEFAULT_PAGE_SIZE = 25;

type ApiResponse = {
  rows?: unknown;
  members?: unknown;
  total?: unknown;
  error?: unknown;
  message?: unknown;
};

const RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = {
  subject: "Groups",
  errorKeys: ["message", "error"],
};

/*
 * Adding a member group is written by the Controller, which tells a refusal in the Page's words by its
 * code (`nesting_cycle`, `nesting_too_deep`, ...), so the code is read first here. A Table action shows
 * the refusal itself and reads Core's sentence, as everywhere else in this Provider.
 */
const NESTING_WRITE_RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = {
  subject: "Groups",
  errorKeys: ["error", "message"],
};

/** The route's count of the whole list; a page that came without one is malformed. */
function readTotal(result: ApiResponse | null) {
  if (typeof result?.total !== "number" || !Number.isFinite(result.total) || result.total < 0) {
    throw new PhiTableProviderError("invalid-response", "Groups total is invalid.");
  }
  return result.total;
}

async function loadGroupRows(
  { query, signal }: PhiTableProviderQueryRequest,
  scopeParams: Record<string, string>,
) {
  const params = buildPhiTablePageParams(query, DEFAULT_PAGE_SIZE);
  for (const [key, value] of Object.entries(scopeParams)) params.set(key, value);
  const result = await readPhiTableProviderResponse<ApiResponse>(
    await fetch(`${API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  const rows = readPhiTableRows(result?.rows).map(withStringLevel);
  // Administration sizes the Spaces, in megabytes; the App's list only reads its bytes.
  return { rows: scopeParams === SITE_SCOPE_PARAMS ? rows.map(withPhiGroupSpaceSizes) : rows, total: readTotal(result) };
}

/**
 * The level is an enum in the table, and an enum value is a string. The state is the same story: the
 * answer carries a flag, and a column renders a name.
 */
const withStringLevel = (row: Record<string, unknown>) => ({
  ...row,
  membershipFlags: String(row.membershipFlags),
  // The kind is an enum as well; a group without a known one shows none rather than a guess.
  kind: typeof row.kind === "number" ? String(row.kind) : null,
  state: row.retired === true ? "retired" : "active",
});

async function loadGroupMembers({
  query,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const groupId = readPhiPositiveInteger(query.filters?.groupId);
  // No group selected is an empty list, not an error: the table simply has nothing to show yet.
  if (!groupId) return { rows: [], total: 0 };
  const params = buildPhiTablePageParams(query, DEFAULT_PAGE_SIZE);
  params.set("groupId", String(groupId));
  const result = await readPhiTableProviderResponse<ApiResponse>(
    await fetch(`${API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  // What this actor may do in this group, as the control plane sees it -- the interface never works it
  // out from a level of its own.
  const manages = Boolean((result as { group?: { manages?: unknown } } | null)?.group?.manages);
  /*
   * One row per membership row, not per person: a member who also reaches the group through a member
   * group stands here once directly and once per such group, each saying where it came from. Whether a
   * row may be changed is Core's `editable` (`readPhiGroupMemberRow`), not a guess from its source.
   */
  const rows = readPhiTableRows(result?.members).map((row) => {
    const member = readPhiGroupMemberRow(row, groupId, manages);
    if (!member) throw new PhiTableProviderError("invalid-response", "Groups member row is invalid.");
    return member;
  });
  return { rows, total: readTotal(result) };
}

/**
 * The groups that are members of the selected group (`GET /api/site/groups/nesting?groupId=`), all of
 * them at once: Core answers the whole list. No group selected is an empty list, as for the members.
 */
async function loadMemberGroups({ query, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const groupId = readPhiPositiveInteger(query.filters?.groupId);
  if (!groupId) return { rows: [], total: 0 };
  const rows = readPhiGroupNestingRows(await readPhiTableProviderResponse<unknown>(
    await fetch(`${NESTING_PATH}?groupId=${groupId}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  ));
  if (!rows) throw new PhiTableProviderError("invalid-response", "Groups nesting is invalid.");
  return { rows, total: rows.length };
}

/** The selected Team's invitations; a group that is no Team, or one this viewer may not invite into, has none to show. */
async function loadInvitations({ query, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const groupId = readPhiPositiveInteger(query.filters?.groupId);
  if (!groupId) return { rows: [], total: 0 };
  const response = await fetch(`${INVITATIONS_PATH}?groupId=${groupId}`, createPhiTableProviderRequestInit(signal));
  if (response.status === 403 || response.status === 409) return { rows: [], total: 0 };
  const rows = readPhiGroupInvitationRows(await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS));
  return { rows, total: rows.length };
}

/** One group as the Controller reads it on selection: its kind and whether this viewer may invite into it. */
async function readGroupRecord({ resourceKey, rowIdentity, signal }: PhiTableProviderRecordRequest) {
  const groupId = readPhiPositiveInteger(rowIdentity);
  if (resourceKey !== "group" || !groupId) {
    throw new PhiTableProviderError("invalid-query", "Reading a group needs the group.");
  }
  const result = await readPhiTableProviderResponse<{ group?: unknown }>(
    await fetch(`${API_PATH}?groupId=${groupId}&page=1&pageSize=1`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  const group = isPhiRecord(result?.group) ? result.group : null;
  const abilities = readPhiSelectedGroupAbilities(group);
  return {
    id: String(groupId),
    kind: typeof group?.kind === "number" ? String(group.kind) : null,
    name: typeof group?.name === "string" ? group.name : null,
    ...abilities,
  };
}

async function queryGroupsTable(request: PhiTableProviderQueryRequest) {
  if (request.resourceKey === "groups") return loadGroupRows(request, SITE_SCOPE_PARAMS);
  if (request.resourceKey === "myGroups") return loadGroupRows(request, {});
  if (request.resourceKey === "groupMembers") return loadGroupMembers(request);
  if (request.resourceKey === "invitations") return loadInvitations(request);
  if (request.resourceKey === "memberGroups") return loadMemberGroups(request);
  throw new PhiTableProviderError(
    "resource-not-found",
    `Unknown Groups resource "${request.resourceKey}".`,
  );
}

/*
 * Every write here also moves the Module's options revision, so the Forms on the same Page stop
 * offering what was true when they first loaded. A reload of a list that did not actually change costs
 * one request; a missing one is what this removes -- and no caller has to work out which lists a
 * particular write touched.
 */
async function mutateInvitations(request: PhiTableProviderMutationRequest) {
  if (request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Invitations take actions only.");
  }
  const init = createPhiTableProviderRequestInit(request.signal);
  if (request.actionKey === "invite") {
    const value = isPhiRecord(request.actionValue) ? request.actionValue : null;
    const body = shapePhiGroupInvitationBody(value?.values, value?.groupId);
    if (!body) throw new PhiTableProviderError("invalid-action-value", "invalid_invitation");
    // The answer is `{ status: "sent" }` whatever the address is; there is nothing else to read from it.
    await readPhiTableProviderResponse<ApiResponse>(await fetch(INVITATIONS_PATH, {
      ...init,
      method: "POST",
      headers: { ...init.headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    }), RESPONSE_OPTIONS);
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.actionKey === "revoke") {
    const id = readPhiPositiveInteger(request.rowIdentity);
    // Core names the Team beside the invitation (`?groupId=&id=`), so one Team's Manager reaches only its own.
    const groupId = readPhiPositiveInteger(request.query.filters?.groupId);
    if (!id || !groupId) throw new PhiTableProviderError("invalid-query", "Withdrawing needs the Team and the invitation.");
    await readPhiTableProviderResponse<ApiResponse>(
      await fetch(`${INVITATIONS_PATH}?groupId=${groupId}&id=${id}`, { ...init, method: "DELETE" }),
      RESPONSE_OPTIONS,
    );
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("action-not-supported", `Unsupported invitation action "${request.actionKey}".`);
}

/*
 * A member group is added from the Form beside the list -- the Controller hands over its values and the
 * selected group, and this writes the numbers Core reads -- and removed from its row. Both reload the
 * list rather than patch it: what an edge shows (the other group's name, kind and state) is Core's.
 */
async function mutateMemberGroups(request: PhiTableProviderMutationRequest) {
  if (request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Member groups take actions only.");
  }
  const init = createPhiTableProviderRequestInit(request.signal);
  if (request.actionKey === "nest") {
    const value = isPhiRecord(request.actionValue) ? request.actionValue : null;
    const body = shapePhiGroupNestingBody(value?.values, value?.groupId);
    if (!body) throw new PhiTableProviderError("invalid-action-value", "invalid_nesting");
    await readPhiTableProviderResponse<unknown>(await fetch(NESTING_PATH, {
      ...init,
      method: "PUT",
      headers: { ...init.headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    }), NESTING_WRITE_RESPONSE_OPTIONS);
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.actionKey === "delete") {
    const [rawGroupId, rawMemberGroupId] = String(request.rowIdentity ?? "").split(":", 2);
    const groupId = readPhiPositiveInteger(rawGroupId);
    const memberGroupId = readPhiPositiveInteger(rawMemberGroupId);
    if (!groupId || !memberGroupId) {
      throw new PhiTableProviderError("invalid-query", "Removing a member group needs both groups.");
    }
    await readPhiTableProviderResponse<unknown>(
      await fetch(`${NESTING_PATH}?groupId=${groupId}&memberGroupId=${memberGroupId}`, { ...init, method: "DELETE" }),
      RESPONSE_OPTIONS,
    );
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("action-not-supported", `Unsupported member group action "${request.actionKey}".`);
}

async function mutateGroups(request: PhiTableProviderMutationRequest) {
  const init: RequestInit = createPhiTableProviderRequestInit(request.signal);

  if ((request.resourceKey === "groups" || request.resourceKey === "myGroups") && request.kind === "action") {
    if (request.actionKey === "refresh") {
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    /*
     * Creating states the kind as the number Core reads (`kind` 1, 2, 3); the Form's choice holds it as
     * text. The App's list creates a Project and nothing else, so it names the kind itself.
     */
    if (request.actionKey === "create") {
      const body = shapePhiGroupCreateBody(
        request.actionValue,
        request.resourceKey === "myGroups" ? PhiSiteGroupKind.Project : null,
      );
      if (!body) {
        throw new PhiTableProviderError("invalid-action-value", "Create action requires a key, a name and a kind.");
      }
      await readPhiTableProviderResponse<ApiResponse>(
        await fetch(API_PATH, {
          ...init,
          method: "POST",
          headers: { ...init.headers, "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        RESPONSE_OPTIONS,
      );
      PHI_GROUPS_OPTIONS_REVISION.bump();
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    // Renaming: the one thing about a group the edit Form changes; Core decides who may.
    if (request.actionKey === "rename") {
      const value = isPhiRecord(request.actionValue) ? request.actionValue : null;
      const groupId = readPhiPositiveInteger(value?.groupId);
      const name = typeof value?.name === "string" ? value.name.trim() : "";
      if (!groupId || !name) {
        throw new PhiTableProviderError("invalid-action-value", "Rename action requires a group and a name.");
      }
      await readPhiTableProviderResponse<ApiResponse>(
        await fetch(`${API_PATH}?groupId=${groupId}`, {
          ...init,
          method: "PATCH",
          headers: { ...init.headers, "content-type": "application/json" },
          body: JSON.stringify({ name }),
        }),
        RESPONSE_OPTIONS,
      );
      PHI_GROUPS_OPTIONS_REVISION.bump();
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    // Leaving: deleting one's own membership, which Core takes from every member of a group.
    if (request.actionKey === "leave" && request.resourceKey === "myGroups") {
      const groupId = readPhiPositiveInteger(request.rowIdentity);
      const userId = await fetchPhiGrantViewerUserId();
      if (!groupId || !userId) {
        throw new PhiTableProviderError("invalid-query", "Leaving a group needs the group and the signed-in account.");
      }
      await readPhiTableProviderResponse<ApiResponse>(
        await fetch(`${API_PATH}?groupId=${groupId}&userId=${userId}`, { ...init, method: "DELETE" }),
        RESPONSE_OPTIONS,
      );
      PHI_GROUPS_OPTIONS_REVISION.bump();
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    // The other row actions fall through: both group resources share one implementation below.
  }

  if (request.resourceKey === "invitations") return mutateInvitations(request);
  if (request.resourceKey === "memberGroups") return mutateMemberGroups(request);

  if (request.resourceKey === "groups" || request.resourceKey === "myGroups") {
    /*
     * Retiring is a command rather than an edited value: it ends a group's service, moves every
     * member's authorization revision, and the row it acts on disappears from most lists afterwards.
     * The view is reloaded rather than patched in place for exactly that reason.
     */
    if (request.kind === "action") {
      if (request.actionKey !== "retire" && request.actionKey !== "reactivate") {
        throw new PhiTableProviderError(
          "action-not-supported",
          `Unsupported Groups action "${request.actionKey}".`,
        );
      }
      const groupId = readPhiPositiveInteger(request.rowIdentity);
      if (!groupId) {
        throw new PhiTableProviderError("invalid-query", "Retiring a group needs the group.");
      }
      await readPhiTableProviderResponse<ApiResponse>(
        await fetch(`${API_PATH}?groupId=${groupId}`, {
          ...init,
          method: "PATCH",
          headers: { ...init.headers, "content-type": "application/json" },
          body: JSON.stringify({ retired: request.actionKey === "retire" }),
        }),
        RESPONSE_OPTIONS,
      );
      PHI_GROUPS_OPTIONS_REVISION.bump();
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    /*
     * What is editable about a group row is its flags: what the member list discloses, and what the
     * group does with conversations. All three go to the group rather than to a membership, and the row
     * says whether this actor may make the change.
     *
     * The names are the body's, one per call, because Core takes exactly one change at a time -- and
     * `crossGroupThreads` implies `threads` there rather than here, so a second surface cannot come to
     * a different conclusion about it. That is also why the two thread flags invalidate the view:
     * turning one on may have turned the other on, and the cell would otherwise keep showing what the
     * caller proposed instead of what Core wrote.
     */
    /*
     * The group's Space, in administration only: its quota and the Profile it writes new files to. Core
     * decides who may (a group's Manager sizes up to the ceiling, the Profile is Maintainer and Admin) and
     * makes the Space where there is none yet, so the row is read again rather than patched in place.
     */
    const spaceBody = request.resourceKey === "groups" && request.kind === "field"
      ? shapePhiGroupSpaceBody(request.fieldKey, request.proposedValue)
      : null;
    if (spaceBody && request.kind === "field") {
      const groupId = readPhiPositiveInteger(request.rowIdentity);
      if (!groupId) throw new PhiTableProviderError("invalid-query", "A Space edit needs the group.");
      await readPhiTableProviderResponse<ApiResponse>(
        await fetch(`${SPACES_PATH}/group:${groupId}`, {
          ...init,
          method: "PATCH",
          headers: { ...init.headers, "content-type": "application/json" },
          body: JSON.stringify(spaceBody),
        }),
        RESPONSE_OPTIONS,
      );
      return { status: "accepted" as const, invalidation: "view" as const };
    }
    // The kind first: only a field mutation has a `fieldKey` to look up at all. A group's own `kind` is
    // never among them -- it is fixed when the group is made.
    const fieldKey = request.kind === "field" ? readPhiGroupEditableFlag(request.fieldKey) ?? undefined : undefined;
    if (request.kind !== "field" || !fieldKey) {
      throw new PhiTableProviderError(
        "mutation-not-supported",
        "Only the group flags are editable here; retirement is an action.",
      );
    }
    await readPhiTableProviderResponse<ApiResponse>(
      await fetch(`${API_PATH}?groupId=${readPhiPositiveInteger(request.rowIdentity)}`, {
        ...init,
        method: "PATCH",
        headers: { ...init.headers, "content-type": "application/json" },
        body: JSON.stringify({ [fieldKey]: request.proposedValue === true }),
      }),
      RESPONSE_OPTIONS,
    );
    if (fieldKey === "showMemberCompany") {
      return {
        status: "accepted" as const,
        invalidation: "none" as const,
        canonicalValue: request.proposedValue === true,
      };
    }
    PHI_GROUPS_OPTIONS_REVISION.bump();
    return { status: "accepted" as const, invalidation: "view" as const };
  }

  if (request.resourceKey !== "groupMembers") {
    throw new PhiTableProviderError("invalid-resource", "Invalid Groups resource action.");
  }

  const identity = request.kind === "field" || request.kind === "action"
    ? String(request.rowIdentity ?? "")
    : "";
  // The pair comes first in the identity; what follows only tells rows of one person apart.
  const [rawGroupId, rawUserId] = identity.split(":", 2);
  const groupId = readPhiPositiveInteger(rawGroupId);
  const userId = readPhiPositiveInteger(rawUserId);
  if (!groupId || !userId) {
    throw new PhiTableProviderError("invalid-query", "A membership change needs a group and a member.");
  }
  const url = `${API_PATH}?groupId=${groupId}&userId=${userId}`;

  if (request.kind === "field") {
    if (request.fieldKey !== "membershipFlags") {
      throw new PhiTableProviderError("invalid-field-value", "Only the membership level is editable here.");
    }
    const level = normalizePhiGroupMembershipFlags(Number(request.proposedValue));
    if (level == null) {
      throw new PhiTableProviderError("invalid-field-value", "Unknown membership level.");
    }
    await readPhiTableProviderResponse<ApiResponse>(
      await fetch(url, {
        ...init,
        method: "PUT",
        headers: { ...init.headers, "content-type": "application/json" },
        body: JSON.stringify({ membershipFlags: level }),
      }),
      RESPONSE_OPTIONS,
    );
    // The level decides which groups this actor manages, and that is what one of the lists offers.
    PHI_GROUPS_OPTIONS_REVISION.bump();
    return { status: "accepted" as const, invalidation: "none" as const, canonicalValue: String(level) };
  }

  if (request.kind === "action" && request.actionKey === "delete") {
    await readPhiTableProviderResponse<ApiResponse>(
      await fetch(url, { ...init, method: "DELETE" }),
      RESPONSE_OPTIONS,
    );
    PHI_GROUPS_OPTIONS_REVISION.bump();
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("mutation-not-supported", "Groups does not support this Table mutation.");
}

// Found by key rather than by position: the Module declares options providers alongside this one.
const resources = PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table)?.resources ?? [];

/** The Provider as it is registered, apart from its Client so its requests can be tested without React. */
export const PHI_GROUPS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
  resources,
  query: queryGroupsTable,
  readRecord: readGroupRecord,
  mutate: mutateGroups,
};

export const PhiGroupsTableProviderClient = createPhiTableProviderClient(PHI_GROUPS_TABLE_PROVIDER_REGISTRATION);
