import { createPhiTableProviderRequestInit } from "../components/widgets/client/shared/phi-table-provider-request";

const inFlight = new Map<number, Promise<Response>>();

/**
 * One group as `GET /api/site/groups?groupId=` answers it. Everything that asks about a group just selected
 * -- its Controller and the tables beside it -- joins the request under way; nothing is kept once answered.
 */
export async function readPhiSiteGroupResponse(groupId: number): Promise<Response> {
  let request = inFlight.get(groupId);
  if (!request) {
    request = fetch(`/api/site/groups?groupId=${groupId}&page=1&pageSize=1`,
      createPhiTableProviderRequestInit(new AbortController().signal))
      .finally(() => inFlight.delete(groupId));
    inFlight.set(groupId, request);
  }
  return (await request).clone();
}
