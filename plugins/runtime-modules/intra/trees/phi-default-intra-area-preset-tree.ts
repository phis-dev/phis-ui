import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_INTRA_RUNTIME_MODULE_ID } from "../ids";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import {
  buildPhiAreaShellHeaderNodes,
  buildPhiAreaShellSiderLeftNodes,
  concatPhiAreaShellPresetNodes,
} from "../../../../components/regions/presets/phi-area-shell-preset-nodes";
import type { PhiResolvedCmsPageTree, PhiCmsPageNode } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";

/*
 * The staff shell, as Admin's: the header bar with the Page title as a caption, the Tour button and the
 * Account, and the sidebar on `intra:sidebar`, composed over the Site's shell in `../presets.ts`.
 * Ids of its own, so an Internal shell never shares a node with another Area's.
 */
const SYNTHETIC_INTRA_REGION_IDS = {
  regionHeaderTop: -175,
  regionSiderLeft: -185,
} as const;

const SYNTHETIC_INTRA_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "area",
  ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
  presetKey: "intra-area-preset",
}, [
  "layoutHeaderTop",
  "layoutHeaderTopActions",
  "layoutSiderLeft",
]);

const SYNTHETIC_INTRA_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "area",
  ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
  presetKey: "intra-area-preset",
}, [
  "widgetSiderLeftNav",
  "widgetHeaderTopAccount",
  "widgetHeaderTopPageTitle",
  "widgetHeaderTopTourButton",
]);

export async function buildPhiDefaultIntraAreaPresetTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const nodes = createPhiCmsPresetNodes(page);
  return {
    page: nodes.page(),
    overlays: [],
    ...concatPhiAreaShellPresetNodes(
      buildPhiAreaShellHeaderNodes({
        nodes,
        runtime,
        labelPrefix: "intra",
        ids: { ...SYNTHETIC_INTRA_REGION_IDS, ...SYNTHETIC_INTRA_LAYOUT_IDS, ...SYNTHETIC_INTRA_WIDGET_IDS },
      }),
      buildPhiAreaShellSiderLeftNodes({
        nodes,
        runtime,
        labelPrefix: "intra",
        navKey: "intra:sidebar",
        ids: { ...SYNTHETIC_INTRA_REGION_IDS, ...SYNTHETIC_INTRA_LAYOUT_IDS, ...SYNTHETIC_INTRA_WIDGET_IDS },
      }),
    ),
  };
}
