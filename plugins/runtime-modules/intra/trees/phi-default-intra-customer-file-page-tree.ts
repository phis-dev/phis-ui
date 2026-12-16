import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { canPhiViewerAccess } from "../../../../types/access";
import {
  createPhiSignalAddress,
  createPhiSignalSubcontrolAddress,
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalReceiver,
  type PhiSignalValueSchema,
} from "../../../../types/signals";
import { PHI_THREAD_LIBRARY_DATA_PROVIDER_KEYS } from "../../../../constants/thread-library-provider-keys";
import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS, PHI_SITE_MEMBER_SEARCH_MIN_CHARS } from "../../../../constants/core-data-provider-keys";
import { PhisThreadKind } from "../../../../constants/threads";
import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { buildPhiThreadMessageFormConfig } from "../../../../components/forms/thread-message-language";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import { PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../../helpers/cms-dialog";
import {
  createPhiThreadsControllerAddress,
  PHI_THREADS_CONTROLLER_INSTANCE_KEY,
  PHI_THREADS_CONTROLLER_TYPE,
} from "../../../../constants/threads-controller-address";
import {
  PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS,
  PHI_CUSTOMER_FILE_RESOURCE_KEYS as RESOURCES,
  PHI_CUSTOMER_FILE_OWN_FILE_PARAM,
} from "../../../../constants/customer-file";
import {
  PHI_INTRA_CUSTOMER_FILE_PAGE_IDS,
  PHI_INTRA_ENTITLEMENT_PARAM_KEYS,
  PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS,
  PHI_INTRA_FORM_IDS,
} from "../ids";
import { PHI_INTRA_CUSTOMER_FILE_ACCESS, PHI_INTRA_ENTITLEMENTS_ACCESS } from "../customer-file-access";
import { PHI_INTRA_RUNTIME_MODULE_FORMS } from "../forms";
import { getPhiIntraCustomerFilePageLabels } from "./intra-customer-file-label-set";

/** The content region of the customer file Page. */
const SYNTHETIC_CUSTOMER_FILE_REGION_ID = -459;

/** The Entitlements Table's row action that opens the delivery dialog; the dialog and its Form answer to it. */
const DELIVERY_ACTION_KEY = "setDelivery";

/**
 * Staff's customer file on one member (phis-server `GET /api/site/members/{userId}/file`): who they are and
 * how to reach them, where they live, their file and the conversations they are in.
 *
 * A Page of the Internal Module, beside the product directory, built from what the conversations Page
 * already is and bound by Foundation names only (`constants/customer-file.ts`,
 * `constants/threads-controller-address.ts`): the Table and Collection Providers and the Conversations
 * Controller are the conversations Module's, which is active in the Internal Area by default and has to
 * be for this Page to read anything. Above everything stands the member select, Core's member picker
 * (the `site-members` options with Core's search, which matches names, e-mail addresses and telephone
 * numbers), because it is the input of everything below it; its value goes to the Conversations
 * Controller, so one choice fills the Page with one request: the Controller hands the member to the person
 * and the conversations Tables as filters and to the addresses tiles as binding params (Core's address
 * renderer, read-only), joins the Tables' read for the file's id and hands it to the file
 * panel, a conversation reader whose "Add note" opens Core's Reply Form
 * in a dialog of its own (every message of a file is internal). The conversations Table lists the person's
 * conversations, the file not among them, and choosing a row is the conversations Page's choreography
 * unchanged: the Controller makes the selection a thread, the conversation reader below reads it, and its
 * Reply opens the Reply dialog with the internal note offered.
 *
 * The Page is for the holders of `accounting` (`PHI_INTRA_CUSTOMER_FILE_ACCESS`), who read every
 * field, the addresses included. A viewer the Area admits without it is told so in the Page and nothing is
 * read for them; a Supporter's file is the Support Module's Page over the same route.
 *
 * For Admin and Accountant (`PHI_INTRA_ENTITLEMENTS_ACCESS`, Core's `billing` guard; never a
 * Maintainer) the Page ends with the member's Entitlements (`GET /api/site/accounting/entitlements?userId=`):
 * every entry of every source with its standing and how far each product it delivers is delivered, the
 * member handed to the Table by the Controller as to the others. "Set delivery" opens the delivery Form in a
 * dialog (`nodes.dialog`) on the row's entry, relayed to `POST .../entitlements/{entryId}/delivery`; on
 * success the dialog closes and the Table reads again.
 */
export async function buildPhiDefaultIntraCustomerFilePageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const { widgets: widgetIds, overlays: overlayIds, layouts: layoutIds } = PHI_INTRA_CUSTOMER_FILE_PAGE_IDS;
  const credentials = readPhiServerApiCredentials();
  const labelOptions = {
    apiBaseUrl: credentials.apiBaseUrl,
    internalToken: credentials.internalToken,
    locale: runtime.locale.current,
  };
  const labels = await getPhiIntraCustomerFilePageLabels(labelOptions);

  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_CUSTOMER_FILE_REGION_ID });
  const pageMeta = {
    title: { msgId: 0, source: "Customer file", value: labels.title },
    description: {
      msgId: 0,
      source: "One member of the site: how to reach them, where they are, their file and their conversations.",
      value: labels.description,
    },
  };
  if (!canPhiViewerAccess(runtime.viewer, PHI_INTRA_CUSTOMER_FILE_ACCESS)) {
    return {
      page: nodes.page({ pageType: PhiCmsPageType.Standard }),
      pageMeta,
      regions: [scaffold.region],
      layoutNodes: [scaffold.layoutNode],
      overlays: [],
      contentWidgets: [nodes.widget({
        id: widgetIds.widgetPerson,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "simple-text",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: labels.title,
        flags: PhiCmsFlags.NoTranslate,
        config: { text: labels.notStaff, tone: "secondary" },
      })],
    };
  }

  const controllerAddress = createPhiThreadsControllerAddress();
  const addressesAddress = createPhiSignalAddress("cms", widgetIds.widgetAddresses);
  const fileAddress = createPhiSignalAddress("cms", widgetIds.widgetFile);
  const personAddress = createPhiSignalAddress("cms", widgetIds.widgetPerson);
  const threadsAddress = createPhiSignalAddress("cms", widgetIds.widgetThreads);
  const conversationAddress = createPhiSignalAddress("cms", widgetIds.widgetConversation);
  const noteOverlayAddress = createPhiSignalAddress("cms", overlayIds.overlayNote);
  const noteFormAddress = createPhiSignalAddress("cms", widgetIds.widgetNoteForm);
  const replyOverlayAddress = createPhiSignalAddress("cms", overlayIds.overlayReply);
  const replyFormAddress = createPhiSignalAddress("cms", widgetIds.widgetReplyForm);
  const entitlementsAddress = createPhiSignalAddress("cms", widgetIds.widgetEntitlements);
  const deliveryOverlayAddress = createPhiSignalAddress("cms", overlayIds.overlayDelivery);
  const deliveryFormAddress = createPhiSignalAddress("cms", widgetIds.widgetDeliveryForm);
  const deliverySubmitAddress = createPhiSignalSubcontrolAddress("cms", widgetIds.widgetDeliveryCommands, "submit");
  // Admin and Accountant only: Core's entitlements route refuses a Maintainer.
  const showEntitlements = canPhiViewerAccess(runtime.viewer, PHI_INTRA_ENTITLEMENTS_ACCESS);
  const route = (routeKey: string, capabilityId: string, channel: string, action: "change" | "activate" | "reload" | "close", receiver: PhiSignalReceiver, valueType: "json" | "string" | "none" = "none", valueSchema?: PhiSignalValueSchema) => ({
    routeKey,
    capabilityId,
    scope: "page" as const,
    channel,
    action,
    valueType,
    ...(valueSchema ? { valueSchema } : {}),
    receiver,
  });
  const memberFilters = (routeKey: string, receiver: PhiSignalReceiver) =>
    route(routeKey, "filtersChange", "filters", "change", receiver, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableFilters);
  const tableAction = (routeKey: string, capabilityId: string, receiver: PhiSignalReceiver) =>
    route(routeKey, capabilityId, "action", "activate", receiver, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableAction);
  const threadRoute = (routeKey: string, capabilityId: string, action: "change" | "reload", receiver: PhiSignalReceiver) =>
    route(routeKey, capabilityId, "thread", action, receiver, "json", PHI_SIGNAL_VALUE_SCHEMAS.threadSelection);
  const prefix = "intra-customer-file";
  // What each Table says where its rows would be when the reader chooses themselves (Core refuses that file).
  const ownFile = { [PHI_CUSTOMER_FILE_OWN_FILE_PARAM]: labels.ownFile };

  /*
   * Core's Reply Form in a dialog, once for a note in the file and once for a reply in the conversation:
   * each opens on its own reader's Reply and reads its thread from the row that Reply named. Every message
   * of a file is internal (Core), so the note offers no audience; the reply offers the internal note.
   */
  const writeDialog = (kind: "note" | "reply") => {
    const note = kind === "note";
    const overlayAddress = note ? noteOverlayAddress : replyOverlayAddress;
    const formAddress = note ? noteFormAddress : replyFormAddress;
    const title = note ? labels.note.title : labels.reply.title;
    const dialog = nodes.dialog({
      id: note ? overlayIds.overlayNote : overlayIds.overlayReply,
      bodyLayoutNodeId: note ? layoutIds.layoutNote : layoutIds.layoutReply,
      sortOrder: note ? 0 : 1,
      label: `${prefix}-${kind}-modal`,
      config: {
        title,
        size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN },
        mountPolicy: "remount",
        closeMode: "immediate",
        openActionKey: "reply",
        signalRoutes: {
          listens: [
            // Spelled out rather than through `tableAction`, so the schema stands beside `openActionKey`
            // where `validate-overlay-open-action-keys` reads the pair.
            {
              routeKey: `${prefix}-${kind}-open`,
              capabilityId: "open",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: overlayAddress,
            },
            route(`${prefix}-${kind}-close`, "close", "dialog", "close", overlayAddress),
          ],
        },
      },
      commands: {
        footerLayoutNodeId: note ? layoutIds.layoutNoteFooter : layoutIds.layoutReplyFooter,
        widgetId: note ? widgetIds.widgetNoteCommands : widgetIds.widgetReplyCommands,
        label: title,
        flags: PhiCmsFlags.NoTranslate,
        config: {
          key: `${prefix}-${kind}-commands`,
          buttons: [
            { key: "cancel", emits: [{ capabilityId: "close", value: null }], action: "cancel", icon: "close" },
            {
              key: "submit",
              emits: [{ capabilityId: "submit", value: null }],
              label: note ? labels.note.save : labels.reply.send,
              variant: "primary",
              icon: note ? "save" : "antd:send-outlined",
            },
          ],
          signalRoutes: {
            emits: [
              route(`${prefix}-${kind}-cancel`, "close", "dialog", "close", overlayAddress),
              route(`${prefix}-${kind}-commands-submit`, "submit", "submit", "activate", formAddress),
            ],
          },
        },
      },
    });
    const form = nodes.widget({
      id: formAddress === noteFormAddress ? widgetIds.widgetNoteForm : widgetIds.widgetReplyForm,
      parentLayoutNodeId: note ? layoutIds.layoutNote : layoutIds.layoutReply,
      typeKey: "form",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      label: title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        formId: PHI_SHARED_FORM_IDS.threadReply,
        /*
         * A reply may be an internal note; in the file every message is one (Core), so there is nothing to
         * choose. Both declare what they are written in, opened on the writer's own language.
         */
        formConfig: buildPhiThreadMessageFormConfig(runtime, note ? {} : { internalAllowed: true }),
        execution: { mode: "handler" },
        source: { providerKey: PHI_THREAD_LIBRARY_DATA_PROVIDER_KEYS.table, resourceKey: "inbox" },
        openActionKey: "reply",
        feedback: { mode: "message" },
        signalRoutes: {
          emits: [
            route(`${prefix}-${kind}-success`, "submitSuccess", "submit", "activate", controllerAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.formResult),
            route(`${prefix}-${kind}-success-close`, "submitSuccess", "dialog", "close", overlayAddress),
          ],
          listens: [
            route(`${prefix}-${kind}-submit`, "submit", "submit", "activate", formAddress),
            tableAction(`${prefix}-${kind}-record-open`, "recordOpen", formAddress),
          ],
        },
      },
    });
    return { dialog, form };
  };
  const noteDialog = writeDialog("note");
  const replyDialog = writeDialog("reply");

  /*
   * A conversation reader: the file's, which the Controller hands the member's file, and the listing's,
   * which it hands the chosen conversation. Each Reply opens its own dialog and reads its own Form, and
   * reaches the Controller too, which then knows where the message landed.
   */
  const reader = (kind: "file" | "conversation") => {
    const file = kind === "file";
    const address = file ? fileAddress : conversationAddress;
    const overlayAddress = file ? noteOverlayAddress : replyOverlayAddress;
    const formAddress = file ? noteFormAddress : replyFormAddress;
    return {
      reply: true,
      ...(file ? { title: labels.file.title, replyLabel: labels.file.add, emptyDescription: labels.file.empty } : { emptyDescription: labels.conversation.empty }),
      signalRoutes: {
        emits: [
          ...(file ? [] : [
            // A conversation opened from `?thread=` reaches the Controller, which knows it is open.
            route(`${prefix}-conversation-opened`, "opened", "opened", "change", controllerAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.threadSelection),
          ]),
          tableAction(`${prefix}-${kind}-reply`, "reply", overlayAddress),
          tableAction(`${prefix}-${kind}-reply-record`, "reply", formAddress),
          tableAction(`${prefix}-${kind}-reply-controller`, "reply", controllerAddress),
        ],
        listens: [
          threadRoute(`${prefix}-${kind}-select`, "select", "change", address),
          threadRoute(`${prefix}-${kind}-reload`, "reload", "reload", address),
        ],
      },
    };
  };

  /*
   * The member's entitlements, last on the Page: each entry's product, source and reference, its standing
   * and until when it counts, its subscription and quantity, and how far each product it delivers is
   * delivered. The member arrives from the Controller as the `userId` filter, as for the other Tables.
   */
  const buildEntitlementsTable = () => nodes.widget({
    id: widgetIds.widgetEntitlements,
    parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
    typeKey: "table",
    slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 6,
    sortOrder: 6,
    // The Module's Label Set, translated already.
    flags: PhiCmsFlags.NoTranslate,
    label: labels.entitlements.label,
    config: {
      source: {
        providerKey: PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
        resourceKey: PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS.entitlements,
        params: {
          [PHI_INTRA_ENTITLEMENT_PARAM_KEYS.deliveryStateTexts]: labels.entitlements.deliveryStates,
          [PHI_INTRA_ENTITLEMENT_PARAM_KEYS.deliveryText]: labels.entitlements.deliveryText,
          [PHI_INTRA_ENTITLEMENT_PARAM_KEYS.notReportedText]: labels.entitlements.notReported,
        },
      },
      presentation: {
        title: labels.entitlements.title,
        controlSize: "small",
        layout: { mode: "auto", overflowX: "auto" },
        columns: [
          {
            key: "product",
            fieldKey: "productTitle",
            title: labels.entitlements.columns.product,
            secondary: { fieldKey: "reference" },
            sizing: { mode: "fill", minWidth: 200 },
          },
          { key: "source", fieldKey: "source", title: labels.entitlements.columns.source, valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" } },
          {
            key: "standing",
            fieldKey: "standing",
            title: labels.entitlements.columns.standing,
            renderer: "badge",
            valueMap: labels.entitlements.standings,
            tagColorMap: { valid: "success", "not-started": "processing", ended: "default", revoked: "error", suspended: "warning", "product-locked": "warning" },
            sizing: { mode: "content" },
          },
          { key: "until", fieldKey: "until", title: labels.entitlements.columns.until, renderer: "datetime", sizing: { mode: "content" } },
          {
            key: "subscription",
            fieldKey: "subscriptionStatus",
            title: labels.entitlements.columns.subscription,
            secondary: { fieldKey: "subscriptionId" },
            sizing: { mode: "content" },
          },
          { key: "quantity", fieldKey: "quantity", title: labels.entitlements.columns.quantity, align: "right", sizing: { mode: "content" } },
          { key: "deliveries", fieldKey: "deliveries", title: labels.entitlements.columns.delivery, renderer: "tags", sizing: { mode: "content", minWidth: 160 } },
          { key: "createdAt", fieldKey: "createdAt", title: labels.entitlements.columns.created, renderer: "datetime", sizing: { mode: "content" } },
        ],
        emptyState: { title: labels.entitlements.empty, description: labels.entitlements.emptyHint },
        footer: {
          template: labels.entitlements.footer,
          values: [{ key: "rows", value: { source: "core", fieldKey: "pageRows" } }],
          // Nothing on the page: the empty state says it.
          variants: [{ when: { value: { source: "core", fieldKey: "pageRows" }, operator: "falsy" }, template: "" }],
          align: "start",
        },
      },
      features: {
        pagination: { enabled: true, pageSize: 25 },
        sorting: { mode: "none" },
        search: { enabled: false },
        tools: { mode: "self-contained", reset: false, reload: true },
        actions: {
          row: [{
            key: DELIVERY_ACTION_KEY,
            label: labels.delivery.action,
            icon: "edit",
            display: "icon",
            execution: "signal",
          }],
        },
      },
      signalRoutes: {
        // One announcement, two listeners: the dialog and its Form decide by the action's key.
        emits: [
          tableAction(`${prefix}-entitlements-delivery-open`, "actionActivate", deliveryOverlayAddress),
          tableAction(`${prefix}-entitlements-delivery-record`, "actionActivate", deliveryFormAddress),
        ],
        listens: [
          memberFilters(`${prefix}-entitlements-member`, entitlementsAddress),
          route(`${prefix}-entitlements-reload`, "reload", "reload", "activate", entitlementsAddress),
        ],
      },
    },
  });

  /*
   * The delivery Form in a dialog, opened by the Entitlements Table's "Set delivery" on one entry: the Form
   * reads the entry's `delivery` record as the dialog opens, and on success the dialog closes and the Table
   * reads again.
   */
  const buildDeliveryDialog = () => {
    const form = PHI_INTRA_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === PHI_INTRA_FORM_IDS.entitlementDelivery)!;
    const dialog = nodes.dialog({
      id: overlayIds.overlayDelivery,
      bodyLayoutNodeId: layoutIds.layoutDelivery,
      sortOrder: 2,
      label: labels.delivery.title,
      body: { label: labels.delivery.title, form },
      config: {
        title: labels.delivery.title,
        // Every opening reads the entry anew.
        mountPolicy: "remount",
        // Nothing is mounted to answer a close request; while the Form saves, the dialog is busy and stays.
        closeMode: "immediate",
        openActionKey: DELIVERY_ACTION_KEY,
        signalRoutes: {
          listens: [
            {
              routeKey: `${prefix}-delivery-open`,
              capabilityId: "open",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: deliveryOverlayAddress,
            },
            route(`${prefix}-delivery-close`, "close", "dialog", "close", deliveryOverlayAddress),
            { routeKey: `${prefix}-delivery-busy`, capabilityId: "busy", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: deliveryOverlayAddress },
          ],
        },
      },
      commands: {
        footerLayoutNodeId: layoutIds.layoutDeliveryFooter,
        widgetId: widgetIds.widgetDeliveryCommands,
        label: labels.delivery.title,
        flags: PhiCmsFlags.NoTranslate,
        config: {
          key: `${prefix}-delivery-commands`,
          buttons: [
            { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: labels.delivery.cancel, icon: "close" },
            { key: "submit", emits: [{ capabilityId: "submit", value: null }], label: labels.delivery.save, variant: "primary", icon: "save" },
          ],
          signalRoutes: {
            emits: [
              route(`${prefix}-delivery-cancel`, "close", "dialog", "close", deliveryOverlayAddress),
              route(`${prefix}-delivery-commands-submit`, "submit", "submit", "activate", deliveryFormAddress),
            ],
            listens: [
              { routeKey: `${prefix}-delivery-submit-loading`, capabilityId: "loading", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: deliverySubmitAddress },
            ],
          },
        },
      },
    });
    const formWidget = nodes.widget({
      id: widgetIds.widgetDeliveryForm,
      parentLayoutNodeId: layoutIds.layoutDelivery,
      typeKey: "form",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label: labels.delivery.title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        formId: PHI_INTRA_FORM_IDS.entitlementDelivery,
        formConfig: {},
        // The Footer presses the Form; a second button in the Body would be a second way to do the same.
        submit: "external",
        feedback: { mode: "message", successText: labels.delivery.done },
        execution: { mode: "handler" },
        source: { providerKey: PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY, resourceKey: PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS.delivery },
        openActionKey: DELIVERY_ACTION_KEY,
        signalRoutes: {
          emits: [
            route(`${prefix}-delivery-success-close`, "submitSuccess", "dialog", "close", deliveryOverlayAddress),
            // The Table's reload listener takes no value, and a listener matches on the value type too.
            route(`${prefix}-delivery-success-reload`, "submitSuccess", "reload", "activate", entitlementsAddress),
            { routeKey: `${prefix}-delivery-busy-emit`, capabilityId: "submitting", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: deliveryOverlayAddress },
            { routeKey: `${prefix}-delivery-submit-loading-emit`, capabilityId: "submitting", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: deliverySubmitAddress },
          ],
          listens: [
            route(`${prefix}-delivery-submit`, "submit", "submit", "activate", deliveryFormAddress),
            tableAction(`${prefix}-delivery-record-open`, "recordOpen", deliveryFormAddress),
          ],
        },
      },
    });
    return { dialog, form: formWidget };
  };
  const deliveryDialog = showEntitlements ? buildDeliveryDialog() : null;

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    /*
     * The Conversations Controller, configured as on the conversations Page -- the chosen conversation to
     * its reader, the listing read again after a reply -- and with this Page's part: the member's file to
     * the file panel when the member select chooses one, read again after a note, and the member to
     * the Tables and the addresses.
     */
    controllerSettings: [{
      type: PHI_THREADS_CONTROLLER_TYPE,
      instanceKey: PHI_THREADS_CONTROLLER_INSTANCE_KEY,
      mountScope: "page",
      config: {
        signalRoutes: {
          emits: [
            threadRoute(`${prefix}-controller-thread`, "threadChange", "change", conversationAddress),
            threadRoute(`${prefix}-controller-thread-reload`, "threadReload", "reload", conversationAddress),
            threadRoute(`${prefix}-controller-file`, "fileThreadChange", "change", fileAddress),
            threadRoute(`${prefix}-controller-file-reload`, "fileThreadReload", "reload", fileAddress),
            route(`${prefix}-controller-reload-threads`, "reload", "reload", "activate", threadsAddress),
            // The member chosen, as the Tables' filters and as the addresses tiles' binding params.
            route(`${prefix}-controller-person`, "memberFiltersChange", "filters", "change", personAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableFilters),
            route(`${prefix}-controller-threads`, "memberFiltersChange", "filters", "change", threadsAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableFilters),
            ...(showEntitlements
              ? [route(`${prefix}-controller-entitlements`, "memberFiltersChange", "filters", "change", entitlementsAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableFilters)]
              : []),
            route(`${prefix}-controller-addresses`, "memberParamsChange", "bindingParams", "change", addressesAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableBindingParams),
          ],
        },
      },
    }],
    overlays: [noteDialog.dialog.overlay, replyDialog.dialog.overlay, ...(deliveryDialog ? [deliveryDialog.dialog.overlay] : [])],
    regions: [scaffold.region],
    layoutNodes: [
      scaffold.layoutNode,
      // The member select's row, first on the Page: it is the input of everything below it.
      nodes.layout({
        id: layoutIds.layoutMember,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        creationPreset: { layoutKind: "flex", preset: "panel" },
        typeKey: "flex",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: `${prefix} member row`,
        // Flush with the Tables below: the Region holds the Page's inset.
        config: { padding: 0, paddingLeft: 0, paddingRight: 0 },
      }),
      ...noteDialog.dialog.layouts,
      ...replyDialog.dialog.layouts,
      ...(deliveryDialog ? deliveryDialog.dialog.layouts : []),
    ],
    contentWidgets: [
      /*
       * Core's member picker as a select of its own, labelled in front, searched on the server. It may be
       * cleared, so it starts with nobody chosen; its value, the user id as text (`""` once cleared), goes
       * to the Controller, which hands it to everything below.
       */
      nodes.widget({
        id: widgetIds.widgetMember,
        parentLayoutNodeId: layoutIds.layoutMember,
        typeKey: "select-box",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.person.picker,
        config: {
          key: `${prefix}-member`,
          label: labels.person.picker,
          description: labels.person.pickerHint,
          allowClear: true,
          /*
           * A search wants room to type in, about half the row, label included. In pixels: the Flex slot
           * is as wide as what it holds, so a share of it would be a share of the select itself.
           */
          size: { width: { compact: 300, medium: 377, wide: 466 } },
          optionsProvider: {
            providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.siteMembers,
            loadMode: "server",
            search: { enabled: true, minChars: PHI_SITE_MEMBER_SEARCH_MIN_CHARS },
          },
          signalRoutes: {
            emits: [
              route(`${prefix}-member-to-controller`, "change", "member", "change", controllerAddress, "string"),
            ],
          },
        },
      }),
      nodes.widget({
        id: widgetIds.widgetPerson,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 1,
        sortOrder: 1,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.person.label,
        config: {
          source: { providerKey: PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.table, resourceKey: RESOURCES.person, params: ownFile },
          presentation: {
            title: labels.person.title,
            controlSize: "small",
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "displayName", fieldKey: "displayName", title: labels.person.columns.displayName, sizing: { mode: "content", minWidth: 120 } },
              { key: "fullName", fieldKey: "fullName", title: labels.person.columns.name, sizing: { mode: "content", minWidth: 120 } },
              { key: "customerNumber", fieldKey: "customerNumber", title: labels.person.columns.customerNumber, sizing: { mode: "content", minWidth: 120 } },
              { key: "companyName", fieldKey: "companyName", title: labels.person.columns.company, sizing: { mode: "content", minWidth: 120 } },
              { key: "email", fieldKey: "email", title: labels.person.columns.email, renderer: "email", sizing: { mode: "fill", minWidth: 200 } },
              { key: "phone", fieldKey: "phone", title: labels.person.columns.phone, sizing: { mode: "content", minWidth: 120 } },
              { key: "mobile", fieldKey: "mobile", title: labels.person.columns.mobile, sizing: { mode: "content", minWidth: 120 } },
            ],
            emptyState: { title: labels.person.empty },
            footer: {
              template: labels.person.footer,
              values: [{ key: "member", value: { source: "provider", fieldKey: "userId" } }],
              // Nobody chosen: nothing to say under the Table.
              variants: [{ when: { value: { source: "provider", fieldKey: "userId" }, operator: "falsy" }, template: "" }],
              align: "start",
            },
            // One row, the member chosen.
            loadingRows: 1,
          },
          features: {
            // The first page at the conversations Table's size, so the two read the member with one request.
            pagination: { enabled: false, pageSize: 25 },
            sorting: { mode: "none" },
            search: { enabled: false },
            tools: { mode: "self-contained", reset: false, reload: true },
          },
          signalRoutes: {
            // The member chosen, from the Controller, as the `userId` filter the Provider reads.
            listens: [memberFilters(`${prefix}-person-member`, personAddress)],
          },
        },
      }),
      /*
       * The member's addresses as Core's address tiles, read-only: the resource declares no action. The
       * member arrives from the Controller as the binding param `userId`, and the read is the one the
       * Tables and the Controller make for the choice, joined.
       */
      nodes.widget({
        id: widgetIds.widgetAddresses,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "collection-view",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 2,
        sortOrder: 2,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.addresses.label,
        config: {
          source: { providerKey: PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.addresses, resourceKey: RESOURCES.addresses, params: ownFile },
          presentation: {
            title: labels.addresses.title,
            mode: "grid",
            controlSize: "small",
            emptyDescription: labels.addresses.empty,
            labels: { purposes: labels.addresses.purposes },
          },
          features: {
            tools: { mode: "self-contained", reset: false, reload: false },
            pagination: { enabled: false },
          },
          signalRoutes: {
            listens: [
              route(`${prefix}-addresses-member`, "bindingParamsChange", "bindingParams", "change", addressesAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableBindingParams),
            ],
          },
        },
      }),
      // The member's file: its entries, internal notes and what Add-ons wrote with their links, and "Add note".
      nodes.widget({
        id: widgetIds.widgetFile,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "thread-conversation",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 3,
        sortOrder: 3,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.file.label,
        config: reader("file"),
      }),
      nodes.widget({
        id: widgetIds.widgetThreads,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 4,
        sortOrder: 4,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.threads.label,
        config: {
          source: { providerKey: PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.table, resourceKey: RESOURCES.threads, params: ownFile },
          presentation: {
            title: labels.threads.title,
            controlSize: "small",
            // Fixed, as on the conversations Page: the subject is the one column worth cutting short.
            layout: { mode: "fixed", overflowX: "auto" },
            columns: [
              { key: "subject", fieldKey: "subject", title: labels.threads.columns.subject, ellipsis: true, sizing: { mode: "fill", minWidth: 200 } },
              {
                key: "kind",
                fieldKey: "kind",
                title: labels.threads.columns.kind,
                sizing: { mode: "fixed", width: 140 },
                valueMap: {
                  [String(PhisThreadKind.Direct)]: labels.threads.kinds.direct,
                  [String(PhisThreadKind.Group)]: labels.threads.kinds.group,
                  [String(PhisThreadKind.CrossGroup)]: labels.threads.kinds.crossGroup,
                  [String(PhisThreadKind.Support)]: labels.threads.kinds.support,
                },
              },
              {
                key: "state",
                fieldKey: "state",
                title: labels.threads.columns.state,
                renderer: "badge",
                sizing: { mode: "fixed", width: 120 },
                valueMap: labels.threads.states,
                tagColorMap: { unread: "processing", open: "default", archived: "default", locked: "warning" },
              },
              { key: "latestMessageAt", fieldKey: "latestMessageAt", title: labels.threads.columns.activity, renderer: "datetime", sizing: { mode: "fixed", width: 180 } },
            ],
            emptyState: { title: labels.threads.empty, description: labels.threads.emptyHint },
            footer: {
              template: labels.threads.footer,
              values: [
                { key: "threads", value: { source: "core", fieldKey: "pageRows" } },
                { key: "page", value: { source: "core", fieldKey: "page" } },
              ],
              // Nothing on the page: the empty state says it.
              variants: [{ when: { value: { source: "core", fieldKey: "pageRows" }, operator: "falsy" }, template: "" }],
              align: "start",
            },
          },
          features: {
            // Choosing one opens it below, as on the conversations Page.
            rowSelection: { mode: "single", preserveSelectedRowIdentities: true },
            pagination: { enabled: true, pageSize: 25 },
            sorting: { mode: "none" },
            search: { enabled: false },
            tools: { mode: "self-contained", reset: false, reload: true },
          },
          signalRoutes: {
            emits: [
              route(`${prefix}-threads-selection`, "selectionChange", "selection", "change", controllerAddress, "json", PHI_SIGNAL_VALUE_SCHEMAS.tableSelection),
              // Asking for the condition state is what mounts the Controller, which is kept on demand.
              route(`${prefix}-threads-condition`, "conditionStateRequest", "condition", "reload", controllerAddress),
            ],
            listens: [
              memberFilters(`${prefix}-threads-member`, threadsAddress),
              route(`${prefix}-threads-reload`, "reload", "reload", "activate", threadsAddress),
            ],
          },
        },
      }),
      nodes.widget({
        id: widgetIds.widgetConversation,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "thread-conversation",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 5,
        sortOrder: 5,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.conversation.label,
        config: reader("conversation"),
      }),
      ...(showEntitlements ? [buildEntitlementsTable()] : []),
      noteDialog.form,
      replyDialog.form,
      ...noteDialog.dialog.widgets,
      ...replyDialog.dialog.widgets,
      ...(deliveryDialog ? [deliveryDialog.form, ...deliveryDialog.dialog.widgets] : []),
    ],
  };
}
