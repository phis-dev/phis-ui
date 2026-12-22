import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { PHI_VIEWER_ACCESS_SITE_ADMIN, canPhiViewerAccess } from "../../../../types/access";
import { PhiGroupMembershipFlags } from "../../../../constants/site-groups";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import {
  createPhiUserManagementControllerAddress,
  PHI_USER_MANAGEMENT_CONTROLLER_INSTANCE_KEY,
  PHI_USER_MANAGEMENT_CONTROLLER_TYPE,
} from "../controller/address";
import { PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_IDS } from "../addresses";
import { PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_DESCRIPTOR, PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID } from "../forms-grant";
import { getPhiUserManagementGrantLabels } from "./grants-label-set";
import { buildPhiGrantSourceParams, buildPhiLadderHoldersTable, buildPhiUserAccessTable } from "./grants-tables";

const SYNTHETIC_STAFF_ACCESS_REGION_IDS = {
  regionContent: -433,
} as const;

/**
 * Whether the viewer hands out levels somewhere: the Admin, or Manager of a role (`levelClaims`, the
 * effective level, Teams' included). Everybody else is shown their own roles only.
 */
function managesAnyRole(runtime: PhiBlockRuntime) {
  return canPhiViewerAccess(runtime.viewer, PHI_VIEWER_ACCESS_SITE_ADMIN)
    || (runtime.viewer.levelClaims ?? []).some((claim) => claim.level >= PhiGroupMembershipFlags.Manager);
}

/** The own-roles view of the Staff access page: one read-only Table of the viewer's own roles. */
function buildOwnRolesPageTree({
  page,
  runtime,
  grants,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
  grants: Awaited<ReturnType<typeof getPhiUserManagementGrantLabels>>;
}): PhiResolvedCmsPageTree {
  const { labels } = grants;
  const ids = PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_IDS;
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_STAFF_ACCESS_REGION_IDS.regionContent });
  const table = buildPhiUserAccessTable({
    grants, locale: runtime.locale.current, ladderColumn: true, emptyText: labels.own_empty, own: true,
  });
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Access", value: labels.page_title },
      description: {
        msgId: 0,
        source: "Your roles on this Site. A Manager of a role changes them.",
        value: labels.own_description,
      },
    },
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    contentWidgets: [
      nodes.widget({
        id: ids.widgets.widgetAccess,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        flags: PhiCmsFlags.NoTranslate,
        label: labels.own_title,
        config: {
          ...table,
          presentation: { ...table.presentation, title: labels.own_title, description: labels.own_description },
        },
      }),
    ],
  };
}

/**
 * Where an Add-on's Manager hands out its levels and duties (0.12, K9), in the Internal Area where Add-on
 * staff work. One Page for every Add-on rather than one per Add-on: the Add-on is chosen in the holders
 * Table's filter, which offers only those the viewer may grant on (`GET /api/site/grants`,
 * `grantableLevelMax`) -- the Admin every one, a Manager their own. Somebody who manages none finds an
 * empty choice and nothing to change; Core refuses every write of theirs anyway.
 *
 * Somebody who is neither Admin nor Manager of any role gets the own-roles view instead (`ownRoles`): a
 * read-only Table of what they hold, with where it comes from and why a level does not count. The entry
 * stays in the menu for every Staff account; Core's own-standing read needs no Manager.
 *
 * Above, everybody on the chosen Add-on; `+` grants a person a level and duties (the grant Form, whose
 * people are the staff Core offers that Manager). Selecting a person shows their own grant below, where
 * the level and each duty are changed in the cell they are read in.
 */
export async function buildPhiDefaultIntraAccessPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const grants = await getPhiUserManagementGrantLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const { labels } = grants;
  if (!managesAnyRole(runtime)) return buildOwnRolesPageTree({ page, runtime, grants });
  const locale = runtime.locale.current;
  const ids = PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_IDS;
  const controllerAddress = createPhiUserManagementControllerAddress();
  const holdersAddress = createPhiSignalAddress("cms", ids.widgets.widgetHolders);
  const accessAddress = createPhiSignalAddress("cms", ids.widgets.widgetAccess);
  const formAddress = createPhiSignalAddress("cms", ids.widgets.widgetGrantForm);
  const overlayAddress = createPhiSignalAddress("cms", ids.overlays.overlayGrant);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_STAFF_ACCESS_REGION_IDS.regionContent });

  const grantDialog = nodes.dialog({
    id: ids.overlays.overlayGrant,
    bodyLayoutNodeId: ids.layouts.layoutGrant,
    sortOrder: 0,
    label: "intra-access-grant-modal",
    body: { form: { descriptor: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_DESCRIPTOR } },
    config: {
      title: labels.grant_title,
      // Opened afresh each time, so a dialog cancelled half filled starts empty again.
      mountPolicy: "remount",
      closeMode: "immediate",
      openActionKey: "add",
      signalRoutes: {
        listens: [{
          routeKey: "intra-access-grant-open",
          capabilityId: "open",
          scope: "page",
          channel: "action",
          action: "activate",
          valueType: "json",
          valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
          receiver: overlayAddress,
        }, {
          routeKey: "intra-access-grant-close",
          capabilityId: "close",
          scope: "page",
          channel: "dialog",
          action: "close",
          valueType: "none",
          receiver: overlayAddress,
        }],
      },
    },
    commands: {
      footerLayoutNodeId: ids.layouts.layoutGrantFooter,
      widgetId: ids.widgets.widgetGrantCommands,
      label: labels.grant_submit,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: "intra-access-grant-commands",
        textSource: PHI_TEXT_SOURCE_PRESET,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: labels.grant_cancel, icon: "close" },
          { key: "save", emits: [{ capabilityId: "submit", value: null }], label: labels.grant_submit, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [{
            routeKey: "intra-access-grant-cancel",
            capabilityId: "close",
            scope: "page",
            channel: "dialog",
            action: "close",
            valueType: "none",
            receiver: overlayAddress,
          }, {
            routeKey: "intra-access-grant-submit",
            capabilityId: "submit",
            scope: "page",
            channel: "submit",
            action: "activate",
            valueType: "none",
            receiver: formAddress,
          }],
        },
      },
    },
  });

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Access", value: labels.page_title },
      description: {
        msgId: 0,
        source: "Hand out the levels and duties of the roles you manage.",
        value: labels.page_description,
      },
    },
    /*
     * The Controller carries the selected person to the access Table and makes the grant the Form's
     * values ask for; the grants params are what it sends the grant with.
     */
    controllerSettings: [{
      type: PHI_USER_MANAGEMENT_CONTROLLER_TYPE,
      instanceKey: PHI_USER_MANAGEMENT_CONTROLLER_INSTANCE_KEY,
      mountScope: "page",
      config: {
        grants: { params: buildPhiGrantSourceParams(grants.words, locale), done: labels.grant_done },
        signalRoutes: {
          emits: [
            {
              routeKey: "intra-access-controller-access-filters",
              capabilityId: "accessFilters",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: accessAddress,
            },
            { routeKey: "intra-access-controller-holders-reload", capabilityId: "holdersReload", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: holdersAddress },
            { routeKey: "intra-access-controller-access-reload", capabilityId: "accessReload", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: accessAddress },
            { routeKey: "intra-access-controller-grant-close", capabilityId: "grantDialogClose", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          ],
        },
      },
    }],
    overlays: [grantDialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...grantDialog.layouts],
    contentWidgets: [
      nodes.widget({
        id: ids.widgets.widgetHolders,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.holders_title,
        config: {
          ...buildPhiLadderHoldersTable({ grants, locale }),
          signalRoutes: {
            emits: [{
              // The `+`: the grant dialog opens on it (`openActionKey`).
              routeKey: "intra-access-holders-action",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: overlayAddress,
            }, {
              routeKey: "intra-access-holders-selection",
              capabilityId: "selectionChange",
              scope: "page",
              channel: "selection",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableSelection,
              receiver: controllerAddress,
            }, {
              // A level taken back here changes what the person's Table below shows.
              routeKey: "intra-access-holders-mutation",
              capabilityId: "mutationChange",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: accessAddress,
            }],
            listens: [{
              routeKey: "intra-access-holders-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: holdersAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: ids.widgets.widgetAccess,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        // Its own slot: one slot holds one direct node, so the two Tables stack.
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 1,
        sortOrder: 1,
        flags: PhiCmsFlags.NoTranslate,
        label: labels.person_title,
        config: (() => {
          const table = buildPhiUserAccessTable({ grants, locale, ladderColumn: false, emptyText: labels.person_empty });
          return {
            ...table,
            presentation: { ...table.presentation, title: labels.person_title },
            signalRoutes: {
              // A level or duty changed here changes the holders list beside it.
              emits: [{
                routeKey: "intra-access-person-mutation",
                capabilityId: "mutationChange",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: holdersAddress,
              }],
              listens: [{
                routeKey: "intra-access-person-filter",
                capabilityId: "filtersChange",
                scope: "page",
                channel: "filters",
                action: "change",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
                receiver: accessAddress,
              }, {
                routeKey: "intra-access-person-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: accessAddress,
              }],
            },
          };
        })(),
      }),
      nodes.widget({
        id: ids.widgets.widgetGrantForm,
        parentLayoutNodeId: ids.layouts.layoutGrant,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        label: labels.grant_title,
        config: {
          formId: PHI_USER_MANAGEMENT_LADDER_GRANT_FORM_ID,
          formConfig: {},
          /*
           * Signal mode: Core takes the grant as numbers, which the Provider shapes; the Controller makes
           * it and closes the dialog once it took.
           */
          execution: { mode: "signal", phase: "submit" },
          signalRoutes: {
            emits: [{
              routeKey: "intra-access-grant-values",
              capabilityId: "submitValues",
              scope: "page",
              channel: "grantValues",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
              receiver: controllerAddress,
            }],
            listens: [{
              routeKey: "intra-access-grant-form-submit",
              capabilityId: "submit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: formAddress,
            }],
          },
        },
      }),
      ...grantDialog.widgets,
    ],
  };
}
