import { createPhiSecretInstanceActionsWidgetPlugin } from "../../../../../components/secrets/credentials-page/widget-plugin";
import {
  PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE,
} from "../../../../../components/widgets/config/secret-instance-actions";
import { readPhiIntraCredentialsPageLabels } from "../../trees/intra-credentials-labels";

export const PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN = createPhiSecretInstanceActionsWidgetPlugin(
  PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE,
  readPhiIntraCredentialsPageLabels,
);
