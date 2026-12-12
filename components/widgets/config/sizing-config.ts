import { readPhiLengthValue } from "../../../types/length";
import type { PhiTableColumnSizing } from "../../../types/table-widget";
import type { PhiConfigReader } from "./strict-config-reader";

/** A CSS length -- a number of pixels or a length with its unit -- or absent; anything else throws. */
function readPhiConfigLength(reader: PhiConfigReader, key: string) {
  return reader.value(key, "a CSS length", (value) => readPhiLengthValue(value) ?? undefined);
}

/*
 * A width a Control or a column is given: one shape, read one way wherever it is written -- a Table
 * column's and a filter's `sizing`, (a Form field's `sizing` is parsed by `@phis/contracts/forms`; FORMS.md, "Control widths"). Each
 * caller names the modes it offers; a column has `fill` beside the two every Control has
 * (`PhiControlSizing`). Absent, the mode is `content`. Read strictly: a mode not offered, a `fixed`
 * without its `width` or a length that is none throws a `PhiConfigError`.
 */
export function readPhiSizing<const TMode extends PhiTableColumnSizing["mode"]>(
  reader: PhiConfigReader,
  modes: readonly TMode[],
): Extract<PhiTableColumnSizing, { mode: TMode }> {
  const mode: PhiTableColumnSizing["mode"] = reader.oneOf("mode", modes) ?? "content";
  const sizing: PhiTableColumnSizing = mode === "fixed"
    ? { mode, width: readPhiConfigLength(reader, "width") ?? reader.fail("width", "a CSS length for a fixed width") }
    : { mode, minWidth: readPhiConfigLength(reader, "minWidth"), maxWidth: readPhiConfigLength(reader, "maxWidth") };
  return sizing as Extract<PhiTableColumnSizing, { mode: TMode }>;
}
