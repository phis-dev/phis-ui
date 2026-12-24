import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";
import { PHI_AUTH_LOGOUT_WIDGET_DEFINITION } from "./widgets/logout/config";
import { PHI_AUTH_SECURITY_WIDGET_DEFINITION } from "./widgets/security/config";
import { PHI_AUTH_TOTP_ENROLMENT_WIDGET_DEFINITION } from "./widgets/totp-enrolment/config";
import { PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_DEFINITION } from "./widgets/passkey-enrolment/config";
import { PHI_AUTH_PASSKEY_PROOF_WIDGET_DEFINITION } from "./widgets/passkey-proof/config";
import { PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_DEFINITION } from "./widgets/member-token-view/config";
import { PHI_AUTH_WORKFLOW_WIDGET_DEFINITION } from "./widgets/auth-workflow/config";
import { PHI_AUTH_METHODS_WIDGET_DEFINITION } from "./widgets/auth-methods/config";
import { PHI_AUTH_EMAIL_CODE_WIDGET_DEFINITION } from "./widgets/email-code/config";
import { definePhiFirstPartyWidget } from "../contracts";

export const PHI_AUTH_RUNTIME_MODULE_WIDGETS = [
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_LOGOUT_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/logout/plugin")
      .then((module) => module.PHI_AUTH_LOGOUT_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/logout/plugin")
      .then((module) => module.PHI_AUTH_LOGOUT_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_SECURITY_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/security/plugin")
      .then((module) => module.PHI_AUTH_SECURITY_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/security/plugin")
      .then((module) => module.PHI_AUTH_SECURITY_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_TOTP_ENROLMENT_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    // The placeholder: drawing the setup view would start an enrolment against Core from inside the Builder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/totp-enrolment/plugin")
      .then((module) => module.PHI_AUTH_TOTP_ENROLMENT_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/totp-enrolment/plugin")
      .then((module) => module.PHI_AUTH_TOTP_ENROLMENT_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    // The placeholder: drawing it would ask the browser for a passkey from inside the Builder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/passkey-enrolment/plugin")
      .then((module) => module.PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/passkey-enrolment/plugin")
      .then((module) => module.PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_PASSKEY_PROOF_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    // The placeholder: drawing it would ask Core for a passkey challenge from inside the Builder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/passkey-proof/plugin")
      .then((module) => module.PHI_AUTH_PASSKEY_PROOF_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/passkey-proof/plugin")
      .then((module) => module.PHI_AUTH_PASSKEY_PROOF_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/member-token-view/plugin")
      .then((module) => module.PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/member-token-view/plugin")
      .then((module) => module.PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_EMAIL_CODE_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    // The placeholder: drawing it would read the account of whoever is building the Page.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/email-code/plugin")
      .then((module) => module.PHI_AUTH_EMAIL_CODE_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/email-code/plugin")
      .then((module) => module.PHI_AUTH_EMAIL_CODE_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_WORKFLOW_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    // The placeholder rather than the real body, as for account security: drawing it would start an
    // enrolment against Core from inside the Builder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/auth-workflow/plugin")
      .then((module) => module.PHI_AUTH_WORKFLOW_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/auth-workflow/plugin")
      .then((module) => module.PHI_AUTH_WORKFLOW_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_AUTH_METHODS_WIDGET_DEFINITION,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    renderPolicies: { runtime: "custom", preview: "custom", authoring: "custom" },
    loadRuntime: () => import("./widgets/auth-methods/plugin")
      .then((module) => module.PHI_AUTH_METHODS_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/auth-methods/plugin")
      .then((module) => module.PHI_AUTH_METHODS_WIDGET_PLUGIN),
  }),
] as const;
