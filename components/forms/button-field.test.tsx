// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PHI_FORM_BUTTON_FIELD_PROVIDER_KEY,
  parsePhiFormDescriptor,
  type PhiFormDescriptor,
  type PhiFormFieldDescriptor,
} from "@phis/contracts/forms";

import { PhiFormControl, type PhiFormControlHandle } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS,
  createPhiSharedFormProviderKey,
} from "./form-provider-contract";
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormButtonFieldConfig } from "./button-field";
import { readPhiRuntimeFormLabelsSignalValue, type PhiFormFieldTextOverride } from "./runtime-form-state";

/*
 * The `button` field (FORMS.md, "Buttons among the fields"): a button standing among the fields that holds
 * no value. A signal button tells the placement its word and does nothing to the Form; a submit button
 * submits it, validated, and only the pressed one's answer goes with the values.
 */
const literal = (value: string) => ({ kind: "literal" as const, value });

function button(key: string, kind: "signal" | "submit", value: string | undefined, words: string, extra: Partial<PhiFormFieldDescriptor> = {}): PhiFormFieldDescriptor {
  return {
    key,
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.button,
    controlLabel: literal(words),
    button: value === undefined ? { kind } : { kind, value },
    ...extra,
  };
}

const DESCRIPTOR: PhiFormDescriptor = parsePhiFormDescriptor({
  schemaVersion: 1,
  key: "post",
  fields: [
    {
      key: "title",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: literal("Title"),
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: literal("A title, please.") }],
    },
    button("preview", "signal", undefined, "Preview", { label: literal("Look"), description: literal("Opens a preview.") }),
    button("plan", "signal", "pro", "Choose Pro", { config: { icon: "StarOutlined", variant: "primary" } }),
    button("intent", "submit", "save", "Save"),
    button("intent", "submit", "publish", "Save and publish", {
      disabledWhen: { source: "form", valuePath: "title", operator: "equals", value: "locked" },
    }),
    button("delete", "submit", "yes", "Delete", {
      visibleWhen: { source: "form", valuePath: "title", operator: "equals", value: "old" },
    }),
  ],
});

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(initialValues: Record<string, unknown> = {}, submitOnEnter = false, textOverrides?: Record<string, PhiFormFieldTextOverride>) {
  const onSubmit = vi.fn();
  const onCommand = vi.fn();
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
          descriptor={DESCRIPTOR}
          labels={{}}
          textOverrides={textOverrides}
          initialValues={initialValues}
          submitOnEnter={submitOnEnter}
          onSubmit={onSubmit}
          onCommand={onCommand}
          onValidationFailed={onValidationFailed}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  return { view, ref, onSubmit, onCommand, onValidationFailed };
}

async function press(name: string) {
  const target = await screen.findByRole("button", { name });
  await act(async () => { fireEvent.click(target); });
  return target;
}

/** Enter on a focused button as a browser does it: the key's own press is a click, unless the Form took the key. */
async function enterOn(target: HTMLElement) {
  await act(async () => {
    target.focus();
    const proceeded = fireEvent.keyDown(target, { key: "Enter" });
    if (proceeded) fireEvent.click(target);
  });
}

afterEach(cleanup);

