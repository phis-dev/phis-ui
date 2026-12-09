import { PHI_CALLING_CODES, PHI_NO_TRUNK_ZERO_COUNTRIES, PHI_PRIMARY_CALLING_CODE_COUNTRIES } from "../constants/calling-codes";
import { readPhiCountryCode, type PhiCountryCode } from "../constants/countries";

/*
 * The `tel` field's value: a string, E.164 without spaces ("+41791234567"), or absent. A number written
 * before the field knew its country has no "+": its digits are the national part, kept as they are.
 */

export type PhiPhoneNumberParts = {
  /** The country whose calling code leads the number, or the one assumed where the number has none. */
  country: PhiCountryCode | null;
  /** The digits after the calling code, or all digits of a number without a "+". */
  national: string;
};

const PHI_CALLING_CODE_COUNTRIES: ReadonlyMap<string, readonly PhiCountryCode[]> = (() => {
  const map = new Map<string, PhiCountryCode[]>();
  for (const [country, code] of Object.entries(PHI_CALLING_CODES) as [PhiCountryCode, string][]) {
    map.set(code, [...(map.get(code) ?? []), country]);
  }
  return map;
})();

/** Every country that has a calling code, in ISO order. */
export const PHI_PHONE_COUNTRIES: readonly PhiCountryCode[] = (Object.keys(PHI_CALLING_CODES) as PhiCountryCode[]).sort();

/** The calling code of a country, digits only, or null where it has none. */
export function readPhiCallingCode(country: string | null | undefined): string | null {
  const code = readPhiCountryCode(country);
  return code ? PHI_CALLING_CODES[code] ?? null : null;
}

/** The flag of a country as an emoji: its two letters as regional indicators. */
export function phiCountryFlag(country: string): string {
  return String.fromCodePoint(...[...country.toUpperCase()].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
}

function digitsOf(text: string) {
  return text.replace(/\D/g, "");
}

/**
 * Splits a value into its country and national digits. A leading "+" is read against the longest known
 * calling code; where several countries share it, `preferred` wins if it is one of them, else the primary
 * country of the code. An unknown code after "+" leaves no country and all digits national.
 */
export function parsePhiPhoneNumber(value: unknown, preferred?: PhiCountryCode | null): PhiPhoneNumberParts {
  const text = typeof value === "string" ? value.trim() : "";
  const digits = digitsOf(text);
  if (!text.startsWith("+")) {
    return { country: preferred ?? null, national: digits };
  }
  for (let length = 3; length >= 1; length -= 1) {
    const code = digits.slice(0, length);
    const countries = PHI_CALLING_CODE_COUNTRIES.get(code);
    if (!countries) continue;
    const country = preferred && countries.includes(preferred)
      ? preferred
      : PHI_PRIMARY_CALLING_CODE_COUNTRIES[code] ?? countries[0] ?? null;
    return { country, national: digits.slice(code.length) };
  }
  return { country: preferred ?? null, national: digits };
}

/** E.164 from a country and national digits; undefined while there are no digits. Without a country: the digits alone. */
export function serializePhiPhoneNumber(country: string | null | undefined, national: string): string | undefined {
  const digits = digitsOf(national);
  if (!digits) return undefined;
  const code = readPhiCallingCode(country);
  return code ? `+${code}${digits}` : digits;
}

/**
 * What was typed into the number field, as the value. Spaces, dashes and brackets are dropped; a "+" at the
 * start makes it a whole international number (read against `country` for a shared code); otherwise one
 * leading trunk "0" goes, for the countries that use one.
 */
export function readPhiPhoneInput(input: string, country: PhiCountryCode | null): { value: string | undefined; country: PhiCountryCode | null } {
  const text = input.trim();
  if (text.startsWith("+")) {
    const digits = digitsOf(text);
    return { value: digits ? `+${digits}` : undefined, country: parsePhiPhoneNumber(text, country).country };
  }
  let national = digitsOf(text);
  if (national.startsWith("0") && !(country && PHI_NO_TRUNK_ZERO_COUNTRIES.has(country))) {
    national = national.slice(1);
  }
  return { value: serializePhiPhoneNumber(country, national), country };
}

/** E.164 as the field holds it: "+" and 4 to 15 digits. Empty is not a number; whether it may be is `required`. */
export function isPhiPhoneNumber(value: unknown): boolean {
  return typeof value === "string" && /^\+\d{4,15}$/.test(value);
}

/**
 * The region of a locale tag ("de-CH" gives CH) as a country with a calling code, or null where the tag
 * has none or names a country without one.
 */
export function readPhiLocaleCountry(locale: string | null | undefined): PhiCountryCode | null {
  if (!locale) return null;
  try {
    const region = new Intl.Locale(locale).region;
    const country = readPhiCountryCode(region);
    return country && PHI_CALLING_CODES[country] ? country : null;
  } catch {
    return null;
  }
}
