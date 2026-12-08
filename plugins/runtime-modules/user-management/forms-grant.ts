import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import type { PhiFormDescriptor } from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import { PhiGroupMembershipFlags } from "../../../constants/site-groups";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS, PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "./ids";

/*
 * The Internal Area's grant Form, apart from the Admin's Forms (`forms.ts`), so the Staff access page
 * carries none of those.
 */
export const PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "user-management/ladder-grant");

/**
 * A level and duties on an Add-on's ladder for one person (0.12, `PUT /api/site/grants/personal`), from the
 * Internal Area's Staff access page. Every choice depends on the Add-on chosen first: the people are the
 * staff its Manager may grant to, the levels those the viewer may hand out there (Editor at most for its
 * Manager), the duties those it declares, held as one flags number.
 *
 * `submitHandlerKey` is null: Core takes the grant as numbers in `{ userId, grant }`, which no relayed
 * Form holds, so the Form hands its values to the User Management Controller and the grants Provider
 * shapes the request (`shapePhiGrantFormValues`).
 */
export const PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID,
  labelSetKey: "@phis/ui/modules/user-management/labels/grants",
  fields: [
    {
      key: "ladder",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("ladder", "Add-on"),
      optionsProvider: {
        providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions,
        params: { grantable: true },
      },
      validation: required("ladderRequired", "Choose an Add-on."),
    },
    {
      key: "userId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("person", "Person"),
      description: label("personHint", "Staff accounts only: a level opens no Area by itself."),
      optionsProvider: {
        providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grantCandidates,
        loadMode: "server",
        search: { enabled: true, minChars: 2 },
        dependencies: [{ param: "ladder", source: "form", valuePath: "ladder", required: true }],
      },
      validation: required("personRequired", "Choose a person."),
    },
    {
      key: "level",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("level", "Level"),
      // Translated here; the Provider keeps those the viewer may grant on the chosen Add-on.
      options: [
        { value: String(PhiGroupMembershipFlags.Member), label: label("levelMember", "Member") },
        { value: String(PhiGroupMembershipFlags.Author), label: label("levelAuthor", "Author") },
        { value: String(PhiGroupMembershipFlags.Editor), label: label("levelEditor", "Editor") },
        { value: String(PhiGroupMembershipFlags.Manager), label: label("levelManager", "Manager") },
      ],
      optionsProvider: {
        providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderLevelOptions,
        dependencies: [{ param: "ladder", source: "form", valuePath: "ladder", required: true }],
      },
      initialValue: String(PhiGroupMembershipFlags.Member),
      validation: required("levelRequired", "Choose a level."),
    },
    {
      key: "duties",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.flags,
      label: label("duties", "Duties"),
      description: label("dutiesHint", "A Manager holds every duty."),
      optionsProvider: {
        providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderDutyOptions,
        dependencies: [{ param: "ladder", source: "form", valuePath: "ladder", required: true }],
      },
      initialValue: 0,
    },
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

const loadGrantLabels = createPhiFormLabelSetLoader(
  () => import("./trees/grants-label-set").then((module) => module.getPhiUserManagementGrantLabels),
  ({ labels }) => ({
    ladder: labels.field_ladder,
    ladderRequired: labels.field_ladder_required,
    person: labels.field_person,
    personHint: labels.field_person_hint,
    personRequired: labels.field_person_required,
    level: labels.field_level,
    levelRequired: labels.field_level_required,
    levelMember: labels.level_member,
    levelAuthor: labels.level_author,
    levelEditor: labels.level_editor,
    levelManager: labels.level_manager,
    duties: labels.field_duties,
    dutiesHint: labels.field_duties_hint,
  }),
);

export const PHI_USER_MANAGEMENT_GRANT_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    areas: ["intra"],
    formId: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID,
    version: 1,
    flags: 0,
    title: "Grant access",
    description: "Grant a person a level and duties on an Add-on you manage.",
    category: "forms",
    tags: ["users", "access", "add-ons"],
    descriptor: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_DESCRIPTOR,
    submitHandlerKey: null,
    loadLabels: loadGrantLabels,
  }),
] as const;
