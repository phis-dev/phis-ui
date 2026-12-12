# Phi Access and Visibility Contract

This document is the contract for viewer access and responsive visibility in `@phis/ui`.
[phis-server AUTHORIZATION.md](https://github.com/phis-dev/phis-server/blob/main/AUTHORIZATION.md) owns role and group-claim persistence and
server-side authorization; [phis-server AUTHORIZATION.md, "Levels, duties and Teams"](https://github.com/phis-dev/phis-server/blob/main/AUTHORIZATION.md#5-levels-duties-and-teams) and
[phis-server SERVER_ADDONS.md](https://github.com/phis-dev/phis-server/blob/main/SERVER_ADDONS.md) own Add-on levels and duties;
[phis-server GROUPS_AND_STORAGE.md](https://github.com/phis-dev/phis-server/blob/main/GROUPS_AND_STORAGE.md) owns general group membership and
Media Space semantics; [phis-server design/DIRECTORY_PROVIDERS.md](https://github.com/phis-dev/phis-server/blob/main/design/DIRECTORY_PROVIDERS.md)
describes provider authority, Directory bindings, and external membership provenance. Shared UI consumes
those contracts rather than inventing Page-, Widget-, Navigation-, Collection-, or Module-specific access
paths.

The claim shapes, the policy union, and the evaluator live in `@phis/contracts/access`, which
`@phis/server` compiles as well, so both processes answer the same question from one source.
`types/access.ts` re-exports them and adds the UI viewer projection and the named Core policies.

## 1. Viewer role and group claims

The runtime carries compact provider-scoped claims:

```ts
type PhiRoleProviderId = `@${string}/${string}`;
type PhiGroupProviderId = `@${string}/${string}`;

type PhiViewerRoleClaim = {
  providerId: PhiRoleProviderId;
  flags: number;
};

type PhiViewerGroupClaim = {
  providerId: PhiGroupProviderId;
  key: string;
  flags: number;
};

type PhiViewerLevelClaim = {
  ladder: PhiLadderKey; // "@scope/name": an Add-on's ladder, or Core's "@phis/server/core:<qualifier>" ("@phis/server/core:accounting")
  level: number; // PhiGroupMembershipFlags: Member 1, Author 3, Editor 7, Manager 15
  duties: number; // mask of duty bits 0..4 (`1 << bit`)
};

type PhiBlockRuntimeViewer = {
  access: "public" | "authenticated";
  resolvedArea?: PhiWidgetAreaKey | null;
  roleClaims: readonly PhiViewerRoleClaim[];
  groupClaims: readonly PhiViewerGroupClaim[];
  levelClaims?: readonly PhiViewerLevelClaim[];
  authorizationRevision: number;
  // plus presentation fields such as userName, preferredLocale, themeMode (resolved),
  // preferredThemeMode (chosen, may be "system"), profile
};
```

`PhiBlockRuntimeViewer` is declared in `types/widget-runtime.ts`. The Core claim provider is
`@phis/server/core`. Core role bit spaces are isolated by provider id. Since contracts 0.12 an Add-on has
no roles of its own: it has a ladder (`level` Member < Author < Editor < Manager, the group levels) and up to
five duties with fixed bits it declares in its manifest. `levelClaims` carries, per ladder, the effective
level and duty mask Core computed from the person's own grant and their Teams'; the Admin and Manager rules
are not folded in, the evaluator applies them. `levelClaims` absent means none are known on that surface,
which denies a `levels` policy rather than granting it. `resolvedArea` is the Area the person lands in
(phis-server answers it from the registry, `resolvePhiCmsHomeAreaKey`); it is a landing destination only,
not an authorization boundary.

The runtime does not transport expanded permission lists, role catalogs, group labels, member lists, or
domain group metadata. Group keys are stable provider-local audience identities, not roles.

## 2. Viewer access policy

Every access-controlled contribution uses one policy:

```ts
type PhiViewerAccessPolicy =
  | { access: "anyone" }
  | { access: "anonymous" }
  | { access: "authenticated" }
  | {
      access: "roles";
      providerId: PhiRoleProviderId;
      allowedRoleFlags: number;
    }
  | {
      access: "groups";
      providerId: PhiGroupProviderId;
      allowedGroupKeys: readonly string[];
    }
  | {
      access: "levels";
      ladder: PhiLadderKey;
      minLevel?: 1 | 3 | 7 | 15;
      duties?: number; // mask, any one of which admits
    };
```

`allowedRoleFlags` is always a non-zero OR mask. `allowedGroupKeys` is also OR and contains at least one
entry; a `levels` policy states `minLevel`, `duties` or both and admits a viewer whose level is at least
`minLevel` or who holds any of the duties. `readPhiViewerAccessPolicy` rejects anything else -- including the
`addon-roles` kind contracts 0.12 removed, which reads as `null` and so stays a closed door, never `anyone`
(a stored one is swept by hand). A matching viewer needs at least one listed role, group, level or duty for
the selected policy variant. There are
no `allFlags`, deny flags, arbitrary boolean policy trees, or feature-permission arrays in v1.

The helpers from `@phis/contracts/access` (re-exported by `types/access.ts`):

```ts
getPhiViewerRoleFlags(viewer, providerId)
hasProviderRole(viewer, providerId, roleFlag)
hasPhiBaseRole(viewer, coreRoleFlag)
hasProviderGroup(viewer, providerId, groupKey)
getPhiViewerLevel(viewer, ladder)   // the Admin holds 15
getPhiViewerDuties(viewer, ladder)  // the Admin and a Manager hold every duty
hasPhiLevel(viewer, ladder, minLevel)
hasPhiDuty(viewer, ladder, dutyBit)
readPhiViewerAccessPolicy(value)
```

The UI evaluators in `types/access.ts`:

```ts
canPhiViewerAccess(viewer, policy)
canPhiViewerAccessOwnedPolicy(viewer, policy, ownerProviderId)
isPhiViewerAccessPolicyProviderOwned(policy, ownerProviderId)
```

`hasProviderRole`, `hasPhiBaseRole` and `hasProviderGroup` report factual assignment. They do not apply
inheritance or the Admin override. The level helpers do apply the Admin and Manager rules, which are part of
what a level means.

`canPhiViewerAccess` implements the normative policy:

- `anyone`: true;
- `anonymous`: true only when not authenticated;
- `authenticated`: true when authenticated;
- `roles`: Core Admin first grants Site-superuser access, otherwise at least one allowed provider role
  must match;
- `groups`: Core Admin first grants Site-superuser access, otherwise at least one allowed provider group
  must match;
- `levels`: Core Admin first grants Site-superuser access (the Admin holds every level and duty of every
  ladder; a Maintainer does not), otherwise the viewer's level on that ladder must reach `minLevel` or the
  viewer must hold one of `duties`; a Manager holds every duty. A level never opens an Area: the Area's
  registry rule is asked first.

A missing policy is `anyone`.

Core Admin does not override `anonymous`, Server capability state, Add-on enablement, external-provider
authorization, operator authority, or cross-Site boundaries.

## 3. Core access matrices

Frequently reused Core matrices are exported from `types/access.ts` as `PHI_VIEWER_ACCESS_SITE_ADMIN`,
`PHI_VIEWER_ACCESS_SITE_MAINTENANCE`, `PHI_VIEWER_ACCESS_STRUCTURE_AUTHORING`,
`PHI_VIEWER_ACCESS_CONTENT_EDITING`, `PHI_VIEWER_ACCESS_PUBLISHING` and `PHI_VIEWER_ACCESS_SUPPORT`:

```text
Site administration  = Admin only
Site maintenance     = Maintainer
Structure authoring  = Maintainer | Builder
Content editing      = Maintainer | Author | Publisher
Publishing           = Maintainer | Publisher
Support              = Maintainer | Supporter
```

Who enters an Area is not among them: that is the Area registry's (section 5a).

Admin is omitted from ordinary masks because `canPhiViewerAccess` applies the explicit Site-superuser
rule. An Admin-exclusive contribution uses the Core Admin role itself.

Helpers should be named by meaning. `hasPhiBaseRole(viewer, Author)` checks a role;
`canPhiViewerAccess(viewer, ContentEditingPolicy)` checks effective access. There is no synthetic
`Editor` role.

## 4. Module and provider boundaries

Server capability binding and viewer access are independent gates:

```text
Module selected
AND Area eligible
AND Server binding available
AND viewer access policy satisfied
= contribution active
```

Every Module may reference Core roles, Core groups and Core ladders (`@phis/server/core:*`), regardless of
its bound Add-on. A Module may also reference roles and groups of its own `serverBinding.providerId`, and the
ladder of that Add-on (`levels` with `ladder` equal to the provider id). It must not reference claims
of another third-party provider.

`createPhiRuntimeModuleCatalog(...)` enforces this ownership for Module policies, Widget/Layout
artifact minima, Route and Navigation descriptors, and Area-owned Navigation surfaces. Runtime
evaluation fails closed for a persisted policy whose provider is neither Core nor the owning
artifact's bound provider.

This lets an Add-on-backed Module inject an Admin page using Core Admin roles, a Dev page using Core
Maintainer roles, and provider-specific content using its own roles.

## 5. Policy placement and inheritance

**An Area decides who may enter; nothing below it decides who may arrive.** The routing boundary is the
Area and only the Area. Inside one, every viewer the Area admitted sees the same set of addresses, the
same Module selection and the same Area root -- a Page is never routed away from one reader and towards
another.

So the same access policy applies to:

- Areas -- and this is the one that gates a route; it is the registry's, not the Area definition's
  (section 5a);
- Navigation injections, manual links, containers, and separators;
- Module Widget/Layout minimum access;
- persisted Widget/Layout instances;
- Regions and other renderable contributions;
- Toolbar actions and API operations.

**A Route descriptor carries no policy.** It used to, and a Navigation item targeting a Route used to
inherit it -- which made the compiled route table, the resolution of a stored Page reference and the
Area's own front door all differ per reader. A Module is likewise never deactivated for a viewer: it is
on for an Area or it is not.

A Navigation item states its own policy or is shown to everybody the Area admits. An item that hides is
saying something about the menu, never about the address: the address still answers, and a container
whose every child hides is not drawn because nothing is left under it.

**The Area gate steps aside for a preview only where Core has already decided.** A request that reads the
Area or the Page as a revision (`revision`, or a review of kind `area` or `page`) is answered by Core only
to a viewer it allows to preview, and a refusal arrives as 401/403 before anything renders; for such a
request the Area access guard does not run (`hasPhiCmsAuthorizedPreviewRead`, server-helpers/cms-review.ts).
A review of kind `navigation` or `theme` changes neither read -- the Area and the Page come back live and
unauthorized -- so the gate applies as for any other request. Nor does a preview teach the proxy where an
Area's root leads (gateway/area-root-door.ts): what it loaded may be a draft.

**What a Module does instead.** A Module that may not show a given person what its Page holds answers
that *inside* the Page -- in its tree loader, so nothing it will not show is resolved, fetched or
mounted. That answer is a body and not a status line: a refusal raised below the Area shell arrives
after the flush, and Next can then only swap the body. It is therefore presentation, and presentation is
never the boundary -- `phis-server/AUTHORIZATION.md` section 8 requires every protected read and every
write to enforce the same policy server-side, which is what a script reaches and a hidden route never
protected against.

Artifact access is the intersection of every containing layer:

```text
Area
AND artifact-type minimum
AND concrete instance
```

A child or instance may restrict inherited access but may never widen it.

Server resolution filters unauthorized navigation and renderable artifacts before they cross the Client
boundary. It does not filter routes. Client evaluation uses the same policy only for presentation and
interaction.
Renderable filtering also precedes demand-controller materialization, so a denied Widget/Layout cannot
mount a controller or pass sibling Draft data to a renderer. Command Toolbar button policies are
filtered from the server-rendered config before the Client toolbar receives it.

The `admin` Area is the shared Site control-plane host. It is not synonymous with the Core `Admin`
role:

- the Area policy allows Core `Maintainer`; the Core Admin override also grants access;
- Core `Maintainer` resolves to `/admin` as its landing Area;
- changing users, roles, accounting, and Site administration remains Core-Admin-only; where a
  Maintainer may inspect such a surface, entry and capability are split as in section 6;
- logs, observability, and Site maintenance use the Core Maintainer policy;
- third-party contributions use Core roles or roles from their own bound provider.

There is no separate `dev` Area, route host, visibility bit, base module, or compatibility alias in v1.


## 5a. The Area registry

Which Areas a Site has, and who enters each, is one table: `PHI_CMS_AREAS` in `@phis/contracts/cms`, which
phi-server reads too. Every row has a `key` (the address segment, the navigation key prefix), a `bit` (the
`area_id`), an English `label`, an `audience` (`public`, `customer`, `staff`), the Core roles it `admits` and
the Core roles for which it is `home`. The UI derives everything from it (`constants/cms-areas.ts`): the key
lists, the masks both ways, the Builder's Area choices, the address root, an address's Area
(`resolvePhiCmsAreaKeyFromPath`) and the entry rule (`phiCmsAreaAccessPolicy`), which the Area guard, the
account menu's Area list, the Form and Dashboard doors and an entry into another Area all ask. An Area
definition (`area-definitions.ts`) states shell and navigation only; it has no access policy.

```text
public      anyone
app         signed in
admin       Admin | Maintainer
builder     Admin | Maintainer | Builder
editor      Admin | Maintainer | Author | Publisher
accounting  Admin | Accountant                     (a Maintainer only as an Accountant)
intra       every Core role, Staff included        ("Internal")
```

A bit the registry does not hold is refused (`resolvePhiCmsAreaKey` throws), never read as Public, and an
address whose first segment is an Area's key is that Area's -- a new row is recognised everywhere at once.
The start Area is the first staff row whose `home` meets a person's roles (Admin and Maintainer admin, Builder
builder, Author and Publisher editor, Accountant accounting, Supporter and plain Staff intra), the App for
everybody else; a person who may enter several Areas switches between them in the account menu.

`intra` is where staff work that is neither structure, content nor money: the customer file and the product
directory (the Internal base Module, `@phis/ui/modules/intra`), and the staff Pages of the Add-ons that sell,
support and license. Because the Area admits every staff member, a Page there states who it is for on its
entry and in its tree (the customer file: holders of `accounting`; an Add-on Page: its level or duty) -- the
Area no longer says it for them. An Add-on route that both Areas use for reading declares `intra`, since
entering Accounting implies entering the Internal Area.

## 6. Capability inside an authorized surface

Access decides entry. It does not decide what an admitted viewer may do. Where one surface is
reachable by roles with different capabilities, the owning controller resolves the difference once and
publishes it as a permission the surface consumes declaratively:

```text
Controller  projects permissions.<name> from canPhiViewerAccess(viewer, <policy>)
            and refuses the same operations itself
Surface     binds disabledWhen conditions to permissions.<name>
```

The controller is the only place that evaluates the policy. A Widget receives a boolean, never a role.
That is what keeps role-specific rendering branches out of Widgets: a Widget asking
for a role reimplements an authorization decision it does not own, in a place the server cannot
mirror.

Projections state a policy, not a role. `!canPhiViewerAccess(viewer, PHI_VIEWER_ACCESS_SITE_ADMIN)`
and `!hasPhiBaseRole(viewer, Admin)` give the same answer for the current matrix, but only the first
keeps answering correctly if the matrix widens.

A projection is presentation. The server stays authoritative and enforces the same split on its own
routes; a disabled control is a courtesy, never the boundary.

User management is the worked example, and it is what the whole of section 5 is for. Its `/users` route
(`/admin/phis/ui/users`) states no policy at all: entry is the Admin Area's question and it answered it
already. What differs between a Maintainer and an Admin is capability, not reachability -- the controller
projects `permissions.readOnly`, and the page binds cell editing, the create toolbar action, and the
edit and delete row actions to it. `@phis/server` mirrors the split per method: GET behind the Maintainer
guard, every mutating method behind the Admin-only one.

The users Table showed **Add-on roles** until contracts 0.12, with a column, an Add-on filter and two fields in
the edit form over `GET /api/site/addon-roles`. Add-on roles are gone (levels and duties on a ladder, granted
to a person or a Team, replace them), and so are the column, the filter, the fields, their Providers and the
`addonRoleTexts` words; the Core roles field offers every Core role from `@phis/contracts/access`
(`PHI_BASE_ROLE_OPTIONS`), Staff included, so saving an account's roles no longer clears its Staff bit.

The grant surfaces (0.12) follow the same split. The roles column shows the effective roles
(`effectiveRoleTags`, own and through Teams); the edit Form still saves the person's own. A row's **Access**
action opens one person's standing (`GET /api/site/grants/standing`): Core roles with their origin ("Team
Support (Editor)"), and per counting ladder the level and each duty, own grant and effective value side by
side. The own grant is edited in its cell, and the cell is offered only where Core would accept the change,
read off what Core answered rather than worked out from roles: `GET /api/site/grants` says per ladder the
highest level the viewer may grant (15 Admin, 7 the ladder's Manager, 0 anybody else), the viewer's own row
is never editable, and only the Admin touches a Manager's grant (`plugins/runtime-modules/ladder-grants.ts`,
held by `ladder-grants.test.ts`). A ladder's level row carries in its Description what each offered level lets a
person do (`levelDescriptions` of the same answer, translated by Core; a Team's row up to Editor, the most it carries).
A Maintainer reads the dialog and changes nothing in it. A ladder filter
(`?ladder=&minLevel=`) narrows the list to the people on an Add-on. In the Internal Area, Settings -> Staff
access is the same for an Add-on's Manager who never enters Admin: everybody on a chosen Add-on (only those
the viewer may grant on are offered), a grant Form whose people are the staff Core offers that Manager, and
the selected person's own grant in cells. Duty words are the Add-on's source text as Core answers them; Core
is asked for them in the reader's language (`locale`). A ladder is shown by the `label` Core answers with it
in `GET /api/site/grants` (owner, 2026-12-09): a Core ladder by its name in the reader's language
("Accounting" for `@phis/server/core:accounting`, translated by Core on the same `locale`), an Add-on's by its
package name. The surfaces call a ladder a **role** (owner, 2026-12-09; "Area" means public/app/intra/accounting
and was wrong): the ladder column of the access Tables, the person's and the Team's, is headed `Role`, reads the
row's `ladderLabel` and gives the raw key (`ladder`, e.g. `@phis/server/core:accounting`) in the `(i)` hint
beside it, the column's `info` (TABLES.md, "Columns"); the ladder filter, the grant Form's ladder field and the holders Table ("Who holds
this role") say role as well. What a Team carries is edited on the Groups page.

A Core ladder needs its Area's role of whoever is granted a level on it (phis-server AUTHORIZATION.md, "Core
ladders": Accounting needs the Accountant). Core enforces it and the surfaces only follow: the grant Form's
people are `GET /api/site/grants/candidates`, which for a Core ladder lists only who holds the role; a cell
Core refuses -- a person without the role, or a Team that does not carry it -- shows Core's `409
role_required` as the Page's `errors.role_required` sentence (the User Management and Groups label sets).
The Team access table edits one Team and asks Core no Team list, so it carries no role filter of its own.
Every ladder offers a set of levels (phis-server AUTHORIZATION.md, "Offered levels"; `GET /api/site/grants`
answers them as `levels`, `PhisLadderLevels` flags; Accounting offers Member and Manager), and a ladder an
Add-on declares none for does not exist: Core does not list it, and `readPhiGrantLadders` leaves out an entry
without valid `levels`. Every level choice -- the person's level cell, the grant Form's level field
(`ladderLevelOptions`), the Team's highest level -- offers only the ladder's levels up to what the viewer may
grant (`listPhiGrantableLevelOptions`); a duty's minimum Team level is a level in the Team, so it offers all
four. Core refuses the rest with `409 level_not_offered`, and a grant to somebody who is not staff with
`409 not_staff` (customers hold no level), both said by the Page's `errors` sentences.

A level that does not count as granted is marked by Core's `GET /api/site/grants/holders` with `inactive:
true` and an `inactiveReason` (owner, 2026-12-09): `role` -- held without the role a Core ladder needs (taken
away after the grant) -- and `staff` -- the person is not staff on the Site -- count for nothing; `level` -- a
level the ladder no longer offers -- counts as the highest offered level below it, which is the row's `level`.
The holders Table shows an `Inactive` tag (`role`, `staff`) or a `Reduced` tag (`level`) under the level (the
column's `secondary`, from the row's `levelState`: `inactive` or `reduced`) with the hint of its reason beside
the level (the column's `info`, from the row's `inactiveHint`). The Provider reads `inactive` and
`inactiveReason` strictly -- absent is a level that counts, an `inactive` that is not true or false or one
without a known reason refuses the answer -- and takes the hints' words from the Page (`params.inactiveHints`,
`{ role, level, staff }`: User Management's `holders_inactive_hint`, `holders_inactive_level_hint`,
`holders_inactive_staff_hint`).

That split is the pattern for every case that used to reach for a route policy. Where a Module must go
further than read-only and show nothing at all, it returns a different tree rather than a different
route.

## 7. Viewport visibility matrix

Viewport visibility is a separate presentation dimension on every renderable block:

```ts
const PhiViewport = {
  Compact: 1 << 0,
  Medium: 1 << 1,
  Wide: 1 << 2,
} as const;

type PhiRenderableBlockBase = {
  // other common render-block properties
  viewportFlags?: number;
};
```

The value is common render-block configuration, not Widget-, Layout-, Surface-, or Region-specific
configuration. It is parsed, serialized, inherited, and rendered centrally for every renderable block.
Pages and Navigation are not renderable blocks; when they need responsive presentation they reuse a
separate shared visibility fragment rather than pretending to be renderable blocks.

The ranges, applied as container queries on the `phi-render-viewport` container (`styles/shell.css`), are:

```text
Compact: below 768 px
Medium:  768 through 1199 px
Wide:    1200 px and above
```

UI labels may call these Mobile, Tablet, and Desktop/Workstation, but the contract describes available
presentation width, not device identity.

The canonical declared values are:

```text
0 = unrestricted; visible at every size
1 = Compact
2 = Medium
3 = Compact + Medium
4 = Wide
5 = Compact + Wide
6 = Medium + Wide
```

`7` is not a canonical persisted value because it duplicates `0`. Selecting every size in authoring
persists `0`. This also makes an unset value automatically include future size classes.

Before inheritance, each declared `0` is normalized to the current `All` mask. Resolved masks are then
intersected. A resolved result of `0` means invisible at every size and must not be normalized back to
All.

Example:

```text
Page declares Compact
Widget declares Wide
Resolved result is 0: nowhere visible
```

Authoring must diagnose such empty intersections.

## 8. Container-query rendering

Responsive visibility uses a named Site/Canvas container rather than user-agent detection or only the
outer browser viewport. Therefore a narrow Builder Canvas behaves as Compact even inside a Wide
desktop browser.

CSS Container Queries own the final show/hide behavior. Viewport visibility:

- is not an authorization boundary;
- does not permit or prohibit APIs;
- may leave hidden markup or Client code in the delivered document;
- is simulated by Canvas size in authoring and preview;
- is not overridden by Core Admin.

Admin has universal Site authorization, not forced visibility on every presentation size. Builder
debug tooling must expose hidden artifacts through size simulation or diagnostics.

## 9. Persistence contract

Viewport persistence uses the common render-block configuration with one canonical `viewportFlags`
integer in the range `0` through `6`, not `MobileOnly`/`DesktopOnly` booleans or parallel per-artifact
columns. Missing and `0` both mean unrestricted; serializers omit the field for the canonical
unrestricted representation.

Audience persistence stores the discriminated policy and its provider/role mask without separate
Base/Custom role fields. Exact SQL ownership belongs to `@phis/server`; shared parsers and serializers
must preserve one canonical representation.

For Regions, Layouts, Surfaces, and Widgets the concrete instance policy is the common
`PhiRenderableBlockBase.accessPolicy`. The canonical unrestricted policy is omitted by the shared
serializer. A malformed explicitly persisted policy is denied rather than interpreted as `anyone`.
Module artifact definitions expose their minimum as `accessPolicy`; concrete instances may only
restrict the inherited Area/Page/artifact result.
