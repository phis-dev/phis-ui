import dynamic from "next/dynamic";
import {
  definePhiRuntimeModuleRenderClient,
  type PhiRuntimeModuleRenderClient,
} from "../../../components/runtime/runtime-module-render-client-manifest";
import { PhiRuntimeRenderClientType } from "../../../constants/runtime-render-client-types";

// Only the App Area registers these; in `auth-render-clients.ts` the Public Area would ship them too.

/** The Security Page's access token dialogs; loaded when one opens, never with the Page itself. */
export const PHI_AUTH_PASSKEY_PROOF_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthPasskeyProof,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/passkey-proof/client").then((module) => module.PhiAuthPasskeyProofWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];

export const PHI_AUTH_MEMBER_TOKEN_VIEW_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthMemberTokenView,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/member-token-view/client").then((module) => module.PhiAuthMemberTokenViewWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];

/** The Security Page's email code panel. */
export const PHI_AUTH_EMAIL_CODE_RENDER_CLIENT_LOADER = [
  PhiRuntimeRenderClientType.AuthEmailCode,
  definePhiRuntimeModuleRenderClient(
        dynamic(() => import("../auth/widgets/email-code/client").then((module) => module.PhiAuthEmailCodeWidgetClient)),
      ),
] as const satisfies readonly [string, PhiRuntimeModuleRenderClient];
