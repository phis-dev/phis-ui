import type {
  PhisSecretInstanceCreateRequest,
  PhisSecretInstanceGrantV1,
  PhisSecretInstanceInfo,
  PhisSecretInstanceListV1,
  PhisSecretInstanceReplaceRequest,
  PhisSecretKindListV1,
  PhisSecretKindViewV1,
} from "@phis/contracts/addon";

import { isPhiRecord } from "../../helpers/is-record";
import { requestPhiJson, type PhiJsonReply } from "../../helpers/client-json-request";
import {
  PHI_SECRET_INSTANCE_DEFAULT_LABELS,
  fillPhiSecretInstanceText,
  type PhiSecretInstanceLabels,
} from "./secret-instance-labels";

/** Core's routes for secret instances; the browser talks to them and to nothing else. */
const PHI_SECRET_INSTANCE_API_PATH = "/api/site/admin/secrets";

/** What the Credentials page and the picker say about an instance's state. */
export type PhiSecretInstanceStatus = "active" | "withdrawn" | "unused";

/** `unused` is an active instance nothing is bound to (`boundLabel` null): never bound, or released. */
export function readPhiSecretInstanceStatus(
  instance: Pick<PhisSecretInstanceInfo, "state" | "boundLabel">,
): PhiSecretInstanceStatus {
  if (instance.state === "withdrawn") return "withdrawn";
  return instance.boundLabel == null ? "unused" : "active";
}

/** What a refusal is mapped from: what the caller was doing when Core said no. */
export type PhiSecretInstanceErrorContext = "read" | "create" | "replace" | "withdraw" | "delete" | "grant" | "revoke";

/** A refusal as a person reads it, with the code Core gave it. */
export class PhiSecretInstanceRequestError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "PhiSecretInstanceRequestError";
    this.code = code;
    this.status = status;
  }
}

function readCode(payload: unknown): string | null {
  return isPhiRecord(payload) && typeof payload.code === "string" ? payload.code : null;
}

function readCoreSentence(payload: unknown): string | null {
  const text = isPhiRecord(payload) && typeof payload.error === "string" ? payload.error.trim() : "";
  return text === "" ? null : text;
}

/**
 * Core's refusal as a sentence for the person, never with a value: Core's own text is fixed and says what
 * was refused (a field's name, an id) and never echoes what was typed, so it is shown for `invalid` where
 * it names the field; every other code reads in the page's words. The status carries what the code
 * cannot: 503 is a key still of the format before 0.14, 409 on a delete is "bound", on a replace
 * "withdrawn".
 */
export function mapPhiSecretInstanceError(
  reply: Pick<PhiJsonReply<unknown>, "status" | "payload">,
  context: PhiSecretInstanceErrorContext,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
  boundLabel: string | null = null,
): PhiSecretInstanceRequestError {
  const code = readCode(reply.payload) ?? `http_${reply.status}`;
  const make = (message: string) => new PhiSecretInstanceRequestError(message, code, reply.status);
  if (reply.status === 503) return make(labels.errorKeyVersion);
  switch (code) {
    case "invalid":
      return make(readCoreSentence(reply.payload) ?? labels.errorInvalid);
    case "forbidden":
      return make(labels.errorForbidden);
    case "not_found":
      return make(labels.errorNotFound);
    case "conflict":
      if (context === "delete") {
        return make(fillPhiSecretInstanceText(labels.errorConflictBound, boundLabel ?? ""));
      }
      if (context === "replace") return make(labels.errorConflictWithdrawn);
      return make(labels.errorConflict);
    default:
      return make(labels.errorUnreadable);
  }
}

