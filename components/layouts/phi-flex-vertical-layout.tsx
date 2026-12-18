import {
  PhiFlexLayout as PhiFlexLayoutView,
  type PhiFlexLayoutProps,
} from "./clients/phi-flex-layout-client";

/**
 * The Flex Layout in a column: gap, anchor and distribution along the column; none of the row's wrapping or
 * separators. Whether it fills the height its slot gives is the slot-size policy's call (config `height`).
 */
export type PhiFlexVerticalLayoutProps = Omit<
  PhiFlexLayoutProps,
  "wrap" | "verticalSeparators" | "separatorBeforeFirst" | "separatorSpan"
>;

export function PhiFlexVerticalLayout(props: PhiFlexVerticalLayoutProps) {
  return <PhiFlexLayoutView {...props} layoutKind="verticalflex" />;
}
