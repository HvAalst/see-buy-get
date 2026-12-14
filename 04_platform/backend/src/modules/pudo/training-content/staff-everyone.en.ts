import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, FOR EVERYBODY: THE RULES EVERY MEMBER OF STAFF KEEPS. In English only (the owner: "training language
 * English first always"). Each rule is one the system already keeps; where the system cannot keep it for a person (what
 * they say on the phone, what they put in a file), this module is where they learn it. Passed again every year.
 */
export const en: TrainingWords = {
  title: 'Working at SeeBuyGet: the rules everybody keeps',
  summary: 'Personal data, decisions that take two people, never acting for a company, hearing both sides, and what we never promise. For every member of staff, in every country, once a year.',
  scenes: {
    payout: {
      situation: 'A shop owner calls. They cannot sign in, a payout is due tomorrow, and they ask you to change the shop’s payout number to a new one for them, “just this once”.',
      options: {
        theirs: {
          say: 'Help them back into their own account, and tell them where they change the number themselves.',
          then: 'The shop signs in again and changes its own number. The record shows the shop did it, and nobody can say staff moved its money.',
        },
        change: {
          say: 'Change the number for them: it is urgent and they asked.',
          then: 'The payout goes to a number a voice on the phone gave you. If the caller was not the owner, the shop’s money is gone, and your name is on the change.',
        },
        email: {
          say: 'Ask them to email the new number, then change it.',
          then: 'An email proves no more than a call does. The change is still yours, made for a company that keeps its own record.',
        },
      },
      rule: 'Staff never act for a company. A company keeps its own record: we help it in, we do not change it for it.',
    },
    second: {
      situation: 'A colleague asked to share a poster outside. They message you: “I checked it, it is fine, can you just approve it? I need the link in five minutes.”',
      options: {
        read: {
          say: 'Open the file, read it as if nobody had, and approve it only if it is right.',
          then: 'You find the phone number of a real customer in a screenshot. It is declined with why, corrected, and shared ten minutes later.',
        },
        approve: {
          say: 'Approve it: your colleague checked it.',
          then: 'The file goes outside read by one person. The second look that the rule exists for never happened, and your name says it did.',
        },
        lend: {
          say: 'You are busy: let them approve it from your sign-in.',
          then: 'One person has now asked and approved under two names. Every record made under your sign-in from now on can be doubted.',
        },
      },
      rule: 'The second person is a second look, not a second click. Never lend a sign-in.',
    },
    damage: {
      situation: 'A receiver reports that a parcel arrived crushed and sends a photo. The driver says it was whole when it was handed over. The parcel was sent with no stated cover.',
      options: {
        both: {
          say: 'Record the report, ask the other side for its one answer, and show both side by side. Say plainly that no cover was stated.',
          then: 'Both accounts stand in the record, with the photos of each hand-over. The receiver gets the damage report to take to their own insurer.',
        },
        judge: {
          say: 'The photo is clear: tell the receiver the driver is at fault and that they will be paid.',
          then: 'You promised money nobody owes: no cover was stated. The driver was judged without being heard.',
        },
        close: {
          say: 'Tell the receiver nothing can be done and close the case.',
          then: 'The report was never recorded. The receiver has nothing to show an insurer, and the driver’s side is not on record either.',
        },
      },
      rule: 'Damage is reported, not judged. Both sides are heard, each with one answer; a claim pays only where cover was stated.',
    },
    lookup: {
      situation: 'A friend who runs a small business asks you for the phone number of a driver they saw on the road, to offer them private work.',
      options: {
        refuse: {
          say: 'Say no. A number is looked up only for the case in front of you.',
          then: 'Nothing is looked up, so nothing is kept under your name in “What staff opened”. The driver’s number stays the driver’s.',
        },
        look: {
          say: 'Look it up and pass it on: it helps the driver find work.',
          then: 'The look-up is kept with your name, and there is no case to explain it. You gave a person’s number to somebody they never chose to give it to.',
        },
        ask: {
          say: 'Look it up, call the driver yourself and ask whether you may pass the number on.',
          then: 'The look-up is still kept with your name and still has no case behind it. A call from staff about private work is not ours to make.',
        },
      },
      rule: 'You read personal data only for the case in front of you. Every look-up is kept, with your name.',
    },
    bsn: {
      situation: 'A shop in the Netherlands is signing up. To “speed things up” the owner offers to send you their citizen service number (BSN) and a photo of their passport by chat.',
      options: {
        never: {
          say: 'Say no to both. Papers go in through the sign-up’s own upload, and a BSN is never asked for, read or kept.',
          then: 'The passport copy arrives where it is protected, with the BSN covered as the upload asks. Nothing personal sits in a chat.',
        },
        note: {
          say: 'Write the BSN in the case notes so the next colleague has it.',
          then: 'A number we may not process is now in a record many colleagues read. It has to be found and removed.',
        },
        files: {
          say: 'Save the passport photo in Files, under Forms, so it is not lost.',
          then: 'Files is for what holds no personal data. An administrator has to delete it at once, and the history shows who put it there.',
        },
      },
      rule: 'Never a BSN. Papers only through the upload made for them; never personal data in Files, chat or email.',
    },
  },
  questions: {
    approve: {
      ask: 'You asked for something that takes two people. Who approves it?',
      options: {
        other: 'A different member of staff. Never you.',
        later: 'You yourself, once a full working day has gone by.',
        lend: 'Anybody, signed in as you.',
      },
      why: 'The one who asked is refused as the second. Two names must be two people.',
    },
    hours: {
      ask: 'A shop asks you to change its opening hours in the system for it. What do you do?',
      options: {
        theirs: 'Tell it where it changes them in its own app. Its record is its own.',
        change: 'Change them for the shop: it is a small thing, and it saves the shop a call later.',
        note: 'Write the new hours in a note on the shop.',
      },
      why: 'A company keeps its own record. Staff read it, and help the company change it itself.',
    },
    copy: {
      ask: 'Somebody emails you a copy of their identity card for their sign-up. Where does it belong?',
      options: {
        upload: 'In the sign-up’s own upload, sent by them. Ask them to send it there, and delete the email.',
        files: 'In Files, under Forms.',
        chat: 'In the team chat, so a colleague can check it.',
      },
      why: 'Papers are protected where the sign-up keeps them, and nowhere else. A copy in an inbox is a copy nobody watches.',
    },
    bsn: {
      ask: 'What do we do with a Dutch citizen service number (BSN)?',
      options: {
        never: 'We never ask for it, read it, show it or keep it.',
        vetting: 'We keep it for vetting only.',
        asked: 'We keep it only when the person offers it themselves.',
      },
      why: 'A BSN may be processed only where a law says so, and none says so for us. Offered or not, it is refused.',
    },
    outside: {
      ask: 'A partner outside the company needs one of our documents. How does it reach them?',
      options: {
        link: 'By a link from Files, once a second member of staff approved the file for outside.',
        attach: 'As an attachment to an email from you.',
        photo: 'As a photo of your screen.',
      },
      why: 'Files go by link, not by attachment: a link opens the approved version and can be stopped. An attachment cannot be taken back.',
    },
    text: {
      ask: 'A sender asks you to text the receiver that the parcel has arrived. What do you answer?',
      options: {
        never: 'A receiver is never texted about a parcel. Texts carry sign-in codes only.',
        once: 'You text the receiver once, as a favour.',
        number: 'You give the sender the receiving shop’s phone number, so that they can pass it on.',
      },
      why: 'A text about a parcel teaches people to trust texts that name parcels, which is what fraud looks like. Ours carry codes and nothing else.',
    },
    country: {
      ask: 'You work in Kenya. You look for a shop in Ethiopia and the console says it does not exist. Why?',
      options: {
        apart: 'Staff are kept apart by country: another country’s record answers as one that does not exist. Ask a colleague who works there.',
        gone: 'The shop was deleted.',
        fault: 'It is a fault: ask for the setup key.',
      },
      why: 'You read the countries on your account. A record of another country is not shown as refused: it is not shown at all.',
    },
    cover: {
      ask: 'When does a damage claim pay?',
      options: {
        stated: 'Only where cover was stated for that parcel or load.',
        always: 'Always, up to the value of the goods as the sender gave it.',
        photo: 'Whenever a photo shows the damage.',
      },
      why: 'Damage is reported for everything and paid only with stated cover. A report with no cover is still made: it is what the customer takes to their own insurer.',
    },
    price: {
      ask: 'A sender paid the price they were shown. A week later that route became cheaper, and they ask for the difference. What is the answer?',
      options: {
        stands: 'Nothing is re-priced after the fact: the price shown and agreed stands.',
        refund: 'The difference is paid back.',
        credit: 'They get a credit for next time.',
      },
      why: 'A price is fixed when it is shown and accepted. It moves in neither direction afterwards, for the sender or for us.',
    },
    heard: {
      ask: 'A fleet complains about a shop. You have the fleet’s account. What comes before any decision?',
      options: {
        other: 'The shop’s one answer, shown beside the fleet’s.',
        photos: 'More photos from the fleet.',
        none: 'Nothing: the fleet’s account is detailed enough.',
      },
      why: 'Both sides are heard. One answer from each party, side by side, before anybody decides anything.',
    },
    stop: {
      ask: 'You stop a fleet from taking new work. What does that take, and what does it leave?',
      options: {
        why: 'Why, under your own name. The work it already took on stays open, and there is a way back.',
        all: 'Nothing: it ends all its work at once.',
        quiet: 'A note for yourself: the fleet is not told.',
      },
      why: 'A stop refuses new work only. It says why and who, in the fleet’s staff history, and it can be lifted with why.',
    },
    signin: {
      ask: 'A colleague is locked out for an hour and asks to use your sign-in meanwhile. What do you do?',
      options: {
        no: 'No. One person, one sign-in: an administrator helps them back into their own.',
        yes: 'Yes, for one hour.',
        watch: 'Yes, as long as you sit beside them and watch everything they do under your name.',
      },
      why: 'Every record says who did it. A shared sign-in makes every one of them doubtful, yours included.',
    },
    reads: {
      ask: 'You look up a driver’s phone number in the console. What is kept?',
      options: {
        read: 'That you opened it, with your name, under “What staff opened”.',
        nothing: 'Nothing: reading a number changes nothing, so there is nothing to keep.',
        driver: 'The driver is sent a text.',
      },
      why: 'Reading personal data is an act like any other, and it is kept. Somebody may later ask who looked, and why.',
    },
    pay: {
      ask: 'A business asks SeeBuyGet to pay its supplier out of what it is owed. What do we do?',
      options: {
        quote: 'We give quotations and settle our own carriage. We never make a business’s payments.',
        pay: 'We pay the supplier and take a small fee.',
        hold: 'We hold the money until the supplier asks.',
      },
      why: 'Making payments for others is a licensed trade, and it is not ours. We quote, and we settle what we ourselves owe.',
    },
    choice: {
      ask: 'A decision in the console cannot be undone. How is it offered to you?',
      options: {
        now: 'As a hard choice: it is done now, with why, or not at all.',
        pending: 'As “pending”, so that whoever opens the screen next can decide it instead.',
        quiet: 'It is done when you leave the screen.',
      },
      why: 'A choice left pending is a choice nobody made. It is taken with its reason, or it is not taken.',
    },
  },
};
