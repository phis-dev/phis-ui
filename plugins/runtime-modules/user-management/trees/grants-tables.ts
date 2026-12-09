import { PhiGroupMembershipFlags } from "../../../../constants/site-groups";
import type {
  PhiTableActionDefinition,
  PhiTableColumnDefinition,
  PhiTableWidgetFeatures,
  PhiTableWidgetPresentation,
} from "../../../../types/table-widget";
import type { PhiProviderResourceSource } from "../../../../types/runtime-data-provider";
import { PHI_GRANT_NO_LEVEL, PHI_GRANT_OFF, PHI_GRANT_ON } from "../../../../constants/grant-provider-keys";
import type { PhiGrantWords } from "../../ladder-grants";
import { PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS, PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import type { getPhiUserManagementGrantLabels } from "./grants-label-set";

/*
 * The grant Tables both Pages place -- one person's access in the Users page's dialog and on the Staff
 * access page, everybody on one Add-on on the latter -- written once. The Page adds its signal routes.
 */

type PhiGrantLabels = Awaited<ReturnType<typeof getPhiUserManagementGrantLabels>>;

/** What a level or a duty cell holds, as the reader is told. */
export function buildPhiGrantValueMap(words: PhiGrantWords): Record<string, string> {
  return {
    [PHI_GRANT_NO_LEVEL]: words.none,
    [String(PhiGroupMembershipFlags.Member)]: words.levels.member,
    [String(PhiGroupMembershipFlags.Author)]: words.levels.author,
    [String(PhiGroupMembershipFlags.Editor)]: words.levels.editor,
    [String(PhiGroupMembershipFlags.Manager)]: words.levels.manager,
    [PHI_GRANT_ON]: words.granted,
    [PHI_GRANT_OFF]: words.notGranted,
  };
}

/** The params every grant Table hands its Provider: the words a row carries and the reader's language. */
export function buildPhiGrantSourceParams(words: PhiGrantWords, locale: string): Record<string, unknown> {
  return { words, locale };
}

/** The hints beside a level that does not count as granted, by Core's `inactiveReason`. */
function buildPhiInactiveHints(labels: PhiGrantLabels["labels"]) {
  return {
    role: labels.holders_inactive_hint,
    level: labels.holders_inactive_level_hint,
    staff: labels.holders_inactive_staff_hint,
  };
}

/**
 * One person's access: Core roles, then per Add-on the level and each duty, the person's own grant
 * editable where the row says so (`editable`, `personalOptions`). `ladderColumn` is off where one Add-on
 * is shown anyway (the Staff access page).
 */
export function buildPhiUserAccessTable({
  grants,
  locale,
  ladderColumn,
  emptyText,
  own = false,
}: {
  grants: PhiGrantLabels;
  locale: string;
  ladderColumn: boolean;
  emptyText: string;
  /**
   * The viewer's own roles, read-only (the Staff access page for somebody who manages none): the rows are
   * the viewer's, only the roles they hold, and no cell is changed.
   */
  own?: boolean;
}): { source: PhiProviderResourceSource; presentation: PhiTableWidgetPresentation; features: PhiTableWidgetFeatures } {
  const { labels, words } = grants;
  const valueMap = buildPhiGrantValueMap(words);
  const columns: PhiTableColumnDefinition[] = [
    // The role by Core's name for it, its key in the hint beside it (what `phis grant --ladder` takes).
    ...(ladderColumn ? [{
      key: "ladder",
      fieldKey: "ladderLabel",
      title: labels.column_role,
      description: labels.column_role_hint,
      sizing: { mode: "content" },
      info: { fieldKey: "ladder" },
    }] satisfies PhiTableColumnDefinition[] : []),
    {
      key: "subject",
      fieldKey: "subject",
      title: labels.column_what,
      description: labels.column_what_hint,
      sizing: { mode: "fill", minWidth: 180 },
      // A duty says what it is for under its name.
      secondary: { fieldKey: "description" },
    },
    {
      key: "personal",
      fieldKey: "personal",
      title: labels.column_own, description: labels.column_own_hint,
      renderer: "badge",
      valueMap,
      ...(own ? {} : { editor: { control: "select" as const } }),
      sizing: { mode: "content" },
    },
    {
      key: "effective",
      fieldKey: "effective",
      title: labels.column_effective,
      description: labels.column_effective_hint,
      renderer: "badge",
      valueMap,
      sizing: { mode: "content" },
      // A level that does not count as granted: tagged, and the hint says why (as in the holders Table).
      secondary: {
        fieldKey: "levelState",
        renderer: "badge",
        valueMap: { inactive: labels.holders_inactive, reduced: labels.holders_reduced },
        tagColorMap: { inactive: "warning", reduced: "warning" },
      },
      info: { fieldKey: "inactiveHint" },
    },
    { key: "origins", fieldKey: "origins", title: labels.column_origin, description: labels.column_origin_hint, sizing: { mode: "content", minWidth: 160 } },
  ];
  return {
    source: {
      providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants,
      resourceKey: PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access,
      params: {
        ...buildPhiGrantSourceParams(words, locale),
        inactiveHints: buildPhiInactiveHints(labels),
        ...(own ? { self: true } : {}),
      },
    },
    presentation: {
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns,
      emptyState: { title: emptyText },
      // Its rows are one person's roles, levels and duties, edited in place: there is nothing to count.
      footerOmitted: own ? "The viewer's own roles, read only." : "One person's access, edited in its cells.",
    },
    features: {
      pagination: { enabled: false, pageSize: 100 },
      sorting: { mode: "none" },
      search: { enabled: false },
      editing: { mode: own ? "none" : "cell" },
      tools: { mode: "self-contained", reset: false, reload: true },
    },
  };
}

/**
 * Everybody on one Add-on, chosen in the filter (never cleared; the first is preselected) among those the viewer may grant on: the level, the
 * duties and where they come from. A row is a person; `+` grants, a row's action takes the person's own
 * grant back where the row says it may.
 */
export function buildPhiLadderHoldersTable({
  grants,
  locale,
}: {
  grants: PhiGrantLabels;
  locale: string;
}): { source: PhiProviderResourceSource; presentation: PhiTableWidgetPresentation; features: PhiTableWidgetFeatures } {
  const { labels, words } = grants;
  const revoke: PhiTableActionDefinition = {
    key: "revoke",
    label: labels.revoke_action,
    icon: "antd:delete",
    display: "icon",
    mode: "danger",
    execution: "provider",
    disabledWhen: { source: "row", valuePath: "removable", operator: "falsy", reason: labels.revoke_action },
    confirm: {
      title: labels.revoke_confirm_title,
      description: labels.revoke_confirm_text,
      okText: labels.revoke_confirm_ok,
      cancelText: labels.grant_cancel,
    },
  };
  return {
    source: {
      providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants,
      resourceKey: PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.holders,
      // The hints beside a level that does not count as granted are a row's text, by reason: the Provider
      // answers in the browser.
      params: { ...buildPhiGrantSourceParams(words, locale), inactiveHints: buildPhiInactiveHints(labels) },
    },
    presentation: {
      title: labels.holders_title,
      description: labels.holders_description,
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns: [
        { key: "displayName", fieldKey: "displayName", title: labels.column_name, description: labels.column_name_hint, sizing: { mode: "fill", minWidth: 180 } },
        {
          key: "level",
          fieldKey: "level",
          title: labels.column_level,
          description: labels.column_level_hint,
          renderer: "badge",
          valueMap: buildPhiGrantValueMap(words),
          sizing: { mode: "content" },
          // A level that does not count as granted (Core's `inactive`): tagged -- inactive where it counts for
          // nothing, reduced where it counts as a lower level -- and the hint says why.
          secondary: {
            fieldKey: "levelState",
            renderer: "badge",
            valueMap: { inactive: labels.holders_inactive, reduced: labels.holders_reduced },
            tagColorMap: { inactive: "warning", reduced: "warning" },
          },
          info: { fieldKey: "inactiveHint" },
        },
        { key: "duties", fieldKey: "duties", title: labels.column_duties, description: labels.column_duties_hint, renderer: "tags", sizing: { mode: "content" } },
        { key: "origins", fieldKey: "origins", title: labels.column_origin, description: labels.column_origin_hint, sizing: { mode: "content", minWidth: 160 } },
      ],
      emptyState: { title: labels.holders_empty },
      footer: {
        template: labels.holders_footer,
        values: [{ key: "people", value: { source: "core", fieldKey: "totalRows" } }],
        align: "start",
      },
    },
    features: {
      filters: [{
        key: "ladder",
        type: "select",
        // Always a role: the first one the viewer may grant on is chosen when the page opens.
        required: true,
        label: labels.ladder_filter,
        // What a role is, on the select that picks it.
        description: labels.ladder_filter_hint,
        optionsProvider: {
          providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions,
          params: { grantable: true },
        },
      }],
      rowSelection: { mode: "single", preserveSelectedRowIdentities: false, emitFields: ["ladder"] },
      pagination: { enabled: false, pageSize: 100 },
      sorting: { mode: "none" },
      search: { enabled: false },
      tools: { mode: "self-contained", reset: false, reload: true },
      actions: {
        rowLayout: "compact",
        // Opens the grant dialog (its `openActionKey`); the grant itself is the Provider's `grant` action.
        toolbar: [{
          key: "add",
          label: labels.grant_action,
          icon: "plus",
          display: "icon",
          mode: "primary",
          execution: "signal",
        }],
        row: [revoke],
      },
    },
  };
}
