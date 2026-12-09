import { describe, expect, it } from "vitest";

import { PHI_CALLING_CODES } from "../constants/calling-codes";
import { PHI_ISO_3166_ALPHA2_CODES } from "../constants/countries";
import {
  isPhiPhoneNumber,
  parsePhiPhoneNumber,
  phiCountryFlag,
  readPhiLocaleCountry,
  readPhiPhoneInput,
  serializePhiPhoneNumber,
} from "./phone-number";

describe("calling codes", () => {
  it("belong to countries of the list, as digits", () => {
    const known = new Set<string>(PHI_ISO_3166_ALPHA2_CODES);
    for (const [country, code] of Object.entries(PHI_CALLING_CODES)) {
      expect(known.has(country), country).toBe(true);
      expect(code, country).toMatch(/^[1-9]\d{0,2}$/u);
    }
  });

  it("are prefix-free, so the longest match is the only one", () => {
    const codes = [...new Set(Object.values(PHI_CALLING_CODES))];
    for (const a of codes) for (const b of codes) if (a !== b) expect(b.startsWith(a), `${a} ${b}`).toBe(false);
  });

  it("draw a flag from the two letters", () => {
    expect(phiCountryFlag("CH")).toBe("\u{1F1E8}\u{1F1ED}");
  });
});

describe("parsing a phone number", () => {
  it("splits E.164 at the longest known calling code", () => {
    expect(parsePhiPhoneNumber("+41791234567")).toEqual({ country: "CH", national: "791234567" });
    expect(parsePhiPhoneNumber("+353861234567")).toEqual({ country: "IE", national: "861234567" });
    expect(parsePhiPhoneNumber("+4915112345678")).toEqual({ country: "DE", national: "15112345678" });
  });

  it("takes the preferred country of a shared code, else the primary one", () => {
    expect(parsePhiPhoneNumber("+12025550123")).toEqual({ country: "US", national: "2025550123" });
    expect(parsePhiPhoneNumber("+12025550123", "CA")).toEqual({ country: "CA", national: "2025550123" });
    expect(parsePhiPhoneNumber("+79161234567")).toEqual({ country: "RU", national: "9161234567" });
    expect(parsePhiPhoneNumber("+79161234567", "KZ").country).toBe("KZ");
    expect(parsePhiPhoneNumber("+447911123456").country).toBe("GB");
    expect(parsePhiPhoneNumber("+447911123456", "JE").country).toBe("JE");
    expect(parsePhiPhoneNumber("+447911123456", "CH").country).toBe("GB");
  });

  it("keeps all digits of a number without + as national, with the default country", () => {
    expect(parsePhiPhoneNumber("079 123 45 67", "CH")).toEqual({ country: "CH", national: "0791234567" });
    expect(parsePhiPhoneNumber("0791234567")).toEqual({ country: null, national: "0791234567" });
  });

  it("reads empty as nothing", () => {
    expect(parsePhiPhoneNumber(undefined, "CH")).toEqual({ country: "CH", national: "" });
    expect(parsePhiPhoneNumber("", null)).toEqual({ country: null, national: "" });
  });
});

describe("serialising a phone number", () => {
  it("writes E.164 without spaces, and nothing for no digits", () => {
    expect(serializePhiPhoneNumber("CH", "79 123 45 67")).toBe("+41791234567");
    expect(serializePhiPhoneNumber("CH", "")).toBeUndefined();
    expect(serializePhiPhoneNumber("CH", " - ")).toBeUndefined();
  });

  it("leaves the digits alone where no country is known", () => {
    expect(serializePhiPhoneNumber(null, "791234567")).toBe("791234567");
  });
});

describe("reading what is typed", () => {
  it("drops spaces, dashes and brackets", () => {
    expect(readPhiPhoneInput("(79) 123-45 67", "CH").value).toBe("+41791234567");
  });

  it("strips one leading trunk zero", () => {
    expect(readPhiPhoneInput("079 123 45 67", "CH").value).toBe("+41791234567");
    expect(readPhiPhoneInput("0049", "DE").value).toBe("+49049");
    expect(readPhiPhoneInput("0", "CH").value).toBeUndefined();
  });

  it("keeps the zero in Italy, San Marino and the Vatican", () => {
    expect(readPhiPhoneInput("06 1234 5678", "IT").value).toBe("+390612345678");
    expect(readPhiPhoneInput("0549 123456", "SM").value).toBe("+3780549123456");
    expect(readPhiPhoneInput("06 698 12345", "VA").value).toBe("+3790669812345");
  });

  it("takes a number typed or pasted with + as a whole one, and follows its country", () => {
    expect(readPhiPhoneInput("+49 151 1234 5678", "CH")).toEqual({ value: "+4915112345678", country: "DE" });
    expect(readPhiPhoneInput("+4", "CH").value).toBe("+4");
    expect(readPhiPhoneInput("+", "CH").value).toBeUndefined();
    expect(readPhiPhoneInput("+1 202 555 0123", "CA").country).toBe("CA");
  });

  it("is empty when nothing but separators is left", () => {
    expect(readPhiPhoneInput(" ( ) ", "CH").value).toBeUndefined();
  });
});

describe("validating a phone number", () => {
  it("accepts + and 4 to 15 digits", () => {
    expect(isPhiPhoneNumber("+4179")).toBe(true);
    expect(isPhiPhoneNumber("+41791234567")).toBe(true);
    expect(isPhiPhoneNumber("+123456789012345")).toBe(true);
  });

  it("refuses everything else", () => {
    for (const value of ["+417", "+1234567890123456", "41791234567", "+41 79 123", "+41-79", "+4179a", "", "+", undefined, null, 4179]) {
      expect(isPhiPhoneNumber(value), String(value)).toBe(false);
    }
  });
});

describe("the country a locale suggests", () => {
  it("is its region where that has a calling code", () => {
    expect(readPhiLocaleCountry("de-CH")).toBe("CH");
    expect(readPhiLocaleCountry("en-us")).toBe("US");
    expect(readPhiLocaleCountry("de")).toBeNull();
    expect(readPhiLocaleCountry("en-AQ")).toBeNull();
    expect(readPhiLocaleCountry("not a locale")).toBeNull();
    expect(readPhiLocaleCountry(undefined)).toBeNull();
  });
});
