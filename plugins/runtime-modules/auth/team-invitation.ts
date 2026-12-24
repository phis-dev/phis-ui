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
 * Accepting an invitation into a group -- a Team, a Company or a Project (phis-server
 * `/api/v1/auth/team-invitation`; the names keep the address's). The link in the mail leads to the Public
 * Page `/team-invitation?token=` through the catch-all; the token is the whole of the credential, as a
 * password reset's is, so the Form carries it and nothing else. What the link is about -- the group -- is
 * read first by the preview phase, and the Form appears only while it is open.
 *
 * Core answers `PhiGroupInvitationAcceptAnswer`: `{ outcome: "joined", groupId }`, or for a Team
 * `{ outcome: "requested" }` (an existing account that is no Staff: the Site's Maintainer or Admin
 * decides). A Company or a Project takes only an account that has the address: without one the preview
 * and the accept answer `account_required` and the invitation stays open.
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
    invitation_expired: label("errors.expired", "This invitation has expired. Ask the group for a new one."),
    invitation_used: label("errors.used", "This invitation has been used already."),
    invitation_revoked: label("errors.revoked", "This invitation has been withdrawn."),
    group_retired: label("errors.retired", "This group is no longer in service."),
    account_required: label(
      "errors.accountRequired",
      "Register with the address this invitation was sent to, or add it to your account. "
        + "Then open the link in the email again.",
    ),
  },
  success: {
    title: label("feedback.successTitle", "Invitation accepted"),
    text: label(
      "feedback.successText",
      "The account with the address this invitation was sent to has joined. "
        + "If you are signed in with it, you can start; otherwise sign in with it. "
        + "A new account for a Team receives an email to set its password. Where an account first needs to be "
        + "made staff, the Site's administrators decide and you will hear from them.",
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
  title: "Group invitation",
  description: "Accept an invitation into a group from the link in its mail.",
  category: "preset",
  tags: ["auth", "groups", "invitation"],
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
    title: "Group invitation accept",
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
    title: "Group invitation preview",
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
