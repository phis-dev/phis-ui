"use client";

import { createPhiCredentialsTableProviderClient } from "../../../../components/secrets/credentials-page/table-client";
import { PHI_CREDENTIALS_TABLE_RESOURCES } from "../../../../components/secrets/credentials-page/table-resources";
import { PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY } from "../ids";

/** The Internal Area's Credentials Page reads the same rows as the Admin's, under this Module's Provider key. */
export const PhiIntraCredentialsTableProviderClient =
  createPhiCredentialsTableProviderClient(PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY, [...PHI_CREDENTIALS_TABLE_RESOURCES]);
