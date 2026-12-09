import type { PhiTableControlCellEditor } from "./phi-table-control";

type CellEditorShape = Pick<PhiTableControlCellEditor, "type"> & { control?: string };

/** A typed-in editor (text, textarea, number): where disabled, the cell shows the value, not a dead input. */
function isTextLikeCellEditor(editor: CellEditorShape) {
  if (editor.type === "number") return true;
  return editor.type === "string" && (editor.control === undefined || editor.control === "textarea");
}

/** "text": the cell shows the value; "editor": the cell keeps its control (possibly disabled). */
export function resolvePhiTableCellMode({ editor, disabled }: {
  editor: CellEditorShape;
  disabled: boolean;
}): "text" | "editor" {
  return disabled && isTextLikeCellEditor(editor) ? "text" : "editor";
}
