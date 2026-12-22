import { PHI_AUTHORING_OPTION_PROVIDER_KEYS } from "../../../constants/authoring-option-provider-keys";
import type { PhiCmsConfigField } from "../../../types/cms-plugins";

/** The navigation surface a navigation Widget shows, picked from the Area's. */
export const PHI_NAVIGATION_SURFACE_FIELD: PhiCmsConfigField = {
  key: "navKey",
  type: "choice",
  label: "Navigation",
  presentation: "select",
  optionsProvider: {
    providerKey: PHI_AUTHORING_OPTION_PROVIDER_KEYS.navigationSets,
    loadMode: "hybrid",
    search: { enabled: true, minChars: 1 },
    params: {
      value: "scopeKey",
    },
  },
  placeholder: "Select an Area navigation surface",
};
