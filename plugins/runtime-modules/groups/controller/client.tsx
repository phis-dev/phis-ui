"use client";

import { useCallback, useMemo, useRef } from "react";

import { isPhiRecord } from "../../../../helpers/is-record";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  requestPhiTableProviderMutation,
  usePhiTableProvider,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import { usePhiApplicationFeedback } from "../../../../components/runtime/use-phi-application-feedback";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../../../../components/root/phi-intl-locale";
import { readPhiGroupsControllerRefusal } from "./refusal";

import type { PhiRuntimeControllerPlugin } from "../../../../types";
import {
  type PhiSignalValue,
} from "../../../../types/signals";
import { readPhiTableActionSignalValue, readPhiTableSelectionSignalValue } from "../../../../types/table-signal-values";
import { createPhiRuntimeControllerClient } from "../../../../components/runtime/runtime-controller-client-factory";
import { PHI_GROUPS_OPTIONS_REVISION } from "../services/options-revision";
import { usePhiSignalDispatcher, usePhiSignalListener } from "../../../../components/runtime/runtime-signal-bus";
import { dispatchPhiSignalCapability } from "../../../../components/runtime/runtime-signal-identity";
import { usePhiRuntimeConditionStateResponder } from "../../../../components/runtime/runtime-condition-state-responder";
import {
  PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION,
  type PhiGroupsControllerConfig,
} from "../controller/definition";

type ControllerRenderArgs = Parameters<NonNullable<
  PhiRuntimeControllerPlugin<PhiGroupsControllerConfig>["renderController"]
>>[0];

function readSelectedGroup(value: unknown) {
  const selection = readPhiTableSelectionSignalValue(value);
  const identity = selection?.selectedRowIdentities?.[0];
  if (identity == null) return { groupId: null, retired: false };
  const groupId = Number.parseInt(String(identity), 10);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) return { groupId: null, retired: false };
  // The group table names `retired` in its `emitFields`; a row it has not loaded says nothing.
  const row = selection?.selectedRows?.find((candidate) => String(candidate.rowIdentity) === String(identity));
  return { groupId, retired: row?.values.retired === true };
}

/** The `values` of a Form's `submitValues`, or null where the signal carries none. */
function readFormValues(value: unknown) {
  return isPhiRecord(value) && isPhiRecord(value.values) ? value.values : null;
}

