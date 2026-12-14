"use client";

import { createElement, lazy, Suspense, type ReactNode } from "react";
import type { LinkProps } from "antd/es/typography/Link";
import type { ParagraphProps } from "antd/es/typography/Paragraph";
import type { TextProps } from "antd/es/typography/Text";
import type { TitleProps } from "antd/es/typography/Title";

/**
 * Text, headings, paragraphs and links.
 *
 * `presentation` rather than four exported components, because that is how this package already
 * resolves a primitive with several shapes: `PhiTextControl presentation="textarea"` stands in for
 * `Input.TextArea`. One name to import, one place to change, and the four shapes stay distinguishable
 * in the type -- `level` is offered on a title and nowhere else, `href` on a link and nowhere else.
 *
 * It is named `PhiTypographyControl` because `PhiTextControl` is taken: that one is Ant Design `Input`.
 * The near-miss is worth the sentence, since "text control" is what somebody reaching for this would
 * guess and they would land on a form field.
 *
 * It draws the element itself -- the same elements and class shape Ant Design's Typography produces,
 * styled from the same tokens in `styles/controls.css` ("Typography") -- and loads the primitive only
 * for what it alone does: `copyable`, `ellipsis` and `editable` (`phi-typography-control-adapter.tsx`).
 * The primitive imports its inline editor and its ellipsis tooltip unconditionally, and with them Ant
 * Design's Input and the whole Form library: every page with a line of text, the Landing among them,
 * shipped a Form engine it never ran. Until the primitive has loaded, such a text is drawn plainly.
 */
export type PhiTypographyControlProps =
  | ({ presentation?: "text" } & TextProps)
  | ({ presentation: "title" } & PhiTypographyTitleProps)
  | ({ presentation: "paragraph" } & ParagraphProps)
  | ({ presentation: "link" } & LinkProps);

/** A step of the Theme's heading scale (`--phi-font-size-heading-N`): 1 the largest, 5 the smallest. */
export type PhiTypographyTitleSize = 1 | 2 | 3 | 4 | 5;

/**
 * A heading in a page's content: `h2` to `h6`, never `h1`.
 *
 * Every page has one `h1`, and the page frame draws it from the Page's title (CMS.md, "The page's
 * heading"); a heading a Widget draws stands under it. `level` is the element -- the outline a screen
 * reader walks -- and `size` the step of the scale it is drawn at. Without `size` an element looks as the
 * same number always has: `h2` at step 2, `h3` at 3, `h4` at 4, `h5` and `h6` at 5. A Markdown `#` is an
 * `h2` at step 1 (`markdown-body-client.tsx`).
 *
 * Copying, ellipsis and inline editing are not offered on a heading: they are what Ant Design's own
 * Typography does (`phi-typography-control-adapter.tsx`), and its `Title` draws `h1` to `h5` by its own
 * size rules, so it could neither draw an `h6` nor set a size apart from the element.
 */
export type PhiTypographyTitleProps = Omit<TitleProps, "level" | "copyable" | "ellipsis" | "editable"> & {
  level?: 2 | 3 | 4 | 5 | 6;
  size?: PhiTypographyTitleSize;
};

/**
 * The class that draws a step of the heading scale, for a text that looks like a heading and is none: a
 * page's title shown where the page frame's `h1` already says it (the Page title Widget, an entry's
 * header). Set beside `phi-typography`, which a `paragraph` presentation carries.
 */
export function resolvePhiTypographyHeadingClassName(size: PhiTypographyTitleSize) {
  return `phi-typography--heading-${size}`;
}

/** The step an element is drawn at where its caller names none. */
function resolveTitleSize(level: number, size: number | undefined): PhiTypographyTitleSize {
  if (size !== undefined && size >= 1 && size <= 5) return size as PhiTypographyTitleSize;
  return Math.min(Math.max(level, 1), 5) as PhiTypographyTitleSize;
}

const PhiTypographyControlAdapter = lazy(() =>
  import("./phi-typography-control-adapter")
    .then((module) => ({ default: module.PhiTypographyControlAdapter })));

type PhiTypographyDecorations = {
  strong?: boolean;
  underline?: boolean;
  delete?: boolean;
  code?: boolean;
  mark?: boolean;
  keyboard?: boolean;
  italic?: boolean;
};

/** The decorations as nested elements, in the order the primitive nests them. */
function decorate(content: ReactNode, decorations: PhiTypographyDecorations): ReactNode {
  let current = content;
  const wrap = (tag: string, needed: boolean | undefined) => {
    if (needed) current = createElement(tag, null, current);
  };
  wrap("strong", decorations.strong);
  wrap("u", decorations.underline);
  wrap("del", decorations.delete);
  wrap("code", decorations.code);
  wrap("mark", decorations.mark);
  wrap("kbd", decorations.keyboard);
  wrap("i", decorations.italic);
  return current;
}

function PhiTypographyElement(props: PhiTypographyControlProps) {
  const {
    presentation = "text",
    children,
    className,
    type,
    disabled,
    strong,
    underline,
    delete: deleted,
    code,
    mark,
    keyboard,
    italic,
    copyable: _copyable,
    ellipsis: _ellipsis,
    editable: _editable,
    level,
    size,
    ...rest
  } = props as PhiTypographyControlProps & PhiTypographyDecorations & {
    type?: string;
    disabled?: boolean;
    copyable?: unknown;
    ellipsis?: unknown;
    editable?: unknown;
    level?: number;
    size?: number;
    className?: string;
    children?: ReactNode;
  };
  const titleLevel = level !== undefined && level >= 2 && level <= 6 ? level : 2;
  const tag = presentation === "title"
    ? `h${titleLevel}`
    : presentation === "paragraph"
      ? "div"
      : presentation === "link"
        ? "a"
        : "span";
  const classes = [
    "phi-typography",
    presentation === "link" ? "phi-typography--link" : null,
    presentation === "title" ? resolvePhiTypographyHeadingClassName(resolveTitleSize(titleLevel, size)) : null,
    type ? `phi-typography--${type}` : null,
    disabled ? "phi-typography--disabled" : null,
    className ?? null,
  ].filter(Boolean).join(" ");
  const linkRest = rest as { target?: string; rel?: string };
  const elementProps = {
    ...rest,
    className: classes,
    ...(presentation === "link" && linkRest.rel === undefined && linkRest.target === "_blank"
      ? { rel: "noopener noreferrer" }
      : {}),
    ...(disabled && presentation === "link" ? { "aria-disabled": true } : {}),
  };
  const decorations = { strong, underline, delete: deleted, code, mark, keyboard, italic };
  return createElement(tag, elementProps, decorate(children, decorations));
}

export function PhiTypographyControl(props: PhiTypographyControlProps) {
  const special = props as { copyable?: unknown; ellipsis?: unknown; editable?: unknown };
  // A heading never goes to the primitive (`PhiTypographyTitleProps`), whatever a cast let through.
  if (props.presentation === "title" || (!special.copyable && !special.ellipsis && !special.editable)) {
    return <PhiTypographyElement {...props} />;
  }
  return (
    <Suspense fallback={<PhiTypographyElement {...props} />}>
      <PhiTypographyControlAdapter {...props} />
    </Suspense>
  );
}
