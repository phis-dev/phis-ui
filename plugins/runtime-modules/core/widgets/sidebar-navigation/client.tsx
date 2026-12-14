"use client";

import { createPortal } from "react-dom";

import { collectPhiSelectedNavKeys } from "../../../../../helpers/nav-selection";
import { PhiMenuControl, type PhiMenuControlItem } from "../../../../../components/controls/phi-menu-control";
import { mapPhiNavItems } from "../../../../../components/shell/menu-items";
import type { PhiNavItem } from "../../../../../components/shell/shell-types";
import type { PhiClientBlockBaseProps, PhiBlockRuntime, PhiNoLabels } from "../../../../../types";
import { usePhiSiderContext } from "../../../../../components/regions/presets/clients/sider-context";
import { usePhiConfig } from "../../../../../components/root/phi-config-provider";
import { usePhiSiteWordmarkText } from "../../../../../components/root/phi-root-live-theme-provider";
import { PhiBrandWidgetClient, type PhiBrandWidgetHome } from "../brand/client";
import type { PhiCmsSidebarNavigationWidgetConfig } from "./config";
import { resolvePhiWidgetFontFamily } from "../../../../../components/widgets/helpers/font-family";
import { resolvePhiWidgetFontSize } from "../../../../../components/widgets/helpers/font-size";
import {
  createPhiCoreRuntimeControllerAddress,
} from "../../../../../components/runtime/core-runtime-controller-address";
import { usePhiSignalEmitter } from "../../../../../components/runtime/runtime-signal-identity";
import { usePhiPathname } from "../../../../../components/runtime/use-phi-pathname";

export type PhiSidebarNavigationWidgetClientProps = PhiClientBlockBaseProps<
  PhiNoLabels,
  Pick<PhiCmsSidebarNavigationWidgetConfig, "fontFamily" | "fontSize" | "brand">,
  Pick<PhiBlockRuntime, "site" | "locale" | "area">
> & {
  // Always handed over with the request's locale, so no reader has a language to invent.
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "area">;
  items: PhiNavItem[];
  menuTheme?: "light" | "dark";
  /** The name of the `<nav>` landmark the menu stands in, already in the reader's language (`server.tsx`). */
  navigationLabel: string;
  /** Where the Brand leads, from the Server (`brand/home.ts`); with `config.brand` set to show one. */
  brandHome?: PhiBrandWidgetHome;
  /** The Logo's description in the reader's language, from the Server (`brand/logo-alt.ts`). */
  logoAlt?: string;
};

/** How tall the Brand stands in the Sider's top row, so the row keeps the collapse button's height. */
const PHI_SIDEBAR_BRAND_HEIGHT = 32;

/*
 * The menu is the Site's navigation, so it stands in a `<nav>` landmark with a name: a screen reader
 * lists it among the page's regions and jumps to it. The landmark is as wide as the menu was.
 */
const PHI_SIDEBAR_NAVIGATION_LANDMARK_STYLE = { width: "100%", minWidth: 0 } as const;

function mapPhiNavItemsStatic(items: PhiNavItem[]): PhiMenuControlItem[] {
  return items.map((item) => {
    if (item.separator) {
      return { type: "divider" };
    }

    const hasChildren = (item.children?.length ?? 0) > 0;
    return {
      key: item.key,
      disabled: true,
      label: <span>{item.label}</span>,
      ...(hasChildren ? { children: mapPhiNavItemsStatic(item.children ?? []) } : {}),
    };
  });
}

/**
 * Presentation values the sidebar menu derives from Widget config and the Sider context. The
 * Widget resolves them; the menu itself is rendered by the shared Control.
 */
function usePhiSidebarMenuPresentation(
  config: PhiSidebarNavigationWidgetClientProps["config"],
) {
  const { fonts, token } = usePhiConfig();
  const sider = usePhiSiderContext();

  return {
    fontFamily: resolvePhiWidgetFontFamily(config?.fontFamily, fonts, token),
    fontSize: resolvePhiWidgetFontSize(config?.fontSize, token, "base"),
    collapsed: sider?.collapsed ?? false,
    collapsedWidth: sider?.collapsedWidth ?? 40,
  };
}

/**
 * The Site's Brand in the Sider's top row, at its start, with the collapse button at its end.
 *
 * The row is the Region's collapse bar, which belongs to the Sider and not to this Widget, so the Brand
 * is portalled into the slot the bar offers (`PhiSiderContext.collapseBarStart`). A Sider that does not
 * fold has no bar; there the Brand is a row of the Widget's own. A collapsed Sider draws no Brand at all:
 * it is unmounted, not hidden, so it takes no room while the width runs and nothing of it can be focused.
 * The Brand Widget draws and links it (`PhiBrandWidgetClient`); only the place is this Widget's.
 */
