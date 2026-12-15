// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const reloadOnPhiDeploymentSkew = vi.hoisted(() => vi.fn(() => true));
vi.mock("../../helpers/deployment-skew", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../helpers/deployment-skew")>(),
  reloadOnPhiDeploymentSkew,
}));

import { PhiCmsDeferredErrorPage } from "./phi-cms-deferred-error-page";

afterEach(() => {
  cleanup();
  reloadOnPhiDeploymentSkew.mockClear();
});

/**
 * Next renders a refusal boundary into every response, so this one asks for the Site's error page only
 * once it is mounted -- which is once it is shown -- and stands on plain copy until then.
 */
describe("a refusal route's deferred page", () => {
  it("asks for nothing until it is mounted, then for its own code", async () => {
    const load = vi.fn(async () => <p>Site 404</p>);
    const element = <PhiCmsDeferredErrorPage code={404} build="b1" load={load} />;
    expect(load).not.toHaveBeenCalled();

    render(element);
    expect(screen.getByText("This page could not be found.")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Site 404")).toBeTruthy());
    expect(load).toHaveBeenCalledWith({ code: 404, build: "b1" });
  });

  // The plain copy carries an `h1` of its own; the Site's page brings the page frame's, and never both.
  it("shows one h1, the plain copy's until the Site's page replaces it", async () => {
    const load = vi.fn(async () => <h1 className="phi-visually-hidden">Nicht gefunden</h1>);
    const { container } = render(<PhiCmsDeferredErrorPage code={404} build="b1" load={load} />);
    expect([...container.querySelectorAll("h1")].map((heading) => heading.textContent)).toEqual(["Not found"]);
    await waitFor(() => expect(container.querySelectorAll("h1")[0]?.textContent).toBe("Nicht gefunden"));
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("keeps the plain copy where the Site has no page or the Action fails", async () => {
    const empty = vi.fn(async () => null);
    render(<PhiCmsDeferredErrorPage code={403} build="b1" load={empty} />);
    await waitFor(() => expect(empty).toHaveBeenCalled());
    expect(screen.getByText("You are not allowed to view this page.")).toBeTruthy();
    cleanup();

    const failing = vi.fn(async () => {
      throw new Error("down");
    });
    render(<PhiCmsDeferredErrorPage code={401} build="b1" load={failing} />);
    await waitFor(() => expect(failing).toHaveBeenCalled());
    expect(screen.getByText("You are not authorized to view this page.")).toBeTruthy();
  });

  // An instance on another build than the page's rendered nothing; the page is loaded again.
  it("hands an answer from another build to the reload, and keeps the plain copy", async () => {
    const skew = vi.fn(async () => ({ skew: true as const }));
    render(<PhiCmsDeferredErrorPage code={404} build="b1" load={skew} />);
    await waitFor(() => expect(reloadOnPhiDeploymentSkew).toHaveBeenCalledWith({ skew: true }));
    expect(screen.getByText("This page could not be found.")).toBeTruthy();
  });
});
