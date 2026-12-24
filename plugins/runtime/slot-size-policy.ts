import { isValidElement, type CSSProperties, type ReactNode } from "react";

import type {
  PhiSlotAxisSizePolicy,
  PhiSlotSizePolicy,
  PhiSlotSizePolicyValue,
  PhiNormalizedSlotSizePolicy,
} from "../../types";
import type { PhiCssLengthUnit } from "../../types/length";
import {
  PHI_SLOT_BLOCK_PLACEMENT_MARGIN_STYLE,
  PHI_SLOT_INLINE_PLACEMENT_MARGIN_STYLE,
} from "../../components/layouts/phi-layout-contract";
import {
  resolvePhiRenderableBlockGeometry,
  type PhiRenderableBlockGeometryInput,
  type PhiResolvedBlockGeometry,
  type PhiResolvedBlockLength,
  readPhiRenderableBlockLength,
} from "../../types/renderable-block-geometry";
import {
  PHI_BLOCK_PROFILED_ATTRIBUTE,
  phiBlockGeometryQueriesRoom,
  resolvePhiBlockProfileStyle,
  type PhiBlockProfileStyle,
} from "../../helpers/block-geometry-profiles";

export type PhiSlotChildKind = "widget" | "layout";

export type PhiSlotChildSizing = {
  policy: PhiNormalizedSlotSizePolicy;
  explicitInlineSize: boolean;
  explicitBlockSize: boolean;
  minInlineSize?: CSSProperties["minWidth"];
  minBlockSize?: CSSProperties["minHeight"];
  maxInlineSize?: CSSProperties["maxWidth"];
  maxBlockSize?: CSSProperties["maxHeight"];
  /**
   * The child names a value per profile, so the box that offers it room has to be the `phi-slot`
   * container its queries ask (design/RESPONSIVE_BLOCK_GEOMETRY.md, "Only where it is needed").
   */
  queriesRoom: boolean;
};

/*
 * What a child sizes like when nothing says otherwise.
 *
 * Every Widget and Layout definition states its own policy (`slotSizePolicy` is required there), so this
 * is no longer the answer any of them relies on. What is left for it: a policy that arrives from a config
 * rather than from a definition and is absent, and an object form that names one axis and leaves the
 * other open. The two entries stay apart because the open axis of a Layout and of a Widget do want
 * different answers -- a Layout has no size of its own and takes the room it is given, a Widget is its
 * content until it says otherwise.
 */
const PHI_SLOT_CHILD_DEFAULT_POLICY: Record<PhiSlotChildKind, PhiNormalizedSlotSizePolicy> = {
  widget: {
    inline: "intrinsic",
    block: "intrinsic",
  },
  layout: {
    inline: "fill",
    block: "fill",
  },
};

function normalizePhiSlotPolicyAxis(
  axis: PhiSlotAxisSizePolicy | null | undefined,
  fallback: PhiSlotAxisSizePolicy,
) {
  return axis === "fill" || axis === "fixed" || axis === "intrinsic" ? axis : fallback;
}

/**
 * The value a by-config policy holds for this config.
 *
 * Only a top-level config field with a string or boolean value is read (a boolean as the key `"true"` or
 * `"false"`); a missing field, any other value, an unknown value and no config at all give `otherwise`. A policy that is already a value passes through.
 */
function resolvePhiSlotSizePolicyValue(
  policy: PhiSlotSizePolicy | null | undefined,
  config: Record<string, unknown> | null | undefined,
): PhiSlotSizePolicyValue | null | undefined {
  if (policy == null || typeof policy === "string" || !("configField" in policy)) {
    return policy;
  }
  const field = config?.[policy.configField];
  const selected = typeof field === "boolean" ? String(field) : field;
  return typeof selected === "string" && Object.hasOwn(policy.byValue, selected)
    ? policy.byValue[selected]
    : policy.otherwise;
}

/**
 * `config` is the config of the block whose policy this is; a by-config policy reads its field there.
 * A caller without the block's config passes `null` and gets `otherwise`.
 */
