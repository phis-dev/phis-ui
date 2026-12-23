"use client";

import { buildPhiMediaAssetContentDeliveryUrl, PhiMediaAssetFlags, PhiMediaAssetSource } from "../../../constants/media";
import { runPhiMediaUploadSession, type PhiMediaUploadInitOptions } from "../../../components/media/media-upload-flow";
import { buildPhiMediaRequestHeaders } from "../../../components/media/phi-media-request-headers";
import { adoptPhiThemeModuleBlocks, isPhiCoreThemeSet } from "../../../theme/phi-theme-adoption";
import { resolvePhiThemeEffectiveLogo, type PhiThemeComposition } from "../../../theme/phi-theme-composition";
import type { PhiThemeSetBlock } from "../../../theme/phi-theme-blocks";
import type { PhiSiteThemeBrand, PhiSiteThemeBrandLogo, PhiSiteThemeRoot } from "../../../types/site-theme";
import type { PhiMediaAssetTile } from "../../../types/media";

/**
 * Taking a ground a Module brought over into the Site's own record, pictures included.
 *
 * A ground a Module ships carries its look in the package, and a Site that merely follows that ground
 * needs nothing else: the Module delivers it, and switching the Module off takes the look with it,
 * which is what somebody switching it off asked for.
 *
 * Saving the Theme is the moment that changes. Somebody who saves has decided to keep what they see,
 * and a look somebody decided on should not depend on a package staying installed. So a draft that
 * resolves to a Module's blocks takes them over on the way to the server -- `adoptPhiThemeModuleBlocks`
 * copies palette, style tokens, the font families and the ground's background, Chrome and Shadow of
 * both modes into the record -- and every picture that is still the Module's goes into the Media library, with the draft
 * pointing at the Asset from then on. The Site owns it; the Module is out of the picture. Copying the
 * frame and the colour along with the picture is what keeps the look from coming apart halfway when the
 * Module is switched off.
 *
 * Only on a draft save, never on a keystroke: a draft in memory is somebody thinking out loud, and an
 * upload for every intermediate state would fill the library with pictures nobody chose. The upload
 * goes through the ordinary session, so quota, sniffing and the checksum that recognises a duplicate
 * all apply -- saving the same ground twice does not leave two copies.
 */

/** What the Theme may carry as a picture, narrowed to the fields this touches. */
type ThemeImageBase = {
  kind?: string;
  sourceKind?: string;
  sourceUrl?: string;
  assetId?: number | null;
  [key: string]: unknown;
};

export type PhiThemeImageMaterializeResult<T> = {
  theme: T;
  /** The Assets created on the way, newest first, for a caller that wants to say what happened. */
  assetIds: readonly number[];
};

/**
 * Whether this picture still belongs to whoever shipped it.
 *
 * Two shapes qualify: a data URL, which is how a Module carries a picture inside its code, and a path
 * on this origin, which is how a Module's file would be served once packages may ship files. Anything
 * else is either already an Asset or a picture on somebody else's server, and neither is ours to copy.
 */
function isPhiThemeModuleImage(base: ThemeImageBase | null | undefined) {
  if (!base || base.kind !== "image" || base.sourceKind === "asset") return false;
  return isPhiThemeCarriedSource(base.sourceUrl);
}

function isPhiThemeCarriedSource(source: unknown): source is string {
  if (typeof source !== "string") return false;
  /*
   * A path on this origin starts with one slash and nothing slash-like after it: `//host/x` is a
   * scheme-relative address, and `/\host/x` is the same thing once a browser has normalised the
   * backslash. Either would have been fetched from somebody else's server and copied into the
   * library as if the Module had shipped it.
   */
  return source.startsWith("data:image/") || /^\/(?![\\/])/u.test(source);
}

function readPhiDataUrlContentType(source: string) {
  const match = source.match(/^data:([^;,]+)[;,]/);
  return match?.[1] ?? "image/jpeg";
}

function buildPhiThemeImageFileName(contentType: string, hint: string) {
  const extension = contentType.split("/")[1]?.split("+")[0] ?? "jpg";
  const stem = hint.replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `${stem || "theme-ground"}.${extension === "jpeg" ? "jpg" : extension}`;
}

async function readPhiThemeImageFile(source: string, hint: string) {
  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`Could not read the Theme picture (${response.status}).`);
  }
  const blob = await response.blob();
  const contentType = blob.type || readPhiDataUrlContentType(source);
  return new File([blob], buildPhiThemeImageFileName(contentType, hint), { type: contentType });
}

async function isPhiThemeSameContent(deliveryUrl: string, bytes: Uint8Array) {
  const response = await fetch(deliveryUrl, { credentials: "include" });
  if (!response.ok) return false;
  const held = new Uint8Array(await response.arrayBuffer());
  return held.length === bytes.length && held.every((byte, index) => byte === bytes[index]);
}

