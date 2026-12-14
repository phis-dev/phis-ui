"use client";

import { createPhiCredentialsTableProviderClient } from "../../../../components/secrets/credentials-page/table-client";
import { PHI_CREDENTIALS_TABLE_RESOURCES } from "../../../../components/secrets/credentials-page/table-resources";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";

export const PhiAdminCredentialsTableProviderClient =
  createPhiCredentialsTableProviderClient(PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials, [...PHI_CREDENTIALS_TABLE_RESOURCES]);
