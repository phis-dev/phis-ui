import { PHI_CMS_LAYOUT_PLUGIN_KEYS } from "./cms-layout-type-keys";
import { PhiCmsWidgetType } from "./cms-widget-types";

export const PhiRuntimeRenderClientType = {
  AuthLogout: "@phis/ui/modules/auth/controller/default#logout",
  AuthMethods: "@phis/ui/modules/auth/controller/default#methods",
  AuthPasskeyEnrolment: "@phis/ui/modules/auth/controller/default#passkey-enrolment",
  AuthSecurity: "@phis/ui/modules/auth/controller/default#security",
  AuthTotpEnrolment: "@phis/ui/modules/auth/controller/default#totp-enrolment",
  AuthPasskeyProof: "@phis/ui/modules/auth/controller/default#passkey-proof",
  AuthMemberTokenView: "@phis/ui/modules/auth/controller/default#member-token-view",
  AuthWorkflow: "@phis/ui/modules/auth/controller/default#workflow",
  AuthEmailCode: "@phis/ui/modules/auth/controller/default#email-code",
  AccountPreview: `${PhiCmsWidgetType.Account}#preview`,
  BuilderModeSwitch: `${PhiCmsWidgetType.Switch}#builder-mode`,
  BuilderBrandThemeControls: "@phis/ui/modules/theme/widgets/brand-controls#theme",
  BuilderBrandThemePreview: "@phis/ui/modules/theme/widgets/brand-controls#preview",
  BuilderBrandStyleControls: "@phis/ui/modules/theme/widgets/brand-controls#style",
  BuilderBrandBackgroundControls: "@phis/ui/modules/theme/widgets/brand-controls#background",
  BuilderBrandIdentityControls: "@phis/ui/modules/theme/widgets/brand-controls#identity",
  SearchStandalone: "@phis/ui/controls/search",
  SidebarNavigationPreview: `${PhiCmsWidgetType.SidebarNavigation}#preview`,
  BaseLayout: `${PHI_CMS_LAYOUT_PLUGIN_KEYS.core}/base#client`,
  RegionContainerEnhancer: "@phis/ui/runtime#region-container",
  OverlayContainer: "@phis/ui/runtime#overlay-container",
  SlotChildFrameEnhancer: "@phis/ui/runtime#slot-child-frame",
  FormDescriptor: "@phis/ui/form#descriptor",
  FormWidgetFrame: "@phis/ui/form#widget-frame",
} as const;
