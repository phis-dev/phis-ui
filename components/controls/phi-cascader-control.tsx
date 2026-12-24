"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";

import { Cascader } from "antd";
import type { CascaderProps, DefaultOptionType } from "antd/es/cascader";

import type { PhiControlSize } from "../../types/control";
import type { PhiControlOption } from "./phi-control-options";
import type { PhiTreeOption } from "../../types/tree";
import { PhiLabeledControl, usePhiControlLabel } from "./phi-labeled-control";
import { PhiDescriptionHint } from "./phi-description-tooltip-icon";
import { usePhiConfig } from "../root/phi-config-provider";
import { PhiIcon } from "../shell/phi-icon";

export type PhiCascaderNormalizeMode = "raw" | "path";

export type PhiCascaderOption = PhiControlOption;

/** What a click may choose (`PhiCascaderControl`'s `select`). */
export type PhiCascaderSelect = "any" | "options";

export function normalizePhiCascaderValue(
  value: string | null | undefined,
  options?: {
    separator?: string | null;
    rootValue?: string | null;
    normalize?: PhiCascaderNormalizeMode | null;
  },
) {
  const separator = options?.separator?.trim() || "/";
  const rootValue = options?.rootValue?.trim() || "/";
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed === rootValue) {
    return rootValue;
  }

  const normalizedInput = trimmed
    .replace(new RegExp(`^${escapeRegExp(separator)}+`), "")
    .replace(new RegExp(`${escapeRegExp(separator)}+$`), "");

  const segments = normalizedInput
    .split(separator)
    .map((segment) => {
      const rawSegment = segment.trim();
      if (options?.normalize !== "path") {
        return rawSegment;
      }

      return rawSegment
        .toLowerCase()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    })
    .filter(Boolean);

  return segments.length > 0 ? `${rootValue === separator ? separator : ""}${segments.join(separator)}` : rootValue;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function titleizeSegment(value: string, rootValue: string) {
  if (value === rootValue) {
    return rootValue;
  }

  return (
    value
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
      .join(" ") || rootValue
  );
}

function splitCascaderSegments(value: string, separator: string, rootValue: string) {
  const normalized = normalizePhiCascaderValue(value, { separator, rootValue, normalize: "raw" });
  return normalized === rootValue
    ? [rootValue]
    : normalized.replace(new RegExp(`^${escapeRegExp(separator)}+`), "").split(separator).filter(Boolean);
}

function joinCascaderSegments(segments: string[], separator: string, rootValue: string) {
  if (segments.length === 0 || segments[0] === rootValue) {
    return rootValue;
  }
  return `${rootValue === separator ? separator : ""}${segments.join(separator)}`;
}

function findOptionPath(
  options: DefaultOptionType[],
  normalizedValue: string,
  separator: string,
  rootValue: string,
): string[] | null {
  const targetSegments = splitCascaderSegments(normalizedValue, separator, rootValue);
  const visit = (nodes: DefaultOptionType[], segmentIndex: number, prefix: string[]): string[] | null => {
    const targetValue =
      targetSegments[segmentIndex] === rootValue
        ? rootValue
        : joinCascaderSegments(targetSegments.slice(0, segmentIndex + 1), separator, rootValue);

    for (const node of nodes) {
      if (node.value !== targetValue) {
        continue;
      }

      const currentPath = [...prefix, String(node.value)];
      if (segmentIndex === targetSegments.length - 1) {
        return currentPath;
      }

      const childPath = node.children ? visit(node.children as DefaultOptionType[], segmentIndex + 1, currentPath) : null;
      if (childPath) {
        return childPath;
      }
    }

    return null;
  };

  return visit(options, 0, []);
}

