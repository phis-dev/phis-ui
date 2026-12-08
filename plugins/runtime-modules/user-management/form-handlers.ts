import type { PhiFormHandlerProviderDescriptor } from "../../../types";
import { createPhiSharedFormProviderKey } from "../../../components/forms/form-provider-contract";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "./ids";

/*
 * The Module's relayed handlers, apart from its Forms, so the definition every Area carries brings none of
 * the Admin's Form descriptors with it.
 */
export const PHI_USER_MANAGEMENT_FORM_HANDLER_KEYS = {
  create: "site.user-management.create",
  edit: "site.user-management.edit",
} as const;

export const PHI_USER_MANAGEMENT_USERS_ACCESS_RETENTION_HANDLER_KEY = "site.user-management.users-access-retention";

export const PHI_USER_MANAGEMENT_FORM_HANDLER_PROVIDER_DESCRIPTORS = [...Object.entries(
  PHI_USER_MANAGEMENT_FORM_HANDLER_KEYS,
).map(([key, handlerKey]) => ({
  key: createPhiSharedFormProviderKey("handler", `user-management-${key}`),
  ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
  title: `User Management ${key}`,
  phase: "submit",
  handlerKey,
  category: "site",
  transport: "relay",
  method: key === "edit" ? "PUT" : "POST",
  endpointKey: null,
  upstreamPath: "/api/site/admin/users",
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
}) as const), {
  key: createPhiSharedFormProviderKey("handler", "user-management-users-access-retention"),
  ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
  title: "Access log retention",
  phase: "submit",
  handlerKey: PHI_USER_MANAGEMENT_USERS_ACCESS_RETENTION_HANDLER_KEY,
  category: "site",
  transport: "relay",
  method: "PUT",
  endpointKey: null,
  upstreamPath: "/api/site/admin/users-access/retention",
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
} as const] satisfies readonly PhiFormHandlerProviderDescriptor[];
