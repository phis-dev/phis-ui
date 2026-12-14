import { createPhiSecretInstanceActionsWidgetPlugin } from "../../../../../components/secrets/credentials-page/widget-plugin";
import {
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE,
} from "../../../../../components/widgets/config/secret-instance-actions";
import { readPhiAdminCredentialsPageLabels } from "../../trees/admin-credentials-labels";

export const PHI_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN = createPhiSecretInstanceActionsWidgetPlugin(
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE,
  readPhiAdminCredentialsPageLabels,
);