function insertCascaderOption(
  options: DefaultOptionType[],
  option: PhiCascaderOption,
  allowRoot: boolean,
  separator: string,
  rootValue: string,
  normalize: PhiCascaderNormalizeMode,
) {
  const value = normalizePhiCascaderValue(option.value, { separator, rootValue, normalize });
  if (value === rootValue) {
    if (allowRoot && !options.some((entry) => entry.value === rootValue)) {
      options.unshift({
        value: rootValue,
        label: option.label?.trim() || rootValue,
        title: "",
      });
    }
    return;
  }

  const segments = splitCascaderSegments(value, separator, rootValue);
  let currentOptions = options;

  segments.forEach((segment, index) => {
    const cumulativeValue = joinCascaderSegments(segments.slice(0, index + 1), separator, rootValue);
    let current = currentOptions.find((entry) => entry.value === cumulativeValue);
    if (!current) {
      current = {
        value: cumulativeValue,
        label: index === segments.length - 1 ? option.label?.trim() || titleizeSegment(segment, rootValue) : titleizeSegment(segment, rootValue),
        title: "",
      };
      currentOptions.push(current);
      currentOptions.sort((left, right) => String(left.label ?? "").localeCompare(String(right.label ?? "")));
    }
    /*
     * The option's own description lands on its own entry, also where that entry was made earlier as
     * the parent of a deeper one -- `/shop` stands in the tree before `/shop` itself is inserted.
     */
    if (index === segments.length - 1 && option.description && current.description == null) {
      current.description = option.description;
    }
    // The option's icon, like its description, belongs to its own entry and travels to the row drawn for it.
    if (index === segments.length - 1 && option.icon && current.icon == null) {
      current.icon = option.icon;
    }

    if (index < segments.length - 1) {
      current.children = (current.children as DefaultOptionType[] | undefined) ?? [];
      currentOptions = current.children as DefaultOptionType[];
    }
  });
}

/**
 * What the search reads of a row and the levels above it: the label, and the description beside it -- a
 * Page's address, say, which its title need not spell (`/walk-r5` under "Walk R5"). The TreeSelect's
 * search reads the same two.
 */
const PHI_CASCADER_SEARCH = {
  filter: (inputValue: string, path: DefaultOptionType[]) => {
    const needle = inputValue.toLowerCase();
    return path.some((option) => `${String(option.label)} ${String(option.description ?? "")}`.toLowerCase().includes(needle));
  },
};

/** What a level the Cascader made up stands under when it chooses nothing: a folder, as in the Page trees. */
const PHI_CASCADER_GROUP_ICON = "antd:folder";

/** Every level that holds others and is not an option of its own gets the folder icon. */
function markCascaderGroups(options: DefaultOptionType[], choosableValues: ReadonlySet<string>) {
  for (const option of options) {
    const children = option.children as DefaultOptionType[] | undefined;
    if (!children?.length) {
      continue;
    }
    if (option.icon == null && !choosableValues.has(String(option.value))) {
      option.icon = PHI_CASCADER_GROUP_ICON;
    }
    markCascaderGroups(children, choosableValues);
  }
}

function buildCascaderOptions(
  configuredOptions: readonly PhiCascaderOption[],
  currentValue: string,
  allowRoot: boolean,
  separator: string,
  rootValue: string,
  normalize: PhiCascaderNormalizeMode,
  choosableValues: ReadonlySet<string> | null,
) {
  const options: DefaultOptionType[] = [];
  /*
   * With `select: "options"` (`choosableValues` set) only what the options name is drawn as an entry of
   * its own. The root and the current value are otherwise added whether or not anybody offered them, and
   * a root nobody offered stood first in the list as a `/` that a click could not choose.
   */
  const offers = (value: string) => choosableValues == null || choosableValues.has(value);
  if (allowRoot && offers(rootValue)) {
    const configuredRoot = configuredOptions.find((option) =>
      normalizePhiCascaderValue(option.value, { separator, rootValue, normalize }) === rootValue);
    insertCascaderOption(
      options,
      { value: rootValue, label: configuredRoot?.label ?? rootValue },
      allowRoot,
      separator,
      rootValue,
      normalize,
    );
  }

  for (const option of configuredOptions) {
    insertCascaderOption(options, option, allowRoot, separator, rootValue, normalize);
  }

  if (offers(currentValue)) {
    insertCascaderOption(
      options,
      { value: currentValue, label: titleizeSegment(currentValue, rootValue) },
      allowRoot,
      separator,
      rootValue,
      normalize,
    );
  }
  if (choosableValues != null) {
    markCascaderGroups(options, choosableValues);
  }
  return options;
}

