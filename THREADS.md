# Conversation Surfaces

This document defines the conversation surfaces in `@phis/ui` and what a Module contributes to them. It
applies to the `threads` Runtime Module, to the group and Support Modules that reuse its composer, and
to any third party that shows a conversation.

**The data model is not here.** Threads, messages, participants, the visibility predicate, message
confidentiality and attachment custody are Core's, and they are written down in
[phis-server design/THREADS.md](https://github.com/phis-dev/phis-server/blob/main/design/THREADS.md). That document is cited by section
number from elsewhere in this package; this one never restates it, because a second description of a
schema is the copy that eventually disagrees.

## 1. What this Module owns

**Conversations live in Core and are reachable without this Module.** A Site that installs nothing can
still hold threads: the rows, who may read one, and what happens when a message is written are all Core
decisions, answered at `/api/site/threads` and guarded by the Site session.

What `@phis/ui/modules/threads` owns is the **surfaces** -- how a person sees a conversation, chooses
one, and writes into it. It is thin on purpose, like the groups Module: the Module is what a Site
switches on to *show* conversations, not what makes conversations exist.

`eligibleAreas` is every Area: conversations are a Site's communication system, not a feature of the
App. Every Area with a sidebar -- App, Accounting, Admin, Editor, Builder -- gets the same Page at
`/conversations`, preset key `<area>-threads-page`, with its sidebar entry at the Area's `main` anchor.
Public has no sidebar and no Page; the Module is still eligible there for a Site that places its Widgets
itself. The Module is contributed with the common modules, so its Controller, Data Provider and
authoring travel to every Area.

## 2. Three surfaces, and why they are three

A conversations Page is a listing, a reader and a writer, each in its own slot of the base page
scaffold:

```text
inbox          a generic Table over the thread library Provider
conversation   thread-conversation, reading one thread
composer       the reply Form, placed through the generic Form Widget
```

**The inbox is not a Widget of this Module.** It is Core's Table Widget bound to a Provider this Module
offers, which makes it three replaceable things instead of one: a Site may restyle the Table, swap the
Provider behind it, or place a second listing with a different filter, and none of that touches the
reader or the writer. A bespoke inbox Widget would have made all three one decision.

The resource is `inbox` (`rowIdentityPath: "id"`), and it declares `rowActivation: true`, which is what
lets a click on the row open the conversation rather than only the control beside it
([TABLES.md](./TABLES.md)).

## 3. Who translates between them

The three surfaces speak different vocabularies and none of them may learn another's. A Table reports
`{ selectedRowIdentities }` -- a list of row keys, true of every Table on every Site and saying nothing
about conversations. The reader and the writer read `{ threadId }`, because that is what they are
about.

The Conversations Controller is the translation, and it is the only code allowed to know that a row key
in *this* listing is a conversation id. Labelling one as the other would satisfy every check on the
route and hand the receiver a payload it cannot read ([SIGNALS.md](./SIGNALS.md)).

Everything else it does is choreography no single Widget can perform: the toolbar's `+` opens the
dialog, the dialog's footer buttons submit or cancel the Form inside it, an accepted submit closes the
dialog, asks the listing to read itself again and announces the conversation that was just opened.

**It addresses nobody by Widget id.** The Page writes the Controller's routes in `controllerSettings`,
beside the routes it already writes for every Widget on it, and the Controller emits through its
declared capabilities. It held a preset id map until that was possible, which worked only while one
piece of code owned both ends.

## 4. Kinds, and whose they are

A thread's kind is fixed when it is opened, and a Site offers a kind only while one of its active
Modules declares it.

| kind | declared by |
| --- | --- |
| `direct` | this Module |
| `group`, `cross-group` | the groups Module |
| `support` | `@phis/support` |

The split is not about where the code is easiest to put. Group conversations exist because a Site runs
groups, and Support conversations because a Site runs Support -- each is a Site deciding to operate
that thing, not a Site deciding to show conversations. A Module that declared a kind it does not
operate would be offering something it cannot answer for.

## 5. Attachments

Custody follows the uploader: a person writes into their own User Space, never the Site Space. The rule
and what it does not change are Core's, in
[phis-server design/THREADS.md](https://github.com/phis-dev/phis-server/blob/main/design/THREADS.md) section 5.

What this Module declares is the need -- `mediaSpaces.user.kinds` -- and the list is its own module
because both halves of the offer read it from opposite sides of the Server/Client seam: the Module
definition declares the Space on the Server, and the reply Form's upload field is configured with the same
list. The field is a shared Provider, so the list travels as field config rather than being read from the
definition in a browser -- which would pull the Module's Providers, Forms and label sets into the bundle.

`binary` is absent, for the reason the groups Module leaves it out: distributing executables is a Site
decision, taken in the Site Space.

## 6. The composer is a Form, and it is shared

The composer is the one place a message is written and a file is hung on it. The group and Support
Modules reuse it rather than each growing their own.

It is a declared Form -- `threads/message`, placed through the one generic Form Widget -- and not a Widget
of its own. Its field descriptors: a hidden conversation, a textarea, the language it is written in (section 9),
and the shared upload field. What
it used to do for itself is somebody else's declared job now: validation is a Provider, the wording is a
label set a translator reaches, the Send button belongs to the placement, and the submit is a handler
Provider behind `/api/site/forms` rather than a `fetch` written into a client component.

Which conversation it writes into is the one thing no descriptor can say, because it is chosen while the
page is open. The Conversations Controller holds that answer and sends it in as a field value; the route
names the field (`fieldKey`, [SIGNALS.md](./SIGNALS.md)), so the Controller says what is open and the Page
says where it belongs. After a message lands the Form is emptied, which drops the conversation with it --
an emptied Form has only its initial values -- so the Controller asserts it again in the same breath.

The Form is out of sight until something is chosen, because a hidden required field cannot show a
validation message; what stands in its place is a node of its own with the opposite condition.

That is a promise to two other Modules, and it constrains this one: a change to the composer that
assumes a direct conversation breaks Support, and a Site that has this Module switched off still has a
composer wherever those Modules put one. What they reuse is now a Form id and a field vocabulary rather
than a Widget type, which is the same promise in a smaller surface.

## 7. What the Module contributes

| contribution | what it is |
| --- | --- |
| Widgets | `thread-conversation` |
| Data Provider | the customer file Table Provider (`tables/threads-customer-file`, resources `person`, `threads`) and its addresses Collection Provider (`collections/threads-customer-file-addresses`, resource `addresses`, drawn by Core's address tiles), both named in the Foundation by `constants/customer-file.ts`; the thread library Table Provider, resource `inbox`, is Core's |
| Options Provider | conversation candidates -- who this viewer may write to |
| Forms | the new-conversation Form and the reply Form, with a handler Provider each |
| Route presets | `<area>-threads-page` at `/conversations` in every sidebar Area, each with its sidebar entry; the customer file Page is the Accounting Module's (section 10) |
| Controller | the translation above, mounted on demand; its address is a Foundation name (`constants/threads-controller-address.ts`), so another Module's Page mounts it by type |
| Media Space | the User Space kinds in section 5 |
| Dashboard card | unread conversations, on the App Dashboard |

**The new-conversation Form asks for a subject, and will not open one without it.** The subject is the
name of the whole chain -- the row in the inbox Table, the heading over the messages, what a notification
is called -- so a conversation opened without one is shown under the names of whoever is in it for the
rest of its life. The person who could say what it is about in four words is the one opening it.

The column behind it stays nullable, and that is not an inconsistency: an integration relaying a mail
with an empty `Subject` header cannot be held to this, and losing the message to protect a heading would
be the wrong trade. `POST /api/site/threads` refuses an empty subject as well, because a validated field
that only the form holds to is a courtesy and this Module's Form is not the only thing that can call it.

**Foundation names, and the Module's own alias.** The listing's Provider key is a Foundation contract,
so anybody outside this Module cites that name; the Module keeps an alias so it need not spell its own
namespace back to itself. The two are the same string and look different in source, which is worth
knowing before writing a check that compares them as text.

## 8. What the Dashboard card counts

The card on the App Dashboard counts **conversations with unread messages, not unread messages**, and
its title says so.

Core marks a thread unread by comparing its last message against what this reader has read, so three
new messages in one conversation and one in each of three are the same number to it. There is no
message-level count to read. A card headed "New messages" showing that figure would be wrong in the one
direction nobody checks -- downward, quietly, whenever a conversation runs on.

It is also the first card about the viewer rather than about the installation, which is why
`PhiDashboardCardContext` carries the request's cookies: Core answers "my conversations" from the
session and refuses without one ([DASHBOARD.md](./DASHBOARD.md)).

## 9. The language a message is written in

**The writer declares it** (owner decision, 2026-11-26). Every Form that writes a message carries a
"Written in" picker beside the message, and the translate link appears only on a message in another
language than the reader's.

### Why it is asked

Nothing used to be asked: a translator detects the source language itself, and the person who does not
understand a message seemed the better filter -- they do not press on the messages they can read. That
was built (2026-09-25, `0ea53a9`) and it is replaced, because the filter it relied on is a control drawn
on every row whether anybody needs it or not. The owner's own German messages, read in German, carried
"Translate", which looks wrong, and pressed it pays DeepL to turn German into German. Without a declared
language the surface cannot tell that message from a Portuguese one; with one it can, and the control is
absent where there is nothing to translate.

The cost is small because the picker is almost never touched. It opens on the writer's own language --
`viewer.preferredLocale` where the Site offers it, otherwise the locale the page is read in -- so leaving
it alone is declaring.

### Where the picker is, and where it is not

**Only where a person sends a message**, never on a read view, a listing or a table:

- Core's Reply Form (`PHI_SHARED_FORM_IDS.threadReply`), wherever it is placed: the conversations Page,
  the customer file's "Add note" and its reply, and both halves of Support's Page.
- The threads Module's "New conversation".
- `@phis/support`'s "Ask for support" and the Supporter's "Open a ticket".

It is one field, `sourceLang` (`components/forms/thread-message-language.ts`): the Site locale select
every other language field already is -- Core's `site-locales` Options Provider over the placement's
`availableLocales` -- with no layout of its own and its label in the Form's label set. The page tree that
places the Form hands it the Site's languages and the writer's default through
`buildPhiThreadMessageFormConfig`; the registered Form knows neither. `@phis/support` spells the same two
keys for its own Forms, as `@phis/products` does, because neither is a package export.

The picker offers the Site's languages **plus one more, last and after a separator: "Other language"**
(owner decision, 2026-11-26). It is the field's `emptyOption` (FORMS.md, "The empty option"): choosing it
leaves the field with no value, the Form leaves `sourceLang` out of what it submits, Core sees no
declaration and stores `source_lang` NULL. No value stands for it anywhere -- not in the Form, not in the
relay, not on the server. "Translate" then shows for every reader, because the language is unknown, and
the detection on the first translation fills it (`LangDetected`). It is the writer's way of saying "not one
of yours": an English customer on a German-only Site picks it. The picker also opens on it where neither
the writer's language nor the page's is one the Site offers: `buildPhiThreadMessageFormConfig` then gives
the field no initial value at all.

Core's Site routes take it as an optional `sourceLang` and store it as it resolves, without
`LangDetected`; a key the platform does not know is a 400 ([phis-server design/THREADS.md §14](https://github.com/phis-dev/phis-server/blob/main/design/THREADS.md)).

### The one place a language is stored

`thread_messages.source_lang`. Three things write it: the writer through the picker, an integration
through the threads capability -- an Add-on delivering messages usually knows the language for nothing,
from a mail header or the page a form was submitted from -- and, where neither declared one, a
translation. It is also the only kind of value a *filter* can use: routing Portuguese enquiries to the
people who speak Portuguese needs a stored column, because nothing that comes into being while somebody
reads can appear in a `WHERE` clause.

**The ad-hoc translation fills what nobody declared.** A provider reports the language it recognised, and
a message that declared none keeps that value with the flag `LangDetected` (32) beside it -- because the
recognition is free with a translation somebody paid for. The flag is what keeps the column readable:
without it, a declaration and a guess about five characters would look the same to whatever routes on
them. A declaration is never overwritten.

### When the link is offered

`offersPhiMessageTranslation` (`widgets/thread-conversation/message-language.ts`): there is a target --
the reader's language, offered by this installation -- a body, no `Confidential` flag, and the message's
`sourceLang` is not already the reader's language. "The same" is the language and the script, never the
region: `de` reads as `de-AT`, `pt` as `pt-BR`, `en-US` as `en-GB`, while `zh-Hans` and `zh-Hant` differ.
That is the capability table's own distinction, and Core's translate route asks the same question and
answers with the original instead of calling a provider, so a caller that asks anyway is not billed. A
message whose language nobody knows -- written before the picker, or delivered without one -- still
offers the link; the provider finds out.

### The ad-hoc translation

**The original always remains.** A translation is a *view* of a message, never a version of it. Nothing
is persisted: not the text, not a record that it was shown.

- **The thread shows originals.** Translating is never automatic and never a consequence of two
  languages differing.
- **One message, one control, one round trip.** Not a thread at a time. A mixed thread translated in one
  batch asks the provider for German into German for every message that is already German. A declared
  language now lets the surface skip those, but only for messages that declared one; the press per
  message is still what keeps the bill to what somebody wanted to read.

  Two measurements against the DeepL Free API sharpen this and correct one thing it would have been easy
  to assume. Billing is by **source** text, and a German sentence asked for German is charged in full
  like any other, so the waste is real. But the text comes back **byte-identical**, twice measured, with
  and without an explicit source language -- so a batch would not have corrupted originals at DeepL, and
  this section does not claim it would. What has no such assurance is a Provider behind the `add-on`
  mode, which may be a model that rewrites; the risk is a Provider's, not a fact about translation.

  The deciding reason is the second measurement: texts in one batch **share no context with each other**,
  so the coherence a batch seemed to offer does not exist. Batching would have cost money for the messages
  nobody needed translated and bought nothing for the one somebody did.
- **The inbox is not translated.** A thread list is many short subjects in mixed languages with nobody
  pressing per row, so it is the one place where the batch problem above has no human to solve it --
  and short text is what detection is least reliable on. If it ever happens, it happens for a listing
  whose rows come from integrations, whose languages are therefore stored and can be skipped.
- **Nothing around the message travels with it.** Sending the neighbouring messages as `context` was
  built and taken out again, and the reason is worth keeping because the argument for it was convincing
  and beside the point. `context` is request-wide and, measured, not billed -- so it looked free. What is
  free is the *bill*. What nobody has measured is what a provider does with a context that is long and in
  a third language, which is what the message before this one often is: a thread with a German question, a
  Portuguese answer and an English note is the ordinary case here, not the exception. DeepL documents
  context as text that influences a translation without being translated, and says nothing about a context
  in another language; an Add-on Provider may be a model, where the question is wide open.

  The field stays in the Provider contract. What would bring it back is a measurement, not an argument.
- **Core decides and calls**, because the message body lives there and `Confidential` means it may not
  leave Core -- a Site fetching the body and posting it onwards would have moved it out already, and the
  rule would be circumvented rather than kept.
- **The target is the reader's own language, and there is no picker.** `viewer.preferredLocale` -- what
  this account set as its language in its own settings -- and the locale the surface is rendered in only
  where nobody has set one, because then there is no "own" language to take. The control appears when that
  language is in the offered list and is absent otherwise, never disabled.

  The reason there is no choice at the message is the bill. Every press is a translation charged by the
  length of the text sent, whether anybody reads the answer or not, and a dropdown on every row invites
  exactly the behaviour that costs the most: trying a second and a third language on the same paragraph to
  see which one reads better. One language per person, set once, is the same control with nothing to try
  out -- and somebody who wants another one changes their own setting, which is one deliberate act instead
  of an idle one in every row.
- **It toggles back.** "Show the original" is the same control, not a second feature.
- **It is marked as machine-made**, and says which language it came out of where the provider reported
  one. Unmarked, it reads as what the person wrote, and a machine translation carries a tone nobody
  chose.
- **`Edited` is never set.** That flag means a person changed the message. A translation changes
  nothing.
- **A reply quotes the original**, as do search, notification bodies and export -- because the original
  is the only thing that exists.

**The cache is memory, and the Area ends it.** A translation may be kept for as long as the surface is
mounted, so pressing twice does not ask twice. An Area change replaces the Area's Layout segment and
unmounts everything under it, so client memory ends with it on its own -- that holds whether the crossing
is a document request or, as it is now, an ordinary client navigation. `sessionStorage` would survive the
boundary and would then need the clearing that memory gets for nothing.

### What the Core half needs

In order:

1. ~~**A provider-neutral translation unit.**~~ Done. `translation.mode` is
   `deepl | cdn+deepl | add-on | none`, and the unit that answers it lives apart from the label
   machinery -- no translation context, no persisted cache key, no marker accounting. Those belong to UI
   copy, and message bodies must never enter that pipeline ([TRANSLATIONS.md](./TRANSLATIONS.md)).
   `add-on` hands the work to a Provider implementing the `translation` service kind, which the operator
   selects; DeepL is therefore the default and not a dependency.
2. ~~**The `add-on` call itself.**~~ Done. The selected Provider is resolved through the service-provider
   registry and instantiated once, keyed by the selection and the manifest digest, so an upgraded Add-on
   and a changed selection are both a different adapter rather than a stale one. Nothing selectable is
   `unconfigured`; a Provider that threw is `failed`. No Add-on implements the kind yet, so the path is
   built and typechecked and has never run.
3. ~~**A capability answer.**~~ Done, and **not** in `serverCapabilities`, which this item used to name.
   That snapshot reports one verdict per capability *provider*, and Core's entry is unconditionally
   available because Core is the server that answers it; translation is configuration rather than
   interface -- the same build translates or does not, depending on what an operator saved. Folding it in
   would have meant either a Core entry turning `misconfigured`, switching off every unrelated first-party
   Module with it, or a capability id whose presence means nothing. It is `GET /api/site/translation`,
   answering `{ available, targetLocales }` for this Site and saying nothing about the mode, the Provider
   or a key.
4. ~~**The offered target list.**~~ Done, as the intersection above. For the DeepL modes it comes from the
   platform's own locale capability table, which already carries each locale's DeepL target code and is
   therefore this platform's statement of what DeepL can produce -- no API call, and no outage in one that
   could hide a control that works. A Provider answers through `probeCapabilities`, asked once for a
   selection rather than per translation, because a list fetched at the moment of use decides whether a
   control may be drawn after it has been drawn.
5. ~~**The route.**~~ Done: `POST /api/site/threads/<threadId>/messages/<messageId>/translate` with the
   target locale in the body. It asks in this order -- can this installation translate into that locale,
   may this viewer read the message, is it `Confidential`, is it already written in that language (then
   the original is the answer and no provider is called) -- then calls, answers, and stores nothing but a
   recognised language where none was declared. It passes the message's `source_lang` where one is known
   and `null` otherwise, and answers with the language the provider detected where it reported one.
   `POST` for a call that stores nothing, because it spends money and reaches a third party: a `GET`
   invites a prefetch, a retry and a cache to translate on somebody's behalf.

The body sent is `body_markdown ?? body_text`. Markdown passes through as text and the control codes
survive, so the richer body is the one to send, and the answer is rendered the way the original is.

## 10. The customer file

Staff's file on one member of the Site is phis-server's `GET /api/site/members/{userId}/file`, for the
holders of the Site access `accounting` or `support`: the person as the staff road of `users:v1` lets the
actor read them (support without addresses), their file -- the thread kind `File`, opened on first asking,
every message in it Internal -- and the threads the actor sees that the person takes part in. Core writes
every read to the Site's access log. The person carries their customer number on the Site
(`person.customerNumber`, given once from the Site's customer number series, empty where none was given), shown as a column of
the person Table; the member picker (`GET /api/site/members`) also finds a member by it.

**Where.** `/customer-file` in the Internal Area (`intra-customer-file-page`, until 0.12 in Accounting), a Page of the
Internal base Module beside the product directory, for the holders of `accounting` (Maintainer, Accountant;
an Admin through the Site-superuser rule): its entry states that access and the Page tells anybody else
the Area admits that it is not theirs, reading nothing for them. Core answers the same route to `support`
without addresses; a Supporter's file is the Support Module's own Page over that route, not this one.

**Who answers what.** The Page binds this Module's Table and Collection Providers and Controller by their Foundation
names (`PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS`, `PHI_CUSTOMER_FILE_RESOURCE_KEYS` in
`constants/customer-file.ts`; `PHI_THREADS_CONTROLLER_TYPE` in `constants/threads-controller-address.ts`),
importing nothing of this Module, so the conversations Module has to be active in the Area the Page stands
in -- the Accounting default. Any Module's preset binds the Provider the same way, by the key, in an Area
where this Module is active: a package imports the names from `@phis/ui/constants`, as it imports
`PHI_THREAD_LIBRARY_DATA_PROVIDER_KEYS` -- the Support Module's own file in the App, where Core answers a
Supporter without addresses.

**What it is made of.** Nothing of its own but two Providers. The Page is the conversations Page's surfaces
with a choice in front of them and the member's file between them:

```text
member         a `select-box` first on the Page, alone in a horizontal Flex and labelled in
               front ("Member"): Core's member picker (`site-members`, searched on the server:
               name, e-mail, telephone digits), clearable and so starting empty, about half
               the row wide (`size` in pixels) -- the input of everything below it
person         a Table on resource `person`, filtered by the member (`userId`);
               its footer the member ID (summary field `userId`)
addresses      a Collection View on the addresses Collection, drawn by Core's address tiles
               (`PHI_SITE_ADDRESS_ITEM_RENDERER_KEY`, COLLECTIONS.md), read-only: the resource
               declares no action
file           a conversation reader on the member's file, headed File, its Reply "Add note",
               opening a note dialog of its own (Core's Reply Form; every file message is internal)
conversations  a Table on resource `threads`: the conversations the person is in that the reader
               may see, the file not among them
conversation, Reply dialog   as on the conversations Page, the Reply offering the internal note
entitlements   Admin and Accountant only: a Table on the Accounting Module's own Provider
               (`tables/intra-entitlements`, resource `entitlements`) -- see below
```

**Entitlements.** For the Site roles Admin and Accountant (`PHI_ACCOUNTING_ENTITLEMENTS_ACCESS`, Core's
`billing` guard; never a Maintainer, whose file has no such Table and no dialog) the Page ends with the
member's entitlements from `GET /api/site/accounting/entitlements?userId=`: every entry of every source,
newest first and paged by cursor, with its standing, until when it counts, its subscription and how far
each product it delivers is delivered. The Controller hands it the member as `{ userId }` filters, as to
the other Tables; with nobody chosen the Provider asks nothing. Its row action "Set delivery" opens the
Internal Module's delivery Form (`forms/intra/entitlement-delivery`) in a `nodes.dialog` dialog on the
entry's `delivery` record, relayed to `POST /api/site/accounting/entitlements/{entryId}/delivery`: the product
(one the entry delivers, offered by `options/intra-entitlement-products` from the entry the Table read),
its state, a link to a Page of the App (the `link-target` field, which starts empty and is sent only where
somebody sets it -- absent keeps Core's link, `null` removes it) and the link's words. The field offers an
address elsewhere too, which Core refuses; it has no setting that offers Pages only.

The member select's `change` (the user id as text, `""` for nobody) is routed to the Conversations
Controller's `memberChange` input (`member/change`, `string`), and the Controller translates it for
everything below, once per member chosen: to the person and the conversations Tables as filters,
`{ userId }` on its `memberFiltersChange` output to their `filters/change` (the Provider reads
`query.filters.userId`), as the Groups Controller hands a chosen group to the membership Table -- a select
answers a value and a Table takes filters, and no route converts one into the other. It hands the member on
to the addresses as binding params, `{ params: { userId } }` on its `memberParamsChange` output to the View's
`bindingParamsChange` (`PHI_CUSTOMER_FILE_MEMBER_PARAM`; COLLECTIONS.md, "Filtered by another Widget's
choice"), once per member chosen, and the Collection Provider reads `params.userId`; for the reader's own
file it answers no addresses with the Page's own-file sentence as the tiles' empty sentence
(`meta.emptyDescription`). The Controller reads the file's id from
the same request the Tables make for the choice (`readPhiCustomerFileThreadId`,
`threads/services/customer-file-read.ts`, which joins it rather than asking again) and hands it to the file
panel as `fileThreadChange`, `{ threadId: null }` for nobody and for the reader's own file. The
conversations Table's selection reaches the Controller, which makes it a thread for the conversation reader
exactly as on the conversations Page. Each reader's Reply reaches its own dialog and Form and the
Controller too, so a message that lands is read again where it was written (the conversation reader says
what a placement makes of it: `title` in place of the subject Core leaves empty on a file, `replyLabel` for
its Reply, `emptyDescription` while nothing is chosen): a note reloads the file panel
(`fileThreadReload`), a reply the conversation and the listing. Core answers the file's id beside the list
rather than in it; a row of the file the list carries is left out.

Every reader of a choice reads through the Provider's client, and the client answers the reads of one route
in flight with one request: the person, the addresses Collection and the Controller opening the file ask
for the first page, as the conversations Table does on a choice, so one choice is one request to
`GET /api/site/members/{userId}/file` and one entry in the access log, plus the file panel's own read of
the file (`GET /api/site/threads/{id}`). It is no cache -- once the request settles nothing is kept, and a
reload, another page of conversations or the next choice asks again; a reader that aborts its read leaves
the request to the others, which is aborted only when every one of them has. Nothing is read before a
member is chosen.

**Documents, not yet.** A collector of every attachment of the member's file and conversations as Media
tiles is wanted. Core has no answer for it: attachments are listed only inside a thread's own read, one
thread at a time, and the Media library lists one Space, never the files of a person's threads. It waits
for a Core read of its own (a proposal, not built); the Page does not read thread by thread for it.

## 11. Open

- **Virtualisation.** A conversation read upwards rather than a page at a time is the case
  [TODOS.md](./TODOS.md) names for it. Even there the first answer is loading on scroll by cursor;
  virtualisation only pays once thousands of rows stay mounted, and this surface has to make that case
  with its own numbers.
- **The row is not reachable by keyboard.** Clicking a row opens the conversation; the selection column
  is the keyboard path and is unchanged, so nothing was lost -- but the mouse has a way the keyboard
  does not, and making table rows focusable is its own piece of work.
- **Rate limiting the translation control.** A button that calls a paid third party once per press, per
  person, per message. Nobody has seen a bill yet.
- **Whether this Module becomes its own package**, on the terms [TODOS.md](./TODOS.md) states for the
  groups Module.
