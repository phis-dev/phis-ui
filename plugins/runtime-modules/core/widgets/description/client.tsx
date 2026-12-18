"use client";

import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";

import type { PhiClientBlockBaseProps } from "../../../../../types";
import { usePhiConfig } from "../../../../../components/root/phi-config-provider";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import type { PhiTextTone } from "../../../../../components/widgets/config/text-tone";
import { PhiBulletListControl } from "../../../../../components/controls/phi-bullet-list-control";
import {
  buildPhiBulletListTree,
  resolvePhiBulletListStyle,
  type PhiBulletListEntry,
  type PhiBulletListStyle,
} from "../../../../../components/widgets/shared/bullet-list-vocabulary";
import { PHI_COLOR } from "../../../../../theme/antd-css-var-contract";
import { resolvePhiEyebrowTypeStyle } from "../../../../../components/widgets/shared/eyebrow-style";
import { resolvePhiDescriptionStyle } from "./style";
import { resolvePhiTextPlaceholders } from "../../../../../helpers/text-placeholders";

export type PhiDescriptionWidgetClientLabels = {
  eyebrow?: string;
  title?: string;
  description?: string;
  asideTitle?: string;
  asideItems?: PhiBulletListEntry[];
  footer?: string;
};

export type PhiDescriptionWidgetClientProps = PhiClientBlockBaseProps<
  PhiDescriptionWidgetClientLabels,
  { tone?: PhiTextTone; asideList?: PhiBulletListStyle }
>;

export function PhiDescriptionWidgetClient({
  labels,
  config,
}: PhiDescriptionWidgetClientProps) {
  const { token } = usePhiConfig();
  const look = resolvePhiDescriptionStyle(token, config?.tone);
  const asideItems = buildPhiBulletListTree(
    (labels.asideItems ?? []).filter((entry) => Boolean(entry.text)),
    (entry) => resolvePhiTextPlaceholders(entry.text, [], undefined, entry.values),
  );

  return (
    <PhiFlexControl vertical gap={look.stackGap} style={{ width: "100%" }}>
      {labels.eyebrow ? (
        // The shared eyebrow (`resolvePhiEyebrowTypeStyle`), as a Card's and a Markdown text's: no pill. Its
        // distance to the title is this Flex's `gap`, so it carries no margin of its own.
        <PhiTypographyControl
          type="secondary"
          style={{ ...resolvePhiEyebrowTypeStyle(token), display: "block", color: PHI_COLOR.textTertiary }}
        >
          {labels.eyebrow}
        </PhiTypographyControl>
      ) : null}
      {labels.title || labels.description ? (
        <div>
          {labels.title ? (
            <PhiTypographyControl
              presentation="title"
              level={2}
              style={{ marginBottom: labels.description ? look.titleGap : 0, fontSize: look.titleFontSize, lineHeight: look.titleLineHeight }}
            >
              {labels.title}
            </PhiTypographyControl>
          ) : null}
          {labels.description ? (
            <PhiTypographyControl presentation="paragraph"
              type={config?.tone}
              style={{
                marginBottom: 0,
                color: look.descriptionColor,
                fontSize: look.bodyFontSize,
                lineHeight: look.bodyLineHeight,
              }}
            >
              {labels.description}
            </PhiTypographyControl>
          ) : null}
        </div>
      ) : null}
      {labels.asideTitle || asideItems.length > 0 ? (
        <PhiFlexControl vertical gap={look.asideGap} style={{ width: "100%" }}>
          {labels.asideTitle ? (
            <PhiTypographyControl
              strong
              style={{
                fontSize: look.bodyFontSize,
                lineHeight: look.bodyLineHeight,
                color: token.colorTextHeading,
              }}
            >
              {labels.asideTitle}
            </PhiTypographyControl>
          ) : null}
          <div style={{ color: token.colorText, fontSize: look.bodyFontSize, lineHeight: look.bodyLineHeight }}>
            <PhiBulletListControl items={asideItems} listStyle={resolvePhiBulletListStyle(config?.asideList)} />
          </div>
        </PhiFlexControl>
      ) : null}
      {labels.footer ? (
        <PhiTypographyControl presentation="paragraph" style={{ marginBottom: 0, color: token.colorTextTertiary }}>
          {labels.footer}
        </PhiTypographyControl>
      ) : null}
    </PhiFlexControl>
  );
}
