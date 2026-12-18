"use client";

import { lazy, Suspense, type ReactNode, type Ref } from "react";
import { Button, theme } from "antd";
import type { ButtonProps } from "antd";

import type { PhiControlSize } from "../../types/control";
import {
  PHI_THEME_GRADIENT_CSS_VARS,
  type PhiThemeGradientKey,
} from "../../theme/phi-theme-gradients";
import { PhiLink } from "../navigation/phi-link";
import type { PhiButtonType } from "./phi-button-types";
import { PhiHoverText } from "./phi-hover-text";

/*
 * Ant Design's Badge, loaded where a Button actually carries a count. Most Buttons carry none, and the
 * Landing's carry none at all, so a static import put the Badge and its scroll-number motion on every page
 * that draws a Button.
 */
const PhiLazyBadge = lazy(() => import("antd/es/badge"));

export type PhiControlBadgePresentation = {
  enabled?: boolean;
  value?: string | number | null;
  color?: string;
  overflowCount?: number;
  showZero?: boolean;
};

export type PhiButtonControlProps = {
  label?: ReactNode;
  ariaLabel?: string;
  /** For a button that is a toggle -- pause and play -- whether it is on. */
  ariaPressed?: boolean;
  /** Whether what the Button opens is open: a menu button's `aria-expanded`. */
  ariaExpanded?: boolean;
  /** The ids of the elements that describe the Button, space separated: its `aria-describedby`. */
  ariaDescribedBy?: string;
  /**
   * Renders the button as a link rather than a command.
   *
   * A Button without `onClick` is disabled on purpose -- a control that emits nothing is not a control
   * -- but a link emits nothing and still does something, so `href` lifts that rule for itself. The
   * anchor is a real one: it works before hydration and survives a page that mounts no Controller,
   * which is exactly the case a refusal page is.
   */
  href?: string;
  /**
   * Opens `href` in a new tab, and only ever together with `rel="noreferrer"`.
   *
   * A flag rather than `target` and `rel` of its own: the two are one decision, and a new tab without
   * `noreferrer` hands the opened page a handle back to this one. Making them separate props would make
   * that mistake the easy one.
   */
  newTab?: boolean;
  /**
   * Whether the destination is outside this Site, stated rather than guessed.
   *
   * Absent leaves the answer to the same string test every other link falls back to. A caller that
   * knows says so, and a caller that stores a structured target always knows: its target carries the
   * kind, and reading it off a regex would put the decision back in a place that cannot see the
   * difference between a Page and an address that merely starts the same way.
   */
  external?: boolean;
  tooltip?: ReactNode;
  /**
   * The icon, as an element. A name is resolved before it gets here -- `resolvePhiButtonIcon` for a
   * Widget's configured name, `PhiIcon` otherwise -- because a control draws and resolves nothing: resolving
   * here put the icon resolver and the whole name list into every page with a Button, the error pages among
   * them. A string is refused by the type, so a name can never be drawn as text.
   */
  icon?: Exclude<ReactNode, string>;
  type?: PhiButtonType;
  /** A round button is what an icon on its own wants, over a picture or in a toolbar. */
  shape?: ButtonProps["shape"];
  danger?: boolean;
  /**
   * Draws the button transparent with a coloured outline, for a surface the Theme's own fills fight.
   *
   * A hero over an image, a coloured band: there a filled button states a second background nobody
   * asked for. This is Ant Design's own flag rather than a `PhiButtonType` of its own, because it is
   * not a kind of button -- it is any kind of button, drawn for a background it does not own.
   */
  ghost?: boolean;
  /**
   * Fills the button with one of the Theme's gradient slots (theme/phi-theme-gradients.ts), whatever
   * `type` says: it is drawn as a primary button with the run over it (`styles/gradients.css`), so the
   * primary colour stays its edge and where the run is not drawn -- a disabled button -- its fallback.
   */
  gradient?: PhiThemeGradientKey;
  /**
   * Draws the button as a frosted pane of the ground of the mode it stands in, for a button over a picture
   * or a gradient -- where `ghost` keeps the outline and loses the words in a busy background.
   */
  glass?: boolean;
  disabled?: boolean;
  /**
   * Shown as it is and answering nothing: no hover, no press, no click -- where `disabled` greys it out.
   * A read-only toolbar button states something without being one to use. Its tooltip still opens.
   */
  readOnly?: boolean;
  loading?: boolean;
  htmlType?: ButtonProps["htmlType"];
  block?: boolean;
  size?: PhiControlSize;
  style?: ButtonProps["style"];
  badge?: PhiControlBadgePresentation;
  /**
   * A styling hook, for a surface that places the button with its own stylesheet.
   *
   * Authoring chrome is the case: its affordances are sized and positioned by the scaffold stylesheets,
   * which find them by class. A class carries no behaviour, so it stays inside what a Control may accept.
   */
  className?: string;
  /**
   * The button element itself, for something that has to measure or register it -- a drop target, the
   * scaffold a preview is taken from. Never a way to reach the element's own handlers.
   */
  ref?: Ref<HTMLButtonElement | HTMLAnchorElement>;
  onClick?: () => void;
};

const PHI_GLASS_BUTTON_FILTER = "blur(12px) saturate(140%)";

/* How far the badge centre sits outside the icon's top-right corner, in px. */
const PHI_ICON_ONLY_BADGE_OUTSET = 2;

