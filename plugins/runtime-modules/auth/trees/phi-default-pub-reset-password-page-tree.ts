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
import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { PHI_SURFACE_CARD } from "../../../../helpers/surface-presets";

const SYNTHETIC_RESET_PASSWORD_REGION_IDS = {
  regionContent: -270,
} as const;

export async function buildPhiDefaultPubResetPasswordPageTree({
  page,
  presetKey,
}: {
  page: PhiCmsPageNode;
  presetKey: string;
}): Promise<PhiResolvedCmsPageTree> {
  const SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, ["layoutContent", "layoutForm", "layoutAside"]);
  const SYNTHETIC_RESET_PASSWORD_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, [
    "widgetRequestDescription",
    "widgetDescription",
    "widgetResetPassword",
    "widgetResetPasswordConfirm",
  ]);
  /*
   * Which of the two stages this visit is: asking for a link, or spending one.
   *
   * The token in the address is the whole of the distinction, and it is settled before anything renders
   * -- so each stage is a placement with a condition on it rather than a branch inside a component that
   * would have to know about both.
   */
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
  const descriptionConfig = {
    textSource: PHI_TEXT_SOURCE_PRESET,
    eyebrow: "Reset password",
    asideTitle: "What happens next",
    asideItems: [
      { text: "Open the reset link from your email." },
      { text: "Choose a new password and confirm it." },
      { text: "Sign in again with your updated password." },
    ],
    asideList: { itemSurface: PHI_SURFACE_CARD },
    footer: "If the link expired, request a new reset email from the login page.",
  };
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_RESET_PASSWORD_REGION_IDS.regionContent });
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [
      // The base scaffold every module Page stands on; the Region carries the page's padding, the card its own.
      scaffold.layoutNode,
      nodes.layout({
        creationPreset: { layoutKind: "split", preset: "panel" },
        typeKey: "split-card",
        id: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutContent,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "pub reset password page",
        // The inset of the cards; a Split Card has none of its own.
        config: { padding: PHI_SPACE.base },
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutAside,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Left,
        sortOrder: 0,
        label: "pub reset password aside layout",
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutForm,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Right,
        sortOrder: 0,
        label: "pub reset password form layout",
      }),
    ],
    contentWidgets: [
      // One introduction per stage: the heading names what this visit is for.
      nodes.widget({
        typeKey: "description",
        id: SYNTHETIC_RESET_PASSWORD_WIDGET_IDS.widgetRequestDescription,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutAside,
        slotIndex: 0,
        sortOrder: 0,
        label: "pub reset password request description widget",
        config: {
          ...descriptionConfig,
          title: "Request a reset email",
          description: "Enter your email address to receive a reset link.",
          visibleWhen: withoutToken,
        },
      }),
      nodes.widget({
        typeKey: "description",
        id: SYNTHETIC_RESET_PASSWORD_WIDGET_IDS.widgetDescription,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutAside,
        slotIndex: 1,
        sortOrder: 0,
        label: "pub reset password description widget",
        config: {
          ...descriptionConfig,
          title: "Choose a new password",
          description: "Use the reset link from your email to choose a new secure password.",
          visibleWhen: withToken,
        },
      }),
      nodes.widget({
        typeKey: "form",
        id: SYNTHETIC_RESET_PASSWORD_WIDGET_IDS.widgetResetPassword,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutForm,
        slotIndex: 0,
        label: "pub reset password request widget",
        config: {
          formId: PHI_SHARED_FORM_IDS.resetPassword,
          submit: "inline",
          submitOnEnter: true,
          visibleWhen: withoutToken,
        },
      }),
      /*
       * The second stage submits the `confirm` phase of the reset, and the token it spends comes from
       * the address it was reached by -- the only place that token exists.
       */
      nodes.widget({
        typeKey: "form",
        id: SYNTHETIC_RESET_PASSWORD_WIDGET_IDS.widgetResetPasswordConfirm,
        parentLayoutNodeId: SYNTHETIC_RESET_PASSWORD_LAYOUT_IDS.layoutForm,
        slotIndex: 1,
        label: "pub reset password confirm widget",
        config: {
          formId: PHI_SHARED_FORM_IDS.resetPasswordConfirm,
          submit: "inline",
          submitOnEnter: true,
          execution: { mode: "handler", phase: "confirm" },
          formConfig: { initialValuesFromQuery: { token: "token" } },
          visibleWhen: withToken,
        },
      }),
    ],
  };
}
