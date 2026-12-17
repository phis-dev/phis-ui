import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_SPACE } from "../../../../theme/antd-css-var-contract";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";
import { localizeAreaPath } from "../../../../helpers/locale";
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

const SYNTHETIC_REGISTER_REGION_IDS = {
  regionContent: -200,
} as const;

export async function buildPhiDefaultPubRegistrationPageTree({
  page,
  presetKey,
  runtime,
}: {
  page: PhiCmsPageNode;
  presetKey: string;
  runtime: {
    locale: { current: string };
  };
}): Promise<PhiResolvedCmsPageTree> {
  const SYNTHETIC_REGISTER_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, ["layoutContent", "layoutForm", "layoutAside"]);
  const SYNTHETIC_REGISTER_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey,
  }, ["widgetDescription", "widgetRegistration", "widgetRegistrationNotice"]);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGISTER_REGION_IDS.regionContent });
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
        id: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutContent,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: "pub registration page",
        // The inset of the cards; a Split Card has none of its own.
        config: { padding: PHI_SPACE.base },
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutAside,
        parentLayoutNodeId: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Left,
        sortOrder: 0,
        label: "pub registration aside layout",
      }),
      nodes.layout({
        typeKey: "flex-vertical",
        id: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutForm,
        parentLayoutNodeId: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutContent,
        slotIndex: PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Right,
        sortOrder: 0,
        label: "pub registration form layout",
      }),
    ],
    contentWidgets: [
      nodes.widget({
        typeKey: "description",
        id: SYNTHETIC_REGISTER_WIDGET_IDS.widgetDescription,
        parentLayoutNodeId: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutAside,
        slotIndex: 0,
        sortOrder: 0,
        label: "pub registration description widget",
        config: {
          textSource: PHI_TEXT_SOURCE_PRESET,
          eyebrow: "Register",
          title: "Create account",
          description: "Create your account to access your personalized workspace.",
          asideTitle: "Benefits",
          asideItems: [
            { text: "Manage orders and account details." },
            { text: "Confirm your email to activate access." },
            { text: "Receive optional updates and product news." },
          ],
          asideList: { itemSurface: PHI_SURFACE_CARD },
          footer: "Complete the form and confirm the link in your email to finish registration.",
        },
      }),
      nodes.widget({
        typeKey: "form",
        id: SYNTHETIC_REGISTER_WIDGET_IDS.widgetRegistration,
        parentLayoutNodeId: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutForm,
        slotIndex: 0,
        label: "pub registration widget",
        /*
         * No submit Widget beside it: the Form Widget carries the submit, in the column its inputs
         * stand in. Unnamed, so the Registration's own label set says what it says -- including the
         * word it changes to while an account is being created.
         */
        config: {
          formId: PHI_SHARED_FORM_IDS.registration,
          submit: "inline",
          submitOnEnter: true,
          formConfig: {
            // Where the visitor was headed before registering; Core hands it back when the link is confirmed.
            initialValuesFromQuery: { next: "next" },
            // Localized here, where the locale is known: the consent link is a path on this Site.
            termsHref: localizeAreaPath(runtime.locale.current, "public", "/terms-and-conditions"),
          },
        },
      }),
      /*
       * The small print stands beside the form, not in it: a form describes fields, and this is a
       * sentence about what happens next. A Widget in the next slot is what composition looks like.
       */
      nodes.widget({
        typeKey: "simple-text",
        id: SYNTHETIC_REGISTER_WIDGET_IDS.widgetRegistrationNotice,
        parentLayoutNodeId: SYNTHETIC_REGISTER_LAYOUT_IDS.layoutForm,
        slotIndex: 1,
        label: "pub registration notice",
        config: {
          textSource: PHI_TEXT_SOURCE_PRESET,
          text: "We only use your details to create and support your account.",
          tone: "secondary",
        },
      }),
    ],
  };
}
