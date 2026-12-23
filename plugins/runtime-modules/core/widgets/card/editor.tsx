"use client";

import { useEffect, useRef, useState } from "react";

import { buildPhiMediaAssetContentDeliveryUrl } from "../../../../../constants/media";
import { resolvePhiImagePresentation } from "../../../../../components/media/image-presentation";
import {
  resolvePhiCardImageVariantKey,
  resolvePhiCardMediaAspectRatioCss,
  resolvePhiCardMediaAspectRatioValue,
} from "../../../../../components/widgets/shared/card-vocabulary";
import { usePhiAuthoringAssetDetails } from "../../../../../components/media/use-authoring-asset-details";
import { PhiInlineTextEditor } from "../../../../../components/controls/phi-inline-text-editor";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import type { PhiCmsCardWidgetConfig } from "./config";
import {
  PhiCardWidgetClient,
  type PhiCardTextSlot,
} from "../../../../../components/widgets/shared/card-body-client";
import { PHI_CARD_WIDGET_DEFAULT_LABELS } from "../../../../../components/widgets/label-types/card";
import { PhiBulletListEntriesEditor } from "../../../../../components/widgets/client/bullet-list-entries-editor";
import {
  resolvePhiBulletListStyle,
  type PhiBulletListEntry,
} from "../../../../../components/widgets/shared/bullet-list-vocabulary";

/* One empty list for every card without features, so the list editor's draft is not reset per render. */
const PHI_CARD_NO_FEATURES: readonly PhiBulletListEntry[] = [];

export type PhiCardWidgetEditorProps = {
  config: PhiCmsCardWidgetConfig;
  /** Set where the card may be edited; absent in a read-only canvas, where its words are only shown. */
  onChange?: (patch: Partial<PhiCmsCardWidgetConfig>) => void;
};

const PHI_CARD_TEXT_PLACEHOLDERS: Record<PhiCardTextSlot, string> = {
  eyebrow: "Eyebrow",
  title: "Title",
  description: "Description",
  meta: "Meta",
  value: "Value",
  badge: "Badge",
  price: "Price",
  pricePeriod: "/ month",
  priceYearly: "Yearly price",
  pricePeriodYearly: "/ year",
  priceReference: "Reference price",
  priceDescription: "Note under the price",
  priceDescriptionYearly: "Note under the yearly price",
};

/* Slots only one body draws; under any other the editor offers no field for them. */
const PHI_CARD_BODY_TEXT_SLOTS: Partial<Record<PhiCardTextSlot, PhiCmsCardWidgetConfig["body"]>> = {
  value: "stat",
  price: "plan",
  pricePeriod: "plan",
  priceYearly: "plan",
  pricePeriodYearly: "plan",
  priceReference: "plan",
  priceDescription: "plan",
  priceDescriptionYearly: "plan",
};

/*
 * Slots a card often goes without. Empty, they stand on the canvas only while the card is under the
 * pointer or being written in (`styles/layout.css`), so an empty card does not read as four empty lines.
 */
/*
 * Not the badge: it is drawn only once a style is chosen for it, and a band or ribbon that disappeared
 * whenever the pointer left the card left nothing to see of the choice just made.
 */
const PHI_CARD_OPTIONAL_TEXT_SLOTS: ReadonlySet<PhiCardTextSlot> = new Set(["eyebrow", "meta", "priceReference", "priceDescription", "priceDescriptionYearly"]);

/**
 * One of the card's words, edited where it stands: underlined, in the type of the text it edits.
 *
 * What is typed is held here until the field is left, as the Simple Text holds it: the input has its own
 * undo while it has the focus, and the Builder's history records the change once, not per keystroke.
 */
