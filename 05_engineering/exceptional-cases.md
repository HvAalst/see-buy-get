# Exceptional cases: decisions common practice cannot settle

These cases came up while writing the lessons and fixing what the writing found (14 December 2026). Each one needs the owner's word: it depends on money, policy or law, and the networks we compare ourselves with differ on it. Nothing below is built until it is decided. What the system does today is said first, so each case can be read on its own.

Legal questions go to the lawyer from the console (*Setup › Legal*). Where a case also has a legal side, its L number is given.

---

## E1. The shop's equipment deposit

**Today.** Staff can mark that a shop paid its refundable equipment deposit (`AgentService.recordDeposit`, from a staff-only route). It is only a mark:
- no amount, no money and no entry in the books;
- no way to pay it back;
- not shown anywhere, in the Shop app or in the console.

The "Your shop's money" lesson says only that it is not part of the balance.

**To decide.**
- Is a deposit charged at all?
- If so: how much, in which money, and paid how? Is it taken from the first top-up, or paid on its own?
- When is it paid back, and for what may it be kept (equipment not returned, damage)?

**Why common practice does not settle it.** Some networks ask a deposit for a scanner or a starter kit; others lend the kit or sell it. It is a commercial choice per country.

**Recommendation.** Until decided, no deposit is asked and the mark stays unused. If one is asked, keep it in the books as a liability of the country's company, apart from the float, with its way back shown to the shop.

## E2. A shop taking money out of its balance

**Decided 2026-12-15 (the owner: "on E2 your recommendation").** A shop may take out what stands above zero in its balance (never the credit), to the payout number its country's way of paying supports, once a day; switched on per country. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.** A shop cannot withdraw from its balance. What it earns stays in it, and a shop is refused a payout number ("a shop is paid into its float"). The exception is a country where a partner pays, and there the partner pays.

**To decide.** May a shop withdraw what it earned, above what it needs to keep scanning? In which countries, how often, and from which amount up?

**Why common practice does not settle it.** It is how the shop is paid at all: a choice about cash flow and the money rails per country (see the rule "payout differs per country").

**Recommendation.** Allow a withdrawal of what stands above zero (never the credit), to the payout number the country's rail supports, once a day. Decide per country.

## E3. A ceiling on a hub's receiving fee

**Decided 2026-12-15 (the owner: "We need receiving fee limits indeed for units. That means we also need a fee set per unit and not just per bag.").** The country's company sets a list figure per kind of unit received (pallet, carton, cage, sack), beside its figures per parcel and per bag; a hub's receiving fee above the same multiple of it waits for staff, as its other fees do. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.** A hub sets its own sort fee and its own fee for a bag passed on unopened. Above a multiple of the country's list figure (1.5 by default), staff approve them first. A hub's fee per unit received in bulk (`HubArrivalService.setBulk`) has no ceiling, because the company's list has no figure for receiving to measure one against.

**To decide.** Should receiving fees have a ceiling? If so, what list figure per kind of unit (box, pallet, …) per country, and the same multiple?

**Why common practice does not settle it.** A ceiling needs a starting figure. Only the country's company can set one, and there is none.

**Recommendation.** Add receiving list figures per kind of unit to the company's amounts, and apply the same multiple and the same staff approval.

## E4. Who pays the fee for a bag passed on unopened, and is it held at the price sold?

**Decided 2026-12-15 (the owner: "per recommendation").** The pass-on fees on a parcel's route are in its price, paid by the sender, and held at the price sold, as the sort fee is. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.** A hub is paid its fee for a bag passed on unopened at the fee in force on the day the bag passes (`passOnFeeOf`). Only the sort fee is held at the price the parcel was sold at (`stopFees`). The parcel's price does not seem to include the pass-on fees.

**To decide.** Who pays the pass-on fee: the sender in the parcel's price, the network out of its margin, or the next hub? Is it held at the price sold, like the sort fee?

**Why common practice does not settle it.** It is the money model (mother and sisters, platform fee on top). The owner's rule "a hub is paid its own fee" says what the hub is paid, not who bears it.

**Recommendation.** Put the pass-on fees on the route into the parcel's price, and hold them at the price sold, as the sort fee is.

