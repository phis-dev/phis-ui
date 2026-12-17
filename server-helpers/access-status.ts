import "server-only";

import { cache } from "react";
import { notePhiAccessStatus, notePhiAccessStatusDefault } from "../gateway/access-state";

/**
 * The request's access record, as far as the render needs to know it: the id the proxy buffered it under
 * (`PHIS_ACCESS_REQUEST_ID_HEADER`), read where the render reads the request's other headers, and held for
 * the rest of this request.
 *
 * The status of a missing page cannot be known by the proxy, which runs before the page does, and the
 * not-found *page* is no place to learn it: Next renders every refusal boundary of the matched segments
 * beside the page whether it is shown or not. The place that knows is where the render decides to refuse,
 * so that is where the status is noted -- on the record the proxy still holds, before the next flush. A
 * record already sent is not changed, and that loss is accepted.
 */
const getPhiAccessRequestRecord = cache(() => ({ id: null as string | null }));

export function rememberPhiAccessRequestId(id: string | null) {
  getPhiAccessRequestRecord().id = id;
}

/** The render answers with this status; `404` where it calls `notFound()`. */
export function notePhiAccessRefusal(status: number) {
  notePhiAccessStatus(getPhiAccessRequestRecord().id, status);
}

/**
 * The render decided the page exists: 200, unless something already set a status. Called where the Layout is
 * done refusing and forwarding; a refusal or forward noted later (the Page's own, a content entry that is
 * missing) overwrites it, so the order is the Layout's first and the Page's after.
 */
export function notePhiAccessSuccess() {
  notePhiAccessStatusDefault(getPhiAccessRequestRecord().id, 200);
}
