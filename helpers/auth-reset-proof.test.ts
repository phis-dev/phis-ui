import { describe, expect, it } from "vitest";

import { shapePhiAuthResetConfirmBody } from "./auth-reset-proof";

describe("the reset confirmation's passkey proof", () => {
  it("is an object for Core, and absent where the Form holds none", () => {
    expect(shapePhiAuthResetConfirmBody({ token: "t", passkey: "{\"id\":\"a\"}" }))
      .toEqual({ body: { token: "t", passkey: { id: "a" } } });
    for (const passkey of [undefined, "", null]) {
      expect(shapePhiAuthResetConfirmBody({ token: "t", passkey })).toEqual({ body: { token: "t" } });
    }
  });

  it("is refused when unreadable", () => {
    expect(shapePhiAuthResetConfirmBody({ passkey: "{" })).toHaveProperty("error");
    expect(shapePhiAuthResetConfirmBody({ passkey: "1" })).toHaveProperty("error");
  });
});
