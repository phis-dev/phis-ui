import "server-only";

import { definePhiCredentialsPageLabels } from "../../../../components/secrets/credentials-page/labels";
import { PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY, PHI_INTRA_RUNTIME_MODULE_IDENTITY } from "../ids";

/** The words of the Internal Area's page `Credentials` and of its dialogs. */
export const readPhiIntraCredentialsPageLabels =
  definePhiCredentialsPageLabels(PHI_INTRA_RUNTIME_MODULE_IDENTITY, PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY);
