// @vitest-environment happy-dom
import { cleanup, fireEvent, render as renderBare } from "@testing-library/react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const emitted = vi.hoisted(() => [] as unknown[]);

vi.mock("../../../../../components/runtime/runtime-signal-identity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../../components/runtime/runtime-signal-identity")>()),
  usePhiSignalEmitter: () => (signal: unknown) => { emitted.push(signal); },
}));

import { PhiCommandToolbarWidget } from "./client";
import type { PhiCommandToolbarWidgetConfig } from "./config";
import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PhiSignalRuntimePartitionProvider } from "../../../../../components/runtime/runtime-signal-partition";
import { createPhiPresetCmsInstanceIdMap } from "../../../../../types/cms-instance-id";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { shouldPhiFormSubmitOnKeyDown } from "../../../../../components/forms/form-descriptor-contract";
import { PhiDialogPrimaryProvider, usePhiDialogPrimaryKeyDown } from "../../../../../components/overlays/phi-dialog-primary";

/*
 * Enter in a Modal presses its footer's primary button (OVERLAYS.md, "Footer"). The dialog here is the
 * Modal's own wiring -- `usePhiDialogPrimaryKeyDown` on its box, the registrar around its footer -- around
 * the real Command Toolbar; what a press sends is read off the emitter.
 */

afterEach(cleanup);
beforeEach(() => { emitted.length = 0; });

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function render(children: ReactNode) {
  return renderBare(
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
      <PhiSignalRuntimePartitionProvider id="dialog-primary-test" kind="site" context={{}}>
        {children}
      </PhiSignalRuntimePartitionProvider>
    </PhiConfigProvider>,
  );
}

const ids = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: "@phis/ui/modules/dialog-primary-test",
  presetKey: "dialog-primary-test",
}, ["outer", "inner"]);

const route = (capabilityId: string, action: string) => ({
  routeKey: `${capabilityId}-${action}`,
  capabilityId,
  scope: "page",
  channel: "dialog",
  action,
  valueType: "none",
  receiver: "cms:controller",
}) as never;

function toolbar(button: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): PhiCommandToolbarWidgetConfig {
  return {
    key: "footer",
    buttons: [
      { key: "cancel", action: "cancel", emits: [{ capabilityId: "close", value: null }] },
      { key: "save", action: "save", variant: "primary", emits: [{ capabilityId: "command", value: null }], ...button },
    ],
    signalRoutes: { emits: [route("close", "close"), route("command", "save")], listens: [] },
    ...extra,
  } as never;
}

function Dialog({ children, footer, signalsEnabled, id = ids.outer }: { children: ReactNode; id?: typeof ids.outer; footer: PhiCommandToolbarWidgetConfig; signalsEnabled?: boolean }) {
  const primary = usePhiDialogPrimaryKeyDown();
  return (
    <div data-testid="dialog" onKeyDown={primary.onKeyDown}>
      <div>{children}</div>
      <PhiDialogPrimaryProvider registrar={primary.registrar}>
        <PhiCommandToolbarWidget config={footer} blockId={id} signalsEnabled={signalsEnabled} />
      </PhiDialogPrimaryProvider>
    </div>
  );
}

const pressed = () => emitted.filter((signal) => (signal as { action: string }).action === "save").length;

function enter(target: Element, init: KeyboardEventInit = {}) {
  return fireEvent.keyDown(target, { key: "Enter", ...init });
}