/**
 * The Asset the library already holds for this picture, or null.
 *
 * A Theme record that does not name the Asset yet -- the published one, or a draft taken back -- brings
 * the same picture to every save, and the upload would only be refused as a duplicate. The name is what
 * the list can be asked for; the bytes are what decides.
 */
async function findPhiThemeImageAsset(file: File): Promise<number | null> {
  const search = new URLSearchParams({ q: file.name, page: "1", pageSize: "20" });
  const response = await fetch(`/api/site/media?${search.toString()}`, {
    cache: "no-store",
    credentials: "include",
    headers: buildPhiMediaRequestHeaders({ Accept: "application/json" }),
  });
  if (!response.ok) return null;
  const listing = await response.json() as { assets?: PhiMediaAssetTile[] };
  const candidates = (listing.assets ?? []).filter((asset) => asset.originalName === file.name);
  if (candidates.length === 0) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  for (const asset of candidates) {
    if (await isPhiThemeSameContent(asset.deliveryUrl, bytes)) return asset.id;
  }
  return null;
}

/** The Asset for a picture the Theme brings: the one already in the library, or a new upload. */
async function storePhiThemeImageFile(file: File, options: PhiMediaUploadInitOptions) {
  return await findPhiThemeImageAsset(file)
    ?? (await runPhiMediaUploadSession(file, undefined, options)).asset.id;
}

async function uploadPhiThemeImage(source: string, hint: string) {
  const file = await readPhiThemeImageFile(source, hint);
  /*
   * Flagged as a background here rather than by whoever saved the Theme.
   *
   * This is the one moment the library gains a picture nobody picked out of it: a ground arrives because
   * a Theme was saved, and it is a background by the only use it has ever had. The Background Control
   * lists what carries the flag, so a ground that arrived without it would be invisible in the very
   * place it belongs -- and the Control has no upload of its own to put it right.
   */
  return storePhiThemeImageFile(file, {
    presentationFlags: PhiMediaAssetFlags.Background,
    meta: { source: PhiMediaAssetSource.ThemeGround },
  });
}

/**
 * Takes a Module's blocks over and rewrites every picture that is still the Module's into one the
 * Site owns.
 *
 * The two modes are handled separately and both are uploaded, because a Site that keeps only the light
 * half of a look it saved would lose the dark one the day the Module goes. Whatever else the base
 * carries -- position, size, a focal rectangle somebody set -- travels along untouched. A Theme on a
 * core ground is left following it; the core picture stays inline and is never uploaded.
 */
export async function materializePhiThemeModuleBlocks<T extends { root?: PhiSiteThemeRoot | null }>(
  source: T,
  composition: Pick<PhiThemeComposition, "palette" | "style" | "ground" | "fonts">,
): Promise<PhiThemeImageMaterializeResult<T>> {
  const theme = adoptPhiThemeModuleBlocks(source, composition);
  /*
   * The record's own ground, not the effective one. A Module's pictures are already in the record by
   * now -- the adoption put them there -- and a core ground's picture must stay where it is: the core
   * ground carries an inline picture of its own, and a Site that merely follows it must not end up
   * owning a copy in its Media library for having saved a colour. What is uploaded is therefore
   * exactly what the record holds: a Module's picture taken over, or one an author pasted.
   */
  const background = theme.root?.background;
  if (!background) return { theme, assetIds: [] };

  const assetIds: number[] = [];
  const modes = ["light", "dark"] as const;
  const nextBackground: Record<string, unknown> = { ...background };
  const uploadedBySource = new Map<string, number>();
  const moduleSources = modes.map((mode) => {
    const base = background[mode]?.base as ThemeImageBase | undefined;
    return isPhiThemeModuleImage(base) && base ? String(base.sourceUrl) : null;
  });
  const sharedPicture = moduleSources[0] !== null && moduleSources[0] === moduleSources[1];

  for (const mode of modes) {
    const entry = background[mode];
    const base = entry?.base as ThemeImageBase | undefined;
    if (!isPhiThemeModuleImage(base) || !base) continue;

    const source = String(base.sourceUrl);
    /*
     * The same picture in both modes is one upload. The server would recognise the duplicate by its
     * checksum anyway, but sending it twice to be told so is a waste of the author's wait.
     *
     * Named after the ground it came from, because that is how somebody looking for it in the Media
     * library will think of it: "mountain-forest-bg", or "-light" and "-dark" where the two modes are
     * two pictures. A name that only said "theme ground" would fit every picture this ever uploads.
     */
    const assetId = uploadedBySource.get(source)
      ?? await uploadPhiThemeImage(source, `${composition.ground.key}-bg${sharedPicture ? "" : `-${mode}`}`);
    if (!uploadedBySource.has(source)) {
      uploadedBySource.set(source, assetId);
      assetIds.push(assetId);
    }

    const nextBase = { ...base, sourceKind: "asset", assetId };
    delete nextBase.sourceUrl;
    nextBackground[mode] = { ...entry, base: nextBase };
  }

  if (assetIds.length === 0) return { theme, assetIds: [] };

  return {
    assetIds,
    theme: {
      ...theme,
      root: { ...(theme.root ?? {}), background: nextBackground },
    } as T,
  };
}

