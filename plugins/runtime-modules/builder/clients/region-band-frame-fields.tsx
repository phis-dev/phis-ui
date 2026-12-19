"use client";

import type { PhiBackgroundControlProps } from "../../../../components/controls/phi-background-control";
import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { PhiSurfaceControl } from "../../../../components/controls/phi-surface-control";
import type { PhiInspectorSurfaceLabels } from "./inspector-surface-labels";
import type { PhiBackgroundWidgetLabels } from "../../../../components/widgets/label-types/background";
import type { PhiBorderWidgetLabels } from "../../../../components/widgets/label-types/border";
import type { PhiColorPickerLabels } from "../../../../components/widgets/label-types/color-picker";
import type { PhiPaddingWidgetLabels } from "../../../../components/widgets/label-types/padding";
import {
  PHI_INSPECTOR_WIDGET_DEFAULT_LABELS,
  type PhiInspectorBandFrameLabels,
} from "../../../../components/widgets/label-types/inspector";
import { PHI_SPACING_SCALE_KEYS } from "../../../../components/widgets/config/spacing-options";
import { PHI_SPACING_SCALE_DEFAULT_LABELS } from "../../../../components/widgets/label-types/spacing-scale";
import { PHI_SURFACE_CARD } from "../../../../helpers/surface-presets";
import { phiSurfaceDrawsChrome } from "../../../../helpers/surface-style";
import {
  phiCmsRegionHostsPageBandFrame,
  phiCmsRegionTakesBandFrame,
  readPhiCmsRegionBandFrame,
  readPhiCmsRegionPageBandFrame,
  resolvePhiCmsPageBandFrame,
} from "../../../../helpers/region-band-frame";
import {
  PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES,
  type PhiCmsPageBandFrame,
  type PhiCmsPageBandFrameInsetSide,
  type PhiCmsRegionKey,
} from "../../../../types/cms-presets";
import type { PhiSurface } from "../../../../types/surface";
import { renderPhiInspectorConfigField } from "./inspector-config-field";

const PHI_GAP_SM = "var(--phi-padding-sm)";

/** The Page's three states, as the Inspector offers them: absent, `"none"`, a frame of its own. */
type PhiBandFrameChoice = "shell" | "none" | "own";

/** An inset side a frame does not state: none on the Shell's frame, the Shell's on a Page's own. */
const PHI_BAND_FRAME_INSET_UNSTATED = "unstated";

const PHI_BAND_FRAME_INSET_LABEL_KEYS: Record<PhiCmsPageBandFrameInsetSide, "insetTop" | "insetInline" | "insetBottom"> = {
  top: "insetTop",
  inline: "insetInline",
  bottom: "insetBottom",
};

/**
 * Read for the Inspector: a value it cannot read is shown as unstated rather than thrown at the author.
 * The render says it in the Region's place (`resolvePhiCmsRegionBandFrame`), where it can be seen.
 */
function readQuietly<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

export type PhiRegionBandFrameFieldsProps = {
  regionKey: string;
  regionConfig: Record<string, unknown> | null | undefined;
  /** The band's own Surface (`PhiCmsRegionConfig.surface`), for the double card warning. */
  regionSurface?: PhiSurface | null;
  /** The band's top Layout's Surface, for the double card warning. */
  rootSurface?: unknown;
  /**
   * What the Area's Shell states for this band (`pageBandFrame` of `header_main` or `footer_main`), as
   * it stands in the Builder; `undefined` where it states none.
   */
  shellFrame?: PhiCmsPageBandFrame;
  disabled: boolean;
  onChange?: (regionConfig: Record<string, unknown>) => void;
  labels?: PhiInspectorBandFrameLabels;
  paddingLabels?: PhiPaddingWidgetLabels;
  surfaceLabels?: PhiInspectorSurfaceLabels;
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  colorPickerLabels?: PhiColorPickerLabels;
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
};

/**
 * The frame around a Page band (SHELL.md "The Shell's frame for a Page band"), in the Region Inspector's
 * Surface section: on `header_main` and `footer_main` the Shell's default for the band beside it, on
 * `header_bottom` and `footer_top` the Page's switch -- from the Shell, off, or its own. Every other
 * Region draws nothing here.
 */
