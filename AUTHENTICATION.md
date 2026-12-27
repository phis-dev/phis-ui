# Phi Shared Authentication Module Contract

This document is the frontend Runtime Module projection of the Site authentication contract. Global
users, credentials, provider validation, account linking, Site policy, sessions, server endpoints, and CLI
recovery are owned by `@phis/server` and defined in
[phis-server AUTHENTICATION.md](https://github.com/phis-dev/phis-server/blob/main/AUTHENTICATION.md). This package
must not create a second identity, policy, or session model.

## 1. One optional multi-Area Module

The first-party authentication feature is one logical optional Runtime Module:

```text
@phis/ui/modules/auth
```

It is eligible in exactly `public`, `admin`, and `app`:

- Public owns login, registration, confirmation, password recovery, logout-transition, challenge, and
  mandatory pre-session enrollment presentation.
- Admin owns the current Site's authentication-method, provider-installation, linking, factor, recovery,
  and session settings surface.
- App owns the authenticated user's security-management surface for credentials, linked identities,
  passkeys, TOTP factors, recovery codes, and sessions. In-place reauthentication
  after a session expires while an App document is already mounted is intended for its first-party
  projection and is not built yet.
- App and every other authenticated Area consume the Core-resolved session and do not need Auth merely to
  remain authenticated or log out. Without an active compatible Auth presentation, an expired session
  falls back to the canonical Public `/login?next=...` route. The App contribution is required only when
  the Site wants the first-party self-service security surface or first-party in-place reauthentication.

The default Phi Site preset activates the same module id in Public, Admin, and App. Login, settings, and
account security are not separate Modules, so replacing the first-party feature does not require
discovering and removing several unrelated module identities.

The first-party Module binds to Core. A third-party Module that uses only the standard Auth API also binds
to Core; a Module requiring a new server authentication capability binds to its one audited Add-on.

Auth is not an Area base and is never implicitly required. Disabling it is valid, produces no hidden
fallback, and does not weaken protected Area/API access checks.

## 2. Contributions

The first-party Auth Module contributes:

- Public route presets for `/login`, `/logout`, `/register`, `/confirm`, and `/reset-password`;
- the Login composition -- the `login` Form, the `auth-methods` Widget for configured identity
  providers, the `auth-workflow` Widget for a second factor, and the provider-link confirmation Form --
  plus the Auth-owned enrollment and recovery presentation artifacts;
- one Auth UI provider descriptor plus separate lazy Client implementation;
- one meaningful Auth Controller type, mounted on demand where signing in happens (section 4);
- Auth-owned Form field/handler providers required by its flows;
- one Admin Site Auth settings route and navigation contribution;
- one App `/settings/security` route (served at `/app/phis/ui/settings/security`) with its `auth-security`
  Widget. Auth contributes no profile route;
- a navigation contribution putting the security Page into `app:account`, the surface the Account menu
  reads. The entry names its route preset, like every other entry, so its address is whatever the App
  route table serves; the projection carries no Page addresses at all. The account Pages are App's and
  belong to the App surface alone -- an entry names a route of its own Area -- so a person standing in a
  staff Area reaches them through the Area list the Account menu offers, and the Public shell's Account
  menu does not grow a second copy of the Pages;
- intended, not built yet: an App-area in-place reauthentication presentation for a document that was
  rendered under a complete session and subsequently receives Core's expired/invalid-session result.

The App security surface is post-login self-service. Mandatory factor enrollment that blocks session
completion remains part of the Public Auth workflow and may reuse the same Auth-owned enrollment
components in a restricted mode; it must not grant access to App merely to render enrollment.

The Admin route places its navigation entry on the Area's `settings` anchor, inside the Settings
container. Its path comes from its package, as every route outside Public does:

```text
/admin/phis/ui/settings/authentication
```

Navigation overlays may reorder, reparent, or tombstone the presentation item without changing this
effective route. If the Area-owned Settings container is tombstoned, its remaining subtree is hidden at
runtime and retained disabled in Builder navigation authoring under the existing navigation contract.

## 3. Auth UI provider

Auth presentation is resolved through an immutable owner-scoped provider contract, using the same split as
other Runtime Module providers:

- a serializable descriptor is owned by one installed Module;
- executable presentation is reachable only through explicit Area-local Client loader manifests;
- only providers owned by active Modules participate;
- global mutable registries, import-side-effect registration, request-derived imports, and Core imports of
  the first-party provider are forbidden.

For one resolved Area module set:

- zero Auth UI providers is valid and means no Auth presentation is available in that Area;
- exactly one provider is active;
- more than one provider is a hard descriptor error, never a first-match or priority decision.

The provider renders server-requested workflow state. It may start a method, render a closed challenge
kind, and submit a response, but it never decides that a provider token is valid, an email is linkable, a
factor may be skipped, or a session exists.

A third party replaces the UI by activating its Auth Module and deactivating
`@phis/ui/modules/auth`. Tooling should offer an atomic Public, Admin, and App replacement. Area activation
nevertheless remains independent, so a Site may replace Public presentation and retain the first-party
Admin configuration or App security surface when all active providers target the compatible Core/Auth
Add-on contract.

Every resolved Area projection of an Auth UI provider declares which closed Core workflow kinds it can
render, including the applicable primary-login, factor-challenge, factor-enrollment, recovery, and
site-settings capabilities. Capabilities are resolved per Area and must never be
copied as one global union onto every eligible Area. Area eligibility does not imply a capability. A Site
policy may become effective only when the active providers expose every presentation capability needed
to complete that policy. A provider may submit a response to Core, but it cannot mark a workflow, factor,
assurance level, or session complete.

The first-party projections are intentionally different: Public exposes the login and pre-session
workflow capabilities, Admin exposes Site settings, and App exposes account security plus primary-login
for in-place session recovery. Admin or another authenticated Area may expose the same reauthentication
presentation only when its active Area projection explicitly declares `primary-login`.

## 4. Login composition and Auth Controller

A sign-in is not one component. The password Form, the row of configured identity providers, the second
factor and the confirmation for an account that already exists are four placements that happen to share a
surface, and each says for itself when it belongs on screen: the Form and the providers appear on the
`auth.password`, `auth.passkey` and `auth.external` features this Site publishes (`external` is every
primary method but the password and the passkey, which Core answers on this page), the second factor when it reports that
it is under way, the provider-link confirmation when the address carries `?auth=link_required`. Both
Logins -- the `/login` Page and the modal the Shell opens -- are built from one description of that
composition, so they cannot drift; modal mode is a container choice, not a second login implementation.
The localized `/<locale>/login` endpoint is always a real Public Page backed by the active Public Auth
Module's canonical `/login` route preset. It is never merely a URL that opens a modal.

A passkey is no redirect. Where the manifest lists `passkey` at `primary`, the `auth-methods` Widget
offers the Site's passkeys in the email field's suggestions while the page waits (Conditional UI: the
field's `autocomplete` is `username webauthn`, the request `mediation: "conditional"`, where the browser
can (`isConditionalMediationAvailable`)), and wherever the browser can sign in with a passkey at all it
also draws "Sign in with a passkey" above the provider buttons, as the large providers do: the suggestion
alone was not found (owner, 2026-12-16, replacing the 2026-12-10 rule that hid the button beside the
suggestion). The options (`POST passkey/login/options`) are asked for as the
button shows -- a browser may insist that the prompt opens from the click itself -- and the waiting request
is given up for the button and while the password Form submits (its `submitting` reaches the Widget's
`busy`). `POST passkey/login/verify` answers as `password/login` does, and the Widget reports it to the
Auth Controller as the Form reports its own. The WebAuthn conversion is the Module's own
(`webauthn.ts`, loaded when a ceremony starts; `webauthn-support.ts` hides every passkey button where the
browser has none).

No passkey prompt holds a surface for ever. Every prompt that asks for a passkey, at sign-in, as second
factor or as proof, goes through `getPhiPasskeyCredential` and ends after 60 seconds as if the person had
closed it; it waits at most two of them for the browser to let go of the email field's suggestion. Making a
passkey waits for the suggestion as briefly and has no limit of its own. At the second factor the person can
leave a running prompt for a recovery code or for "Sign in as someone else"; the prompt is then given up
without a message, as it is when the step goes.

No part of it navigates. The Form reports its result, the second factor reports its own the same way, and
the Auth Controller is the single place that decides where a completed sign-in goes -- then asks the
Runtime Controller to perform the forward, which refuses any target that is not a path on this Site.

The Auth Module owns one Auth Controller type, mounted on demand (`controllerMountPolicy: "demand"`). The
`auth-workflow` step Widget is the demand: its `authWorkflowRequest` route names the Controller, and its
`requiredRuntimeControllers` mounts it wherever the step is placed. That is twice, by construction: on the
`/login` Page at `page` scope, and with the login Overlay's zones at `area` scope, which arrive the first
time the Overlay opens (OVERLAYS.md, deferred zones). An ordinary page carries no Auth Controller. The
Account Widget opens the Overlay itself -- the provider names it in `authUiProvider.loginOverlayByArea`,
projected as `runtime.authUiProvider.loginOverlayAddress` -- and sends `command open` to the Controller,
which the bus holds until the Controller mounts with the zones. An Area whose provider names no Overlay
signs in on the Public `/login` Page. The Controller owns where signing in stands: its `serverPreload` reads
Core's workflow with the request's cookies, so a reload part-way through a second factor finds the step
again. The step Widget's server half reads the same answer (`controller/workflow-preload.ts`, one request to
Core per render) and hands a pending step to its Client, which draws it in its first render, in the Overlay as
on the Page, and from there follows the Controller. Where no step is pending the Widget draws nothing until
the Controller says otherwise. The Form and the methods stay as they are placed until the step has reported in
the browser. A statically rendered Page has no cookies and no pending step. The Auth Controller is not a no-op
controller:

