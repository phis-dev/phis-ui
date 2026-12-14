"use client";

import { PhiEntryMeta, type PhiEntryListEntryView } from "../entry-list/client";

export type PhiEntryHeaderWidgetClientProps = {
  entry: PhiEntryListEntryView;
  parts: number;
  /**
   * Whether the entry's title is the page's: on its detail Page it is shown, not announced -- the page
   * frame's `h1` says it. Elsewhere it is an `h2` at the same size (`PhiEntryMeta`).
   */
  pageTitle: boolean;
  align: "start" | "center";
};

/**
 * An entry's opening, the way an article opens: the byline on the tags' line, flush right, above the title.
 * A centred header has no right edge to set it against, so there it stands under the title.
 */
export function PhiEntryHeaderWidgetClient({ entry, parts, pageTitle, align }: PhiEntryHeaderWidgetClientProps) {
  return (
    <header>
      <PhiEntryMeta
        entry={entry}
        parts={parts}
        title={pageTitle ? "page" : { level: 2, size: 1 }}
        byline={align === "center" ? "below" : "beside"}
        align={align}
      />
    </header>
  );
}
