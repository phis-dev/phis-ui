# Preset Forms How-to

This guide defines how a first-party or third-party Runtime Module contributes a ready-built Form to
`@phis/ui`. Preset Forms are package-owned runtime artifacts. They do not require the optional
visual Form Builder.

Following this guide produces one functional Form that:

- is discoverable only while its owner Runtime Module is active in the target Area;
- renders through the one generic Form Widget, `@phis/ui/modules/core/widgets/form`;
- validates through `PhiFormControl` and the canonical Phi field Controls;
- either submits through the Core Form controller and Site gateway or emits validated values to a
  domain Controller; and
- can be replaced by a Published Site override without changing its `formId` or CMS placement.

The contract this guide applies is [FORMS.md](../../FORMS.md); where the two seem to differ, FORMS.md
is right. For package layout, Module, Controller, manifest, and consuming-Site composition around the
Form, start with [THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md).

## Nothing here is built by hand

Everything this guide uses exists already, which is the reason to follow it rather than to assemble
something that happens to work:

- a field is one of the field Providers in
  [FORMS.md](../../FORMS.md#field-and-validation-providers) -- text and choice, toggle and date, slider
  and cascader, a colour or a width and height, the compound Table and Tree, storage size, upload, and
  the Asset Module's `media-asset`
  (one Asset of the library, as its id);
- what renders it is a canonical `Phi*Control`, never Ant Design directly;
- the Form is placed through the one generic Form Widget and never through a Form Widget of your own;
- the submit is a declared handler Provider behind `/api/site/forms`, never a `fetch` written into a
  client component;
- the wording is a Label Set, never a string sitting in a component where no translator reaches it;
- the box the Form stands in is the Form Widget's own `card`, never a panel drawn around it -- the box is
  `PhiCardControl`, and its ground, frame, inset and corner come from the Theme, which a hand-drawn one
  stops following the moment the Theme changes.

If what you need is not on that list, the answer is not a hand-written panel beside the Form and not a
Widget with its own state and its own `fetch`. Stop, tell the operator what is missing and where it would
live, and once that is agreed build it in the layer that owns it: a Core field Provider in
`components/forms/`, or your own Module's `formProviders` when only your Module needs it. Then write it
down -- here and in the contract document -- so the next person meets the answer instead of inventing the
same workaround.

The upload field is the example of both halves of that. Attaching a file to a Form had no Provider for a
long time, so every surface that needed one -- the Thread composer among them -- wired
`usePhiMediaUpload` into a client component of its own and posted the Asset ids itself. None of that was
difficult, which is exactly why it went unremarked: it ran, and it sat outside every Form contract while
it did. The Provider exists now, and a Form that takes a file declares it like any other field.

## Terminology: there is no single Form Provider

These similarly named objects have separate responsibilities:

| Object | Responsibility | Executable? |
| --- | --- | --- |
| Form definition | Versioned package preset selected by `formId`; carries the descriptor, its Areas, and handler keys. | Only its Server `loadLabels`, `loadInitialValues` and `adaptForm` callbacks. |
| `PhiFormDescriptor` | Serializable fields, labels, conditions, validation, and responsive grid. | No. |
| Field provider | Maps a `fieldProviderKey` to a controlled `Phi*Control`. | Yes, in the scoped UI registry. |
| Validation provider | Maps a validation key to the canonical client validation rule. | Yes, in the scoped UI registry. |
| Handler provider descriptor | Declares that a named submit, confirm, or preview handler is available to the active module set. | Metadata only. |
| Options Provider | Supplies options for select-like fields. | Yes, through normal runtime data-provider demand. |
| Record Data Provider | Optionally loads initial values for an edit Form with `recordRead: true`. | Yes, through the normal Table Provider contract. |
| Core Form controller | Coordinates runtime state and handler-mode gateway execution for one mounted Form instance. | Yes, demand-materialized. |

`PhiFormProviderRegistryProvider` is therefore only the scoped React registry for executable field and
validation implementations. It is not the source of Form definitions, records, options, server handlers,
or controller state. Form definitions come from `catalogEntry.forms`; Site overrides come from the Form
definition store.

## Minimal package layout

Names may vary, but keep server metadata, client UI, handler implementation, and CMS presets physically
separate:

```text
src/
├── ids.ts                        # module id, form id, handler keys
├── definition.ts                 # module definition incl. formProviders metadata
├── server.ts                     # phiModuleServerContributions (catalogEntry.forms)
├── forms/
│   ├── request-form.ts           # descriptor + definePhiRuntimeModuleForm (Server only)
│   ├── labels.ts                 # optional label-set loader (Server only)
│   └── ui-provider.tsx           # optional custom field/validation providers
├── controller.tsx                # only when a domain lifecycle is required
└── presets.ts                    # generic Form Widget + external actions
addon/                            # the handler, when the Module has an Add-on half
```

The fixed entrypoints and export names of a Module package are in
[THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md).

Do not put server handlers in the client UI provider, Ant Design components in the descriptor, or a
domain-specific Form Widget beside the generic Form Widget.

## Dependency direction

```text
Server Area contribution
└── Runtime Module catalog entry
    └── forms[]
        └── versioned PhiFormDescriptor
            └── generic CMS Form Widget
                └── PhiFormWidget (server resolution + labels)
                    └── Form Descriptor runtime client
                        └── PhiFormControl
                            └── Ant Design Form and Form.Item
                                └── Form field provider
                                    └── Phi*Control
                                        └── Ant Design primitive
```

The active target Area's Runtime Module set is the only Form catalog. Importing a package must never
register a Form globally or mutate shared process state.

## Area activation and the code-owned fallback

A Form being installed is not the same as its owner Module being active. All of these links must agree:

1. the Module definition lists the target Area in `eligibleAreas`;
2. the Form is in `catalogEntry.forms`, names the target Area in its `areas`, and the same Module
   definition declares a handler Provider for each handler key and phase the Form uses;
3. the effective Area preset selects the optional owner Module in `runtimeModules` (locked Area base
   modules are derived and must not be listed there); and
4. the Site build manifest contains the Module's Server and applicable Client projections for that Area.

Which Modules are active comes from the Area's Module selection, which is stored apart from its
structure ([CMS.md](../../CMS.md#the-areas-module-selection)). Before a Site has stored one, the Area's
default selection answers. Page rendering, Form discovery, controller/provider resolution, and
`/api/site/forms` dispatch must all read the same selection. A gateway or controller resolver must not
interpret a missing stored selection as an empty one. Once a selection is stored, its `runtimeModules`
are authoritative; adding a package or importing its Form does not activate it. The shell is a separate
question: the stored structure on the Area's effective shell, else that shell's preset -- the base
Module's, or in Public and App the one an active Module brings.

The Site-local gateway derives the request Area from the same-Site Referer. Behind a reverse proxy,
same-Site validation compares the Referer host with the forwarded/request host because the internal and
public URL schemes may differ. Modules must not add a Client-supplied Area field, handler endpoint, or
module id as a fallback. The Site gateway owns Area resolution and immutable handler dispatch.

Third-party package and Site-build verification must compose the package through the normal Runtime Module
catalog helpers. Catalog construction rejects a Form whose `submitHandlerKey`, `confirmHandlerKey`, or
`previewHandlerKey` has no phase-matching handler Provider owned by that Module. Site composition must also
resolve every intended target Area with its default/effective `runtimeModules`; this catches an eligible but
inactive Module, an omitted Area contribution, unavailable server capability, and missing field, validation,
options, record, or handler Providers before deployment.

The Ant Design Form owns only the mounted client value store, touched state, and client validation.
`PhiFormControl` owns its adapter and descriptor rendering. `PhiFormWidget` owns runtime resolution and
execution integration. Business persistence remains behind the Site gateway or a domain Controller.

## CMS placement

`createPhiSignalAddress` and `PHI_SIGNAL_VALUE_SCHEMAS` in the examples below come from `@phis/ui/types`;
the route fields are defined in [SIGNALS.md](../../SIGNALS.md#capabilities-and-routes).

Forms are not CMS Widget types. A CMS tree places the one generic
`@phis/ui/modules/core/widgets/form` Widget and stores the selected namespaced `formId` in its config:

```ts
const REQUEST_FORM_WIDGET_ID = SUPPORT_REQUEST_PRESET_IDS.form;

config: {
  formId: SUPPORT_REQUEST_FORM_ID,
  formConfig: {},
  execution: { mode: "handler", phase: "submit" },
  source: null,
  signalRoutes: {
    listens: [{
      routeKey: "support-request-submit",
      capabilityId: "submit",
      scope: "page",
      channel: "submit",
      action: "activate",
      valueType: "none",
      receiver: createPhiSignalAddress("cms", REQUEST_FORM_WIDGET_ID),
    }],
  },
}
```

The Builder resolves the Form selector from `formDefinitionsById` of the active target-Area module
sandbox. Contact, Login, Registration, Confirmation, Password Reset, and third-party Forms therefore
use the same Widget implementation. Do not add domain-specific Form Widget definitions, registries, or
Picker entries.

The generic Form Widget renders inline in its assigned Layout. A persisted modal workflow declares a
Page- or Area-owned Overlay with an explicit root Layout and places the inline Form Widget in that normal
subtree. A record editor can bind its `source` to a Provider resource that explicitly declares
`recordRead: true`; the opening Table action supplies only the row identity, and the Provider resolves
the initial field values. Successful submit and cancel events remain ordinary persisted Form signal
and Controller routes. Visible actions are ordinary Phi Button Widgets in a sibling Layout or Overlay
Footer; they are not part of the Form descriptor. The preset never stores a callback, endpoint, row
snapshot, domain dialog component, or a second Form-owned Modal container.

Place the visible submit action as an ordinary sibling Button Widget. Its route targets the CMS Form
Widget address, not the internal Core Form controller:

```ts
config: {
  key: "submit",
  label: "Send request",
  variant: "primary",
  signalRoutes: {
    emits: [{
      routeKey: "support-request-submit-button",
      capabilityId: "activate",
      scope: "page",
      channel: "submit",
      action: "activate",
      valueType: "none",
      receiver: createPhiSignalAddress("cms", REQUEST_FORM_WIDGET_ID),
    }],
  },
}
```

The Form Widget receives this command, calls the mounted Ant Design Form instance, and runs all client
validation before either execution mode continues. Reset works the same way with the Form Widget's
`reset` capability. Save, Apply, Reset, Cancel, and Close never become descriptor fields.

## Identity and ownership

A Form has one stable identity in its owner Module's namespace:

```ts
import { createPhiFormId } from "@phis/ui/forms";

export const SUPPORT_MODULE_ID = "@acme/support/modules/requests" as const;

export const SUPPORT_REQUEST_FORM_ID = createPhiFormId(SUPPORT_MODULE_ID, "request");
// @acme/support/modules/requests/forms/request
```

- Everything before `/forms/` must be exactly the owner Module id; catalog construction rejects a Form
  namespaced by the bare package name.
- `descriptor.key` must equal `formId`.
- `ownerModuleId` records lifecycle ownership; it is not a second Form identity.
- Bare ids, numeric preset ids, `pluginKey/typeKey` Form identity, and compatibility aliases are not
  part of the v1 ABI.

## Define the preset

Keep the definition in a Server entry without `"use client"`. The descriptor is serializable. The
optional `loadLabels` and `loadInitialValues` callbacks run on the Server. So does `adaptForm`, which answers a
new descriptor and labels for what only the Site knows, such as a limit it sets (the password Forms' minimum
length).

```tsx
import {
  definePhiRuntimeModuleForm,
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  type PhiFormDescriptor,
} from "@phis/ui/forms";
import { SUPPORT_MODULE_ID, SUPPORT_REQUEST_FORM_ID } from "../ids";
import { loadSupportFormLabels } from "./labels";

const descriptor = {
  schemaVersion: 1,
  key: SUPPORT_REQUEST_FORM_ID,
  labelSetKey: "@acme/support/modules/requests/labels/request",
  layout: {
    gap: { compact: "sm", medium: "base" },
    // labels above their controls at every width
    label: { compact: { start: 1, end: 25 } },
    control: { compact: { start: 1, end: 25 } },
  },
  fields: [
    {
      key: "email",
      // @phis/ui/modules/core/form-field/email
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.email,
      label: { kind: "label", key: "email.label", fallback: "Email" },
      validation: [
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required },
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.email },
      ],
    },
  ],
} satisfies PhiFormDescriptor;

export const SUPPORT_REQUEST_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: SUPPORT_MODULE_ID,
  areas: ["app"],
  formId: SUPPORT_REQUEST_FORM_ID,
  version: 1,
  flags: 0,
  title: "Support request",
  description: "Creates a support request.",
  category: "site",
  tags: ["support"],
  descriptor,
  submitHandlerKey: "support.request.create",
  confirmHandlerKey: null,
  previewHandlerKey: null,
  defaultConfig: {},
  config: {},
  variant: "default",
  previewUpstreamPath: null,
  loadLabels: async ({ runtime }) => loadSupportFormLabels(runtime.locale.current),
});
```

All field, validation, and handler keys referenced by the Form must be declared by active Runtime
Modules. Catalog construction rejects a handler key without a phase-matching Provider of the same Module,
and resolving the active Module set rejects a field or validation key no active Module declares. The
descriptor grid and text rules are in [FORMS.md](../../FORMS.md#descriptor).

## Declare handler availability and implement the server side

`submitHandlerKey` selects behavior; it is not itself a Provider key or controller address. Declare its
availability as module metadata:

```ts
import type {
  PhiFormHandlerProviderDescriptor,
  PhiFormProviderKey,
} from "@phis/ui/forms";
import type { PhiRuntimeModuleDefinition } from "@phis/ui/types";

export const SUPPORT_REQUEST_HANDLER_KEY = "support.request.create";

export const SUPPORT_REQUEST_HANDLER_PROVIDER = {
  key: "@acme/support/modules/requests/form-handler/request-create" as PhiFormProviderKey,
  ownerModuleId: SUPPORT_MODULE_ID,
  title: "Create support request",
  phase: "submit",
  handlerKey: SUPPORT_REQUEST_HANDLER_KEY,
  category: "site",
  transport: "relay",
  method: "POST",
  endpointKey: null,
  upstreamPath: "/api/support/requests",
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
} satisfies PhiFormHandlerProviderDescriptor;

export const SUPPORT_RUNTIME_MODULE_DEFINITION = {
  // normal module metadata omitted
  moduleId: SUPPORT_MODULE_ID,
  formProviders: {
    handlers: [SUPPORT_REQUEST_HANDLER_PROVIDER],
  },
} satisfies PhiRuntimeModuleDefinition;
```

The Form definition and handler descriptor must use the same `handlerKey` and phase. The handler
Provider's namespaced `key` is catalog identity only; it is never stored in `submitHandlerKey`. Every
descriptor field is required: `endpointKey` and `upstreamPath` may be `null`, but not both, and a
`requiresCsrf` Provider needs a `csrfPath`. How the relay turns them into a target is in
[FORMS.md](../../FORMS.md#handler-providers).

Target, CSRF, and credential fields belong to `PhiFormHandlerProviderDescriptor`. Do not put them into
editable Form config or add another credential-forwarding allowlist.

Handler mode posts only `formId`, the closed phase (`submit` or `confirm`), and validated values to the
Site-local `/api/site/forms` gateway. The gateway resolves the Published Form from the active target-Area
module catalog, resolves the handler Provider on the Server, constructs the execution target from that
immutable Provider, and rejects Client-carried routing or credential overrides. A third-party feature that
needs a server counterpart ships that route in its Add-on half. Catalog metadata alone does not implement persistence. Without the
server Provider mapping and actual handler, the Form renders and validates but cannot submit successfully.

`credentialPolicy` is mandatory and closed: `none` forwards no Browser cookie, `site-session` forwards
only `phis_session`, and `auth-link` forwards only `phis_auth_link` and may be declared only by the
first-party Auth Module (`@phis/ui/modules/auth`).
No Provider, Form config, Site override, Widget config, signal, or Browser payload may name a cookie.
`none` remains a Site-scoped server request through the trusted gateway and is intended for anonymous
login, registration, password-reset, and public-contact handlers; it does not disable Site resolution,
internal-token checks, CSRF, validation, rate limiting, or abuse protection. `site-session` forwards an
existing identity, while the destination handler alone decides whether that session is mandatory and
which access policy is required.

The server handler must parse, validate, authorize, and rate-limit the values again. Client validation,
hidden fields, a trusted `formId`, and a declared handler provider never replace server enforcement.

## Contribute the Form from the Runtime Module

Add the Form to the Module's Server contribution. The contribution names no Area; each Area receives
the Forms whose `areas` name it:

```ts
// server.ts
import "server-only";
import { definePhiModuleServerContributions } from "@phis/ui/module";

export const phiModuleServerContributions = definePhiModuleServerContributions([{
  moduleId: SUPPORT_MODULE_ID,
  catalogEntry: {
    definition: SUPPORT_RUNTIME_MODULE_DEFINITION,
    widgets: SUPPORT_RUNTIME_MODULE_WIDGETS,
    layouts: [],
    forms: [SUPPORT_REQUEST_FORM],
    loadUiProvider: () => import("./forms/ui-provider")
      .then((module) => module.SupportFormUiProvider), // omit when only Core fields are used
    load: () => import("./module").then((module) => module.SUPPORT_RUNTIME_MODULE),
  },
}]);
```

The module definition declares serializable provider metadata through `formProviders`. A custom field
or validation implementation is composed by the module's lazy `loadUiProvider`; it wraps only a
demanded render subtree owned by that module with `PhiFormProviderRegistryProvider`. Merely activating
a module-owned Form does not load the module UI provider. This keeps unused Form UI out of unrelated
Area client graphs.

If the Form uses only Core field and validation keys, do not create a module UI provider. For one custom
field type, declare serializable metadata on the module and compose its executable Control lazily:

```ts
// fields/ticket-reference.ts -- server-safe metadata
export const SUPPORT_TICKET_FIELD = {
  key: "@acme/support/modules/requests/form-field/ticket-reference" as PhiFormProviderKey,
  ownerModuleId: SUPPORT_MODULE_ID,
  title: "Ticket reference",
  valueType: "string",
  presentation: "control",
} satisfies PhiFormFieldTypeProviderDescriptor;
```

```tsx
// forms/ui-provider.tsx
"use client";

import type { ReactNode } from "react";
import { PhiTextControl } from "@phis/ui/controls";
import {
  createPhiFormProviderRegistry,
  PhiFormProviderRegistryProvider,
} from "@phis/ui/forms";
import { SUPPORT_TICKET_FIELD } from "../fields/ticket-reference";

const registry = createPhiFormProviderRegistry({
  fieldTypes: [{
    ...SUPPORT_TICKET_FIELD,
    Control: ({ value, onChange, disabled, readOnly }) => (
      <PhiTextControl
        value={typeof value === "string" ? value : ""}
        disabled={disabled}
        readOnly={readOnly}
        onChange={(next) => onChange?.(next)}
      />
    ),
  }],
});

export function SupportFormUiProvider({ children }: { children: ReactNode }) {
  return (
    <PhiFormProviderRegistryProvider registry={registry}>
      {children}
    </PhiFormProviderRegistryProvider>
  );
}
```

Add `SUPPORT_TICKET_FIELD` to `moduleDefinition.formProviders.fieldTypes` and expose the wrapper through
the Area contribution's lazy `loadUiProvider`. Do not add the executable `Control` to module metadata or
import the UI provider from the server definition.

## Controls and UI providers

Form fields and Inspector fields use the presentation-level Controls directly:

```text
CMS Widget = config + runtime signals + provider resolution
Phi *Control = controlled presentation adapter
Ant Design = primitive
```

- A Form field provider renders a `Phi*Control`, never a CMS Widget.
- A field provider draws no label layout: no `<label>`, no caption above its input, no Ant Design
  `Form`/`Form.Item`, no `label` handed to a Phi Control. The Form Widget puts the field's label where the
  template says. A value of several labelled parts draws each part through `PhiFormFieldPart`
  (`components/forms/form-field-row.tsx`) and is listed in `PHI_FORM_PART_ROWS_FIELD_PROVIDER_KEYS`
  ([FORMS.md](../../FORMS.md), "A field draws no label layout of its own").
- A Control receives `value`, `onChange`, disabled/read-only state, and presentation props. It must not
  create a second persistent state model.
- A Control draws every control it has in the `size` it receives, the Form's: inputs, buttons, a
  picker's trigger, the words beside a box. It writes no size of its own, neither `small` nor a default
  ([FORMS.md](../../FORMS.md), "Size"); `form-field-size.test.tsx` renders every registered field at both
  sizes and refuses one that does not follow.
- A Control hands the `getPopupContainer` it receives to every Control of its own that opens a floating
  layer -- a list, a panel, a tooltip -- and chooses none of its own ([FORMS.md](../../FORMS.md), "Popup
  container"); the same test mounts every field with a container and refuses a layer outside it.
- A picker, a popover or a small panel that asks for values is a `small` Form of descriptor fields:
  `PhiFormControl` with `size="small"` and a descriptor in code, or the Form Widget with `controlSize:
  "small"` where it is placed. Never a label and an input side by side of its own, a `PhiLabeledControl`
  or a Control handed a `label`. A popover saving each change as it is made takes `onValuesChange` and an
  `onSubmit` that does nothing, and mounts the Form afresh each time it opens (`key`), so it starts from
  what it edits. It passes `getPopupContainer={popup.getNestedPopupContainer}` (`usePhiWidgetScaffoldPopup`),
  so a select's list opens inside the popover and a click in it counts. In a popover's width the Form is `compact` and its labels stand above the inputs; that is
  the template. The HTML editor's image popover (`components/widgets/client/html-editor-image-node.tsx`)
  is the example.
- Select-like fields use the generic options-provider ABI. Do not add field-specific option registries.
- Runtime demand collection follows each placed Form Widget into its resolved active preset descriptor;
  every `fields[].optionsProvider.providerKey` is demanded through the same Area-local data-provider host
  as a Provider referenced directly by Widget config. Merely activating the Form's owner Module does not
  eagerly load its unused Options Providers.
- A field whose options depend on another field declares it, rather than a Provider reaching for the
  form: `optionsProvider.dependencies` names the parameter, the source (`form` for live values,
  `config` for the configuration a surface without a form was built from), and the path. The resolved
  values reach the Provider as `context.dependencies` and are part of every load key, outside
  `resolveLoadKey` where a Provider cannot drop them. A `required` dependency without a value stops
  the load entirely -- the field offers nothing rather than everything -- and changing it clears what
  the dependent field holds, because that value was chosen from a list that no longer applies.
- A custom UI provider extends the immutable Core registry with `extendPhiFormProviderRegistry`; global
  registries and import-side-effect registration are forbidden.
- Direct Ant Design use belongs inside the Control implementation, not in Form descriptors.

## Initial values and record editing

Use exactly one of the normal value sources for the workflow:

- `fields[].initialValue` supplies the descriptor default;
- `formConfig.initialValues` overrides descriptor defaults for one placed inline Form;
- `source` binds an edit Form to a Table Provider resource with `recordRead: true`; and
- Core Form-controller `values` or `field` signals update an already mounted instance.

For a record editor, persist only the Provider key, resource key, parameters, and `openActionKey`. A
Table action sends a stable row identity through the Form Widget's `recordOpen` input. The Provider reads
the current record; the preset never embeds the row snapshot. Reopening another identity remounts the
Ant Design value store with that record. A record-bound Form never calls its Provider with a null identity
while mounting. Handler mode may reload only the last successfully opened identity after submit or an
explicit reload signal.

**Creating and editing are two placed Forms.** A Form with a `source` waits: it shows its skeleton from
the moment it mounts, and with an `openActionKey` it leaves that skeleton only when a row identity for
that action arrives. A new record has none, so the same Widget asked to start blank shows a skeleton for
ever -- the dialog opens, the footer works, no field ever appears, and nothing in the console says why.
Place the same `formId` twice: once with `source: null` for the new record, once record-bound for the
correction. The hidden identity field is what tells the handler which of the two it is -- empty for a new
record, carried by the read for a correction. The auth Installations Page and the News Page both state it
this way; one dialog for both was tried on News and cost an afternoon, because every visible part of the
chain was right.

## Controller and signaling boundary

Standard runtime Forms use the demand-materialized Core Form controller
`controller:@phis/ui/modules/core/controller/form:<instance-key>` ([FORMS.md](../../FORMS.md#form-controller)). It owns values, touched/dirty/valid state, submit,
confirm, reset, result, and error signals. The module does not mount a second Form controller.

Keep these three addresses distinct:

| Address | Purpose | Who creates it? |
| --- | --- | --- |
| `cms:<form-widget-id>` | Public signal surface of the placed Form Widget; external buttons target its `submit` or `reset` input. | The CMS preset. |
| `controller:@phis/ui/modules/core/controller/form:widget-<form-widget-id>` | Internal runtime state and handler execution for exactly that mounted Form. | Automatically demanded from the Form Widget; never added as a preset node. |
| `controller:<module id>/controller/<controller key>:<instance>`, for example `controller:@acme/support/modules/requests/controller/default:default` | Optional domain workflow, for example a wizard, coordinated modal, or several Forms committed together. | The owning Runtime Module, only when needed. |

A domain Controller of the third kind is mounted by the Page that needs it. Its Module declares
`controllerMountPolicy: "demand"`, and `demand` means nobody mounts it unless somebody asks: a Page
through `controllerSettings` on its resolved tree with `mountScope: "page"`, or a Widget through its
`requiredRuntimeControllers` -- a `conditionStateRequest` route is one. A Widget in a deferred Area
Overlay asks at `area` scope and the Controller comes with the Overlay's zones on first open; that is how
the login Form's Controller and the Auth Controller reach the sign-in modal. The Controller's
`allowedMountScopes` must include every scope it is asked at.

Two things about such a Controller are easy to get wrong and impossible to see. It must restrict what it
answers to its own address -- `receiver` in the listener's filter, or `signal.receiver` compared in the
body -- because every listener is handed every signal of the partition, so a Controller that names neither
hears what it sends and, talking to the same Widgets it hears from, goes round: the News Controller sent a
pressed row to its Form on the `action` channel, read it back as a fresh Table action, and delivered two
hundred signals a second until the main thread stopped. And it must match the address a Command Toolbar
sends under, which is the pressed **button** (`cms:<toolbar>:save`), not the Toolbar -- matching the
Toolbar alone drops every Save and every Cancel while the Table's actions still work, which makes the
Controller look healthy. `scripts/validate-signal-address-contracts.ts` catches the first.

Forgetting to mount it is silent too. The bus holds a signal addressed to a listener that is not there, so
a Table announcing a pressed row, a footer pressing Save, and a Form reporting success all go into the hold
and stay there. Nothing throws, nothing is logged, the Table draws its rows, and no dialog ever opens.
`scripts/validate-controller-mount-contracts.ts` reads every preset tree and refuses one that imports a
`demand` Controller's address without mounting it -- which is the cheapest place to catch it, because from
the browser the page looks finished.

The Form Widget derives its Core controller instance key from its CMS widget id. A basic handler Form
therefore needs no controller node, controller address, or controller import in its preset. Persisted
`signalRoutes` describe only communication involving the Form Widget and other CMS/runtime participants.

### Handler mode end to end

```text
Button Widget
  └── submit signal to cms:<form-widget-id>
      └── Form Widget invokes PhiFormControl.submit()
          └── Ant Design validates
              └── Form Widget sends formId + phase + values to its Core Form controller
                  └── Core Form controller POSTs /api/site/forms
                      └── Site gateway resolves Form + handler Provider and dispatches
                          └── Site or Add-on handler persists
```

The Form Widget can route `submitting`, `validationFailed`, `submitSuccess`, and `submitError` outputs to
a Button, Overlay, or domain Controller. An Overlay closes only after the correlated `submitSuccess`, not
when Save is clicked. A simple inline Form that needs no external feedback may omit those output routes.

`submitSuccess` carries `{ ok, status?, payload }` -- the handler's answer, not just the fact that there
was one. A receiver that only closes or reloads ignores it; a Controller that has to act on what came
back reads it there rather than correlating a second signal. Where the answer says the visitor should go
somewhere else, that Controller asks the Runtime Controller for the forward (`path`/`activate` with
`{ path, replace? }`); the Form itself never navigates.

The generic Form Widget may select `execution.mode = signal` for a local control Form. In that mode the
standard submit input emits the complete `formValues` payload and reset restores and emits the configured
initial values. The owning Module controller transforms those generic Form signals into domain signals.
No submit gateway is called, and the Form definition may therefore omit `submitHandlerKey`.

```ts
config: {
  formId: SUPPORT_FILTER_FORM_ID,
  formConfig: { initialValues: { status: "open" } },
  execution: { mode: "signal", phase: "submit" },
  source: null,
  signalRoutes: {
    listens: [{
      routeKey: "support-filter-submit",
      capabilityId: "submit",
      scope: "page",
      channel: "submit",
      action: "activate",
      valueType: "none",
      receiver: createPhiSignalAddress("cms", FILTER_FORM_WIDGET_ID),
    }],
    emits: [{
      routeKey: "support-filter-values",
      capabilityId: "submitValues",
      scope: "page",
      channel: "supportFilter",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
      receiver: createSupportControllerAddress(),
    }],
  },
}
```

In signal mode the domain Controller receives `{ values }` only after successful client validation. It
owns any transformation into query, Builder, or domain state. The descriptor still contains no callback
or controller address. If a workflow sends Save to a domain Controller first, that Controller may fan out
correlated submit signals to one or more Form Widgets and wait for all value or validation feedback, as
the Builder Effects workflow does.

`submitHandlerKey`, `confirmHandlerKey`, and `previewHandlerKey` select server behavior when present; they are not
controller addresses. A module adds its own controller only for a genuinely different domain lifecycle,
such as a payment state machine or server-backed wizard. The optional visual Form Builder has a separate
authoring controller and is not built.

## Labels, validation, and security

- Code-owned translated Forms use a namespaced `labelSetKey` plus a server `loadLabels` callback.
- Labels, placeholders, descriptions, and custom validation messages use
  `PhiFormTextDescriptor`. Literal-only Forms do not need a label loader.
- Client validation is declarative and provider-based. The server handler must always revalidate input.
- Honeypot, CSRF, credential forwarding, authorization, rate limiting, and secrets are server concerns
  selected by the resolved immutable handler Provider. Descriptors must not contain callbacks, secrets,
  route targets, credential policy, or arbitrary executable code.
- A browser never calls an Add-on or phis-server directly; the Site's `/api/site/forms` relay resolves
  and forwards the request ([FORMS.md](../../FORMS.md#relay)).

## Published runtime now, Draft-ready storage later

A package release acts as the Published preset baseline. A Site may store a Published override for the
same active module-owned `formId`; the preset remains the fallback. Runtime resolution never exposes a
Working Draft.

phis-server's `form_definitions` rows carry a status: Working Draft (`0`), Published (`1`), and archived
Published (`2`). Only Published rows are read; there is no Draft API. A stored override never changes the
package preset itself.

## Failure guide

| Failure | Contract boundary to inspect |
| --- | --- |
| `Form "..." is not available from the active runtime modules.` | The owner module is not active in the target Area or the Area contribution omitted the Form from `catalogEntry.forms`. |
| `Form handler is not active for this Area.` | Verify the Referer/request host boundary, the resolved Area, the persisted-Area-or-code-preset fallback, the effective `runtimeModules`, the owner Module's server capability, and the phase-matching owned handler Provider. Do not pass Area or endpoint metadata from the Browser. |
| Missing field or validation provider | The descriptor references a key absent from the active module metadata, or a custom executable registry was not loaded around the owner subtree. |
| Missing submit/confirm/preview handler | The active module set does not declare matching handler metadata for that exact phase and `handlerKey`. |
| Form renders but the visible button does nothing | The external Button and Form Widget do not share a compatible persisted signal route targeting `cms:<form-widget-id>`. |
| Dialog opens and the Form stays a skeleton | The Form is record-bound (`source` plus `openActionKey`) and no row identity for that action arrives. For a new record, place the same `formId` a second time with `source: null` instead of opening the editor on nothing. |
| A Table action, a footer command, or a Save leads to nothing at all | The domain Controller they address is not mounted: its Module mounts on `demand`, and neither the Page's `controllerSettings` nor a Widget demand asks for it. Check `allowedMountScopes` in the same breath, and run `scripts/validate-controller-mount-contracts.ts`. |
| The Table's actions work, Save and Cancel do nothing | The receiver matches the Command Toolbar's own address. A Toolbar emits as the pressed button, `cms:<toolbar>:save`, so match the subcontrol addresses too. |
| The dialog freezes on open or on Cancel, `[phi-signals] ... was delivered 200 times within a second` | A circle. Most often a Controller that restricts to no address, hearing what it sends: name `receiver` in its listener's filter or compare `signal.receiver`. |
| The Page answers 500: `Preset Overlay "..." holds the one-column Form "..." at the full dialog width (PHI_DIALOG_WIDTH)` | Every Form in the dialog's body is one column -- two of them side by side on a Split Card still are -- and the dialog keeps the default width. Hand the Form to `dialog` as `body.form`, or state the width as the size in its `config` (`size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }`, or the wider one the body needs). The package's tests catch it with `checkPhiPresetTreeContract(tree, { page, forms })` from `@phis/ui/module/page-check`, run with every Form the package ships (THIRD_PARTY_MODULES.md, "Checking a Page preset"). |
| The Page answers 500: `Preset Overlay "..." puts Layout "..." between its body and the Form "..."` | The dialog's Form stands in a Layout of the Preset's own -- one holding the Form alone, or one with a `padding` or `margin` (a `panel` creation preset has one). The body is the template and already insets the Form; a second inset leaves a Form of a one-column dialog under 377px, and its labels stack above the fields. Put the Form Widget in the body Layout itself (OVERLAYS.md, "The imperative exemption, and how narrow it is"). A Layout that groups two Forms without an inset passes. |
| The Page answers 500: ``Preset Overlay "..." states `width`; an Overlay is sized like a block`` (or ``states `size` as one length``) | An Overlay is sized by the block's pairs, `size`, `minSize` and `maxSize`, each `{ width?, height? }` (OVERLAYS.md, "Geometry"). A dialog's `width: PHI_DIALOG_WIDTH_SINGLE_COLUMN` is `size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }`; a responsive `{ compact: "calc(100vw - 32px)", medium, wide }` is `size: { width: <wide> }`, since the Modal holds every width inside the viewport; a `vw` cap is `maxSize: { width: "90vw" }`; a Drawer's `size: 377` is `size: { width: 377 }` (or `{ height }` at the top or bottom). |
| One field of a dialog stands stacked -- its labels above the inputs -- while every other field has its label beside it | The field's Control lays out its own labels instead of the template's rows: the address did, drawing a `<label>` over each part inside the control column. Draw each part through `PhiFormFieldPart` and list the field type in `PHI_FORM_PART_ROWS_FIELD_PROVIDER_KEYS`; never a `<label>`, a caption or a Control's `label` in a field provider. `node scripts/validate-form-field-rows.mjs` names the place. |
| In a small Form one field stands taller than the rows around it, or a button of a medium Form is small | The field's Control ignores the `size` it receives or writes one of its own. Hand `size` to every control it draws (`PhiFormFieldProviderProps.size`); `form-field-size.test.tsx` names the field. |
| In a Form inside a popover a select's list opens, but a click on an entry chooses nothing and the popover closes | The list is mounted at the document's end, outside the popover. Give the Form `getPopupContainer` (`usePhiWidgetScaffoldPopup().getNestedPopupContainer` in a scaffold popover); a field that still mounts outside ignores `PhiFormFieldProviderProps.getPopupContainer`, and `form-field-size.test.tsx` names it. |
| Form validates but handler mode fails | Check active Form/handler Provider resolution, immutable Provider target and credential policy, server add-on/route, authorization, and response. |
| Overlay closes before persistence succeeds | The workflow closes on the Save command instead of the correlated `submitSuccess` result. |
| Signal mode sends no values | The Form lacks an emitted `submitValues` route or the receiver/controller capability does not accept the `formValues` schema. |
| Select options are unavailable | The field's Options Provider is not declared or demanded by the active Form descriptor/module set. |
| A Form beside a Collection adds to it ("Add a picture" above a gallery), and the Collection beside it is drawn by a renderer of the Module's own | An own renderer duplicating a shipped one. A Collection of Media library Assets is drawn by the Media renderer (`PHI_MEDIA_LIBRARY_ITEM_RENDERER_KEY`), whose upload wall and "Choose from Media library" call the resource's `add` action; the Form, its handler, its route and the renderer go ([COLLECTIONS.md](../../COLLECTIONS.md#one-collection-view-for-every-source-shipped-renderers-first)). |
| A field seems to lack a capability ("the picker cannot upload", "no target Folder") | The field is one door of its domain's owning Module, not the domain. Check that Module's Widgets, Controller and Core routes before calling it missing ([AGENTS.md](../../AGENTS.md#before-you-call-something-missing)); for Media the map is [THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md#media-what-the-asset-module-already-does). |

## Checklist

- Build no field, no validation, no submit, and no wording that a Provider or Label Set already owns;
  where one is missing, agree it with the operator and add it centrally instead of beside the Form.
- Build no Form whose only job is to add to a Collection: the Collection's renderer adds through its
  Provider's action (the Media renderer's `add`, from its upload and its picker).
- Use `createPhiFormId(ownerModuleId, formKey)` and keep `descriptor.key` identical.
- Export one pure `definePhiRuntimeModuleForm(...)` definition from a Server entry and name its `areas`.
- Choose `handler` or `signal` execution explicitly; do not combine them.
- Declare every referenced field, validation, options, record, and phase-specific handler provider on
  active modules.
- Add the Form to `catalogEntry.forms`; never register it globally.
- Verify each intended Area twice: with the Area's default Module selection before any is stored, and
  with a stored selection whose `runtimeModules` are authoritative.
- Place it through the generic Form Widget with `formId`; never create a domain Form Widget alias.
- Where the Form is meant to stand in a box, configure the Widget's `card`; draw no box of your own.
- In a dialog, place the Form Widget in the dialog's body Layout itself, with no Layout of your own
  around it (OVERLAYS.md, "The imperative exemption, and how narrow it is").
- Give the Form Widget a stable CMS instance id and place visible actions as sibling Button/Command
  Toolbar Widgets with explicit routes.
- Do not mount the Core Form controller in the preset; verify that the Form Widget demand produces its
  `widget-<widget-id>` instance.
- Place a new record and a correction as two Form Widgets: `source: null` for the one, record-bound for
  the other. Never ask a record-bound Form to start blank.
- Where a domain Controller mounts on `demand`, mount it from the Page's `controllerSettings` and let its
  `allowedMountScopes` include that scope; a Controller nobody mounts swallows every signal in silence.
- Restrict a Controller's listener to its own address, and match the subcontrol address a Command Toolbar
  sends under rather than the Toolbar's own.
- For handler mode, declare the server-owned handler Provider, implement its Site or Add-on endpoint
  behind `/api/site/forms`, and revalidate/authorize all values there.
- For signal mode, route `submitValues`, validation, and result feedback to the owning domain Controller.
- Keep executable UI behind the module's lazy UI provider and use Phi Controls.
- Build every form from descriptor fields: no label, caption or `label` prop of a field Control's own in a
  field provider, a dialog, a popover or a panel; a value with labelled parts draws them through
  `PhiFormFieldPart`. A picker or a popover is a `small` Form (`size="small"`, `controlSize: "small"`).
- In a field provider, hand the `size` you receive to every control you draw; write none of your own.
  Hand `getPopupContainer` to every control that opens a floating layer; choose none of your own.
- Use the Core runtime Form controller unless the domain lifecycle is genuinely different.
- Revalidate and authorize on the server; keep secrets and arbitrary endpoints out of descriptors.
- Test descriptor parsing, catalog construction, missing-provider rejection, active-Area resolution,
  server rendering, client validation, submit/reset signaling, gateway rejection and success, and the
  package boundary.
