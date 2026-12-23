"use client";

import type { ReactNode } from "react";

import { PHI_AUTH_TERMS_CONSENT_FORM_PROVIDER_REGISTRY } from "./terms-consent-form-provider-registry";
import { PhiFormProviderRegistryProvider } from "../../../components/forms/form-provider-registry";

export function PhiAuthAdminFormUiProvider({ children }: { children: ReactNode }) {
  return (
    <PhiFormProviderRegistryProvider registry={PHI_AUTH_TERMS_CONSENT_FORM_PROVIDER_REGISTRY}>
      {children}
    </PhiFormProviderRegistryProvider>
  );
}
