import { isPhiContentEntryKind } from "../../../../constants/content-entry-kinds";
import type { PhiControlOptionsProviderContext } from "../../../../components/controls/phi-options-provider";
import { PhiTableProviderError } from "../../../../types/table-widget";

/** The kind a Table request names, which is its resource key; one this release does not know is refused. */
export function readPhiContentEntryResourceKind(resourceKey: string) {
  if (!isPhiContentEntryKind(resourceKey)) {
    throw new PhiTableProviderError("resource-not-found", `Unknown content entry kind "${resourceKey}".`);
  }
  return resourceKey;
}

/** The kind a field offers the choices of, as its `config.kind` names it; none is no offer. */
export function readPhiContentEntryFieldKind(context: Pick<PhiControlOptionsProviderContext, "sourceConfig">) {
  const kind = context.sourceConfig?.kind;
  return isPhiContentEntryKind(kind) ? kind : null;
}
