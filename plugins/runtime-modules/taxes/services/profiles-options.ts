"use client";

import { createPhiControlOptionsProviderClient } from "../../../../components/controls/phi-options-provider";
import { PHI_TAXES_PROFILE_SCOPES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { loadPhiTaxesProfiles, type PhiTaxesProfile } from "./shared";

/**
 * The Site's tax profiles as choices, by key: every one (a journal's or a report's filter), or with
 * `params.scope` `rates` only the rates profiles, whose rows and registrations Accounting keeps. A retired
 * profile stays a choice: its old rows and transactions are still read.
 */
export const PhiTaxesProfilesOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles,
  load: async () => await loadPhiTaxesProfiles(),
  resolveLoadKey: () => "taxes-profiles",
  resolve: (context) => {
    const ratesOnly = context.optionsProvider?.params?.scope === PHI_TAXES_PROFILE_SCOPES.rates;
    const profiles = Array.isArray(context.asyncData) ? context.asyncData as PhiTaxesProfile[] : [];
    return {
      options: profiles
        .filter((profile) => !ratesOnly || profile.rates)
        .map((profile) => ({ value: profile.key, label: profile.key })),
    };
  },
});
