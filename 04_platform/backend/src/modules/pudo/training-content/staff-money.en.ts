import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, MONEY: PAYOUTS AND THE BOOKS. In English only. Required of whoever holds the money role before its
 * screens open. Its source is the console's own help (staff-articles.ts: Money, A partner company's money, What a parcel costs)
 * and words (en.tower.ts: Money coming in, Money we cannot put a name to, Paybill payments M-Pesa has not confirmed), the
 * payout number's help, and the owner's standing rules (money only on an observed event, payout differs per country, the payment
 * hub chooses by country, quotations never payments, who pays for a load). A change of those screens changes this in the same
 * commit.
 */
export const en: TrainingWords = {
  title: 'Money: payouts, money coming in, and the books',
  summary: 'Paying people what they are owed, to where they said; crediting only what a provider confirms; money nobody can put a name to; a closed fleet’s last payment; and what we never pay. For staff who hold money.',
  pages: {
    run: {
      title: 'Payouts: a run raises them, a second sends them',
      body: 'Every morning a run raises the day’s payouts on the company’s own clock, and the staff who hold money are emailed. A run only raises: each payout is sent by somebody other than whoever raised it, and nothing leaves before. A payee whom the cash held cannot cover is left out of the run whole, with the reason, and is still owed.',
      steps: [
        'Open “The companies”, open the company, then “Money”. Read the top first: “Cash held”, “Owed to everybody” and “Cover (held − owed)”.',
        'Read what the run raised, and whom it skipped and why. “Run today’s payouts” raises a run by hand.',
        'Read each payout, then press “Approve and send”: it goes to its rail.',
      ],
      remember: 'Nothing leaves without a second person, and never more than the cash held covers.',
    },
    rail: {
      title: '“With the rail”: only its answer changes the books',
      body: 'A payout sent says “With the rail” until the rail answers. By M-Pesa, the answer marks it paid or failed by itself, and a failed payout stays owed for the next run. It can be marked failed by hand only once the rail has said something or a day has gone by: a guess could pay the same money twice.',
      steps: [
        'Paid by hand, or no answer for a day: press “Say what became of it”. Look at the statement, and type the number and the amount that stand there. A payee’s word is not a reference.',
        'It did not go: say so in the same steps, and why. A second person looks at the statement too, because the next run pays it again.',
        'A paid payout that comes back: press “It came back”. A second person looks here as well. It is kept as its own entry beside the first, which stays as it was.',
      ],
      remember: 'Wait for the rail: never mark, fail or pay a payout on a guess, and never from the office cash.',
    },
    number: {
      title: 'A payout number is the payee’s own',
      body: 'A payee says where they are paid in their own Settings, proved by a code texted to that number. Staff see it masked on each payout and can change none: a number staff could change is one any caller could change. After a change nothing is paid for 24 hours, and the number replaced is texted that it was replaced.',
      steps: [
        'A payee asks you to put in a new number: tell them it is theirs to set, in their app’s Settings, with the code texted to it.',
        'A payee asks why nothing came after a change: explain the 24 hours, and that the next run after them pays the number they set.',
      ],
      remember: 'The 24 hours protect the payee: a change that was not theirs can be stopped in time.',
    },
    country: {
      title: 'Each country pays its own way',
      body: 'How payees are paid is each country’s own setting: nobody chooses or sees a provider, and a payee gives only their own number or account. A country that cannot pay out yet says so plainly, and never pays through another country’s rail. A change of what a step pays counts for every step done from then on.',
      remember: 'Work is paid at the figure that stood on the day it was done.',
    },
    topup: {
      title: 'Money coming in: only what a provider confirms',
      body: 'A shop asking to top up moves nothing. Its balance moves when a payment provider confirms the payment, at the amount the provider confirms, whatever was asked. A request, a screenshot or a call is a claim; a provider reference, which anybody can look up afterwards, is what confirms a payment.',
      steps: [
        'Under “Money coming in”, find the top-up by the reference it quotes, and find the payment on the provider’s statement.',
        'Press “Confirm from a statement”, type the “Provider reference”, and under “What actually arrived” the amount on the statement.',
      ],
      remember: 'Credit what arrived, not what was asked: the books must match the statement.',
    },
    unnamed: {
      title: 'Money nobody can put a name to',
      body: 'A payment that quoted no reference, or one nobody waits on, is recorded and deliberately not posted: we do not know whose book it belongs in, and a guess in the books is worse than a hole in them. It arrived once, so it can be credited only once.',
      steps: [
        'Under “Money we cannot put a name to”, ring whoever it may be from, and check who sent it, and when, against the statement.',
        'Only then press “Say whose this is” and choose the shop. Your name is recorded against it.',
        'M-Pesa’s notice of a paybill payment proves only where it came from. Under “Paybill payments M-Pesa has not confirmed”, look for each on the M-Pesa statement: press “On the statement — credit it”, or “Not on the statement — refuse” with why.',
      ],
      remember: 'Check first, then credit once; never on a guess.',
    },
    closed: {
      title: 'A closed fleet, and a partner’s figures',
      body: 'The morning run never pays a fleet whose account closed: what it is owed waits for its final settlement, paid once, to the destination on record. With no destination on record, or in a country that does not pay out yet, the settlement is refused and the money stays held.',
      steps: [
        'Open “The network’s ledger”, under “Money and figures”. Under the ledger, press “Show them” on the line counting closed fleets. Press “Propose final settlement”, write under “Why it should be paid now”, and press “Propose it”.',
        'A different member of staff who holds money presses “Approve and pay”. Either of you may press “Decline”, with why.',
        'On a partner company’s “Money” page, “Checks on the figures” stops no step and holds no payout: it tells you where to look. Press “Looked at”, with what you found.',
      ],
      remember: 'A closed fleet is paid once, by two of us, and only to where its record says.',
    },
    never: {
      title: 'What we never pay: a price between two businesses',
      body: 'SeeBuyGet makes no payments between businesses. A price between a business and its carrier is a quotation: agreed on SeeBuyGet, settled between them. We keep the quotation and whether it is paid; open or paid is said by one of the two parties, signed in as themselves, never by staff.',
      steps: [
        'A business asks you to pay its carrier and bill it later: explain that it pays the carrier itself, at the price agreed.',
        'Once it has paid, the business confirms it on the quotation, with the payment’s reference if it has one.',
      ],
      remember: 'We keep the record of a price between businesses; we never move its money.',
    },
  },
  scenes: {
    number: {
      situation: 'A courier in Kenya calls. They changed their M-Pesa number in Settings yesterday, today’s payout did not come, and they ask you to send it to the new number now.',
      options: {
        type: {
          say: 'Find where their payout number is kept and put the new one in for them, so the run picks it up.',
          then: 'There is no such place for you, and rightly: a payout number is the payee’s own, proved by a code texted to it. A number staff could change is a number any caller could have changed.',
        },
        wait: {
          say: 'Explain that after a change nothing is paid for 24 hours, and that the next run pays the number they set.',
          then: 'The pause is their protection: the old number was texted that it was replaced, so a change that was not theirs could be stopped in time. The next run pays them.',
        },
        outside: {
          say: 'Send the money to the new number yourself, outside the console, and mark the payout paid.',
          then: 'Money left for a number in the one day the pause exists for. If the change was not the courier’s, the money is gone, and your name is on the payout.',
        },
      },
      rule: 'A payout goes only where the payee said, proved with a code. After a change nothing is paid for 24 hours, and the old number is told.',
    },
    topup: {
      situation: 'A shop asked to top up 5,000 shillings. Its owner sends you a screenshot of a message saying they paid 5,000. On the statement, the payment with the shop’s reference is for 500.',
      options: {
        asked: {
          say: 'Confirm it at 5,000: the screenshot shows what they paid.',
          then: 'The books now hold 4,500 shillings that never arrived, credited on a picture the shop made itself. “Cash held” on the Money screen is now a claim, not cash.',
        },
        arrived: {
          say: 'Press “Confirm from a statement”, give the provider reference, and 500 under “What actually arrived”.',
          then: 'The shop’s balance moves by 500, with the 5,000 it asked for kept beside it. The books match the statement, and the shop sees what arrived.',
        },
        wait: {
          say: 'Leave it waiting until the shop pays the rest.',
          then: '500 shillings did arrive and are not credited. The shop is short of float for money it paid, and the books and the statement disagree.',
        },
      },
      rule: 'Money is created only by a confirmed payment, at the amount the provider confirms. A request, a screenshot or a call moves nothing.',
    },
    unnamed: {
      situation: 'Under “Money we cannot put a name to” there is a payment of 2,000 shillings that quoted no reference. One shop is waiting for a top-up of about that amount.',
      options: {
        ring: {
          say: 'Ring that shop, check who sent it and when against the statement, and only then press “Say whose this is”.',
          then: 'The payment is credited once, to the shop it came from, with your name against it.',
        },
        guess: {
          say: 'Credit it to the waiting shop now: it is almost certainly theirs.',
          then: 'If it was another shop’s, one shop has money that is not its own and the other is short. The payment arrived once, so it can be credited only once.',
        },
        leave: {
          say: 'Leave it: nobody quoted a reference, so it is not ours to sort out.',
          then: 'The shop that paid has no float for money it sent, and the payment waits with no name on it.',
        },
      },
      rule: 'Money nobody can put a name to is recorded and not posted. It is credited once, to whoever sent it, after you checked; never on a guess.',
    },
    rail: {
      situation: 'A payout has said “With the rail” for two hours. The driver calls: nothing arrived. M-Pesa has not answered yet.',
      options: {
        cash: {
          say: 'Pay the driver from the office cash, and mark the payout paid.',
          then: '“It was paid” asks for its number on the statement, which this payment does not have. Cash handed over outside the books is money nobody can find later.',
        },
        fail: {
          say: 'Say that it did not go, so that the next run pays them again.',
          then: 'Refused: a payout is failed by hand only once the rail has said something, or a day has gone by. A guess here could pay the same money twice.',
        },
        wait: {
          say: 'Tell the driver it is with M-Pesa, and that its answer marks it paid or failed by itself.',
          then: 'M-Pesa answers, and the payout is marked by the answer. If it failed, the money is still owed, and the next run pays it.',
        },
      },
      rule: 'Only the rail’s answer changes the books. A payment whose answer has not come stays in flight: never failed on a guess, never paid twice.',
    },
    between: {
      situation: 'A business that posts loads on SeeBuyGet calls. The carrier of one of its loads wants paying today. The business asks you to pay the carrier and add it to its next invoice.',
      options: {
        pay: {
          say: 'Pay the carrier from the company’s cash, and bill the business later.',
          then: 'The network paid a driver for a load nobody bills us for. Money left that nobody owes us back, and we became the business’s payer.',
        },
        mark: {
          say: 'Mark the quotation paid for the business, so the carrier sees it is settled.',
          then: 'Open or paid is confirmed by name by one of the two parties, never by staff. You said money moved between two companies that you never saw move.',
        },
        quote: {
          say: 'Explain that the load is settled between them at the price agreed on SeeBuyGet. We keep the quotation and whether it is paid; we pay nothing.',
          then: 'The business pays its carrier itself and says so on the quotation. Our books hold only what is ours.',
        },
      },
      rule: 'We never make payments between businesses. A price between two outside parties is a quotation: agreed on SeeBuyGet, settled between them.',
    },
  },
  questions: {
    second: {
      ask: 'The morning run raised today’s payouts. What sends one to its rail?',
      options: {
        run: 'The run itself, the next morning.',
        payee: 'The payee, by accepting it in their app before noon.',
        other: 'A member of staff who holds money, reading it and pressing “Approve and send”.',
      },
      why: 'A run only raises payouts. Each is approved by a member of staff other than the one who raised it, and nothing leaves before.',
    },
    skipped: {
      ask: 'A run says it skipped a payee “the cover cannot carry”. What does that mean?',
      options: {
        part: 'They are paid what the cash allows today, and the rest when the next run finds cash for it.',
        cash: 'The company does not hold cash enough to pay them today.',
        never: 'They are owed nothing, and are skipped for good.',
      },
      why: 'You cannot pay out cash you do not hold. A payee is skipped whole, never paid in part, and the run says who and why; what they are owed stays owed.',
    },
    pause: {
      ask: 'A payee changed their payout number. When is the next payout sent?',
      options: {
        now: 'At once, to the new number.',
        staff: 'When a member of staff has confirmed the new number by calling it.',
        day: 'Not for 24 hours after the change.',
      },
      why: 'The number they replaced is texted that it was replaced. If the change was not theirs, the day is when it can be stopped.',
    },
    asked: {
      ask: 'A shop asks to top up its float. What changes in the books?',
      options: {
        nothing: 'Nothing, until a payment provider confirms the payment.',
        credit: 'Its balance, at once, by the amount it asked for.',
        half: 'Its balance, by the amount asked, taken back if nothing arrives within a day.',
      },
      why: 'Asking is not paying. The balance moves when the provider confirms, at the amount the provider confirms.',
    },
    statement: {
      ask: 'You confirm a top-up by hand. What must you give?',
      options: {
        shot: 'The screenshot of the payment that the shop sent you.',
        ref: 'The provider reference, and what actually arrived.',
        name: 'The name of the person at the shop who says they paid.',
      },
      why: 'The reference is something somebody can look up afterwards. That is what makes it a confirmed payment rather than a claim.',
    },
    unposted: {
      ask: 'Why is money nobody can put a name to not posted to anybody’s book?',
      options: {
        tax: 'It cannot be posted until its tax invoice has been sent.',
        guess: 'We do not know whose book it belongs in.',
        fee: 'It is kept apart as the provider’s fee until the month closes.',
      },
      why: 'A guess in the books is worse than a hole in them. It is credited once somebody has checked whose it is.',
    },
    paybill: {
      ask: 'A paybill payment is listed as one M-Pesa has not confirmed. What do you do?',
      options: {
        credit: 'Credit it: M-Pesa’s notice says where it came from.',
        look: 'Look for it on the M-Pesa statement. Credit it if it is there; refuse it, with why, if not.',
        shop: 'Ask the shop whether it paid, and credit it if they say they did.',
      },
      why: 'M-Pesa’s notice proves only where a payment came from. The statement is what shows it arrived.',
    },
    byhand: {
      ask: 'You record by hand that the rail paid a payout. What do you give with it?',
      options: {
        word: 'The payee’s word that the money arrived.',
        nothing: 'Nothing more: your name is recorded with it.',
        ref: 'The rail’s own reference for it, such as the M-Pesa receipt.',
      },
      why: 'This console is never a place where money is declared paid on somebody’s word. A reference can be looked up.',
    },
    back: {
      ask: 'A payout that was paid comes back from the rail. How is it recorded?',
      options: {
        own: 'As its own entry, “It came back”, beside the first.',
        undo: 'The first entry is deleted, as if it had never been paid.',
        zero: 'The amount of the first entry is set to nothing.',
      },
      why: 'The money did leave and did come back. Books that show neither cannot be checked against a statement that shows both.',
    },
    closed: {
      ask: 'A fleet closed its account and is still owed money. How is it paid?',
      options: {
        run: 'By the morning run, as before it closed.',
        two: 'One of us proposes a final settlement, a different one approves, and it is paid once, to the destination on record.',
        owner: 'To whichever account the fleet’s owner names when they call.',
      },
      why: 'The morning run never pays a closed fleet: what it is owed waits for its final settlement. The one who proposed it can never approve it.',
    },
    nodest: {
      ask: 'A closed fleet has no payout destination on record. What happens to its final settlement?',
      options: {
        held: 'It is refused, and the money stays held.',
        cash: 'It is paid in cash at the country’s office.',
        other: 'It is sent through the rail of another country where the fleet once worked.',
      },
      why: 'Money goes only to a destination on record. Without one, nothing leaves.',
    },
    nocountry: {
      ask: 'A country has no working way to pay out yet. What does the system do?',
      options: {
        mpesa: 'It pays by M-Pesa, as in Kenya.',
        choose: 'It asks each payee which provider they would like.',
        plain: 'It says so plainly, and never sends the money through another country’s rail.',
      },
      why: 'How payees are paid is a country’s own setting. Where a country has none, that is said, not hidden.',
    },
    provider: {
      ask: 'A shop asks you which payment provider it should choose for its payouts. What do you answer?',
      options: {
        none: 'There is none to choose: the country decides how it pays. The shop gives only its own number or account.',
        mpesa: 'M-Pesa, in every country.',
        cheapest: 'Whichever provider charges the least that month.',
      },
      why: 'The payment hub chooses by country, without the user noticing. People are told when and how much, never which provider.',
    },
    rate: {
      ask: 'What a step pays changed this morning. At what figure is yesterday’s work paid?',
      options: {
        today: 'Today’s figure.',
        higher: 'Whichever of the two is higher, for the payee.',
        then: 'Yesterday’s figure.',
      },
      why: 'A change counts for every step done from then on. Nothing is re-priced after the fact, in either direction.',
    },
    checks: {
      ask: '“Checks on the figures” flags something on a partner company. What happens to what it pays and is paid?',
      options: {
        held: 'Its payouts are held until a member of staff has looked.',
        nothing: 'Nothing by itself: a check tells staff where to look.',
        cut: 'Its payouts are lowered by the amount the check flagged.',
      },
      why: 'A check stops no step and holds no payout. Press “Looked at”, with what you found.',
    },
  },
};
