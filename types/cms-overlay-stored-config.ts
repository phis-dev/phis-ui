import { assertPhiSurfaceConfig } from "../components/widgets/config/parser-primitives";
import { createPhiConfigReader } from "../components/widgets/config/strict-config-reader";
import {
  isPhiCmsOverlayDeferredWhenClosed,
  parsePhiCmsOverlayConfig,
  type PhiCmsOverlayConfig,
  type PhiCmsOverlayType,
} from "./cms-overlay";

/*
 * The server's reading of a stored Overlay config: what is saved and what is rendered goes through here.
 * It is its own module so that the browser, which reads the same config with `parsePhiCmsOverlayConfig`,
 * does not carry the Surface check.
 */

/** `parsePhiCmsOverlayConfig` plus the check of what is inside `surface`. */
export function parseStoredPhiCmsOverlayConfig(
  rawConfig: Record<string, unknown>,
  overlayType: PhiCmsOverlayType = "modal",
): PhiCmsOverlayConfig {
  createPhiConfigReader(rawConfig).object("surface", assertPhiSurfaceConfig);
  return parsePhiCmsOverlayConfig(rawConfig, overlayType);
}

/** `isPhiCmsOverlayDeferredWhenClosed`, where a config the server refuses counts as deferred too. */
export function isStoredPhiCmsOverlayDeferredWhenClosed(overlay: {
  config: Record<string, unknown>;
  overlayType: PhiCmsOverlayType;
}): boolean {
  try {
    parseStoredPhiCmsOverlayConfig(overlay.config, overlay.overlayType);
  } catch {
    return true;
  }
  return isPhiCmsOverlayDeferredWhenClosed(overlay);
}
