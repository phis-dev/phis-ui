import type { PhiCmsContentWidgetNode } from "../types/cms";
import type { PhiCmsWidgetContentBinding } from "../types/cms-plugins";

/*
 * A Widget's bound content (phis-server CONTENT.md): the config field it names in `contentBinding` is kept
 * by phi-server apart from the tree, drafted and published apart from structure.
 */

function hasConfigValue(config: Record<string, unknown> | null | undefined, fieldKey: string) {
  const value = config?.[fieldKey];
  return typeof value === "string" ? value.trim().length > 0 : value != null;
}

/**
 * The binding that applies to this config, or `null` where the Widget's current mode keeps nothing --
 * a Markdown or HTML Widget reading a URL, an Image pointing at one. An Image set to an address it has
 * not been given yet keeps its content: it is empty, and the first picture is an Author's to put in.
 */
export function resolvePhiCmsWidgetContentBindingForConfig(
  binding: PhiCmsWidgetContentBinding | null | undefined,
  config: Record<string, unknown> | null | undefined,
): PhiCmsWidgetContentBinding | null {
  if (!binding) return null;
  if (binding.skipWhenConfigField && hasConfigValue(config, binding.skipWhenConfigField)) return null;
  const skip = binding.skipWhenConfigFieldValue;
  if (
    skip &&
    config?.[skip.field] === skip.value &&
    (skip.andConfigField == null || hasConfigValue(config, skip.andConfigField))
  ) {
    return null;
  }
  return binding;
}

/**
 * Whether an asset Widget is in the mode that reads an address: the asset id its config may still name is
 * then left over and no picture, and only content puts one in.
 */
export function isPhiCmsWidgetAssetWithoutOwnValue(
  binding: PhiCmsWidgetContentBinding,
  config: Record<string, unknown> | null | undefined,
) {
  const skip = binding.skipWhenConfigFieldValue;
  return binding.storage === "asset" && skip != null && (config?.[skip.field] ?? skip.value) === skip.value;
}

/**
 * The binding of a Widget of a tree somebody else wrote, as the Editor takes it. A stored tree that says
 * `null` for an asset Widget reading an address keeps no content there: a row behind it is left over from a
 * picture since removed, and a picture put in would not reach the live Page. A Canvas save binds it.
 */
export function resolvePhiCmsStoredWidgetContentBinding(
  binding: PhiCmsWidgetContentBinding | null | undefined,
  widget: Pick<PhiCmsContentWidgetNode, "config" | "contentBinding">,
) {
  const applied = resolvePhiCmsWidgetContentBindingForConfig(binding, widget.config);
  return applied && widget.contentBinding === null && isPhiCmsWidgetAssetWithoutOwnValue(applied, widget.config)
    ? null
    : applied;
}

/**
 * Whether a bound Widget has nothing to show on the live Site: a published "no image", or no published
 * content and no value of its own. That is a Widget the Site created whose content was never published -- the Builder's placeholder
 * is not live until somebody publishes it. A preset node keeps its shipped value and is never empty.
 *
 * A Widget that names a field of the page record (`binding.recordField`) on a Page about a record is
 * not judged: it shows the record's field there, not content of its own, and draws nothing itself where
 * the record lacks the field. Its own content only stands in on a Page about no record, and is judged there.
 */
export function isPhiCmsWidgetContentUnpublished(
  binding: PhiCmsWidgetContentBinding | null | undefined,
  widget: Pick<PhiCmsContentWidgetNode, "config" | "contentBinding" | "resolvedContent">,
  page: { aboutRecord: boolean },
) {
  const applied = resolvePhiCmsWidgetContentBindingForConfig(binding, widget.config);
  if (applied == null) return false;
  if (page.aboutRecord && applied.recordField && hasConfigValue(widget.config, applied.recordField)) return false;
  // A content without an asset was cleared: what the config still names does not come back.
  if (applied.storage === "asset" && widget.resolvedContent != null && widget.resolvedContent.assetId == null) {
    return true;
  }
  // In URL mode a tree that keeps no content for the Widget draws it as it is, one that does draws nothing.
  if (widget.resolvedContent == null && isPhiCmsWidgetAssetWithoutOwnValue(applied, widget.config)) {
    return widget.contentBinding != null;
  }
  return widget.resolvedContent == null && !hasConfigValue(widget.config, applied.sourceField);
}
