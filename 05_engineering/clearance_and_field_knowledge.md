# Clearance — the commercial layer, and the knowledge that crosses a border

> Status (2026-12-11): **BUILT.** PRE, CL1–CL7, the directory and the bonded run shipped between 2026-09-16 and
> 2026-10-30. The sections below keep the reasoning as it was agreed and what each slice taught; where a later
> decision replaced one, a dated note says so beside it. What comes next for the clearing agent is the plan of
> 2026-12-10, "The clearing agent: from a name on a load to a professional role" (a Claude Doc; parts 0–8).
> 2026-12-11: part 0 (finder, the standing grant narrowed to clearance papers, sections when appointed) and part 1 (one
> Clearing desk, read off the files; a notice on every hand-off of an import, and to a parcel clearer) are built.
> 2026-12-11: part 2 is built — an agent is appointed only under the trader's signed authorisation (`ClearingMandate`:
> direct or indirect representation, countries, last valid day, signed by an owner as the company record entitles, or on
> the owner's declaration where it names nobody); the agent accepts it on its desk; either side ends it, and files under
> way keep the authorisation they were appointed under. Fingerprinted; checked at `mandate-check/:fingerprint`. Lawyer: L84.
> 2026-12-11: part 3 is built — where a country licenses its clearing agents (KE, UG, TZ, ET; NL asks a customs
> representative's EORI number) the agent records the number and last day (`ClearingLicence`, `clearing-licence.service.ts`),
> two different members of staff check it against the authority's own list, and only then may a NEW import, export or
> road-route clearance name it there (`assertMayClear`, before anything is written). Each country is a rule in the national
> register (`<cc>-clearing-licence`, `nl-customs-representative`), so warn only or on hold lets it through. A licence past
> its last day stops on that day; a suspension recorded by staff stops it at once; files under way carry on. Where enforced,
> an unchecked agent is off the public finder and directory, and in the apps marked "not checked"; the public sentence says
> what was checked, against which list and when, never by whom. No BG or RO rule until L87 is answered. Lawyer: L85, L87.
> 2026-12-11, part 3's weaknesses: a renewal is kept BESIDE a running checked licence (`renewal`, its own two checks) and
> takes its place on the second, so renewing in time never stops an agent; `ClearingExpirySweeper` warns 30 and 7 days
> before a licence's or an authorisation's last day, once each (`warned`), and once when a licence has run out. Under warn
> only, `assertMayClear` returns what was let through (`LicenceWaived`) and the file keeps it (`agentLicenceWaived`,
> `agent.licenceWaived`, `clearer.licenceWaived`), shown on the import, export and road route. Notices open
> `?go=licences` / `?go=authorisations`, the panel itself.
> 2026-12-11: part 4 is built — the clearance step by step (`clearance-steps.ts`, pure, shared). On an import the appointed
> agent records declared (with the entry number), assessed, duty paid and out of the port (`steps`), the release staying
> `recordRelease` (a split chain waits on it; by air, `air.customs` unless landed elsewhere). On an export the export entry
> on the papers list IS the declaration, the agent records assessed, duty paid and released (`EXPORT_STEPS`), and the
> loading on board is the exporter's word (`who: 'trader'`). Customs' holds are shown apart as customs' doing, and exports
> now have them too (record, answer beside, end; `CustomsHolds.tsx` for both). A step recorded wrongly is withdrawn with a
> reason and kept; a release stands. No order is forced (bonded boxes leave before release). Every step rings the trader;
> the desk asks to declare (import) and waits on the release (both); box 13 of the road leg's note prints the furthest
> step or the open hold. Nothing is timed, scored or computed; staff record none.
> 2026-12-11: part 5 is built — the fee itemised (D5). A quotation may carry `lines` (`QUOTE_LINE_KINDS`: `agent_fee`,
> `duty_tax`, `levy`, `port_storage`, `permit`, `other`; a levy is named by the agent in `label`, no country's names built
> in). The figure is then the lines' sum. Each line may carry a `receipt` (number, file, or both; files keyed
> `${quoteId}:${lineId}` in `quote-files`), given by either party at any time, paid or not; a later number keeps the
> earlier file and the other way round. A disbursement without one shows "No receipt" and is never refused. A re-quote
> keeps a line by its `lineId` with its receipt and refuses to drop a receipted line. Beside "duty paid" the timeline says
> `receipt: given | none` where the quotation has a duty line (`dutyReceiptOf`). Part 4's weaknesses: by air the exporter
> records "on board its flight" through the same `recordLoaded` (no box clock); the export desk shows `awaiting_release`
> only once the load to the port is posted (`ladenFreightId`), else the exporter's `to_port`; the hold-kind refusal says
> "the goods".
> 2026-12-11: part 6 is built — conduct and integrity (D6, lawyer L86). A `conduct` document kind (versioned, proposed by
> one member of staff and published by another, general or per country — FEAFFA's code where staff write it) is agreed
> for the COMPANY (`company:<entityId>`, `ClearingConductService`) in the offer form; `SIGN_UP_KINDS` keeps it out of
> sign-up. Until the company has agreed the version in force, `agents/find` and the directory leave it out (none
> published = nothing asked); a new version asking again re-asks by bell. A trader or its agent may report a payment
> asked for without a receipt on a file (`ClearingReportService`, `clearing-payment-reports`): about the other party, an
> official or someone else; the other party is told and answers once, beside it; the reporter may withdraw; staff of the
> clearing country read it (`GET clearing/reports`, `payment-report` country source) and keep notes. Never public, never
> on the file, never scored; the reporting member's name stays with the reporting company. Part 5's weaknesses: a
> receipt added rings the other side; a receipt may carry its own amount, shown beside the line only where it differs;
> "No receipt" is said only once the quotation is paid; a one-figure quotation opened line by line says so.
> 2026-12-12: part 6's weaknesses. `ClearingConductService.assertKept` is asked at every door that makes a NEW
> appointment (import appoint, export `appointAgent`, `BorderRouteService.setClearer` for a named agent), after the
> licence and before anything is written (`INVALID_STATE`, field `agentEntityId`); files under way go on. `agreedOn`
> gives the day only while the agreed version is the one in force: `conductAgreed` on `agents/find` rows and directory
> entries, shown as a fact linked to /conduct/. A report may carry one document (`dataUrl`, decoded and fingerprinted
> before anything is kept; store `clearing-report-files`); `evidence` is in the reporter's own view only, and the file is
> served by `GET business/me/clearing/reports/:id/file` (the reporting company) and `GET clearing/reports/:id/file`
> (staff of the country, `payment-report` source); anybody else gets NOT_FOUND.
> 2026-12-12: part 7 is built — road freight across a border (D7, lawyer L88). `FreightClearingService`
> (`freight-clearing`, one record per load) keeps one agent per SIDE: `export` clears in the pickup country, `import` in
> the delivery country (`crossingCountries`, so nothing inside the EU); one company may hold both. Only the shipper
> appoints and ends (`POST dispatch/freight/:id/agent`, `/agent/end`), each appointment checked as an import's — the
> company exists and is not the shipper, the side is free, `assertMayClear` for that side's country, `assertKept`, and
> `forAppointment` with mandate file kind `freight` — before anything is written; an ended agent stays in `former`. An
> agent is a PARTY to the load (`ConsignmentNoteService.isParty` → `isAgent`): it reads the load, its commercial invoice
> and its Moyale manifest; on the manifest it gives only `SIDE_REFERENCES[side]` (`mayWriteKeys` on the status; any
> other key refused `notYourSide`; the frozen copy's reason names the agent). The import side's agent records the
> release (`POST …/border-release`: number, optional post; the same number again is answered as it was, another
> CONFLICT; on the Moyale pair the import declaration first). It notifies the shipper and the driver (`loadLink …
> road`) and prints in box 13 with the agent's name; it gates nothing — a driver's passage is a fact, never refused. The
> desk gets kind `freight` (`freightDeskRow`); the agent's notice opens `?clear=<freightId>`, the Business app's
> `FreightClearingDetail` over any section; `appointedOn` gains `freight`, which shows the desk and nothing of the
> sender's. Staff read (`GET …/clearing`, support) and act at none of the doors.
> 2026-12-12: part 7's weaknesses and part 8 (lawyer L89). A side keeps `steps` (`FREIGHT_STEPS`: declared, assessed,
> duty_paid, through `clearance-steps`) and a `fees` stamp; `declaredOf(f, side)` is the manifest number at Moyale,
> else the standing `declared` step (its number upper-cased), and the release on every border waits for the import
> side's (`declareStepFirst`). At Moyale a `declared` step is refused (`declareOnManifest`). Only that side's agent
> records, withdraws and quotes (`requireSideAgent` → `onlySideAgent`, FORBIDDEN); the quotation's subject is
> `clearing` `<freightId>@<side>@<agent>@<appointedAt>`, its payer the shipper's company, and only the shipper agrees
> (`/clearing/fee/agree`). `view.sides` shows the shipper and staff both sides, an agent its own. Payment reports take
> file kind `freight`, id `<freightId>:<side>`, filed under that side's country. Box 13 takes `noteLines(f)`. Driver
> claims carry `borderRelease` (`releaseForDriver`); the phone keeps the note again on `noteMark` (status + release).
> Part 8: `agentRecordFrom(files)` over `AgentFile`s — imports, `exportFileOf` (the export entry is the declaration,
> not a paper the exporter gives), `roadFileOf` (import side cleared = released; export side = declared and picked up)
> and `parcelFileOf` (cleared = released or held and paid; `ParcelBorder.clearance.byEntityId`), read by
> `AgentFilesService`. `listable` (files that keep a papers list) sets `thin`; `declareHours` is the median from
> papers complete to declared, a negative interval dropped; road loads and parcels are counted, never timed; `kinds`
> slices by kind. `ImportService.isAgent` stays imports-only (it opens the Imports section); `hasRecord` is any work,
> for the record, the public page and the directory.
> 2026-12-12: part 8's weaknesses. An ENDED appointment stays on the record (`endedFileOf`: appointed, `ended`, never in
> flight, no papers, never timed; cleared only where its own act cleared it — the release it recorded, or its declaration
> with the load gone): imports keep `formerAgents` on `revoke` (never shown on the file), exports read `formerAgents`,
> road sides read `FreightClearing.former` (`endedAppointmentsOf`). `wasClearingAgent` keeps a record after the last
> appointment ends; `isClearingAgent` still opens the Imports section. The screens say `AGENT_MEASURED`/`RECORD_SAYS` as
> words in five languages, shown where the payload carries them; record-words.test fails if the English drifts from the
> server's. `placeSaid` says a code pair border ("KE–UG") by country names. A company with no Imports section reads its own
> record under its Clearing desk (`ClearanceRecordPanel`, `DeskScreen recordOf`). The driver's loads read was already kept
> by the read cache (shared/readcache.ts); a test guards it.
> 2026-12-13: the side a load or an export leaves is cleared, once its appointment ended, by the declaration its agent made
> while appointed, picked up or not: kept on the ended appointment as `declaredAt` the moment it ends (an export: its
> export entry given; a road side: its own declared step, or at Moyale the manifest number written after it was appointed),
> so a later agent's number never stands for it. The public profile's English (`en.profile.ts`) comes with ProfileScreen,
> not in the front page's first download; its translations stay in words/<locale>/home.ts.
> Reasoned with the user 2026-09-16; the reasoning is agreed.
> Scope: every path that touches a freight claim, a border, a clearing agent, or a price at the counter.
> The defect of §3 (claim standing without the agreed term) was closed by CL1 on 2026-09-16.