export function PhiCascaderControl({
  value,
  options,
  allowRoot = true,
  allowClear = false,
  expandTrigger = "click",
  select = "any",
  separator = "/",
  rootValue = "/",
  normalize = "raw",
  disabled = false,
  readOnly = false,
  label,
  ariaLabel,
  placeholder,
  size,
  onChange,
  onFocus,
  onBlur,
  classNames,
  getPopupContainer,
  style,
}: {
  value?: string | null;
  options?: readonly PhiCascaderOption[];
  allowRoot?: boolean;
  allowClear?: boolean;
  expandTrigger?: CascaderProps["expandTrigger"];
  /**
   * What a click may choose. `any` (the default) takes every level, so a path picker can stop at a parent;
   * `options` takes only a value the options name, and a level the Cascader made up from deeper paths is a
   * group that opens and chooses nothing, drawn under a folder icon -- a page picker, whose folders are no
   * Pages. Neither the root nor the current value is drawn there unless the options name it.
   */
  select?: PhiCascaderSelect;
  separator?: string;
  rootValue?: string;
  normalize?: PhiCascaderNormalizeMode;
  disabled?: boolean;
  readOnly?: boolean;
  label?: string;
  /** The accessible name where no visible label stands beside the field; it takes precedence over `label`. */
  ariaLabel?: string;
  placeholder?: string;
  size?: PhiControlSize;
  onChange?: (nextValue: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  classNames?: CascaderProps["classNames"];
  getPopupContainer?: CascaderProps["getPopupContainer"];
  style?: CSSProperties;
}) {
  const { labelId, labelledBy, fieldAria } = usePhiControlLabel(label, ariaLabel);
  const { token } = usePhiConfig();
  const resolvedSeparator = separator.trim() || "/";
  const resolvedRootValue = rootValue.trim() || "/";
  const normalizedValue = normalizePhiCascaderValue(value, {
    separator: resolvedSeparator,
    rootValue: resolvedRootValue,
    normalize,
  });
  const [searchValue, setSearchValue] = useState("");
  /*
   * A click on a level that chooses nothing (`select: "options"`) still closes Ant Design's popup, the way
   * a choice does. It stays open instead, on the level that was opened, so the click reads as "show me
   * what is in here" rather than as nothing.
   */
  const [open, setOpen] = useState(false);
  const keepOpen = useRef(false);
  // Set by a choice, cleared by typing: an Enter that chose a row must not commit the search over it.
  const choseOption = useRef(false);
  const choosableValues = useMemo(
    () => new Set((options ?? []).map((option) => normalizePhiCascaderValue(option.value, {
      separator: resolvedSeparator,
      rootValue: resolvedRootValue,
      normalize,
    }))),
    [normalize, options, resolvedRootValue, resolvedSeparator],
  );
  const cascaderOptions = useMemo(
    () => buildCascaderOptions(
      options ?? [],
      normalizedValue,
      allowRoot,
      resolvedSeparator,
      resolvedRootValue,
      normalize,
      select === "options" ? choosableValues : null,
    ),
    [allowRoot, choosableValues, normalize, normalizedValue, options, resolvedRootValue, resolvedSeparator, select],
  );
  const cascaderValue = findOptionPath(cascaderOptions, normalizedValue, resolvedSeparator, resolvedRootValue) ?? [];

  function commit(nextValue: string) {
    const normalizedNextValue = normalizePhiCascaderValue(nextValue, {
      separator: resolvedSeparator,
      rootValue: resolvedRootValue,
      normalize,
    });
    if (!allowRoot && normalizedNextValue === resolvedRootValue) {
      return;
    }
    if (select === "options" && !choosableValues.has(normalizedNextValue)) {
      keepOpen.current = true;
      return;
    }
    setSearchValue("");
    onChange?.(normalizedNextValue);
  }

  const control = (
    <Cascader
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      {...fieldAria}
      allowClear={allowClear}
      changeOnSelect
      expandTrigger={expandTrigger}
      open={open}
      onOpenChange={(next) => {
        if (!next && keepOpen.current) {
          keepOpen.current = false;
          return;
        }
        setOpen(next);
      }}
      rootClassName="phi-cascader-control"
      disabled={disabled || readOnly || !onChange}
      displayRender={(_, selectedOptions) => {
        const selectedLabels = (selectedOptions ?? [])
          .map((option) => option.label)
          .filter((label): label is NonNullable<typeof label> => label != null);
        // Keep the selected label non-primitive so rc-select cannot synthesize
        // a native HTML title from the visible Cascader text.
        return <>{selectedLabels.length > 0 ? selectedLabels.join(" / ") : resolvedRootValue}</>;
      }}
      options={cascaderOptions}
      /*
       * A row carries its description as the hint every option list draws (`PhiControlOptionContent`):
       * its own target before the label, so passing over the rows does not fire it. The label stays a
       * string on the option, because the search matches and highlights it.
       */
      optionRender={(option) => option.description || typeof option.icon === "string" ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: token.paddingXS, minWidth: 0 }}>
          {option.description ? <PhiDescriptionHint description={option.description as string} /> : null}
          {typeof option.icon === "string" ? <PhiIcon name={option.icon} size={14} /> : null}
          {option.label}
        </span>
      ) : option.label}
      placeholder={placeholder}
      size={size}
      searchValue={searchValue}
      showSearch={PHI_CASCADER_SEARCH}
      value={cascaderValue}
      classNames={classNames}
      getPopupContainer={getPopupContainer}
      onFocus={onFocus}
      onBlur={() => {
        // Leaving the field dismisses the search; only a choice or Enter writes a value.
        setSearchValue("");
        onBlur?.();
      }}
      onChange={(nextValue) => {
        choseOption.current = true;
        const selectedValue = Array.isArray(nextValue) ? nextValue.at(-1) : null;
        if (typeof selectedValue === "string") {
          commit(selectedValue);
        } else if (allowClear) {
          setSearchValue("");
          onChange?.(resolvedRootValue);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !choseOption.current && searchValue.trim()) {
          commit(searchValue);
        }
      }}
      onSearch={(next) => {
        choseOption.current = false;
        setSearchValue(next);
      }}
      style={{ width: "100%", ...style }}
    />
  );
  return (
    <PhiLabeledControl label={label} labelId={labelId} fill={style?.width === undefined || style.width === "100%"}>
      {control}
    </PhiLabeledControl>
  );
}

