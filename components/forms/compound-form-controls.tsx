"use client";

import { isPhiRecord } from "../../helpers/is-record";
import { useMemo, useState } from "react";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import {
  PhiTableControl,
  type PhiTableControlCellEditor,
  type PhiTableControlColumn,
  type PhiTableControlRowMove,
} from "../controls/phi-table-control";
import { PhiTreeControl, type PhiTreeControlDropRequest } from "../controls/phi-tree-control";
import type { PhiTableLayoutConfig } from "../../types/table-widget";
import type { PhiTreeNodeIdentity, PhiTreeWidgetPresentation } from "../../types/tree-widget";
import { PhiButtonControl } from "../controls/phi-button-control";
import { PhiCollectionHeaderControl } from "../controls/phi-collection-header-control";
import { PhiFormFieldAriaProvider, usePhiFormFieldGroupAria } from "../controls/phi-labeled-control";
import { PhiToolbarControl } from "../controls/phi-toolbar-control";
import type { PhiControlOption } from "../controls/phi-control-options";
import { readPhiDotPath as readPath } from "../../helpers/dot-path";
import { movePhiTableBindingRows } from "../../helpers/table-binding";
import { PhiIcon } from "../shell/phi-icon";
import { readPhiFormTableFieldText as readTableFieldText } from "./table-field-text";
import { isPhiTableSurfaceDrawable, type PhiTableSurface } from "../tables/phi-table-surface";
import type { PhiSurface } from "../../types/surface";

type RecordValue = Record<string, unknown>;

function readRecords(value: unknown): RecordValue[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is RecordValue => isPhiRecord(entry)).map((entry) => ({ ...entry }))
    : [];
}

function setPath(record: RecordValue, path: string, value: unknown) {
  const segments = path.split(".").filter(Boolean);
  if (segments.length === 0) return record;
  const next = { ...record };
  let cursor = next;
  for (const segment of segments.slice(0, -1)) {
    const child = cursor[segment];
    const cloned = isPhiRecord(child) ? { ...(child as RecordValue) } : {};
    cursor[segment] = cloned;
    cursor = cloned;
  }
  cursor[segments.at(-1)!] = value;
  return next;
}

function readControlOptions(value: unknown): PhiControlOption<string | number>[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options = value.flatMap((entry) => {
    if (!isPhiRecord(entry)) return [];
    const option = entry as RecordValue;
    if (typeof option.value !== "string" && typeof option.value !== "number") return [];
    return [{
      value: option.value,
      label: typeof option.label === "string" ? option.label : String(option.value),
      description: typeof option.description === "string" ? option.description : undefined,
      disabled: option.disabled === true,
    }];
  });
  return options.length === 0 ? undefined : options;
}

function readTableCellEditor(value: unknown): PhiTableControlCellEditor | undefined {
  if (!isPhiRecord(value)) return undefined;
  const editor = value as RecordValue;
  const type = editor.type;
  if (
    type !== "string" &&
    type !== "number" &&
    type !== "boolean" &&
    type !== "enum" &&
    type !== "enum[]" &&
    type !== "color" &&
    type !== "icon" &&
    type !== "date" &&
    type !== "datetime"
  ) return undefined;
  const constraints = isPhiRecord(editor.constraints)
    ? editor.constraints as RecordValue
    : null;
  return {
    type,
    control:
      editor.control === "switch" ||
      editor.control === "checkbox" ||
      editor.control === "select" ||
      editor.control === "radio" ||
      editor.control === "segmented" ||
      editor.control === "multi-select" ||
      editor.control === "checkbox-group" ||
      editor.control === "icon-picker" ||
      editor.control === "textarea"
        ? editor.control
        : undefined,
    required: editor.required === true,
    variant:
      editor.variant === "outlined" ||
      editor.variant === "filled" ||
      editor.variant === "borderless" ||
      editor.variant === "underlined"
        ? editor.variant
        : undefined,
    options: readControlOptions(editor.options),
    constraints: constraints == null ? undefined : {
      min: typeof constraints.min === "number" || typeof constraints.min === "string" ? constraints.min : undefined,
      max: typeof constraints.max === "number" || typeof constraints.max === "string" ? constraints.max : undefined,
      step: typeof constraints.step === "number" ? constraints.step : undefined,
      precision: typeof constraints.precision === "number" ? constraints.precision : undefined,
    },
  };
}

function applyMove(rows: RecordValue[], identityPath: string, parentPath: string | null, move: PhiTableControlRowMove | PhiTreeControlDropRequest) {
  const movedIdentity = "movedRowIdentity" in move ? move.movedRowIdentity : move.movedNodeIdentity;
  const parentIdentity = "targetParentRowIdentity" in move ? move.targetParentRowIdentity : move.targetParentNodeIdentity;
  // One placement rule for Tables and Trees: the row before which it lands wins, else just after the other.
  const moved = movePhiTableBindingRows(rows, identityPath, {
    movedRowIdentity: movedIdentity,
    beforeRowIdentity: "beforeRowIdentity" in move ? move.beforeRowIdentity : move.beforeNodeIdentity,
    afterRowIdentity: "afterRowIdentity" in move ? move.afterRowIdentity : move.afterNodeIdentity,
  });
  if (!parentPath) return moved;
  return moved.map((row) => String(readPath(row, identityPath)) === String(movedIdentity)
    ? setPath(row, parentPath, parentIdentity)
    : row);
}