describe("the button field", () => {
  it("is Core's shared field type under the contract's key, with its look as its settings", () => {
    expect(PHI_FORM_FIELD_PROVIDER_KEYS.button).toBe(PHI_FORM_BUTTON_FIELD_PROVIDER_KEY);
    expect(createPhiSharedFormProviderKey("field", "button")).toBe(PHI_FORM_BUTTON_FIELD_PROVIDER_KEY);
    expect(PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === PHI_FORM_FIELD_PROVIDER_KEYS.button))
      .toMatchObject({
        title: "Button",
        presentation: "control",
        settingsFields: [{ key: "icon", type: "icon" }, { key: "variant", type: "choice" }],
      });
  });

  it("draws real buttons named by their words, its label in the label column, and no Form Item", async () => {
    const { view } = mount();
    const preview = await screen.findByRole("button", { name: "Preview" });
    expect(preview.tagName).toBe("BUTTON");
    expect(preview.getAttribute("type")).toBe("button");
    expect(await screen.findByRole("button", { name: "Save and publish" })).toBeTruthy();
    // The title is required and marked so; the button's label is not.
    expect([...view.container.querySelectorAll(".phi-form-cell--label")].map((cell) => cell.textContent)).toEqual(["*Title", "Look"]);
    // A button with a hidden condition is not drawn; one sharing a key with another is drawn beside it.
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(view.container.querySelectorAll('[data-phi-form-field="intent"]')).toHaveLength(2);
    expect(view.container.querySelectorAll(".ant-form-item")).toHaveLength(1);
  });

  it("sends a signal button's word and does nothing to the Form", async () => {
    const { onCommand, onSubmit, onValidationFailed } = mount();
    await press("Preview");
    await press("Choose Pro");
    expect(onCommand.mock.calls).toEqual([["preview"], ["plan=pro"]]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onValidationFailed).not.toHaveBeenCalled();
  });

  it("submits with the pressed button's answer alone", async () => {
    const { onSubmit, onCommand } = mount({ title: "Hello" });
    await press("Save and publish");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ title: "Hello", intent: "publish" });
    await press("Save");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0]).toEqual({ title: "Hello", intent: "save" });
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("carries no button's answer in a submit no button started", async () => {
    const { ref, onSubmit } = mount({ title: "Hello" });
    await screen.findByRole("button", { name: "Save" });
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ title: "Hello" });
  });

  it("validates as every submit does, and a refused press leaves nothing behind", async () => {
    const { ref, onSubmit, onValidationFailed } = mount();
    await press("Save");
    await waitFor(() => expect(onValidationFailed).toHaveBeenCalledTimes(1));
    expect(onSubmit).not.toHaveBeenCalled();
    // The next submit, started some other way, is not the refused press.
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "Later" } });
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ title: "Later" });
  });

  it("is pressed by Enter on itself, and Enter there does not submit the Form", async () => {
    const { onSubmit, onCommand } = mount({ title: "Hello" }, true);
    await enterOn(await screen.findByRole("button", { name: "Choose Pro" }));
    expect(onCommand.mock.calls).toEqual([["plan=pro"]]);
    expect(onSubmit).not.toHaveBeenCalled();
    await enterOn(await screen.findByRole("button", { name: "Save and publish" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ title: "Hello", intent: "publish" });
    // Enter in a field still submits, with no button's answer.
    await act(async () => { fireEvent.keyDown(await screen.findByRole("textbox"), { key: "Enter" }); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0]).toEqual({ title: "Hello" });
  });

  it("takes focus to the first field that failed after a refused submit button", async () => {
    const { onValidationFailed } = mount();
    const save = await press("Save");
    await waitFor(() => expect(onValidationFailed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox")));
    expect(document.activeElement).not.toBe(save);
  });

  it("is described by its label and its description, and named by its words alone", async () => {
    const { view } = mount();
    const preview = await screen.findByRole("button", { name: "Preview" });
    const ids = preview.getAttribute("aria-describedby")!.split(" ");
    expect(ids.map((id) => view.container.querySelector(`#${CSS.escape(id)}`)?.textContent)).toEqual(["Look", "Opens a preview."]);
    // No label and no description: nothing to describe it by.
    expect((await screen.findByRole("button", { name: "Choose Pro" })).hasAttribute("aria-describedby")).toBe(false);
  });

  it("is disabled where its condition holds", async () => {
    mount({ title: "locked" });
    const publish = await screen.findByRole("button", { name: "Save and publish" });
    expect(publish.hasAttribute("disabled")).toBe(true);
    expect((await screen.findByRole("button", { name: "Save" })).hasAttribute("disabled")).toBe(false);
  });

  it("reads its look strictly, and is refused where a condition reads it", () => {
    expect(readPhiFormButtonFieldConfig(undefined)).toEqual({});
    expect(readPhiFormButtonFieldConfig({ icon: "StarOutlined", variant: "link" })).toEqual({ icon: "StarOutlined", variant: "link" });
    expect(() => readPhiFormButtonFieldConfig({ variant: "huge" })).toThrow(/config\.variant/);
    expect(() => readPhiFormButtonFieldConfig({ icon: 3 })).toThrow(/config\.icon/);
    expect(checkPhiFormDescriptorFields(DESCRIPTOR)).toEqual([]);
    expect(checkPhiFormDescriptorFields({
      fields: [
        button("go", "signal", undefined, "Go", { config: { variant: "huge" } }),
        { key: "note", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, visibleWhen: { source: "form", valuePath: "go", operator: "truthy" } },
        button("other", "signal", undefined, "Other", { sizing: { mode: "fixed", width: 200 } }),
        button("help", "signal", undefined, "Help", { description: literal("Opens the help.") }),
        {
          key: "city",
          fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
          placeholderWhen: { when: { source: "form", valuePath: "go", operator: "truthy" }, text: literal("Anywhere") },
        } as PhiFormFieldDescriptor,
        {
          key: "plan2",
          fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
          options: [{ value: "a", label: literal("A"), disabledWhen: { source: "form", valuePath: "go", operator: "truthy" } }],
        } as PhiFormFieldDescriptor,
      ],
    })).toEqual([
      expect.stringContaining('Field "go": Config field "config.variant" expects a button variant'),
      'Field "note": visibleWhen reads "go", a button, which holds no value.',
      expect.stringContaining('Field "other":'),
      'Field "help" is a button with a description and no label, which the description stands beside.',
      'Field "city": placeholderWhen reads "go", a button, which holds no value.',
      'Field "plan2": options[0].disabledWhen reads "go", a button, which holds no value.',
    ]);
  });
});

describe("text laid over the descriptor's (`labelsSet`)", () => {
  it("draws a button's words, a label and a description as sent, already translated, and the rest as declared", async () => {
    mount({}, false, {
      preview: { controlLabel: "Vorschau", label: "Schau", description: "Oeffnet." },
      title: { label: "Titel" },
      plan: { controlLabel: "Choose Pro again in 0:42" },
    });
    expect(await screen.findByRole("button", { name: "Vorschau" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
    expect(screen.getByText("Schau")).toBeTruthy();
    expect(screen.getByText("Titel")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Choose Pro again in 0:42" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("gives no label to a field the descriptor drew without one", async () => {
    mount({}, false, { intent: { label: "Nope" } });
    expect(await screen.findByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.queryByText("Nope")).toBeNull();
  });
});

describe("reading a `labelsSet` value", () => {
  it("reads strings per field, and null as a field taken back", () => {
    expect(readPhiRuntimeFormLabelsSignalValue({
      labels: { a: { controlLabel: "x", label: null }, b: null, c: {} },
    })).toEqual({ labels: { a: { controlLabel: "x" }, b: null, c: null } });
  });

  it("refuses the whole value for the wrong kind", () => {
    expect(readPhiRuntimeFormLabelsSignalValue(null)).toBeNull();
    expect(readPhiRuntimeFormLabelsSignalValue({ labels: "x" })).toBeNull();
    expect(readPhiRuntimeFormLabelsSignalValue({ labels: { a: "x" } })).toBeNull();
    expect(readPhiRuntimeFormLabelsSignalValue({ labels: { a: { controlLabel: 3 } } })).toBeNull();
    expect(readPhiRuntimeFormLabelsSignalValue({ labels: { ok: { label: "y" }, a: { color: "red" } } })).toBeNull();
  });
});
