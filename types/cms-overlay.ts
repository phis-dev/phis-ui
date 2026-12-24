import type { PhiCmsInstanceId } from "./cms-instance-id";
import { readPhiDialogHeaderTabsBinding } from "../helpers/read-dialog-header-tabs";
import { isPhiRecord } from "../helpers/is-record";
import type { PhiCmsContainerChromeConfig } from "./cms-container";
import { createPhiConfigReader, type PhiConfigReader } from "../components/widgets/config/strict-config-reader";
import { readPhiSurface } from "./surface";
import type { PhiSignalRouteSet } from "./signals";
import { readPhiConfigSignalRoutes } from "../components/widgets/config/signal-routes-config";
import {
  readPhiCmsMountPolicy,
  type PhiCmsMountPolicy,
} from "./cms-mount-policy";
import type { PhiRenderableBlockSize } from "./renderable-block";
import { normalizePhiRenderableBlockSize } from "../helpers/renderable-block-normalizers";
import { readPhiControlSize, type PhiControlSize } from "./control";
import { PhiCmsFlags } from "@phis/contracts/cms";
import { hasPhiFlag, readPhiFlags } from "../helpers/flags";

export const PHI_CMS_OVERLAY_TYPES = ["modal", "drawer"] as const;
export type PhiCmsOverlayType = (typeof PHI_CMS_OVERLAY_TYPES)[number];
export const PHI_OVERLAY_FOOTER_PRESENTATIONS = ["none", "actions", "custom"] as const;
export type PhiOverlayFooterPresentation = (typeof PHI_OVERLAY_FOOTER_PRESENTATIONS)[number];

export const PHI_CMS_OVERLAY_MASK_APPEARANCES = ["transparent", "normal", "blurred"] as const;
export type PhiCmsOverlayMaskAppearance = (typeof PHI_CMS_OVERLAY_MASK_APPEARANCES)[number];

/**
 * The stored mask: how it is drawn. Whether it stops the pointer and whether a click on it closes the
 * Overlay are the Overlay's `flags` (`MaskPassesPointer`, `MaskKeepsOpen`), read into
 * `PhiOverlayMaskBehaviour` for the Controls.
 */
export type PhiCmsOverlayMaskConfig = {
  appearance: PhiCmsOverlayMaskAppearance;
};

/** The mask as a Control is handed it: its look and the two answers the flags give. */
export type PhiOverlayMaskBehaviour = PhiCmsOverlayMaskConfig & {
  allowOutsideInteraction: boolean;
  closable: boolean;
};

/** Whether a Drawer pushes a nested one aside, and how far when it says. */
export type PhiOverlayPushBehaviour = boolean | { distance: PhiCmsOverlaySize };

/** One length, a bare number in pixels: how far a pushing Drawer moves the one beneath. */
export type PhiCmsOverlaySize = string | number;

export const PHI_OVERLAY_CLOSE_SOURCES = ["close-button", "mask", "escape"] as const;
export type PhiOverlayCloseSource = (typeof PHI_OVERLAY_CLOSE_SOURCES)[number];
export type PhiOverlayCloseRequest = {
  source: PhiOverlayCloseSource;
};

type PhiOverlayChromeConfig = Omit<
  PhiCmsContainerChromeConfig,
  "padding" | "paddingTop" | "paddingRight" | "paddingBottom" | "paddingLeft"
>;

/** The canonical dialog Header's navigation and the Body Stack it controls. */
export type PhiDialogHeaderTabsBinding = {
  tabsWidgetId: PhiCmsInstanceId;
  stackLayoutNodeId: PhiCmsInstanceId;
  label: string;
};

