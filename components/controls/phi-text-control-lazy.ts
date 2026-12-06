"use client";

import dynamic from "next/dynamic";

/*
 * The doors into Ant Design's Input stack (`phi-text-control-adapter.tsx`): the text field's and the code
 * cells', one `import()` of one file, so a page loads the stack once whichever Controls draw it.
 *
 * They live in a file of their own, held by the common render client manifest
 * (`client-manifests/common.ts`) and so loaded with the first load of every page, because Turbopack works out
 * an `import()` once for every chunk group the importing file stands in, leaving out what that group already
 * has. Written in `PhiTextControl` itself, the import stood in the search box's chunk group, the Form's and the
 * code Form's, each holding a different few modules of the stack already (the input kinds, Ant Design's
 * clear icon), and each got the stack as files of its own: the search box and the Form loaded it twice on
 * the contact page, and the server render preloaded a third set, worked out without any of them (measured
 * 06.12.2026). From the first load the import is worked out once, and every field, the server's preload
 * included, names the same files.
 */
export const PhiTextControlAdapter = dynamic(() =>
  import("./phi-text-control-adapter").then((module) => module.PhiTextControlAdapter));

export const PhiOtpControlAdapter = dynamic(() =>
  import("./phi-text-control-adapter").then((module) => module.PhiOtpControlAdapter));