export function resolvePhiSlotSizePolicy(
  policy: PhiSlotSizePolicy | null | undefined,
  kind: PhiSlotChildKind,
  config: Record<string, unknown> | null | undefined,
): PhiNormalizedSlotSizePolicy {
  const fallback = PHI_SLOT_CHILD_DEFAULT_POLICY[kind];
  const value = resolvePhiSlotSizePolicyValue(policy, config);

  if (value == null) {
    return fallback;
  }

  /*
   * Stated `intrinsic` means intrinsic, on both axes, for a Layout as much as for a Widget.
   *
   * It used to fall through to the kind's default, which for a Widget happens to be the same answer and
   * for a Layout is the opposite one: a Layout asking to be its content would have filled its slot. No
   * Layout asked, so nothing moved -- but the word has to mean what it says now that every definition
   * has to say it.
   */
  if (value === "intrinsic") {
    return {
      inline: "intrinsic",
      block: "intrinsic",
    };
  }

  if (value === "fill") {
    return {
      inline: "fill",
      block: "fill",
    };
  }

  if (value === "rest") {
    return {
      inline: "fill",
      block: "fill",
      takesRest: true,
    };
  }

  if (value === "fill-inline") {
    return {
      inline: "fill",
      block: "intrinsic",
    };
  }

  if (value === "fill-block") {
    return {
      inline: "intrinsic",
      block: "fill",
    };
  }

  if (value === "fixed") {
    return {
      inline: "fixed",
      block: "fixed",
    };
  }

  return {
    inline: normalizePhiSlotPolicyAxis(value.inline, fallback.inline),
    block: normalizePhiSlotPolicyAxis(value.block, fallback.block),
  };
}

export function resolvePhiSlotChildExplicitAxes(geometry: PhiResolvedBlockGeometry) {
  return {
    explicitInlineSize: geometry.explicitInline,
    explicitBlockSize: geometry.explicitBlock,
  };
}

/**
 * The policy a child actually runs on, which is not always the one it declared.
 *
 * An axis that states a size of its own is fixed on that axis, whatever the policy said. A Layout's
 * declared policy is fill on both axes and a width used to be recorded beside it without changing it:
 * the child then claimed the whole axis while measuring something else, so the slot stretched, and a
 * Layout with an anchor had nothing left to place. Every caller had to remember to subtract the one
 * from the other, and the callers that forgot were the bugs.
 *
 * A maximum is deliberately not a size. `maxWidth` means "fill, but no further than this" -- a column
 * of copy at a readable measure still wants the width it is given, up to the cap. It stays filling and
 * is merely capped; what it needs is not a different policy but a Layout that places it rather than
 * stretching it, which is the anchor's job.
 *
 * Applied where the sizing is resolved rather than offered as something to call, because a size can
 * also arrive at runtime -- a Signal that sets a width has to flip the policy the same way a stored
 * config does, and a rule that has to be remembered at each site is a rule that is already broken.
 */
export function resolvePhiEffectiveSlotSizePolicy(
  policy: PhiNormalizedSlotSizePolicy,
  explicit: { explicitInlineSize?: boolean; explicitBlockSize?: boolean } | null | undefined,
): PhiNormalizedSlotSizePolicy {
  const inline = explicit?.explicitInlineSize === true ? "fixed" : policy.inline;
  const block = explicit?.explicitBlockSize === true ? "fixed" : policy.block;
  if (inline === policy.inline && block === policy.block) {
    return policy;
  }
  // The flag is carried as it stands: the Flex Layout asks for it together with a main axis that still fills.
  return policy.takesRest === true ? { inline, block, takesRest: true } : { inline, block };
}

/*
 * A minimum that asks for room: a length above zero, or an expression. `0` is how a flex child is let
 * shrink and a keyword measures the content itself; neither asks for more than the slot has.
 */