/**
 * Takes the Logo a Theme shows into the Site's record, every picture into the Media library.
 *
 * A Module's Set is taken over; the core Set is followed and never copied, the same rule every other
 * part already follows. The Logo used to be the exception, because the core Set carried the house
 * wordmark and a Site that saved a Theme showing it had decided to keep it. What it carries now is a
 * placeholder reading "your logo", and taking that over would upload a blank into the Media library and
 * nail it to the record as an Asset -- a Site would own a picture nobody chose, and would keep it the
 * day it followed a Set that has a real one.
 *
 * Both modes are taken, including one the author never switched to -- a Site that kept only the light
 * Logo would change its dark one the day its Set does. What the record already holds stays; a mode set
 * to "none" stays none.
 *
 * Only a picture still carried inline or served from this origin is uploaded, the same rule the ground
 * follows. The same picture in both modes is one upload.
 */
export async function materializePhiThemeBrandLogo<T extends { brand?: PhiSiteThemeBrand | null }>(
  theme: T,
  markSet: PhiThemeSetBlock,
): Promise<T> {
  // A core Set offers nothing to take, so only its Logo drops out here; what the author set is still theirs.
  const offered = isPhiCoreThemeSet(markSet) ? { ...markSet, logo: null } : markSet;
  const logos = resolvePhiThemeEffectiveLogo(theme.brand?.logo, offered);
  if (!logos.light && !logos.dark) return theme;

  const uploadedBySource = new Map<string, number>();
  const sharedPicture = logos.light?.sourceKind === "url" && logos.dark?.sourceKind === "url"
    && logos.light.sourceUrl === logos.dark.sourceUrl;
  const next: { light?: PhiSiteThemeBrandLogo; dark?: PhiSiteThemeBrandLogo } = {};

  for (const mode of ["light", "dark"] as const) {
    const logo = logos[mode];
    if (!logo) continue;
    if (logo.sourceKind !== "url" || !isPhiThemeCarriedSource(logo.sourceUrl)) {
      next[mode] = logo;
      continue;
    }

    const source = logo.sourceUrl;
    let assetId = uploadedBySource.get(source);
    if (assetId === undefined) {
      const file = await readPhiThemeImageFile(source, `${markSet.key}-logo${sharedPicture ? "" : `-${mode}`}`);
      assetId = await storePhiThemeImageFile(file, {
        meta: { source: PhiMediaAssetSource.ThemeBrandLogo },
      });
      uploadedBySource.set(source, assetId);
    }
    next[mode] = { sourceKind: "asset", assetId, url: buildPhiMediaAssetContentDeliveryUrl(assetId) };
  }

  return { ...theme, brand: { ...(theme.brand ?? {}), logo: next } };
}

/**
 * Takes the Signet a Theme wears into the Site's record, the picture into the Media library.
 *
 * The Logo's rule, for the mark the browser tab wears: a Module's Set is taken over, the core Set is
 * followed and never copied, and a Site that saved has decided to keep what it saw. From then on the
 * record names an Asset, the Site delivers it at a real address like any other picture of its own, and
 * switching the Module off no longer blanks the tab.
 *
 * What is taken is a picture still carried inline or served from this origin -- the record's own
 * `url` Signet, or, where the record says nothing, the followed Set's. A Signet that is already an
 * Asset stays; an address on somebody else's server is neither fetched nor copied. There is no picker
 * for it: the Theme editor offers no Signet field, and this is the only way one enters the record.
 */
export async function materializePhiThemeBrandSignet<T extends { brand?: PhiSiteThemeBrand | null }>(
  theme: T,
  markSet: PhiThemeSetBlock,
): Promise<T> {
  const authored = theme.brand?.signet;
  if (authored?.sourceKind === "asset") return theme;
  // A core Set offers nothing to take, like its Logo; what the author set is still theirs.
  const offered = isPhiCoreThemeSet(markSet) ? null : markSet.signet;
  const source = authored?.sourceKind === "url"
    ? authored.sourceUrl
    : typeof offered === "string" && offered.startsWith("data:image/") ? offered : null;
  if (!isPhiThemeCarriedSource(source)) return theme;

  const file = await readPhiThemeImageFile(source, `${markSet.key}-signet`);
  const assetId = await storePhiThemeImageFile(file, {
    meta: { source: PhiMediaAssetSource.ThemeBrandSignet },
  });
  return {
    ...theme,
    brand: {
      ...(theme.brand ?? {}),
      signet: { sourceKind: "asset", assetId, url: buildPhiMediaAssetContentDeliveryUrl(assetId) },
    },
  };
}
