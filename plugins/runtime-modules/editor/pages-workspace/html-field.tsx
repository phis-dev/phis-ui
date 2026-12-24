"use client";

import { useEffect, useRef } from "react";

import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiHtmlWidgetEditor } from "../../../../components/widgets/client/html-editor";
import { PhiHtmlWidgetToolbarTools } from "../../../../components/widgets/client/shared/phi-widget-tool-buttons";
import type { PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "../../../../types/site-theme";

/** Rich text with the tools the Builder's HTML Widget has, under the same Controls. */
export function PhiEditorHtmlField({
  blockId,
  html,
  fontFamily,
  fontSize,
  onChange,
}: {
  blockId: PhiCmsInstanceId;
  html: string;
  fontFamily: PhiWidgetFontFamilyKey | null;
  fontSize: PhiWidgetFontSizeKey | null;
  onChange?: (html: string) => void;
}) {
  /*
   * The editor writes out its own markup when it is left, which differs from markup typed elsewhere
   * without anybody having typed here. Only a text whose words or form changed in the editor reports, or
   * looking into it would save a new version and lose its translations. Watched from the moment somebody
   * arrives, when the editor has long drawn what it was given.
   */
  const rootRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const editedRef = useRef(false);
  useEffect(() => () => observerRef.current?.disconnect(), []);

  const watch = () => {
    const content = rootRef.current?.querySelector(".phi-html-widget-editor__content");
    if (observerRef.current || !content) return;
    observerRef.current = new MutationObserver(() => {
      editedRef.current = true;
    });
    observerRef.current.observe(content, { subtree: true, childList: true, characterData: true, attributes: true });
  };

  const report = (next: string) => {
    // What changed just now has not reached the observer's callback yet.
    if (observerRef.current?.takeRecords().length) editedRef.current = true;
    if (editedRef.current) onChange?.(next);
  };

  return (
    <div ref={rootRef} onFocusCapture={watch} onPointerDownCapture={watch}>
      <PhiFlexControl orientation="vertical" gap={4}>
        {onChange ? (
          <PhiFlexControl wrap gap={4}>
            <PhiHtmlWidgetToolbarTools blockId={blockId} />
          </PhiFlexControl>
        ) : null}
        <PhiHtmlWidgetEditor
          blockId={blockId}
          html={html}
          fontFamily={fontFamily}
          fontSize={fontSize}
          onChange={onChange ? report : undefined}
        />
      </PhiFlexControl>
    </div>
  );
}