function statesPhiMinimum(length: PhiResolvedBlockLength | null) {
  if (length == null) return false;
  return length.part ? length.part.value > 0 : /^(calc|min|max|clamp|var)\(/u.test(length.css);
}

/**
 * Whether the block states a minimum width, at any profile. Such a block's frame keeps the width its slot
 * gives it and scrolls sideways where that is less, the minimum holding inside the frame
 * (design/RESPONSIVE_BLOCK_GEOMETRY.md, "A minimum width scrolls").
 */
export function phiSlotChildStatesMinWidth(geometry: PhiResolvedBlockGeometry) {
  return [geometry.inline, geometry.profiles?.medium.inline, geometry.profiles?.wide.inline]
    .some((axis) => axis != null && statesPhiMinimum(axis.min));
}

/** `phiSlotChildStatesMinWidth` for a block's stored config. */
export function phiSlotChildConfigStatesMinWidth(config: PhiRenderableBlockGeometryInput | null | undefined) {
  return phiSlotChildStatesMinWidth(resolvePhiRenderableBlockGeometry(config));
}

/**
 * What a scrolling frame hands its content in place of a minimum of its own: the minimum per profile,
 * read by `styles/layout.css`. All three are always written, since custom properties inherit.
 */
export function resolvePhiSlotChildContentMinimum(geometry: PhiResolvedBlockGeometry): Record<string, string> {
  const at = (axis: PhiResolvedBlockGeometry["inline"]) => axis.min?.css ?? "0";
  return {
    "--phi-slot-content-min-width": at(geometry.inline),
    "--phi-slot-content-min-width-medium": at(geometry.profiles?.medium.inline ?? geometry.inline),
    "--phi-slot-content-min-width-wide": at(geometry.profiles?.wide.inline ?? geometry.inline),
  };
}

/**
 * The minimum a Layout may ask of the slot it gives a child: never more than the room there is. The rest
 * is the child frame's to scroll.
 */
export function capPhiSlotMinimum<TValue extends CSSProperties["minWidth"]>(minimum: TValue) {
  const length = readPhiRenderableBlockLength(minimum);
  return statesPhiMinimum(length) ? `min(100%, ${length!.css})` : minimum;
}

export function resolvePhiSlotChildSizeConstraints(geometry: PhiResolvedBlockGeometry) {
  return {
    minInlineSize: geometry.inline.min?.css,
    minBlockSize: geometry.block.min?.css,
    maxInlineSize: geometry.inline.max?.css,
    maxBlockSize: geometry.block.max?.css,
  };
}

/**
 * The sizing a client-enhanced slot child hands to the parent layout, resolved rather than referred.
 *
 * A Widget that needs a client frame is rendered through the Render Client Host, and the parent layout
 * still has to learn how it sizes. Passing the block config along for the parent to read looked like the
 * small move, and it put the same object in two places of one element's props. React's serializer writes
 * the second one as a reference back into the element it is still building, to be filled in once that
 * element exists -- and element props are frozen on creation in development, so the write can throw
 * `Cannot assign to read only property 'config'` and take the Widget's whole render with it. The account
 * menu was lost to exactly that shape, from a different source; see the Account Widget plugin.
 *
 * Resolved values carry the same information and share nothing, so there is no reference to fill in.
 * The policy is built here as a plain object, `takesRest` included.
 */
export function resolvePhiSlotChildSizingForConfig(
  kind: PhiSlotChildKind,
  slotSizePolicy: PhiSlotSizePolicy | null | undefined,
  config: PhiRenderableBlockGeometryInput | null | undefined,
): PhiSlotChildSizing {
  const geometry = resolvePhiRenderableBlockGeometry(config);
  const explicit = resolvePhiSlotChildExplicitAxes(geometry);
  return {
    policy: resolvePhiEffectiveSlotSizePolicy(resolvePhiSlotSizePolicy(slotSizePolicy, kind, config), explicit),
    ...explicit,
    ...resolvePhiSlotChildSizeConstraints(geometry),
    queriesRoom: phiBlockGeometryQueriesRoom(geometry),
  };
}

export function buildPhiSlotChildClassName(policy: PhiNormalizedSlotSizePolicy) {
  return [
    "phi-slot-child",
    `phi-slot-child--inline-${policy.inline}`,
    `phi-slot-child--block-${policy.block}`,
  ].join(" ");
}

export function buildPhiSlotChildDataAttributes(
  policy: PhiNormalizedSlotSizePolicy,
  options?: {
    explicitInlineSize?: boolean;
    explicitBlockSize?: boolean;
    minInlineSize?: CSSProperties["minWidth"];
    minBlockSize?: CSSProperties["minHeight"];
    maxInlineSize?: CSSProperties["maxWidth"];
    maxBlockSize?: CSSProperties["maxHeight"];
  },
) {
  const explicitInlineSize = options?.explicitInlineSize === true;
  const explicitBlockSize = options?.explicitBlockSize === true;
  const fillInline = policy.inline === "fill";
  const fillBlock = policy.block === "fill";
  const serializeSize = (value: CSSProperties["width"] | undefined) =>
    typeof value === "number" ? `${value}px` : value;

  return {
    "data-phi-slot-size-inline": policy.inline,
    "data-phi-slot-size-block": policy.block,
    "data-phi-slot-rest": policy.takesRest === true ? "true" : undefined,
    "data-phi-layout-fill-slot": fillInline || fillBlock ? "true" : undefined,
    "data-phi-layout-explicit-width": explicitInlineSize ? "true" : undefined,
    "data-phi-layout-explicit-height": explicitBlockSize ? "true" : undefined,
    "data-phi-slot-min-inline-size": serializeSize(options?.minInlineSize),
    "data-phi-slot-min-block-size": serializeSize(options?.minBlockSize),
    "data-phi-slot-max-inline-size": serializeSize(options?.maxInlineSize),
    "data-phi-slot-max-block-size": serializeSize(options?.maxBlockSize),
  };
}

export function resolvePhiSlotChildSizing(
  child: ReactNode,
  fallbackKind: PhiSlotChildKind = "widget",
): PhiSlotChildSizing {
  if (!isValidElement(child)) {
    return {
      policy: resolvePhiSlotSizePolicy(undefined, fallbackKind, null),
      explicitInlineSize: false,
      explicitBlockSize: false,
      queriesRoom: false,
    };
  }

  const props = child.props as {
    slotSizePolicy?: PhiSlotSizePolicy | null;
    kind?: PhiSlotChildKind;
    explicitInlineSize?: unknown;
    explicitBlockSize?: unknown;
    config?: PhiRenderableBlockGeometryInput | null;
    "data-phi-slot-size-inline"?: unknown;
    "data-phi-slot-size-block"?: unknown;
    "data-phi-slot-rest"?: unknown;
    "data-phi-layout-explicit-width"?: unknown;
    "data-phi-layout-explicit-height"?: unknown;
    "data-phi-slot-min-inline-size"?: unknown;
    "data-phi-slot-min-block-size"?: unknown;
    "data-phi-slot-max-inline-size"?: unknown;
    "data-phi-slot-max-block-size"?: unknown;
    [PHI_BLOCK_PROFILED_ATTRIBUTE]?: unknown;
    slotChildSizing?: PhiSlotChildSizing | null;
  };

  const sizingProps = props.slotChildSizing;
  if (sizingProps?.policy) {
    return sizingProps;
  }

  const configGeometry = resolvePhiRenderableBlockGeometry(props.config);
  const configConstraints = resolvePhiSlotChildSizeConstraints(configGeometry);
  /*
   * A size stated in the child's config is as explicit as one stated in its flags. A bare frame handed
   * only `config` used to read as unsized here while the frame itself drew it fixed, so the Layout
   * stretched what the frame had sized.
   */
  const configExplicit = resolvePhiSlotChildExplicitAxes(configGeometry);
  const queriesRoom =
    phiBlockGeometryQueriesRoom(configGeometry) || typeof props[PHI_BLOCK_PROFILED_ATTRIBUTE] === "string";

  if (props.slotSizePolicy != null || props.kind != null) {
    const resolvedKind =
      props.kind === "widget" || props.kind === "layout"
        ? props.kind
        : fallbackKind;

    const explicit = {
      explicitInlineSize:
        props.explicitInlineSize === true
        || props["data-phi-layout-explicit-width"] === "true"
        || configExplicit.explicitInlineSize,
      explicitBlockSize:
        props.explicitBlockSize === true
        || props["data-phi-layout-explicit-height"] === "true"
        || configExplicit.explicitBlockSize,
    };

    return {
      policy: resolvePhiEffectiveSlotSizePolicy(
        resolvePhiSlotSizePolicy(props.slotSizePolicy, resolvedKind, props.config),
        explicit,
      ),
      ...explicit,
      ...configConstraints,
      queriesRoom,
    };
  }

  const policy = resolvePhiSlotSizePolicy(
    {
      inline:
        props["data-phi-slot-size-inline"] === "fill" ||
        props["data-phi-slot-size-inline"] === "fixed" ||
        props["data-phi-slot-size-inline"] === "intrinsic"
          ? props["data-phi-slot-size-inline"]
          : undefined,
      block:
        props["data-phi-slot-size-block"] === "fill" ||
        props["data-phi-slot-size-block"] === "fixed" ||
        props["data-phi-slot-size-block"] === "intrinsic"
          ? props["data-phi-slot-size-block"]
          : undefined,
    },
    fallbackKind,
    props.config,
  );
  const dataPolicy: PhiNormalizedSlotSizePolicy =
    props["data-phi-slot-rest"] === "true" ? { ...policy, takesRest: true } : policy;

  const explicit = {
    explicitInlineSize: props["data-phi-layout-explicit-width"] === "true" || configExplicit.explicitInlineSize,
    explicitBlockSize: props["data-phi-layout-explicit-height"] === "true" || configExplicit.explicitBlockSize,
  };

  return {
    // Idempotent: an element that already wrote the effective policy into its attributes says the same again.
    policy: resolvePhiEffectiveSlotSizePolicy(dataPolicy, explicit),
    ...explicit,
    queriesRoom,
    minInlineSize:
      configConstraints.minInlineSize ??
      (typeof props["data-phi-slot-min-inline-size"] === "string"
        ? props["data-phi-slot-min-inline-size"]
        : undefined),
    minBlockSize:
      configConstraints.minBlockSize ??
      (typeof props["data-phi-slot-min-block-size"] === "string"
        ? props["data-phi-slot-min-block-size"]
        : undefined),
    maxInlineSize:
      configConstraints.maxInlineSize ??
      (typeof props["data-phi-slot-max-inline-size"] === "string"
        ? props["data-phi-slot-max-inline-size"]
        : undefined),
    maxBlockSize:
      configConstraints.maxBlockSize ??
      (typeof props["data-phi-slot-max-block-size"] === "string"
        ? props["data-phi-slot-max-block-size"]
        : undefined),
  };
}

export function resolvePhiSlotChildBaseStyle(policy: PhiNormalizedSlotSizePolicy): CSSProperties {
  return {
    minWidth: 0,
    minHeight: 0,
    maxWidth: "100%",
    maxHeight: "100%",
    /*
     * Whatever the Layout says, which is what an anchor is.
     *
     * A child is a flex item, and a stylesheet that stretches it takes the decision away from the
     * Layout holding it: a stretched item is placed at the start of the cross axis, and a child that
     * caps its own width -- a column at a readable measure -- then sits in the corner of a Layout
     * anchored to the centre, looking as though the anchor did nothing. Stated here, and `auto` rather
     * than a value, so it still stretches wherever the Layout asks for stretch, which is what a Layout
     * with no anchor asks for.
     */
    alignSelf: "auto",
    /*
     * And where a Layout stretched this child in order to give it a width, this is how it is still
     * placed: the slot hands down `--phi-slot-inline-margin`, which is `auto` on the side the anchor
     * pulls towards and `0` everywhere else. A child that fills edge to edge has no room to be moved
     * in and the auto margins come to nothing; a child that caps itself has, and lands where it was
     * asked to. `0` by default, so a child whose slot says nothing keeps the margins it always had.
     *
     * Both axes, because a row that caps a child's height and anchors it to the bottom has the same
     * room left over as a column that caps its width. The properties were named `cross` while they
     * only ever wrote `margin-inline`, and under that name the missing half went unnoticed.
     *
     * Two longhands per axis rather than the `marginInline` shorthand: React writes a shorthand out as
     * two longhands on the server and keeps it whole in the browser, and the two trees then disagree on
     * an attribute React will not patch up.
     */
    ...PHI_SLOT_INLINE_PLACEMENT_MARGIN_STYLE,
    ...PHI_SLOT_BLOCK_PLACEMENT_MARGIN_STYLE,
    ...(policy.inline === "fill" ? { width: "100%" } : policy.inline === "intrinsic" ? { width: "fit-content" } : {}),
    ...(policy.block === "fill" ? { height: "100%" } : policy.block === "intrinsic" ? { height: "fit-content" } : {}),
  };
}

/*
 * A stated inline maximum, capped at the slot where the slot is a room.
 *
 * A maximum in a length that measures something other than the slot -- `px`, `em`, `rem`, `vw`, `vh` --
 * can state more room than there is, and `min(100%, ...)` lets the room win. A `%` maximum is already
 * measured against the slot, and an expression the vocabulary does not decode may carry its own
 * percentage; both are written plain.
 *
 * The cap is left off an `intrinsic` child, because there the `100%` is the thing that breaks it. Such a
 * child is `width: fit-content` and frequently stands in a box that shrinks to fit it -- the anchored
 * Overlay, a centred slot -- so the percentage is measured against a width that is being computed from
 * this element. A plain cyclic percentage merely behaves as `none`, but one inside a math function
 * cannot, so the browser drops the declaration whole and the stated maximum with it. That was the
 * Markdown Widget's finding: a stated maximum width that nothing honoured. Plain, the maximum holds, and
 * nothing overflows for the missing cap -- `fit-content` does not exceed the room it is offered.
 *
 * What the frame still cannot see is its parent: a `fixed` child inside a shrink-to-fit box meets the
 * same cyclic percentage, and the frame has no way to know it is in one. Its stated width wins there,
 * as it did before.
 */
const PHI_SLOT_CHILD_CAPPED_MAX_UNITS: readonly PhiCssLengthUnit[] = ["px", "em", "rem", "vw", "vh"];

function resolvePhiSlotChildInlineMaximum(
  max: PhiResolvedBlockLength | null,
  inlinePolicy: PhiSlotAxisSizePolicy,
): string | undefined {
  if (max == null) {
    return undefined;
  }

  const capped =
    inlinePolicy !== "intrinsic" &&
    max.part != null &&
    PHI_SLOT_CHILD_CAPPED_MAX_UNITS.includes(max.part.unit);

  return capped ? `min(100%, ${max.css})` : max.css;
}

/*
 * The frame's own box, from the geometry read once.
 *
 * The block axis takes no cap, which is the inline rule read the other way round: a percentage height is
 * measured against a containing block whose height is `auto` in the ordinary case, so `min(100%, ...)`
 * there would meet the cyclic percentage as the rule rather than as the exception. A stated block
 * maximum is written as it stands.
 */
export function resolvePhiSlotChildSizeStyle(
  geometry: PhiResolvedBlockGeometry,
  policy: PhiNormalizedSlotSizePolicy,
): CSSProperties {
  const maxWidth = resolvePhiSlotChildInlineMaximum(geometry.inline.max, policy.inline);

  return {
    ...(geometry.inline.size == null ? {} : { width: geometry.inline.size.css }),
    ...(geometry.block.size == null ? {} : { height: geometry.block.size.css }),
    ...(geometry.inline.min == null ? {} : { minWidth: geometry.inline.min.css }),
    ...(geometry.block.min == null ? {} : { minHeight: geometry.block.min.css }),
    ...(maxWidth == null ? {} : { maxWidth }),
    ...(geometry.block.max == null ? {} : { maxHeight: geometry.block.max.css }),
  };
}

/** What the frame writes where a profile states nothing: its own base style for a block without geometry. */
const PHI_SLOT_CHILD_UNSTATED_PROFILE_VALUES = {
  width: "auto",
  height: "auto",
  "min-width": "0",
  "min-height": "0",
  "max-width": "100%",
  "max-height": "100%",
} as const;

/**
 * The frame's profile answers, handed to the stylesheet (`helpers/block-geometry-profiles.ts`).
 *
 * The cap rule applies per profile by the same test as the base answer: an absolute inline maximum is
 * capped at the slot unless the child is `intrinsic`. A declaration handed over is left out of the
 * frame's inline style -- base style included -- because an inline declaration beats every
 * `@container` rule.
 */
export function resolvePhiSlotChildProfileStyle(
  geometry: PhiResolvedBlockGeometry,
  policy: PhiNormalizedSlotSizePolicy,
): PhiBlockProfileStyle {
  return resolvePhiBlockProfileStyle(geometry, {
    unstated: PHI_SLOT_CHILD_UNSTATED_PROFILE_VALUES,
    inlineMaximum: (maximum) => resolvePhiSlotChildInlineMaximum(maximum, policy.inline) ?? maximum.css,
  });
}
