import { definePhiRequestMemo } from "../server-helpers/request-memo";
import "server-only";

import { fetchPhiSiteApi } from "./site-api-request";

type PhiSiteAuthAdminSettings = {
  policy: {
    registrationMode: string;
    existingAccountLinking: string;
    allowPrivilegedAutoLink: boolean;
  };
  passwordMethod: {
    enabled: boolean;
    sortOrder: number;
    /** The shortest password the Site takes, 10 to 64. */
    minLength: number;
  };
  /** Which passkey uses the Site offers: passwordless sign-in and the second-factor challenge. */
  passkeyMethod: {
    signIn: boolean;
    secondFactor: boolean;
  };
  /**
   * Whether a second factor is required -- met by an authenticator app or a passkey --, of whom (staff:
   * accounts with a Core role, customers: those without) and from when: without `graceUntil` from the
   * next sign-in, with it once that instant has passed.
   */
  factorPolicy: {
    required: boolean;
    audience: Array<"staff" | "customers">;
    graceUntil: string | null;
    /** Whether recovery codes are issued and accepted. */
    recoveryCodes: boolean;
  };
  /** How many days a sign-in lasts, 1 to 90. */
  sessionPolicy: {
    lifetimeDays: number;
  };
};

type GetResolvedSiteAuthAdminSettingsOptions = {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
};

export const getResolvedSiteAuthAdminSettings = definePhiRequestMemo(async function getResolvedSiteAuthAdminSettings({
  apiBaseUrl,
  internalToken,
  siteKey,
}: GetResolvedSiteAuthAdminSettingsOptions): Promise<PhiSiteAuthAdminSettings> {
  const payload = await fetchPhiSiteApi<{ auth?: PhiSiteAuthAdminSettings }>({
    context: "getResolvedSiteAuthAdminSettings",
    apiBaseUrl,
    internalToken,
    siteKey,
    path: "/api/v1/site/auth/settings",
    failure: "Failed to fetch site auth settings",
  });
  if (typeof payload?.auth?.policy?.registrationMode !== "string") {
    throw new Error("Missing site auth settings payload.");
  }

  return payload.auth;
});
