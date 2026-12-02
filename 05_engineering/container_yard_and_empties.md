# The box as an asset: interchange, the clock, and the return leg

> Status: **Y0 TO Y4 ARE BUILT AND DRIVEN. Y5 (the water leg) is design only.** Written 2026-09-18, straight after CL7 (`2d54ae1`, `ba9a11e`)
> put real container types into the model, because the user's response was that this forces the question:
> *"this means we must elaborate about container yard management."*
>
> **Four questions this note opened with were answered by the user on 2026-09-18, and two of those answers
> changed the design rather than confirming it — see §7.**
>
> Scope: what happens to the CONTAINER, as distinct from what happens to the cargo inside it.
> Related: `clearance_and_field_knowledge.md` §CL7 (the box's type), the load-carriers note (the same trap
> one tier down), `parcel_trunk_model.md` (custody events), `presence_ladder.md` (what a country can settle).

## 1. Why this follows from CL7, and is not a new appetite

CL7 taught the system what kind of box a consignment is in: an ISO 6346 code, resolved to a height, a
roof, the bodies that can carry it and the gear that lifts it. That was about **carriage** — can this
truck take this box under that bridge.

It also, unavoidably, introduced an asset the system does not own and has never tracked. A container is
**a shipping line's property, on loan, with a clock running on it.** And the thing that starts the clock
is the leg we mint: the moment `mintRoadLeg` sends a box out of the terminal gate, somebody's free days
begin burning.

Today the system does this and then forgets the box entirely:

- **The clock is invisible.** A consignment records `containerNo` as free text and nothing else. An
  importer discovers detention on an invoice, which is the two-weeks-at-customs story wearing different
  clothes: the cost was knowable in advance and nobody said it.
- **THE RETURN LEG DOES NOT EXIST — AND IT IS USUALLY NOT EMPTY.** A laden leg inland implies a leg back
  to a nominated depot, and that leg carries cargo whenever there is cargo going portward, because a box
  is a dry, lockable, weatherproof body (§4c). We model the first leg and not the second, so no driver is
  ever offered it, the agent arranges it out of band, and the freight board — whose whole subject is
  repositioning (FB3a) — is blind to what is a large share of real container haulage demand.
- **Nobody can say where the empties are**, which is the question a haulier asks first in the morning.
- **Condition at handover is unrecorded.** "You damaged my box" against "it was like that when we took
  it" is a dispute with no evidence, and this codebase already built exactly the machinery for that
  argument twice (securement photos at pickup; the road-hazard accounts).

None of that is a new ambition. It is the bill for a modelling decision already taken.

## 2. The distinction that makes it tractable: THE BOX IS NOT THE CARGO

Two lifecycles ride one journey, and they are **not** the same shape:

| | the cargo | the box |
|---|---|---|
| owner | the importer (the goods are theirs) | a third party — the line, or a lessor |
| ends at | delivery | a return to a nominated depot — or a sale, because boxes are traded (§4b) |
| our record of it | the consignment, the papers, the road leg | nothing |
| what a delay costs | the importer's own time | a charge to the importer from somebody else |

They meet at **stripping** — the moment the goods come out — and part company immediately: the cargo is
done, and the box has a second journey to make — often not an empty one (§4c).

**Everything below is about the second journey.** The parcel trunk model already says custody is primary
and that fees follow custody EVENTS; this is that model applied to an asset rather than to goods, which is
why it needs no new architecture — only a second subject.

## 3. WHAT IS NOT OURS, and must not become ours

The same line this project keeps drawing, in the same place:

- **Terminal and yard operations.** Stacking plans, yard slots, crane sequencing, gate queue management.
  That is a Terminal Operating System's job. We run no ports — the design note for CL2a says `destPort` is
  a label a person types, and that stays true. **"Container yard management" in the industry sense is
  somebody else's software, and we should not build a worse copy of it.**
- **The line's fleet strategy.** Which boxes go where, global repositioning, leasing. Not ours, not
  observable to us, and not useful to the people we serve.
