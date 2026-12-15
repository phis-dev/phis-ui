import { readPhiButtonVariant, type PhiButtonVariant } from "../widgets/config/button-variant";
import { createPhiConfigReader } from "../widgets/config/strict-config-reader";

/**
 * How a `button` field looks (FORMS.md, "Buttons among the fields"): `config.icon`, an icon name as a
 * Button Widget's, and `config.variant`, the button variants the Widget's `actions` take. What a press
 * does and carries is not here but in the descriptor's `button` (`PhiFormButtonDescriptor` of
 * `@phis/contracts/forms`), and its words are its `controlLabel`. Read strictly: a value of the wrong kind
 * is an error, not a plain button.
 */
export type PhiFormButtonFieldConfig = {
  icon?: string;
  variant?: PhiButtonVariant;
};

export function readPhiFormButtonFieldConfig(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormButtonFieldConfig {
  const reader = createPhiConfigReader(config ?? {}, "config");
  const icon = reader.string("icon");
  const variant = reader.value("variant", "a button variant", readPhiButtonVariant);
  return {
    ...(icon ? { icon } : {}),
    ...(variant ? { variant } : {}),
  };
}
