# Country activation — which countries exist, and who may switch one on

> Status: **DECIDED AND BUILT 2026-09-13 — CA1–CA9 all shipped** (`9c0fc48`, `7aebbe9`, `e9ae0a4`, and the CA9 commit).
> Builds on the presence ladder (`presence_ladder.md`).
> Scope: SBG. Governs how a country enters the network, how a company of ours is recorded there, and the
> evidence that stands behind every level above Matched.

## 1. Why

The presence ladder made a country's standing a record with a name on it. Three things around it are still
missing, and each one is a way for "we operate in X" to be untrue:

- **Any two letters are a country.** An operator can set `ZM` to matched with a note; nothing checks it against
  a real list, and nothing checks that the network can even price in its currency.
- **Our companies exist only in code.** Kenya and Ethiopia are seeds. The console cannot create a company, and
  the record it would create holds a name, a country, a currency, pricing and tax rules, insurance — and one
  free-text `taxRegistration` string. No legal form, no address, no representatives, no documents.
- **One person can raise a country.** Raising a level unlocks capabilities that decide whose promise goods move
  under and, at Established, whose money moves. That is not a one-person decision.

## 2. The decisions (user, 2026-09-13)

1. **Development keeps several countries**, seeded, so cross-border trade by truck or any vehicle can be
   exercised end to end.
2. **Production activates from a list.** Every country is in a catalogue; registering one selects it and
   activates it (available → matched). A code not in the catalogue cannot be recorded.
3. **A Matched country holds none of our company data.** Nothing of ours is incorporated there, so there is
   nothing of ours to record. Company data belongs to the step that creates a company.
4. **Company data is entered from the super-admin side, upon activation** of a company: address,
   representatives, legal structure, registration documents, tax registration numbers, and the rest of §5.
5. **Two people switch a country on.** One proposes, a different named person approves. The proposer can never
   approve their own proposal.
6. **Documents are fingerprinted** (sha256), exactly as dispute reports are: immutable, versioned, and the
   fingerprint is what a later reader verifies against.
7. **All of the further suggestions are kept** (§6–§9).

## 3. The country catalogue

One entry per ISO-3166 country, shipped as data and read by everybody:

- name, alpha-2 code
- currency (and whether an FX rate exists for it)
- dialling code, languages, address format
- driving side
- identity documents accepted for vetting

A country moves **available → (coming) → matched → partnered → established** (the ladder), and the catalogue is the
only place a new code can come from. Coming (2026-10-25) takes sign-ups ahead of the day it opens and prices
nothing, so it needs no rate yet; opening it does (`presence_ladder.md` §2). **No country may be switched on without its currency mapped and a rate on the
rate book** — we already refuse an unmapped currency at the quote (P4); this moves that refusal to the start,
where a person is deciding, instead of the first price.

## 4. Two people switch it on

A change that RAISES a country — a level up, or a capability lifted above its level — is a **proposal**:

- proposed by a named person, with the reason;
- approved by a **different** named person, or declined with a reason;
- it expires if nobody decides, and expiry is recorded, never silent;
- until approved, nothing behaves differently.