export type PhiCmsOverlayConfig = PhiOverlayChromeConfig & {
  title: string | null;
  headerTabs: PhiDialogHeaderTabsBinding | null;
  controlSize?: PhiControlSize;
  /**
   * The Overlay's yes-or-no answers as `PhiCmsFlags` bits: `NoCloseButton`, `NoEscapeClose`, `Centered`,
   * `Resizable`, `Push`, `MaskPassesPointer`, `MaskKeepsOpen`. Unset is the plain Overlay;
   * `resolvePhiCmsOverlayBehaviour` reads them into what the Controls take.
   */
  flags: number;
  mountPolicy: PhiCmsMountPolicy;
  mask: PhiCmsOverlayMaskConfig;
  /**
   * The Overlay's geometry, stated as a block states it (`size`, `minSize`, `maxSize`, each a
   * `{ width?, height? }` pair read by `normalizePhiRenderableBlockSize`) and drawn through
   * `resolvePhiRenderableBlockGeometry`. One value per axis, as a Region's own geometry: the room an
   * Overlay is offered is the viewport, and a Modal that hangs on the window says so with a `maxSize` in
   * `vw`, not with a profile. A Modal reads both axes; a Drawer the one it opens along -- `width` at
   * `left`/`right`, `height` at `top`/`bottom` (OVERLAYS.md, "Presentation config").
   */
  size?: PhiRenderableBlockSize;
  minSize?: PhiRenderableBlockSize;
  maxSize?: PhiRenderableBlockSize;
  placement: "top" | "right" | "bottom" | "left";
  /** How far a pushing Drawer (`Push`) moves the one beneath; unset leaves it the Control's distance. */
  pushDistance?: PhiCmsOverlaySize;
  closeMode: "immediate" | "request";
  /**
   * Which Table action this Overlay opens for, when it is opened by one.
   *
   * A Table announces every action on one channel and names the action in the message. An Overlay that
   * subscribes to that channel would otherwise open for all of them -- test and delete included -- so
   * the only way to point a row at a dialog was a Controller whose whole job was to forward one signal.
   *
   * The Form and Record Widgets already answer this question with a field of this name and read it the
   * same way: the `open` route fires only when `actionKey` matches. An Overlay filling itself from a
   * Table sits beside a Widget doing the same thing, so it asks in the same words.
   *
   * Only an `open` route carried on the Table's own action channel is filtered. An Overlay opened the
   * ordinary way -- a `dialog` route with no value -- never consults this.
   */
  openActionKey: string | null;
  signalRoutes: PhiSignalRouteSet | null;
};

function readLength(value: unknown) {
  return (typeof value === "number" && Number.isFinite(value)) || typeof value === "string" ? value : undefined;
}

/** `size`, `minSize` or `maxSize`: a bare length (the width) or `{ width?, height? }`, one length per axis. */
function readSizePair(reader: PhiConfigReader, key: string): PhiRenderableBlockSize | undefined {
  if (!isPhiRecord(reader.record[key])) {
    return normalizePhiRenderableBlockSize(reader.value(key, "a length or { width, height }", readLength));
  }
  reader.object(key, (pair) => {
    for (const axis of Object.keys(pair.record)) {
      if (axis !== "width" && axis !== "height") pair.fail(axis, "no field besides width and height");
      pair.value(axis, "a length", readLength);
    }
  });
  return normalizePhiRenderableBlockSize(reader.record[key]);
}

/**
 * What the Overlay's flags say, in the words the Controls take.
 *
 * The bits name the departure from the plain Overlay (a close button, Escape closes, the mask stops the
 * pointer and closes on a click), so an unset flag set reads as every default at once.
 */
export function resolvePhiCmsOverlayBehaviour(config: Pick<PhiCmsOverlayConfig, "flags" | "mask" | "pushDistance">) {
  const push: PhiOverlayPushBehaviour = hasPhiFlag(config.flags, PhiCmsFlags.Push)
    ? (config.pushDistance === undefined ? true : { distance: config.pushDistance })
    : false;
  const mask: PhiOverlayMaskBehaviour = {
    appearance: config.mask.appearance,
    allowOutsideInteraction: hasPhiFlag(config.flags, PhiCmsFlags.MaskPassesPointer),
    closable: !hasPhiFlag(config.flags, PhiCmsFlags.MaskKeepsOpen),
  };
  return {
    closable: !hasPhiFlag(config.flags, PhiCmsFlags.NoCloseButton),
    keyboard: !hasPhiFlag(config.flags, PhiCmsFlags.NoEscapeClose),
    centered: hasPhiFlag(config.flags, PhiCmsFlags.Centered),
    resizable: hasPhiFlag(config.flags, PhiCmsFlags.Resizable),
    push,
    mask,
  };
}

