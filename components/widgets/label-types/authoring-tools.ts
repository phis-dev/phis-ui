import type { PhiAccountMenuLabels } from "../../menus/phi-account-menu";
import {
  PHI_MEDIA_UPLOAD_DEFAULT_LABELS,
  type PhiMediaUploadLabels,
} from "../../media/media-upload-labels";
import {
  PHI_ICON_PICKER_CONTROL_DEFAULT_LABELS,
  type PhiIconPickerControlLabels,
} from "./icon-picker";
import {
  PHI_MASK_PICKER_CONTROL_DEFAULT_LABELS,
  type PhiMaskPickerControlLabels,
} from "./mask-picker";

/**
 * What the Builder's authoring tools say -- the buttons in a Widget's scaffold, not the Widget.
 *
 * A Widget on the canvas shows what somebody authored, in the language they authored it in; nothing
 * there is ours to translate. The chrome around it is: "Add option", "Text alignment", "Insert Site
 * Asset" are things this Builder says to whoever is building, and they were said in English however
 * the Site was set up.
 *
 * The icon picker comes along whole rather than copied. It has a set of its own, and a caption
 * translated twice under two keys is a caption that will read two ways.
 */
export type PhiAuthoringToolsLabels = {
  text: {
    styles: string;
    color: string;
    icon: string;
    typography: string;
    placeholder: string;
    font: string;
    size: string;
  };
  richText: {
    alignment: string;
    alignLeft: string;
    alignCenter: string;
    alignRight: string;
    justify: string;
    styles: string;
    bold: string;
    italic: string;
    underline: string;
    strike: string;
    code: string;
    color: string;
    link: string;
    linkRemove: string;
    linkApply: string;
    insertAsset: string;
  };
  mask: {
    select: string;
    iconifyRequired: string;
    /** A mask file that arrived; `%1` is its name. */
    uploaded: string;
    /** An Iconify icon taken as the mask; `%1` is its key. */
    iconSelected: string;
    /** What the picker itself says. */
    control: PhiMaskPickerControlLabels;
    /** The upload's own refusals, which are Core's `widget:upload` texts and not the picker's. */
    uploadRefusals: PhiMediaUploadLabels;
  };
  descriptions: {
    items: string;
  };
  /**
   * What a tool button calls itself when its caller says nothing.
   *
   * The icon button's own fallback is the icon picker's `buttonAriaLabel`, because that is the same
   * caption said in the same place.
   */
  fallbacks: {
    selectImage: string;
    widgetColor: string;
    widgetTypography: string;
  };
  commands: {
    buttons: string;
    manageButtons: string;
  };
  icon: {
    widgetIcon: string;
    widgetColor: string;
  };
  staticOptions: {
    edit: string;
    title: string;
    addOption: string;
    deleteOption: string;
    cancel: string;
    apply: string;
    empty: string;
    columnIcon: string;
    columnLabel: string;
    columnValue: string;
    columnDescription: string;
    columnActions: string;
    enableOption: string;
    disableOption: string;
    /** `%1` is the option as it reads in the row. */
    enableRow: string;
    disableRow: string;
    deleteRow: string;
    valueRequired: string;
    labelRequired: string;
    valuesUnique: string;
  };
  /** A choice that follows a Stack, drawn in the Builder before it has one to follow. */
  stackChoice: {
    noStack: string;
  };
  staticTimeline: {
    edit: string;
    title: string;
    addEntry: string;
    deleteEntry: string;
    empty: string;
    columnKey: string;
    columnAt: string;
    columnTime: string;
    columnTitle: string;
    columnContent: string;
    columnIcon: string;
    columnTone: string;
    columnPending: string;
    toneDefault: string;
    toneSecondary: string;
    toneSuccess: string;
    toneWarning: string;
    toneDanger: string;
    /** `%1` is the entry as it reads in the row. */
    deleteRow: string;
    keyRequired: string;
    keysUnique: string;
  };
  /** The account menu as the canvas shows it for a sample viewer; the live menu has its own set. */
  accountMenu: PhiAccountMenuLabels;
  iconPicker: PhiIconPickerControlLabels;
};

export const PHI_AUTHORING_TOOLS_DEFAULT_LABELS: PhiAuthoringToolsLabels = {
  text: {
    styles: "Text styles",
    color: "Text color",
    icon: "Text icon",
    typography: "Text typography",
    placeholder: "Text",
    font: "Font",
    size: "Size",
  },
  richText: {
    alignment: "Text alignment",
    alignLeft: "Align left",
    alignCenter: "Align center",
    alignRight: "Align right",
    justify: "Justify",
    styles: "Rich text styles",
    bold: "Bold",
    italic: "Italic",
    underline: "Underline",
    strike: "Strike",
    code: "Code",
    color: "Rich text color",
    link: "Rich text link",
    linkRemove: "Remove",
    linkApply: "Apply",
    insertAsset: "Insert Site Asset",
  },
  mask: {
    select: "Select mask",
    iconifyRequired: "Select an Iconify icon for mask uploads.",
    uploaded: "Uploaded %1.",
    iconSelected: "Selected %1.",
    control: PHI_MASK_PICKER_CONTROL_DEFAULT_LABELS,
    uploadRefusals: PHI_MEDIA_UPLOAD_DEFAULT_LABELS,
  },
  descriptions: {
    items: "Description items",
  },
  fallbacks: {
    selectImage: "Select image",
    widgetColor: "Widget color",
    widgetTypography: "Widget typography",
  },
  commands: {
    buttons: "Buttons",
    manageButtons: "Manage buttons",
  },
  icon: {
    widgetIcon: "Icon widget icon",
    widgetColor: "Icon widget color",
  },
  staticOptions: {
    edit: "Edit static options",
    title: "Static options",
    addOption: "Add option",
    deleteOption: "Delete option",
    cancel: "Cancel",
    apply: "Apply",
    empty: "No static options",
    columnIcon: "Icon",
    columnLabel: "Label",
    columnValue: "Value",
    columnDescription: "Description",
    columnActions: "Actions",
    enableOption: "Enable option",
    disableOption: "Disable option",
    enableRow: "Enable %1",
    disableRow: "Disable %1",
    deleteRow: "Delete %1",
    valueRequired: "Every option requires a value.",
    labelRequired: "Every option requires a label.",
    valuesUnique: "Option values must be unique.",
  },
  stackChoice: {
    noStack: "No Stack connected yet. Its slots become the options here.",
  },
  staticTimeline: {
    edit: "Edit static entries",
    title: "Static entries",
    addEntry: "Add entry",
    deleteEntry: "Delete entry",
    empty: "No static entries",
    columnKey: "Key",
    columnAt: "Date",
    columnTime: "Time text",
    columnTitle: "Title",
    columnContent: "Text",
    columnIcon: "Icon",
    columnTone: "Tone",
    columnPending: "Under way",
    toneDefault: "Default",
    toneSecondary: "Secondary",
    toneSuccess: "Success",
    toneWarning: "Warning",
    toneDanger: "Danger",
    deleteRow: "Delete %1",
    keyRequired: "Every entry requires a key.",
    keysUnique: "Entry keys must be unique.",
  },
  accountMenu: {
    trigger: { account: "Account" },
    guest: { login: "Login", register: "Register" },
    areas: { title: "Go to" },
  },
  iconPicker: PHI_ICON_PICKER_CONTROL_DEFAULT_LABELS,
};

export function formatPhiAuthoringToolsLabel(template: string, value: string) {
  return template.replace("%1", value);
}