export function PhiButtonControl({
  label,
  ariaLabel,
  ariaPressed,
  ariaExpanded,
  ariaDescribedBy,
  href,
  newTab,
  external,
  tooltip,
  icon,
  type = "default",
  shape,
  danger,
  ghost,
  gradient,
  glass,
  disabled,
  readOnly,
  loading,
  htmlType,
  block,
  size,
  style,
  badge,
  className,
  ref,
  onClick,
}: PhiButtonControlProps) {
  const { token } = theme.useToken();
  const visibleTooltip = typeof label === "string" && typeof tooltip === "string" && label === tooltip
    ? null
    : tooltip;
  const inert = disabled || (!readOnly && !onClick && !href && htmlType !== "submit");
  const gradientVars = gradient ? PHI_THEME_GRADIENT_CSS_VARS[gradient] : null;
  const paintedStyle = gradientVars
    ? {
        ...style,
        "--phi-control-gradient": `var(${gradientVars.paint})`,
        "--phi-control-gradient-text": `var(${gradientVars.text})`,
      } as ButtonProps["style"]
    : glass
      /* Inline, as the Shell's panes frost: a `backdrop-filter` in a stylesheet does not survive the build. */
      ? { ...style, backdropFilter: PHI_GLASS_BUTTON_FILTER, WebkitBackdropFilter: PHI_GLASS_BUTTON_FILTER }
      : style;
  const paintedClassName = [
    className,
    gradientVars ? "phi-btn-gradient" : null,
    glass && !gradientVars ? "phi-btn-glass" : null,
  ].filter(Boolean).join(" ") || undefined;
  const button = (
    <Button
      ref={ref}
      className={paintedClassName}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
      aria-describedby={ariaDescribedBy}
      type={gradientVars ? "primary" : glass ? "default" : type}
      shape={shape}
      danger={danger}
      ghost={ghost}
      disabled={inert}
      loading={loading}
      htmlType={htmlType}
      block={block}
      size={size}
      /* Not a pointer target at all, so the Button's own hover and press states never start. */
      style={readOnly ? { ...paintedStyle, pointerEvents: "none" } : paintedStyle}
      aria-disabled={readOnly || undefined}
      icon={icon}
      onClick={readOnly ? undefined : onClick}
    >
      {label}
    </Button>
  );
  /*
   * Through `PhiLink`, which is where this house decides between a client navigation and a plain
   * anchor -- and where `target="_blank"` and `rel` are one decision rather than two props that can
   * disagree. This control used to reach for `next/link` itself, so an external address went through
   * the client router and never received the `rel` that a new tab needs.
   *
   * Never prefetched. A button-shaped link is a deliberate action rather than somewhere the visitor is
   * already heading, so speculating on it buys nothing -- and on a refusal page, where this is what the
   * home link is made of, it buys a request for the Area root that the visitor never asked for. An Area
   * root that forwards turns that into two.
   *
   * The colour is the Button's. A link states one, and here the Button beneath it already has.
   */
  const linked = href && !disabled && !readOnly ? (
    <PhiLink
      href={href}
      {...(external === undefined ? {} : { external })}
      newTab={newTab}
      prefetch={false}
      style={{ display: "inline-flex", color: "inherit" }}
    >
      {button}
    </PhiLink>
  ) : button;
  /*
   * Ant Design centres the badge on the corner of what it wraps. Around a button with a label that is the
   * button's corner, but around an icon-only button the box is far larger than the icon and the count
   * floats beside it. So the count is moved in by the padding between box and icon, leaving it a little
   * outside the icon's corner. Box and icon follow the Button's own size tokens: the height is
   * `controlHeight*`, the icon inherits the content font size (`fontSize`, `fontSizeLG` for large).
   */
  const iconOnly = icon != null && (label == null || label === false || label === "");
  const iconOnlyHeight = size === "small" ? token.controlHeightSM : size === "large" ? token.controlHeightLG : token.controlHeight;
  const iconOnlySize = size === "large" ? token.fontSizeLG : token.fontSize;
  const iconOnlyInset = Math.max(0, Math.round((iconOnlyHeight - iconOnlySize) / 2 - PHI_ICON_ONLY_BADGE_OUTSET));
  /*
   * Rendered on the Server it is complete, and hydration waits for the chunk. Mounted in the browser before
   * the chunk is there, the Button stands without its count until it arrives.
   */
  const badged = badge?.enabled ? (
    <Suspense fallback={linked}>
      <PhiLazyBadge
        color={badge.color}
        count={badge.value ?? 0}
        overflowCount={badge.overflowCount}
        showZero={badge.showZero}
        size="small"
        offset={iconOnly && iconOnlyInset > 0 ? [-iconOnlyInset, iconOnlyInset] : undefined}
        // A labelled Button's count: moved in onto a pill's curve by styles/control-shape.css.
        className={iconOnly ? undefined : "phi-button-badge--labeled"}
        /*
         * Above the Button it wraps: in a joined group (`PhiCompactGroupControl`) every Button is positioned with a
         * z-index of 2 to 4 (Ant Design's compact item border collapse), and the count's own `auto` put it behind.
         */
        styles={{ indicator: { zIndex: 5 } }}
      >
        {linked}
      </PhiLazyBadge>
    </Suspense>
  ) : linked;

  if (!visibleTooltip) return badged;
  /*
   * A disabled button emits no pointer events, so the tooltip the primitive hangs on it never opens --
   * and a disabled button is exactly when the hover text matters most, because it is the only place the
   * reason it is off can be read. The wrapper is what catches the pointer instead, and it exists only
   * for that: an enabled button keeps the plain shape it always had.
   */
  const target = inert
    ? <span style={{ display: "inline-flex", cursor: "not-allowed" }}>{badged}</span>
    : readOnly
      ? <span style={{ display: "inline-flex" }}>{badged}</span>
      : badged;
  return <PhiHoverText title={visibleTooltip}>{target}</PhiHoverText>;
}
