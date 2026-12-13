/**
 * THE PUBLIC PROFILE’S OWN WORDS (/@handle) — home.profile.*, apart from en.home.ts since 2026-12-13 (the owner: "You can fix
 * these as well"). The front page’s first download had grown to 162.3 KiB of its 164: these are words only a profile shows,
 * so the profile screen carries them (ProfileScreen.tsx adds them as its file loads), and a visitor who never opens a
 * profile never downloads them. Their translations stay in words/<locale>/home.ts, fetched with the rest of the front
 * page’s when a language is chosen. Not `as const`: values are typed `string`, so a translation may differ.
 */
export const enProfile = {
  /* The public profile at /@handle — the directory, as a page rather than a ranked list. */
  'home.profile.loading': 'Reading the page…',
  'home.profile.notFoundTitle': 'Nobody holds that name',
  'home.profile.notFoundBody': 'Check the spelling. A handle comes from a company’s registered name, so it may be longer than you expect — and it may carry a country, like @swift-ke.',
  'home.profile.formerly': 'The address was made from an earlier name: {name}. A handle never follows a rename, so a page cannot inherit somebody else’s record.',
  'home.profile.since': 'On the network since {date}',
  'home.profile.standingTitle': 'What we can do where they are',
  'home.profile.checkedTitle': 'What we have checked',
  // A hub's hours and how to reach it, and a company's contact entry (the user, 2026-10-26).
  'home.profile.hoursTitle': 'Opening hours',
  'home.profile.closed': 'closed',
  'home.profile.onClock': 'On its own clock: {zone}',
  'home.profile.callSecond': 'Call its second number',
  'home.profile.navigate': 'Navigate there',
  'home.profile.reachTitle': 'How to reach them',
  'home.profile.whenThere': 'When somebody is there: {hours}',
  'home.profile.visitors': 'Visitors received: {when}',
  'home.profile.writeTo': 'Write to {name}',
  'home.profile.website': 'Their website',
  'home.profile.nothingCheckedTitle': 'We have checked nothing yet',
  'home.profile.nothingCheckedBody': 'That is not a mark against them — it means no paper has been through our hands. Ask them directly for what matters to you.',
  'home.profile.onRecordTitle': 'What they have put on record themselves',
  'home.profile.onRecordFoot': 'Put on record by the company itself, each with its paper, since it was switched on. We have not checked these. Somebody connected to the company who sees one that is not right can report it, and then we look.',
  'home.profile.checkedFoot': 'We list what we looked at and when. A check is not a recommendation, and this page carries no score.',
  /* CL4 — the mobilisation record. Counts read correctly at one; the catalogue has no plural machinery. */
  'home.profile.movesTitle': 'Loads they have moved',
  'home.profile.movesTaken': 'Loads taken: {n}',
  'home.profile.movesGaveBack': 'Taken and then given back: {n}',
  'home.profile.movesDelivered': 'Delivered: {n}',
  'home.profile.movesRunning': 'Still running: {n}',
  'home.profile.movesTight': 'Of those, {kept} had been waiting more than two days before anybody took them — {delivered} of those got delivered. That is the part worth reading: it is work nobody else wanted.',
  'home.profile.movesThinTitle': 'Too few loads to work out a rate',
  'home.profile.movesThinBody': 'The counts above are real. A percentage needs at least {n, plural, one {# load} other {# loads}}, and one worked out from fewer would flatter or damn them on almost no evidence. This is what a newcomer looks like.',
  'home.profile.movesRates': 'They kept {kept}% of the loads they took, and delivered {delivered}% of the ones they kept.',
  'home.profile.movesLanes': 'By route',
  'home.profile.movesLane': '{lane} — taken {taken}, delivered {delivered}',
  /* CL4 item 1 — the clearance record. Two halves under one heading, and the SPLIT is the design: what
     this agent did with the work in front of them, and separately what the state did to the consignment.
     There is no figure anywhere for time at the border, because scoring that advertises whoever pays
     bribes. Counts read correctly at one; the catalogue has no plural machinery. */
  /* CONSIGNMENTS, not containers — the user's correction, and it applies here as much as to the heading
     sentence. A container is what this system happens to record; it is not what agents clear. */
  'home.profile.clearsTitle': 'What we have seen them clear',
  'home.profile.clearsAppointed': 'Consignments they were appointed on: {n}',
  'home.profile.clearsListed': 'Lists of needed papers published: {n} of {of} (imports and exports keep one)',
  'home.profile.clearsCleared': 'Consignments cleared: {n}',
  'home.profile.clearsRunning': 'Still in hand: {n}',
  'home.profile.clearsLateTitle': 'On {n} of them, the list of papers grew after documents had started arriving',
  'home.profile.clearsLateBody':
    '{papers, plural, one {# paper was} other {# papers were}} added late. This is the one figure worth reading first: a paper remembered after you have started is a paper you could not have had ready, and that is how goods end up sitting at a port. It says nothing about honesty or care — the difference between a good clearance and a bad one is usually knowing the list up front.',
  'home.profile.clearsNoLate': 'On every consignment so far, the list of papers was complete before documents started arriving.',
  'home.profile.clearsThinTitle': 'Too few consignments to state a usual time',
  'home.profile.clearsThinBody': 'The counts above are real. A usual time needs at least {n, plural, one {# consignment} other {# consignments}}; one worked out from fewer would flatter or damn them on almost no evidence.',
  'home.profile.clearsListHours': 'Usually says what papers are needed within {h, plural, one {# hour} other {# hours}} of being appointed.',
  'home.profile.clearsCheckHours': 'A paper you send usually waits {h, plural, one {# hour} other {# hours}} for them to accept or query it.',
  'home.profile.clearsQuoteHours': 'Usually names their fee within {h, plural, one {# hour} other {# hours}}.',
  'home.profile.clearsDeclareHours': 'Once the papers are complete, usually declares to customs within {h, plural, one {# hour} other {# hours}}.',
  'home.profile.clearsKinds': 'By kind of work',
  'home.profile.clearsMeasured': 'Measured, over imports, exports, road loads at a border and parcels: how quickly this agent said what papers a consignment would need, whether that list grew afterwards, how long supplied papers waited on them, and how long it took to declare once the papers were complete. Road loads and parcels are counted, never timed. Not measured: filing accuracy, duty, or anything that happened at the counter — scoring an agent on time at a border would advertise whoever pays bribes, and a clean customs record is not evidence of compliance. Holds are what the state did, shown apart and never subtracted from the figures above.',
  'home.profile.recordSays': 'This counts only the consignments handled through this network. An agent may have cleared thousands elsewhere and show nothing here — an empty record means we have not seen their work, not that there is none. What they say they clear is their own claim, and we do not check it.',
  'home.profile.clearsEnded': 'Appointments the trader ended before clearing: {n} (the trader’s choice, not a failure)',
  'home.profile.clearsKind': '{kind} — appointed {appointed}, cleared {cleared}',
  'home.profile.kind.import': 'Imports',
  'home.profile.kind.export': 'Exports',
  'home.profile.kind.road': 'Road loads at a border',
  'home.profile.kind.parcel': 'Parcels at an airport',
  'home.profile.clearsPorts': 'By port',
  'home.profile.clearsPort': '{port} — appointed {appointed}, cleared {cleared}',
  /* What the STATE did. Its own heading, and a sentence that says it is not theirs. */
  'home.profile.holdsTitle': 'What customs did',
  'home.profile.holdsNote':
    'Not this agent’s doing, and not counted against them anywhere above. Recorded by one of the two parties to the consignment; where the other party says it happened differently, that is shown too. We were not there, and we do not adjudicate it.',
  'home.profile.holdsCount': '{holds} recorded, across {containers, plural, one {# consignment} other {# consignments}}',
  'home.profile.holdsDisputed': 'The other party disputes {n} of them',
  'home.profile.holdKind.inspection_selected': 'Selected for inspection',
  'home.profile.holdKind.physical_exam': 'Physically examined',
  'home.profile.holdKind.documents_queried': 'Papers queried at the counter',
  'home.profile.holdKind.queue': 'Waiting in the queue',
  'home.profile.holdKind.other': 'Something else',
  /* What they SAY they clear — the one asserted thing on the page, marked as theirs every time. */
  'home.profile.offerTitle': 'What they say they clear',
  'home.profile.offerNote':
    'Their own words, not ours. Everything else on this page comes from the record; this is a claim the company made about itself on the date shown, and we do not check it. It is here because nobody else could know it — an agent who specialises in air freight cannot be discovered by watching until somebody has already hired them for it.',
  'home.profile.offerPlaces': 'Ports and borders they name: {places}',
  'home.profile.offerSaid': 'Said on {on}, by {who}',
  'home.profile.offerModes': 'What we have actually seen them clear',
  'home.profile.offerMode': '{mode} — appointed {appointed}, cleared {cleared}',
  'home.profile.mode.sea': 'Sea',
  'home.profile.mode.air': 'Air',
  'home.profile.mode.road': 'Road',
  'home.profile.mode.rail': 'Rail',
};
