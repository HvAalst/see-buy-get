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
