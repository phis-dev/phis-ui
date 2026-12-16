/**
 * The Form's keyboard selectors in a module of their own, with no imports: the dialog's primary button
 * (`components/overlays/phi-dialog-primary.tsx`) sits in the Root overlay chunk of every Public page, and
 * reading them from `form-descriptor-contract.ts` pulled the Form field type registry in with them
 * (+5.6 kB gzip on every Public page, measured 2026-12-16).
 */

/**
 * What handles the keyboard itself: an element marked `data-phi-form-keyboard-scope`, a grid or tree, an
 * open Select or Picker dropdown. Enter there is that scope's key, whoever else listens for it -- the
 * Form's submit and a dialog's primary button (`phi-dialog-primary.ts`) both stay out of it.
 */
export const PHI_FORM_MANAGED_KEYBOARD_SCOPE_SELECTOR =
  "[data-phi-form-keyboard-scope], [role='grid'], [role='tree'], .ant-select-dropdown, .ant-picker-dropdown";

/** Marks a Form that does not submit on Enter; a dialog's primary button leaves the key to it as well. */
export const PHI_FORM_ENTER_OFF_SELECTOR = "[data-phi-form-enter='off']";
