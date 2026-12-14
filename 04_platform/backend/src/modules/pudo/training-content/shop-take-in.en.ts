import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE SHOP APP, MODULE 1: TAKING IN A BOOKED PARCEL. What it says is what the app does (the help article
 * "Take in a booked parcel" is its source); a change of the take-in changes this in the same commit, and raises the version.
 * Names of buttons and notes are the app's own words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Taking in a booked parcel',
  summary: 'A sender booked a parcel in the Send app and brings it to your counter. Read the booking, take what is due, photograph the parcel, take it in, and know what to do when something is not right.',
  scenes: {
    price: {
      situation: 'The booking fills in and shows an amount to collect in cash. The sender says a friend paid less last week and offers you the lower amount.',
      options: {
        screen: {
          say: 'Take the amount on the screen, or do not take the parcel in.',
          then: 'The sender pays what the booking says, or takes the parcel home. The price was locked when they booked, so there is nothing to argue about at the counter.',
        },
        offer: {
          say: 'Take what the sender offers and take the parcel in.',
          then: 'Your float is charged the amount on the screen, whatever you took. The difference comes out of your own pocket.',
        },
        weight: {
          say: 'Type a lower weight until the price fits.',
          then: 'A weight that is not what your scale shows is a false record, kept with the parcel under your shop’s name.',
        },
      },
      rule: 'The price locked when the sender booked is the price. Take that amount, or do not take the parcel in.',
    },
    signal: {
      situation: 'There is no signal. A sender hands you a parcel they booked. Under the number the app says “Booked to be handed in here: set it aside”.',
      options: {
        aside: {
          say: 'Keep it aside, tell the sender it is not taken in yet, and take it in once the signal is back.',
          then: 'When the signal is back the booking fills in, with what is due. Until then the parcel is not on its way, and the sender knows it.',
        },
        walkup: {
          say: 'Take it in as a new parcel with a fresh sticker.',
          then: 'A second parcel is made at another price. The sender’s booking stays open and never moves, and the code they follow shows nothing.',
        },
        away: {
          say: 'Send the sender to another shop that has signal.',
          then: 'The parcel is booked to be handed in at your shop. Another shop is refused it.',
        },
      },
      rule: 'No signal and a booked parcel: set it aside. A booked parcel is never taken in as a walk-up.',
    },
    forbidden: {
      situation: 'The booking shows that the sender said nothing in the parcel is on the list of goods we never carry. Through a tear in the wrapping you see a bottle of spirits.',
      options: {
        refuse: {
          say: 'Tap “Refuse it”, choose “Goods that may not be sent”, photograph the parcel and give it back.',
          then: 'The sender is told why. The booking stays open: with the bottle taken out, the parcel can be handed in again. Nothing is paid back or charged.',
        },
        trust: {
          say: 'Take it in: the sender ticked the box, so it is their problem.',
          then: 'It now travels in a driver’s vehicle beside other people’s parcels. You saw it, and the record shows your counter took it in.',
        },
        remove: {
          say: 'Take the bottle out yourself and take in the rest.',
          then: 'You opened somebody’s parcel. Whatever is missing at the other end is now your shop’s to answer for.',
        },
      },
      rule: 'What you see counts for more than a tick. Refuse it, say why, photograph it and give it back. Never open a parcel.',
    },
    papers: {
      situation: 'A store’s parcel crosses a border. The app shows “Customs papers” and asks you to tick that the copies of its commercial invoice are in the pouch on the outside. The pouch is empty.',
      options: {
        store: {
          say: 'Do not take it in. Ask the store to print its papers first.',
          then: 'The store prints the papers and the parcel is handed in again, complete. Nothing is lost but a little time.',
        },
        tick: {
          say: 'Tick the box and take it in. The store can send the invoice later.',
          then: 'The parcel is held at the border without its papers, and the tick says your counter saw them.',
        },
        other: {
          say: 'Refuse it and choose “Something else”.',
          then: 'Refusing is right, but the reason is “Its papers are missing”: then the store is told exactly what to put right.',
        },
      },
      rule: 'A parcel that crosses a border travels with its papers in the pouch. Never tick what you did not see.',
    },
    two: {
      situation: 'A sender booked one parcel and brings two boxes. They ask you to tape them together and take them in as the one they booked.',
      options: {
        each: {
          say: 'Take in the booked box. The second box is a parcel of its own, with its own sticker and its own price.',
          then: 'Each box has its own label and can be followed and handed out by itself. The sender pays for what they send.',
        },
        tape: {
          say: 'Tape them together and take them in as one.',
          then: 'The size and weight no longer match the booking. If the tape gives way on the road, one box travels with no label at all.',
        },
        refuse: {
          say: 'Refuse both boxes.',
          then: 'The booked box was in order. The sender leaves with a parcel that could have been on its way.',
        },
      },
      rule: 'One parcel, one label. Every parcel has its own sticker and its own price.',
    },
  },
  questions: {
    first: {
      ask: 'A sender brings a parcel they booked in the Send app. What do you do first?',
      options: {
        scan: 'Open “Take in” and scan the parcel’s label or sticker, or type its number.',
        ask: 'Ask the sender how much they paid, and type that amount in as the price to collect.',
        weigh: 'Weigh it and work out a price yourself.',
      },
      why: 'The label or sticker comes first: the booking fills in by itself, with where the parcel goes, its size and what is due.',
    },
    locked: {
      ask: 'The booking shows “Collect in cash” and an amount. The sender says the price has changed since. Which price counts?',
      options: {
        screen: 'The amount on the screen: it was locked when the sender booked.',
        today: 'The price your shop asks today, because prices may have changed since the booking.',
        agree: 'Whatever you and the sender agree on.',
      },
      why: 'A booking keeps the price it was made at. The app says so under the amount: there is no arguing at the counter.',
    },
    online: {
      ask: 'The booking says it was paid online when it was booked. What do you take from the sender?',
      options: {
        nothing: 'Nothing: it is paid already.',
        cash: 'The price in cash; it is paid back later.',
        fee: 'Only your own fee, in cash.',
      },
      why: '“Paid online when booked” means there is nothing to take at the counter. The button then only says “Take it in”.',
    },
    photo: {
      ask: 'Why do you take the proof photo before you take a booked parcel in?',
      options: {
        proof: 'It shows the parcel as it was handed in at your counter, if anything is disputed later.',
        face: 'It lets the receiver see who sent the parcel and check the sender’s face before collecting it.',
        label: 'It takes the place of the label.',
      },
      why: 'One photo of the parcel on your counter protects you: it shows the state the parcel was in when you took it.',
    },
    signal: {
      ask: 'There is no signal, and the app says “Booked to be handed in here: set it aside”. What do you do?',
      options: {
        aside: 'Keep the parcel aside and take it in once the signal is back.',
        walkup: 'Take it in as a walk-up with a fresh sticker.',
        driver: 'Write its number on paper and give it to the next driver.',
      },
      why: 'Without signal the booking, and what is due on it, cannot be read. Taken in as a walk-up it becomes a second parcel, and the booking never moves.',
    },
    leaking: {
      ask: 'A booked parcel is leaking at one corner. What do you do?',
      options: {
        refuse: 'Tap “Refuse it”, choose “Damaged or leaking”, photograph it and give it back.',
        bag: 'Take it in and put it in a plastic bag.',
        low: 'Take it in, put it at the bottom of the shelf and warn the driver who comes to collect it.',
      },
      why: 'A leaking parcel damages the parcels beside it. Refused, its sender is told why and can hand it in again once it is put right.',
    },
    open: {
      ask: 'You refused a booked parcel. What happens to its booking?',
      options: {
        stays: 'It stays open: put right, the parcel can be handed in again. Nothing is paid back or charged.',
        ends: 'It is cancelled, and the sender pays a fee.',
        moves: 'It moves to the nearest other shop.',
      },
      why: 'A refusal says why and gives the parcel back. The booking waits for the parcel to come back in order.',
    },
    papers: {
      ask: 'A store’s parcel crosses a border, and the pouch on the outside holds no papers. What do you do?',
      options: {
        store: 'Do not take it in: ask the store to print its papers first.',
        tick: 'Tick that the papers are there; they can follow by email.',
        leave: 'Take it in and leave a note for the driver.',
      },
      why: 'Without its commercial invoice the parcel is held at the border. The tick is your word that you saw the papers in the pouch.',
    },
    sticker: {
      ask: 'You scan a sticker and the app says “This sticker is already in use”. What does that mean?',
      options: {
        fresh: 'The sticker belongs to another parcel: this parcel needs a fresh sticker.',
        again: 'Scan it again until it is taken.',
        same: 'Take this parcel in under the other parcel’s record, since both are going the same way.',
      },
      why: 'A sticker is one parcel’s, for good. Two parcels under one sticker cannot be told apart at the other end.',
    },
    unpaid: {
      ask: 'A store order shows “Awaiting the store’s payment”. What do you do?',
      options: {
        wait: 'Do not take it in yet: the store pays for the shipment first.',
        cash: 'Take it in and collect the price in cash from whoever brought it.',
        later: 'Take it in; the store pays when it is delivered.',
      },
      why: 'A store’s order is prepaid by the store. Until it is paid, there is nothing to take in at the counter.',
    },
    heavier: {
      ask: 'Your scale counts for the price. A booked parcel weighs more on your scale than the sender booked. What do you type?',
      options: {
        scale: 'The weight your scale shows: the price follows it, and you collect the amount then shown.',
        booked: 'The weight that was booked, so that the price stays what the sender was told when they booked.',
        round: 'The weight rounded down to the next whole kilo.',
      },
      why: 'Where your scale counts, the price follows the weight on your scale. The app shows both: the weight booked and the weight weighed.',
    },
    place: {
      ask: 'The parcel is taken in. Where do you put it?',
      options: {
        said: 'Where the app says: the shelf slot or the bag it names.',
        any: 'Anywhere there is room; it is found later.',
        back: 'Back with the sender until the driver comes.',
      },
      why: 'The slot or the bag named is where the next person looks for it. A parcel somewhere else costs a search while a driver waits.',
    },
    seen: {
      ask: 'The booking shows that the sender said nothing forbidden is inside. You can see a carton of cigarettes through the wrapping. What do you do?',
      options: {
        refuse: 'Refuse it and choose “Goods that may not be sent”.',
        trust: 'Take it in: the sender gave their word.',
        take: 'Take the carton out and take in the rest.',
      },
      why: 'What you see counts for more than the sender’s tick. A parcel is never opened at the counter: it is refused and given back.',
    },
    cash: {
      ask: 'The button says “Collect” with an amount “and take it in”. When do you tap it?',
      options: {
        after: 'Once the cash is in your hand.',
        before: 'Before the sender pays, to hold the price.',
        either: 'It makes no difference.',
      },
      why: 'Your float is charged that amount the moment you take the parcel in. Cash first, then the button.',
    },
  },
};