function PhiGroupsControllerView({
  address,
  config,
}: Pick<ControllerRenderArgs, "address" | "config">) {
  const dispatchSignal = usePhiSignalDispatcher();
  const { showMessage } = usePhiApplicationFeedback();
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  // The one Provider every list on these Pages reads; which resource a write goes to is the write's.
  const { provider } = usePhiTableProvider(useMemo(() => ({
    providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
    resourceKey: "groups",
  }), []));
  const emitRoutes = useMemo(() => config.signalRoutes?.emits ?? [], [config.signalRoutes?.emits]);

  /* One declared output, delivered through every route the Page wrote for it. */
  const emitCapability = useCallback((
    capabilityId: string,
    value: PhiSignalValue,
    correlationId: string,
  ) => dispatchPhiSignalCapability(dispatchSignal, address, emitRoutes, capabilityId, value, correlationId), [address, dispatchSignal, emitRoutes]);

  // No selection means no group, and the membership table answers that with an empty list rather than
  // with every membership on the Site.
  const sendGroupFilter = useCallback((groupId: number | null, correlationId: string) =>
    emitCapability("filtersChange", { groupId }, correlationId), [emitCapability]);
  // Kept for the membership Form, which mounts only when its dialog opens and then asks for it.
  const selectedGroupIdRef = useRef<number | null>(null);
  // A retired group takes no new members, so the membership table's `+` is off while one is selected.
  const selectedGroupRetiredRef = useRef(false);
  // The group whose row had its edit action activated: what the edit Form starts with and writes to.
  const editGroupIdRef = useRef<number | null>(null);
  /*
   * Whether the selected group is a Team, and whether this viewer may invite into it, add a person to it
   * directly and nest groups into it, as Core says (`group.kind`, `group.can.invite|add|nest`): those
   * controls stand only where a write would be taken.
   */
  const selectedGroupAbilitiesRef = useRef({ team: false, canInvite: false, canAdd: false, canNest: false });
  const conditionState = useCallback(() => ({
    ready: true,
    selectedGroupRetired: selectedGroupRetiredRef.current,
    selectedGroupTeam: selectedGroupAbilitiesRef.current.team,
    selectedGroupCanInvite: selectedGroupAbilitiesRef.current.canInvite,
    selectedGroupCanAdd: selectedGroupAbilitiesRef.current.canAdd,
    selectedGroupCanNest: selectedGroupAbilitiesRef.current.canNest,
  }), []);
  usePhiRuntimeConditionStateResponder({ address, scope: "page", state: conditionState });

  const readAbilities = useCallback(async (groupId: number | null, correlationId: string) => {
    let next = { team: false, canInvite: false, canAdd: false, canNest: false };
    if (groupId != null && provider?.readRecord) {
      try {
        const record = await provider.readRecord({
          resourceKey: "group",
          rowIdentity: groupId,
          params: {},
          locale,
          timeZone,
          signal: new AbortController().signal,
        });
        next = {
          team: record.team === true,
          canInvite: record.canInvite === true,
          canAdd: record.canAdd === true,
          canNest: record.canNest === true,
        };
      } catch {
        // Unreadable is "nothing offered": the controls stay away rather than promise a write.
      }
    }
    // A later selection has spoken in the meantime: this answer is about a group no longer chosen.
    if (selectedGroupIdRef.current !== groupId) return;
    selectedGroupAbilitiesRef.current = next;
    emitCapability("conditionStateChange", { state: conditionState() }, correlationId);
  }, [conditionState, emitCapability, locale, provider, timeZone]);

  /*
   * A write the Controller carries out for a Form in signal mode: through the Provider, which shapes the
   * body Core reads. Done, the lists are read again and the dialog closes; refused, the reader is told
   * why and the dialog stays open with what was typed.
   */
  const write = useCallback(async (
    resourceKey: string,
    actionKey: string,
    actionValue: Record<string, unknown>,
    success: string,
    correlationId: string,
  ) => {
    if (!provider) return;
    try {
      await requestPhiTableProviderMutation(
        provider,
        { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey },
        { kind: "action", actionKey, actionValue, query: {} },
        new AbortController().signal,
      );
      PHI_GROUPS_OPTIONS_REVISION.bump();
      if (success) showMessage({ level: "success", content: success }, { correlationId });
      emitCapability("reload", null, correlationId);
      emitCapability("dialogClose", null, correlationId);
    } catch (error) {
      showMessage({
        level: "error",
        content: readPhiGroupsControllerRefusal(error, config.messages?.errors ?? null),
      }, { correlationId });
    }
  }, [config.messages, emitCapability, provider, showMessage]);

  usePhiSignalListener((signal) => {
    if (signal.channel === "action") {
      const action = readPhiTableActionSignalValue(signal.value);
      if (action?.actionKey === "edit") {
        const groupId = Number.parseInt(String(action.rowIdentity ?? ""), 10);
        editGroupIdRef.current = Number.isSafeInteger(groupId) && groupId > 0 ? groupId : null;
      }
      return;
    }
    if (signal.channel === "editValuesRequest") {
      const groupId = editGroupIdRef.current;
      if (groupId == null || !provider?.readRecord) return;
      void provider.readRecord({
        resourceKey: "group",
        rowIdentity: groupId,
        params: {},
        locale,
        timeZone,
        signal: new AbortController().signal,
      }).then((record) => {
        if (editGroupIdRef.current === groupId && typeof record.name === "string") {
          emitCapability("editValues", { values: { name: record.name } }, signal.correlationId);
        }
      }).catch(() => undefined);
      return;
    }
    if (signal.channel === "editValues") {
      const values = readFormValues(signal.value);
      if (values && editGroupIdRef.current != null) {
        void write(
          config.createResourceKey ?? "groups",
          "rename",
          { groupId: editGroupIdRef.current, name: typeof values.name === "string" ? values.name : "" },
          config.messages?.renamed ?? "",
          signal.correlationId,
        );
      }
      return;
    }
    if (signal.channel === "command") {
      // The create Form is submitted from outside, so a toolbar asks and this carries it on.
      if (signal.value === "save") {
        emitCapability("createSubmit", null, signal.correlationId);
      }
      return;
    }
    if (signal.channel === "submit") {
      /*
       * A Form relays straight to the route, so this is where its success arrives and the only place
       * that can say so. The options the Forms themselves offer are stale for the same reason the
       * tables are -- a group just created is not in the list the group field loaded on arrival.
       */
      PHI_GROUPS_OPTIONS_REVISION.bump();
      // Something was written: every list this Page named is stale, and none knows which it was.
      emitCapability("reload", null, signal.correlationId);
      // And the dialog it was written in is done. Closing one that is not open does nothing.
      emitCapability("dialogClose", null, signal.correlationId);
      return;
    }
    // Only a selection chooses the group. A condition question or reload reaching this listener fell
    // through to here and sent `{ groupId: null }`, which emptied the membership table under a choice.
    if (signal.channel === "selection") {
      const { groupId, retired } = readSelectedGroup(signal.value);
      /*
       * The table says the same selection again when a row's fields change. Only a different group is a
       * new filter: sending it again would put the membership table back on its first page.
       */
      if (groupId !== selectedGroupIdRef.current) {
        selectedGroupIdRef.current = groupId;
        sendGroupFilter(groupId, signal.correlationId);
        selectedGroupAbilitiesRef.current = { team: false, canInvite: false, canAdd: false, canNest: false };
        emitCapability("conditionStateChange", { state: conditionState() }, signal.correlationId);
        void readAbilities(groupId, signal.correlationId);
      }
      if (retired !== selectedGroupRetiredRef.current) {
        selectedGroupRetiredRef.current = retired;
        emitCapability("conditionStateChange", { state: conditionState() }, signal.correlationId);
      }
      return;
    }
    if (signal.channel === "createValues") {
      const values = readFormValues(signal.value);
      if (values && config.createResourceKey) {
        void write(config.createResourceKey, "create", values, config.messages?.created ?? "", signal.correlationId);
      }
      return;
    }
    /*
     * An invitation goes into the selected group. Whatever the address, Core answers "sent" -- and so does
     * this: who has an account here is not the inviter's to learn.
     */
    if (signal.channel === "inviteValues") {
      const values = readFormValues(signal.value);
      if (values && selectedGroupIdRef.current != null) {
        void write(
          "invitations",
          "invite",
          { values, groupId: selectedGroupIdRef.current },
          config.messages?.invitationSent ?? "",
          signal.correlationId,
        );
      }
      return;
    }
    /*
     * A member group goes into the selected group (owner, 2026-12-13); Core refuses a circle, a chain too
     * deep and a group in too many others, each in the Page's words.
     */
    if (signal.channel === "nestValues") {
      const values = readFormValues(signal.value);
      if (values && selectedGroupIdRef.current != null) {
        void write(
          "memberGroups",
          "nest",
          { values, groupId: selectedGroupIdRef.current },
          config.messages?.nested ?? "",
          signal.correlationId,
        );
      }
      return;
    }
    /*
     * A member group was removed from its row. The member-groups Table reloads itself; the members who
     * came through it are in the selected group's member list, which only this reaches.
     */
    if (signal.channel === "mutation") {
      const mutation: unknown = signal.value;
      if (isPhiRecord(mutation) && mutation.status === "accepted") {
        emitCapability("reload", null, signal.correlationId);
      }
      return;
    }
    // No group selected, nothing to say: the Form starts empty, as it would without asking.
    if (signal.channel === "values" && selectedGroupIdRef.current != null) {
      // The group field's options carry their ids as strings.
      emitCapability("membershipValues", { values: { groupId: String(selectedGroupIdRef.current) } }, signal.correlationId);
    }
  }, {
    scopes: ["page"],
    channels: [
      "selection", "condition", "submit", "command", "values", "createValues", "inviteValues", "action",
      "editValuesRequest", "editValues", "nestValues", "mutation",
    ],
    actions: ["change", "reload", "activate"],
    receiver: address,
  });

  return null;
}

const PHI_GROUPS_RUNTIME_CONTROLLER_PLUGIN = {
  ...PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION,
  renderController: ({ key, address, config }) =>
    <PhiGroupsControllerView key={key} address={address} config={config} />,
} satisfies PhiRuntimeControllerPlugin<PhiGroupsControllerConfig>;

export const PhiGroupsRuntimeControllerClient = createPhiRuntimeControllerClient(
  PHI_GROUPS_RUNTIME_CONTROLLER_PLUGIN,
);
