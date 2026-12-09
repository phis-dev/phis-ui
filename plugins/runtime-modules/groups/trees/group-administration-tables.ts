import {
  PHI_GRANT_NO_LEVEL,
  PHI_GRANT_OFF,
  PHI_GRANT_ON,
  PHI_GRANTS_DATA_PROVIDER_KEY,
  PHI_GRANTS_RESOURCE_KEYS,
} from "../../../../constants/grant-provider-keys";
import type { PhiTableWidgetFeatures, PhiTableWidgetPresentation } from "../../../../types/table-widget";
import type { PhiProviderResourceSource } from "../../../../types/runtime-data-provider";
import type { getPhiGroupFormLabels } from "../labels";
import { buildPhiGroupLevelValueMap } from "./group-tables";

type PhiGroupLabels = Awaited<ReturnType<typeof getPhiGroupFormLabels>>;

/*
 * The Groups administration's own Table, apart from what both Groups Pages share, so the App's Groups page
 * carries none of it.
 */

/**
 * What the selected Team carries for its members: its Core roles, and per Add-on a highest level and
 * each duty with the Team level that holds it. Every value is a cell, offered with the choices this
 * viewer has on that row (`valueOptions`) and only where the Provider says they may change it; the
 * words of the rows are the Page's, handed over as `params.words`.
 */
export function buildPhiGroupTeamAccessTable({
  labels,
}: {
  labels: PhiGroupLabels;
}): {
  source: PhiProviderResourceSource;
  presentation: PhiTableWidgetPresentation;
  features: PhiTableWidgetFeatures;
} {
  const levels = buildPhiGroupLevelValueMap(labels);
  return {
    source: {
      // User Management's grants Provider: the Admin Area's alone, so the App carries none of it.
      providerKey: PHI_GRANTS_DATA_PROVIDER_KEY,
      resourceKey: PHI_GRANTS_RESOURCE_KEYS.teamAccess,
      params: { words: labels.grantWords },
    },
    presentation: {
      title: labels.teamAccess.title,
      description: labels.teamAccess.description,
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns: [
        // The role by Core's name for it, its key in the hint beside it (what `phis grant team --ladder` takes).
        {
          key: "ladder",
          fieldKey: "ladderLabel",
          title: labels.teamAccess.ladder,
          sizing: { mode: "content" },
          emptyText: labels.teamAccess.core,
          info: { fieldKey: "ladder" },
        },
        { key: "subject", fieldKey: "subject", title: labels.teamAccess.subject, sizing: { mode: "content", minWidth: 160 } },
        {
          key: "kind",
          fieldKey: "kind",
          title: labels.teamAccess.kind,
          renderer: "badge",
          valueMap: labels.teamAccess.kinds,
          tagColorMap: { role: "success", level: "processing", duty: "warning" },
          sizing: { mode: "content" },
        },
        {
          key: "value",
          fieldKey: "value",
          title: labels.teamAccess.value,
          renderer: "badge",
          valueMap: {
            [PHI_GRANT_NO_LEVEL]: labels.grantWords.none,
            ...levels,
            [PHI_GRANT_ON]: labels.grantWords.granted,
            [PHI_GRANT_OFF]: labels.grantWords.notGranted,
          },
          editor: { control: "select" },
          sizing: { mode: "content" },
        },
        { key: "description", fieldKey: "description", title: labels.teamAccess.details, sizing: { mode: "fill", minWidth: 200 } },
      ],
      emptyState: { title: labels.teamAccess.empty, description: "" },
      footerOmitted: "A fixed list of what a Team can carry -- its roles, then each Add-on's level and duties; a count of them says nothing.",
    },
    features: {
      pagination: { enabled: false, pageSize: 100 },
      sorting: { mode: "none" },
      search: { enabled: false },
      editing: { mode: "cell" },
    },
  };
}