- **DEMURRAGE AND DETENTION TARIFFS.** This is the duty line exactly: we do not compute somebody else's
  charge. The penalty for being wrong lands on the importer, the rate is in a contract we have never seen,
  and a number we invent would be relied on. **We carry the free days the importer tells us they have, and
  count down. The charge is between them and the line.**
- **Certifying a box fit for a cargo.** CL7 already refused this for tanks and the same holds here: a CSC
  safety-approval plate has a date on it and we can carry the date, but fitness is not our verdict.

## 4. WHAT IS OURS, and is forced by what we built

### a) The box as an entity — DERIVED, never registered

Keyed by its container number, which is globally unique by design (owner code, serial, check digit) and
already on the consignment as free text. **Created lazily the first time somebody names one**, exactly as
a clearing agent is a company that has been appointed and a handle falls out of a verified name. No
registration form, no onboarding, nothing to keep in step.

And with it, the cheapest honest win available: **the ISO 6346 CHECK DIGIT.** `MSCU1234567` carries a
mod-11 check digit precisely so a mistyped number is detectable, and today we accept anything. A wrong
number is a box nobody can trace, a clock nobody can stop and a dispute nobody can settle. This is the
same argument as validating a UN number's shape and never its choice: we check the arithmetic, not the
box's existence.

**The entity must NOT belong to a consignment**, and that is now a requirement rather than hygiene. The
user's second answer settles it: *"if it becomes an object of new minted freight, even domestic, we take
it."* A box can therefore appear on a domestic load with **no import behind it at all** — somebody moving
a box they bought, or hauling inside one because it is dry and lockable — and a record owned by a
consignment could not hold that case, never mind the same box coming back next month under another one.

**The CSC plate date is carried — decided by the user 2026-09-18.** A safety-approval plate has a date on
it, the date is cheap to hold, and it is useful to a haulier who is about to be refused at a gate. We
carry it and **state nothing about it**: the plate's date is not our verdict on whether the box is fit,
which §3 refuses.

### b) Who owes the return — and the three ways a box stops being ours to watch

**The booking agent owes the return.** The user's first answer, from their own experience, and we can know
it without asking anybody: the appointment is already recorded, so the party who booked the box is
derivable rather than typed. The importer still sees the clock, because the charge lands on them, but the
obligation has a named holder — and a clock with no named holder is a number that annoys everybody and
moves nobody.

Then the part that overturns this document's first draft, which quietly assumed every box goes home:

> **CONTAINERS ARE TRADED GOODS.** *"In the real world containers are demanded objects and are very often
> sold in the market and are never returned."*

So a return is one ending out of three, and the model has to hold all three or it will be wrong about an
ordinary case rather than an edge one:

| ending | what it means | what the clock does |
|---|---|---|
| **returned** | handed back at a depot, interchange recorded | stops, with a date |
| **bought** | sold on, or bought out of the line's fleet | never starts, or stops on the fact |
| **out** | still out, and somebody owes a return | runs |

### c) The return leg as a REAL LOAD — and it is very often NOT empty

The piece with the most value and the least new machinery, and the user's first answer sharpened what it
is. A box travelling back toward the port is **a dry, lockable, weatherproof body**, so it gets used:

> *"They are also used to carry freight to the direction of the port to keep cargo secured — theft, rain
> or whatever."*

Which is why this is a freight slice and not a logistics-admin one. The leg back is a load: origin where
the box was stripped, destination the depot or the quay, and **cargo whenever the market has something
going that way.** A driver can be offered it, a haulier can triangulate it against a laden leg coming the
other way, and the board — whose whole subject is repositioning (FB3a) — stops describing half the work.

**It also answers trap 2 in the best possible way.** A repositioning leg with no revenue is a leg no
driver wants, and the answer is not a subsidy but a market, which is the thing we already run. The empty
case remains, because sometimes there is nothing to carry, so the leg carries cargo *or it does not* — and
only the honest version of that is publishable: an empty leg must say it is empty rather than be dressed
up as freight.

### d) The interchange record — the EIR, with photographs

Condition at gate-out and at gate-in. The machinery exists three times over:

