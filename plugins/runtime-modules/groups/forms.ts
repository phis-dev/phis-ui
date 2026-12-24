import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { PHI_GROUPS_RUNTIME_MODULE_ID } from "../../../plugins/runtime-modules/groups/ids";
import type {
  PhiFormDescriptor,
  PhiFormHandlerProviderDescriptor,
} from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  createPhiSharedFormProviderKey,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PhiGroupMembershipFlags, PhiSiteGroupKind } from "../../../constants/site-groups";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";

export const PHI_GROUPS_FORM_IDS = {
  create: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/create"),
  membership: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/membership"),
  myMembership: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/my-membership"),
  createProject: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/create-project"),
  edit: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/edit"),
  invitation: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/invitation"),
  nesting: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "groups/nesting"),
} as const;

const PHI_GROUPS_FORM_HANDLER_KEYS = {
  membership: "site.groups.membership",
  myMembership: "site.groups.my-membership",
} as const;

const LABEL_SET_KEY = "@phis/ui/modules/groups/labels/forms" as const;

/**
 * Creating a group is Site administration, not group membership: a group is an authorization unit that
 * Pages, Navigation, and Assets refer to. Core enforces who may create which kind (phis-server, Welle 3).
 *
 * The values go to the Groups Controller, not to a relay (`execution: signal`, `submitHandlerKey` null):
 * Core reads the kind as a number, and a choice field holds text. The Controller hands them to the
 * Provider's `create`, which writes the body (`shapePhiGroupCreateBody`).
 */
const keyAndNameFields: PhiFormDescriptor["fields"] = [
    {
      key: "key",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("key", "Key"),
      description: label("keyHint", "The stable identifier a Module or a Page refers to."),
      validation: [
        ...required("keyRequired", "A key is required."),
        /*
         * The server's own rule (`phis-server` site-groups), said here so the field answers before the
         * write does: it accepted a key with a space in it as far as the server and failed only there.
         */
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
          message: label("keyPattern", "Lower-case letters, digits, dots, hyphens and underscores, starting with a letter or digit."),
          config: { source: "^[a-z0-9][a-z0-9._-]{0,159}$" },
        },
      ],
    },
    {
      key: "name",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("name", "Name"),
      description: label("nameHint", "The name members see."),
      validation: required("nameRequired", "A name is required."),
    },
];

