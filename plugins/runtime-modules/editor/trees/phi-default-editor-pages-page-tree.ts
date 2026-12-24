import { PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { createPhiPresetCmsInstanceId } from "../../../../types/cms-instance-id";
import {
  buildPhiBasePageContentScaffold,
  PHI_BASE_PAGE_LAYOUT_NODE_ID,
} from "../../../../components/regions/presets/phi-base-page-layout";
import {
  PHI_EDITOR_PAGE_TEXTS_WIDGET_TYPE_KEY,
  PHI_EDITOR_PAGES_PAGE_PRESET_KEY,
  PHI_EDITOR_RUNTIME_MODULE_ID,
} from "../ids";

const SYNTHETIC_EDITOR_PAGES_REGION_IDS = { regionContent: -565 } as const;

const PHI_EDITOR_PAGE_TEXTS_WIDGET_ID = createPhiPresetCmsInstanceId({
  domain: "page",
  ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
  presetKey: PHI_EDITOR_PAGES_PAGE_PRESET_KEY,
  nodeKey: "widgetPageTexts",
});

export async function buildPhiDefaultEditorPagesPageTree({
  page,
}: {
  page: PhiCmsPageNode;
  runtime: unknown;
}): Promise<PhiResolvedCmsPageTree> {
  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_EDITOR_PAGES_REGION_IDS.regionContent,
  });
  const nodes = createPhiCmsPresetNodes(page);
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    contentWidgets: [
      nodes.widget({
        id: PHI_EDITOR_PAGE_TEXTS_WIDGET_ID,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: PHI_EDITOR_PAGE_TEXTS_WIDGET_TYPE_KEY,
        slotIndex: PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS[1].slotIndex,
        sortOrder: 10,
        flags: PhiCmsFlags.NoTranslate,
        label: "page texts",
        config: {},
      }),
    ],
  };
}
