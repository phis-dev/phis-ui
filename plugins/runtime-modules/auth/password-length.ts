import "server-only";

import type { PhiFormSiteAdapter } from "../../../components/forms/form-resolution";
import { PHI_FORM_VALIDATION_PROVIDER_KEYS } from "../../../components/forms/form-provider-contract";
import { fetchPhiPublicAuthManifest } from "../../../gateway/auth-public-manifest";
import { readPhiServerApiCredentials } from "../../../helpers/phis-server-credentials";
import { formatPhiTranslation } from "../../../helpers/translation-format";

/**
 * A Form that sets a password, held to the Site's minimum length: every `minLength` rule takes the number
 * the public auth manifest states, and its sentence says it.
 */
export const adaptPhiPasswordLengthForm: PhiFormSiteAdapter = async ({ runtime }, { descriptor, labels }) => {
  const { apiBaseUrl, internalToken } = readPhiServerApiCredentials();
  const { passwordMinLength } = await fetchPhiPublicAuthManifest({
    apiBaseUrl,
    internalToken,
    siteKey: runtime.site.key,
  });
  const said = { ...labels };
  const fields = descriptor.fields.map((field) => ({
    ...field,
    ...(field.validation ? {
      validation: field.validation.map((rule) => {
        if (rule.providerKey !== PHI_FORM_VALIDATION_PROVIDER_KEYS.minLength) return rule;
        const message = rule.message;
        if (message?.kind === "label") {
          said[message.key] = formatPhiTranslation(said[message.key] ?? message.fallback ?? "", [String(passwordMinLength)]);
        }
        return { ...rule, config: { ...rule.config, min: passwordMinLength } };
      }),
    } : {}),
  }));
  return { descriptor: { ...descriptor, fields }, labels: said };
};