## 1. Why

The network models **custody**: who is holding the goods, where, and since when. Custody is a fact about the
carriage contract, and the parcel trunk model makes it primary on purpose.

Trade does not run on custody. It runs on the **sale** contract between a buyer and a seller, and the sale
contract is where cost, risk and obligation are actually allocated — by Incoterms, negotiated long before a
truck exists. The two layers transfer at different moments, and the space between them is where trade
disputes live.

Today we record none of it. The system therefore adjudicates claims as though it knew who bore the risk, and
it does not.

Two things follow, and this document covers both:

- **The commercial layer** (§2–§6): what the agreed term allocates, who must clear each side of a border, and
  how a clearing agent earns trust without us rewarding the wrong behaviour.
- **The knowledge layer** (§7–§9): in emerging markets the binding constraint is not the truck, it is that
  nobody publishes the rules. The knowledge exists, but only in the hands of people who were standing there.

## 2. What the terms allocate

Incoterms 2020: eleven terms in two families. Each fixes cost, risk and obligation at a **named place**. They
are incorporated by reference into the sale contract. They are **not** a contract of carriage and they do
**not** transfer title.

| family | terms | export clearance | import clearance | risk passes |
|---|---|---|---|---|
| any mode | EXW | **buyer** | buyer | at seller's premises |
| any mode | FCA, CPT, CIP | seller | buyer | at origin, on handing to the carrier |
| any mode | DAP, DPU, DDP | seller | buyer, except **DDP: seller** | at destination |
| sea / inland waterway | FAS, FOB | seller | buyer | at origin port |
| sea / inland waterway | CFR, CIF | seller | buyer | at origin port, **on loading** |

Three things in that table do the work.

- **The two extremes are traps.** EXW puts export clearance on a buyer who usually has no legal standing to
  file it in the seller's country; FCA is the honest replacement. DDP puts import clearance, duty and import
  tax on a seller who usually cannot be importer of record and cannot recover the VAT; DAP or DPU is the
  honest replacement. A counter that offers EXW and DDP as ordinary choices is offering two ways to get stuck.
- **Cost and risk split under the C terms.** Under CIF the seller pays freight all the way to the destination
  port, but risk passed to the buyer at origin on loading. Goods damaged in transit are then the **buyer's**
  loss, claimed against insurance the seller was obliged to buy. This is the single most misread fact in the
  whole set, and it is the one that reaches our code.
- **Only CIF and CIP oblige the seller to insure.** CIP was raised to Institute Cargo Clauses (A) in 2020;
  CIF remains at (C). Under every other term, insurance is somebody's commercial decision and nobody's
  obligation. DPU replaced DAT in 2020.

## 3. The live defect: who may open a claim

`openFreightClaim` is guarded by `assertFreightSender`. Only the party that posted the load may raise a claim
against it.

That guard silently encodes an assumption: **that the sender still bears the risk at the moment the goods were
damaged.** Under a C term it is false. Risk passed at origin, the goods are the receiver's, and the party with
standing to claim is the one the system currently refuses.

Consequences, in order of severity:

1. A receiver who owns the loss cannot open a case at all.
2. A sender who no longer owns the loss can open one, and be awarded money for goods that were not theirs.
3. The clawback shipped in FP8 then recovers that award from the carrier, so a wrong answer moves real money
   out of a driver's pay.

**Therefore the term cannot be added as a display-only field.** Showing "CIF Mombasa" on a screen while the
claim route still assumes the sender bears the risk is worse than showing nothing: it advertises a rule the
system does not obey. Standing must change in the same slice that records the term.

## 4. The consignment note: what belongs on it, and what does not

The note is a **carriage** document; the term is a **sale** term. They must not be confused, and
`consignment_note.md` governs the boxes — this section only says what the term may and may not touch.

- **The term itself is not a box of the CMR.** If it is printed at all it belongs under special agreements,
  as a statement of what the parties agreed, never presented as a field the note defines.
- **Carriage payment is legitimately ours.** Whether carriage is prepaid or collect is the carriage-level
  shadow of the term, and the note already carries charges. That is the honest place for the consequence.
- **Box 13 already carries customs instructions,** and that is its proper use: what the sender tells the
  driver at the door, including formalities. FP7 built it. The term may *inform* what a sender writes there.
  It must not be silently generated into it.
- **The public tracking page carries none of this.** It is a commercial arrangement between two parties and
  no business of whoever holds a link.

## 5. Clearance as a capability

A clearing agent is not a new kind of thing. It is the shape we already have twice.

- **Papers that expire.** A broker licence, a bond, a customs agency registration — each is a document with a
  date, and the date does the work. This is FP4 exactly: nothing is stored as "verified", status derives from
  the date at the moment of asking, and a lapse switches the capability off without anyone deciding to.
- **A capability per jurisdiction.** Clearing in Kenya says nothing about clearing in Zambia. The presence
  ladder already holds capabilities per jurisdiction with an audit trail, and clearance belongs in that set.
  Where presence is too low to promise anything, we promise nothing — cover is zero by construction.
- **Appointed by the party the term names.** The Incoterm says who bears export clearance and who bears
  import clearance. That party appoints the agent. The network never appoints one on a party's behalf,
  because appointing one is accepting a liability that lands on the importer of record.

### Which terms may be offered, and who decides — DECIDED 2026-09-16

**Term availability is not a product setting and not a shop's choice.** It is held **per jurisdiction as two
sets, permitted-as-origin and permitted-as-destination, both default off**, and switched on by the **super
admin**.

**Two sets rather than one, decided 2026-09-16.** The terms are not symmetric about a border. EXW burdens the
buyer with export clearance at the **origin**; DDP burdens the seller with import clearance at the
**destination**. A single list per country would have to be true of both directions at once, which means it
would be wrong in one of them. The shape is the one countries already use: a country
is *selected from a catalogue rather than created*, and the eleven terms are likewise a catalogue from which
a jurisdiction carries the subset that has been activated for it. Nobody can invent a term; they can only
switch on one of the eleven.

Mechanically this rides on the presence record and **not** inside `PRESENCE_CAPABILITIES`. That list is seven
booleans about money and custody, each with its own refusal sentence, and eleven trade terms do not belong in
it. The activated set is its own list on the country's presence record, empty until somebody selects into it.

Two rules carry straight over from switching a country on:

- **Refuse when the person decides, not at the first shipment.** CA1 already refuses to switch a country on
  before its currency is on the rate book, and it asks the person deciding rather than discovering it at the
  first price. A term whose obligations the jurisdiction cannot support is refused the same way, by name, at
  the moment of activation.
- **Two people to switch one on, one person to switch it off.** Reuses `samePerson`, as country activation
  does. Raising a promise needs a second person; withdrawing one must never be slowed down.

**Presence floors the menu; activation selects within it and cannot escape it.** A term that obliges the
network to clear and bill duty cannot be activated where `tax` or `payouts` is off, for exactly the reason
cover is zero by construction where `claims` is off. The super admin chooses among the terms a country's
standing already permits.

**What exists, corrected 2026-09-16.** An earlier draft of this section claimed the super admin does not
exist. That was wrong, and it was repeating a stale open item in `country_activation.md` §11.
`OperatorAccountService` already gives network staff **one named account each**: email-keyed, scrypt-hashed,
with the person's name carried in the token, so a two-person rule is finally a statement about people rather
than about two typed names. The shared setup key survives for exactly two jobs, creating the first account
and running scripts, and outside a sandbox it cannot take a two-person decision.

**What genuinely does not exist is a privilege TIER.** `OperatorAccount` carries no role or level, and
`@Roles('operator')` is binary, so every staff account has identical rights.

**Decided 2026-09-16: no tier, for now.** Term activation is guarded by the same two-person rule that raises
a country, and by nothing further. The user's reason is sequencing rather than principle: a tier is not the
priority yet. So this is **deferred, not rejected**, and it is recorded here rather than left in §11 because
it blocks nothing.

