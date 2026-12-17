import "server-only";

import {
  PHI_ACCESS_SEND_INTERVAL_DEFAULT_SECONDS,
  PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS,
  PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS,
  PHIS_ACCESS_PATH_MAX_LENGTH,
  PHIS_ACCESS_USER_AGENT_MAX_LENGTH,
  type PhiAccessRecordInput,
} from "@phis/contracts/access-log";
import {
  clearPhiAccessRecords,
  enqueuePhiAccessRecord,
  readPhiAccessRecordsState,
  type PhiAccessCredentials,
} from "../gateway/access-buffer";
import { getResolvedSiteConfig } from "../gateway/site-config";
import { readPhiSiteClientIp } from "./proxy-client-ip";

/** How long the proxy goes on believing what Core last said about recording; the Site config's own refresh. */
const PHI_ACCESS_RECORDING_REFRESH_MS = 3_000;

/**
 * Whether this request is a prefetch the browser made, which no visitor asked for.
 *
 * `Sec-Purpose: prefetch` is the browser's own (Chromium, for `<link rel=prefetch>` and speculation rules),
 * `Purpose: prefetch` the older spelling. Not `Next-Router-Prefetch`: Next strips every flight header
 * (`RSC`, `Next-Router-State-Tree`, `Next-Router-Prefetch`, the segment prefetch one) before a Proxy sees the
 * request (`next/dist/server/web/adapter.js`, `FLIGHT_HEADERS`; Next 16.5), so a link prefetch of the app's
 * own router is not told apart from a navigation here -- both are a fetch with `Sec-Fetch-Dest: empty`.
 */
export function isPhiPrefetchRequest(headers: Headers) {
  return /(?:^|[\s,;])prefetch(?:$|[\s,;])/i.test(headers.get("sec-purpose") ?? "")
    || (headers.get("purpose") ?? "").trim().toLowerCase() === "prefetch";
}

function readFirstLanguageTag(headers: Headers) {
  const tag = (headers.get("accept-language") ?? "").split(",")[0]?.split(";")[0]?.trim() ?? "";
  return tag && tag !== "*" ? tag : null;
}

/**
 * One page request as the Site saw it (`PhiAccessRecordInput`), or null for a prefetch.
 *
 * The caller decides which requests are pages (not an asset or backend path, not the static tree, not a
 * Signet alias). The path is the pathname alone, never the query; the address is what `readPhiSiteClientIp`
 * vouches for and null where it vouches for none. `status` is null: the proxy sets it where it answers
 * itself, and the not-found render where the page is missing.
 */
export function buildPhiAccessRecord(input: {
  method: string;
  pathname: string;
  headers: Headers;
  /** The Site locale of the path's prefix, or null. */
  locale: string | null;
  /** `Sec-Fetch-Dest: empty`: the app's own fetch rather than a document request. */
  navigation: boolean;
  now?: number;
}): PhiAccessRecordInput | null {
  const { headers } = input;
  if (isPhiPrefetchRequest(headers)) return null;
  const userAgent = headers.get("user-agent")?.trim().slice(0, PHIS_ACCESS_USER_AGENT_MAX_LENGTH) || null;
  return {
    ts: input.now ?? Date.now(),
    host: (headers.get("host") ?? "").trim().toLowerCase(),
    method: input.method.toUpperCase(),
    path: input.pathname.slice(0, PHIS_ACCESS_PATH_MAX_LENGTH),
    status: null,
    clientAddress: readPhiSiteClientIp(headers),
    userAgent,
    language: readFirstLanguageTag(headers),
    referrer: headers.get("referer")?.trim() || null,
    gpc: headers.get("sec-gpc")?.trim() === "1",
    navigation: input.navigation,
    locale: input.locale,
  };
}

function clampSendInterval(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS, Math.max(PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS, Math.round(value)))
    : PHI_ACCESS_SEND_INTERVAL_DEFAULT_SECONDS;
}

async function refreshRecordingState(credentials: PhiAccessCredentials, load: typeof getResolvedSiteConfig) {
  const config = readPhiAccessRecordsState().config;
  try {
    const site = await load(credentials);
    const recording = site?.accessRecording === true;
    config.intervalSeconds = clampSendInterval(site?.accessSendIntervalSeconds);
    // Switched off: what waits is not kept a moment longer, and nothing more is collected.
    if (config.recording && !recording) clearPhiAccessRecords();
    config.recording = recording;
  } catch (error) {
    // The Site config is the render's too and reports its own failures; recording simply goes on as it was.
    console.warn("[phi-access] The Site config could not be read; recording stays as it was.", error);
  } finally {
    config.checkedAt = Date.now();
  }
}

/**
 * Whether the Site records, and how long it buffers before posting, as the resolved Site config says
 * (`accessRecording`, `accessSendIntervalSeconds`).
 *
 * The request path does not wait for Core and does not ask per request: the answer is held for
 * `PHI_ACCESS_RECORDING_REFRESH_MS` and read again in the background once it is older. Only the very first
 * request of the process waits, once, because it has nothing to go on.
 */
export async function resolvePhiAccessRecording(
  credentials: PhiAccessCredentials,
  load: typeof getResolvedSiteConfig = getResolvedSiteConfig,
) {
  const config = readPhiAccessRecordsState().config;
  if (config.checkedAt === 0 || Date.now() - config.checkedAt >= PHI_ACCESS_RECORDING_REFRESH_MS) {
    // Cleared by `finally`, which runs after this assignment even where `load` throws at once.
    config.loading ??= refreshRecordingState(credentials, load).finally(() => {
      config.loading = null;
    });
    if (config.checkedAt === 0) await config.loading;
  }
  return { recording: config.recording, intervalSeconds: config.intervalSeconds || PHI_ACCESS_SEND_INTERVAL_DEFAULT_SECONDS };
}

/** What the proxy holds for one request it records: the id the render finds the record by, and the record. */
export type PhiAccessRequestRecord = { id: string; record: PhiAccessRecordInput };

/**
 * Notes a page request when the Site records. Returns the record (to set a status the proxy itself gives)
 * and its id (for the forwarded request's header), or null where nothing is recorded.
 */
export async function recordPhiAccessRequest(
  input: Parameters<typeof buildPhiAccessRecord>[0] & { credentials: PhiAccessCredentials },
  load?: typeof getResolvedSiteConfig,
): Promise<PhiAccessRequestRecord | null> {
  const { credentials, ...recordInput } = input;
  const { recording, intervalSeconds } = await resolvePhiAccessRecording(credentials, load);
  if (!recording) return null;
  const record = buildPhiAccessRecord(recordInput);
  if (!record) return null;
  const id = crypto.randomUUID();
  enqueuePhiAccessRecord(id, record, credentials, intervalSeconds);
  return { id, record };
}
