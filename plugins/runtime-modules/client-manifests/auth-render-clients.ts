import dynamic from "next/dynamic";
import {
  definePhiRuntimeModuleRenderClient,
  type PhiRuntimeModuleRenderClient,
} from "../../../components/runtime/runtime-module-render-client-manifest";
import { PhiRuntimeRenderClientType } from "../../../constants/runtime-render-client-types";

export const PHI_AUTH_RUNTIME_MODULE_RENDER_CLIENT_LOADERS = [
  [
    PhiRuntimeRenderClientType.AuthLogout,
    definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/logout/client").then((module) => module.PhiAuthLogoutWidgetClient)),
      ),
  ],
  [
    PhiRuntimeRenderClientType.AuthWorkflow,
    definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/auth-workflow/client").then((module) => module.PhiAuthWorkflowWidgetClient)),
      ),
  ],
  [
    PhiRuntimeRenderClientType.AuthMethods,
    definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/auth-methods/client").then((module) => module.PhiAuthMethodsWidgetClient)),
      ),
  ],
] as const satisfies ReadonlyArray<readonly [string, PhiRuntimeModuleRenderClient]>;

export const PHI_AUTH_SECURITY_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthSecurity,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/security/client").then((module) => module.PhiAuthSecurityWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];

/** The Security Page's enrolment dialogs; loaded when one opens, never with the Page itself. */
export const PHI_AUTH_TOTP_ENROLMENT_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthTotpEnrolment,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/totp-enrolment/client").then((module) => module.PhiAuthTotpEnrolmentWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];

/** The Security Page's passkey dialog; loaded when it opens, never with the Page itself. */
export const PHI_AUTH_PASSKEY_ENROLMENT_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthPasskeyEnrolment,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/passkey-enrolment/client").then((module) => module.PhiAuthPasskeyEnrolmentWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];