Revisit it when there is an actual need, which would look like one of these: term activation turning out to
want a narrower set of people than every staff member, an account that should read the console without being
able to change a country's standing, or the first jurisdiction where a regulator asks who specifically holds
the power to switch a term on. Until one of those arrives, adding a tier would be changing the permission
model on speculation, and the comparable decision is already running without one.

## 6. Trust in a clearing agent: two competencies, one of them unmeasurable

A practitioner's judgement, from the user, is that the best agent is the one who knows the most **and** has
the widest network of drivers. That splits into two competencies, and they are not equally honest to measure.

**Clearance competence** — filing accuracy, classification, documents complete. Real, and contaminated.

> **THE TRAP: if we score clearing agents on elapsed time at the border, we systematically advertise whoever
> pays bribes.** An agent who is fast because they grease the queue beats a clean agent on any dashboard we
> could build, and we would be publishing that as competence.

The road map already states the general form of this: *absence of a report is not clearance.* The customs
form is: **absence of a seizure is not evidence of compliance.** A clean record is an unfalsifiable positive,
and unfalsifiable positives must never be scored.

If clearance is ever measured, it is measured split:

- **What the agent controls** — documents complete on first submission, entries accepted without amendment,
  time from receiving papers to filing, responsiveness.
- **What the state controls** — inspection selection, physical examination, queue position. Recorded, shown,
  and **labelled as not the agent's doing**.
- **Never one blended score.** Blending is precisely what makes bribery look like competence.

**Mobilisation competence** — can they find a truck when trucks are scarce? This is the half the platform
already observes natively: time from posted to claimed, fill rate while a corridor is tight, whether they
deliver when nobody else can. It is hard to fake, it costs nobody their integrity, and it is measured rather
than asserted.

**Lean on mobilisation.** It is the honest half, and it happens to be the half that matches what a shipper
actually needs on the day a government requisitions the national truck fleet.

Two constraints carry over from the reputation work: rate per lane and per commodity class, since an agent on
dry goods is not comparable to one on perishables or regulated cargo; and if the network ever appoints or
earns from an agent, publishing a ranking of them is self-dealing.

### 6a. The directory is a PROFILE PAGE, not a list. Decided 2026-09-17 (user)

CL2a left a gap: appointing a clearing agent means typing their company id, which somebody has to have sent
you out of band. §6 refused to solve it in passing, because a directory "decides who may appear in it, on
whose say, and what a listing implies about them".

**The user's answer, which is better than a list: `seebuyget.com/@fedex`.** One public profile page per
participant, addressed by a handle. It resolves the objection rather than answering it, because a page is
the per-agent form CL4 already requires — and a network of pages cannot impose an ordering on anybody. **We
never build a ranked directory at all.**

- **`@` IS LOAD-BEARING.** The home app ships at the web root, so `/@fedex` cannot collide with `/tower/`,
  `/agent/` or any app path we add later. There is no reserved-word problem and no namespace to police.
- **A HANDLE IS DERIVED, NEVER CLAIMED**, and this is the whole trust argument. `@fedex` is a real company;
  a free-text namespace invites squatting, and a fake `@fedex` carrying a mobilisation record would be a
  serious harm on a platform whose claim is custody and money. So a handle falls out of the VERIFIED record
  exactly as `entityId` already does (`sbg-ke`, `partner-ke-<slug>`) and as countries and Incoterms are
  selected rather than created. No reservation queue, no disputes process, no land-grab.
- **Immutable once issued.** A handle that moves is a rotted link and an impersonation vector.
- **WHO, decided:** companies and shops — shops, fleets, hubs, clearing agents, sisters and partners.
  **Individual drivers get no handle page.** Their rating is already public by DID; a searchable identity
  tied to their delivery and hazard record is employment-adjacent (see the payroll scope boundary) and
  driver anonymity is what keeps road reports coming. Revisit as an opt-in once we know drivers want it.
- **WHAT IT PUBLISHES, decided:** only what we measured, split and unblended — §6's division of what the
  agent controls from what the state controls, per lane and commodity class, net of hand-backs, with what
  was measured stated beside the figure and never a single blended score. A thin record shows as thin:
  three loads shows three loads and no average.
- **It states what we KNOW, never what we vouch for.** A shop at `observed` presence with no verified
  papers must not read like an established partner. The presence level and the verification date carry on
  the page, because a page that implies endorsement is the self-dealing §6 warns about wearing a new hat.

**Sequencing:** the page ships FIRST carrying identity, presence and what they do — that alone closes the
CL2a gap, since it is findability the importer lacked. CL4's measure then publishes onto it. No performance
figure appears until CL4 is built and driven.

## 7. First-hand, evidenced, or not at all

> The user's framing, and the governing principle of §8–§9: *right information can only be shared by those who
> have it at their fingertips, or even as photo evidence, not by those who rumour.*

Regulations in these markets change without announcement. A circular lands somewhere nobody watches, a
requirement is added verbally at a gate, an office changes its hours. The rule exists; the publication does
not. So the only people who know are the ones who were there this week.

That makes **provenance the whole design**, not a quality flag bolted on afterwards.

| tier | what it is | how it is held |
|---|---|---|
| **derived** | the system measured it; nobody typed it | strongest, and free — see §8 |
| **evidenced** | a first-hand observation with a photograph of the notice, the stamped document, the gate | strongest typed tier |
| **witnessed** | first-hand, no photograph: *this is what was asked of me* | held, dated, never promoted |
| **rumour** | what somebody heard | **refused at intake** |

**Rumour is refused, not stored at low confidence.** This is the important line. A low-confidence tier looks
humble and is not: repetition launders it upward until three people repeating one rumour reads as
corroboration. The road map learned this as *no number of reports can promote a road to "surveyed"*. Here it
is cheaper to enforce at the door: if the contributor was not there, there is nothing to record.

Photographs are already a first-class rail. Proof of delivery, securement and dispute photos all exist, with
retention and locking. A photograph of the actual notice is the same rail pointed at a different subject, and
it is what makes an observation checkable by the next person instead of merely believed.

## 8. The triage — most of it needs no contributor at all

Before building any form, ask which bucket a piece of knowledge falls in. Most of the valuable material is in
the first bucket, where nobody has to do anything.

**Derived** — already latent in what we hold:

- border dwell time and lane transit time, from custody events already stamped;
- scarcity, as loads posted against loads claimed and time-to-claim stretching;
- price pressure, measured against the rate stack;
- corridors going quiet, which is simply absence, and absence is measurable.

**When a government requisitions trucks, nobody needs to report it.** The market says so within a day, in
numbers rather than rumour, and the market series built in FB4 is the right home for the signal. The three
analytics honesty rules apply unchanged.

*Boundary:* parcels do not surge — decided, and guarded witness-first. A scarcity signal may inform dispatch
and the freight side. It must not leak into parcel pricing.

**Told** — the genuinely typed layer, and it is small: a new document requirement, changed office hours, a
closed gate, *they want the original and not a copy*, who to ask for at a particular yard.

**Refused** — allegations about named individuals, and anything that reads as guidance on facilitation
payments. Hosting it creates exposure in-country and endangers the contributor. This is not a moderation
policy applied later; it is a thing the intake does not accept.

## 9. The rules that keep the told layer honest

1. **Date it; never verify it.** A bridge height holds until the bridge changes. A customs requirement is only
   ever *what somebody was told, on a day*. Nothing is stamped verified. Entries age visibly on screen, so a
   reader sees "this is what we heard in March" rather than "this is the rule". Same instinct as papers that
   expire: the date does the work in both directions.
2. **Positive observations only.** A contributor may record *they asked me for X*. A contributor may **not**
   record *X is no longer required*. Absence of a demand is not proof of exemption. The cost gap is why this
   binds harder than it does on the road map: **a wrong road report costs a detour; a wrong customs claim
   costs a seizure.**
3. **Protect the contributor.** Reporting a broken bridge makes no enemies. Reporting what happens at a
   particular border makes enemies, in a country where that person must keep working tomorrow. Never publish
   that free text, never attribute it, aggregate only above a minimum number of contributors, and refuse
   outright the categories in §8.
4. **Nobody does homework.** The people who know most profit from others not knowing, so a blank page gets
   nothing from them. Contribution must fall out of work already being done — a photograph taken at a gate the
   driver was standing at anyway. **Never pay for information**: paying for the unverifiable manufactures it.
   Reciprocity, where access is earned by contributing, is the fallback for the typed layer.

## 10. The order of work, and the line we do not cross

Five slices, in the order they will be built. The order is not preference: **CL1 is first because §3 is a
defect that is moving money today**, and CL5 is last because it is the only slice that asks a person to do
something they were not already doing.

Every slice names its screens. A slice that cannot name them is backend-only and becomes tracked ui-debt,
which is a standing rule of this project, not a preference of this document.

**The only safe reordering is pulling CL3 forward.** It has no dependency on the other four and it reads data
we already hold, so it can fill a gap at any point. Nothing else may be resequenced: CL2 needs to know who
bears clearance, CL4 needs an agent to attach a measure to, and CL5 needs an answer we do not yet have.

### PRE — fix the refuter defect on the road map — SHIPPED 2026-09-17, commit `8df85ba`, driven
Not part of this epic, and it blocked CL5. A refuter's words were **appended to the reporter's note**, so the
operator queue could not tell a dispute from the report it disputes. CL5 builds a second, larger observation
store on that same pattern, where the cost of confusing the two is a seizure rather than a detour. Fix the
shape once, on the smaller surface, before repeating it.

**CLOSED, and it went further than the note required** — because a driver using the app asked the obvious
next question: there was a claim and no proof, and the console offered a coordinate to open in a map, which
cannot tell anybody whether a bridge is still standing.