/**
 * A Cascader over a tree that already is one, choosing several nodes at once.
 *
 * The Cascader above builds its tree from the paths in its values, so a value has to be a path. This one
 * is handed the tree, and a value is whatever a node stands for -- a Page reference, which carries no
 * path at all. Checking every child of a node stores the node instead (`SHOW_PARENT`): a parent stands
 * for everything below it, including what is added there later, which is what checking it means.
 *
 * `disabled` on an option greys its own box only, so a node that cannot be chosen still opens onto the
 * children that can.
 */
export function PhiTreeCascaderControl({
  value,
  options,
  disabled = false,
  label,
  ariaLabel,
  placeholder,
  size,
  onChange,
  getPopupContainer,
  style,
}: {
  value?: readonly string[];
  options: readonly PhiTreeOption[];
  disabled?: boolean;
  label?: string;
  /** The accessible name where no visible label stands beside the field; it takes precedence over `label`. */
  ariaLabel?: string;
  placeholder?: string;
  size?: PhiControlSize;
  onChange?: (nextValue: string[]) => void;
  getPopupContainer?: CascaderProps["getPopupContainer"];
  style?: CSSProperties;
}) {
  const { labelId, labelledBy, fieldAria } = usePhiControlLabel(label, ariaLabel);
  const { token } = usePhiConfig();
  const { cascaderOptions, pathByValue } = useMemo(() => {
    const paths = new Map<string, string[]>();
    const toCascader = (nodes: readonly PhiTreeOption[], prefix: string[]): DefaultOptionType[] =>
      nodes.map((node) => {
        const path = [...prefix, node.value];
        paths.set(node.value, path);
        return {
          value: node.value,
          label: node.label,
          description: node.description,
          disableCheckbox: node.disabled,
          ...(node.children?.length ? { children: toCascader(node.children, path) } : {}),
        };
      });
    return { cascaderOptions: toCascader(options, []), pathByValue: paths };
  }, [options]);
  const cascaderValue = (value ?? []).flatMap((entry) => {
    const path = pathByValue.get(entry);
    return path ? [path] : [];
  });

  const control = (
    <Cascader
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      {...fieldAria}
      multiple
      showCheckedStrategy={Cascader.SHOW_PARENT}
      rootClassName="phi-cascader-control"
      disabled={disabled || !onChange}
      options={cascaderOptions}
      optionRender={(option) => option.description ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: token.paddingXS, minWidth: 0 }}>
          <PhiDescriptionHint description={option.description as string} />
          {option.label}
        </span>
      ) : option.label}
      placeholder={placeholder}
      size={size}
      showSearch={PHI_CASCADER_SEARCH}
      maxTagCount="responsive"
      value={cascaderValue}
      getPopupContainer={getPopupContainer}
      onChange={(next) => {
        const values = (next ?? []).flatMap((path) => {
          const last = Array.isArray(path) ? path.at(-1) : null;
          return last == null ? [] : [String(last)];
        });
        onChange?.(values);
      }}
      style={{ width: "100%", ...style }}
    />
  );
  return (
    <PhiLabeledControl label={label} labelId={labelId} fill={style?.width === undefined || style.width === "100%"}>
      {control}
    </PhiLabeledControl>
  );
}
