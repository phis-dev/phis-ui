import "server-only";

import { definePhiCredentialsPageLabels } from "../../../../components/secrets/credentials-page/labels";
import { PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY, PHI_ADMIN_RUNTIME_MODULE_IDENTITY } from "../ids";

/** The words of the Admin page `Credentials` and of its dialogs. */
export const readPhiAdminCredentialsPageLabels =
  definePhiCredentialsPageLabels(PHI_ADMIN_RUNTIME_MODULE_IDENTITY, PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY);
