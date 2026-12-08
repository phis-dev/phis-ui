import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiFormDescriptor, PhiFormHandlerProviderDescriptor } from "../../../types";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  createPhiSharedFormProviderKey,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

/*
 * Accepting an invitation into a Team (0.12, phis-server `/api/v1/auth/team-invitation`). The link in the
 * mail leads to the Public Page `/team-invitation?token=` through the catch-all; the token is the whole of
 * the credential, as a password reset's is, so the Form carries it and nothing else. What the link is
 * about -- the Team -- is read first by the preview phase, and the Form appears only while it is open.
 *
 * Core answers `{ outcome: "joined" }` (a new address became a Staff account in the Team -- it is sent the
 * mail that sets its password -- or an existing Staff account joined) or `{ outcome: "requested" }` (an
 * existing account that is no Staff: the Site's Maintainer or Admin decides). The success says both.
 */
export const PHI_TEAM_INVITATION_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "team-invitation");

const LABEL_SET_KEY = "@phis/ui/modules/auth/labels/team-invitation" as const;

const HANDLER_KEYS = {
  accept: "auth.team-invitation.accept",
  preview: "auth.team-invitation.preview",
} as const;

const PHI_TEAM_INVITATION_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TEAM_INVITATION_FORM_ID,
  labelSetKey: LABEL_SET_KEY,
  fields: [{
    key: "token",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
    validation: required("fields.token.required", "The invitation link is incomplete."),
  }],
  // Core's refusals by their code, in the reader's words.
  errors: {
    invalid_token: label("errors.invalidToken", "This invitation link is invalid."),
    invitation_unknown: label("errors.invalidToken", "This invitation link is invalid."),
    invitation_expired: label("errors.expired", "This invitation has expired. Ask the Team for a new one."),
    invitation_used: label("errors.used", "This invitation has been used already."),
    group_retired: label("errors.retired", "This Team is no longer in service."),
  },
  success: {
    title: label("feedback.successTitle", "Invitation accepted"),
    text: label(
      "feedback.successText",
      "If you are in the Team now, sign in to start. A new account receives an email to set its password. "
        + "Where an account first needs to be made staff, the Site's administrators decide and you will hear from them.",
    ),
    complete: true,
  },
};

export const PHI_TEAM_INVITATION_RUNTIME_MODULE_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
  areas: ["public"],
  formId: PHI_TEAM_INVITATION_FORM_ID,
  version: 1,
  flags: 0,
  title: "Team invitation",
  description: "Accept an invitation into a Team from the link in its mail.",
  category: "preset",
  tags: ["auth", "teams", "invitation"],
  descriptor: PHI_TEAM_INVITATION_FORM_DESCRIPTOR,
  submitHandlerKey: HANDLER_KEYS.accept,
  previewHandlerKey: HANDLER_KEYS.preview,
  previewUpstreamPath: "/api/v1/auth/team-invitation",
  loadLabels: createPhiFormLabelSetLoader(() => import("./trees/team-invitation-label-set")
    .then((module) => module.getPhiTeamInvitationFormLabels)),
});

/** The token is the credential, as a password reset's is: no session, and the write carries a CSRF token. */
export const PHI_TEAM_INVITATION_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    key: createPhiSharedFormProviderKey("handler", "auth-team-invitation-accept"),
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    title: "Team invitation accept",
    phase: "submit",
    handlerKey: HANDLER_KEYS.accept,
    category: "auth",
    transport: "relay",
    method: "POST",
    endpointKey: null,
    upstreamPath: "/api/v1/auth/team-invitation/accept",
    csrfPath: "/api/v1/auth/csrf",
    requiresCsrf: true,
    credentialPolicy: "none",
  },
  {
    key: createPhiSharedFormProviderKey("handler", "auth-team-invitation-preview"),
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    title: "Team invitation preview",
    phase: "preview",
    handlerKey: HANDLER_KEYS.preview,
    category: "auth",
    transport: "relay",
    method: "GET",
    endpointKey: null,
    upstreamPath: "/api/v1/auth/team-invitation",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "none",
  },
] as const satisfies readonly PhiFormHandlerProviderDescriptor[];
