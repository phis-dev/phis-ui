// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PhiFormControl } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * Every field type the Form draws with a label is named by it: the label points at the control with `for`,
 * or the control names itself by the label's words (`aria-labelledby`, or the same words as `aria-label`). A
 * field type that stands in the Form with none is announced as "edit text" where the eye reads its label
 * (a11y audit, 2026-12-17). Not drawn here: `date`, `datetime` and `linkTarget` (a calendar adapter from the
 * runtime modules, a page lookup over the network; `phi-control-accessible-name.test.tsx` holds the picker), `table`, `tree`, `list`, `display`,
 * `button`, `secretInstance`, which name themselves as groups or draw no input.
 */
const options = [
  { value: "a", label: { kind: "literal" as const, value: "A" } },
  { value: "b", label: { kind: "literal" as const, value: "B" } },
];
const TYPES: ReadonlyArray<[keyof typeof PHI_FORM_FIELD_PROVIDER_KEYS, Record<string, unknown>]> = [
  ["text", {}], ["email", {}], ["password", {}], ["textarea", {}], ["url", {}], ["tel", {}], ["otp", {}],
  ["number", {}], ["storageSize", {}], ["slider", {}], ["money", { config: { currency: "CHF" } }], ["country", {}],
  ["checkbox", {}], ["switch", {}], ["segmented", { options }], ["select", { options }],
  ["multiSelect", { options }], ["checkboxGroup", { options }], ["cascader", { options }], ["time", {}],
  ["color", {}], ["dimension", {}], ["address", {}], ["flags", { options: [{ value: "1", label: { kind: "literal", value: "A" } }, { value: "2", label: { kind: "literal", value: "B" } }] }], ["upload", {}],
];

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

afterEach(() => { cleanup(); document.body.replaceChildren(); });

describe("the name of every field type", () => {
  it("is its label: pointed at with `for`, or named by aria-labelledby", async () => {
    const descriptor = {
      schemaVersion: 1,
      key: "names",
      fields: TYPES.map(([type, extra]) => ({
        key: type,
        fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS[type],
        label: { kind: "literal", value: `Label ${type}` },
        ...extra,
      })),
    } as unknown as PhiFormDescriptor;
    const view = render(
      <PhiConfigProvider locale={undefined} fonts={{}} fontFamilies={[]} mode="light" theme={themeState.themes.light}
        presets={PHI_CORE_THEME_PRESET_PLUGINS} customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
        rootClassName="" rootStyle={{}} controlShape="rounded">
        <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
          <PhiFormControl descriptor={descriptor} submitOnEnter={false} onSubmit={() => undefined} />
        </PhiIntlLocaleProvider>
      </PhiConfigProvider>,
    );
    await waitFor(() => expect(view.container.querySelector("[data-phi-form-field='text']")).not.toBeNull(), { timeout: 4000 });
    await waitFor(() => expect(view.container.querySelector("[aria-busy]")).toBeNull(), { timeout: 4000 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const unnamed: string[] = [];
    for (const [type] of TYPES) {
      const cell = view.container.querySelector<HTMLElement>(`[data-phi-form-field="${type}"]`);
      const label = [...view.container.querySelectorAll<HTMLLabelElement>("label.phi-form-cell--label")]
        .find((candidate) => candidate.textContent?.includes(`Label ${type}`));
      if (!cell || !label) { unnamed.push(`${type}: not drawn`); continue; }
      const wordsId = label.querySelector<HTMLElement>("[id$='_label']")?.id;
      const byFor = label.htmlFor ? cell.querySelector(`[id="${CSS.escape(label.htmlFor)}"]`) ?? document.getElementById(label.htmlFor) : null;
      const byLabelledBy = wordsId ? cell.querySelector(`[aria-labelledby~="${wordsId}"]`) : null;
      // An OTP, a colour swatch and a dimension pair carry the label's words as their own `aria-label`.
      const byAriaLabel = cell.querySelector(`[aria-label="Label ${type}"]`);
      if (!byFor && !byLabelledBy && !byAriaLabel) unnamed.push(type);
    }
    expect(unnamed).toEqual([]);
  });
});
