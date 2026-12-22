import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../types/cms";
import type { PhiCmsInstanceId } from "../../../types/cms-instance-id";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "./phi-base-page-layout";

/**
 * The tree a viewer Core refuses is given: one sentence in place of everything, and nothing read.
 */
export function buildPhiRefusedPageTree({
  page,
  regionId,
  pageMeta,
  widgetId,
  label,
  text,
}: {
  page: PhiCmsPageNode;
  regionId: number;
  pageMeta: PhiResolvedCmsPageTree["pageMeta"];
  widgetId: PhiCmsInstanceId;
  label: string;
  text: string;
}): PhiResolvedCmsPageTree {
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId });
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    overlays: [],
    contentWidgets: [nodes.widget({
      id: widgetId,
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      typeKey: "simple-text",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      label,
      flags: PhiCmsFlags.NoTranslate,
      config: { text, tone: "secondary" },
    })],
  };
}
