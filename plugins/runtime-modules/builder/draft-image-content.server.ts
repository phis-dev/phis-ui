import "server-only";

import { cookies } from "next/headers";

import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import { getBoundWidgetContents } from "../../../gateway/site-content";
import { readPhiServerApiCredentials } from "../../../helpers/phis-server-credentials";
import type { PhiCmsContentWidgetNode } from "../../../types/cms";
import type { PhiBlockRuntime } from "../../../types/widget-runtime";
import { applyPhiImageWidgetContent } from "../../../components/widgets/config/image-content";

/**
 * A tree's Images as the Builder edits them.
 *
 * Where the tree came with content, the content says which picture the config names, so the next save
 * hands the same one back. A stored tree that keeps no content for an Image (`contentBinding: null`) may
 * still have a row behind it, of a picture removed since: nothing of it is shown, but its version is taken
 * along, so that the save that binds the Image again can say "no image" over it (or a new picture) instead
 * of being refused, or bringing the old one back.
 */
export async function applyPhiBuilderDraftImageContent<TTree extends { contentWidgets: PhiCmsContentWidgetNode[] }>(
  runtime: Pick<PhiBlockRuntime, "site">,
  tree: TTree,
): Promise<TTree> {
  const isImage = (widget: PhiCmsContentWidgetNode) => widget.widgetType === PhiCmsWidgetType.Image;
  const unbound = tree.contentWidgets.filter((widget) => isImage(widget) && widget.contentBinding === null);
  const contents = unbound.length === 0 ? [] : await getBoundWidgetContents({
    ...readPhiServerApiCredentials(),
    siteKey: runtime.site.key,
    instanceIds: unbound.map((widget) => widget.id),
    stage: "current",
    cookieHeader: (await cookies()).toString(),
  });
  const versions = new Map(contents.map((entry) => [entry.instanceId, entry.currentVersionId]));

  return {
    ...tree,
    contentWidgets: tree.contentWidgets.map((widget) => {
      if (!isImage(widget)) return widget;
      if (widget.contentBinding === null) {
        const contentVersionId = versions.get(widget.id);
        return contentVersionId == null ? widget : { ...widget, contentVersionId };
      }
      return widget.resolvedContent
        ? { ...widget, config: applyPhiImageWidgetContent(widget.config, widget.resolvedContent) }
        : widget;
    }),
  };
}
