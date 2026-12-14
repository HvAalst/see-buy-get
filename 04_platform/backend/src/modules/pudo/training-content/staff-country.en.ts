import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, ADMINISTRATION: HOW TO TURN ON A COUNTRY (the owner: "for staff I would also propose 1 specific; How
 * to turn on a country"). In English only. Its source is 05_engineering/country_activation.md and the console's own screens
 * (Where we operate, The companies, Company record, Rates & tax, Zones, Prices, Terms and notices, Regulations); the names
 * of screens, levels and buttons are the console's own words. A change of those screens changes this in the same commit.
 */
export const en: TrainingWords = {
  title: 'How to turn on a country',
  summary: 'The levels a country moves through, what must be ready before each, why two people switch a country on, and what lowering one leaves behind. For administration.',
  scenes: {
    rate: {
      situation: 'You want to open a new country at “Matching only”. On “Where we operate” the country shows “no exchange rate yet”, and proposing it is refused.',
      options: {
        book: {
          say: 'Put an exchange rate for the country’s money on the rate book (“Rates & tax”), then propose the country again.',
          then: 'With a rate on the book every price in that country can be worked out. The proposal is taken and waits for a second person.',
        },
        key: {
          say: 'Ask for the setup key and switch the country on from the server.',
          then: 'The first price asked there fails: the network cannot price in money it has no rate for. People meet an error where they expected a price.',
        },
        wait: {
          say: 'Open it at “Taking sign-ups” and leave it there for now.',
          then: 'People can sign up and have their papers checked, and nothing moves. That is a fair first step, but it does not open the country: the rate is still needed.',
        },
      },
      rule: 'No country is switched on without a rate for its money on the rate book. The refusal comes at the start, where a person decides, not at the first price.',
    },
    self: {
      situation: 'You proposed raising a country to “Established”. It is Friday evening, your colleague has left, and under “Waiting for a second person” your own proposal is the only one.',
      options: {
        leave: {
          say: 'Leave it waiting, and tell your colleague it is there.',
          then: 'Nothing behaves differently until it is approved. On Monday a second person reads it and approves it, or declines it with a reason.',
        },
        own: {
          say: 'Approve it yourself: you know it is right.',
          then: 'You are refused: the one who proposed can never approve. Asking for a way around it is asking to switch a country on alone.',
        },
        other: {
          say: 'Sign in with the shared setup key and approve it from there.',
          then: 'The shared key names nobody, so outside a test server it is refused for a decision that takes two. Two names must be two people.',
        },
      },
      rule: 'Two people switch a country on: one proposes with the reason, a different person approves. Until then nothing changes.',
    },
    papers: {
      situation: 'You propose “Established” for a country. The console answers “No company of ours is ready here yet”. The company exists under “The companies”, and its transport licence was uploaded by you an hour ago.',
      options: {
        verify: {
          say: 'Ask a colleague to verify the licence, check that the record is complete, then propose again.',
          then: 'A paper counts once somebody other than its uploader verified it. With the record complete and the papers verified, the proposal is taken.',
        },
        mine: {
          say: 'Verify the licence yourself: you uploaded it, so you know it is real.',
          then: 'You are refused. A paper is verified by a person other than the one who uploaded it: the same rule of two.',
        },
        partner: {
          say: 'Propose “Local partner” instead, which asks for less.',
          then: 'That is refused too unless a partner company is recorded there, with its record complete and its papers verified. A lower level is a different arrangement, not a short cut.',
        },
      },
      rule: 'Established is what a registered company means. It follows from a complete record and verified papers; it is never typed.',
    },
    lapse: {
      situation: 'The transport licence of our company in a country ran out at midnight. Nobody renewed it. In the morning a shop there calls: it can no longer book carriage under our promise.',
      options: {
        renew: {
          say: 'Explain that the licence lapsed, have the renewed licence uploaded and verified by a second person, and tell the shop when it is back.',
          then: 'Once the renewed licence is verified the capability comes back by itself. The record shows which paper lowered it and which raised it again.',
        },
        raise: {
          say: 'Raise the capability by hand so the shop can go on working.',
          then: 'Goods would move under a promise the company is not licensed to make. A raise is a proposal, and a second person should decline this one.',
        },
        hide: {
          say: 'Tell the shop it is a fault and that it will be fixed soon.',
          then: 'It is not a fault: the system did what it must. The shop plans its day on something that is not true.',
        },
      },
      rule: 'A lapsed licence or policy lowers what it supports by itself, and says which paper did it. The way back is the renewed paper, verified.',
    },
    lower: {
      situation: 'A regulator writes that we must stop taking new goods in a country today. You open the country on “Where we operate” and choose a lower level.',
      options: {
        read: {
          say: 'Read “What this leaves behind”, then save it with the reason. You do not wait for a second person.',
          then: 'New work is refused from the moment it is saved. Parcels on shelves stay collectable, what is owed stays owed, and everybody registered there is told what stops for them.',
        },
        wait: {
          say: 'Propose the lower level and wait for a colleague to approve it.',
          then: 'Lowering takes one person, with the reason, so that an emergency never waits for a second signature. Waiting keeps goods coming in against the regulator’s letter.',
        },
        blind: {
          say: 'Save it at once without reading what it leaves behind.',
          then: 'It is saved, and then the calls come: parcels on shelves, loads on the road, money owed. You answer each without having read what the screen had laid out for you.',
        },
      },
      rule: 'Raising takes two people. Lowering takes one, with the reason, after reading what it leaves behind.',
    },
  },
  questions: {
    ladder: {
      ask: 'In what order does a country move up on “Where we operate”?',
      options: {
        right: 'Observed, Taking sign-ups, Matching only, Local partner, Established.',
        wrong1: 'Taking sign-ups, Observed, Local partner, Matching only, Established.',
        wrong2: 'Observed, Established, Local partner, Matching only.',
      },
      why: 'Each level allows more than the one before, and none is reached without what it asks for.',
    },
    coming: {
      ask: 'What does “Taking sign-ups” allow?',
      options: {
        signups: 'Shops, hubs, stores, fleets and couriers sign up and have their papers checked. Nothing moves, and nothing is priced.',
        parcels: 'Parcels inside the country, but none across its borders.',
        all: 'Everything, for testers only.',
      },
      why: 'It gathers the network ahead of the day a country opens. Because nothing is priced, it is the one level that needs no exchange rate yet.',
    },
    rate: {
      ask: 'What must be on the rate book before a country can be switched on?',
      options: {
        rate: 'An exchange rate for that country’s money.',
        prices: 'A price for every zone in the country, set by hand.',
        tax: 'The tax number of every shop there.',
      },
      why: 'The network cannot switch on a country it cannot price in. The refusal comes when a person decides, not when the first customer asks a price.',
    },
    two: {
      ask: 'You propose raising a country. Who can approve it?',
      options: {
        other: 'A different named member of staff. Never the one who proposed.',
        me: 'You, after reading it once more.',
        key: 'Whoever holds the shared setup key, since that key stands above every account.',
      },
      why: 'Two people switch a country on. The proposer is refused, and so is a sign-in that names nobody.',
    },
    until: {
      ask: 'A proposal to raise a country is waiting. What has changed for people there?',
      options: {
        nothing: 'Nothing. Until a second person approves it, nothing behaves differently.',
        signups: 'Sign-ups open at once.',
        half: 'Staff already see and work with the new level, while customers still see the old one.',
      },
      why: 'A proposal is a question, not a change. If nobody decides, it runs out, and that is recorded.',
    },
    established: {
      ask: 'How does a country come to stand at “Established”?',
      options: {
        derived: 'It follows from a company of ours there with a complete record and verified papers, proposed and approved by two.',
        typed: 'An administrator chooses it from the list.',
        time: 'By itself, a month after “Matching only”.',
      },
      why: 'Established is what a registered company means. It is worked out from the record, never typed.',
    },
    verify: {
      ask: 'You uploaded a company’s registration paper. Who verifies it?',
      options: {
        other: 'A person other than the one who uploaded it.',
        me: 'You: you have the original.',
        nobody: 'Nobody: its fingerprint already shows it is genuine.',
      },
      why: 'The fingerprint shows a paper was not changed. That it is the right paper is a second person’s look.',
    },
    record: {
      ask: 'Which of these belongs in a company record before the company can stand at “Established”?',
      options: {
        full: 'Its legal form and registration, its representatives and owners, its tax registrations, bank accounts, licences and insurance, with their papers.',
        name: 'Its name and a contact person.',
        logo: 'Its logo and its opening hours.',
      },
      why: 'The record is what the company answers with: who may sign, where it is taxed, where it is paid, and what it is licensed and insured for.',
    },
    lapse: {
      ask: 'The claims insurance of our company in a country runs out and is not renewed. What happens?',
      options: {
        zero: 'Cover there drops to zero by itself, and the record says which paper caused it.',
        nothing: 'Nothing changes until an administrator has read the notice and lowers the cover by hand.',
        closed: 'The country is closed.',
      },
      why: 'A lapsed paper lowers only what it supports, at once and on the record. Nothing stays quietly on.',
    },
    lowering: {
      ask: 'How many people does it take to lower a country?',
      options: {
        one: 'One, with the reason, recorded.',
        two: 'Two, as for raising it.',
        three: 'Two administrators and the owner.',
      },
      why: 'Refusing new work is the safe direction. A lapsed licence or a regulator’s letter must not wait for a second signature.',
    },
    behind: {
      ask: 'Before you lower a country, what does “What this leaves behind” show you?',
      options: {
        cost: 'Parcels on shelves and on their way, open and claimed loads, money owed, and who is registered there.',
        log: 'Who lowered a country before.',
        map: 'A map of the shops there.',
      },
      why: 'It is the cost of the change, laid out before anybody presses it. Parcels stay collectable and what is owed stays owed.',
    },
    texts: {
      ask: 'A country was approved and people there still get no sign-in code by text. What is the first thing to check?',
      options: {
        twilio: 'Whether the country is switched on in the Twilio console, under SMS Geo Permissions.',
        phone: 'Whether their phones are too old.',
        rate: 'Whether the exchange rate on the rate book is still right, since texts are priced by country.',
      },
      why: 'The console says so when a country is approved: our side texts codes to that country from then on, and Twilio refuses them until the country is switched on there too.',
    },
    own: {
      ask: 'A new country needs its own terms, office address and opening hours. Where do they come from?',
      options: {
        own: 'From that country’s own settings. A country sets its own, and takes nothing from another.',
        copy: 'They are copied from the first country that opened.',
        group: 'From the group’s head office, for every country.',
      },
      why: 'A nation’s rules stay national. Where a country has not said something, it is absent there, not borrowed from elsewhere.',
    },
    rules: {
      ask: 'A regulator suspends one of a country’s rules for a month. How is the rule set aside in the console?',
      options: {
        held: 'Under “Regulations”, for that country: one person puts it on hold at once, with a reason, a source and a review day, and a second person confirms within three days.',
        code: 'A developer takes it out of the code and puts it back next month.',
        all: 'It is put on hold in every country, to keep them alike.',
      },
      why: 'National regulations are kept in a register, each with its state. One on hold that nobody confirms is enforced again by itself, and it ends after its review day unless it is set again.',
    },
  },
};
