/**
 * The `secret-instance` field's config (FORMS.md, "Secret instances"): `kind`, the key of a kind the
 * Add-on's manifest declares in `secretKinds`. Read strictly: a missing or non-string kind is an error
 * naming the field, not a picker over nothing.
 */
export function readPhiSecretInstanceFieldConfig(
  field: { key: string; config?: Record<string, unknown> },
): { kind: string } {
  const kind = field.config?.kind;
  if (typeof kind !== "string" || kind.trim() === "") {
    throw new Error(`fields.${field.key}.config.kind must name a credential kind of the Add-on, as its manifest declares it.`);
  }
  for (const key of Object.keys(field.config ?? {})) {
    if (key !== "kind") throw new Error(`fields.${field.key}.config.${key} is not read by a secret-instance field.`);
  }
  return { kind: kind.trim() };
}

/**
 * The value of the field: an instance id as a string, `null` for none. Anything else is no value this
 * field writes and throws, rather than showing a choice nobody made.
 */
export function readPhiSecretInstanceFieldValue(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "string") return value;
  throw new Error(`A secret-instance field holds an instance id or nothing, not ${typeof value}.`);
}
