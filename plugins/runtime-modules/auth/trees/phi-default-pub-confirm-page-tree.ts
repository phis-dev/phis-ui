import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_SPACE } from "../../../../theme/antd-css-var-contract";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";
import {
  PHI_CMS_DEFAULT_SLOT_INDEX,
  PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX,
} from "../../../../constants/cms-layout-types";
import { PhiCmsPageType } from "../../../../constants/phi-cms";
import {
  buildPhiBasePageContentScaffold,
  PHI_BASE_PAGE_LAYOUT_NODE_ID,
} from "../../../../components/regions/presets/phi-base-page-layout";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiFormId } from "../../../../types/form-id";
import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS, type PhiControllerSignalAddress } from "../../../../types/signals";
import { createPhiAuthControllerAddress, PHI_AUTH_CONTROLLER_TYPE } from "../controller/address";
import { PHI_SURFACE_CARD } from "../../../../helpers/surface-presets";

/** The words of a Page that spends a link from a mail; preset text, translated as every Preset's is. */
export type PhiPubTokenFormPageText = {
  eyebrow: string;
  title: string;
  description: string;
  asideTitle: string;
  asideItems: readonly string[];
  footer: string;
  missingToken: string;
};

export async function buildPhiDefaultPubConfirmPageTree({
  page,
  presetKey,
}: {
  page: PhiCmsPageNode;
  presetKey: string;
}): Promise<PhiResolvedCmsPageTree> {
  return buildPhiPubTokenFormPageTree({
    page,
    presetKey,
    regionId: -210,
    formId: PHI_SHARED_FORM_IDS.confirm,
    openStatus: "pending",
    // A confirmed registration may name the page the visitor was headed for; the Controller sends them to sign in towards it.
    resultReceiver: createPhiAuthControllerAddress(),
    label: "pub confirmation",
    routeKeyPrefix: "pub-confirm",
    text: {
      eyebrow: "Confirm Email",
      title: "Activate your account",
      description: "Review your registration details and confirm your email address to activate access.",
      asideTitle: "What happens next",
      asideItems: [
        "Your email address is verified.",
        "Your customer account is activated.",
        "You can then sign in with your chosen password.",
      ],
      footer: "If the link is no longer valid, return to registration and request a new verification email.",
      missingToken: "No confirmation token was provided. Open the confirmation link from your email.",
    },
  });
}

/**
 * A Public Page that spends a link from a mail: what the link is about, read first by the Form's preview
 * phase, and the Form, shown only while the preview reports `openStatus`. The registration confirmation
 * and the group invitation are both this Page with their own Form and words.
 */
