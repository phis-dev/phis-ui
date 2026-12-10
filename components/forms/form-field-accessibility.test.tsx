// @vitest-environment happy-dom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PhiFormControl, type PhiFormControlHandle } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_FIELD_PROVIDER_KEYS, PHI_FORM_VALIDATION_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * What a Form says about its fields reaches the elements a screen reader lands on (FORMS.md,
 * "Accessibility"): the label names the input, the description and the messages describe it, a required
 * field says so, a message is an alert, and a refused submit takes the person to the first field that
 * failed -- unless they are typing in the Form, where a submit on every change would pull them away.
 */
const REQUIRED = [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: { kind: "literal" as const, value: "Required." } }];

const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "a11y",
  fields: [
    {
      key: "name",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: { kind: "literal", value: "Name" },
      description: { kind: "literal", value: "As on your passport." },
    },
    {
      key: "email",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.email,
      label: { kind: "literal", value: "Email" },
      validation: REQUIRED,
    },
    {
      key: "plan",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.segmented,
      label: { kind: "literal", value: "Plan" },
      options: [
        { value: "free", label: { kind: "literal", value: "Free" } },
        { value: "pro", label: { kind: "literal", value: "Pro" } },
      ],
    },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(descriptor: PhiFormDescriptor = DESCRIPTOR) {
  const onSubmit = vi.fn();
  const onValidationFailed = vi.fn();
  const ref = createRef<PhiFormControlHandle>();
  const view = render(
    <PhiConfigProvider
      locale={undefined}
      fonts={{}}
      fontFamilies={[]}
      mode="light"
      theme={themeState.themes.light}
      presets={PHI_CORE_THEME_PRESET_PLUGINS}
      customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
      rootClassName=""
      rootStyle={{}}
      controlShape="rounded"
    >
      <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
        <PhiFormControl
          ref={ref}
          descriptor={descriptor}
          submitOnEnter={false}
          onSubmit={onSubmit}
          onValidationFailed={onValidationFailed}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  const cell = (key: string) => view.container.querySelector<HTMLElement>(`[data-phi-form-field="${key}"]`)!;
  const input = (key: string) => cell(key).querySelector<HTMLInputElement>("input")!;
  const labelFor = (text: string) => [...view.container.querySelectorAll<HTMLLabelElement>("label.phi-form-cell--label")]
    .find((label) => label.textContent?.includes(text))!;
  const submit = async () => {
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onValidationFailed).toHaveBeenCalled());
  };
  return { view, cell, input, labelFor, submit, onSubmit };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("a Form field's name, description and required state", () => {
  it("names an input by the words of its label and describes it by the field's description", async () => {
    const { input, labelFor, view } = mount();
    await waitFor(() => expect(input("name").getAttribute("aria-busy")).toBeNull());
    const label = labelFor("Name");
    const words = label.querySelector<HTMLElement>("[id$='_label']")!;
    expect(words.textContent).toBe("Name");
    // The input can be pointed at, so the label still is: a click on it focuses the input.
    expect(label.htmlFor).toBe(input("name").id);
    expect(input("name").getAttribute("aria-labelledby")).toBe(words.id);
    const describedBy = input("name").getAttribute("aria-describedby")!;
    const description = view.container.querySelector<HTMLElement>(`#${CSS.escape(describedBy)}`)!;
    expect(description.hidden).toBe(true);
    expect(description.textContent).toBe("As on your passport.");
  });

  it("marks a field a rule requires, and keeps the drawn asterisk out of its name", async () => {
    const { input, labelFor } = mount();
    await waitFor(() => expect(input("email").getAttribute("aria-busy")).toBeNull());
    expect(input("email").getAttribute("aria-required")).toBe("true");
    expect(input("name").getAttribute("aria-required")).toBeNull();
    expect(labelFor("Email").querySelector("[aria-hidden]")?.textContent).toBe("*");
  });

  it("names a radio group by its label and points no label at it", async () => {
    const { cell, labelFor } = mount();
    const group = await waitFor(() => {
      const found = cell("plan").querySelector<HTMLElement>("[role='radiogroup']");
      expect(found).not.toBeNull();
      return found!;
    });
    const label = labelFor("Plan");
    expect(label.hasAttribute("for")).toBe(false);
    expect(group.getAttribute("aria-labelledby")).toBe(label.querySelector("[id$='_label']")!.id);
  });
});

describe("a refused submit", () => {
  it("says what is wrong as an alert the field is described by, and marks the field invalid", async () => {
    const { input, cell, submit, onSubmit } = mount();
    await waitFor(() => expect(input("email").getAttribute("aria-busy")).toBeNull());
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    const alert = await waitFor(() => {
      const found = cell("email").querySelector<HTMLElement>("[role='alert']");
      expect(found?.textContent).toBe("Required.");
      return found!;
    });
    expect(input("email").getAttribute("aria-invalid")).toBe("true");
    const describedBy = input("email").getAttribute("aria-describedby")!.split(" ");
    expect(describedBy.some((id) => document.getElementById(id)?.contains(alert))).toBe(true);
  });

  it("takes focus to the first field that failed", async () => {
    const { input, submit } = mount();
    await waitFor(() => expect(input("email").getAttribute("aria-busy")).toBeNull());
    expect(document.activeElement).toBe(document.body);
    await submit();
    await waitFor(() => expect(document.activeElement).toBe(input("email")));
  });

  it("leaves focus where it is while somebody is in one of the Form's fields", async () => {
    const { input, submit } = mount();
    await waitFor(() => expect(input("name").getAttribute("aria-busy")).toBeNull());
    act(() => { input("name").focus(); });
    await submit();
    expect(document.activeElement).toBe(input("name"));
  });
});