/** A request that never got an answer: the network, an abort. */
export function mapPhiSecretInstanceNetworkError(
  error: unknown,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Error {
  if (error instanceof PhiSecretInstanceRequestError) return error;
  if (error instanceof DOMException && error.name === "AbortError") return error;
  return new PhiSecretInstanceRequestError(labels.errorNetwork, "network", 0);
}

async function send<T>(
  path: string,
  context: PhiSecretInstanceErrorContext,
  labels: PhiSecretInstanceLabels,
  options: Parameters<typeof requestPhiJson>[1] = {},
  boundLabel: string | null = null,
): Promise<T> {
  let reply: PhiJsonReply<unknown>;
  try {
    reply = await requestPhiJson<unknown>(`${PHI_SECRET_INSTANCE_API_PATH}${path}`, options);
  } catch (error) {
    throw mapPhiSecretInstanceNetworkError(error, labels);
  }
  if (!reply.ok) throw mapPhiSecretInstanceError(reply, context, labels, boundLabel);
  return reply.payload as T;
}

function isInstance(value: unknown): value is PhisSecretInstanceInfo {
  return isPhiRecord(value) && typeof value.id === "string" && typeof value.kind === "string" &&
    typeof value.label === "string" && typeof value.version === "number" && typeof value.state === "string";
}

function readInstance(value: unknown, labels: PhiSecretInstanceLabels): PhisSecretInstanceInfo {
  if (!isInstance(value)) throw new PhiSecretInstanceRequestError(labels.errorUnreadable, "shape", 0);
  return value;
}

function queryOf(values: Record<string, string | null | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export async function listPhiSecretKinds(
  query: { addonId?: string | null; locale: string },
  options: { labels?: PhiSecretInstanceLabels; signal?: AbortSignal } = {},
): Promise<PhisSecretKindViewV1[]> {
  const labels = options.labels ?? PHI_SECRET_INSTANCE_DEFAULT_LABELS;
  const payload = await send<PhisSecretKindListV1>(
    `/kinds${queryOf({ addon: query.addonId, locale: query.locale })}`,
    "read",
    labels,
    options.signal ? { signal: options.signal } : {},
  );
  if (!isPhiRecord(payload) || !Array.isArray(payload.kinds)) {
    throw new PhiSecretInstanceRequestError(labels.errorUnreadable, "shape", 0);
  }
  return payload.kinds;
}

export async function listPhiSecretInstances(
  query: { addonId?: string | null; kind?: string | null },
  options: { labels?: PhiSecretInstanceLabels; signal?: AbortSignal } = {},
): Promise<PhisSecretInstanceInfo[]> {
  const labels = options.labels ?? PHI_SECRET_INSTANCE_DEFAULT_LABELS;
  const payload = await send<PhisSecretInstanceListV1>(
    `/instances${queryOf({ addon: query.addonId, kind: query.kind })}`,
    "read",
    labels,
    options.signal ? { signal: options.signal } : {},
  );
  if (!isPhiRecord(payload) || !Array.isArray(payload.instances) || !payload.instances.every(isInstance)) {
    throw new PhiSecretInstanceRequestError(labels.errorUnreadable, "shape", 0);
  }
  return payload.instances;
}

/**
 * Creates an instance. The values go from the browser to Core in this one request and are held nowhere
 * else: the answer is metadata, and what is handed on is the id and that metadata.
 */
export async function createPhiSecretInstance(
  request: PhisSecretInstanceCreateRequest,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Promise<PhisSecretInstanceInfo> {
  return readInstance(await send("/instances", "create", labels, { method: "POST", body: request }), labels);
}

export async function replacePhiSecretInstance(
  id: string,
  request: PhisSecretInstanceReplaceRequest,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Promise<PhisSecretInstanceInfo> {
  return readInstance(
    await send(`/instances/${encodeURIComponent(id)}`, "replace", labels, { method: "PUT", body: request }),
    labels,
  );
}

export async function withdrawPhiSecretInstance(
  id: string,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Promise<PhisSecretInstanceInfo> {
  return readInstance(
    await send(`/instances/${encodeURIComponent(id)}/withdraw`, "withdraw", labels, { method: "POST" }),
    labels,
  );
}

/** Deletes an instance; Core answers 409 while something is bound, which reads as `boundLabel` names it. */
export async function deletePhiSecretInstance(
  id: string,
  options: { labels?: PhiSecretInstanceLabels; boundLabel?: string | null } = {},
): Promise<void> {
  await send(
    `/instances/${encodeURIComponent(id)}`,
    "delete",
    options.labels ?? PHI_SECRET_INSTANCE_DEFAULT_LABELS,
    { method: "DELETE" },
    options.boundLabel ?? null,
  );
}

export async function grantPhiSecretInstance(
  id: string,
  addonId: string,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Promise<PhisSecretInstanceGrantV1> {
  return await send<PhisSecretInstanceGrantV1>(
    `/instances/${encodeURIComponent(id)}/grants/${encodeURIComponent(addonId)}`,
    "grant",
    labels,
    { method: "PUT" },
  );
}

export async function revokePhiSecretInstanceGrant(
  id: string,
  addonId: string,
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): Promise<void> {
  await send(
    `/instances/${encodeURIComponent(id)}/grants/${encodeURIComponent(addonId)}`,
    "revoke",
    labels,
    { method: "DELETE" },
  );
}
