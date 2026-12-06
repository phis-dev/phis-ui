import type { InputRef } from "antd/es/input";
import type { TextAreaRef } from "antd/es/input/TextArea";

/**
 * What a ref on PhiTextControl's field reaches: focus, blur, selection. Named here so a Widget holding
 * one types against the Control rather than against the primitive drawn inside it.
 */
export type PhiTextControlInputRef = InputRef;
export type PhiTextControlTextAreaRef = TextAreaRef;

export type PhiTextInputType =
  | "text"
  | "url"
  | "phone"
  | "email"
  | "password"
  | "search"
  /*
   * A string of digits -- a code read off an authenticator, a postcode, an account number. Typed as
   * text, so a leading zero survives and nothing is summed or rounded, but offered with the digit keypad
   * on a phone. Named for what is entered rather than for one thing it is used for.
   */
  | "digits";

/** The element type and keyboard a text field of an input type is drawn with. */
export type PhiResolvedTextInputKind = {
  type: "text" | "url" | "tel" | "email" | "password" | "search";
  inputMode?: "text" | "url" | "tel" | "email" | "search" | "numeric";
};

export function resolvePhiTextInputKind(inputType: PhiTextInputType | null | undefined): PhiResolvedTextInputKind {
  switch (inputType) {
    case "url":
      return { type: "url", inputMode: "url" };
    case "phone":
      return { type: "tel", inputMode: "tel" };
    case "email":
      return { type: "email", inputMode: "email" };
    case "password":
      return { type: "password", inputMode: "text" };
    case "search":
      return { type: "search", inputMode: "search" };
    case "digits":
      return { type: "text", inputMode: "numeric" };
    case "text":
    default:
      return { type: "text", inputMode: "text" };
  }
}
