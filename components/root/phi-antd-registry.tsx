"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { useServerInsertedHTML } from "next/navigation";

/** The rule `extractStyle` closes every extract with; with nothing before it, the extract is empty. */
const PHI_ANTD_CACHE_PATH_RULE = /\.data-ant-cssinjs-cache-path\{content:"[^"]*";\}$/;

/**
 * Collects what Ant Design registers while the server renders and writes it into the streamed HTML.
 *
 * `AntdRegistry` from `@ant-design/nextjs-registry` (1.3.0) did this and dropped every flush after the
 * first. It took an extract whose cache-path rule reads `content:""` for an empty one, but that rule
 * only lists structure styles, and the root runs with `zeroRuntime` (`phi-root-theme-resolver.ts`): after
 * the first flush there are none, only the CSS variables of the components that streamed in since. A
 * Sider streams in late, so its Menu reached the browser without its item height variable, its items
 * stood at line height 0 with only their icons showing, and jumped open once the client had rendered.
 * Here an extract counts as empty when nothing stands before that closing rule.
 */
/** Marks the stylesheet that stays the document's last one; its rule matches nothing. */
const PHI_STYLE_ORDER_ANCHOR_ATTRIBUTE = "data-phi-style-order-anchor";

/**
 * Keeps one stylesheet behind every style Ant Design registers while the page runs.
 *
 * Ant Design removes a component's CSS variables when the last instance leaves and writes them again
 * when the next one mounts (`useCSSVarRegister`), each time behind its own last style. A page change
 * therefore takes its styles out of the head and puts them back, and a Widget that mounts late adds
 * another one -- and since nothing follows them, each of these is the document's last stylesheet.
 * Safari 26.6 then stops presenting the page after a client-side page change: the new content stands in
 * the document and has its size, but the picture and the scroll height stay those of the moment before
 * until the window is resized (seen on a Shop page, whose list mounts after the page). With any
 * stylesheet behind Ant Design's, it presents every time; without, it did not. Chromium, Firefox and
 * WebKit on Linux present either way.
 *
 * Ant Design only looks at styles carrying its own order attribute, so this one stays where it is put.
 */
function usePhiStyleOrderAnchor() {
  useEffect(() => {
    if (document.head.querySelector(`style[${PHI_STYLE_ORDER_ANCHOR_ATTRIBUTE}]`)) {
      return;
    }
    const anchor = document.createElement("style");
    anchor.setAttribute(PHI_STYLE_ORDER_ANCHOR_ATTRIBUTE, "true");
    anchor.textContent = `[${PHI_STYLE_ORDER_ANCHOR_ATTRIBUTE}="rule"]{color:inherit}`;
    document.head.appendChild(anchor);
  }, []);
}

export function PhiAntdRegistry({ children }: { children: ReactNode }) {
  const [cache] = useState(() => createCache());
  usePhiStyleOrderAnchor();

  useServerInsertedHTML(() => {
    const styleText = extractStyle(cache, { plain: true, once: true });
    if (styleText.replace(PHI_ANTD_CACHE_PATH_RULE, "").length === 0) {
      return null;
    }
    return (
      <style
        id="antd-cssinjs"
        // Before the styles the client registers later, as the registry this replaces put them.
        data-rc-order="prepend"
        data-rc-priority="-1000"
        dangerouslySetInnerHTML={{ __html: styleText }}
      />
    );
  });

  return <StyleProvider cache={cache}>{children}</StyleProvider>;
}