export function PhiRegionBandFrameFields({
  regionKey,
  regionConfig,
  regionSurface = null,
  rootSurface,
  shellFrame,
  disabled,
  onChange,
  labels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.bandFrame,
  paddingLabels,
  surfaceLabels,
  backgroundLabels,
  borderLabels,
  colorPickerLabels,
  renderMediaPicker,
}: PhiRegionBandFrameFieldsProps) {
  const hostsFrame = phiCmsRegionHostsPageBandFrame(regionKey);
  const takesFrame = phiCmsRegionTakesBandFrame(regionKey);
  if (!hostsFrame && !takesFrame) {
    return null;
  }
  const config = regionConfig ?? {};
  const isDisabled = disabled || !onChange;
  const configKey = hostsFrame ? "pageBandFrame" : "bandFrame";
  const stated = hostsFrame
    ? readQuietly(() => readPhiCmsRegionPageBandFrame(regionKey as PhiCmsRegionKey, config))
    : readQuietly(() => readPhiCmsRegionBandFrame(regionKey as PhiCmsRegionKey, config));
  const ownFrame = stated != null && stated !== "none" ? stated : undefined;
  const choice: PhiBandFrameChoice = hostsFrame
    ? (ownFrame ? "own" : "none")
    : stated === "none" ? "none" : ownFrame ? "own" : "shell";

  function write(next: "none" | PhiCmsPageBandFrame | undefined) {
    const nextConfig = { ...config };
    if (next === undefined) {
      delete nextConfig[configKey];
    } else {
      nextConfig[configKey] = next;
    }
    onChange?.(nextConfig);
  }

  /*
   * A new frame starts from a look: the Shell's where the Page trades it, a card where the Shell states
   * its first one. An empty Surface would frame the band with nothing to see.
   */
  function choose(next: PhiBandFrameChoice) {
    if (next === "shell") write(undefined);
    else if (next === "none") write(hostsFrame ? undefined : "none");
    else write(ownFrame ?? { surface: shellFrame?.surface ?? PHI_SURFACE_CARD });
  }

  function patchFrame(patch: Partial<PhiCmsPageBandFrame>) {
    if (!ownFrame) return;
    const next: PhiCmsPageBandFrame = { ...ownFrame, ...patch };
    if (next.inset && Object.keys(next.inset).length === 0) delete next.inset;
    if (!next.minHeight) delete next.minHeight;
    write(next);
  }

  const insetOptions = [
    ...(takesFrame ? [{ value: PHI_BAND_FRAME_INSET_UNSTATED, label: labels.fromShell }] : []),
    ...PHI_SPACING_SCALE_KEYS.map((key) => ({
      value: key,
      label: (paddingLabels?.scaleSizes ?? PHI_SPACING_SCALE_DEFAULT_LABELS)[key],
    })),
  ];
  const shellSummary = shellFrame ? labels.shellStates : labels.shellStatesNone;
  // Both paint where the band or its top Layout has a Surface of its own (F2): additive, so said here.
  const effective = hostsFrame ? null : resolvePhiCmsPageBandFrame(shellFrame, stated);
  const rootSurfaceValue = rootSurface != null && typeof rootSurface === "object" ? rootSurface as PhiSurface : null;
  const doubleCard = effective != null && (phiSurfaceDrawsChrome(regionSurface) || phiSurfaceDrawsChrome(rootSurfaceValue));

  return (
    <div style={{ display: "grid", gap: PHI_GAP_SM, width: "100%" }}>
      {hostsFrame
        ? renderPhiInspectorConfigField({
          field: {
            key: "pageBandFrameEnabled",
            type: "boolean",
            label: labels.shellEnabled,
            description: labels.shellDescription,
            heading: regionKey === "header_main" ? labels.shellBelow : labels.shellAbove,
          },
          value: choice === "own",
          defaultValue: false,
          config,
          disabled: isDisabled,
          onChange: (patch) => choose(patch.pageBandFrameEnabled === true ? "own" : "none"),
        })
        : renderPhiInspectorConfigField({
          field: {
            key: "bandFrameChoice",
            type: "choice",
            label: labels.title,
            description: shellSummary,
            options: [
              { value: "shell", label: labels.fromShell },
              { value: "none", label: labels.none },
              { value: "own", label: labels.own },
            ],
          },
          value: choice,
          defaultValue: "shell",
          config,
          disabled: isDisabled,
          onChange: (patch) => choose(patch.bandFrameChoice as PhiBandFrameChoice),
        })}
      {doubleCard ? <PhiAlertControl level="warning" title={labels.doubleCard} showIcon /> : null}
      {ownFrame ? (
        <>
          <PhiSurfaceControl
            disabled={isDisabled}
            value={ownFrame.surface}
            onChange={(surface) => patchFrame({ surface: surface ?? {} })}
            labels={surfaceLabels?.parts}
            backgroundLabels={backgroundLabels}
            borderLabels={borderLabels}
            colorPickerLabels={colorPickerLabels}
            renderMediaPicker={renderMediaPicker}
          />
          {PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES.map((side) => renderPhiInspectorConfigField({
            field: {
              key: `bandFrameInset-${side}`,
              type: "choice",
              label: labels[PHI_BAND_FRAME_INSET_LABEL_KEYS[side]],
              options: insetOptions,
            },
            value: ownFrame.inset?.[side] ?? (takesFrame ? PHI_BAND_FRAME_INSET_UNSTATED : "none"),
            defaultValue: takesFrame ? PHI_BAND_FRAME_INSET_UNSTATED : "none",
            config,
            disabled: isDisabled,
            onChange: (patch) => {
              const step = patch[`bandFrameInset-${side}`];
              const inset = { ...(ownFrame.inset ?? {}) };
              // Unstated is the Shell's on a Page's frame; on the Shell's own, `none` is the same as unstated.
              if (step == null || step === PHI_BAND_FRAME_INSET_UNSTATED || (hostsFrame && step === "none")) {
                delete inset[side];
              } else {
                inset[side] = step as NonNullable<PhiCmsPageBandFrame["inset"]>[PhiCmsPageBandFrameInsetSide];
              }
              patchFrame({ inset });
            },
          }))}
          {renderPhiInspectorConfigField({
            field: { key: "bandFrameMinHeight", type: "number", label: labels.minHeight, min: 0, step: 1, prefix: "px" },
            value: ownFrame.minHeight,
            defaultValue: undefined,
            config,
            disabled: isDisabled,
            onChange: (patch) => {
              const minHeight = patch.bandFrameMinHeight;
              patchFrame({ minHeight: typeof minHeight === "number" && minHeight > 0 ? minHeight : undefined });
            },
          })}
        </>
      ) : null}
    </div>
  );
}
