// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiAccountWidgetPreview } from "./account-preview";
import { PhiAuthoringToolsLabelsProvider } from "./shared/phi-authoring-tools-labels";
import { PHI_AUTHORING_TOOLS_DEFAULT_LABELS } from "../label-types/authoring-tools";

afterEach(cleanup);

describe("the account menu on the canvas", () => {
  it("names its sample viewer by the translated 'Account' label, from the labels it is given", () => {
    render(
      <PhiAccountWidgetPreview
        labels={{ menu: { trigger: { account: "Konto" }, guest: { login: "Anmelden", register: "Registrieren" }, areas: { title: "Gehe zu" } } }}
      />,
    );
    expect(screen.getByText("Konto")).toBeTruthy();
    expect(screen.queryByText("Taylor")).toBeNull();
  });

  it("reads the Builder's authoring labels when it is given none", () => {
    render(
      <PhiAuthoringToolsLabelsProvider
        labels={{
          ...PHI_AUTHORING_TOOLS_DEFAULT_LABELS,
          accountMenu: { trigger: { account: "Compte" }, guest: { login: "Connexion", register: "Inscription" }, areas: { title: "Aller" } },
        }}
      >
        <PhiAccountWidgetPreview />
      </PhiAuthoringToolsLabelsProvider>,
    );
    expect(screen.getByText("Compte")).toBeTruthy();
  });
});
