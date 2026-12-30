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
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

// A field's own `readOnly` (FORMS.md, "Fields"): that field is locked and sent as it stands, the others are not.
const literal = (value: string) => ({ kind: "literal" as const, value });
const descriptor: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "account",
  fields: [
    { key: "id", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: literal("Id"), readOnly: true },
    { key: "news", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.checkbox, controlLabel: literal("News"), readOnly: true },
    { key: "name", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: literal("Name") },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

afterEach(cleanup);

describe("a read-only field", () => {
  it("cannot be changed, keeps its value and is submitted, beside one that can", async () => {
    const onSubmit = vi.fn();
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
            labels={{}}
            initialValues={{ id: "A-1", news: true, name: "Ada" }}
            submitOnEnter={false}
            onSubmit={onSubmit}
          />
        </PhiIntlLocaleProvider>
      </PhiConfigProvider>,
    );
    const input = (key: string) => view.container.querySelector<HTMLInputElement>(`[data-phi-form-field="${key}"] input`)!;
    // Until the text Control has loaded, its placeholder input is read-only.
    await waitFor(() => expect(input("name")?.readOnly).toBe(false));

    expect([input("id").readOnly, input("id").disabled]).toEqual([true, true]);
    expect(input("news").disabled).toBe(true);
    expect([input("name").readOnly, input("name").disabled]).toEqual([false, false]);
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls.at(-1)![0]).toEqual({ id: "A-1", news: true, name: "Ada" });
  });
});
