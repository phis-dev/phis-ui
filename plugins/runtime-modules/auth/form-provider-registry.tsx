"use client";

import { PHI_AUTH_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS } from "./form-providers";
import { PhiAuthResetProofControl } from "./reset-proof-control";
import { PHI_AUTH_TERMS_CONSENT_FORM_PROVIDER_REGISTRY } from "./terms-consent-form-provider-registry";
import {
  createPhiFormProviderRegistry,
  extendPhiFormProviderRegistry,
} from "../../../components/forms/form-provider-registry";

export const PHI_AUTH_FORM_PROVIDER_REGISTRY = extendPhiFormProviderRegistry(
  PHI_AUTH_TERMS_CONSENT_FORM_PROVIDER_REGISTRY,
  createPhiFormProviderRegistry({
    fieldTypes: [{
      ...PHI_AUTH_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS[1],
      Control: PhiAuthResetProofControl,
    }],
  }),
);