/**
 * A table field's `surface`: the Table's ground (`components/tables/phi-table-surface.ts`). Left out, the
 * Table's own; `null`, none -- an inspector's Form says so through `PHI_INSPECTOR_TABLE_CONTROL_PROPS`.
 * A Surface the Table cannot draw is a mistake in the descriptor and is said as one.
 */
function readTableFieldSurface(value: unknown, fieldKey: string): PhiTableSurface | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (isPhiRecord(value) && isPhiTableSurfaceDrawable(value as PhiSurface)) return value as PhiSurface;
  throw new Error(`The table field "${fieldKey}" states a surface a Table cannot draw: null, or one colour of ground and nothing else.`);
}

export function PhiCompoundTableFormControl({
  field,
  label,
  description,
  value,
  onChange,
  disabled,
  readOnly,
  formContext,
  labels,
}: PhiFormFieldProviderProps) {
  // The field's rows are a group named by its label: the Collection header draws the words, the Form keeps them.
  const group = usePhiFormFieldGroupAria();
  const rows = useMemo(() => readRecords(value), [value]);
  const config = field.config ?? {};
  const identityPath = typeof config.rowIdentityPath === "string" ? config.rowIdentityPath : "id";
  const locked = disabled === true || readOnly === true;
  const addConfig = isPhiRecord(config.add)
    ? config.add as RecordValue
    : null;
  const removeConfig = isPhiRecord(config.remove)
    ? config.remove as RecordValue
    : null;
  const addEnabled = addConfig?.enabled === true;
  const removeEnabled = removeConfig?.enabled === true;
  const addLabel = readTableFieldText(addConfig?.label, labels, "add");
  const removeLabel = readTableFieldText(removeConfig?.label, labels, "remove");
  const emptyText = readTableFieldText(config.emptyText, labels, "empty");
  const addSourceFields = isPhiRecord(addConfig?.sourceFields)
    ? addConfig.sourceFields as RecordValue
    : null;
  const addResetFields = isPhiRecord(addConfig?.resetFields)
    ? addConfig.resetFields as RecordValue
    : null;
  const rawColumns = useMemo(
    () => Array.isArray(config.columns) ? config.columns : [],
    [config.columns],
  );
  const columns = useMemo<PhiTableControlColumn<RecordValue>[]>(() => rawColumns.flatMap((entry) => {
    if (!isPhiRecord(entry)) return [];
    const column = entry as RecordValue;
    const key = typeof column.key === "string" ? column.key : "";
    const fieldPath = typeof column.fieldPath === "string" ? column.fieldPath : key;
    if (!key || !fieldPath) return [];
    const editor = readTableCellEditor(column.editor);
    return [{
      key,
      title: typeof column.title === "string" ? column.title : key,
      fieldPath,
      sizing: column.sizing as PhiTableControlColumn<RecordValue>["sizing"],
      editor,
      isEditorDisabled: () => locked,
      onCommit: (row, _original, proposed) => {
        const identity = readPath(row, identityPath);
        onChange?.(rows.map((candidate) => String(readPath(candidate, identityPath)) === String(identity)
          ? setPath(candidate, fieldPath, proposed)
          : candidate));
      },
    }];
  }), [identityPath, locked, onChange, rawColumns, rows]);
  const actionColumn = useMemo<PhiTableControlColumn<RecordValue> | null>(() => removeEnabled ? {
    key: "actions",
    role: "actions",
    title: "",
    fieldPath: identityPath,
    fixed: "right",
    sizing: { mode: "content" },
    render: (identity) => (
      <PhiButtonControl
        ariaLabel={removeLabel}
        tooltip={removeLabel}
        icon={<PhiIcon name="delete" size="inherit" />}
        type="text"
        danger
        size="small"
        disabled={locked}
        onClick={() => onChange?.(rows.filter((row) => String(readPath(row, identityPath)) !== String(identity)))}
      />
    ),
  } : null, [identityPath, locked, onChange, removeEnabled, removeLabel, rows]);
  const renderedColumns = actionColumn == null ? columns : [...columns, actionColumn];
  const columnOrder = renderedColumns.map((column) => column.key);
  const layout = (config.layout && typeof config.layout === "object" ? config.layout : { mode: "auto", overflowX: "auto" }) as PhiTableLayoutConfig;
  const appendRow = () => {
    let defaultRow = isPhiRecord(addConfig?.defaultRow)
      ? { ...(addConfig.defaultRow as RecordValue) }
      : {};
    const formValues = formContext?.getValues() ?? {};
    for (const [rowPath, sourceField] of Object.entries(addSourceFields ?? {})) {
      if (typeof sourceField !== "string" || !sourceField) continue;
      defaultRow = setPath(defaultRow, rowPath, formValues[sourceField]);
    }
    // Counted from the rows themselves, which outlive this Control: a counter of its own would start again.
    const lastLocalId = rows.reduce<number>((last, row) => {
      const match = /^local:(\d+)$/.exec(String(readPath(row, identityPath)));
      return match ? Math.max(last, Number(match[1])) : last;
    }, 0);
    onChange?.([
      ...rows,
      setPath(defaultRow, identityPath, `local:${lastLocalId + 1}`),
    ]);
    if (addResetFields) formContext?.setValues(addResetFields);
  };
  return (
    <div data-phi-form-keyboard-scope {...group} style={{ display: "grid", gap: "var(--phi-padding-sm)", minWidth: 0, width: "100%" }}>
      <PhiFormFieldAriaProvider value={null}>
      <PhiCollectionHeaderControl
        title={label}
        description={description}
        toolbar={addEnabled ? (
          <PhiToolbarControl
            items={[{
              key: "add",
              label: addLabel,
              ariaLabel: addLabel,
              tooltip: addLabel,
              icon: <PhiIcon name="plus" size="inherit" />,
              type: "primary",
            }]}
            compact
            showLabels
            size="small"
            disabled={locked}
            onActivate={(key) => { if (key === "add") appendRow(); }}
          />
        ) : null}
      />
      <PhiTableControl
        rows={rows}
        rowIdentityPath={identityPath}
        columns={renderedColumns}
        columnOrder={columnOrder}
        sortingMode="none"
        sorts={[]}
        bordered={config.bordered === true}
        surface={readTableFieldSurface(config.surface, field.key)}
        stickyHeader={config.stickyHeader === true}
        striped={config.striped === true}
        size="small"
        emptyText={emptyText}
        layout={layout}
        rowReordering={config.reorder === true && !locked ? {
          enabled: true,
          onMove: (move) => onChange?.(applyMove(rows, identityPath, typeof config.parentRowIdentityPath === "string" ? config.parentRowIdentityPath : null, move)),
        } : undefined}
      />
      </PhiFormFieldAriaProvider>
    </div>
  );
}