- a **media kind** and retention bin, as `hazard` and `securement` already are;
- the **account pattern** from the road map's disputes — attributed, both sides recorded, a dispute added
  beside rather than instead, never erased;
- the **claim** shape, for when the argument is about money.

A box handed over with a hole in it and no photograph is a dispute the importer loses by default, and
photographing it is the one thing a driver can do in thirty seconds at a gate.

### e) Where the empties are — A REGISTER A YARD OPTS INTO, and we hold nothing

The user's third answer, and it is a better shape than the derived count this document first proposed:

> *"We don't hold empties, but what's up if we keep a register of where they hang around, if a yard wants
> a network where they can actually be registered."*

**We take no custody and no responsibility** — that part of §3 does not move. What we offer is the one
thing a yard cannot build for itself: being **findable**. A yard opts in, says which boxes are hanging
around, and a haulier's first question of the morning has an answer.

Two sources, and **they must never be added together into one number**:

- what the yard **says** is there — a claim, attributed and dated, exactly as an agent's advertisement and
  an importer's free days are claims;
- what we **derived** — boxes whose last recorded movement ended at that yard.

The first can be stale and the second can be incomplete, and a reader who cannot tell which is which has
been handed a false inventory. `basis`, as on the agent record, already says this in the codebase's own
words. The presence ladder's shape then applies unchanged: a yard is **observed** before it is
**registered**, and registered long before anything settles with it.

### e1) "Yard management is mainly about smart planning" — the user, 2026-09-19, and they are right

That is exactly what a terminal operating system is for, and it is exactly why the layout is not ours.
Worth setting out properly, because "we don't do that" is not an argument.

**WHAT PLANNING IS ACTUALLY MADE OF.** One question, asked forty times a day: *where do I put this box so
that I do not have to move it twice?* A box buried under three others when its truck arrives costs two
lifts, a machine and twenty minutes at the gate. Answering it well needs three things:

1. **The yard's geometry** — blocks, rows, tiers, the aisles a machine can turn in, and which ground will
   take a four-high stack.
2. **The rules that bind a slot to a box** — a reefer needs a powered row, dangerous goods need
   segregation distances that differ by class and by jurisdiction, tier weights and ground bearing limit
   what may sit on what, and the equipment on site decides how high anything can go at all.
3. **The departure order** — which box leaves next, and to whom.

**(1) AND (2) ARE A MODEL OF SOMEBODY ELSE'S PHYSICAL SITE, AND WE CANNOT HOLD THEM HONESTLY.** We have
never seen the yard. We do not know what machine is on it this week, what the ground is, or which class of
dangerous goods the local rule separates by how many metres. And the failure mode is not an inconvenience:
a segregation distance we got wrong, or a tier over its weight, is the kind of advice that hurts somebody.
This is the same line CL7 drew when it refused to certify a tank fit for food — we carry the papers, we do
not issue the verdict — and the same one §3 draws around demurrage tariffs.

**(3) IS THE ONE PIECE A YARD CANNOT GET FOR ITSELF, AND WE ALREADY HOLD IT.** Y2 put the leg home on the
board, so we know which boxes are on their way to a depot, whether a driver has claimed them, and whether
there is anything inside. A gate man with a notebook cannot know what is coming today. We can tell them —
and that is the planning input, not the plan.

So the seam is drawn where it is honest rather than where it is convenient:

| | theirs | ours |
|---|---|---|
| geometry, rows, tiers, stacking | ✔ | |
| which slot this box goes in | ✔ | |
| what is standing here now | they say it; we record it in **their own words** | |
| what is on its way here, and when | | ✔ derived from the legs |
| which boxes are due back to a line | | ✔ the clock |

**WE RECORD A POSITION; WE NEVER ASSIGN ONE.** "C-12, third row" is the yard's own handwriting, kept so a
haulier can be told where to drive and a gate man can find the box. It is a label, not a coordinate in a
model we pretend to hold — and the distance between recording and assigning is the whole of the argument
above.

