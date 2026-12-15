import { describe, expect, it } from "vitest";

import { PHI_LOGIN_NEXT_PARAM, withPhiLoginNext } from "./login-href";

describe("withPhiLoginNext", () => {
  it("attaches the way back under the parameter the Login page reads", () => {
    expect(PHI_LOGIN_NEXT_PARAM).toBe("next");
    expect(withPhiLoginNext("/en/sign-in", "/download?beta=1")).toBe("/en/sign-in?next=%2Fdownload%3Fbeta%3D1");
  });

  it("extends an address that already has a query", () => {
    expect(withPhiLoginNext("/en/login?login=1", "/app")).toBe("/en/login?login=1&next=%2Fapp");
  });

  it("returns the plain address where there is no way back", () => {
    expect(withPhiLoginNext("/en/login", null)).toBe("/en/login");
    expect(withPhiLoginNext("/en/login", undefined)).toBe("/en/login");
    expect(withPhiLoginNext("/en/login", "")).toBe("/en/login");
  });

  it("never carries an address that leaves this Site", () => {
    expect(withPhiLoginNext("/en/login", "https://evil.example/")).toBe("/en/login");
    expect(withPhiLoginNext("/en/login", "//evil.example/x")).toBe("/en/login");
    expect(withPhiLoginNext("/en/login", "/\\evil.example")).toBe("/en/login");
  });
});
