import { describe, expect, it } from "vitest";

import { PHI_FORM_UPLOAD_LABEL_KEYS } from "../forms/upload-field-keys";
import { readPhiFormUploadRefusalLabels } from "../forms/upload-field-refusal-labels";
import { PHI_MEDIA_UPLOAD_DEFAULT_LABELS } from "./media-upload-labels";
import { readPhiMediaUploadRefusalMessage } from "./media-upload-refusals";

describe("the upload refusals of a full library", () => {
  it("say apart that the Space is full and that the Site's storage is", () => {
    const space = readPhiMediaUploadRefusalMessage("media_quota_exceeded", PHI_MEDIA_UPLOAD_DEFAULT_LABELS);
    const site = readPhiMediaUploadRefusalMessage("site_media_quota_exceeded", PHI_MEDIA_UPLOAD_DEFAULT_LABELS);
    expect(site).toBe(PHI_MEDIA_UPLOAD_DEFAULT_LABELS.errorSiteQuotaExceeded);
    expect(site).not.toBe(space);
  });

  it("reach a Form's upload field under its own key", () => {
    const labels = readPhiFormUploadRefusalLabels({ [PHI_FORM_UPLOAD_LABEL_KEYS.errorSiteQuotaExceeded]: "Voll." });
    expect(readPhiMediaUploadRefusalMessage("site_media_quota_exceeded", labels)).toBe("Voll.");
    expect(readPhiFormUploadRefusalLabels(undefined).errorSiteQuotaExceeded)
      .toBe(PHI_MEDIA_UPLOAD_DEFAULT_LABELS.errorSiteQuotaExceeded);
  });
});