- **`ConstraintAccount`** — every report, agreement and refutation is its own dated account, taking a side
  (`there` / `gone`), with its own words and its own photograph. One per person, so nobody becomes two
  witnesses; changing your mind replaces what you said. Identities still never cross the wire.
- **The photograph is OPTIONAL**, and that is the shape CL5 should copy: a driver who cannot safely stop
  must still be able to warn, so evidence STRENGTHENS a report and never gates it. One report warns
  identically either way — the picture is what a reviewer later decides on.
- **The asymmetry reached the interface:** agreeing costs a tap, claiming a hazard is gone now asks for a
  photograph and a caption. The dangerous direction is the one that has to prove itself.
- **Retention:** a hazard photo is linked to its constraint or the sweep reclaims it as an abandoned
  upload, and its clock starts only when an operator clears the hazard. A new bin (`road-report`), because
  borrowing one that meant something else is how a retention rule stops being true.

**FOR CL5, the pattern to reuse verbatim:** accounts kept apart and attributed, evidence optional but
recorded, and the reviewer shown both sides beside each other rather than a merged narrative. The second
CL5 blocker — a lawyer's answer on holding photographs of official documents — is untouched and is not
ours to resolve.

#### PRE-b — the photograph reaches the next driver — SHIPPED 2026-09-18, driven
PRE gave every account its own photograph and showed it to an OPERATOR. The people the warning is for — the
drivers about to meet the bridge — still got a sentence saying a picture existed and a media route that
refused it. Peer reporting that cannot be read back is not peer sharing, and it failed silently, which is
this codebase's recurring defect class: nothing errors, the row simply shows a count where there is a
photograph.

- **One widening of the media gate, decided on the REF ALONE** (`MediaService.peerViewable`): kind
  `hazard`, and a `link` to a constraint. Both conditions matter — an abandoned capture on the way to a
  form is nobody else's yet, so POSTING is the act that makes it readable. A list of one kind, and it
  stays a list of one. Deciding on the ref alone keeps MediaService a leaf: the moment this gate asks
  another service what a caller may see, it acquires the dependency the whole design avoided.
- **Still authenticated.** Peers, not the internet. An anonymous caller gets nothing.
- **THE PAIRING THAT MADE IT SAFE:** client-supplied photo refs are now **adopted, not linked**. `link()`
  is ownership-blind, which was harmless under an owner-only gate and would have been a disclosure hole
  under this one — anybody could have relabelled another actor's KYC document as their hazard photo and
  read it straight back. A widening and the check that pays for it belong in the same commit.
- **And an account never cites a photograph the store refused**, or the record carries "2 photos, none
  shown" in writing rather than on a screen. What the person SAID still stands either way.
- **The driver's strip is shut until asked for, then thumbnails**, with one tap for the full frame: a
  metered connection, read at a junction. Each photo says which side of the argument it is on, because a
  picture of an open road under a "low bridge" heading is the one thing here that reads exactly backwards.
- **Seeded**, so it can be judged: one disputed washout on the Nakuru line with a real photograph on each
  side, and Grace M. now has a PIN — signing in as the second driver is how anybody checks that the first
  driver's photograph is visible.

### CL1 — The term, and who may claim — SHIPPED 2026-09-16, commit `fa1a407`
The largest slice, and the one that closed a live defect. Driven end to end; the two guards a service spec
cannot reach were proven in the browser. Two further holes surfaced while building and were closed with it:
the posting route had no field for a buyer at all, so under a term giving the receiver standing there was
nobody the system could recognise; and the claims queue carried no term, so an operator would have decided an
award without knowing which party owned the loss.

- **Build:** the eleven Incoterms 2020 as a catalogue, never inferred; `incoterm` and `namedPlace` on the
  shipment; the derived expectations of §2; and **claim standing derived from the term** instead of hard-coded
  to the sender.
- **Also build the activation surface**, which the §5 decision forces into this slice. Terms default off
  everywhere, so without the means to switch one on the field is inert and the slice cannot be exercised at
  all. It is small: a selection on the country's presence record, guarded by two names. **Two sets per
  country, origin and destination** (decided 2026-09-16), and a load is judged against the origin set of
  where it starts and the destination set of where it ends.
- **Fallback, stated once:** a shipment with **no term recorded keeps today's behaviour** and the sender has
  standing. Every existing load is in that state, so this is what stops the slice rewriting history.
- **Answer first:** what happens when the party with standing is a walk-in receiver with no account. Decision
  for this slice: **refuse by name, with the reason**, never silently. Identity for that receiver is §11's
  problem, not this slice's.
- **Screens:** the counter, when a load is booked; the shop's freight detail, saying the term and what it
  means in words a clerk can act on; the note's carriage-payment indication; the console's freight claims,
  showing who has standing and why.
- **Gate:** on a C term a receiver opens and wins a claim, and the sender is refused with a sentence that
  names the term; on a D term the existing sender path is untouched; no money is billed differently.

### CL2 — The importer's papers, and the agent who clears them — CL2a + CL2b SHIPPED 2026-09-16, driven

**Rewritten 2026-09-16 from two real imports the user ran.** The first draft of this slice had a clearing
agent as a record with licences that expire. That is not the job. The job is the importer's, and it is worth
setting down what actually happened, because the whole design falls out of it.

> **One 20ft container, Netherlands to Ethiopia.** At customs he needed an investment licence, a tax number,
> a packing list, invoices, some in ten copies. A bag of fertilizer needed the Ministry of Agriculture. A fax
> machine needed the telecommunications corporation. Some chairs came in free and a manager's chair did not.
> The container sat for two weeks. **The agent was not unreliable — they were pleasant, and they simply did
> not know.**
>
> **An entire factory from India, five containers.** He never went to customs. Cleared in a morning. A
> different agent, their own trucker agreements, a different clearing port, and **they knew every document
> they needed before the clearance started.**

**So the lever is foreknowledge, not diligence.** A document wallet that still lets an agent discover a
manager's chair at the counter has changed nothing. And the user's own statement of the requirement is the
scope: *share the documents digitally, grant access, pay the agent, get the containers.*

#### Where this starts and stops

- **The journey starts when the container is onboarded and the shipping documents are created.** At that
  moment arrival is certain and the papers can be assembled during the voyage, which is the whole point:
  two weeks of hassle at the far end was two weeks nobody used while the ship was moving.
- **Ocean carriage and vessel schedules are not our business.** We do not model vessels, schedules or ports
  of loading. **Leave the seam only:** the consignment carries externally-sourced arrival fields that nothing
  fills yet, and the API is shaped so a global carrier (Maersk and the like) could push them by webhook
  later. Documented as NOT WIRED, in the manner of the callbacks section of the shipping API, because an
  endpoint that never fires should be learned about in the documentation and not in production.
- **The road shipment is minted from the port of destination**, by a person, using the freight machinery that
  already exists. That is the leg this network is actually good at.

#### The consignment, and the grant

- **A consignment is the new unit** and it is a container, not a load: a reference, the goods, the importer,
  the destination port, a document set, and later an appointed agent. It exists BEFORE it arrives. Nothing in
  the system models a container today — the only container in the code is a truck body that can carry one.
- **The document register already exists and is close to right.** `CompanyDocument` carries kind, what licence
  or obligation it is the paper for, a version, a sha256 fingerprint (never named `hash`, the response mask
  strips that), content type, size, uploader, expiry, a verification trail and a rejection reason. Company
  papers (investment licence, tax number) carry no `relatesTo`; a packing list for one container does. **Ten
  paper copies become one file with a fingerprint**, which is also how a copy is provably the same document.
- **THE MISSING PRIMITIVE IS A READER.** Every field on a document is about the company that owns it; nothing
  can be shared. Copy the shape conversations already use: shared with exactly one named counterparty,
  explicit, revocable, on the record, both sides seeing what was shared and when. **Two grants, because the
  papers are of two kinds:** a standing grant over company papers, and a per-consignment grant over that
  container's own.
- **Never a shared login.** The administrator record already refuses one person administering two companies,
  in writing, because a credential reaching two companies is one neither controls. An appointment is the
  answer; borrowing the client's sign-in is not.

#### The required list — and the line we keep

- **The agent publishes what they will need for this consignment.** We do not assert it. The importer
  fulfils, the agent ticks off what has arrived, and the importer sees what is still missing. That is the
  difference between the two stories, made into a screen.
- **What was actually asked for at that border accumulates as dated observations** — the fertilizer permit,
  the telecoms permit — which is §7's provenance model arriving earlier than planned because this demands it.
  First-hand or evidenced, never rumour.
- **The line from §10 holds: no tariff classification and no duty calculation.** "You will need a permit from
  the Ministry of Agriculture" is a list of papers. "This chair attracts duty at X%" is regulated advice whose
  penalty lands on the importer. We do the first and never the second.

#### Cut into two pieces

- **CL2a — SHIPPED 2026-09-16, driven.** The consignment, the documents, the two grants, and the agent's
  required list. No money and no road leg. This is the piece that answers the two weeks.
- **CL2b — SHIPPED 2026-09-16, driven.** Paying the agent, and minting the road leg from the port.
  **Payment is gated by presence** — where we only match we cannot be the one who bills, and the screen says
  so at the start rather than failing at the end.

- **Screens:** both the importer and the agent are companies, so both work in the console's company half,
  which exists today and holds only the company record, the password panel and the rate card. The importer
  gets their papers, their consignments, the appointment, and what is still missing. The agent gets the
  consignments shared with them, the list they publish, and the ticking off. Nothing reaches the driver, who
  is not a party to any of it.
- **Gate:** an importer uploads once and appoints an agent, who sees exactly that consignment's papers and
  nothing else; revoking is immediate and visible to both; a document that expires says so before it is
  relied on; and what the agent was asked for at the border is recorded against that border, dated.

