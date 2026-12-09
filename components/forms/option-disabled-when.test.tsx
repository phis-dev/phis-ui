// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PhiFormDescriptor } from "../../types/form-descriptor";
import { PhiFormControl } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const label = (value: string) => ({ kind: "literal", value }) as const;
const rolesContain = (value: string) => ({ source: "form", valuePath: "roles", operator: "contains", value }) as const;

const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "roles",
  fields: [{
    key: "roles",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup,
    label: label("Roles"),
    options: [
      { value: "admin", label: label("Admin"), disabledWhen: rolesContain("editor") },
      { value: "editor", label: label("Editor"), disabledWhen: rolesContain("admin") },
      { value: "author", label: label("Author"), disabledWhen: rolesContain("admin") },
    ],
  }],
};

function mount(roles: string[]) {
  return render(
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
        <PhiFormControl descriptor={DESCRIPTOR} size="small" initialValues={{ roles }} submitOnEnter={false}
          onSubmit={() => undefined} />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

async function inputStates(view: ReturnType<typeof mount>) {
  const inputs = await waitFor(() => {
    const found = [...view.container.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(found).toHaveLength(3);
    return found;
  });
  return Object.fromEntries(inputs.map((input) => [input.value, input.disabled]));
}

describe("an option's disabledWhen in a Form", () => {
  it("leaves every option choosable while no condition holds", async () => {
    expect(await inputStates(mount([]))).toEqual({ admin: false, editor: false, author: false });
  });

  it("disables the options whose condition holds for the Form's values", async () => {
    expect(await inputStates(mount(["admin"]))).toEqual({ admin: false, editor: true, author: true });
    cleanup();
    expect(await inputStates(mount(["editor"]))).toEqual({ admin: true, editor: false, author: false });
  });
});