- in Public it coordinates modal visibility, provider redirect/return presentation, opaque challenge
  state, mandatory enrollment, and safe success navigation;
- in Admin it coordinates provider configuration status, setup/test results, and settings feedback;
- in App it coordinates the user's linked identities, factor enrollment/removal, recovery-code renewal,
  session-management presentation, and in-place reauthentication after expiry of the session that
  rendered the current App document.

Controller state is presentation state only. It does not hold provider secrets, credentials, tokens,
TOTP seeds, or independent session truth. Server-returned workflow/challenge state remains opaque except
for closed render kinds and allowed display metadata.

In-place reauthentication is not built yet; this paragraph says how it is meant to behave. It applies only after a protected Area document was rendered under a complete
session and a later same-origin request receives Core's canonical expired/invalid-session result. The
active provider's login Overlay may be opened only when that Area projection declares `primary-login`
(`loginOverlayByArea` is refused for any other Area); whoever observes the expiry opens it the way the
Account Widget does, and the Auth Controller arrives with it. While open, the protected surface is masked and inert; Core continues to reject
every protected request. Successful completion closes the modal and revalidates or reloads the preserved
current path. A state-changing request is never replayed implicitly. Closing or escaping the workflow
navigates to the canonical Public `/login` Page with the current relative path as validated `next`.