#### What CL2a shipped, and what building it turned up

- **The new unit is `ImportConsignment` (`IMP-nnn`), NOT `Consignment`.** That name was already taken by
  F3's consolidation lot (`LOT-nnn`), and the only other container in the code is a truck body that can carry
  one. Three different things; kept apart by name rather than by hoping nobody reads them together.
- **The reader primitive is `DocumentGrant`:** one named counterparty, explicit, revocable, and KEPT after
  revocation, so "who could read our invoices in March" stays answerable. A container's own papers are filed
  under its CODE as `relatesTo`, and that is precisely what confines a per-consignment grant to one box.
- **A DEFECT THE UNIT TESTS DID NOT FIND AND THE DRIVE DID.** A standing grant is shared with the AGENT, not
  with the container, so revoking one appointment silently withdrew that agent's access to every other
  container they were still clearing. Fixed two ways: the company-scope grant is taken back only by the LAST
  appointment, and appointing the same agent again no longer mints a second one. Pinned by its own test.
- **The importer could not put their own papers on record.** `POST entities/:id/documents` was operator-only,
  which made "share your documents digitally" impossible without posting them to network staff first — the
  exact paper shuffle this slice exists to end. Widened to a company administrator over their own company,
  with `requireReach` unchanged. **Verifying stays operator-only:** a second pair of eyes on a paper is a
  different act from owning it.
- **Five document kinds added** to the catalogue, because the import papers had nowhere honest to live:
  packing list, commercial invoice, bill of lading, certificate of origin, import permit.
- **§7's observations arrived early, as that section predicted.** `GET imports/known-papers` answers what
  agents clearing at a port have ACTUALLY asked for — how many asked, how many containers, and when — and
  never as a requirement. It is first-hand by construction: there is no route that accepts a claim about a
  border from somebody who was not clearing anything, which is how rumour is refused at intake. The console
  shows an agent only what is NOT already on their own list, which is the two-week container as a function.
- **Driven as THREE separate companies with three separate sign-ins**, because an operator reads everything
  by construction and could not have proven the confinement. Agent A gets NOT FOUND on the other container
  and on its packing list; a permit that lapsed in 2020 is refused by date at the moment of acceptance; the
  published list survives revocation; another port shows nothing.
- **Left undone, deliberately:** there is no directory of clearing agents, so appointing one means typing
  their company id. A directory is a larger question than this slice — who may appear in it, and on whose say.
  *(2026-10-30: the directory was built — a company checked by two staff, listed by what it does, alphabetical;
  both agent pickers use it. 2026-12-11: the public finder now lists a company by its `clearing_agent` activity
  too, and leaves out a firm that took itself off the directory.)*
- **Noticed while driving and NOT ours:** the console asks `GET /v1/sbg/finance` on a company sign-in and
  takes a 403, because that route is operator-only by design. Pre-existing, untouched here, worth fixing.

#### What CL2b shipped, and what driving it taught

> *2026-10-04, replacing the money half below: SeeBuyGet does not handle the agent's fee at all. The fee is a
> quotation — the agent quotes (with a proforma if it likes), the trader agrees, either marks it open or paid by
> name — and no money passes through our books (memory `rule-quotations-not-payments`; progress.html). The staff
> receipt route is gone. The bullets below are kept as the record of what CL2b built and taught.*

> *2026-12-11, the standing grant: it reaches only the company papers a clearance asks about (certificate of
> incorporation, articles, tax registration, licences and registrations, a company-wide import permit), never a
> director's ID, the bank's letter, the owners or the insurance policy. A paper the importer hands over on a
> line of one consignment's list is readable by that consignment's agent, whatever its kind.*

- **The money is a PASS-THROUGH, and the books prove it rather than promise it.** Receiving the agent's fee
  posts exactly two lines on the sister in the PAYER's jurisdiction — cash in, and the same amount owed to
  the agent. There is no revenue line and nowhere for one to go, which makes §10's condition ("the network
  earns nothing from an appointment") structural instead of a rule somebody has to remember.
- **Money is created only by an observed external event.** The importer cannot record their own payment: the
  receipt is operator-only and requires the reference the money arrived under. Somebody pressing "I have
  paid" is not an event, and a button that mints cash on a claim is the exact shape the books rewrite exists
  to remove.
- **Quoting and agreeing are not paying**, and each belongs to one party. The agent quotes, the importer
  agrees, and a re-quote DROPS the earlier agreement — nobody is held to a price they never saw.
- **"We cannot be the one who bills here" is said at the START.** `money.canBill` and `money.canPayOut` ride
  on every read of a consignment, so a person is told before they assemble a fee rather than after they have
  agreed one. Quoting and agreeing still work where we cannot bill: what two companies agree between them is
  theirs to agree, and the sentence says so.
- **THE PAYOUT GATE HAD A HOLE, AND THIS SLICE CLOSED IT.** `PayeeStandingRegistrar` recognised only PUDO
  shops; for any other DID it answered null, which means "pay them". A clearing agent is a company, so we
  would have raised a payout into a country we cannot pay into. It now resolves a company from its DID —
  which needed a `byDid` lookup on `EntityService`, because nothing in the system had ever mapped one back —
  and the run names the agent and the reason instead of paying.
- **The road leg rides the machinery that already exists.** Minted by a person from the port, posted with the
  importer as poster and NO `shipperDid`, so settlement stays off-platform exactly as the consolidation lot
  does. A second mint is refused, because it would send two trucks for one container.
- **A DRIVE THAT ASSUMES THE STATE OF THE WORLD TESTS THE ASSUMPTION.** The first run of the CL2b drive
  hard-coded Malawi as "somewhere we cannot bill" and printed two green-looking passes that were simply
  false — the sandbox has a Malawian sister at full presence, so neither refusal could ever have fired. The
  drive now ASKS the network which jurisdiction has no sister of ours and uses that. Both refusals then
  fired, and the payout run named the agent it could not pay.
- **Declaration order bit once, and not where a typecheck would catch it.** `ImportConsignment` carries an
  `ImportFee`, and the swagger plugin evaluates that reference when the consignment class is defined — so
  declaring the fee class later in the same file typechecked cleanly and then killed the contract emit with
  a temporal dead zone. A type annotation would have been erased; a metadata factory is not.

### CL3 — Scarcity, derived — SHIPPED 2026-09-17, driven
No dependencies. Cheap, and it is the slice that pays for the epic early.

**The gate was met as written:** eight loads posted on a lane the seed never used, nobody claiming them, and
the series showed it the same day — the lane appeared out of the loads themselves, the day's row carried the
posting, and demand nobody met rose by exactly eight. Nobody reported anything at any point.

**Everything is derived from timestamps the loads already carry**, so no new endpoint exists: `market/series`
grew a response and the operation count did not move. Thresholds live in `pudo.config` (`THIN_MARKET_LOADS`,
`QUIET_LANE_RATIO`, `CLAIM_STRETCH_RATIO`) — the first was a rule that had lived only in review comments.

**Rule 4, added to the three the series already had:** a claim about a TREND needs something to compare
against, so "stretching" and "quiet" are each measured against the window of equal length immediately before
and refused outright on a thin sample rather than stated softly. A lane that never had traffic is empty, not
quiet.

**THREE DEFECTS THE DRIVE FOUND AND THE UNIT TESTS DID NOT**, all of them about a console contradicting
itself rather than about a wrong computation:

1. **The totals did not partition, and said so in one glance:** 33 asked for, 10 moved, 14 unmet, 11
   withdrawn — which add to 35. `offered` is keyed on POSTING and `moved` on CLAIMING (deliberately, and
   documented), so moved was never the third number in that column, and a load claimed and then withdrawn
   appeared in two rows at once. `takeUp` divided across the same two populations, reading 30% where the
   truth was 24%; on a thinner market it exceeds 100%. Closed by **`metLoads`** — posted in the window,
   still standing, ever claimed — so `offeredLoads = metLoads + unmetLoads + cancelledLoads` exactly, always.
   Moved keeps its place below the partition, labelled as the other question.
2. **A ratio is the claim, not a fact with a claim beside it.** One seeded load negotiated at 350 against a
   stack of 1.17 gave a 299× median that would have published as "+29,815% above the rate card" beside a tag
   reading "thin". Nobody reads the tag instead of the number. The server still publishes the ratio (the
   endpoint is public and a consumer with their own judgement is entitled to it); `priceClaim` is the console
   declining to say it, keeping only the count of loads. **This is the one exception to "state the figure,
   withhold the verdict"** — for a count or a duration the two separate, for a ratio they do not.
3. **`THIN_MARKET_LOADS` was declared twice in the frontend**, at the same 5, in the home app and in the new
   shared module whose own docstring warns that a rule copied into two apps eventually disagrees with itself.
   The home app now imports it. The backend copy is unavoidable; a second frontend copy was not.

**The habit worth keeping:** the arithmetic was right in every unit test because each test asserted one
figure at a time. The defect only exists when four correct numbers are stacked in one column, which is a
property of the SCREEN and not of the function. Read a console the way a reader does — add up what is in
front of them — before calling a view finished.

- **Build:** extend the market series with loads posted against loads claimed, time-to-claim stretching, price
  against the rate stack, and corridors going quiet.
- **Hold the line:** parcels do not surge. This signal informs dispatch and the freight side only.
- **Screens:** the console's market view; a context line on fleet dispatch, so an office reading a thin board
  knows whether the market is thin or only their board is.
- **Gate:** withdraw capacity in the sandbox and the series shows it within a day, with nobody reporting
  anything.

### CL4 — Mobilisation, measured — FIRST HALF SHIPPED 2026-09-17, driven

