import type { PhiSidebarNavigationWidgetClientProps } from "./client";
import type { PhiBrandWidgetHome } from "../brand/client";
import type { PhiBlockRuntime } from "../../../../../types";
import { resolvePhiNavigationItems } from "../../../../../components/widgets/server/navigation-request";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { PHI_TR_CTX_WEB_UI_LABEL, trGlobalForLocale } from "../../../../../server-helpers/translate";

export type PhiSidebarNavigationWidgetProps = Pick<
  PhiSidebarNavigationWidgetClientProps,
  "config" | "menuTheme"
> & {
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "area" | "viewer" | "request">;
  navKey?: string;
  /** Where the Brand leads and what its Logo is called, resolved by the plugin when `config.brand` shows one. */
  brandHome?: PhiBrandWidgetHome;
  logoAlt?: string;
};

/** The Widget and its preview differ in nothing but the Client type the host mounts. */
async function renderSidebarNavigation(
  { runtime, navKey, config, menuTheme, brandHome, logoAlt }: PhiSidebarNavigationWidgetProps,
  type: typeof PhiCmsWidgetType.SidebarNavigation | typeof PhiRuntimeRenderClientType.SidebarNavigationPreview,
) {
  const resolvedItems = await resolvePhiNavigationItems(runtime, navKey?.trim() || `${runtime.area}:sidebar`);
  if (resolvedItems == null || resolvedItems.length === 0) {
    return null;
  }
  // The live menu stands in a named `<nav>`; the Builder's preview of it does not.
  const navigationLabel = type === PhiCmsWidgetType.SidebarNavigation
    ? await trGlobalForLocale(runtime.locale.current, "Site navigation", 0, PHI_TR_CTX_WEB_UI_LABEL)
    : undefined;

  return (
    <PhiRuntimeModuleRenderClientHost
      type={type}
      componentProps={{
        runtime: { site: runtime.site, locale: runtime.locale, area: runtime.area },
        config,
        items: resolvedItems,
        menuTheme,
        ...(brandHome === undefined ? {} : { brandHome }),
        ...(logoAlt === undefined ? {} : { logoAlt }),
        ...(navigationLabel === undefined ? {} : { navigationLabel }),
      }}
    />
  );
}

export async function PhiSidebarNavigationWidget(props: PhiSidebarNavigationWidgetProps) {
  return renderSidebarNavigation(props, PhiCmsWidgetType.SidebarNavigation);
}

export async function PhiSidebarNavigationWidgetPreview(props: PhiSidebarNavigationWidgetProps) {
  return renderSidebarNavigation(props, PhiRuntimeRenderClientType.SidebarNavigationPreview);
}
