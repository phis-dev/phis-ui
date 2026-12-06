"use client";

import { Dropdown, Menu } from "antd";
import type { ComponentProps } from "react";

/**
 * Ant Design's Menu and Dropdown, for `PhiMenuControl` and `PhiDropdownControl`, behind the one lazy
 * boundary both load them through.
 *
 * The two primitives share most of their code: a Dropdown draws its entries as a Menu, and a Menu is
 * `@rc-component/menu` (19 kB minified), its overflow row and its tooltips. Each Widget that draws one --
 * the locale switch, the account Widget, the header navigation -- is a lazily loaded Render Client of its
 * own, and Turbopack merged the shared code into each of their chunks instead of keeping it apart: three
 * copies of the menu and two of the Dropdown on a page with all three (about 60 kB raw, measured on the
 * contact page 06.12.2026). Loaded through one `import()` of this file, the stack is one chunk group, the
 * same files for every Control that asks for it, whatever Turbopack's thresholds are.
 *
 * Both Controls load it with `next/dynamic`, so a server render preloads it with the page. The Controls
 * keep everything they decide; this file only hands the props on.
 */
export type PhiMenuControlAdapterProps = ComponentProps<typeof Menu>;
export type PhiDropdownControlAdapterProps = ComponentProps<typeof Dropdown>;

export function PhiMenuControlAdapter(props: PhiMenuControlAdapterProps) {
  return <Menu {...props} />;
}

export function PhiDropdownControlAdapter(props: PhiDropdownControlAdapterProps) {
  return <Dropdown {...props} />;
}
