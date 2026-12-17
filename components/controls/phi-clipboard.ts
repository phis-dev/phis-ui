/**
 * Writes text to the clipboard: true where it was written, false where the browser has no clipboard or
 * refused. The one clipboard write of the package -- the reveal-once Dialog, the Markdown code block's
 * copy button, the Asset Inspector and the CDN table all copy through it. A leaf, so a Public page that
 * copies does not pull a Dialog into its graph.
 */
export async function writePhiClipboardText(
  value: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined = typeof navigator === "undefined" ? undefined : navigator.clipboard,
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