**THE SCOPE CORRECTION, found in the code rather than reasoned about.** This section was written about the
CLEARING AGENT, and the platform records nothing about an agent's mobilisation: CL2b mints the road leg with
`postedByDid` = the importer and **no agent link at all**, so an appointed agent has zero claims, zero
hand-backs and zero deliveries against their name. The party the platform actually watches finding and
moving trucks is the **FLEET** — through the drivers it fields, which is REP3's precedent for a derived
record. So mobilisation ships measured on fleets, where the data is real, and the agent's half is still
open (see below). Measuring the right thing about the wrong party would have been a page of honest zeroes.

**SHIPPED:** `mobilisation.ts` — pure functions over loads, in the market series' style, so a figure
somebody's livelihood is judged on can be reproduced from the loads it came from. Published on the
PUBLIC PROFILE PAGE (§6a), which is what makes the audience decision real: the shipper sees it because the
shipper is choosing, and one route serves everybody, so reciprocal visibility is structural rather than
promised — the drive reads the same page as the party and as a stranger and compares the payloads byte for
byte.

- **Hand-backs net off.** A claim is counted, then netted: `kept = claimed − handedBack`. Claiming fast and
  handing back later is the behaviour the measure exists to catch, so the claim is never erased. Somebody
  who handed a load back and later re-took it counts once, on the side they are on now.
- **A thin record shows as thin.** Under `MOBILISATION_MIN_LOADS` (5) there are counts and NO rate, and the
  payload carries `ratesNeed` so a screen can say what a rate would need without knowing the config.
- **Scarcity, read off the load itself.** `TIGHT_WAIT_H` (48): a load nobody else would take for two days
  was a load trucks were scarce for, by the revealed preference of everybody who passed on it. Deliberately
  NOT derived from the market series — that is a window-level fact, and making a per-party record depend on
  re-deriving the whole market at the moment each load was posted gives a figure nobody can reproduce.
- **Per lane and per commodity class**, and the drive checks the lanes account for every load so nothing is
  quietly excluded. **No blended score anywhere**, asserted in both the spec and the drive.
- **The sentence travels in the payload** (`movesMeasured`), not in a screen's footnote, so no surface can
  render the figures without it. This measure's failure mode is being read as a general endorsement.
- **A kind that mobilises nothing gets no record at all** rather than a row of zeroes, which would read as
  a bad one. Shops and hubs have none.
- **No individual driver is named on a fleet's page.** The record is the fleet's; a driver identifiable as
  the one who handed a load back is a driver who stops taking the difficult ones.

**ITEMS 2 AND 3 SHIPPED 2026-09-18, driven — the console's fuller view.** `GET fleet/movers`,
operator-only, and the Movers screen under Overview. What it adds is CONTEXT, never arithmetic: `moves` is
byte-for-byte the object the public page carries, and the drive asserts that on a live fleet. The moment an
operator's view can disagree with the public one, the public one stops being worth anything.

- **Hand-back reasons (item 3), operator-only.** The COUNT stays public; the REASON is here. A driver whose
  rest was due has done the right thing by handing a load back, and publishing that on a page a shipper
  reads would punish the honest use of a rule we wrote — the predictable answer being drivers who stop
  handing back and drive tired instead. The drive checks the reason text appears nowhere public.
- **Per-driver split, named here and nowhere public.** An operator handling a complaint needs the name; a
  driver identifiable as the one who gave a load back is a driver who stops taking the difficult ones. The
  drive checks each driver's name is absent from the public payload and that the per-driver claims account
  for every load the fleet took.
- **Ordered by BUSY, never by good.** A work list, not a ranking — ordering people by performance
  manufactures a loser out of relative position, which is what the page-per-party shape exists to avoid.
- **§6'S STATE-CONTROLLED SPLIT IS NOT HERE, and that is the honest answer rather than a gap.** That split
  — inspection selection, physical exam, queue position — is a CUSTOMS concept belonging to a clearing
  agent's record. A fleet's delays are its own: there is no state actor between a fleet and a delivered
  load whose share we would separate out. It ships with item 1, where it means something.

**A DRIVE CHECK THAT LIED, worth remembering:** the first run failed "no driver named on the public page"
because the check was `/driver/i`, which matches the prose "Runs vehicles and drivers". Assert the actual
identity and the actual reason string, not a word that also appears in copy.

**ITEM 1 SHIPPED 2026-09-18, driven — the clearing agent's own record, and §6's split with it.**

**FIRST, WHAT THE CODE SAID BACK: a clearing agent did not exist.** They were a field on somebody else's
container — `agentEntityId` — with no kind, no capability, no page of their own and no record. The user's
question ("do they get a home? they are crucial to international freight") had a sharper answer in the
code than in the design: they had no home because they were not a thing.

**BEING AN AGENT IS NOW DERIVED, and nothing was registered.** A company that has been appointed on a
container is a clearing agent, and the container is the evidence — the same construction as a country's
`established` standing (derived from a company existing) and this epic's own handles (derived from the
verified name). **CL2's first draft had an agent registry with licences that expire, and the two real
imports are why that is the wrong shape: the job is foreknowledge, not a status we award.** So there is no
capability flag to keep in step, no onboarding, and a company that clears nothing has no section rather
than a row of zeroes. Their profile page now says what they DO — "clears containers through customs for
importers, and says what papers each border will ask for" — which is what makes a page findable at all,
and `agentHandle` travels on every consignment row, because an entity id is not somewhere you can go.

**THE MEASURE IS FOREKNOWLEDGE**, because that is what the two imports turned on. `agent-record.ts`, pure
functions over consignments in the market series' style:

- **`listedLate` / `latePapers` — the two-week story, counted.** Containers where the required list GREW
  after the importer had already begun supplying it. A paper remembered at the counter is a paper they
  could not have had ready, however fast everybody then moved. Measured against the FIRST supply, not
  each paper's own arrival, or an agent could add papers indefinitely and every one would look timely.
  **Shown even on a thin record**, because it is a count of what happened rather than an average.
- **`listHours`, `checkHours`, `quoteHours` — MEDIANS, never means.** One container that sat over a public
  holiday must not define a record. A rejection counts as answering, or the measure pushes an agent
  towards accepting a paper they should have queried.
- **A thin record shows as thin**: under `AGENT_MIN_CONTAINERS` (5) counts only, no typical times. Its own
  constant rather than a reuse of the loads figure — a container and a load are different units at wildly
  different frequencies, and tying them together means changing one silently moves the other.
- **Per port**, because the papers a border asks for are that border's rather than the country's.
- **Nothing at the counter is scored, anywhere.** No figure for time at a border, arrival to release, or
  anything the state's clock owns. The spec asserts the absence.

**§6'S STATE-CONTROLLED SPLIT, as `CustomsHold` on the consignment.** Inspection selection, physical
examination, papers queried, a queue. Either party records one; in practice the agent, who is the one
standing there — which makes it a **self-serving field by construction**, so it is built exactly like the
road map's disputes: attributed, visible to the other party the moment it is written, **answerable beside
rather than instead**, never erased, and a dispute must carry words (a bare contradiction is something
nobody can weigh). The disputed count travels with the record, so no page can show the excuse without
showing that it is contested.

**AND IT NEVER TOUCHES A FIGURE THE AGENT IS JUDGED ON.** The drive asserts this on live data: record a
hold, re-read the record, and every field but `holds` is identical. A system that quietly discounted an
agent's response times by the holds they reported themselves would have built the excuse field §6 warns
about, with the arithmetic granting the excuse.

**NO PHOTOGRAPH ON A HOLD, deliberately.** A customs hold notice is a photograph of an official document,
and whether we may hold those is the open legal question blocking CL5 (§11). Shipping a `photoRef` here
would smuggle the blocked decision in through a side door. Words, a date and an attribution are available
today.

**Surfaces:** the public page (`/@handle`) carries `clears` + `clearsMeasured`; the console's Imports
screen carries the holds for both parties and an operator, and an agent's own copy of the record — read
from `GET /entities/:id/clearance-record`, which returns the SAME object, so their copy cannot drift from
what a shipper reads. The drive compares the two payloads field for field.

**A DRIVE THAT WAS WRONG ABOUT THE WORLD, worth keeping:** three checks failed on "a company that clears
nothing", because the company chosen for it — Blantyre Clearing — is a clearing company with real
appointments from earlier work. The code was right and the drive's premise was not. The sharper party was
the IMPORTER: a party to every container in the test and an agent on none of them.

**WHAT IS STILL NOT MEASURED, and why:** §6's "entries accepted without amendment" and "time from papers
to filing" need a customs entry, which this system does not model and should not — that is regulated
territory next to the duty line §10 refuses. They stay unmeasured rather than approximated.

### CL4 — Mobilisation, measured

**Audience and honesty decided 2026-09-16.** Two questions were open here. Both are answered, and the second
answer overturned a proposal made in this document's first draft.

**Who sees it: both, and not the same view.** The shipper sees it because the shipper is the one choosing. An
operator-only signal does not remove our influence over who gets appointed, it conceals it: work still gets
steered by suggestion, and nobody outside can audit a nudge. Operators additionally see the state-controlled
portion of §6, because they are the ones who handle a complaint about it.

**What is published: what happened, including the bad.** The user's reasoning, and it replaces the
publish-only-positives rule this document originally proposed:

> Ever positive publishing is not the real world of business. Like survival of the fittest, the lessons
> learned from bad experiences are necessary for the hardening. It also does not mean that it will benefit
> the fittest only, newcomers have always been a reality and truth is more important than a polish of good
> news only.

The earlier proposal was to surface only demonstrated capability and let silence mean "nothing measured". Its
defect was named in the same breath as the proposal and never answered: it protects nobody from an agent who
is genuinely unreliable, because the only thing a shipper could ever see was good news. A record that can
only flatter is not a record.

