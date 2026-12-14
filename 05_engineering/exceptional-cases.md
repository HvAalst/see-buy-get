# Exceptional cases: decisions common practice cannot settle

These cases came up while writing the lessons and fixing what the writing found (14 December 2026). Each one needs the owner's word: it depends on money, policy or law, and the networks we compare ourselves with differ on it. Nothing below is built until it is decided. What the system does today is said first, so each case can be read on its own.

Legal questions go to the lawyer through `legal.html`. Where a case also has a legal side, its L number is given.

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

**Today.** A shop cannot withdraw from its balance. What it earns stays in it, and a shop is refused a payout number ("a shop is paid into its float"). The exception is a country where a partner pays, and there the partner pays.

**To decide.** May a shop withdraw what it earned, above what it needs to keep scanning? In which countries, how often, and from which amount up?

**Why common practice does not settle it.** It is how the shop is paid at all: a choice about cash flow and the money rails per country (see the rule "payout differs per country").

**Recommendation.** Allow a withdrawal of what stands above zero (never the credit), to the payout number the country's rail supports, once a day. Decide per country.

## E3. A ceiling on a hub's receiving fee

**Today.** A hub sets its own sort fee and its own fee for a bag passed on unopened. Above a multiple of the country's list figure (1.5 by default), staff approve them first. A hub's fee per unit received in bulk (`HubArrivalService.setBulk`) has no ceiling, because the company's list has no figure for receiving to measure one against.

**To decide.** Should receiving fees have a ceiling? If so, what list figure per kind of unit (box, pallet, …) per country, and the same multiple?

**Why common practice does not settle it.** A ceiling needs a starting figure. Only the country's company can set one, and there is none.

**Recommendation.** Add receiving list figures per kind of unit to the company's amounts, and apply the same multiple and the same staff approval.

## E4. Who pays the fee for a bag passed on unopened, and is it held at the price sold?

**Today.** A hub is paid its fee for a bag passed on unopened at the fee in force on the day the bag passes (`passOnFeeOf`). Only the sort fee is held at the price the parcel was sold at (`stopFees`). The parcel's price does not seem to include the pass-on fees.

**To decide.** Who pays the pass-on fee: the sender in the parcel's price, the network out of its margin, or the next hub? Is it held at the price sold, like the sort fee?

**Why common practice does not settle it.** It is the money model (mother and sisters, platform fee on top). The owner's rule "a hub is paid its own fee" says what the hub is paid, not who bears it.

**Recommendation.** Put the pass-on fees on the route into the parcel's price, and hold them at the price sold, as the sort fee is.

## E5. A criminal record, for shops, hubs and drivers (with L95)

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

**Today.** Staff close a parcel on the list, and the shop is paid for the days held. Since 14 December 2026 the shop is told on its bell when that happens, and what it was paid. What happens to the box physically (kept, given to charity, destroyed, sold) is not said anywhere, so the shop's notice and help cannot tell the shop what to do with it. The goods stay the buyer's.

**To decide.**
- The rule per country: how long it is kept after notice, what notice is given, and what is done with it.
- What the shop does with the box once staff close it: hand it to a driver for the hub, keep it until staff collect it, or something else. Once decided, the shop's notice, its help and the "returns" lesson say so.

**Why common practice does not settle it.** Unclaimed-goods law differs per country. L20 in `legal.html` asks it and is still open.

**Recommendation.** Until a country's rule is known, staff close nothing physically: the box stays on the shelf or goes to the hub, and is kept. Once known, the shop hands a closed box to the next driver for the hub, scanned as any hand-over, so custody stays unbroken.

## E9. Who may see what a hub was paid

**Today.** Since 14 December 2026 a hub's settings show "What you were paid", this week and last, from the books. Only the hub's owner sees it, as with the hub's fees and what a partner owes it. Supervisors and clerks do not.

**To decide.** Should supervisors see it too?

**Why common practice does not settle it.** Some owners run their hub through a supervisor who answers for its money; others keep money to themselves. It is the owner's choice of how they run their hubs.

**Recommendation.** Keep it to the owner, as the app keeps all of a hub's money. If supervisors should see it, it is a one-line change.
