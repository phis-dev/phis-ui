"use client";

import { lazy, Suspense } from "react";

import { PhiTextControl } from "../../../../components/controls/phi-text-control";
import { usePhiConfig } from "../../../../components/root/phi-config-provider";
import { resolvePhiWidgetFontFamily } from "../../../../components/widgets/helpers/font-family";
import { resolvePhiWidgetFontSize } from "../../../../components/widgets/helpers/font-size";
import type { PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "../../../../types/site-theme";
import type { PhiEditorPagesLabels } from "../trees/editor-pages-label-set";
import type { PhiEditorPageText, PhiEditorPageTextValue } from "./model";

/*
 * One content as its own field: text, Markdown, HTML or an image, chosen by the storage the Widget's
 * content binding declares. Only the bound value comes out; how the Widget looks is the Builder's.
 */

const PhiEditorHtmlField = lazy(async () => ({ default: (await import("./html-field")).PhiEditorHtmlField }));
const PhiEditorImageField = lazy(async () => ({ default: (await import("./image-field")).PhiEditorImageField }));

export function PhiEditorTextField({
  text,
  labels,
  disabled,
  onChange,
}: {
  text: PhiEditorPageText;
  labels: PhiEditorPagesLabels;
  disabled: boolean;
  onChange: (value: PhiEditorPageTextValue) => void;
}) {
  const { fonts, token } = usePhiConfig();
  if (text.storage === "asset") {
    return (
      <Suspense fallback={null}>
        <PhiEditorImageField text={text} labels={labels} disabled={disabled} onChange={onChange} />
      </Suspense>
    );
  }
  if (text.storage === "html") {
    return (
      <Suspense fallback={null}>
        <PhiEditorHtmlField
          blockId={text.instanceId as PhiCmsInstanceId}
          html={String(text.value ?? "")}
          fontFamily={text.fontFamily as PhiWidgetFontFamilyKey | null}
          fontSize={text.fontSize as PhiWidgetFontSizeKey | null}
          // Stays writable while a save runs: making it read-only would rebuild the editor.
          onChange={onChange}
        />
      </Suspense>
    );
  }
  return (
    <PhiTextControl
      presentation="textarea"
      ariaLabel={text.label}
      value={String(text.value ?? "")}
      readOnly={disabled}
      autoSize={{ minRows: text.storage === "markdown" ? 4 : 1 }}
      variant="borderless"
      // A clear button is no part of the Page, and takes room from its words.
      allowClear={false}
      style={{ width: "100%" }}
      inputStyle={{
        fontFamily: resolvePhiWidgetFontFamily(text.fontFamily as PhiWidgetFontFamilyKey | null, fonts, token),
        fontSize: resolvePhiWidgetFontSize(text.fontSize as PhiWidgetFontSizeKey | null, token),
        backgroundColor: "transparent",
        color: "inherit",
        // As wide as its words where the slot shrinks to its content, as the Widget is on the Page.
        fieldSizing: "content",
        maxWidth: "100%",
        padding: 0,
      }}
      onChange={(value) => onChange(value ?? "")}
    />
  );
}