**AND THE YARDS IN THIS NETWORK'S MARKETS ARE NOT TERMINALS.** Mombasa has a terminal operating system and
wants nothing from us. An inland empty depot outside Nairobi has a fence, a gate man and a notebook, and
what it wants from a network is to be findable and to know what is arriving before it arrives. Building a
worse copy of Navis for that yard would help nobody; telling them three boxes are coming today, two of them
empty, is worth something on the morning it happens.

Still never: a yard map, a stacking plan, a slot allocation.

**AND THE ENTRY IS THEIRS.** A finder whose own words are "ring them" and which prints no number is half a
finder, which is what Y4 shipped at first. Every company now writes its own card — who to ask for, the
numbers, the email, the site, where the gate is and when somebody is there — and there is ONE card per
company, read by the yard finder, the clearance directory and the public page. Shapes are checked and
choices are not: we never ring it, write to it or open it, and the sentence saying so travels with it.

### f) The water leg — a binnenvaartschip is not a truck

The user's second answer carries a second thing with it, and it is a leg type this system does not have:

> *"In the Netherlands containers also travel in what we call binnenvaartschepen — a unique leg. If it
> travels via us, it could be settled via us."*

Rotterdam and Antwerp move a large share of their boxes inland by barge, and that leg is not a road leg
wearing a boat:

- **the carrier is a vessel operator**, and the leg is **scheduled rather than offered** — no spot-claim
  moment, no driver-hours regime for us to invent, no detour geometry;
- **the stops are quays**, which the model already tolerates: `destPort` is a label a person types;
- **the constraint is an air draft** — and this is the reusable part. A barge's problem is the height of a
  stack of boxes under a fixed bridge, which is **deck height plus load height against a clearance**: the
  exact arithmetic `checkRoute` already does for a road, where the stack plays the part of the load. That
  makes this slice smaller than it looks.

**Settlement follows the presence ladder and needs no new rule.** Where a country is established, a barge
leg settles like any other leg; where a country is only matched, we settle nothing anyway — which is what
the user's parenthesis says: *"matched countries are exception anyway."*

## 5. THE TRAPS — five of them, and the first was already written down

**1. EMPTIES HAVE NO OWNER.** The load-carriers note recorded this exact trap for pallets and trolleys,
and a container is the same trap one tier up with a **third** case the note's fork does not cover:

> A bakery's crate is a SHIPPER module, round-tripping to them. A pallet at a hub is a HUB carrier,
> fungible, home wherever it is useful.

A line's container is neither. It is **a third party's asset**, home is a depot the LINE nominates, and
that nomination can change mid-trip. Get this wrong and empties drift with nobody owed them.

**2. A RETURN LEG WITH NO REVENUE MUST STILL PAY THE DRIVER** — answered by §4c rather than by a subsidy.
The portward leg is a load like any other, and the genuinely empty case must be **published as empty**
instead of being dressed up as freight.

**3. THE FREE-DAYS FIGURE IS A CLAIM.** It comes from a contract we have not seen. Carried and attributed
like CL6's advertisement, never as something we checked — and the countdown must say whose number it is.

**4. THE BOX'S CLOCK MUST NEVER GATE THE CARGO.** The goods are the importer's and are delivered when they
are delivered. An overdue box is a separate, later obligation between two other parties. Holding somebody's
goods for a paperwork clock would be the parcel-trunk rule broken at container scale: *the sender owns the
shipment, the receiver owns the goods, the network only holds custody.*

**5. A BOX THAT WAS SOLD IS NOT OVERDUE.** The new one, and it falls straight out of §4b. Boxes are bought
and sold, and a single "not returned" state would raise an alarm against somebody who owes nothing at all.
The ending is recorded as **a fact** — returned, or bought — and the clock stops on the fact, **never on a
dismissal**: an alarm a person can wave away teaches them to wave away the next one, and the next one is
the detention bill this was built to prevent.

## 6. The slices, in the order they should be built

- **Y0 — SHIPPED 2026-09-18, driven.** The check digit, the box as an entity derived from its number, and
  the CSC plate date carried with nothing said about it. `container-box.ts` holds the arithmetic and
  `container-box.service.ts` the lazily-created entity, owned by no consignment. A number whose digit does
  not add up is refused with the digit it should have been; the shape, the fourth letter and the check
  digit are three different sentences.
