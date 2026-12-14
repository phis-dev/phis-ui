import type { PhiBlockRuntime, PhiCmsContentWidgetNode } from "../../../../../types";
import { PhiCmsFlags } from "../../../../../constants/phi-cms";
import { hasPhiFlag } from "../../../../../helpers/flags";
import { tr, trForLocale, trGlobal, trGlobalForLocale } from "../../../../../server-helpers/translate";

/** The Logo's default description: the platform's words, from the global store. */
const PHI_BRAND_LOGO_ALT_DEFAULT = "Brand logo";

/*
 * What a screen reader says for the Logo, in the page's language like every other word on it. The
 * Theme's own text is the Site's and is translated in the Site's store; where the Theme says nothing,
 * the default is the platform's. A Widget marked not to translate keeps the Theme's text as written.
 */
export async function translatePhiBrandLogoAlt(
  runtime: Pick<PhiBlockRuntime, "site" | "locale">,
  widget: Pick<PhiCmsContentWidgetNode, "flags">,
): Promise<string | undefined> {
  const own = runtime.site.theme?.brand?.logoAlt?.trim();
  if (hasPhiFlag(widget.flags, PhiCmsFlags.NoTranslate)) {
    return own || undefined;
  }
  const locale = runtime.locale.current;
  if (own) {
    return locale ? trForLocale(locale, own) : tr(own);
  }
  return locale ? trGlobalForLocale(locale, PHI_BRAND_LOGO_ALT_DEFAULT) : trGlobal(PHI_BRAND_LOGO_ALT_DEFAULT);
}