## E5. A criminal record, for shops, hubs and drivers (with L95)

**Decided 2026-12-15 (the owner: "turned on per country if it is required to do so").** Asked only in a country where it is required: a country setting, off by default. Where on, shop owners and hub owners declare at sign-up, and a driver is let in after the check is ticked. L95 still says where it is required. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.**
- **Shops.** A shop's owner ticks "I have no criminal record, and SeeBuyGet may check it". Nothing checks it, and no certificate is kept.
- **Hubs.** A hub's counter is made with the mark already set, though a hub's sign-up never asks.
- **Drivers.** A driver on a motorcycle or larger is let in only after staff tick the check, or their fleet ticks it for its own driver. How the check is made is not set anywhere.
- **Correcting a tick.** A tick cannot be undone. A driver is taken off the road by a stop, with why.

**To decide.**
- Whether to ask at all, per country (L95).
- Whether a hub's owner declares too.
- Which check staff make for a driver per country, and whether a certificate is seen.
- Whether the words "SeeBuyGet may check it" stay.

**Why common practice does not settle it.** It is law per country first (L95), then policy.

**Recommendation.** Wait for L95. Meanwhile, have a hub's owner declare at sign-up as a shop's does, rather than set the mark for them.

## E6. A shop's opening hours after it was let in

**Decided 2026-12-15 (the owner: "8 working hours for 5 days is also common but it should not drop below it. Better practice would also be to plan vacation period in advance. never close automatically.").** A shop is open at least 5 days a week, at least 8 hours on each, to join and to stay: hours below that are not accepted. A closure (a holiday) is planned in advance. A shop is never closed automatically. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.**
- A shop must average 10 open hours a day to join, checked at sign-up and when staff let it in.
- After that, `AgentService.setHours` checks nothing: an approved shop can drop below 10 hours and nothing notices.
- An "average open day" counts only the days it opens, so a shop open one long day a week passes.

**To decide.** Is the 10-hour rule a condition of joining only, or of staying? Is it measured per open day, or across the week?

**Why common practice does not settle it.** It is a service promise to senders and receivers, and the networks differ (some ask six days a week, some set hours per area).

**Recommendation.**
- Measure across the week: at least 60 hours, and open on at least 5 days.
- When a shop changes its hours below that, tell it at once and tell vetting staff. Never close it automatically.

## E7. Returns a buyer asks for, and return offers to stores

**Decided 2026-12-15 (the owner: "as per recommendation").** Return offers to stores are switched on in a country once its rule for unclaimed goods is known (a parcel given up or with no answer is offered back too); the return a buyer asks for is built to the design of 6 September 2026. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.**
- The return a buyer asks for is not built.
- Return offers to stores (`ReturnService.sweep`) are built but switched off, and nothing calls them.
- A parcel nobody collects goes to the staff "Awaiting disposal" list: since 14 December 2026, also when its receiver never answers.

**To decide.** The owner's design of 6 September 2026 lets the vendor decide two things:
- who pays a return they ask for;
- above what goods value they want an uncollected parcel back.

To decide now:
- switch the offers to stores on, and in which countries;
- whether a parcel marked "given up" or "no answer" is also offered back to its store, once the offers are on;
- build the return a buyer asks for.

**Why common practice does not settle it.** Each answer is a commercial choice that belongs to the store, and a country's rules on unclaimed goods (holding time, notice, disposal) differ. That is legal, per country.

**Recommendation.** Switch the offers to stores on once a country's disposal rule is known. Build the buyer's return to the design of 6 September 2026.

## E8. What staff do with a parcel on the "Awaiting disposal" list (with L20)

**Decided 2026-12-15 (the owner: "give a tick list for every country that is in the process of activation").** Each country being switched on has a tick list in the console; its rule for unclaimed goods (how long kept after notice, the notice, what is done, what the shop does with a closed box) is one of its items. Until it is ticked, the recommendation above holds. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.** Staff close a parcel on the list, and the shop is paid for the days held. Since 14 December 2026 the shop is told on its bell when that happens, and what it was paid. What happens to the box physically (kept, given to charity, destroyed, sold) is not said anywhere, so the shop's notice and help cannot tell the shop what to do with it. The goods stay the buyer's.

