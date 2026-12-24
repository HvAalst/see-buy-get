import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, SUPPORT: PARCELS, LOADS AND CASES. In English only. Required of whoever holds the support role. Its
 * source is the console's own help (staff-articles.ts: Cases, Messages, Reported messages, Road hazards, Awaiting disposal,
 * The trail, What staff do not do for a company, the staff lines of "Report a problem" and "Held on the road"), the help "When
 * something goes wrong: how it is decided" with its protocol (pay-hold.types.ts), and the owner's standing rules (damage is
 * reported, not judged; both sides heard; a receiver is not texted; texts carry only codes; refused goods: the sender decides
 * and pays). A change of those screens changes this in the same commit.
 */
export const en: TrainingWords = {
  title: 'Support: parcels, loads and cases',
  summary: 'A driver’s pay held for a problem reported, and the protocol that decides it; damage that is reported, never judged; goods refused at the door; cases, messages and what we never ask for; and parcels nobody wants. For staff who hold support.',
  pages: {
    hold: {
      title: 'A driver’s pay held: the protocol decides',
      body: 'When a person paid first for a load, its driver is paid 24 hours after delivery. A problem reported in those hours keeps the pay held until the protocol is applied: three questions answered from the record, the same for everybody. The most that can go back to the person who paid is the carriage price.',
      steps: [
        'Under “Damage claims”, open “Payment held: a problem reported”. Read the report and, beside it, the driver’s one answer: what they saw when they took it over and at the door.',
        'Read “The protocol”: handed over with the delivery code? The same problem noted at the door? The same problem noted when the driver took it over?',
        'Press “Apply the protocol”, which names what it gives: the driver paid, or the carriage price back. Staff are reminded after a day; after three days its answer applies by itself.',
        'Only where the record itself is wrong: press “The record is wrong here”, write why, and press “Ask a second member of staff”. Both sides are shown your reason.',
      ],
      remember: 'The outcome reaches everybody in their own app, with the protocol’s step that decided it, never as a text.',
    },
    damage: {
      title: 'Damage is reported, not judged',
      body: 'A damaged parcel ends in a damage claim report: the record of who held it and when, with the photographs, for the claimant to give their own insurer. Staff decide nothing on it. Goods are paid for only by a company that stated cover, and none has yet; only then does a claim wait for staff to decide.',
      steps: [
        'Under “Damage claims”, every report made is listed, and you can download one.',
        'Goods found broken later, inside a box that arrived whole: the receiver adds a dated note beside the report, which itself does not change. The note says it is outside SeeBuyGet’s jurisdiction, and the sender is told.',
      ],
      remember: 'Never promise money for the goods themselves: nobody in the network owes it unless a company stated cover.',
    },
    refused: {
      title: 'Goods refused at the door: the sender decides',
      body: 'Refused goods stay the sender’s goods. The driver records the refusal with the reason and keeps the goods; the sender says where they go and pays for that leg, which the same driver carries as a new load. With no answer in 48 hours they go back to where they were picked up, at the sender’s cost, and the sender is told before.',
      steps: [
        'A driver calls from the door: tell them to record the refusal with the reason, and to keep the goods until the sender says.',
        'The sender asks you: the load shows by when to choose, back to where they were picked up, to another place, or to give them up.',
      ],
      remember: 'Where refused goods go is the sender’s choice and the sender’s cost, never ours.',
    },
    cases: {
      title: 'Cases: take it, write it down, close it with why',
      body: 'Every automatic flag is a case. One nobody takes in time is escalated; one whose flag goes away closes itself. “Held by police or customs” is critical: a driver stopped on the road with a load is called first, and the case clears itself once they say they were let go.',
      steps: [
        'Open “Cases” and the case, and press “Take it”: it is yours. “Let it go” hands it back.',
        'Do the work, then write under “What you did or found” and press “Add the note”.',
        'To close it, press “Close with a reason”, write “What was done”, choose when to “Look again”, within a week, and press “Close the case”. If the flag is still there then, a following case opens.',
      ],
      remember: 'A case shows who took it and what they did, so take it first and write it down.',
    },
    messages: {
      title: 'Messages: answered by email, no secret asked',
      body: 'Messages holds what people wrote from the help’s “Write to us”, and you answer by email, under your name, in plain words. Never ask for a PIN, a code or a password: whoever has those could be anybody. Nobody is texted about a parcel, a load or its outcome; our texts carry codes, and the rest goes to the app’s bell.',
      steps: [
        'Open “Messages” and a message, and read “What they wrote”. Somebody who wrote more than once: it says how many more are open.',
        'Write under “Your answer, by email to …” and press “Send the answer”. When nothing more is needed, press “Close it”.',
        'Somebody locked out: point them to “Help” on the sign-in screen, then “Trouble signing in?”. The way back is a recovery email, or an account move that two of us check.',
      ],
      remember: 'The way back into an account is the app’s own, and nothing secret ever leaves the person’s hands.',
    },
    records: {
      title: 'What is never erased: messages, hazards, the trail',
      body: 'Conversations are never edited or deleted, so they can be shown if two people disagree. A road hazard a driver says is gone keeps warning every driver until one of us clears it, with a reason, and clearing keeps your name. The trail shows whether a record still says what was anchored.',
      steps: [
        'Under “Reported messages”, act on the person, not the message: what matters is a pattern across several reporters.',
        'Under “Road hazards”, sure it is gone: press “Clear this”, write under “Why is it being cleared?”, and press “Clear it”. Not sure: press “Keep it”.',
        'On “Find a parcel”, under “The trail”: “Intact” means as anchored. “Changed since it was anchored” means somebody changed it afterwards: tell the person responsible for the systems at once.',
      ],
      remember: 'A change after the fact is never routine: report it, and never put it right yourself.',
    },
    company: {
      title: 'What a company does is its own',
      body: 'Staff read a company’s work and answer for the network. What a company does is its own, done while signed in as that company: staff are refused there, and the console shows no button for it. A carrier’s reservations on a load are answered by the sender, signed in as the sender; you read them.',
      steps: [
        'A company asks you to do something of its own: tell them where it is in their own app.',
        'If they cannot get in, help them sign in first.',
        'A hub, a shop or a business asks how to put its board on a television: it opens seebuyget.com/tv there and scans the square code from its own app. Never take such a code from them to connect it yourself.',
      ],
      remember: 'Read, explain and help a company in; never act for it.',
    },
    disposal: {
      title: 'Parcels nobody wants: name the rule',
      body: 'Awaiting disposal lists parcels the receiver gave up and the sender is not paying to recover, still on a shop’s shelf. What happens to them is local law: the goods were never ours to give away. Closing one pays the shop for the slot it held, and hands the slot back.',
      steps: [
        'Open “Awaiting disposal”: oldest first, each with its shop, its declared worth and what is owed to the shop.',
        'Press “Close it”, write under “Under what rule?” the local rule you are applying, and press “Close it” again. Or press “Leave it”.',
      ],
      remember: 'Your reason is kept for ever, so write a rule somebody can answer for years from now.',
    },
  },
  scenes: {
    hold: {
      situation: 'A person paid first for a load to their door. Within 24 hours they report it damaged, with a photo. The record says it was handed over with the delivery code, and nothing was noted at the door. They call you, upset, and ask for their money back.',
      options: {
        goods: {
          say: 'Promise them the value of the goods as well as the carriage: the photo is clear.',
          then: 'The most that ever goes back is the carriage price, and goods are paid only where a company stated cover; none has. You promised money nobody owes.',
        },
        apply: {
          say: 'Apply the protocol: the driver is paid. Explain the step that decided it, and that the damage claim report is for their own insurer.',
          then: 'The person, the driver and everybody who moved the load read the same step. The person has the report to take to their insurer.',
        },
        refund: {
          say: 'Press “The record is wrong here”, write that the customer is upset, and ask a colleague to give the carriage price back.',
          then: 'The record is not wrong, which is the only ground to go against it. Both sides read your reason, and the driver loses pay for damage nobody noted at the door.',
        },
      },
      rule: 'A held pay is decided by the protocol, read from the record. Going against it is for a record that is wrong: with a reason both sides read, and a second member of staff.',
    },
    refused: {
      situation: 'A driver calls from a receiver’s door. The receiver refuses the load. The driver asks you where to take it.',
      options: {
        sender: {
          say: 'The sender decides. The driver records the refusal with the reason; the sender chooses where the goods go, and pays for that leg.',
          then: 'The first delivery closes as refused. The sender is asked; with no answer in 48 hours the goods go back to where they were picked up, at the sender’s cost, and the sender is told before.',
        },
        back: {
          say: 'Tell the driver to take it straight back to where it was picked up.',
          then: 'You decided for the goods’ owner. The sender may have wanted them elsewhere, and now there is a trip nobody ordered and an argument about who pays for it.',
        },
        leave: {
          say: 'Tell the driver to leave it at the door all the same.',
          then: 'It was refused. Goods left where nobody accepted them are a delivery nobody signed for, and may be lost to the sender.',
        },
      },
      rule: 'Refused goods stay the sender’s goods. The sender decides and pays; staff never decide for them.',
    },
    secret: {
      situation: 'Under Messages, somebody wrote that they cannot sign in. To prove who they are, they ask whether they should send you their personal identification number (PIN), or the code that was just texted to them.',
      options: {
        code: {
          say: 'Ask for the code that was texted: it shows they hold the phone.',
          then: 'A code that is read out to anybody is a code anybody can use. If the person writing is not the owner, you have just helped them into the account.',
        },
        pin: {
          say: 'Ask for the PIN by email, so that you can try it for them.',
          then: 'The PIN now sits in an inbox, and you tried to sign in as somebody else. Neither may ever happen.',
        },
        never: {
          say: 'Answer that we never ask for a PIN, a code or a password, and point them to “Help” on the sign-in screen, then “Trouble signing in?”.',
          then: 'They find the way back that fits them: a recovery email, or a move to a new number that two of us check. Nothing secret left their hands.',
        },
      },
      rule: 'Never ask for a PIN, a code or a password, in any message or call. The way back into an account is the app’s own.',
    },
    held: {
      situation: 'A critical case opens: “Held by police or customs”. A driver has been stopped on the road with a load.',
      options: {
        wait: {
          say: 'Leave it: it clears itself when the driver says they were let go.',
          then: 'It does, but nobody spoke to a driver held at the roadside. A case nobody takes in time is escalated, and the driver was alone meanwhile.',
        },
        call: {
          say: 'Press “Take it”, call the driver, and note what you found under “What you did or found”.',
          then: 'The driver hears from us, and the case says who took it and what was done. It clears itself once they say they were let go.',
        },
        close: {
          say: 'Close it with the reason “the driver will sort it out”.',
          then: 'Nobody called. If the flag is still there when it is looked at again, a following case opens, later than it should have.',
        },
      },
      rule: 'Take a case before you work it, and write what you did. A held driver is called first.',
    },
    disposal: {
      situation: 'Under Awaiting disposal, a parcel has been on a shop’s shelf for weeks. The receiver gave it up, and the sender is not paying to get it back. The shop wants its slot.',
      options: {
        sell: {
          say: 'Tell the shop it may sell the parcel to cover the slot.',
          then: 'The goods were never ours to give away. Nothing is recorded, and the shop is not paid for its slot.',
        },
        vague: {
          say: 'Press “Close it” and write “old parcel” under “Under what rule?”.',
          then: 'The reason is kept for ever. “Old parcel” answers nobody who asks, years from now, under what rule it was disposed of.',
        },
        rule: {
          say: 'Press “Close it”, write under “Under what rule?” the local rule you are applying, and close it.',
          then: 'The shop is paid for the slot and gets it back. Your reason is kept for anybody who must answer for the parcel later.',
        },
      },
      rule: 'What happens to a parcel nobody wants is local law. Name the rule you apply; it is kept for ever.',
    },
  },
  questions: {
    report: {
      ask: 'A receiver reports a parcel damaged. Who decides whether the claim is paid?',
      options: {
        staff: 'Support, once it has read the photographs and both accounts side by side.',
        cover: 'Nobody, unless the company that carried it stated cover.',
        fleet: 'The fleet whose driver carried it.',
      },
      why: 'Damage is reported, not judged. The damage claim report goes to the claimant for their insurer; staff decide nothing on it.',
    },
    most: {
      ask: 'A held load: what is the most that goes back to the person who paid?',
      options: {
        goods: 'The value of the goods, as the sender declared it.',
        both: 'The value of the goods, and the carriage price on top.',
        carriage: 'The carriage price.',
      },
      why: 'Goods are paid only by a company that has stated cover, and none has yet.',
    },
    nobody: {
      ask: 'A problem was reported on a held load, and nobody decided it for three days. What happens?',
      options: {
        applies: 'The protocol’s answer applies by itself.',
        driver: 'The driver is paid, whatever the protocol says, because the time is up.',
        refund: 'The person who paid gets the carriage price back.',
      },
      why: 'Staff are reminded after a day. After three, the answer read from the record is applied without anybody.',
    },
    against: {
      ask: 'You think the protocol’s answer is wrong for a load. What does going against it take?',
      options: {
        reason: 'Your reason, written down.',
        payer: 'The agreement of the person who paid.',
        second: 'A reason why the record is wrong, and a second member of staff.',
      },
      why: 'Both sides are shown your reason. Nobody depends on one person’s judgement on the day.',
    },
    answer: {
      ask: 'What stands beside a person’s report on a held load?',
      options: {
        rating: 'The driver’s rating from earlier loads.',
        driver: 'The driver’s one answer: what they saw when they took it over and at the door.',
        nothing: 'Nothing: the report is enough to decide.',
      },
      why: 'Both sides are heard, one answer each, shown side by side.',
    },
    wait48: {
      ask: 'A receiver refused goods, and the sender has not answered in 48 hours. What happens to them?',
      options: {
        back: 'They go back to where they were picked up, at the sender’s cost.',
        kept: 'The driver keeps them.',
        staff: 'Support chooses where they go, and the network pays.',
      },
      why: 'The sender is told before it happens. The same driver takes them, as a new load.',
    },
    outcome: {
      ask: 'How are people told the outcome of a held load?',
      options: {
        text: 'By a text message to each of them, so that nobody misses it.',
        call: 'By a call from support, to each of them.',
        app: 'In their own app, with the step that decided it.',
      },
      why: 'Nobody is ever texted about a parcel, a load or its outcome. Our texts carry codes; everything else goes to the bell in the app.',
    },
    never: {
      ask: 'Answering under Messages, what do you never ask for?',
      options: {
        parcel: 'The number of the parcel they are writing about.',
        secret: 'A PIN, a code or a password.',
        app: 'Which app they wrote from.',
      },
      why: 'Somebody who has those can be anybody. The way back into an account is the app’s own.',
    },
    email: {
      ask: 'How does your answer to a message reach the person who wrote?',
      options: {
        email: 'By email, under your name.',
        text: 'By a text to their phone.',
        bell: 'In their app’s bell, signed “SeeBuyGet”.',
      },
      why: 'Messages are answered by email, in plain words. Somebody who wrote more than once: the message says how many more are open.',
    },
    pattern: {
      ask: 'Under Reported messages, what matters most?',
      options: {
        delete: 'Deleting the reported message, so that nobody reads it again.',
        pattern: 'A pattern across several reporters: act on the person.',
        strongest: 'The one report with the strongest words, read first.',
      },
      why: 'Nothing there removes anything: conversations are never edited or deleted, so they can be shown if two people disagree.',
    },
    closecase: {
      ask: 'What does closing a case take?',
      options: {
        two: 'A second member of staff to approve it.',
        nothing: 'Nothing more than pressing “Close the case” once you are done with it.',
        reason: 'What was done, and when to look again, within a week.',
      },
      why: 'If the flag is still there when it is looked at again, a following case opens.',
    },
    hazard: {
      ask: 'A driver says a road hazard is gone. What happens to it?',
      options: {
        warns: 'It keeps warning every driver until staff clear it, with a reason.',
        gone: 'It stops warning at once.',
        votes: 'It stops warning once three drivers say the same.',
      },
      why: 'A dispute changes nothing on its own. Clearing is not deleting: your name and reason are kept.',
    },
    reservations: {
      ask: 'A carrier wrote reservations on a load. Who answers them?',
      options: {
        support: 'Support, on the sender’s behalf, to save everybody time.',
        office: 'The carrier’s own office.',
        sender: 'The sender, signed in as the sender. You read them.',
      },
      why: 'What a company does is its own, done while signed in as that company. Staff are refused there.',
    },
    after: {
      ask: 'A receiver finds goods broken inside a box that arrived whole. What happens to the damage claim report?',
      options: {
        note: 'They add a dated note beside it; the report itself does not change.',
        new: 'A new report is made in place of the first.',
        claim: 'A claim is opened against the driver.',
      },
      why: 'The network’s part ended at the hand-over. The note says it is outside SeeBuyGet’s jurisdiction, and the sender is told.',
    },
    trail: {
      ask: 'On Find a parcel, a step in “The trail” says “Changed since it was anchored”. What do you do?',
      options: {
        ignore: 'Nothing: the record as it stands is the one that counts.',
        trail: 'Tell the person responsible for the systems at once: somebody changed it afterwards.',
        fix: 'Put the record back as it was anchored.',
      },
      why: 'The trail shows whether the record still says what was anchored. A change afterwards is never routine.',
    },
  },
};
