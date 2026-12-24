import { definePhiRequestMemo } from "../server-helpers/request-memo";
import "server-only";

import { isPhiRecord } from "../helpers/is-record";
import { fetchPhiSiteApi } from "./site-api-request";

type PhiSiteAuthFactorRequirement = "second-factor" | "strong-second-factor";

/** Core's six fields of the rule; one missing or of another kind is an error. */
function isPhiSiteAuthFactorPolicy(value: unknown): boolean {
  if (!isPhiRecord(value)) return false;
  const requirement = (entry: unknown) => entry === null || entry === "second-factor" || entry === "strong-second-factor";
  const instant = (entry: unknown) => entry === null || typeof entry === "string";
  return requirement(value.staffRequirement) && requirement(value.customersRequirement) &&
    instant(value.staffGraceUntil) && instant(value.customersGraceUntil) &&
    typeof value.emailCode === "boolean" && typeof value.recoveryCodes === "boolean";
}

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
   * What is asked of staff (accounts with a Core role) and of customers (those without), and from when:
   * without a `graceUntil` from the next sign-in, with it once that instant has passed. `null` leaves it to
   * the member; `second-factor` is met by an email code too, `strong-second-factor` only by an
   * authenticator app or a passkey.
   */
  factorPolicy: {
    staffRequirement: PhiSiteAuthFactorRequirement | null;
    staffGraceUntil: string | null;
    customersRequirement: PhiSiteAuthFactorRequirement | null;
    customersGraceUntil: string | null;
    /** Whether a member may use the email code. */
    emailCode: boolean;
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
  if (typeof payload?.auth?.policy?.registrationMode !== "string" || !isPhiSiteAuthFactorPolicy(payload.auth.factorPolicy)) {
    throw new Error("Missing site auth settings payload.");
  }

  return payload.auth;
});