export async function buildPhiPubTokenFormPageTree({
  page,
  presetKey,
  regionId,
  formId,
  openStatus,
  resultReceiver,
  label,
  routeKeyPrefix,
  text,
  asideOnlyWhileOpen = false,
}: {
  page: PhiCmsPageNode;
  presetKey: string;
  regionId: number;
  formId: PhiFormId;
  openStatus: string;
  /** Whom the Form reports its result to, where something is to be done with it. */
  resultReceiver?: PhiControllerSignalAddress;
  label: string;
  routeKeyPrefix: string;
  text: PhiPubTokenFormPageText;
  /** The description and "what happens next" stand only while the preview reports `openStatus`, not beside a refusal. */
  asideOnlyWhileOpen?: boolean;
}): Promise<PhiResolvedCmsPageTree> {
  const SYNTHETIC_CONFIRM_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, ["layoutContent", "layoutForm", "layoutAside"]);
  const SYNTHETIC_CONFIRM_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, [
    "widgetDescription",
    "widgetConfirmPreview",
    "widgetConfirm",
    "widgetConfirmMissingToken",
    "widgetAside",
    "widgetFooter",
  ]);
  const previewAddress = createPhiSignalAddress(
    "cms",
    SYNTHETIC_CONFIRM_WIDGET_IDS.widgetConfirmPreview,
  );
  /*
   * The form appears once the preview says the link is still worth spending.
   *
   * Until then there is nothing to confirm -- an expired or spent link would otherwise show a button
   * that can only fail -- and the preview beside it says why in its own words.
   */
  const previewIsPending = {
    source: "widget",
    widgetAddress: previewAddress,
    valuePath: "status",
    operator: "equals",
    value: openStatus,
  } as const;
  const withoutToken = {
    source: "page",
    valuePath: "query.token",
    operator: "falsy",
  } as const;
  const withToken = {
    source: "page",
    valuePath: "query.token",
    operator: "truthy",
  } as const;
  const previewStateRoute = (routeKey: string, receiver: typeof previewAddress) => ({
    routeKey,
    capabilityId: "conditionStateChange",
    scope: "page" as const,
    channel: "condition",
    action: "change" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
    receiver,
  });
  const aside = {
    asideTitle: text.asideTitle,
    asideItems: text.asideItems.map((item) => ({ text: item })),
    asideList: { itemSurface: PHI_SURFACE_CARD },
  };
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: regionId });
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    // The Controller the Form reports to is stated here, as nothing else on this Page asks for it.
    ...(resultReceiver
      ? { controllerSettings: [{ type: PHI_AUTH_CONTROLLER_TYPE, instanceKey: "default", mountScope: "page" as const, config: {} }] }
      : {}),
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [
      // The base scaffold every module Page stands on; the Region carries the page's padding, the card its own.
      scaffold.layoutNode,
      nodes.layout({
        creationPreset: { layoutKind: "split", preset: "panel" },
        typeKey: "split-card",
        id: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutContent,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: `${label} page`,
        // The inset of the cards; a Split Card has none of its own.
        config: { padding: PHI_SPACE.base },
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutAside,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Left,
        sortOrder: 0,
        label: `${label} aside layout`,
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutForm,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Right,
        sortOrder: 0,
        label: `${label} form layout`,
      }),
    ],
    contentWidgets: [
      nodes.widget({
        typeKey: "description",
        id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetDescription,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutAside,
        slotIndex: 0,
        sortOrder: 0,
        label: `${label} description widget`,
        config: {
          textSource: PHI_TEXT_SOURCE_PRESET,
          eyebrow: text.eyebrow,
          title: text.title,
          // Where the next steps stand only for an open link, so does the sentence asking to take them.
          ...(asideOnlyWhileOpen ? {} : { description: text.description, ...aside, footer: text.footer }),
        },
      }),
      // A card that stands only for an open link is a Widget of its own, and the footer follows it.
      ...(asideOnlyWhileOpen
        ? [
            nodes.widget({
              typeKey: "description",
              id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetAside,
              parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutAside,
              slotIndex: 1,
              sortOrder: 1,
              label: `${label} next steps`,
              config: { textSource: PHI_TEXT_SOURCE_PRESET, description: text.description, ...aside, visibleWhen: previewIsPending },
            }),
            nodes.widget({
              typeKey: "description",
              id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetFooter,
              parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutAside,
              slotIndex: 2,
              sortOrder: 2,
              label: `${label} footer`,
              config: { textSource: PHI_TEXT_SOURCE_PRESET, footer: text.footer },
            }),
          ]
        : []),
      /*
       * What the link is about, read before anything is confirmed. It reports what it found, and the
       * form beside it appears or stays away on that word.
       */
      nodes.widget({
        typeKey: "form-preview",
        id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetConfirmPreview,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutForm,
        slotIndex: 0,
        label: `${label} preview`,
        config: {
          formId,
          tokenParam: "token",
          // Without a token there is nothing to preview, and the request already says whether there is one.
          visibleWhen: withToken,
          signalRoutes: {
            emits: [
              previewStateRoute(`${routeKeyPrefix}-preview-state`, createPhiSignalAddress("cms", SYNTHETIC_CONFIRM_WIDGET_IDS.widgetConfirm)),
              ...(asideOnlyWhileOpen
                ? [previewStateRoute(`${routeKeyPrefix}-preview-state-aside`, createPhiSignalAddress("cms", SYNTHETIC_CONFIRM_WIDGET_IDS.widgetAside))]
                : []),
            ],
          },
        },
      }),
      nodes.widget({
        typeKey: "form",
        id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetConfirm,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutForm,
        slotIndex: 1,
        label: `${label} widget`,
        config: {
          formId,
          submit: "inline",
          submitOnEnter: true,
          formConfig: { initialValuesFromQuery: { token: "token" } },
          visibleWhen: previewIsPending,
          ...(resultReceiver
            ? {
                signalRoutes: {
                  emits: [{
                    routeKey: `${routeKeyPrefix}-result`,
                    capabilityId: "submitSuccess",
                    scope: "area",
                    channel: "submit",
                    action: "activate",
                    valueType: "json",
                    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
                    receiver: resultReceiver,
                  }],
                },
              }
            : {}),
        },
      }),
      nodes.widget({
        typeKey: "simple-text",
        id: SYNTHETIC_CONFIRM_WIDGET_IDS.widgetConfirmMissingToken,
        parentLayoutNodeId: SYNTHETIC_CONFIRM_LAYOUT_IDS.layoutForm,
        slotIndex: 2,
        label: `${label} missing token`,
        config: {
          textSource: PHI_TEXT_SOURCE_PRESET,
          text: text.missingToken,
          tone: "secondary",
          visibleWhen: withoutToken,
        },
      }),
    ],
  };
}