export const PHI_GROUPS_CREATE_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.create,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    ...keyAndNameFields,
    {
      key: "kind",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("kind", "Kind"),
      description: label("kindHint", "Only a Team gives its members roles, levels and duties. The kind cannot be changed later."),
      options: [
        { value: String(PhiSiteGroupKind.Team), label: label("kindTeam", "Team") },
        { value: String(PhiSiteGroupKind.Company), label: label("kindCompany", "Company") },
        { value: String(PhiSiteGroupKind.Project), label: label("kindProject", "Project") },
      ],
      validation: required("kindRequired", "Choose a kind."),
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * What can be changed about a group after it was made: its name. The key is what Modules and Pages find
 * the group by and the kind is fixed at creation, so neither is asked; the display switches are the
 * list's own cells. The values go to the Groups Controller, which holds the group being edited.
 */
export const PHI_GROUPS_EDIT_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.edit,
  labelSetKey: LABEL_SET_KEY,
  fields: keyAndNameFields.filter((field) => field.key === "name"),
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * A Project of one's own, from the App: a Manager of any Team or Project may create one and becomes its
 * Manager. The kind is the Page's, so the Form asks only for key and name.
 */
export const PHI_GROUPS_CREATE_PROJECT_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.createProject,
  labelSetKey: LABEL_SET_KEY,
  fields: keyAndNameFields,
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * Inviting somebody into the selected Team by address, at a level up to Editor. The Team is the
 * selection, which the Controller adds; Core answers "sent" whether the address has an account or not.
 */
export const PHI_GROUPS_INVITATION_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.invitation,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "email",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.email,
      label: label("inviteEmail", "Email"),
      autoComplete: "off",
      validation: [
        ...required("inviteEmailRequired", "Enter an email address."),
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.email, message: label("inviteEmailInvalid", "Enter a valid email address.") },
      ],
    },
    {
      key: "level",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("inviteLevel", "Level in the Team"),
      options: [
        { value: String(PhiGroupMembershipFlags.Member), label: label("levelMember", "Member") },
        { value: String(PhiGroupMembershipFlags.Author), label: label("levelAuthor", "Author") },
        { value: String(PhiGroupMembershipFlags.Editor), label: label("levelEditor", "Editor") },
      ],
      initialValue: String(PhiGroupMembershipFlags.Member),
      validation: required("membershipLevelRequired", "Choose a level."),
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * Adding a member group to the selected group (owner, 2026-12-13): which group, and the level its members
 * hold here through it -- Member, Author or Editor, never Manager (`PHI_GROUP_NESTING_LEVELS`). The
 * selected group is the Controller's, which adds it, as for an invitation; the group field offers the
 * Site's groups, and Core refuses what would close a circle or nest too deep, in the Page's words.
 */
export const PHI_GROUPS_NESTING_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.nesting,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "memberGroupId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("nestingGroup", "Member group"),
      description: label("nestingGroupHint", "Its members belong to the selected group at the level below, for as long as they are in it."),
      optionsProvider: { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.groupOptions },
      validation: required("membershipGroupRequired", "Choose a group."),
    },
    {
      key: "level",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("nestingLevel", "Level of its members"),
      // The levels of `PHI_GROUP_NESTING_LEVELS`; Core refuses Manager, so it is not offered.
      options: [
        { value: String(PhiGroupMembershipFlags.Member), label: label("levelMember", "Member") },
        { value: String(PhiGroupMembershipFlags.Author), label: label("levelAuthor", "Author") },
        { value: String(PhiGroupMembershipFlags.Editor), label: label("levelEditor", "Editor") },
      ],
      initialValue: String(PhiGroupMembershipFlags.Member),
      validation: required("membershipLevelRequired", "Choose a level."),
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * Writing one membership.
 *
 * Every value is named explicitly, including the group: a Form relays to a fixed path, so it cannot
 * inherit the row a table happens to have selected.
 *
 * This adds a member. Someone already in the group is listed but not selectable here, because the level
 * they already hold is changed in the cell it is read in -- the route accepts either, but a control
 * that means one thing is better than one that quietly means two.
 */
export const PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_GROUPS_FORM_IDS.membership,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "groupId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("membershipGroup", "Group"),
      optionsProvider: { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.groupOptions },
      validation: required("membershipGroupRequired", "Choose a group."),
    },
    {
      key: "userId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("membershipPerson", "Person"),
      optionsProvider: {
        providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.memberCandidates,
        // The route answers the search, so the control must not narrow the answer a second time.
        loadMode: "server",
        search: { enabled: true, minChars: 2 },
        /*
         * The people offered here depend on the group chosen above, so the answer can say who is
         * already in it. Required: without a group the list cannot mean anything, and it is why
         * choosing a different group clears this field rather than carrying a person over.
         */
        dependencies: [{ param: "groupId", source: "form", valuePath: "groupId", required: true }],
      },
      validation: required("membershipPersonRequired", "Choose a person."),
    },
    {
      key: "membershipFlags",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("membershipLevel", "Level"),
      options: [
        { value: String(PhiGroupMembershipFlags.Member), label: label("levelMember", "Member") },
        { value: String(PhiGroupMembershipFlags.Author), label: label("levelAuthor", "Author") },
        { value: String(PhiGroupMembershipFlags.Editor), label: label("levelEditor", "Editor") },
        { value: String(PhiGroupMembershipFlags.Manager), label: label("levelManager", "Manager") },
      ],
      initialValue: String(PhiGroupMembershipFlags.Member),
      validation: required("membershipLevelRequired", "Choose a level."),
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

/**
 * The same three values, written from inside the App.
 *
 * The group field offers only what this actor manages, and the people come from the group-manager
 * route rather than the Site's user list -- a Manager finds a colleague without being an administrator.
 */
const PHI_GROUPS_MY_MEMBERSHIP_FORM_DESCRIPTOR: PhiFormDescriptor = {
  ...PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR,
  key: PHI_GROUPS_FORM_IDS.myMembership,
  fields: PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR.fields.map((field) =>
    field.key === "groupId"
      ? { ...field, optionsProvider: { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.myGroupOptions } }
      : field),
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("./labels").then((module) => module.getPhiGroupFormLabels),
  (labels) => ({
    key: labels.fields.key,
    keyHint: labels.fields.keyHint,
    keyRequired: labels.fields.keyRequired,
    keyPattern: labels.fields.keyPattern,
    name: labels.fields.name,
    nameHint: labels.fields.nameHint,
    nameRequired: labels.fields.nameRequired,
    membershipGroup: labels.membership.group,
    membershipGroupRequired: labels.membership.groupRequired,
    membershipPerson: labels.membership.person,
    membershipPersonRequired: labels.membership.personRequired,
    membershipLevel: labels.membership.level,
    membershipLevelRequired: labels.membership.levelRequired,
    levelMember: labels.levels.member,
    levelAuthor: labels.levels.author,
    levelEditor: labels.levels.editor,
    levelManager: labels.levels.manager,
    kind: labels.kind.label,
    kindHint: labels.kind.hint,
    kindRequired: labels.kind.required,
    kindTeam: labels.kind.team,
    kindCompany: labels.kind.company,
    kindProject: labels.kind.project,
    inviteEmail: labels.invite.email,
    inviteEmailRequired: labels.invite.emailRequired,
    inviteEmailInvalid: labels.invite.emailInvalid,
    inviteLevel: labels.invite.level,
    nestingGroup: labels.nesting.group,
    nestingGroupHint: labels.nesting.groupHint,
    nestingLevel: labels.nesting.level,
  }),
);

export const PHI_GROUPS_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_GROUPS_FORM_IDS.create,
    version: 1,
    flags: 0,
    title: "Create group",
    description: "Create a Site group that Pages, Navigation, and Assets can refer to.",
    category: "forms",
    tags: ["groups", "create"],
    descriptor: PHI_GROUPS_CREATE_FORM_DESCRIPTOR,
    // Handed to the Groups Controller, which creates through the Provider (see the descriptor).
    submitHandlerKey: null,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["app"],
    formId: PHI_GROUPS_FORM_IDS.createProject,
    version: 1,
    flags: 0,
    title: "Create project",
    description: "Create a Project group the creator manages.",
    category: "forms",
    tags: ["groups", "create"],
    descriptor: PHI_GROUPS_CREATE_PROJECT_FORM_DESCRIPTOR,
    submitHandlerKey: null,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["admin", "app"],
    formId: PHI_GROUPS_FORM_IDS.edit,
    version: 1,
    flags: 0,
    title: "Edit group",
    description: "Change what a group is called.",
    category: "forms",
    tags: ["groups", "edit"],
    descriptor: PHI_GROUPS_EDIT_FORM_DESCRIPTOR,
    // Handed to the Groups Controller, which renames through the Provider.
    submitHandlerKey: null,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["admin", "app"],
    formId: PHI_GROUPS_FORM_IDS.invitation,
    version: 1,
    flags: 0,
    title: "Invite to a group",
    description: "Invite somebody into the selected group by email address, at a level up to Editor.",
    category: "forms",
    tags: ["groups", "members", "invitation"],
    descriptor: PHI_GROUPS_INVITATION_FORM_DESCRIPTOR,
    submitHandlerKey: null,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_GROUPS_FORM_IDS.nesting,
    version: 1,
    flags: 0,
    title: "Add a member group",
    description: "Make a group's members members of the selected group, at a level up to Editor.",
    category: "forms",
    tags: ["groups", "members", "nesting"],
    descriptor: PHI_GROUPS_NESTING_FORM_DESCRIPTOR,
    // Handed to the Groups Controller, which adds the selected group and writes through the Provider.
    submitHandlerKey: null,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_GROUPS_FORM_IDS.membership,
    version: 1,
    flags: 0,
    title: "Add a member",
    description: "Write one membership: which group, which person, and at which level.",
    category: "forms",
    tags: ["groups", "members"],
    descriptor: PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR,
    submitHandlerKey: PHI_GROUPS_FORM_HANDLER_KEYS.membership,
    loadLabels,
  }),
  /*
   * The App's Groups page places this Form. It stood in a list of its own that nothing registered, was
   * removed with the other unreferenced exports (2176a72e), and the page has thrown "not available from
   * the active runtime modules" ever since.
   */
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    areas: ["app"],
    formId: PHI_GROUPS_FORM_IDS.myMembership,
    version: 1,
    flags: 0,
    title: "Add a member",
    description: "Write one membership inside a group this actor manages.",
    category: "forms",
    tags: ["groups", "members"],
    descriptor: PHI_GROUPS_MY_MEMBERSHIP_FORM_DESCRIPTOR,
    submitHandlerKey: PHI_GROUPS_FORM_HANDLER_KEYS.myMembership,
    loadLabels,
  }),
] as const;

export const PHI_GROUPS_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    key: createPhiSharedFormProviderKey("handler", "groups-my-membership"),
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    title: "Write a membership in a group you manage",
    phase: "submit",
    handlerKey: PHI_GROUPS_FORM_HANDLER_KEYS.myMembership,
    category: "site",
    transport: "relay",
    method: "PUT",
    endpointKey: null,
    upstreamPath: "/api/site/groups",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
  },
  {
    key: createPhiSharedFormProviderKey("handler", "groups-membership"),
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    title: "Write a group membership",
    phase: "submit",
    handlerKey: PHI_GROUPS_FORM_HANDLER_KEYS.membership,
    category: "site",
    transport: "relay",
    method: "PUT",
    endpointKey: null,
    upstreamPath: "/api/site/groups",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
  },
] satisfies readonly PhiFormHandlerProviderDescriptor[];