A direct navigation, reload, or server render without a complete session never renders the protected
Area merely to show this modal. The server access gate redirects to the same canonical Public
`/login?next=...` Page. If the current Area has no active provider with `primary-login`, client-observed
session expiry uses that Public redirect immediately.

## 5. Core Account Widget boundary

`PhiAccountWidget` remains Core/shared rather than Auth-owned. Guest/account state, profile links,
commerce links, and logout are useful in several Areas regardless of which Auth UI Module is active.

The Account Widget:

- consumes the generic viewer/session snapshot;
- delegates guest login presentation to the single resolved Auth UI provider;
- does not directly import the first-party Login Widget, Form, Controller, or Auth Client;
- exposes no guest login fallback when no provider is active;
- invokes the Core CSRF-protected logout action for an authenticated viewer;
- accepts owner-scoped account-menu contributions such as profile, orders, billing, security, and logout;
- may link to the active Auth Module's App security surface, but does not implement that surface itself.

Profile/user administration does not become Auth ownership merely because it appears in this menu.
Credential, passkey, TOTP, linked-identity, recovery-code, and session management remain authentication
security surfaces.

## 6. Browser/server boundary

Widgets and Controllers consume only the Site runtime's same-origin `/api/auth/*` facade. The Site bridge
maps that facade to canonical `@phis/server` `/api/v1/auth/*`, injects trusted Site/server context, and keeps
server tokens and provider secrets outside the browser.

Successful login navigation resolves an explicit `next` path inside the Area it names (`/app/...` stays in
the App) and, where it names none, inside the server-selected user Area -- an administrator's is `admin`, so a
target of the App re-placed there would be no page and send them to the Admin's front page. Where the target
is not there for the viewer, the user Area's root stands. Every
client reader of such a path (`normalizeLoginRedirectTarget`, the Core Runtime Controller's `path`
navigation, the internal route handlers) applies phis-server's rule through `helpers/internal-path.ts`:
one leading slash, no second slash or backslash after it, no control characters. The
Site must expose `/api/site/navigation-target` with `buildPhiNavigationTargetRouteHandler` and the Site's
Area bridges. The handler checks the active, access-filtered Phi route/page catalog; a missing target falls
back to that Area's root instead of relying on the status of Next's catch-all route.

