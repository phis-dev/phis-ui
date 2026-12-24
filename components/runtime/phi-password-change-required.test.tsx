// @vitest-environment happy-dom

import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_FORM_PURPOSES } from "../forms/form-registry";
import { createPhiRuntimeFormControllerAddress } from "../forms/runtime-form-controller-address";
import { PHI_FORM_CONTROLLER_TYPE } from "../forms/runtime-form-controller-address";
import type { PhiRuntimeModuleControllerClientProps } from "../../types/cms-plugins";
import { PhiPasswordChangeRequired } from "./phi-password-change-required";

const mounts = vi.hoisted(() => ({ hosts: [] as unknown[], forms: [] as unknown[] }));

vi.mock("./platform-runtime-controller-client-host", () => ({
  PhiPlatformRuntimeControllerClientHost: (props: unknown) => {
    mounts.hosts.push(props);
    return null;
  },
}));
vi.mock("../forms/phi-form-widget", () => ({
  PhiFormWidget: (props: unknown) => {
    mounts.forms.push(props);
    return null;
  },
}));
vi.mock("./phi-password-change-required-modal", () => ({
  PhiPasswordChangeRequiredModal: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../widgets/label-sets/profile", () => ({
  getPhiPasswordChangeRequiredLabels: async () => ({ title: "", text: "", emailOnlyText: "", signOut: "" }),
}));
vi.mock("../widgets/label-sets/runtime-options", () => ({ buildPhiWidgetLabelTranslatorOptions: () => ({}) }));

afterEach(() => {
  cleanup();
  mounts.hosts.length = 0;
  mounts.forms.length = 0;
});

async function renderView(formDefinitions: readonly unknown[]) {
  const registry = {
    formDefinitionsById: new Map(formDefinitions.map((definition, index) => [String(index), definition])),
  };
  render(await PhiPasswordChangeRequired({ runtime: {} as never, registry: registry as never }));
}

describe("the required password change", () => {
  it("mounts exactly the one Form Controller its Form submits to", async () => {
    await renderView([{ formId: "@phis/ui/forms/password", purpose: PHI_FORM_PURPOSES.accountPasswordChange }]);

    expect(mounts.hosts).toHaveLength(1);
    expect(mounts.forms).toHaveLength(1);
    const { controllers } = mounts.hosts[0] as { controllers: readonly PhiRuntimeModuleControllerClientProps[] };
    const form = mounts.forms[0] as { formInstanceKey: string; config: { submit: string; submitOnEnter: boolean } };
    expect(controllers).toHaveLength(1);
    const { setting } = controllers[0]!;
    expect(setting).toMatchObject({ type: PHI_FORM_CONTROLLER_TYPE, mountScope: "page", enabled: true });
    expect(createPhiRuntimeFormControllerAddress(setting.instanceKey!))
      .toBe(createPhiRuntimeFormControllerAddress(form.formInstanceKey));
    // Nothing else in front of the Page can send it: the Form draws the button, and Enter submits.
    expect(form.config).toMatchObject({ submit: "inline", submitOnEnter: true });
  });

  it("mounts none where no Module supplies the Form", async () => {
    await renderView([]);

    expect(mounts.hosts).toHaveLength(0);
    expect(mounts.forms).toHaveLength(0);
  });
});