function PhiCardInlineText({
  slot,
  text,
  onCommit,
}: {
  slot: PhiCardTextSlot;
  text: string;
  onCommit?: (text: string) => void;
}) {
  const [editedText, setEditedText] = useState<string | null>(null);
  return (
    <PhiInlineTextEditor
      value={editedText ?? text}
      variant="underlined"
      size="small"
      ariaLabel={PHI_CARD_TEXT_PLACEHOLDERS[slot]}
      placeholder={PHI_CARD_TEXT_PLACEHOLDERS[slot]}
      readOnly={!onCommit}
      allowClear={onCommit != null}
      fitContent
      onFocus={() => setEditedText(text)}
      onChange={(nextText) => setEditedText(nextText)}
      onCommit={(committedText) => {
        setEditedText(null);
        if (committedText !== text) onCommit?.(committedText);
      }}
      onCancel={() => setEditedText(null)}
      /*
       * The card's whole width, not the text's: a field as wide as its words leaves nothing to click
       * into beside them, and its wrapping is the card's own anyway. The text still wraps and aligns as
       * the card sets it.
       */
      /*
       * The ground stays the card's, here as well as on the text: with a clear button the field is a
       * wrapper around the text, and Ant Design's underlined wrapper paints the container ground -- white
       * over the badge's band, whose light words then vanished on it.
       */
      style={{ width: "100%", backgroundColor: "transparent" }}
      /* The text's own type, and the page showing through: an edit in place reads like what it edits. */
      inputStyle={{
        paddingInline: 0,
        paddingBlock: 0,
        minHeight: 0,
        font: "inherit",
        letterSpacing: "inherit",
        textTransform: "inherit",
        textAlign: "inherit",
        color: "inherit",
        backgroundColor: "transparent",
      }}
    />
  );
}

/**
 * How wide the card stands on the canvas, so the editor can say when its picture is narrower.
 *
 * Only the canvas can know it: a card's width is its slot's, and the slot's is the Layout's and the
 * viewport's. A picture rendered wider than its variant is enlarged, and enlarged is soft.
 */
function useCanvasWidth() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry ? Math.round(entry.contentRect.width) : null));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The Editor draws the Card through the same presentation resolver the server render uses. Reading
 * the authoring Asset is what keeps the two equivalent: without the delivery revision the Editor
 * would keep the crop that was cached before a focal change while Live already shows the new one.
 *
 * The words are written in place, so the canvas draws no link at all: a click in the title is a click in
 * a field, and nothing on the canvas may lead out of the Builder. Live draws the link.
 */
