"use client";

import type { CSSProperties, ReactNode } from "react";
import { Tabs } from "antd";
import {
  usePhiDialogHeaderNavigationIdBase,
  usePhiDialogHeaderNavigationLabel,
} from "./phi-dialog-header-navigation-context";
import type { PhiControlSize } from "../../types/control";

export type PhiTabsControlItem = {
  key: string;
  label: ReactNode;
  content?: ReactNode;
  disabled?: boolean;
  closable?: boolean;
};

export type PhiTabsControlProps = {
  className?: string;
  items: readonly PhiTabsControlItem[];
  value?: string;
  placement?: "top" | "bottom" | "start" | "end";
  size?: PhiControlSize;
  type?: "line" | "card" | "editable-card";
  centered?: boolean;
  animated?: boolean;
  tabBarStyle?: CSSProperties;
  onChange?: (key: string) => void;
  onEdit?: (key: string | React.MouseEvent | React.KeyboardEvent, action: "add" | "remove") => void;
};

export function PhiTabsControl({
  className,
  items,
  value,
  placement = "top",
  size,
  type,
  centered,
  animated,
  tabBarStyle,
  onChange,
  onEdit,
}: PhiTabsControlProps) {
  const navigationLabel = usePhiDialogHeaderNavigationLabel();
  /*
   * A Tab bar whose panels are a Stack elsewhere (a dialog's tabbed Header): its tabs take the ids the
   * Stack's panels name them by and point at those panels, and Ant Design's own, empty panels are not
   * drawn. The bar keeps its keyboard: arrows move between tabs, as in any Tabs.
   */
  const idBase = usePhiDialogHeaderNavigationIdBase();
  return (
    <Tabs
      // A name needs a role to belong to: the bar is the group its tablist stands in.
      role={navigationLabel ? "group" : undefined}
      aria-label={navigationLabel ?? undefined}
      className={idBase ? [className, "phi-tab-bar--panels-elsewhere"].filter(Boolean).join(" ") : className}
      renderTabBar={idBase ? (props, DefaultTabBar) => <DefaultTabBar {...props} id={idBase} /> : undefined}
      items={items.map((item) => ({
        key: item.key,
        label: item.label,
        children: item.content ?? null,
        disabled: item.disabled,
        closable: item.closable,
      }))}
      activeKey={value}
      tabPlacement={placement}
      size={size}
      type={type}
      centered={centered}
      animated={animated}
      tabBarStyle={tabBarStyle}
      onChange={onChange}
      onEdit={onEdit}
    />
  );
}