The canonical Public login path is `/login` and is localized by the normal Public Area route host. A
third-party Auth Module replaces the first-party route by deactivating the first-party Public Auth Module
and contributing its own `/login` route preset and provider flow. Session guards target this canonical
route rather than importing or naming the first-party Login Widget. If no active Public Auth Module owns
the route, protected access fails closed; Core or the Site shell must not resurrect a hidden login UI.

The UI reads a public Auth manifest containing only enabled method/stage presentation metadata and start
actions, and `passwordMinLength`: the register, reset and change-password Forms check and say that length
(`adaptForm`, `auth/password-length.ts`). It does not infer enabled methods from bundled adapters, installed Modules, existing identities,
or buttons present in a preset.

Provider redirects use opaque server-created transaction state. `next` destinations are server-validated
relative Site paths. The UI must not select Site, provider installation, callback origin, account link,
assurance level, or required next factor.

When Core returns `link_required`, the Login Widget renders a closed existing-account confirmation state.
The validated provider identity remains only in Core's encrypted, expiring, one-use transaction; a
host-bound HttpOnly cookie carries its opaque confirmation token. The UI submits only the proof requested
by Core, through the provider-link confirmation Form: the Browser posts to the Site Form relay
`/api/site/forms` ([FORMS.md](./FORMS.md)), whose `auth.provider-link.confirm` handler Provider relays to
Core's `POST /api/v1/auth/providers/link/confirm`. The UI never receives the provider claims, matching email,
or candidate user id. A failed or expired confirmation requires a fresh provider transaction before
another link attempt. The initial v1 presentation returns to the normal Login Widget with a
non-enumerating error after consuming a failed proof, preserves the validated `next` destination, and
never leaves an unusable confirmation form visible. It proves the existing password; passkey and other
linked-method proofs may extend the same closed workflow later.

The generic Form relay strips Browser cookies by default. For this closed workflow the server-resolved
Core handler Provider uses the `auth-link` credential policy and forwards only the `phis_auth_link`
HttpOnly credential. Client-provided descriptors cannot opt another Form, Provider, target, or credential
into forwarding.

Logout is a Core operation and remains available to authenticated shared surfaces when Auth is disabled.
A contributed `GET /logout` route may render a transition or confirmation, but session revocation requires
the Core CSRF-protected `POST` action.

## 7. Core-owned assurance gate and mandatory enrollment

Core, not the Auth UI provider or Area navigation, owns the authentication workflow state and assurance
gate. The semantic progression is:

```text
anonymous
  -> primary-verified
  -> factor-enrollment-required or factor-challenge-required
  -> complete
```

`primary-verified` is not a complete Site session. Core may represent the following steps through a
short-lived Auth transaction or a restricted pre-session, but that state permits only the current Auth
workflow, recovery/support escape paths, and Core logout. It must not authorize App, Admin, Builder,
Editor, Accounting, their data APIs, or any other protected Site resource.