export function isPhiCmsOverlayType(value: unknown): value is PhiCmsOverlayType {
  return typeof value === "string" && (PHI_CMS_OVERLAY_TYPES as readonly string[]).includes(value);
}

export function readPhiOverlayCloseRequest(value: unknown): PhiOverlayCloseRequest | null {
  if (!isPhiRecord(value)) return null;
  const record = value as Record<string, unknown>;
  const source = record.source;
  if (!(PHI_OVERLAY_CLOSE_SOURCES as readonly unknown[]).includes(source)) return null;
  return {
    source: source as PhiOverlayCloseSource,
  };
}

/**
 * A stored Overlay config, read strictly (`strict-config-reader.ts`): an absent value takes the default,
 * a present and wrong one is a `PhiConfigError` naming the field.
 *
 * Except inside `surface`, of which only "an object" is asked here: the browser reads the config with this,
 * and the check of the Surface's parts is the server's (`parseStoredPhiCmsOverlayConfig`,
 * `cms-overlay-stored-config.ts`), on save and at render.
 */
export function parsePhiCmsOverlayConfig(
  rawConfig: Record<string, unknown>,
  overlayType: PhiCmsOverlayType = "modal",
): PhiCmsOverlayConfig {
  const reader = createPhiConfigReader(rawConfig);
  const headerTabs = reader.value("headerTabs", "tabsWidgetId, stackLayoutNodeId and label, and nothing else", (value) => {
    try {
      return readPhiDialogHeaderTabsBinding(value) ?? undefined;
    } catch {
      return undefined;
    }
  });
  const controlSize = reader.value("controlSize", '"small", "medium" or "large"', readPhiControlSize);
  const pushDistance = reader.value("pushDistance", "a length", readLength);
  reader.object("surface", () => null);
  return {
    headerTabs: headerTabs ?? null,
    title: reader.string("title")?.trim() || null,
    // The Modal's width step; a Drawer is sized by `size` alone.
    controlSize: overlayType === "modal" ? controlSize : undefined,
    flags: readPhiFlags(rawConfig.flags),
    // An Overlay is shut far more often than it is open, so the cheap end is the right default.
    mountPolicy: readPhiCmsMountPolicy(rawConfig.mountPolicy, "remount"),
    mask: reader.object("mask", (mask) => ({
      appearance: mask.oneOf("appearance", PHI_CMS_OVERLAY_MASK_APPEARANCES) ?? "normal",
    })) ?? { appearance: "normal" },
    size: readSizePair(reader, "size"),
    minSize: readSizePair(reader, "minSize"),
    maxSize: readSizePair(reader, "maxSize"),
    placement: reader.oneOf("placement", ["top", "right", "bottom", "left"] as const) ?? "right",
    pushDistance: typeof pushDistance === "string" ? pushDistance.trim() : pushDistance,
    closeMode: reader.oneOf("closeMode", ["immediate", "request"] as const) ?? "immediate",
    openActionKey: reader.string("openActionKey")?.trim() || null,
    surface: readPhiSurface(rawConfig.surface),
    signalRoutes: readPhiConfigSignalRoutes(rawConfig),
  };
}

/**
 * Whether an Area Overlay ships closed, without its zones, and asks for them on first open.
 *
 * Every policy but `eager` does: `eager` means the content is mounted before anybody opens it. The
 * Overlay renderer decides by this which zones to leave out of the page, and the Controller
 * materialization decides by the same answer which Controllers to leave out of the Area -- the ones the
 * zones bring along when they arrive (`next/overlay-zones.tsx`).
 *
 * An Overlay whose config cannot be read is not drawn at all, so it counts as deferred: nothing of it is
 * mounted with the page, and `PhiCmsOverlayRenderer` says why in its place.
 */
export function isPhiCmsOverlayDeferredWhenClosed(overlay: {
  config: Record<string, unknown>;
  overlayType: PhiCmsOverlayType;
}): boolean {
  try {
    return parsePhiCmsOverlayConfig(overlay.config, overlay.overlayType).mountPolicy !== "eager";
  } catch {
    return true;
  }
}
