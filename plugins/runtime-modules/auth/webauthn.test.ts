import { describe, expect, it } from "vitest";

import {
  decodePhiBase64Url,
  encodePhiBase64Url,
  readPhiPasskeyCreationOptions,
  readPhiPasskeyRequestOptions,
} from "./webauthn";

const bytes = (buffer: ArrayBuffer | BufferSource) => Array.from(new Uint8Array(buffer as ArrayBuffer));

describe("the passkey ceremony's JSON", () => {
  it("turns base64url into bytes and back, without padding", () => {
    const value = new Uint8Array([251, 255, 0, 1, 62, 63]);
    const text = encodePhiBase64Url(value);
    expect(text).toBe("-_8AAT4_");
    expect(bytes(decodePhiBase64Url(text))).toEqual(Array.from(value));
  });

  it("reads Core's creation options into buffers where the browser has no converter", () => {
    const options = readPhiPasskeyCreationOptions({
      challenge: "AQID",
      rp: { id: "example.test", name: "Example" },
      user: { id: "BAU", name: "a@example.test", displayName: "a@example.test" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: [{ type: "public-key", id: "Bgc" }],
    });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(bytes(options.user.id)).toEqual([4, 5]);
    expect(options.excludeCredentials?.map((entry) => bytes(entry.id))).toEqual([[6, 7]]);
    expect(options.rp).toEqual({ id: "example.test", name: "Example" });
  });

  it("reads request options with no allowCredentials, as a passwordless sign-in has none", () => {
    const options = readPhiPasskeyRequestOptions({ challenge: "AQID", rpId: "example.test", userVerification: "required" });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(options.allowCredentials).toBeUndefined();
    expect(options.userVerification).toBe("required");
  });
});