Core holds one rule per audience -- staff, accounts with at least one Core role, and customers, accounts with
none -- with a level: the member decides, a second factor is required and an email code is enough
(`second-factor`), or only an authenticator app or a passkey will do (`strong-second-factor`). Where a level
asks for more than the account has, Core returns the mandatory enrollment workflow with the methods that meet
it (`workflow.methodKeys`), and the step offers each the browser can use: a passkey
(`account/passkeys/register/*`, which completes the sign-in), the authenticator app -- the server-created
QR/manual setup material, the factor active only after its first six-digit code -- and "Get codes by email"
(`workflow/email/enroll` sends, `workflow/email/confirm` takes the code). More than one is a choice first; a
set-up without the email code says that the Site asks for an authenticator app or a passkey. A user who
already owns an acceptable factor receives the challenge instead, with the methods they have: "Use a passkey"
(`workflow/passkey/*`), the authenticator's code, or -- only where the account has neither -- the emailed
code (`widgets/auth-workflow/email-code-step.tsx`: `workflow/email/send` as the step appears, which mails
nothing where a code is live, a masked address, "Send a new code" after Core's wait), and a recovery code
either way. A second step may answer `{ complete: false, workflow }`: the step was right and another follows,
so the body takes that workflow, hands it to the Controller and starts afresh. `401` or `409` to a code of a
waiting sign-in is said as "This sign-in took too long. Sign in again." Core challenges a person with an
enabled second factor at sign-in also where the policy does not require one. Every step ends in "Sign in as
someone else", which signs the waiting session out and loads the page again. After Core reaches `complete`,
it issues or upgrades the Site session and resolves the preserved, server-validated `next` destination; an
unavailable destination falls back to the resolved Area root.

Area route guards and protected API handlers must enforce the same Core result. A Client redirect or
hidden navigation item is never the security boundary. A Site-policy revision may require reevaluation of
an existing session. Each audience has its own `graceUntil`: without a date the requirement applies from each
person's next sign-in and leaves running sessions alone; with a date ahead, what held before stays until
then; once the date has passed, or where it was set in the past, every sign-in and every running session
needs it. A stale or insufficient session is restricted to the required Auth workflow until it satisfies the
current policy.

**Adding a factor is asked proof first.** Core's passkey registration options, TOTP enrolment and recovery
code renewal answer a finished session `403 proof_required` with the `methods` that count. The Widgets call
with `{}` and draw the step in place (`auth/proof/step.tsx`): the password, an authenticator code, or an
existing passkey (`POST account/proof/options`), then repeat the call with it. `fresh_sign_in_required`
signs out and reloads, so the Area sends the person to sign in and back; `password_change_required`
reloads, where the password change is asked. The sign-in's own forced enrolment is asked nothing while the
sign-in is young, and shows the same step otherwise.

Staff also have **Access tokens** there (`tables/auth-member-tokens`): New token opens the
`auth/member-token-create` Form below the `auth-passkey-proof` Widget, which takes the second factor for
this one token; the token is shown once (`auth-member-token-view`). The Form offers only the scopes the
person's roles give (`allowedScopeFlags`).

The normal App `/security` surface is not this gate. It lets a fully authenticated user add or remove
allowed factors, manage linked identities, regenerate recovery codes, and revoke sessions. Core rejects a
change that would leave the user below current Site policy. The page is Settings panels
(`trees/phi-default-app-security-page-tree.ts`):

- **Authenticator app** is the `auth-security` Widget: the account's authenticator apps, each removable
  behind a confirm. Its Add emits `addAuthenticator`, which the Page routes to the enrolment dialog.
- Adding one is two dialogs of the Page, built with `nodes.dialog` through the Module's
  `buildPhiSecurityDialog` (`trees/security-dialogs.ts`). The enrolment dialog holds the
  `auth-totp-enrolment` Widget (`view: "setup"`: it starts the enrolment as it mounts, shows the QR code
  and the manual key, and hands the pending factor's id to the Form's `valuesSet`) and the
  `auth/totp-confirm` Form (hidden `factorId`, the code as an `otp` field), whose footer Verify submits
  it through the `auth.totp.confirm` handler to Core's `/api/v1/auth/workflow/totp/confirm`. The Form's
  `submitSuccess` tells the enrolment it is no longer pending, opens the recovery dialog with Core's
  answer (the same Widget in `view: "recovery-codes"`), reloads the authenticator list and closes the
  enrolment. Closed any other way, the enrolment Widget deletes its pending factor again through the
  account's factor route. Both dialogs are `remount`, so each opening starts afresh.
- **Email code**, where the Site offers it, is the `auth-email-code` Widget (`widgets/email-code/`), drawn in
  place and without a dialog or Form: off; on, with the address the codes go to; on and resting while the
  account has an authenticator app or a passkey (`signInFactorMethods` in `GET account/security` lacks
  `email-otp`); and, for a level that will ask for more, the day from which an email code is no longer enough
  (`policy.factor`). Turn on is `workflow/email/enroll` with the proof step, the code, `workflow/email/confirm`
  and, where Core answered them, the recovery codes; Turn off asks first and removes the factor through the
  account's factor route. It reads again on `reload`, which adding or removing an authenticator app or a
  passkey sends, and emits `changed` to the recovery codes Table. Its client is registered by the App Area
  alone.
- **Passkeys** is a Core Table over the own-passkeys Table Provider (`tables/auth-passkeys`): name (with
  "No longer usable on this domain" under it for Core's flag 4), synced or single device (flag 2), added,
  last used. Its toolbar's Add and its row's Rename are `signal` actions that open dialogs of the Page by
  `openActionKey` (`buildPhiSecurityDialog` takes the key, and `form.record` for a Form that edits the
  row). Add holds the `auth-passkey-enrolment` Widget -- Core's creation options, the browser's prompt, and
  the credential handed to the `auth/passkey-register` Form as JSON text in its hidden `response` (the
  relay reads it back into the object Core takes, `helpers/auth-passkey-registration.ts`) -- and the Form's
  name field; Save registers it through `auth.passkey.register`. The enrolment hears the answer and, only
  where Core answered recovery codes (the account's first passkey), opens a recovery dialog with them.
  Rename is the `auth/passkey-rename` Form on the row (`auth.passkey.rename`, `PATCH
  account/passkeys/{id}`). Remove is the Provider's row action through the account's factor route; Core's
  `409 last_required_factor` and `last_sign_in_method` are said in the reader's words, handed to the
  Provider as binding params (`table-params.ts`).
- **Recovery codes** is a Core Table over the own-recovery-codes Table Provider (`tables/auth-recovery-codes`),
  read from Core's `recoveryCodes` in `GET account/security`: the set by position ("Code 3", the number the
  codes were shown with) and when each used one was used, "7 of 10 left" in its footer and, with three or
  fewer left, a warning in its place. The Provider lists the set only while the account has a confirmed
  authenticator app, a passkey or the email code; without one the Table says where codes come from.
  Confirming an authenticator app, registering a passkey, removing either and turning the email code on or off
  reload the Table. Its toolbar's "Generate
  new codes" stands only beside a set (`visibleWhen` on the Table's own `totalRows`) and is a `signal` action
  that opens a dialog of the Page: it says that every current code stops working, and its button is the
  `auth-totp-enrolment` Widget in `view: "regenerate"`, which calls Core's `POST
  account/recovery-codes/regenerate` with the proof Core asks (below). Its answer goes to a second dialog,
  the same Widget in `view: "recovery-codes"`, the Table reads again and the question closes. A Table Provider action could not be the request: a value its act answers is shown only in the
  Table's own reveal Dialog and never sent on, and these codes are shown in the same view, with the same
  "I saved the recovery codes", as after an authenticator app. Every view of recovery codes -- this one,
  the authenticator's and the sign-in step's -- numbers them in Core's order (`recovery-code-list.tsx`).
  Where the Site has recovery codes off, the Page has no such panel, dialog or route, and the sign-in step
  offers no recovery code (`workflow.recoveryCodes`).
- **Linked login providers** is a Core Table over the Module's own-identities Table Provider
  (`tables/auth-identities`). Its row action Unlink asks first, saying that the next sign-in with the
  provider links it again, and calls `DELETE account/identities/{id}`; Core's `409 last_sign_in_method`
  is said in the reader's words. The sessions Table reads again.
- **Sessions** is a Core Table over the own-sessions Table Provider, whose row action ends a session
  through Core's revoke route (not the one the request is made from, which only logout ends). It shows each device as "browser on OS" from Core's `browser`/`os` (the raw User-Agent only
  where Core named neither) and the sign-in method from `authMethodKeys`; its toolbar's "Sign out all other
  sessions" is a Provider action, confirmed, through `POST account/sessions/revoke-others`.

The reset-password page's second stage carries one field more, `auth-reset-proof`
(`reset-proof-control.tsx`): it asks `password/reset/passkey-options` whether this Site holds a passkey of the
link's account, and only then draws "Confirm with passkey". The browser's answer goes into the Form as JSON
text and the relay hands Core the object (`helpers/auth-reset-proof.ts`); the confirm handler forwards the
session cookie, so a sign-in with a linked provider or passkey a moment ago is proof as well. A refused submit
and an expired challenge drop the proof, so the person confirms again without reloading.

A passkey on any Site of the Core asks for a proof on every Site. Where this one can take none, Core answers
`proof_unavailable`, and the Form says to reset on the Site where the passkey is set up or to ask an
administrator, without naming a Site. Somebody who has lost the passkey and has no linked provider needs
"Reset second factor" by an Admin of the Site that holds it, or by the operator.

External IdP assurance may satisfy a Site policy only when Core validates an explicit provider assurance
claim under a configured trust mapping. A policy requiring a second factor enrolled on the Site (TOTP or
passkey) is not satisfied merely because an external provider reports generic MFA.

## 8. Admin settings

The Auth Admin contribution is restricted by the Core Site-Admin access policy and configures only the
current Site:

- primary, second-factor, step-up, and recovery method enablement/order;
- Google, Apple, GitHub, Microsoft identity platform, and other provider installation status and
  non-secret identifiers;
- registration and existing-account linking modes;
- password, passkey, TOTP/MFA, recovery, and session policy -- the Settings page has a Passkeys panel
  (`auth/admin-passkey-method`: sign in with a passkey, passkey as second factor, Core's
  `admin/passkey-method`) beside the second-factor policy (`auth/admin-factor-policy`, `admin/factor-policy`:
  for Staff and for Customers a level -- "The member decides", "Required: email code is enough",
  "Required: app or passkey" -- with its own "required from" day while the level asks for
  something, an "Email code" switch and a "Recovery codes" switch, sent as `{ staffRequirement,
  staffGraceUntil, customersRequirement, customersGraceUntil, emailCode, recoveryCodes }`; the Form's
  `optional` is sent as `null` and a day as 00:00 in the Site's time zone, so today binds every sign-in right
  away, `helpers/auth-grace-day.ts`). The Password panel
  holds the minimum password length (10 to 64), the Sessions panel the session lifetime in days (1 to 90,
  `auth/admin-session-policy`, `admin/session-policy`);
- callback origins and provider restrictions such as hosted domains or organizations.

The settings surface separates a configured provider installation from an enabled login method. Its
provider catalog may create more than one stable installation and renders provider-owned configuration
metadata such as client id, write-only secret, tenant/organization restrictions, enabled state, login
presentation state/order, exact callback URI, and validation/test status. Microsoft is presented as
Microsoft rather than Windows and includes an explicit tenant mode or tenant id. Apple takes its Team ID
and Key ID, and its secret is the `.p8` signing key. The installation Forms draw only the settings the
chosen provider reads (`visibleWhen` on the provider, a hidden field in the edit Form): the tenant for
Microsoft, the restriction for Google and GitHub, the prompt for Google and Microsoft, the two ids for
Apple. Built-in provider issuer and discovery rules are server-derived and are not arbitrary browser
input.

Site policy separately controls whether a factor is allowed, required, or accepted for step-up/recovery;
from when it binds; and whether it asks staff, customers or both. A requirement cannot be published
unless the active Auth presentation can enroll and challenge it and at least one compliant recovery or
operator-recovery path remains available.

Secrets are write-only. Reads expose only configured/missing/invalid/rotation-needed status. Secrets do
not enter Theme state, generic Module Storage, CMS trees, Controller config, signals, Flight payloads, or
browser logs.

### Provider installations

The installation catalog endpoints, their fields, test capability, disable/delete rules, and callback URI
derivation are server-owned; see
[phis-server AUTHENTICATION.md section 6](https://github.com/phis-dev/phis-server/blob/main/AUTHENTICATION.md#6-provider-installation-and-callback-flow).
The Settings page presents the catalog through the generic Table and Form contracts on the Settings page
shell: the `auth-installations` Table data provider with inline enablement edits plus test and guarded
delete row actions, and descriptor create/edit Forms.

The Site Auth settings route may disappear when the Module is disabled in Admin. That is intentional;
out-of-band CLI recovery remains available.

## 9. Disablement and preset recovery

Disabling `@phis/ui/modules/auth` removes only its active Area contributions. Existing Site sessions,
Core access evaluation, the generic viewer snapshot, and Core logout remain operational. Builder must not
silently reactivate a provider. It does not refuse the change either: switching off Public's last Auth
UI provider opens the Module switch-off dialog with a sign-in row that says nobody can sign in afterwards
and names `phis auth restore-preset` as the way back, and the operator confirms or keeps the Module on.

The semantic recovery operation is:

```text
phis auth restore-preset --site <site key>
```

It restores the first-party Auth Module activation and code-owned route/navigation presets in Public,
Admin, and App. As an explicit operator recovery action, it deactivates conflicting Auth UI provider
Modules in those three Areas and reports each change, but does not uninstall or delete them. Auth-owned
Page snapshots fall back to their installed code presets and Auth-owned navigation overrides/tombstones
are removed; unrelated navigation customization and historical Page revisions remain intact. An already
identical effective preset is idempotent. The command does not enable methods, overwrite Site policy or
provider secrets, create users, relink identities, or mutate sessions.