export function PhiSidebarNavigationBrand({
  config,
  home,
  logoAlt,
  interactive = true,
}: {
  config: Pick<PhiCmsSidebarNavigationWidgetConfig, "brand"> | undefined;
  home?: PhiBrandWidgetHome;
  logoAlt?: string;
  interactive?: boolean;
}) {
  const sider = usePhiSiderContext();
  const wordmarkText = usePhiSiteWordmarkText();
  const mode = config?.brand;
  if (mode === undefined || mode === "none" || sider?.collapsed) {
    return null;
  }

  const brand = (
    <div
      className="phi-sider-collapse-bar-start"
      style={{
        display: "flex",
        alignItems: "center",
        height: PHI_SIDEBAR_BRAND_HEIGHT,
        maxHeight: PHI_SIDEBAR_BRAND_HEIGHT,
        minWidth: 0,
        overflow: "hidden",
        marginInlineEnd: "auto",
        paddingInlineStart: 4,
      }}
    >
      <PhiBrandWidgetClient
        config={{ mode }}
        home={home}
        fallbackTitle={wordmarkText || undefined}
        interactive={interactive}
        logoAlt={logoAlt}
      />
    </div>
  );

  // A bar that has not mounted yet (`null`) is waited for: drawing in place first would move the Brand.
  if (sider?.collapseBarStart !== undefined) {
    return sider.collapseBarStart ? createPortal(brand, sider.collapseBarStart) : null;
  }
  return <div style={{ display: "flex", alignItems: "center", minHeight: 40, paddingInline: 8 }}>{brand}</div>;
}

export function PhiSidebarNavigationWidgetClient({
  config,
  runtime,
  items,
  menuTheme,
  navigationLabel,
  brandHome,
  logoAlt,
}: PhiSidebarNavigationWidgetClientProps) {
  const pathname = usePhiPathname();
  const availableLocales = runtime.site.availableLocales.map((option) => option.code);
  const presentation = usePhiSidebarMenuPresentation(config);
  const emitSignal = usePhiSignalEmitter();

  /*
   * Signing out is asked of the Core Runtime Controller, as the account menu and the password-change
   * dialog ask it: it ends the session, says so when that fails, and loads the Page again as a fresh
   * document, so no RSC cache or client store built for the old session survives it.
   */
  function handleAction(action: "logout") {
    if (action !== "logout") {
      return;
    }
    emitSignal({
      scope: "site",
      channel: "session",
      action: "clear",
      value: null,
      valueType: "none",
      valueSchema: null,
      receiver: createPhiCoreRuntimeControllerAddress(),
    });
  }

  return (
    <nav aria-label={navigationLabel} style={PHI_SIDEBAR_NAVIGATION_LANDMARK_STYLE}>
    <PhiSidebarNavigationBrand config={config} home={brandHome} logoAlt={logoAlt} />
    <PhiMenuControl
      mode="inline"
      menuTheme={menuTheme}
      selectedKeys={collectPhiSelectedNavKeys(pathname, items, availableLocales)}
      items={mapPhiNavItems(
        runtime.locale.current,
        runtime.area,
        pathname,
        items,
        availableLocales,
        { onAction: handleAction },
      )}
      collapsed={presentation.collapsed}
      collapsedWidth={presentation.collapsedWidth}
      inlineIndent={presentation.collapsed ? 0 : 16}
      fontFamily={presentation.fontFamily}
      fontSize={presentation.fontSize}
    />
    </nav>
  );
}

export function PhiSidebarNavigationWidgetPreviewClient({
  config,
  runtime: _runtime,
  items,
  menuTheme,
  brandHome,
  logoAlt,
}: Omit<PhiSidebarNavigationWidgetClientProps, "navigationLabel">) {
  void _runtime;
  const pathname = usePhiPathname();
  const presentation = usePhiSidebarMenuPresentation(config);

  // A preview of the menu on the Builder's canvas, not the Site's navigation: no landmark, and a Brand that leads nowhere.
  return (
    <>
    <PhiSidebarNavigationBrand config={config} home={brandHome} logoAlt={logoAlt} interactive={false} />
    <PhiMenuControl
      mode="inline"
      menuTheme={menuTheme}
      selectedKeys={collectPhiSelectedNavKeys(pathname, items, [])}
      items={mapPhiNavItemsStatic(items)}
      collapsed={presentation.collapsed}
      collapsedWidth={presentation.collapsedWidth}
      inlineIndent={presentation.collapsed ? 0 : 16}
      fontFamily={presentation.fontFamily}
      fontSize={presentation.fontSize}
    />
    </>
  );
}
