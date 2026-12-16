"use client";

import { createContext, useContext, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";

import { PHI_FORM_ENTER_OFF_SELECTOR, PHI_FORM_MANAGED_KEYBOARD_SCOPE_SELECTOR } from "../forms/form-descriptor-contract";

/*
 * Enter in a Modal presses its footer's primary button.
 *
 * The Modal knows its primary button through the footer: a Command Toolbar in the footer zone registers
 * the one button that stands `variant: "primary"` (`usePhiCommandButtons`), and the Modal asks for it
 * when Enter reaches it. The press is the button's own `activate`, so the same signals leave as from a
 * click -- nothing here knows what the button does.
 */

/** The primary button as it stands this moment; read when Enter is pressed, never cached. */
export type PhiDialogPrimaryState = {
  disabled: boolean;
  loading: boolean;
  readOnly: boolean;
  visible: boolean;
  danger: boolean;
  activate: () => void;
};

export type PhiDialogPrimaryRead = () => PhiDialogPrimaryState | null;

type PhiDialogPrimaryRegistrar = {
  /** Announces the footer's primary button; the returned function takes it back. */
  register: (read: PhiDialogPrimaryRead) => () => void;
};

const PhiDialogPrimaryContext = createContext<PhiDialogPrimaryRegistrar | null>(null);

/** Null outside a Modal's footer: a toolbar on a page or in a Drawer has no dialog to answer for. */
export function usePhiDialogPrimaryRegistrar() {
  return useContext(PhiDialogPrimaryContext);
}

export function PhiDialogPrimaryProvider({ registrar, children }: {
  registrar: PhiDialogPrimaryRegistrar;
  children: ReactNode;
}) {
  return <PhiDialogPrimaryContext.Provider value={registrar}>{children}</PhiDialogPrimaryContext.Provider>;
}

/*
 * Elements that take Enter for their own press, or whose popup does: a button or link, a tab, a menu
 * item, an option, a switch, and every Select, combobox or Picker, open or not (a closed one opens on
 * Enter and does not say so).
 */
const PHI_DIALOG_SELF_ACTIVATING_SELECTOR = [
  "button",
  "a[href]",
  "summary",
  "input[type=button]",
  "input[type=submit]",
  "input[type=reset]",
  "input[type=file]",
  "input[type=image]",
  "[role='button']",
  "[role='link']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='option']",
  "[role='switch']",
  "[role='combobox']",
  ".ant-select",
  ".ant-cascader",
  ".ant-picker",
  ".ant-mentions",
  "[aria-multiline='true']",
  "[role='textbox']",
  "[role='listbox']",
  "[role='searchbox']",
  "[role='spinbutton']",
  "[role='slider']",
  "[role='grid']",
  "[role='treegrid']",
  "[role='tree']",
  "[role='menu']",
  "[aria-expanded='true']",
  ".ant-input-textarea",
  "[class*='ProseMirror']",
  "[data-lexical-editor]",
  ".cm-editor",
  ".monaco-editor",
].join(", ");

/** The single-line input types whose Enter means "done here"; every other input keeps its key (a file, a date, a range, a checkbox). */
const PHI_DIALOG_SINGLE_LINE_INPUT_TYPES: ReadonlySet<string> = new Set(["text", "email", "number", "password", "search", "tel", "url"]);

/**
 * The positive list: where Enter may press the primary button at all. A single-line input of a plain
 * text type, or the dialog's own box and body -- nothing else. Everything unlisted (a textarea, an editor,
 * a Select with search, a Picker, a grid, a custom Control nobody has thought of) keeps Enter for itself,
 * which is why this is a list of what is allowed and not of what is refused: a new Control is silent
 * until somebody adds it here. The refusals in `shouldPhiDialogPrimaryActivate` stay as a second net for
 * a listed input standing inside one (a Select's search box is an `input` too).
 */
function isPhiDialogPrimaryEnterTarget(target: Element, dialog: Element) {
  if (target === dialog || target.hasAttribute("data-phi-modal-body-content") ||
    target.hasAttribute("data-phi-modal-body-measure") || target.classList.contains("ant-modal-body")) {
    return true;
  }
  if (!(target instanceof HTMLInputElement)) return false;
  if (!PHI_DIALOG_SINGLE_LINE_INPUT_TYPES.has((target.getAttribute("type") ?? "text").toLowerCase())) return false;
  return target.getAttribute("aria-multiline") !== "true" && target.getAttribute("role") !== "textbox";
}

function shouldPhiDialogPrimaryActivate(input: {
  key: string;
  defaultPrevented: boolean;
  isComposing: boolean;
  modifier: boolean;
  multiline: boolean;
  contentEditable: boolean;
  managedKeyboardScope: boolean;
  activatesItself: boolean;
  /** `isPhiDialogPrimaryEnterTarget`: the target stands on the positive list. */
  listed: boolean;
  primary: PhiDialogPrimaryState | null;
}) {
  const primary = input.primary;
  return input.key === "Enter" &&
    !input.defaultPrevented &&
    !input.isComposing &&
    !input.modifier &&
    !input.multiline &&
    !input.contentEditable &&
    !input.managedKeyboardScope &&
    !input.activatesItself &&
    input.listed &&
    primary != null &&
    primary.visible &&
    !primary.disabled &&
    !primary.loading &&
    !primary.readOnly &&
    // Delete and Clear are never one stray Enter away.
    !primary.danger;
}

/**
 * The Modal's key handler: the topmost dialog the key was typed in answers it.
 *
 * `onKeyDown` bubbles from the field up, so a Form in the dialog has already submitted on Enter and
 * marked the event `defaultPrevented` by the time it gets here -- which is what keeps the dialog's
 * primary button from saving a second time. A press that does fire prevents the default itself: React's
 * tree runs through portals, so a Modal opened from inside another Modal's body would otherwise hand the
 * same Enter to its parent. The target has to stand in this dialog's own DOM for the same reason: a
 * stacked Modal that has no primary button of its own does not pass Enter on to the one below.
 */
export function usePhiDialogPrimaryKeyDown() {
  const readRef = useRef<PhiDialogPrimaryRead | null>(null);
  const registrar = useMemo<PhiDialogPrimaryRegistrar>(() => ({
    register(read) {
      readRef.current = read;
      return () => {
        if (readRef.current === read) readRef.current = null;
      };
    },
  }), []);
  const onKeyDown = useMemo(() => (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (event.key !== "Enter" || !(target instanceof Element) || !event.currentTarget.contains(target)) return;
    const primary = readRef.current?.() ?? null;
    if (!shouldPhiDialogPrimaryActivate({
      key: event.key,
      defaultPrevented: event.defaultPrevented,
      isComposing: event.nativeEvent.isComposing,
      modifier: event.shiftKey || event.ctrlKey || event.altKey || event.metaKey,
      multiline: target.tagName === "TEXTAREA",
      contentEditable: (target instanceof HTMLElement && target.isContentEditable) ||
        target.closest("[contenteditable]:not([contenteditable=false])") != null,
      // A Form that states `submitOnEnter: false` keeps Enter, so the dialog does not press its primary either.
      managedKeyboardScope: target.closest(`${PHI_FORM_MANAGED_KEYBOARD_SCOPE_SELECTOR}, ${PHI_FORM_ENTER_OFF_SELECTOR}`) != null,
      activatesItself: target.closest(PHI_DIALOG_SELF_ACTIVATING_SELECTOR) != null,
      listed: isPhiDialogPrimaryEnterTarget(target, event.currentTarget),
      primary,
    }) || primary == null) {
      return;
    }
    event.preventDefault();
    primary.activate();
  }, []);
  return { registrar, onKeyDown };
}