describe("Enter in a Modal", () => {
  it("presses the primary footer button from a field of a dialog without a form", () => {
    const { container } = render(<Dialog footer={toolbar()}><input data-testid="field" /></Dialog>);
    enter(container.querySelector("input")!);
    expect(pressed()).toBe(1);
    expect(emitted).toHaveLength(1);
  });

  it("is a form's alone where the form submits on Enter itself: one save, not two", () => {
    let submits = 0;
    const { container } = render(
      <Dialog footer={toolbar()}>
        <form
          onKeyDown={(event) => {
            const target = event.target as HTMLElement;
            if (!shouldPhiFormSubmitOnKeyDown({
              key: event.key,
              defaultPrevented: event.defaultPrevented,
              isComposing: event.nativeEvent.isComposing,
              multiline: target.tagName === "TEXTAREA",
              contentEditable: target.isContentEditable,
              managedKeyboardScope: false,
              activatesItself: target.matches("button, a[href]"),
            })) return;
            event.preventDefault();
            submits += 1;
          }}
        >
          <input />
        </form>
      </Dialog>,
    );
    enter(container.querySelector("input")!);
    expect(submits).toBe(1);
    expect(pressed()).toBe(0);
  });

  it("does nothing inside a form that does not submit on Enter", () => {
    const { container } = render(
      <Dialog footer={toolbar()}><form data-phi-form-enter="off"><input /></form></Dialog>,
    );
    enter(container.querySelector("input")!);
    expect(emitted).toHaveLength(0);
  });

  it("does nothing in a textarea, a contenteditable, on a button or a link", () => {
    const { container } = render(
      <Dialog footer={toolbar()}>
        <textarea />
        <div contentEditable suppressContentEditableWarning><span>rich</span></div>
        <button type="button">inner</button>
        <a href="/x">link</a>
        <div role="combobox" aria-expanded="false" aria-controls="list"><input data-testid="combo" /></div>
        <div data-phi-form-keyboard-scope><input data-testid="scoped" /></div>
        <div data-lexical-editor="true" contentEditable suppressContentEditableWarning><p data-testid="lexical">x</p></div>
        <div role="textbox" aria-multiline="true" tabIndex={0} data-testid="textbox" />
        <div className="ant-select ant-select-open"><input type="search" role="combobox" aria-expanded="true" aria-controls="l" data-testid="select-search" /></div>
        <input type="file" data-testid="file" />
        <input type="date" data-testid="date" />
      </Dialog>,
    );
    for (const target of [
      container.querySelector("textarea")!,
      container.querySelector("[contenteditable] span")!,
      container.querySelector("button")!,
      container.querySelector("a")!,
      container.querySelector("[data-testid=combo]")!,
      container.querySelector("[data-testid=scoped]")!,
      container.querySelector("[data-testid=lexical]")!,
      container.querySelector("[data-testid=textbox]")!,
      container.querySelector("[data-testid=select-search]")!,
      container.querySelector("[data-testid=file]")!,
      container.querySelector("[data-testid=date]")!,
    ]) enter(target);
    expect(emitted).toHaveLength(0);
  });

  it("presses from every plain single-line input type and from the dialog's own box", () => {
    const { container, getByTestId } = render(
      <Dialog footer={toolbar()}>
        {["text", "email", "number", "password", "search", "tel", "url"].map((type) => <input key={type} type={type} />)}
        <input />
      </Dialog>,
    );
    for (const input of container.querySelectorAll("input")) enter(input);
    enter(getByTestId("dialog"));
    expect(pressed()).toBe(9);
  });

  it("does nothing with a modifier or during IME composition, and ignores other keys", () => {
    const { container } = render(<Dialog footer={toolbar()}><input /></Dialog>);
    const input = container.querySelector("input")!;
    for (const modifier of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) enter(input, modifier);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "a" });
    expect(emitted).toHaveLength(0);
  });

  it("does nothing for a danger primary", () => {
    const { container } = render(<Dialog footer={toolbar({ action: undefined, danger: true, label: "Delete" })}><input /></Dialog>);
    enter(container.querySelector("input")!);
    expect(emitted).toHaveLength(0);
  });

  it("does nothing for a disabled, read-only or hidden-from-signals primary", () => {
    for (const button of [{ disabled: true }, { readOnly: true }]) {
      const { container, unmount } = render(<Dialog footer={toolbar(button)}><input /></Dialog>);
      enter(container.querySelector("input")!);
      unmount();
    }
    const { container, unmount } = render(<Dialog footer={toolbar()} signalsEnabled={false}><input /></Dialog>);
    enter(container.querySelector("input")!);
    unmount();
    const whole = render(<Dialog footer={toolbar({}, { disabled: true })}><input /></Dialog>);
    enter(whole.container.querySelector("input")!);
    expect(emitted).toHaveLength(0);
  });

  it("does nothing in a footer without a single primary button", () => {
    const { container } = render(
      <Dialog footer={toolbar({ variant: undefined })}><input /></Dialog>,
    );
    enter(container.querySelector("input")!);
    expect(emitted).toHaveLength(0);
  });

  /* A Modal opened from another's body: its React parent is that body, its DOM is the document's (a portal). */
  function stacked(innerFooter: PhiCommandToolbarWidgetConfig) {
    return render(
      <Dialog footer={toolbar()}>
        <input data-testid="outer" />
        {createPortal(
          <Dialog id={ids.inner} footer={innerFooter}><input data-testid="inner" /></Dialog>,
          document.body,
        )}
      </Dialog>,
    );
  }

  it("is the topmost dialog's: the stacked one answers its own Enter, and the one below stays", () => {
    stacked(toolbar({ emits: [{ capabilityId: "command", value: "inner" }] }));
    enter(document.querySelector("[data-testid=inner]")!);
    expect(emitted).toHaveLength(1);
    expect((emitted[0] as { sender: string }).sender).toContain(ids.inner);
  });

  it("does not hand the stacked dialog's Enter to the one below when it has no primary", () => {
    stacked(toolbar({ variant: undefined }));
    enter(document.querySelector("[data-testid=inner]")!);
    expect(emitted).toHaveLength(0);
    enter(document.querySelector("[data-testid=outer]")!);
    expect(pressed()).toBe(1);
  });
});