export function PhiCompoundTreeFormControl({ field, label, description, value, onChange, disabled, readOnly }: PhiFormFieldProviderProps) {
  const group = usePhiFormFieldGroupAria();
  const nodes = readRecords(value);
  const config = field.config ?? {};
  const identityPath = typeof config.nodeIdentityPath === "string" ? config.nodeIdentityPath : "id";
  const parentPath = typeof config.parentNodeIdentityPath === "string" ? config.parentNodeIdentityPath : "parentId";
  const [selected, setSelected] = useState<readonly PhiTreeNodeIdentity[]>([]);
  const [checked, setChecked] = useState<readonly PhiTreeNodeIdentity[]>([]);
  const [expanded, setExpanded] = useState<readonly PhiTreeNodeIdentity[]>([]);
  const presentation = (config.presentation && typeof config.presentation === "object" ? config.presentation : {
    blockNode: true,
    node: { titleFieldKey: typeof config.titleFieldKey === "string" ? config.titleFieldKey : "title" },
  }) as PhiTreeWidgetPresentation;
  return (
    <div data-phi-form-keyboard-scope {...group} style={{ display: "grid", gap: "var(--phi-padding-sm)", minWidth: 0, width: "100%" }}>
      <PhiFormFieldAriaProvider value={null}>
      <PhiCollectionHeaderControl title={label} description={description} />
      <PhiTreeControl
        nodes={nodes}
        nodeIdentityPath={identityPath}
        parentNodeIdentityPath={parentPath}
        presentation={presentation}
        disabled={disabled || readOnly}
        selectedNodeIdentities={selected}
        checkedNodeIdentities={checked}
        expandedNodeIdentities={expanded}
        selectionMode={config.selectionMode === "multiple" ? "multiple" : config.selectionMode === "none" ? "none" : "single"}
        checking={config.checking === true}
        editing={config.editing === true && !disabled && !readOnly}
        draggable={config.reorder === true && !disabled && !readOnly}
        onSelectionChange={setSelected}
        onCheckingChange={setChecked}
        onExpansionChange={setExpanded}
        onCommitField={(identity, fieldKey, proposed) => onChange?.(nodes.map((node) => String(readPath(node, identityPath)) === String(identity) ? setPath(node, fieldKey, proposed) : node))}
        onDrop={(move) => onChange?.(applyMove(nodes, identityPath, parentPath, move))}
      />
      </PhiFormFieldAriaProvider>
    </div>
  );
}
