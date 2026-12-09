import { describe, expect, it } from "vitest";

import { shapePhiAuthPasskeyRegistrationBody } from "./auth-passkey-registration";

describe("a passkey registration through the Form relay", () => {
  it("reads the credential's JSON text back into the object Core takes", () => {
    expect(shapePhiAuthPasskeyRegistrationBody({ response: "{\"id\":\"abc\"}", label: "MacBook" }))
      .toEqual({ body: { response: { id: "abc" }, label: "MacBook" } });
  });

  it("refuses a registration without a readable credential", () => {
    expect(shapePhiAuthPasskeyRegistrationBody({ label: "MacBook" })).toHaveProperty("error");
    expect(shapePhiAuthPasskeyRegistrationBody({ response: "{" })).toHaveProperty("error");
    expect(shapePhiAuthPasskeyRegistrationBody({ response: "[1]" })).toHaveProperty("error");
  });
});
