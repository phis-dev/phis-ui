import "server-only";

import { PHIS_SITE_KEY_HEADER } from "../constants/http-headers";
import type { PhiAuthWorkflow, PhiPublicAuthManifest } from "../types/auth-manifest";
import { isPhiRecord } from "../helpers/is-record";
import { fetchPhiCoreRead } from "./core-read";
import { throwPhiCmsGatewayError } from "./errors";
import { fetchPhiSiteApi } from "./site-api-request";
import { readPhiSiteReadCache } from "./site-read-cache";

export type FetchPhiPublicAuthOptions = {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
};

function buildHeaders(options: FetchPhiPublicAuthOptions, userAgent: string, cookieHeader?: string) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${options.internalToken}`,
    [PHIS_SITE_KEY_HEADER]: options.siteKey,
    "user-agent": userAgent,
  };
  if (cookieHeader?.trim()) {
    headers.cookie = cookieHeader.trim();
  }
  return headers;
}

function readManifest(value: unknown): PhiPublicAuthManifest | null {
  return isPhiRecord(value) && value.version === 1 && Array.isArray(value.methods)
    ? (value as PhiPublicAuthManifest)
    : null;
}

/**
 * Which sign-in methods the Site offers, read while the Login page is being rendered.
 *
 * The widget used to ask for this itself, after hydration, and drew a skeleton until the answer came
 * back. The endpoint answers in milliseconds, so almost all of that wait was the page becoming
 * interactive first -- around three seconds in development, and a blank card either way. Nothing here
 * depends on the viewer, so the server already knows it: rendered with the page, the form is in the
 * first paint.
 */
export async function fetchPhiPublicAuthManifest(
  options: FetchPhiPublicAuthOptions,
): Promise<PhiPublicAuthManifest> {
  /*
   * Kept in the read cache outside development, like the Site config it sits beside: it is the same for
   * every visitor, and a change to it moves the Site's read marker in Core (the auth config is one of
   * the tables that does), which empties this cache in every process at the next config refresh.
   */
  if (process.env.NODE_ENV === "development") {
    return loadPhiPublicAuthManifest(options);
  }
  return readPhiSiteReadCache(
    `auth-manifest:${options.siteKey.trim().toLowerCase()}`,
    () => loadPhiPublicAuthManifest(options),
  );
}

async function loadPhiPublicAuthManifest(
  options: FetchPhiPublicAuthOptions,
): Promise<PhiPublicAuthManifest> {
  const manifest = readManifest(
    await fetchPhiSiteApi<unknown>({
      context: "fetchPhiPublicAuthManifest",
      apiBaseUrl: options.apiBaseUrl,
      internalToken: options.internalToken,
      siteKey: options.siteKey,
      path: "/api/v1/auth/manifest",
      failure: "Auth manifest fetch failed",
      userAgent: "phis-ui-auth-manifest/1.0",
    }),
  );
  if (!manifest) {
    throw new Error("Missing auth manifest payload.");
  }
  return manifest;
}

/**
 * Whether this Site lets somebody create an account.
 *
 * The manifest names a mode, and every reader wanting the plain answer would have to know that
 * `disabled` is the one value that means no. Two readers knowing it are two places to correct when a
 * third mode arrives, so the reading lives here: the Login form's link and the account menu's entry
 * cannot come to different conclusions about the same Site.
 */
export function phiPublicAuthManifestOffersRegistration(manifest: PhiPublicAuthManifest): boolean {
  return manifest.registrationMode !== "disabled";
}

/**
 * Whether a primary method leaves the Site to sign in: every one but the two Core answers itself, the
 * password Form and a passkey, which the browser proves on this page.
 */
export function isPhiAuthExternalMethodKey(methodKey: string): boolean {
  return methodKey !== "password" && methodKey !== "passkey";
}

/**
 * Where this request's viewer stands in signing in, or null when the request carries no Session.
 *
 * Needs the viewer's cookies, because an unfinished authentication is held in their Session. A visitor
 * without one is the ordinary case and answers 401 -- which the widget used to provoke on every Login
 * page view, two red lines in the console for a question whose answer was "nobody is signed in".
 *
 * **`null` means one thing: no Session on this request.** It used to mean two, because a `complete`
 * workflow was folded into it as well, which made a signed-in viewer and an anonymous one give the same
 * answer -- and Core answers `complete` for everybody who is signed in, not for some edge case
 * (`serializeAuthWorkflow` returns it for any session that is in neither intermediate state). For the
 * one caller this function was written for that was survivable, because it only ever asked whether to
 * interrupt somebody. For a reader that has to say which state the viewer is in it is not: "nobody told
 * me" would pass as "finished", over a security decision, which is exactly what
 * [design/STATE_MACHINES.md](../design/STATE_MACHINES.md) forbids of a projection.
 *
 * A sign-in that lapsed before its second step is said apart (`401` with `code: "sign_in_lapsed"`, to the
 * holder of its cookie alone), so the sign-in page can say why it starts again.
 *
 * For the same reason nothing else folds into `null` either. A missing base URL or Site key is a
 * misconfiguration and throws, as it does for the manifest above; a 200 that carries no readable
 * workflow is a broken answer and throws too. Only the absent Session is silent.
 */
export async function fetchPhiAuthWorkflow(
  options: FetchPhiPublicAuthOptions & { cookieHeader?: string },
): Promise<PhiAuthWorkflow | "sign-in-lapsed" | null> {
  if (!options.apiBaseUrl.trim()) {
    throw new Error("Missing apiBaseUrl for fetchPhiAuthWorkflow.");
  }
  if (!options.siteKey.trim()) {
    throw new Error("Missing siteKey for fetchPhiAuthWorkflow.");
  }
  if (!options.cookieHeader?.trim()) {
    return null;
  }

  const response = await fetchPhiCoreRead(
    `${options.apiBaseUrl}/api/v1/auth/workflow`,
    buildHeaders(options, "phis-ui-auth-workflow/1.0", options.cookieHeader),
  );
  // 401 is the answer for a visitor who is not mid-authentication, which is most of them.
  if (response.status === 401) {
    const refusal = await response.json().catch(() => null);
    return isPhiRecord(refusal) && refusal.code === "sign_in_lapsed" ? "sign-in-lapsed" : null;
  }
  if (!response.ok) {
    throwPhiCmsGatewayError(`Auth workflow fetch failed (${response.status}).`, response.status);
  }

  const payload = await response.json().catch(() => null);
  if (!isPhiRecord(payload) || !isPhiRecord(payload.workflow)) {
    throw new Error("Auth workflow answered without a workflow.");
  }
  return payload.workflow as PhiAuthWorkflow;
}
