import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalRouteSet,
} from "../../../../types/signals";
import type { PhiRuntimeControllerDefinition } from "../../../../types/cms-plugins";
import { PHI_GROUPS_CONTROLLER_KEY,
  PHI_GROUPS_CONTROLLER_PLUGIN_KEY } from "../controller/address";
import { readPhiConfigSignalRoutes } from "../../../../components/widgets/config/signal-routes-config";
import { createPhiConfigReader, requirePhiField } from "../../../../components/widgets/config/strict-config-reader";

export type PhiGroupsControllerConfig = {
  /**
   * Who this Controller speaks to, written by the Page that placed it.
   *
   * It used to hold the Widget ids of both Groups Pages at once and send to all of them, on the
   * grounds that a signal to an address nobody listens on is not delivered. That worked and hid the
   * real problem: the Controller knew there were two Pages, and neither Page could be rearranged.
   * Each Page names its own receivers now, and the Controller has stopped counting Pages.
   */
  signalRoutes: PhiSignalRouteSet | null;
  /**
   * What the Controller tells the reader after a write it carried out itself (creating a group, sending
   * an invitation), translated by the Page: `created`, `invitationSent`, and `errors` -- Core's refusal
   * codes to sentences, `failed` for any other. Null where the Page places no such Form.
   */
  messages: PhiGroupsControllerMessages | null;
  /**
   * Which group list a create Form on this Page writes to: `groups` (administration: the kind the Form
   * names) or `myGroups` (the App: a Project). Null where the Page places no create Form.
   */
  createResourceKey: "groups" | "myGroups" | null;
};

export type PhiGroupsControllerMessages = {
  created: string;
  /** Said after a group was renamed; empty where the Page places no edit Form. */
  renamed: string;
  invitationSent: string;
  /** Said after a member group was added; empty where the Page places no such Form (owner, 2026-12-13). */
  nested: string;
  errors: Readonly<Record<string, string>>;
};

function readMessages(config: Record<string, unknown>): PhiGroupsControllerMessages | null {
  return createPhiConfigReader(config).object("messages", (messages) => {
    const text = (key: string) => requirePhiField(messages, key, "a text", (name) => messages.string(name));
    return {
      created: text("created"),
      renamed: messages.string("renamed") ?? "",
      invitationSent: text("invitationSent"),
      nested: messages.string("nested") ?? "",
      errors: requirePhiField(messages, "errors", "an object", (key) => messages.object(key, (errors) => {
        requirePhiField(errors, "failed", "a text", (name) => errors.string(name));
        return Object.fromEntries(
          Object.keys(errors.record).flatMap((name) => {
            const value = errors.string(name);
            return value === undefined ? [] : [[name, value]];
          }),
        );
      })),
    };
  }) ?? null;
}

/**
 * Turns "a group is selected" into "show that group's members".
 *
 * The two tables speak different vocabularies -- a table reports a selection and accepts filters -- so
 * something has to translate between them. That is all this Controller does; who may change a
 * membership is settled by the control plane, not here.
 */
export const PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION = {
  kind: "controller",
  pluginKey: PHI_GROUPS_CONTROLLER_PLUGIN_KEY,
  key: PHI_GROUPS_CONTROLLER_KEY,
  title: "Groups Controller",
  description: "Carries the selected group to the tables beside it, and creates groups, adds member groups and sends Team invitations.",
  iconFamily: "groups",
  allowedMountScopes: ["page"],
  runtimeSignals: {
    emits: [
      {
        id: "filtersChange",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
      },
      {
        id: "conditionStateChange",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
      },
      { id: "reload", action: "activate", valueType: "none" },
      /*
       * The create Form is submitted from the dialog's toolbar; the Controller carries the ask on.
       */
      { id: "createSubmit", action: "activate", valueType: "none" },
      // A dialog a Form was written from closes once the write took; the Page names which dialogs.
      { id: "dialogClose", action: "close", valueType: "none" },
      // What the edit Form starts with when it asks: the name of the group whose row was acted on.
      {
        id: "editValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      // What the membership Form starts with when it asks: the group selected in the table, if any.
      {
        id: "membershipValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
    ],
    listens: [
      {
        id: "selectionChange",
        channel: "selection",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableSelection,
      },
      // A Widget asking for the condition state is also what declares it needs this Controller, which
      // is how a `demand` Controller comes to be mounted at all.
      { id: "conditionStateRequest", channel: "condition", action: "reload", valueType: "none" },
      {
        id: "formSuccess",
        channel: "submit",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
      },
      { id: "formCommand", channel: "command", action: "activate", valueType: "string" },
      { id: "membershipValuesRequest", channel: "values", action: "reload", valueType: "none" },
      { id: "editValuesRequest", channel: "editValuesRequest", action: "reload", valueType: "none" },
      // The groups list says which row's edit action was activated; the Controller keeps the group.
      {
        id: "actionActivate",
        channel: "action",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
      },
      /*
       * The values of the Forms whose body Core reads as numbers: creating a group (its kind) and
       * inviting into a Team (the Team and the level). The Controller hands them to the Provider.
       */
      {
        id: "createValues",
        channel: "createValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      {
        id: "inviteValues",
        channel: "inviteValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      {
        id: "editValuesSubmit",
        channel: "editValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      /*
       * Adding a member group to the selected group (owner, 2026-12-13): the Form's values, which the
       * Controller completes with the selection -- and a removed edge from the member-groups Table, after
       * which the selected group's member list is stale too.
       */
      {
        id: "nestValues",
        channel: "nestValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      {
        id: "tableMutation",
        channel: "mutation",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableMutation,
      },
    ],
  },
  defaultConfig: {},
  parseConfig: (raw): PhiGroupsControllerConfig => ({
    signalRoutes: readPhiConfigSignalRoutes(raw),
    messages: readMessages(raw),
    createResourceKey: createPhiConfigReader(raw).oneOf("createResourceKey", ["groups", "myGroups"]) ?? null,
  }),
} satisfies PhiRuntimeControllerDefinition<PhiGroupsControllerConfig>;
