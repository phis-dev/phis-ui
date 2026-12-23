import dynamic from "next/dynamic";

import { PHI_AUTH_RUNTIME_MODULE_ID } from "../auth/ids";

/**
 * For the Areas with the sign-in Forms (Public, App, and the Builder, which carries every Area). Apart from
 * `common.ts` because Editor, Intra and Accounting do not carry Auth and would ship its Controls for nothing.
 */
export const PHI_AUTH_RUNTIME_MODULE_UI_PROVIDER_CLIENT_DEFINITION = {
  moduleId: PHI_AUTH_RUNTIME_MODULE_ID,
  Provider: dynamic(() =>
    import("../auth/form-ui-provider").then((module) => module.PhiAuthFormUiProvider)),
};