- **Build:** posted-to-claimed **net of hand-backs**, fill rate while a corridor is tight, delivery under
  scarcity, per lane and per commodity class.
- **Hand-backs net off, and this is not a detail.** Mobilisation counted as loads claimed is gamed by
  claiming quickly and handing back later, which FP8 made possible and, to its credit, recorded with reasons.
  A measure that ignores them rewards precisely the behaviour it exists to detect.
- **Truth applies to a thin record too.** An agent with three loads shows **three loads**, and no average.
  Not hidden, because hiding is the polish just refused. Not averaged, because five stars from three loads is
  the same untruth wearing the opposite sign. Newcomers are visible as newcomers, which is what they are.
- **Say what was measured, beside the figure and not in a footnote.** We measured whether they find and move
  trucks. We did not measure filing accuracy, and §6 explains why integrity can never be measured by elapsed
  time at a border. A strong mobilisation record read as a general endorsement is this slice's failure mode.
- **Reciprocal visibility is the condition that makes a published negative fair.** The agent sees exactly what
  a shipper sees about them, at the same moment, with no version they cannot read and nothing they can
  suppress. Without it a record handed down is a verdict; with it, it is an account both parties hold.
- **Shown per agent, never as a league table. Decided 2026-09-16.** The apparent tension with "in African
  business there are two winners" is not a tension at all, and the resolution is the user's: **an unreliable
  agent means two losers.** The shipper loses cargo, time and money; the agent loses the work that would have
  followed. So reporting a bad outcome does not violate the principle, it records that a two-loser outcome
  happened. A table does something categorically different: it imposes an ordering on people whether or not
  anything went wrong, manufacturing a loser out of relative position alone. Two winners describes a good
  deal and two losers a bad one. Neither is a ranking, and the account states what happened on real loads.
- **Screens:** the shipper's view where an agent is chosen; the console's fuller view for operators; and the
  agent's own copy of both.
- **Gate:** an agent with three loads shows three loads and no score; a hand-back after a claim reduces the
  count; an agent who delivered while a corridor was tight is distinguishable from one who only worked easy
  weeks; and what the agent sees about themselves matches what the shipper sees, field for field.
- **Before it reaches shippers:** confirm the network earns nothing from an appointment (§5, CL2). If it ever
  does, the view discloses it or it does not ship.

### CL6 — Finding an agent, and letting them say what they clear — SHIPPED 2026-09-18, driven
**Two corrections from the user, and the second one changed the design.**

> *"Finding an agent is necessary. It's part of market dynamics. Agents do not just clear containers so we
> must be careful with the wording to suggest that is what they do. Some clear air freight some vehicles
> etc as their specialization. That should be clear from the directory so they should be able to advertise
> themselves."*

**THE WORDING WAS OUR MODEL DESCRIBING SOMEBODY ELSE'S BUSINESS.** The page said "clears containers",
because an `ImportConsignment` is a container — the only consignment this system had ever recorded. That
turned our own limitation into a stranger's job description. It now says "clears goods", and the record
counts by **mode** (`sea` / `air` / `road` / `rail`), a LABEL in exactly the sense `destPort` is one: no
airline, no waybill, no schedule, no rate. Everything recorded before the field existed is `sea` by
construction, and `modeOf()` says so rather than leaving a silent `?? 'sea'` to be mistaken for a guess.

**WHAT AN AGENT OFFERS IS THE ONE ASSERTED THING IN THE WHOLE AGENT DESIGN, and the split is deliberate:**
- **Identity and record stay derived and unclaimable.** A handle falls out of the verified name; being an
  agent falls out of having been appointed; every figure falls out of timestamps. That is what stops
  squatting and stops a record that can only flatter.
- **What somebody OFFERS cannot be derived at all.** Nobody but the agent knows they clear livestock at
  Mombasa, and waiting to observe it would list every agent as doing nothing until they had already been
  hired for it — the chicken-and-egg the directory exists to end.

The precedent is already this shape: the agent PUBLISHES the papers a border will need and we never
assert them; a minter's body pick is ADVISORY; a shipper's excluded bodies are "a stated preference, not a
physical constraint, and the board presents it as one". A claim is carried, attributed, **dated** — and
never dressed as something we checked. `saidAt` is on the record because a claim made two years ago and
never revisited is weaker than one made last week.

**A FIXED VOCABULARY of twelve** (`sea_container`, `air_freight`, `vehicles`, `bulk_breakbulk`,
`project_heavy_lift`, `perishables`, `livestock`, `pharma_cold_chain`, `dangerous_goods`,
`personal_effects`, `courier_express`, `bonded_transit`) plus `words` for what a vocabulary cannot hold.
Drawn from what CHANGES the clearance job — a vehicle, a live animal and a drum of solvent are three
different jobs at the same counter — never from commodity categories, which multiply forever and tell a
shipper nothing.

**THE FINDER (`GET /v1/sbg/agents/find`, @Public), and §6a's refusal still holds in full.** It answers
with a list of PAGES, **alphabetical, saying so in `basis`**, so advertising more cannot move anybody up
it. No relevance score, because a relevance score is the league table under a name that hides it — and
while this network is the party an importer appoints through, publishing an ordering is self-dealing.

**WHAT STOPS IT BEING GAMED is not a gate on the claim.** We check nothing, and an agent who claims
everything appears in every list. It is that **every row carries the claim NEXT TO the record**, so a
claim with nothing behind it and one with forty consignments behind it are visibly different. Claiming
more gets you seen; it does not get you credited.

- **A place matches what they SAY or where we have SEEN them** — an agent who has cleared eleven
  consignments at a port plainly works there whatever their form says.
- **A company that advertises and has never been appointed is still listed and still gets a page**, with
  the record shown as thin rather than as bad.
- **`RECORD_SAYS` travels with every record:** we count only what came through this network, so an agent
  may have cleared thousands elsewhere and show nothing here. Letting silence read as incompetence would
  be advertising our own coverage as somebody else's quality.

**Surfaces:** the finder at the front door of the home app (no sign-in — an importer with a container on
the water has no account here yet, and that is exactly when they need this); the claim on `/@handle`
above the record; the editor in the console beside an agent's own record, loaded from the SAME object a
shipper reads so a form cannot silently disagree with the page.

**A DEFECT THE DRIVE CAUGHT AND NOTHING ELSE COULD:** `mode: 'air'` was on the service and not on the
DTO, and validation whitelists — so the field was stripped in silence and an air consignment was recorded
as sea. Nothing errored, on either side. **Habit: a field added to a service is not added to the API
until its DTO declares it, and the failure is silent by construction.**

### CL7 — A container is not just a container — SHIPPED 2026-09-18, driven
**The user's question, and the answer was "they don't differ at all":**

> *"How does booking an open top container differ from an extra high 40ft container in our system? Or a
> food grade 20ft liquid tank from a crude oil product tank container?"*

All four produced the same record — a free-text goods description and a free-text container number — and
then minted the same generic road leg, offered to whatever truck was nearest. The freight side already
had the vocabulary to tell them apart (`HAZ-FLAM`, `FOD`/`FOP`, `TLT`/`CRN`, `skeletal`,
`container_selfloader`, `food_tanker`, `fuel_tanker`, a `hazmat` capability) and **the import slice handed
it none of it.**

**THE TYPE CODE IS THE FACT THAT UNLOCKS THE REST — and it is EVERY ISO 6346 CODE, not a shortlist.**

The first attempt was twenty-five boxes somebody had seen, plus a way to declare anything missing. The
user's correction was *"we need to list them all rather"*, and it is right twice over: the shortlist made
the catalogue's own incompleteness into a second door, and it treated the trader with a 30ft, a
pallet-wide or a livestock carrier as an exception to a table that should have held them.

**It is also possible, because ISO 6346 does not enumerate containers — it DECOMPOSES a code into three
published tables.** `4` `5` `G1` is length 40ft, height/width 9'6" at 8'0" wide, type general purpose. So
`container-type.ts` holds those three tables in full (16 lengths, 15 height/width codes, 47 type codes —
over two thousand valid combinations, all resolving) and the discipline is unchanged: **the tables ARE the
standard, transcribed**, exactly as countries and Incoterms are selected rather than invented. A
correction is an edit to one row rather than a patch to a parser's guesswork. An unresolvable code is not
"unlisted", it is **invalid** — `45GI` is a typo for `45G1`, and carrying it as a label would lose the
height, the body and the bridge check in silence.

**COMPLETENESS LIVES IN WHAT WE ACCEPT; CURATION ONLY IN WHAT WE SUGGEST.** Two thousand codes is an
unusable dropdown, so a screen offers twenty-seven common ones and the field takes anything that
resolves. Confusing those two is what produced the shortlist.

**FOUR SIZE CODES ARE OPEN RANGES**, and this is the honest half: `6`, `F` and `P` mean "taller than
2896 mm" and `9` means "shorter than 1219 mm". The standard declines to say how tall, so we do too — the
height comes back absent, the consignment is refused until somebody MEASURES the box, and the measured
figure is what reaches the load. Inventing 2.9 m for a code meaning "more than 2.9 m" would be the exact
silent pass the bridge check exists to refuse.

**DERIVED from the code:** external height and width, pallet-wide or not, whether it has a roof, whether
it is a tank, which bodies can carry it (length decides: a 20ft rides a flatbed, a 40ft does not, a
sidelifter handles the 20–40ft family), what has to lift it (a closed box is top-lifted by its corner
castings; an open one is CRANED, because there is no roof to grip), and whether it needs power. A shop
clerk guessing "skeletal or flatbed" is the input FB0b refused to build a market series on.