**To decide.**
- The rule per country: how long it is kept after notice, what notice is given, and what is done with it.
- What the shop does with the box once staff close it: hand it to a driver for the hub, keep it until staff collect it, or something else. Once decided, the shop's notice, its help and the "returns" lesson say so.

**Why common practice does not settle it.** Unclaimed-goods law differs per country. L20 (*Setup › Legal* in the console) asks it and is still open.

**Recommendation.** Until a country's rule is known, staff close nothing physically: the box stays on the shelf or goes to the hub, and is kept. Once known, the shop hands a closed box to the next driver for the hub, scanned as any hand-over, so custody stays unbroken.

## E9. Who may see what a hub was paid

**Decided 2026-12-15 (the owner: "owners should see it and give access for their supervisor if they desire to do so").** The owner sees it, and may let a supervisor see it, one by one, and take that back. **Built 16 December 2026**; the progress page’s entry of that day says where.

**Today.** Since 14 December 2026 a hub's settings show "What you were paid", this week and last, from the books. Only the hub's owner sees it, as with the hub's fees and what a partner owes it. Supervisors and clerks do not.

**To decide.** Should supervisors see it too?

**Why common practice does not settle it.** Some owners run their hub through a supervisor who answers for its money; others keep money to themselves. It is the owner's choice of how they run their hubs.

**Recommendation.** Keep it to the owner, as the app keeps all of a hub's money. If supervisors should see it, it is a one-line change.

## E10. Is a sort hub paid for keeping a closed box?

**Today (built 16 December 2026).** Where a country's confirmed rule for unclaimed goods says the shop hands a closed box on, the next driver for the hub takes it there and the hub keeps it apart from the sort until staff record what was done with it, after the rule's days. A shop is paid for the days it holds a parcel; the hub is paid nothing for the days it keeps a closed box.

**To decide.** Is the hub paid for keeping it, and if so: per day like the shop's holding, a fixed amount per box, or nothing; and is it paid by the country's company out of its margin (the goods are the buyer's and the parcel's price is long spent)?

**Why common practice does not settle it.** Carriers' depots usually keep returns unpaid as part of their contract, while partner hubs that are paid per handling often charge for storage. It is the money model, and a hub is paid its own fee (the owner's rule), but this fee does not exist yet.

**Recommendation.** A per-day keeping fee per box set by the country's company, the same as the shop's holding figure, paid out of the company's margin from the day the hub takes it in until staff record the end; capped at the rule's days.

**Decided 2026-12-16 (the owner):** "a waiting box at a hub is not paid for. but it should report for action to be triggered." **Built:** the hub is paid nothing for keeping a closed box. Once the box is at its hub and its days after notice are over, it reports itself to the staff who deal with disposal (staff notice "Awaiting disposal": at once when their console is closed, then in their morning notice every day) until they record what was done with it. Before those days are over it reports nothing, since nobody can act on it yet. The Hub app shows, under each kept box, the day staff are asked from, and from that day that they are asked each morning.

## E11. How long a shop may be closed in a year

**The case (found 16 December 2026).** A closure lasts at most 28 days, and closures may not touch, but a shop could plan one 28-day closure after another with a few open days between, and be closed most of the year while still counted as a shop of the network.

**Decided 2026-12-16 (the owner: "most 6 weeks with a maximum of 21 days stringed").** A shop's planned closures add up to at most 6 weeks (42 days) in a calendar year, and at most 21 days in a row. **Built 16 December 2026.** Closures with fewer than 7 open days between them count as one stretch for the 21 days (the common practice of leave rules: a long absence is not split by opening a day or two). A closure that would pass either limit is refused, saying how many days that year has left; the Shop app shows the days taken and left this year. Closures already forgotten after their keeping time still count for their year.

## E12. A driver's record check where a country comes to ask it after the driver joined

**The case (found 16 December 2026).** When a country's tick list turns the criminal record on, the drivers already riding are listed as missing for staff, who must check each one; the fleet office that ticked the check when it added its driver cannot tick it again.

