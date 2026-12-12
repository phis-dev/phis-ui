import { describe, expect, it } from "vitest";

import { PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS } from "../../../../../constants/media-library-provider-keys";
import { parsePhiCmsGalleryWidgetConfig } from "./config";

/**
 * Reading a stored Gallery, strictly.
 *
 * A Widget that renders past a value it does not understand hides the mistake: the page comes up,
 * nothing reports an error, and the picture wall simply does something other than what somebody
 * wrote. Absent is the one thing that is not a mistake -- a key nobody wrote leaves the decision to
 * the defaults.
 */

describe("what a Gallery accepts", () => {
  it("takes a written-out configuration as written", () => {
    expect(parsePhiCmsGalleryWidgetConfig({
      source: { providerKey: PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.folderImages, params: { folderId: "7", sort: "name_asc" } },
      variantKey: 5,
      preview: true,
      visibleCount: 3,
      transition: "diagonal",
      durationMs: 480,
      easing: "ease-out",
      lookahead: 2,
      mountPolicy: "eager",
      fit: "contain",
      controls: "dots",
      loop: true,
      autoplayMs: 5000,
    })).toMatchObject({
      source: { providerKey: PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.folderImages, params: { folderId: "7", sort: "name_asc" } },
      variantKey: 5,
      preview: true,
      visibleCount: 3,
      transition: "diagonal",
      durationMs: 480,
      easing: "ease-out",
      lookahead: 2,
      mountPolicy: "eager",
      fit: "contain",
      controls: "dots",
      loop: true,
      autoplayMs: 5000,
    });
  });

  it("reads the field of the page record that takes the Folder's place", () => {
    expect(parsePhiCmsGalleryWidgetConfig({ recordField: "pictures" }).recordField).toBe("pictures");
    expect(parsePhiCmsGalleryWidgetConfig({}).recordField).toBeUndefined();
    expect(() => parsePhiCmsGalleryWidgetConfig({ recordField: 3 })).toThrow(/Invalid Gallery recordField/);
  });

  it("reads preload as a flag, absent when never written, strictly otherwise", () => {
    expect(parsePhiCmsGalleryWidgetConfig({ preload: true }).preload).toBe(true);
    expect(parsePhiCmsGalleryWidgetConfig({ preload: false }).preload).toBe(false);
    expect(parsePhiCmsGalleryWidgetConfig({}).preload).toBeUndefined();
    expect(() => parsePhiCmsGalleryWidgetConfig({ preload: "yes" })).toThrow(/Invalid Gallery preload/);
  });

  it("leaves out what was never written, so the defaults still decide", () => {
    const parsed = parsePhiCmsGalleryWidgetConfig({});
    expect(parsed.source).toBeNull();
    expect(parsed.variantKey).toBeUndefined();
    expect(parsed.transition).toBeUndefined();
    expect(parsed.durationMs).toBeUndefined();
    // Except the one that has a real default rather than an absence.
    expect(parsed.mountPolicy).toBe("lazy-keep");
  });

  it("brings a duration into range, because the bounds are what the setting means", () => {
    expect(parsePhiCmsGalleryWidgetConfig({ durationMs: 5 }).durationMs).toBe(100);
    expect(parsePhiCmsGalleryWidgetConfig({ durationMs: 9_000_000 }).durationMs).toBe(600_000);
  });

  it("reads zero autoplay as not moving on its own", () => {
    // The one number below the floor that means something, so it is not lifted to it.
    expect(parsePhiCmsGalleryWidgetConfig({ autoplayMs: 0 }).autoplayMs).toBeUndefined();
  });
});

describe("what a Gallery refuses", () => {
  it("refuses the mount policy word that changed meaning", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ mountPolicy: "keep" }))
      .toThrow(/Invalid Phi CMS mount policy/);
  });

  it("names the setting it could not read", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ transition: "flip" }))
      .toThrow(/Invalid Gallery transition/);
    expect(() => parsePhiCmsGalleryWidgetConfig({ fit: "fill" }))
      .toThrow(/Invalid Gallery fit/);
    expect(() => parsePhiCmsGalleryWidgetConfig({ controls: "buttons" }))
      .toThrow(/Invalid Gallery controls/);
  });

  it("refuses a count that is not one", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ visibleCount: 0 }))
      .toThrow(/at least 1/);
    expect(() => parsePhiCmsGalleryWidgetConfig({ visibleCount: 2.5 }))
      .toThrow(/whole number/);
    expect(() => parsePhiCmsGalleryWidgetConfig({ lookahead: -1 }))
      .toThrow(/at least 0/);
  });

  it("reads pictures from a Folder and nothing else", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ source: { providerKey: "@phis/ui/records/content-entry", params: {} } }))
      .toThrow(/Invalid Gallery source/);
  });

  it("refuses a rendition it does not offer", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ variantKey: "huge" }))
      .toThrow(/Invalid Gallery variantKey/);
  });

  it("refuses a flag that is not one", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ loop: "yes" })).toThrow(/true or false/);
  });
});

describe("the thumbnails option", () => {
  it("reads true and false as written, and leaves absent absent", () => {
    expect(parsePhiCmsGalleryWidgetConfig({ thumbnails: true }).thumbnails).toBe(true);
    expect(parsePhiCmsGalleryWidgetConfig({ thumbnails: false }).thumbnails).toBe(false);
    expect("thumbnails" in parsePhiCmsGalleryWidgetConfig({})).toBe(false);
  });

  it("refuses anything that is not a flag", () => {
    expect(() => parsePhiCmsGalleryWidgetConfig({ thumbnails: "yes" })).toThrow(/Invalid Gallery thumbnails/);
  });
});
