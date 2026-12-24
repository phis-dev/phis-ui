import { readPhiRefusalText, requestPhiJson } from "../../../../helpers/client-json-request";
import {
  readPhiEditorContentStates,
  type PhiEditorContentItem,
  type PhiEditorContentState,
  type PhiEditorPageText,
} from "./model";

/* The content routes the Pages workspace speaks to, as the session that is looking. */

const CONTENT_API_PATH = "/api/site/editor/content";
const CONTENT_READ_LIMIT = 200;

/** Where a saved text is shown, for the Publisher's queue. */
export type PhiEditorTextPlace =
  | { scope: "page"; path: string | null; ownerModuleId: string | null; presetKey: string | null }
  | { scope: "area" };

export async function fetchPhiEditorContentStates(instanceIds: readonly string[]) {
  const states = new Map<string, PhiEditorContentState>();
  for (let start = 0; start < instanceIds.length; start += CONTENT_READ_LIMIT) {
    const params = new URLSearchParams({
      instanceIds: instanceIds.slice(start, start + CONTENT_READ_LIMIT).join(","),
    });
    const reply = await requestPhiJson<unknown>(`${CONTENT_API_PATH}?${params.toString()}`);
    if (!reply.ok) throw new Error(readPhiRefusalText(reply.payload) ?? `Reading the texts failed with status ${reply.status}.`);
    for (const [instanceId, state] of readPhiEditorContentStates(reply.payload)) states.set(instanceId, state);
  }
  return states;
}

export type PhiEditorSaveResult =
  | { kind: "saved"; contentId: number; versionId: number; value: string | number | null }
  /** Somebody saved past the version this text was read at. */
  | { kind: "conflict" }
  /** `sameStart`: Core refuses a text that begins like another one of the Site. */
  | { kind: "failed"; message: string; sameStart: boolean };

/* Core's words for that refusal (tr_site_msg's 50-character hash); to be a code once Core answers one. */
const SAME_START_REFUSAL = /^Hash collision detected for tr_/;

export async function savePhiEditorText(
  text: PhiEditorPageText,
  area: string,
  place: PhiEditorTextPlace,
): Promise<PhiEditorSaveResult> {
  const reply = await requestPhiJson<Record<string, unknown>>(CONTENT_API_PATH, {
    method: "PUT",
    body: {
      instanceId: text.instanceId,
      storage: text.storage,
      value: text.value,
      baseVersionId: text.versionId,
      area,
      place,
    },
  });
  const payload = reply.payload;
  if (reply.status === 409 && payload && "currentVersionId" in payload) return { kind: "conflict" };
  if (
    !reply.ok || !payload ||
    typeof payload.contentId !== "number" ||
    typeof payload.versionId !== "number" ||
    (typeof payload.value !== "string" && typeof payload.value !== "number" &&
      !(payload.value === null && text.storage === "asset"))
  ) {
    const refusal = readPhiRefusalText(payload);
    return {
      kind: "failed",
      message: refusal ?? `Saving a text failed with status ${reply.status}.`,
      sameStart: refusal != null && SAME_START_REFUSAL.test(refusal),
    };
  }
  return {
    kind: "saved",
    contentId: payload.contentId,
    versionId: payload.versionId,
    value: payload.value as string | number | null,
  };
}

/** Submits or publishes named versions; answers the refusal, or null. */
export async function sendPhiEditorContentItems(
  act: "submit" | "publish",
  items: readonly PhiEditorContentItem[],
): Promise<string | null> {
  const reply = await requestPhiJson(`${CONTENT_API_PATH}/${act}`, { method: "POST", body: { items } });
  return reply.ok ? null : readPhiRefusalText(reply.payload) ?? `The request failed with status ${reply.status}.`;
}
