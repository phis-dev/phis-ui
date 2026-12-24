import type { PhiRuntimeControllerDefinition } from "../../../../types/cms-plugins";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalRouteSet,
} from "../../../../types/signals";
import { PHI_USER_MANAGEMENT_CONTROLLER_KEY,
  PHI_USER_MANAGEMENT_CONTROLLER_PLUGIN_KEY } from "../controller/address";
import { readPhiConfigSignalRoutes } from "../../../../components/widgets/config/signal-routes-config";
import { createPhiConfigReader, requirePhiField } from "../../../../components/widgets/config/strict-config-reader";

/**
 * Whom the Controller answers into: the users Table, the three dialogs, the two Forms and their save
 * buttons, and the login history. The Page that holds them says so (`controllerSettings`).
 */
export type PhiUserManagementControllerConfig = {
  signalRoutes: PhiSignalRouteSet | null;
  /**
   * The Staff access page's grant workflow: the params its grants Table hands the Provider (the reader's
   * words and language), which a grant the Controller makes from the Form's values is sent with, and the
   * sentence said once it took. Null on a Page without the workflow.
   */
  grants: { params: Record<string, unknown>; done: string } | null;
};

function readGrantsConfig(config: Record<string, unknown>): PhiUserManagementControllerConfig["grants"] {
  return createPhiConfigReader(config).object("grants", (grants) => ({
    params: requirePhiField(grants, "params", "an object", (key) => grants.object(key, (params) => ({ ...params.record }))),
    done: requirePhiField(grants, "done", "a text", (key) => grants.string(key)),
  })) ?? null;
}

/*
 * Which workflow a signal belongs to is said by its channel, not by who sent it. The create and edit
 * dialogs are the same Overlay, Form and toolbar twice, and telling them apart by sender meant holding
 * every one of their Widget ids here -- so the Page routes each half on its own channel instead.
 */
const workflowListens = (["create", "edit"] as const).flatMap((workflow) => [
  {
    id: `${workflow}FormSuccess`,
    channel: `${workflow}Submit`,
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
  },
  { id: `${workflow}Command`, channel: `${workflow}Command`, action: "activate" as const, valueType: "string" as const },
  { id: `${workflow}Submitting`, channel: `${workflow}Submitting`, action: "change" as const, valueType: "boolean" as const },
  {
    id: `${workflow}CloseRequest`,
    channel: `${workflow}Dialog`,
    action: "close" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.overlayCloseRequest,
  },
]);

const workflowEmits = (["create", "edit"] as const).flatMap((workflow) => [
  { id: `${workflow}DialogClose`, action: "close" as const, valueType: "none" as const },
  { id: `${workflow}FormSubmit`, action: "activate" as const, valueType: "none" as const },
  { id: `${workflow}FormReset`, action: "activate" as const, valueType: "none" as const },
  { id: `${workflow}SaveSubmitting`, action: "change" as const, valueType: "boolean" as const },
  {
    id: `${workflow}DialogCondition`,
    action: "change" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
  },
]);

export const PHI_USER_MANAGEMENT_RUNTIME_CONTROLLER_DEFINITION = {
  kind: "controller",
  pluginKey: PHI_USER_MANAGEMENT_CONTROLLER_PLUGIN_KEY,
  key: PHI_USER_MANAGEMENT_CONTROLLER_KEY,
  title: "User Management Controller",
  description: "Owns Page-scoped user-management workflow selection and presentation permissions.",
  iconFamily: "user-management",
  allowedMountScopes: ["page"],
  runtimeSignals: {
    emits: [
      { id: "createDialogOpen", action: "activate", valueType: "none" },
      { id: "editDialogOpen", action: "activate", valueType: "none" },
      { id: "historyDialogOpen", action: "activate", valueType: "none" },
      ...workflowEmits,
      {
        id: "editRecordOpen",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
      },
      {
        id: "editFormCondition",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
      },
      {
        id: "historyFilters",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
      },
      { id: "usersReload", action: "activate", valueType: "none" },
      // One person's access: the dialog on the Users page, and the Table it holds (or the Staff access page's).
      { id: "accessDialogOpen", action: "activate", valueType: "none" },
      {
        id: "accessFilters",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
      },
      // The members' access tokens (Admin), and one member's linked sign-in providers.
      { id: "tokensDialogOpen", action: "activate", valueType: "none" },
      { id: "identitiesDialogOpen", action: "activate", valueType: "none" },
      {
        id: "identitiesFilters",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
      },
      // The Staff access page: a grant made from the Form's values reloads both Tables and closes its dialog.
      { id: "holdersReload", action: "activate", valueType: "none" },
      { id: "accessReload", action: "activate", valueType: "none" },
      { id: "grantDialogClose", action: "close", valueType: "none" },
      {
        id: "conditionStateChange",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
      },
    ],
    listens: [
      {
        id: "tableAction",
        channel: "action",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
      },
      ...workflowListens,
      { id: "overlayState", channel: "state", action: "change", valueType: "boolean" },
      {
        id: "grantValues",
        channel: "grantValues",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      },
      {
        id: "holderSelection",
        channel: "selection",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableSelection,
      },
      { id: "conditionStateRequest", channel: "condition", action: "reload", valueType: "none" },
    ],
  },
  defaultConfig: { signalRoutes: null, grants: null },
  parseConfig: (raw: Record<string, unknown>): PhiUserManagementControllerConfig => ({
    signalRoutes: readPhiConfigSignalRoutes(raw),
    grants: readGrantsConfig(raw),
  }),
} satisfies PhiRuntimeControllerDefinition<PhiUserManagementControllerConfig>;
