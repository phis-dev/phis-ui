import { isPhiRecord } from "../../../../helpers/is-record";
import type { PhiCmsConfigField } from "../../../../types/cms-plugins";
import { readPhiRuntimeConditionExpression } from "../../../../types/runtime-condition";
import type { PhiSignalAddress } from "../../../../types/signals";

/*
 * What the Inspector does with a `condition-group` field after an edit (`PhiCmsConfigField`, type
 * "condition-group"). It writes nothing the strict reader refuses, so a Widget never fails to draw over
 * a group that is half written:
 *
 * - no condition left: the key goes, the Widget has no condition there;
 * - a group the reader accepts: written, with `match: "all"` where none was chosen yet -- the first
 *   condition added brings it;
 * - a group the reader refuses (a Controller condition without its address): held in the dialog as a
 *   draft and not written until it is complete.
 *
 * A field with `ownAddress` names its source's address itself: every condition with that source gets the
 * edited node's own address, every other one loses the key, before the group is judged.
 */
export type PhiInspectorConditionGroupWrite =
  | { kind: "write"; value: { match: "all" | "any"; conditions: Record<string, unknown>[] } }
  | { kind: "remove" }
  | { kind: "hold"; draft: { match: "all" | "any"; conditions: Record<string, unknown>[] } };

type PhiInspectorConditionOwnAddressSource = NonNullable<
  Extract<PhiCmsConfigField, { type: "condition-group" }>["ownAddress"]
>;

/** The key the condition grammar keeps a source's address under (`@phis/contracts/conditions`). */
const PHI_INSPECTOR_OWN_ADDRESS_KEYS = {
  widget: "widgetAddress",
} as const satisfies Record<PhiInspectorConditionOwnAddressSource, string>;

/** The edited node's own address and the condition source that reads it (`ownAddress`). */
export type PhiInspectorConditionOwnAddress = {
  source: PhiInspectorConditionOwnAddressSource;
  address: PhiSignalAddress;
};

function applyOwnAddress(condition: Record<string, unknown>, own: PhiInspectorConditionOwnAddress) {
  const key = PHI_INSPECTOR_OWN_ADDRESS_KEYS[own.source];
  if (condition.source === own.source) return { ...condition, [key]: own.address };
  if (!(key in condition)) return condition;
  const { [key]: _other, ...rest } = condition;
  return rest;
}

export function resolvePhiInspectorConditionGroupWrite(
  next: Record<string, unknown>,
  own?: PhiInspectorConditionOwnAddress,
): PhiInspectorConditionGroupWrite {
  const entries = Array.isArray(next.conditions) ? next.conditions.filter(isPhiRecord) : [];
  if (entries.length === 0) return { kind: "remove" };
  const conditions = own ? entries.map((condition) => applyOwnAddress(condition, own)) : entries;
  const group = { match: next.match === "any" ? "any" as const : "all" as const, conditions };
  return readPhiRuntimeConditionExpression(group) ? { kind: "write", value: group } : { kind: "hold", draft: group };
}