Proposed, not decided: **lowering** takes one person, recorded. Refusing money is the safe direction, and an
emergency (a lapsed licence, a regulator's letter) must not wait for a second signature.

**2026-12-31 — step by step.** The console takes a country from nothing to open in seven steps (`tower/countrySteps.ts`, `screens/OpenCountrySteps.tsx`; the owner: “opening a country is next”): how we work there, sign-ups, its law, the company, its zones and prices, testers, everybody. They stand where the form “Switch a country on” was, and a notice that a country waits opens them at what waits. Nothing of them is kept on the computer: where the work stands is worked out from what the server has, so a colleague goes on with it. Three rules came with them. (a) A country is not kept to its testers while nobody is on its test list: the server refuses it when it is asked for and when it is approved (`requireTesters`). (b) A proposal says who wrote the terms it publishes, and whether that is the reader (`publishes.writtenBy`, `publishes.mine`): with two of us, the writer has to be the one who asks, and is told so before. (c) Of several draft partners in one country, the one that is ready is switched on, never simply the first on record.

## 5. The company record — entered on activation

What a company of ours must carry before it may stand at Established:

- legal name, trading name, **legal form**, registration number and date
- **registered address** and operating address
- **representatives**: name, role, signing authority (alone / jointly / not at all)
- **beneficial owners**
- **tax registrations**: VAT, corporate income tax, withholding — one per kind, not one free-text field
- **named bank accounts** for payouts (the missing half of "owed, not paid")
- **licences**: courier or postal licence, transport operator licence, customs broker status — each with an
  expiry
- **insurance policies** — each with an expiry
- **registration documents** — §7

**Established stays derived, never typed** — and it now derives from more than a company existing: the record
must be complete, every required document verified by a second person, and the switch-on approved by two.

## 6. Expiring documents lower capabilities by themselves

A licence or policy has an expiry date. Ahead of it, the company's administrators are told. When it lapses,
the capability it supports drops automatically — transport licence → no dispatch under our promise, claims
insurance → cover zero — and the drop is recorded with the document that caused it. Nothing stays quietly on.

## 7. Documents

- Uploaded in the console; stored immutably; **sha256 fingerprint** kept with the record.
- A replacement is a new version; the old one is kept, never overwritten.
- Each document is **verified by a person other than the uploader** — the same two-person rule.

## 8. Partners, obligations, and crossing borders

- **Partner companies** get the same record shape: at Partnered a local carrier is the contracting party, so it
  must be as well known to us as our own company would be.
- **Local obligations** per country, as checklist items on activation: e-invoicing (e.g. Kenya's eTIMS), and
  registration with the data-protection regulator.
- **Cross-border rules between two countries** — the truck trade depends on them:
  - border crossings and their opening hours;
  - transit permits and regional vehicle insurance (e.g. COMESA Yellow Card);
  - vehicle size limits;
  - **cabotage**: a foreign truck often may not carry a load inside another country. Dispatch must never offer a
    domestic leg to a vehicle the law does not allow to carry it.
  These sit beside the crowd-sourced road constraints, and follow the same rule: absence of a rule is not
  permission.

## 8a. National rules: a register, and three states (2026-11-30)

The owner: “all additional regulations that are country specific should not interfere with the rest of the code that
is general … When regulations change we should be able to ‘On Hold’ the regulation via the country staff console.”

- **The register** (`backend/src/foundation/national-rules/`): each rule one country’s law asks for is named in
  `national-rules.ts` (id, country, authority, law, the states it can be in, its numbers). The code that follows a
  rule asks `ruleState(id)` / `ruleAsked(id)` / `ruleNumber(id, key)` at one point; the general flow never names a
  regulation. With no service (a rule’s own unit test) every rule is enforced with its numbers as written.
- **Three states**: `enforced` (asked, refused without), `warn` (asked, nothing refused), `hold` (not asked).
  A rule says which it can be in; `can: []` = changed in a release, never held (a tax rate).
- **Setting aside** (`national-rule.service.ts`, `sbg/national-rules/:country/:rule/…`, administration of that
  country): one person at once with a reason, a source and a review day ≤ 30 days on; a second, different person
  confirms within 3 days or it is enforced again by itself; it ends the day after its review day unless set again;
  one person enforces again at once. Every act is in the changes and emailed to the country’s administrators.
- **Marks**: a load accepted while its codes’ rule was not enforced keeps `ruleMarks`, printed in box 13 of its note.
- **Numbers** a regulator changes (days a code lasts, minutes of silence) are settings of the rule, within bounds.
- **In the register today**: `bg-utn`, `ro-uit` (warn, hold), `ro-gps-watch`, `ke-etims` (hold: invoices wait,
  nothing is lost), `ke-border-manifest`, `et-border-manifest` (warn, hold: the Moyale manifest, by the country the
  load leaves), `ke-scale-stamp`, `ke-trailer-plate`, `nl-trailer-plate` (hold), and never held: `nl-fee-vat`,
  `nl-trailer-licence`, `ug-trailer-licence` (road safety).
- **Numbers of `ro-uit`** now include `weightKg` (500) and `valueRon` (10,000): refusals, box 13, the manifest’s
  flags and the apps’ words (`{kg}`, `{ron}`) all read them. The flags keep the names `over_500kg`, `over_ron_10000`.
- **A review day is announced** three days ahead by email (`REVIEW_NOTICE_DAYS`), once per hold.
- **`GET sbg/national-rules/asked` is public**: every app’s form and card reads it by itself
  (`frontend/src/shared/fiscalAsked.ts`, at most once in five minutes; offline, the law as written in the words).
- **A load’s marks** come from `load-rule-marks.ts`: each rule that asks something of a load adds its own there.
- **A new national rule**: one entry in `NATIONAL_RULES`, the ask at one point in the rule’s own file, its name in
  `mail.national-rule-news.rule.<id>` (five languages) and `tower.rules.name.<id>` / `tower.rules.asks.<id>`.
- **A screen never keeps a list of countries**: `GET sbg/national-rules/asked` says which codes a load is asked now.
- **Also in it** (2026-11-30, third part): `ke-buyer-tax-number` (warn: the shape is not checked; hold: not asked,
  not on invoices, what was given is kept). `GET sbg/national-rules` is read by any member of staff (the overview’s
  line “… not enforced now”); changing a rule stays administration’s.
- **Not in it, on purpose**: the obligations that block switching a country on (lowered by presence); the
  Kenya–Ethiopia border trade list (nothing reads it yet: it goes in with border traders, L41); air release (a
  general flow with each country’s agencies as data, and Kenya’s weekday hours are office hours, not a rule).

## 8b. How senders pay, country by country (2026-12-26)

The owner: "Mollie would only work for a number of countries … this requires a country by country solution. If it's not
planned carefully we will lose oversight and margin on PSP's." So a country's way to pay is a decision with a figure,
taken on a card, and never a provider added because it was at hand.

- **Three steps, in this order.** (1) *The carrier's own number or code*: where we only match, the sender pays the
  carrier straight; no contract, no key, no fee of ours, no licence for holding money. (2) *The carrier's own account
  with a provider that tells our server* when money came, so nobody types "paid". (3) *A provider that collects for
  us or splits*: only where a company of ours sells the parcel, or where the volume pays for it.
- **The limit is 3% of a usual parcel** (each country's staff may set another). A way over it, or one whose fee nobody
  publishes, is chosen only with a written reason of at least ten letters. The sum is made on the country's own
  average parcel once enough were sold; before that, on an example.
- **At most two providers per region**, so that one contract and one connection serve several countries.
- **The lawyer first**, where the card says so (`lawyerFirst`; Russia today, L109). Choosing a way is refused, and so
  is proposing or approving a higher standing of the country, until somebody wrote down that it may go ahead, with
  the lawyer's words. The law of our own seat decides that, not the size of the market.
- **Where it lives.** Research: `05_engineering/payments/countries/<CC>.json` (ten questions, sources, the day) and
  `progress.json` (the eight steps per country, the next countries, what waits for the owner). `node
  05_engineering/payments/build.cjs` writes the page `financial-progress.html` and the server's
  `country-payment.facts.ts` from them; neither is edited by hand. What staff correct or choose in the console
  (*Money › Payments per country*) is kept by the server beside the facts and never overwrites them.
- **A new country**: write its json, add it to `progress.json`, build, add the lawyer's question to `04_platform/backend/assets/legal/questions.json` (it is then in the console, *Setup › Legal*).

## 9. Winding a country down

Lowering or closing a country needs an answer before anyone presses it — shown as the cost of the change, as the
presence screen already does:

- parcels on shelves there, and whose promise they were taken in under;
- open and claimed freight;
- money owed to shops, hubs, fleets and couriers there;
- stores and fleets registered there, and what they are told.

## 10. TODO — in the order it should be built

- **CA1. ~~The country catalogue~~ DONE (`9c0fc48`).** 243 countries as data (`foundation/countries`): currency,
  dialling code, driving side, languages, postal codes, identity documents. A standing is refused for a code not in
  it; switching a country on is refused until the rate book has its currency; a purchased stop refuses to price
  without that rate ("refuse until mapped" now means "until the rate book can convert it"). Development seeds TZ, UG,
  RW and DE; `GLOS_ENV=production` seeds nothing. The console picks a country from the list, never types it.
- **CA2. ~~Two people switch it on~~ DONE (`9c0fc48`).** A change that gives a country anything is a proposal; a
  different named person approves (case and spacing do not make a second person); one waiting change per country;
  expiry after 7 days, kept; a decline needs a reason. A lowering is applied at once by one person, recorded.
  Console: *Waiting for a second person* on *Where we operate*; the approver is named on the map.
- **CA3. ~~The company record~~ DONE (`7aebbe9`).** A company of ours or a partner is created from the console as a
  DRAFT that no money path finds (`forJurisdiction` and `canTransact` see active companies only). The record holds
  §5. Readiness is the server's checklist; Established/Partnered can only be proposed and approved once the company
  is ready, and the approval switches it on. Sister seeds are development-only.
- **CA4. ~~Documents~~ DONE (`7aebbe9`).** PDF/PNG/JPEG checked by signature, sha256 fingerprint kept (the field is
  `fingerprint`, never `hash`), versions never overwritten, verified only by somebody other than the uploader, the
  stored bytes re-checked against the fingerprint at verification. The upload route alone takes a 12 MB body.
- **CA5. ~~Expiry watch~~ DONE (`7aebbe9`).** A licence or policy records what it supports (defaults by kind: courier
  → charge customers, money handling → float and cash, goods in transit → claims). The day after it lapses that
  capability is off in its country and the standing names the paper (`lapses`). The Companies screen lists what
  lapses in the next 60 days. Push reminders to company administrators are NOT built — they have no inbox yet.
- **CA6. ~~Cross-border rules~~ DONE (`e9ae0a4`).** Rules per direction with crossings and hours, permits, regional
  insurance, a weight limit, and cabotage. No rule means no permission. Freight records the country at each end where
  it is known; dispatch asks at offer, claim, proposal and acceptance; the board marks it; a cross-border offer tells
  the driver where to cross and what to carry — or that nobody has recorded the crossing. Console: *Borders*. A
  vehicle's country is its fleet's, else the courier's own. Length/height limits are recorded but not enforced
  (vehicles carry no dimensions yet).
- **CA7. ~~Partner companies~~ DONE (`7aebbe9`).** The same record and readiness (no bank account required); never a
  party to our books; Partnered requires one.
- **CA8. ~~Local obligations~~ DONE (`7aebbe9`).** The catalogue carries each country's obligations (e-invoicing and
  data-protection registration for KE, TZ, UG, RW, ZM, ET, DE, GB; data protection everywhere else); readiness
  requires each with its paper.
- **CA9. ~~Wind-down~~ DONE.** `GET presence/:jurisdiction/impact` — parcels on shelves and whose promise, parcels on
  their way in, open and claimed freight, what our companies still owe suppliers there, who is registered there. The
  country editor shows it the moment a lowering is chosen, before anything is pressed.

## 11. Open

- **Who is the super admin?** Built on the operator role, with the two-person rule enforced by NAME. The operator
  key is still shared, so two names are two people only as far as people are honest — per-person operator accounts
  are what make it real, and remain a slice of their own.
- **Lowering by one person** was built as proposed (§4); say if it should need two as well.
- **Where documents live in production.** Development keeps the bytes in the persistent store beside the metadata.
- **Reminders ahead of a lapse** reach the console only; company administrators have no inbox to send them to.
- ~~**Telling participants** in a wound-down country~~ — built 2026-10-14 (`CountryNoticeService`): a change that takes
  something away tells every shop, hub, store, fleet and driver registered there what stops and what does not, in
  their app's inbox and by email where they gave an address. A change that only adds tells nobody here.

## 12. Related

- `presence_ladder.md` — the ladder this activates.
- `04_platform/backend/src/foundation/entity/` — the company record today.
- `backend/src/modules/pudo/conversation.service.ts` — the fingerprinting pattern documents reuse.
