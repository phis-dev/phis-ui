/// <reference types="next" />

/**
 * What a Module package needs to check its own `package.json#phis` and Server contributions in its own
 * verify step, against the rules a Site build applies to them (THIRD_PARTY_MODULES.md, "Checking a Module
 * package").
 *
 * A door of its own for the same reason as `@phis/ui/module/page-check`: it is verify-time tooling. It
 * builds phis-ui's own Area catalogs and the Builder's with the package placed in them, which a Site does
 * once at its build and a package's runtime never does; so it is never part of `@phis/ui/module` or
 * `@phis/ui/helpers`.
 *
 * No `server-only` here, on purpose: a test in a package loads this door without a mock. The package's own
 * `./server` door usually carries `server-only`, and the test that imports it mocks that.
 *
 * It reaches every first-party Module, the Builder's Client workspaces and their stylesheets among them,
 * so a package that typechecks its tests compiles those too. The reference above brings the declarations
 * Next gives a stylesheet import, as a Site's `next-env.d.ts` does; without it the package's typecheck
 * refuses phis-ui's own CSS imports.
 */

export { checkPhiModulePackage, type PhiModulePackageFinding } from "./plugins/runtime-modules/module-package-check";
