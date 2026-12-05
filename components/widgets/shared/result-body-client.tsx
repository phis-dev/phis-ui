"use client";

import type { PhiResultWidgetVisualStatus } from "../../../types/result-widget";
import { PhiButtonControl } from "../../controls/phi-button-control";
import { PhiResultControl } from "../../controls/phi-result-control";

export type PhiResultWidgetBodyProps = {
  config?: { status?: PhiResultWidgetVisualStatus; homeLink?: boolean };
  code?: string;
  title?: string;
  subTitle?: string;
  /**
   * Absent in the Canvas, where there is no Area to send anybody to: the target is resolved where the
   * result is rendered. Whether the link shows is `config.homeLink` and not this, so that switching it
   * in the Inspector shows up on the Canvas -- reading the target instead left an author toggling a
   * button they could not see.
   */
  homeHref?: string;
  homeLinkLabel?: string;
};

export function PhiResultWidgetBody({
  config,
  code,
  title,
  subTitle,
  homeHref,
  homeLinkLabel,
}: PhiResultWidgetBodyProps) {
  const renderedTitle = code && title && code !== title
    ? (
        <span style={{ display: "inline-flex", flexDirection: "column", gap: "var(--phi-padding-xxs)" }}>
          <span>{code}</span>
          <span style={{ fontSize: "var(--phi-font-size-lg)", fontWeight: 400 }}>{title}</span>
        </span>
      )
    : (title || code || "Information");

  return (
    <PhiResultControl
      status={config?.status ?? "info"}
      title={renderedTitle}
      subTitle={subTitle}
      extra={config?.homeLink
        /*
         * `external` although home is on this Site: it makes the link a plain anchor, so the browser loads
         * home as a fresh document instead of the client router navigating to it. A Result stands where a
         * request was refused, and a 404, 403 or 401 is decided in the Area Layout: the router keeps that
         * Layout for every address under the same root and fetches only what changes below it, so a client
         * navigation from the 404 to the Area's home showed the 404 again under the new address. A document
         * asks for the whole tree anew. An address on this Site wears no external mark.
         */
        ? <PhiButtonControl href={homeHref} external label={homeLinkLabel} type="primary" />
        : undefined}
    />
  );
}
