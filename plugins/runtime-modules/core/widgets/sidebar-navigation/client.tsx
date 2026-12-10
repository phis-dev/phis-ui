"use client";

import { collectPhiSelectedNavKeys } from "../../../../../helpers/nav-selection";
import { PhiMenuControl, type PhiMenuControlItem } from "../../../../../components/controls/phi-menu-control";
import { mapPhiNavItems } from "../../../../../components/shell/menu-items";
import type { PhiNavItem } from "../../../../../components/shell/shell-types";
import type { PhiClientBlockBaseProps, PhiBlockRuntime, PhiNoLabels } from "../../../../../types";
import { usePhiSiderContext } from "../../../../../components/regions/presets/clients/sider-context";
import { usePhiConfig } from "../../../../../components/root/phi-config-provider";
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
  Pick<PhiCmsSidebarNavigationWidgetConfig, "fontFamily" | "fontSize">,
  Pick<PhiBlockRuntime, "site" | "locale" | "area">
> & {
  // Always handed over with the request's locale, so no reader has a language to invent.
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "area">;
  items: PhiNavItem[];
  menuTheme?: "light" | "dark";
  /** The name of the `<nav>` landmark the menu stands in, already in the reader's language (`server.tsx`). */
  navigationLabel: string;
};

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

export function PhiSidebarNavigationWidgetClient({
  config,
  runtime,
  items,
  menuTheme,
  navigationLabel,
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
}: Omit<PhiSidebarNavigationWidgetClientProps, "navigationLabel">) {
  void _runtime;
  const pathname = usePhiPathname();
  const presentation = usePhiSidebarMenuPresentation(config);

  // A preview of the menu on the Builder's canvas, not the Site's navigation: no landmark.
  return (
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
  );
}
