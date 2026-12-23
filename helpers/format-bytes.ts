/*
 * A kilobyte is 1024 bytes here and a megabyte 1024 of those, as limits and upload parts are counted; the
 * units are written KB and MB, as the fields that set those limits do (`components/forms/storage-size.ts`).
 */
const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** A size in the reader's digits: whole bytes below one KB, at most one decimal above. */
export function formatPhiBytes(bytes: number, locale: string) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value);
  return `${digits} ${UNITS[unit]}`;
}