export function PhiCardWidgetEditor({ config, onChange }: PhiCardWidgetEditorProps) {
  const assetId = config.sourceKind === "asset" ? config.assetId ?? null : null;
  const asset = usePhiAuthoringAssetDetails(assetId);
  const [canvasRef, canvasWidth] = useCanvasWidth();
  const presentation = resolvePhiImagePresentation({
    sourceKind: config.sourceKind,
    assetId,
    /* The card's own variant, else the Card variant where its box is that variant's proportion. */
    variantKey: resolvePhiCardImageVariantKey({
      sourceKind: config.sourceKind,
      variantKey: config.sourceKind === "asset" ? config.variantKey : null,
      mediaAspectRatio: config.mediaAspectRatio,
    }),
    frameAspectRatio: resolvePhiCardMediaAspectRatioValue(config.mediaAspectRatio),
    variantVersion: asset?.variantVersion ?? null,
    deliveryRevision: asset?.deliveryRevision,
    originalUrl: assetId == null ? null : buildPhiMediaAssetContentDeliveryUrl(assetId),
    sourceUrl: config.sourceKind === "url" ? config.sourceUrl : undefined,
    focalRect: asset?.focalRect,
    sourceWidth: asset?.width,
    sourceHeight: asset?.height,
  });

  const pictureTooNarrow = presentation.url != null
    && presentation.width != null
    && canvasWidth != null
    && presentation.width < canvasWidth;

  return (
    /*
     * A flex box, so the card is stretched to this box's height as it is to its slot's on the page: the
     * card fills both ways, and a block box here stood it at its content height in a row of equal slots.
     */
    <div ref={canvasRef} className="phi-card-editor" style={{ position: "relative", display: "flex", width: "100%" }}>
      <PhiCardWidgetClient
        labels={{
          eyebrow: config.eyebrow,
          title: config.title,
          description: config.description,
          meta: config.meta,
          actionLabel: config.actionLabel ?? PHI_CARD_WIDGET_DEFAULT_LABELS.actionLabel,
          value: config.value,
          badge: config.badge,
          price: config.price,
          pricePeriod: config.pricePeriod,
          priceYearly: config.priceYearly,
          pricePeriodYearly: config.pricePeriodYearly,
          priceReference: config.priceReference,
          priceDescription: config.priceDescription,
          priceDescriptionYearly: config.priceDescriptionYearly,
        }}
        renderText={(slot, text) => {
          const onlyUnder = PHI_CARD_BODY_TEXT_SLOTS[slot];
          if (onlyUnder && (config.body ?? "text") !== onlyUnder) return null;
          const field = (
            <PhiCardInlineText
              slot={slot}
              text={text ?? ""}
              {...(onChange ? { onCommit: (next: string) => onChange({ [slot]: next || undefined }) } : {})}
            />
          );
          return !text && PHI_CARD_OPTIONAL_TEXT_SLOTS.has(slot)
            ? <span className="phi-card-editor__optional">{field}</span>
            : field;
        }}
        config={{
          // A card that states no Surface has none, on the canvas as on the page: "None" is its contents.
          surface: config.surface ?? null,
          mediaAspectRatio: resolvePhiCardMediaAspectRatioCss(config.mediaAspectRatio),
          image: presentation.url
            ? {
                presentation,
                ...(config.imageOpacity == null ? {} : { opacity: config.imageOpacity / 100 }),
                ...(config.imageOverlay ? { overlay: config.imageOverlay } : {}),
                source: config.sourceKind === "asset" ? "asset" : "url",
                alt: config.alt ?? asset?.altText ?? "",
                blurDataUrl: asset?.blurDataUrl ?? null,
              }
            : null,
          iconName: config.icon,
          iconPlacement: config.iconPlacement,
          iconColor: config.iconColor,
          iconBackground: config.iconBackground,
          iconSize: config.iconSize,
          iconFramed: config.iconFramed,
          textAlign: config.textAlign,
          headingLevel: config.headingLevel,
          /*
           * No addresses on the canvas: its words are fields, and a click in one must not leave the
           * Builder. The button is drawn whenever it is on, wherever it would lead.
           */
          action: config.actionEnabled === true
            ? {
                ...(config.actionIcon ? { icon: config.actionIcon } : {}),
                ariaLabel: PHI_CARD_WIDGET_DEFAULT_LABELS.actionLabel,
                ...(config.actionVariant ? { variant: config.actionVariant } : {}),
                ...(config.actionGradient ? { gradient: config.actionGradient } : {}),
              }
            : null,
          variant: config.variant,
          body: config.body,
          highlight: config.highlight,
          badgeColor: config.badgeColor,
          badgeStyle: config.badgeStyle,
          badgeGradient: config.badgeGradient,
          billingPeriod: config.billingPeriod,
          hoverEffect: config.linkTarget ? config.hoverEffect : undefined,
        }}
        {...(config.body === "plan" ? {
          listContent: (
            <PhiBulletListEntriesEditor
              entries={config.features ?? PHI_CARD_NO_FEATURES}
              listStyle={resolvePhiBulletListStyle(config.featureList)}
              states
              {...(onChange ? { onCommit: (features: PhiBulletListEntry[]) => onChange({ features }) } : {})}
            />
          ),
        } : {})}
      />
      {pictureTooNarrow ? (
        <PhiTypographyControl
          style={{
            position: "absolute",
            left: "0.375rem",
            top: "0.375rem",
            zIndex: 3,
            color: "#fff",
            fontSize: 12,
            lineHeight: 1,
            textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.85)",
            pointerEvents: "none",
          }}
        >
          {`${presentation.width}px picture in a ${canvasWidth}px card: choose a larger variant`}
        </PhiTypographyControl>
      ) : null}
    </div>
  );
}