- **Y1 — SHIPPED 2026-09-18, driven.** The two clocks, the three endings, the booking agent as the holder
  of the obligation, free days as an attributed claim, a due date derived and never stored, and a warning
  to BOTH parties three days before it. **No money anywhere, asserted by a test.** The out-gate is the
  road leg's own pickup, which the drive proved end to end: a minted leg is not a gate, and the box left
  the terminal when a driver actually took it. **What building it turned up:** a claim recorded against
  the clock that is not yet running rendered as "nobody has said how many free days" to the person who
  had just said it — the console showing a state it did hold, again. Every claim is now on the screen,
  with a line saying which clock it belongs to.
- **Y2 — SHIPPED 2026-09-18, driven.** The leg home is a load on the same board as any other: posted from
  where the box was stripped (derived from the laden leg's own destination), to the nominated depot, laden
  or empty — and an empty one is marked `emptyRun` on the board and in the driver's list rather than
  dressed up as freight. The weight is asked for and never invented, because an empty box is not a light
  one. **And the symmetry closes the clock: the laden leg's PICKUP out-gates the box, the leg home's
  DELIVERY records the return.** Neither is a date anybody types. A person's own account still wins,
  because a box can go back without its leg being ours.
- **Y3 — SHIPPED 2026-09-19, driven.** And the evidence turned out to exist already: the freight flow
  demands a securement photograph at pickup and a delivery photograph at the depot, and on a container leg
  what the driver takes over IS the box — so both gates are DERIVED from photographs somebody already
  took, marked as derived, with the driver's reservations quoted. A party adds their account beside,
  never over, and nothing adjudicates two that disagree. **The half that matters is who may look:** the
  driver owns those bytes, so the read is widened by exactly the width of the record — this box, this
  spell, these two parties, with the citation itself as the permission.
- **Y4 — SHIPPED 2026-09-19, driven.** A yard opts in the way an agent advertises; its register keeps the
  yard's claim and our derivation apart and never totals them; the position is recorded in the yard's own
  words and never assigned (see e1); the finder is alphabetical and carries counts rather than container
  numbers; and a box lands on the yard's list BY ITSELF when a leg home that named that yard is
  delivered. **Inbound is the planning input** — what is coming, and whether it is empty.
- **Y5 — the water leg.** Independent of Y0–Y4 and the largest of the six: a leg whose carrier is a
  vessel, whose stops are quays, and whose height check is the road one over again.
- **Never — yard slots, stacking plans, gate queues** (§3), and never a demurrage tariff.

Y0 to Y4 are done. What is left is **Y5** (the water leg), independent of all of it.

## 7. Decided by the user, 2026-09-18

All four questions this document opened with are answered, and two of the answers changed the design
rather than confirming it.

1. **Who owes the return:** the **agent who booked the box** — §4b. And the correction that matters more
   than the answer itself: **containers are traded, sold, and often never returned**, so "returned" is one
   ending of three and a sold box is not overdue (§4b, trap 5).
2. **Is a repositioning leg ours:** yes, and wider than the question asked — *"we must follow real world
   hardiness"*. A box that becomes the object of newly minted freight is freight, **including a domestic
   load with no import behind it** (§4a); the portward leg is usually **laden**, because a box is a secure
   body (§4c); and the **binnenvaartschip is a leg of its own**, settled through us where presence allows
   (§4f).
3. **Do we hold empties:** no — **a register a yard opts into**, so a yard can be findable without us
   taking custody of anything (§4e).
4. **The CSC plate date:** carried, with nothing stated about it (§4a).

## 7a. A professional yard — decided by the owner, 2026-12-02

The owner: *"professionalise the yard"*, and of the four parts offered, all four: **the gate book, stock by type,
release and visit, the yard profile.** §3 and §e1 do not move: still no yard map, no slot allocation, no stacking plan;
where a box stands stays the yard's own words.

- **Part 1 — stock by type, and the gate book. BUILT 2026-12-02.** A box in a yard carries its ISO size and type
  (selected from the standard's tables, `container-type.ts`), whose it is (the line or owner, the yard's words) and
  its state (`sound`, `damaged`, `repair`). It comes in and goes out through a gate (`EmptyDepotService.gateIn` /
  `gateOut`; `POST sbg/depots/:entityId/gate/in` and `/gate/out`): each move dated, with the truck plate, the
  driver, who it came from or went to, the state at the gate, a note and up to four photographs. Refused before
  anything is written: a bad number, an unknown type, no state said, a box already standing there, a box not standing
  there, a photograph we do not hold. The gate book is added to and never edited; it is kept a month to a list
  (`empty-depot-gate`, keyed `yard|YYYY-MM`), the register carries the latest twenty, and one month is read at
  `GET sbg/depots/:entityId/gate?month=`. A photograph is read only where that yard's book cites it
  (`GET …/gate/photos/:mediaId`, not found otherwise). A correction (`say`) keeps what it does not mention and is
  not a move through the gate. **Stock is counted by type, line and state and never added into one total**
  (`stock` on the register and on the finder's row); the finder answers `?type=45G1&line=…`. Counts travel; container
  numbers still never leave the yard's own register. Screens: the Yard screen of the Business app and the console
  (`YardGate.tsx`: "Gate in", "Gate out", "Correct", "Gate book", the stock lines, a type filter on the finder), the
  yard's sheet, and the Fleet app's yard sheet and search.
- **Part 2 — the yard profile. BUILT 2026-12-02.** The yard says what it offers (`EmptyDepotService.setProfile`,
  `POST sbg/depots/:entityId/profile`): the lines whose boxes it takes (its own words, up to twenty), its services
  (`storage`, `repair`, `cleaning`, `reefer_check`, `survey`), its lifting equipment (`reach_stacker`, `forklift`,
  `crane`, `side_loader`) and whether it `buys` or `sells` boxes. The whole profile each time; a word on no list is
  refused and nothing is kept. Its own claim, never checked. Kept apart from the entry (`empty-depot-profiles`), so a
  yard that lists itself again keeps it. On the register and on the finder's row; the finder answers `?service=`.
  Screens: "Say what your yard offers" on the Yard screen, the yard's sheet, the Fleet app's sheet and search
  (`YardProfile.tsx`).
- **Part 3 — release and visit. BUILT 2026-12-02.** A haulier — a company or a fleet, under its own name taken from
  the sign-in — announces a visit before driving (`DepotArrivalService.announce`, `POST sbg/depots/:entityId/arrivals`):
  to `collect` or to `return`, the box type, the line's release reference (typed, never checked by us), the truck plate,
  the driver and the time. Refused before anything is written: a yard off the list, the yard to itself, an unknown
  purpose or type, no truck, a time that is no time, is past, or is more than 30 days ahead (`ARRIVAL_AHEAD_DAYS`).
  The yard answers once (`…/arrivals/:id/answer`): yes, or no with its reason; its gate ticks an accepted visit off
  (`…/done`); the haulier may call its own visit off while it is ahead (`POST sbg/depot-arrivals/:id/cancel`) — somebody
  else's is not found. A visit nobody ticked off reads as `missed` a day after its time (`ARRIVAL_MISSED_HOURS`),
  worked out on the read and never stored. Notices: the yard is told of a visit and of one called off (`yard_arrival`),
  the haulier of the answer (`yard_arrival_answered`; a fleet's opens Sites, a company's opens Yard). **What it is not:**
  a slot booking (we assign no time and no place — the yard says yes or no to the time the haulier named), a release
  order (the reference is the line's), or custody (a visit ticked off moves no box; the gate book does). Screens:
  "Announced visits" on the yard's own screen (`YardArrivals.tsx`), "Announce a visit" on a yard's sheet in the
  Business app and the console, and in the Fleet app's yard sheet (`YardVisitPlan.tsx`), where the kinds offered are
  the ones that yard says it holds.

- **A visit and the gate, linked. BUILT 2026-12-02** (the owner: "fix them all as recommended"). On an accepted visit the
  yard taps "Gate in for this visit" (a return) or "Gate out for this visit" (a collection): the gate form opens with the
  truck, the driver, who is coming and the type already filled in, and for a collection the yard first says which
  container leaves — of the type asked for, where it holds one. The move carries the visit (`GateMove.arrivalId`,
  `DepotGateDto.arrivalId`), and the server asks whether the visit may be ticked off BEFORE the move is written
  (`DepotArrivalService.requireAccepted`), then ticks it off. So no move stands in the book for a visit that was not
  accepted, and one visit carries one move.
- **A time outside the yard's hours is said, never refused. BUILT 2026-12-02.** Where a yard gave visiting days, hours
  or closed dates on its entry, a haulier typing a time outside them is told before announcing (`outsideVisitHours` in
  `shared/visitHours.ts`, the same rules as the server's `visitWindowOn`): the hours are the yard's own claim, the
  yard still answers, and a yard that gave nothing to judge by says nothing. The time typed is read on the yard's own
  clock: a haulier names a time at the yard.
- **The yard sees it too, the reference travels, and the book goes out as a file. BUILT 2026-12-02** (the owner: "fix them
  as recommended"). On the yard's own list a visit still ahead (asked or accepted, not missed) whose time is outside the
  yard's hours carries the mark "Outside your hours" (`clockStamp` + `outsideVisitHours`, the moment read on the reader's
  clock: the yard's people sit at the yard). The release reference a haulier gave is put in the gate form's note when the
  form opens from the visit, and stays the gate's to correct. Under the gate book a button downloads one month — the
  month chosen, else the newest — read again whole from the server and written by the shared `toCsv`, so a cell that
  begins like a formula stays text. No new route.

## 8. Still open

- ~~**What a yard is, in the entity model.**~~ **ANSWERED BY Y4:** a depot is a COMPANY that says it holds
  empties. No fifth participant type — the same shape as a clearing agent, who is a company that has been
  appointed rather than one that applied.
- ~~**Who may correct a register entry** a yard got wrong.~~ **DECIDED BY THE OWNER, 2026-12-02:** *"Both can
  correct it. However the status can be overriden by the Yard."* So a haulier who drove there and found nothing
  may correct the entry, under their own name, beside the yard's; and the yard has the last word on the status:
  its own statement, made after a haulier's correction, stands over it. Both stay on the record, attributed.
  **BUILT 2026-12-02:** a company that is not the yard gives one account per yard (found nothing, or found it closed),
  shown on the finder and on the yard's register; the entry then reads "a visitor found otherwise" until the yard says
  again that it holds empties, which marks every account answered and keeps it (`EmptyDepotService.visit` / `confirm`,
  `POST sbg/depots/:entityId/visits` and `/confirm`; the Yard screen of the Business app and the console). **Also built 2026-12-02:** the yard is told in its bell
  (notice kind `yard_account`, opening its Yard screen), and the Fleet app lists the yards under Sites, with a button
  that rings the yard and the same "I was there" form — a fleet's account goes under the fleet's own name. Whoever gave an
  account is told when the yard answers (`yard_answered`). **An unanswered account stops counting after 20 days**
  (the owner, 2026-12-02: "20 days and stop counting is fine"; `VISIT_COUNTS_DAYS`): still shown, marked old, worked
  out on each read and never stored. The yard is rung by a button; its number is not printed. **How often a yard answered is shown as a count**
  (the owner, 2026-12-02: "fix as recommended"): the accounts it answered in the last 90 days (`ANSWERS_SHOWN_DAYS`,
  `answered90`), on its register and on the finder, with no judgement beside it. The times are kept in their own list
  (`empty-depot-answers`), because a company's newer account replaces its older one and the count must not shrink.
  The saved contact card still carries the number: saving a contact is the person's own act. **A visitor who found
  empties may say so** (the owner, 2026-12-02: "fix what you can"): a third finding, `empties`, beside `nothing` and
  `closed`. It stands beside the yard's words, questions nothing (`questions()`), is never marked answered and is not
  counted among the accounts the yard answered. The yard is told of it like any account.
- **Whether a barge leg needs a schedule concept** at all for a first version, or whether a sailing is
  simply a load with a fixed departure that the market cannot bid on.