**Decided 2026-12-16 (the owner: "as per recommendation").** A fleet office ticks the check for its own drivers in the Fleet app, as at registration; staff check the couriers who ride for themselves. **Built 16 December 2026.** The Fleet app lists its drivers whose check is missing and its office ticks each, told once on its bell and reminded once after 14 days; staff are refused for a fleet's driver, and their list keeps the couriers who ride for themselves. Still open: a fleet driver's check missing after 30 days does not yet reach staff (in the next weaknesses).

## E13. A driver ending a shift with bags still aboard

**Today (16 December 2026).** A driver cannot end a shift with a closed box aboard (built with E8): they take it to its hub first, and staff may end the shift for them. Bags are not checked: a driver may end a shift with bags of parcels still aboard, and nothing tells the hub, the shop or staff that the bags will spend the night in a vehicle.

**To decide.** Does ending a shift with bags aboard (a) stay allowed, as today; (b) stay allowed but the driver says why (a run over several days, a breakdown, the hub closed) and the bags' next place is told; or (c) is refused, as for a closed box, unless the bags belong to a run over several days?

**Why common practice does not settle it.** Parcel carriers with depots bring every bag back to the depot at the end of the day, so a van is empty overnight. Long-distance road carriers keep the load aboard overnight as a matter of course. SeeBuyGet has both, often with the same drivers and their own vehicles, and the choice decides how strict the network is with independent drivers. It is also an insurance matter: what cover holds for goods kept overnight in a private vehicle.

**Recommendation.** (b): ending a shift with bags aboard asks one tap for the reason (a run over several days, a breakdown, the hub closed, other). The reason and the bags go on each parcel's trail, and the next shop or hub is told. A bag on a local run still aboard the next morning goes on the console's list for staff.

**Decided 2026-12-17 (the owner: "E13, answer b, allowed with a reason").** A driver may end a shift with bags still aboard, giving the reason in one tap (a run over several days, a breakdown, the hub closed, other). The reason goes on each parcel's trail and the bags' next shop or hub is told.
**Built 17 December 2026.** The Driver app's end-of-shift sheet asks the reason in one tap while bags are aboard, and the end is refused in words without one; staff standing in end it without a reason, recorded as theirs. The reason (never the driver's own words) is on each parcel's steps in Send, Shop, Business and the console; the bag's next hub or shop is told once, the notice opening where it receives the bag. A bag on a local run still aboard is chased by operations in the driver's country from 08:00 the next morning, one on a run over several days once its planned arrival has passed. A closed box aboard still stops the end of a shift. Insurance for goods kept overnight in a driver's own vehicle is L97.

## E14. A carrier that cannot pay because nobody said where

**Today (29 December 2026).** Where we only match, a carrier pays every shop, hub, driver and fleet itself, within the days its country gives after the week is over. A week after that day its shops take no new parcels in for it. This also holds for somebody who has set no payout number. Since today that person is asked for one under the bell, once a week, and the carrier reads that it was asked and that it may pay in cash. The days still run.

**To decide.** While somebody has set no number, is the carrier (a) late all the same, as today; or (b) not late for that one person, with the days to pay counting from the day the number is set?

**Why common practice does not settle it.** In most trade a payer is not late while the other side has not said where to pay. But these are often people who live from this money, and the carrier can pay a shop in cash at the counter. Being strict also gives the carrier a reason to reach them.

**Recommendation.** (b): one person who sets no number should not stop a carrier's trips for everybody. The money stays on the list as owed, the person is asked every week, and the days to pay start when the number is set. For everybody else the carrier is late as today.

**Decided 2026-12-29 (the owner: "they are not late to pay if they do not know where the money has to go").** Answer (b).
**Built 29 December 2026.** While somebody has set no number and no bank account, what the carrier owes them has no last day: it is owed on every list, never late, and stops no trips. The country's days to pay start on the day the number is first set; a later change gives no new days. Cash a shop holds for the carrier keeps its day. The carrier is told once when somebody who was asked has set a number, with the amount and the last day. The terms of use say so; L119 asks the lawyer whether the days may start that late.