**AND THE ONES THAT ARE NOT GENERAL-PURPOSE BOXES AT ALL**, which the shortlist simply lacked:
ventilated (`22V0` — what East African coffee leaves in, and its absence was the worst omission of the
first pass), livestock and automobile carriers, live-fish carriers, insulated boxes with no machinery,
porthole boxes needing a clip-on unit, bolsters, half-heights, folding flat racks, air/surface boxes.

**DECLARED by the importer, because no code can answer it:** what the goods ARE (`natureCode`, from the
freight side's own vocabulary). A tank of edible oil and a tank of gas oil are the same box, and reading
the difference out of the words "edible oil" would be **us classifying goods** — the same regulated line
§10 draws around duty, wearing a different hat.

**THE FOUR CASES, and what now differs:**
- **40ft high-cube vs standard:** 2.896 m against 2.591 m. That 30 cm is the whole difference, and it was
  invisible. On a 1.3 m chassis a high-cube stands at **4.20 m**.
- **Open top:** craned rather than top-lifted (no roof to grip), not weatherproof, and **its own height is
  the FLOOR its cargo sits on** — so `standsOn()` returns undefined for an open box until somebody
  declares the cargo height, and the leg is refused rather than minted against the box's figure. Above
  the box it is `outOfGauge`.
- **Food tank vs crude tank:** identical `22T1`. The difference is `TankDeclaration` — **last cargoes and
  a cleaning certificate**, since a tank that carried fuel can never carry food. The certificate is one of
  the importer's OWN documents, so it carries a fingerprint and an expiry like every other paper; we do
  not certify a tank.
- **Dangerous goods:** `DangerousGoodsDeclaration` — a UN number and class, the importer's. **We check
  the SHAPE of a UN number and never the choice.**

**TWO COMBINATIONS ARE REFUSED AT MINTING, with the sentence saying which fact is missing** (`cargoGaps`,
derived on every read so a screen says it from the moment the container is recorded rather than
discovering it when somebody tries to mint): a **tank carrying food** with no tank declaration, and
**hazardous goods** with no UN number. Refused at minting and not at declaration, because a container is
recorded the day it is booked, long before anybody knows what will be in it — the moment it needs a truck
is the moment the facts have to exist.

**AND THE BRIDGE CHECK FINALLY RUNS.** `checkRoute` has always taken a `totalHeightM` and always answered
`HEIGHT_UNKNOWN`, because dispatch passed none — with a comment explaining why: *"a 4.0 m load is 5.2 m on
a flatbed and 4.4 m on a lowboy, and vehicles carry no deck height in this system yet."* Both halves now
exist: `Vehicle.deckM`, declared by the fleet, and `Freight.heightM`, set from the container catalogue (or
from the declared cargo height on an open box). **Either half missing still answers HEIGHT_UNKNOWN** —
half of a sum is not a smaller answer, it is no answer — and **there is no class-average deck**, because a
guessed deck would clear a load under a bridge on arithmetic about somebody else's truck. This closes
[[next-work-route-constraints]] item 2's height half; axle load and spacing remain open.

**Surfaces:** the console's Containers screen gains the box, the goods, the tank declaration (shown only
for a tank — asking everybody for a cleaning certificate is how a form gets ignored), the DG declaration,
and the gaps stated first and loudly; the fleet app asks for a deck height, with blank left blank.

**THE LINE, unchanged:** we do not classify goods, we do not certify a tank fit for food, and we do not
decide a DG class. We carry declarations, derive what the box implies for the ROAD, and let the agent's
required-papers list ask for certificates — which is the shape CL2a already established.

**WHAT CL7 FORCES NEXT, and the user said so immediately:** modelling the box introduces an asset we do
not own and have never tracked. A container is a line's property on loan with a clock running, and the
leg we mint is what starts it — so the return leg, the detention clock, the interchange record and
"where are the empties" all follow. Designed in `container_yard_and_empties.md`, with **Y0 to Y4 built and driven**, and
its first line is what is NOT ours: yard slots, stacking and gate queues belong to a terminal operating
system, and demurrage tariffs are the duty line again.

**FOUR DESIGN QUESTIONS ANSWERED BY THE USER 2026-09-18, and two of them changed it.** The **agent who
booked the box owes its return** — derivable from the appointment rather than typed. But **containers are
traded goods**: they are bought and sold and very often never returned, so "returned" is one ending of
three and a sold box must never read as overdue. The leg back is **usually laden**, because a box is a
dry lockable body and freight goes portward inside it — which turns a repositioning slice into a freight
slice and answers the no-revenue trap with a market instead of a subsidy. A box that becomes the object
of **newly minted freight, even domestic with no import behind it**, is freight we take. Empties: we hold
none, but a **yard may register itself** so that its boxes are findable, with what the yard says kept
apart from what we derived. And a **binnenvaartschip is a leg of its own** — vessel operator, quays for
stops, an air draft that is the road bridge check over again — settled through us where presence allows.
The CSC plate date is carried, with nothing stated about it.

### CL5 — Field knowledge, first-hand only — SHIPPED 2026-09-21: gates `67343f4`, capture `cc85d83`, review `2459cc7`
No longer blocked: the question §11 held open was answered by the user rather than by a lawyer, and the
answer made the jurisdiction the unit — see §11.

- **Built:** `fieldEvidence` (a presence capability no level grants, one refusal sentence, two tests),
  `FieldObservationService` (both gates, the versioned redaction notice, first-hand-only, positive by
  the shape of the form, tier derived, evidence removable — eleven tests), and four routes. The "may I?"
  question is a route of its own, asked BEFORE the camera is offered: somebody who photographs a customs
  document and is only then told we cannot hold it has been made to do something they cannot undo.
- **Screens — BOTH SHIPPED.** Capture in the cab (`cc85d83`): the driver's Route screen, beside the road,
  reading the permission BEFORE a camera is offered and choosing the country from the atlas. Review in the
  console (`2459cc7`): the Borders screen, date first, consent trail shown, a photograph taken back with
  a reason.
- **Retention — ANSWERED.** `field_evidence` lands in the only bin whose clock starts at UPLOAD: ninety
  days, then the words remain and the bytes do not, because an observation has no lifecycle event to
  wait for. And taking a photograph back DELETES it at once, leaving a tombstone — the first version only
  unlinked it, and driving it showed the bytes still answering 200.
- **Who reads them back — ANSWERED.** The uploader and staff, which is what the media store already
  enforces (owner or operator), and the review screen is staff-only to match.
- **Build:** an observation carrying its tier, jurisdiction, subject, date and optional photograph; rumour
  refused at intake; ageing derived from the date the way papers are; **positive observations enforced by the
  shape of the form**, so that "they asked me for X" is expressible and "X is no longer required" is not.
- **Screens:** capture on the driver's and the shop's phone at the moment it happens, because a form that
  waits until the evening collects nothing; review in the console; and for readers, the date and the tier
  shown before the content.
- **Gate:** an observation cannot be recorded without saying who was standing there; an entry from last year
  reads as last year's without anyone marking it stale; a disputed entry is distinguishable from the entry it
  disputes.

**We will not build duty calculation or HS classification.** A tariff code determines the duty rate, it is
jurisdiction-specific and it is regulated advice. A wrong code is expensive for the trader and the liability
lands on the importer of record, not on us. Record the entry reference the broker filed, and let the broker
own the classification. This is the same line the project already holds on disposal: a legal shape per
jurisdiction is not a product decision.

## 11. Open

- **Who is billed duty under DDP** when no sister is the importer of record? The term says the seller pays.
  The seller is a store, not us, so this only reaches our books where the network performs the clearance and
  recharges it. That is the case §5's presence floor is meant to catch, and it needs confirming against the
  money model rather than assumed.
- **A receiver with standing may not be an identified party.** Under a C term the claimant is the receiver,
  but a counter booking can have a walk-in receiver with no account and no verified phone. Standing without
  identity is unsolved.
- ~~**Photographs of official documents** may themselves be controlled in some jurisdictions.~~
  **ANSWERED by the user, 2026-09-20, and built (`67343f4`):** *"cl5 is by default off because it's
  correct that we cant just hold photographs of official documents. It needs two gates, one by the sister
  sbg operator and another one by the person who uploads his docs. we must state that they should upload
  docs with sensitive numbers blacked out."* The answer is better than the question was, because it does
  not wait on one lawyer for all jurisdictions: it makes the jurisdiction the unit. **`fieldEvidence` is
  a presence capability NO level grants** — off at `established` too — so the sister operating in a
  country switches it on there and nowhere else, through CA2's two people. The person's gate is given on
  the upload itself against a VERSIONED notice, kept verbatim beside their agreement. Where either gate
  is shut the observation is still recorded, as `told` rather than `evidenced`; the tier is derived,
  never chosen. **Retention and who may read them back are still the open part** — an evidenced
  observation can be stripped of its photograph today, and nothing expires one on a clock.
- ~~**A disputed observation has no adjudication.**~~ **CLOSED by PRE and reused twice since.** A dispute is
  now its own dated, attributed account beside the first — on a road hazard, and on a customs hold in CL4
  item 1. The deliberate part is that nothing adjudicates it: both accounts stand and a reader weighs them.
- ~~**An agent's page is reachable only if you know the handle.**~~ **CLOSED by CL6 — see below.**
- **Language.** Observations will arrive in Swahili, Amharic and French. The real translation pass is still
  deferred, and a dated note nobody can read is not knowledge.

## 12. Related

- `05_engineering/consignment_note.md` — the note and its boxes; governs §4.
- `05_engineering/presence_ladder.md` — capabilities per jurisdiction; governs §5.
- `05_engineering/country_activation.md` — the catalogue precedent and papers verified by a second person.
- `05_engineering/conversations.md` — where a sender and a carrier already talk, and where a disputed
  observation would surface.
