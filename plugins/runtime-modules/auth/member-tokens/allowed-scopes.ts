import "server-only";

import { cookies } from "next/headers";

import { PHIS_SITE_KEY_HEADER } from "../../../../constants/http-headers";
import { fetchPhiCoreRead } from "../../../../gateway/core-read";
import { throwPhiCmsGatewayError } from "../../../../gateway/errors";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";

/**
 * The scopes the viewer's roles give today (`allowedScopeFlags` of `GET auth/account/tokens`): what the
 * create Form offers. `0` where Core answers that this is nobody who may hold a token.
 */
export async function readPhiAuthAllowedTokenScopes(siteKey: string): Promise<number> {
  const { apiBaseUrl, internalToken } = readPhiServerApiCredentials();
  const cookieHeader = (await cookies()).toString();
  const response = await fetchPhiCoreRead(`${apiBaseUrl}/api/v1/auth/account/tokens`, {
    Accept: "application/json",
    Authorization: `Bearer ${internalToken}`,
    [PHIS_SITE_KEY_HEADER]: siteKey,
    "user-agent": "phis-ui-member-tokens/1.0",
    ...(cookieHeader ? { cookie: cookieHeader } : {}),
  });
  if (response.status === 401 || response.status === 403) return 0;
  if (!response.ok) throwPhiCmsGatewayError(`Member token scopes fetch failed (${response.status}).`, response.status);
  const payload: unknown = await response.json().catch(() => null);
  if (!isPhiRecord(payload) || !Number.isInteger(payload.allowedScopeFlags)) {
    throw new Error("Member tokens answered without allowedScopeFlags.");
  }
  return payload.allowedScopeFlags as number;
}
