"use client";

import { PhiCheckboxControl } from "../../../components/controls/phi-checkbox-control";
import { PhiLink } from "../../../components/navigation/phi-link";
import { PHI_AUTH_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS } from "./form-providers";
import { resolvePhiFormText } from "../../../components/forms/form-descriptor-contract";
import { createPhiFormProviderRegistry } from "../../../components/forms/form-provider-registry";
import type { PhiFormTextDescriptor } from "../../../types/form-descriptor";

function readText(value: unknown): PhiFormTextDescriptor | null {
  return value && typeof value === "object" && "kind" in value
    ? value as PhiFormTextDescriptor
    : null;
}

/** The Auth field types without the reset proof: what the Admin Area, which has no reset Form, loads. */
export const PHI_AUTH_TERMS_CONSENT_FORM_PROVIDER_REGISTRY = createPhiFormProviderRegistry({
  fieldTypes: [{
    ...PHI_AUTH_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS[0],
    valuePropName: "checked",
    /*
     * One sentence with one link in it, and the link's place inside the sentence is the translator's
     * to decide -- which is why the wording is a single label with a `%1` marker rather than a
     * before/after pair. The target comes from the Widget's config, because it is the placement that
     * knows which Area's terms these are and in which language's path they live.
     */
    Control: ({ field, checked, onChange, disabled, labels, formConfig, size }) => {
      const text = readText(field.config?.text);
      const linkLabel = readText(field.config?.linkLabel);
      const href = readText(field.config?.href);
      /*
       * The link and its words are the placement's to state; the descriptor declares `href` required.
       * A fallback here linked an English sentence to a path with no locale, which looked like a working
       * consent while pointing at a page that may not exist.
       */
      if (!href || !linkLabel) {
        throw new Error(`Terms consent field "${field.key}" needs both \`href\` and \`linkLabel\` in its config.`);
      }
      const sentence = text ? resolvePhiFormText(text, labels, formConfig) : "%1";
      const resolvedLinkLabel = resolvePhiFormText(linkLabel, labels, formConfig);
      const resolvedHref = resolvePhiFormText(href, labels, formConfig);
      const [before, after] = sentence.split("%1");

      return (
        <PhiCheckboxControl
          size={size}
          checked={checked}
          disabled={disabled}
          label={(
            <span>
              {before}
              <PhiLink href={resolvedHref}>{resolvedLinkLabel}</PhiLink>
              {after ?? ""}
            </span>
          )}
          onChange={(nextChecked) => onChange?.(nextChecked)}
        />
      );
    },
  }],
});
