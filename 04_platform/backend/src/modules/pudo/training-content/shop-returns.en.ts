import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE SHOP APP, MODULE 2: A PARCEL NOBODY COLLECTS, AND A PARCEL GOING BACK. What it says is what the app and
 * the server do (unclaimed.service.ts, pudo.config.ts UNCOLLECTED_H / HOLDING_FEE_*, parcel.service.ts collect, pickup and
 * turnRoundForSender, the shared RefusalCard; the help articles "Hand out a parcel", "Message a shop or a customer", "Close
 * the shop for now" and "Answer the prices for freight you posted"). The return a buyer asks for is not taught. 2026-12-15 —
 * what a shop does with a box staff closed is its country's rule for goods nobody collects (country-checklist.ts, E8), said in
 * staff's notice: kept in its slot while no rule is in force, else to the next driver for the hub, or kept aside for staff.
 * 2026-12-16 — a box for the hub is listed on “Hand to the bus” and scanned out to the driver taking a bag there (closed-box.service.ts).
 * The offer to a store to bring an uncollected parcel home is switched on in a country with that rule, and asks nothing of
 * the shop, so it is not taught. A change of any of these changes
 * this in the same commit, and raises the version. Names of buttons and notes are the app's own words.
 */
export const en: TrainingWords = {
  title: 'A parcel nobody collects, and a parcel going back',
  summary: 'What happens to a parcel that waits on your shelf past its free time, what its receiver can answer, what you collect and keep, and how goods coming back to their sender, or refused at a door, are handled.',
  pages: {
    free: {
      title: 'Three free days on your shelf',
      body: 'A parcel for collection is free on your shelf for three days from the moment it is put there. Its receiver is told in their SeeBuyGet app, and reminded once more after a day. Nobody is ever sent a text message about a parcel. After three days the parcel is past its free time, and it still belongs to its receiver.',
      steps: [
        'Open “Hand out”. “Waiting to be collected” lists every parcel on your shelf, with its shelf and since when.',
        'A parcel past its three days says “past the free window”.',
        'The top of the app counts them too, for example “2 waiting too long”.',
      ],
      remember: 'Three days are free; after that the parcel waits on, and still belongs to its receiver.',
    },
    late: {
      title: 'A late collection: the extra days first',
      body: 'Past the free window nothing is taken away: the parcel stays in its slot, and its receiver’s code still opens it. From then on each day it waits costs a small amount set by SeeBuyGet, for 14 days at most and never more than the parcel’s journey cost. The receiver’s app shows them the same figure. They pay it to you in cash, and your shop keeps it: it does not come off your float. Where the screen asks “How is it paid?”, they can pay by phone or QR code too, and it comes onto your balance.',
      steps: [
        'Ask for the code, scan or type it, and tap “Find the parcel”, as always.',
        'Above the hand-over button the screen says “Collect … for the extra days”.',
        'Take that amount in cash first. It is your shop’s to keep.',
        'Then hand the parcel over: “Hand over — all good”, or “Confirm handover” for a code of four digits.',
      ],
      remember: 'A late receiver still collects with their code; the cash for the extra days comes first.',
    },
    word: {
      title: 'A word from you',
      body: 'The network reminds a receiver once in the free days, tells them when the free time runs out, and tells them again before the parcel goes to SeeBuyGet staff. In between, it is you. Beside each parcel under “Waiting to be collected” is “Message”: it writes to the customer inside SeeBuyGet. It reaches only a customer who signed in to the SeeBuyGet app with the phone number they gave; if there is nobody to reach, the app says so.',
      steps: [
        'Find the parcel under “Waiting to be collected”: the one that has waited longest is first.',
        'Tap “Message” beside it, and say when you are open, or that it has been here a while.',
        'Never write a code in a message: the receiver has their code in their own app.',
      ],
      remember: 'SeeBuyGet never sends a text message about a parcel: you write through the app.',
    },
    answers: {
      title: 'What the receiver can answer',
      body: 'When the free time runs out, the receiver gets a notice in their SeeBuyGet app: “Your collection time has run out”. It tells them the parcel is still theirs, says what holding it costs so far, and offers four answers.',
      steps: [
        '“I am coming — hold it for me”: three more days, free the first time. A second time, those days are paid at your counter. Either way your shop is paid for the extra days counted so far.',
        '“Someone else will collect it”: the receiver names a person and gives them a code that starts with COL-. That code opens the parcel, and so does the receiver’s own.',
        '“I do not want it”: the receiver gives the parcel up. It stays in its slot until SeeBuyGet staff close it, and your bell tells you.',
        '“I never ordered this”: SeeBuyGet staff are told, and look into it. The parcel is not given up, and stays in its slot.',
      ],
      remember: 'Whatever the receiver answers, the parcel stays in its slot until it is collected or staff close it.',
    },
    giveup: {
      title: 'Nobody else can give it up',
      body: 'The goods belong to the person they are for. Only that person can give them up, in their own app: not the sender, not the store, and not you. A parcel given up goes on a list that SeeBuyGet staff work through, and so does one whose receiver has not answered for 14 days past the free time. They close it under the rules of your country, and your shop is paid for the days it held the parcel. Their notice then says what to do with the box: where your country’s rule for such goods is not yet in SeeBuyGet, keep it in its slot, still its owner’s; where it is, give it to the next driver who takes a bag to the hub, scanned out to them on “Hand to the bus”, or keep it aside until staff collect it. Your bell tells you at each step, and each notice opens where you do it.',
      steps: [
        'Keep the parcel in its slot until it leaves “Waiting to be collected”.',
        'Never sell it, open it, throw it away or hand it to anybody without a code.',
        'Somebody at your counter says they do not want their parcel? Once its free time has run out, they answer the notice in their own SeeBuyGet app, under My parcels.',
        'When staff close it, do with the box what their notice says, and nothing else.',
      ],
      remember: 'Only its owner can give a parcel up, and only SeeBuyGet staff close it.',
    },
    closed: {
      title: 'Closing for now stops the clock',
      body: 'While your shop is closed with “Close for now”, nobody can collect, so the free days of the parcels on your shelf stop running, and no extra days are counted. Customers and buses stop being sent to you, and the receivers of the parcels on your shelf are told. When you reopen, the time you were closed is added back.',
      steps: [
        'In “My shop”, tap “Close for now”, then “Yes, close for now”.',
        'Keep the parcels on your shelf safe while you are closed: they stay yours to look after.',
        'Back at work, tap “Reopen the shop”: the free days run again from where they stopped.',
      ],
      remember: 'Close in the app, not only the door: then the clock stops for your customers.',
    },
    wayback: {
      title: 'Goods coming back to their sender',
      body: 'When SeeBuyGet staff withdraw a person’s parcel at a hub, it comes back to the shop it was handed in at, under a new number on a new label. It is addressed to its sender, who collects it with a code of four digits from their SeeBuyGet app and pays the way back in cash at your counter. A store’s parcel called off at a hub can come back the same way: the store pays for it, and collects it with its own code. Where the screen asks “How is it paid?”, offer by phone or QR code first: that money goes to SeeBuyGet itself, and no cash is taken.',
      steps: [
        'Type the sender’s four-digit code in “Hand out” and tap “Find the parcel”; then scan the parcel’s label and tap “Find the parcel” again.',
        'The screen says “Collect … in cash: its way back”. Take that cash first.',
        'The amount comes off your float as you hand the parcel over. If your float is too low, the app asks you to top up first.',
        'Check the code and tap “Confirm handover”.',
      ],
      remember: 'Goods coming back are handed over like any parcel: the code, and the cash first.',
    },
    refused: {
      title: 'Freight refused at the door: the sender decides',
      body: 'A load you posted from your counter can be refused at the receiver’s door, whole or in part. The goods are the sender’s, so the sender decides where they go and pays the way; for a load you posted, that is your shop. The driver keeps the goods until you say. With no answer within 48 hours, they go back to where they were picked up, at your cost.',
      steps: [
        'Open “Freight”. The load says “Refused at the door: say where the goods go by …”.',
        'If you booked it for a customer, ask them where the goods should go.',
        'Choose “Back to …”, “To another place” or “Give them up”. Back or elsewhere, the driver takes them as a new load at their vehicle’s price.',
        'Confirm in the sheet: “Bring them back”, “Send them there” or “Give them up”. Given up, the receiver may keep them, or the carrier disposes of them at your cost.',
      ],
      remember: 'Refused goods: the sender decides where they go, and pays the way.',
    },
  },
  scenes: {
    late: {
      situation: 'Amina comes for her parcel five days after it was put on your shelf, with her code. The screen says “Collect … for the extra days”, with an amount. She says nobody told her, and asks you to let it go.',
      options: {
        waive: {
          say: 'Hand the parcel over and let the extra days go.',
          then: 'The record says the extra days were paid at your counter, so nobody pays your shop for them later. That money is simply lost to you.',
        },
        cash: {
          say: 'Take the amount on the screen in cash, then hand the parcel over.',
          then: 'Amina pays what her own app showed her, and your shop keeps it. Her parcel was safe in its slot the whole time.',
        },
        gone: {
          say: 'Tell her the parcel is no longer hers, because the free time is over.',
          then: 'That is not true: the goods are still hers, and her code still opens the parcel. She leaves without what was hers.',
        },
      },
      rule: 'Past the free window the parcel is still the receiver’s. Take the cash for the extra days first, then hand it over.',
    },
    throw: {
      situation: 'A parcel has been in its slot for three weeks, past the free window. Your shelf is nearly full. A neighbour tells you shops simply sell such parcels, or throw them away.',
      options: {
        keep: {
          say: 'Keep it in its slot. It leaves only with its code, or when SeeBuyGet staff close it.',
          then: 'The goods stay safe for their owner. If the receiver gives it up, or never answers, it goes to SeeBuyGet staff, who close it under your country’s rules and pay your shop for the days it held it.',
        },
        sell: {
          say: 'Sell it, and keep the money for the slot.',
          then: 'The goods were never yours. The record shows the parcel was in your slot, and your shop answers for it.',
        },
        open: {
          say: 'Open it to see whether it is worth keeping.',
          then: 'You opened somebody’s parcel. Whatever is missing later is your shop’s to answer for.',
        },
      },
      rule: 'A parcel nobody collects is still somebody’s. It stays in its slot until it is collected or SeeBuyGet staff close it.',
    },
    proxy: {
      situation: 'A neighbour comes for Amina’s parcel. They say Amina named them in her app, and they show a code that starts with COL-.',
      options: {
        refuse: {
          say: 'Refuse: only Amina may collect her own parcel.',
          then: 'Amina named this person in her app, and the code was made for them. They leave without the parcel, and it waits longer on your shelf.',
        },
        phone: {
          say: 'Hand it over without the code, because they know Amina’s name and the parcel’s number.',
          then: 'Anybody can know a name and a number. Without the code nobody can show who took the parcel.',
        },
        code: {
          say: 'Type the code, tap “Find the parcel” and hand it over as usual.',
          then: 'The code opens the parcel, and the record shows it was collected by the person Amina named. Any cash for extra days is taken first, as always.',
        },
      },
      rule: 'A code from the receiver opens the parcel for the person they named. Never hand over without a code.',
    },
    wayback: {
      situation: 'Peter’s parcel was withdrawn at a hub and came back to your shop. Peter comes with the four-digit code from his app. The screen says “Collect … in cash: its way back”. Peter says he paid already when he sent it.',
      options: {
        cash: {
          say: 'Take the amount on the screen in cash, then confirm the hand-over.',
          then: 'The way back is a journey of its own, and its sender pays for it. The amount comes off your float as you hand it over, and the cash in your hand covers it.',
        },
        free: {
          say: 'Hand it over without the money: he paid once already.',
          then: 'Your float is charged the way back as you hand it over, whatever you took. It comes out of your own pocket.',
        },
        later: {
          say: 'Hand it over, and let him pay next time he comes.',
          then: 'Your float is charged now. If he does not come back, the money is yours to lose.',
        },
      },
      rule: 'Goods coming back to their sender: take the cash for the way back first, then the code and the hand-over.',
    },
    refused: {
      situation: 'You booked freight at your counter for a customer. Under “Freight you posted” the load now says “Refused at the door: say where the goods go by …”. The customer who booked it is at your counter.',
      options: {
        nothing: {
          say: 'Do nothing: the driver will try the door again tomorrow.',
          then: 'The driver keeps the goods and waits for an answer. With none in time, they go back to where they were picked up, at your cost.',
        },
        giveup: {
          say: 'Tap “Give them up”, so that nobody has to pay for anything.',
          then: 'Nothing travels, but the goods are lost to the sender: the receiver may keep them, or the carrier disposes of them, and any cost of that is yours.',
        },
        ask: {
          say: 'Ask the customer where the goods should go, and choose it before the time shown.',
          then: 'The driver takes them where the sender says, as a new load at their vehicle’s price. The sender decided, and pays the way.',
        },
      },
      rule: 'Refused goods are the sender’s: the sender decides where they go, and pays the way.',
    },
    closed: {
      situation: 'There is a funeral in your family and you must close for three days. Five parcels are on your shelf for collection.',
      options: {
        away: {
          say: 'Lock the door and put a note on it.',
          then: 'The app still counts your shop as open. The parcels’ free days run out, extra days start to count, and receivers walk to a locked door.',
        },
        close: {
          say: 'In “My shop”, tap “Close for now”, then “Yes, close for now”.',
          then: 'Customers and buses stop being sent to you, and the free days stop running. When you reopen, the time you were closed is added back, and the receivers are told.',
        },
        move: {
          say: 'Carry the parcels to a friend’s shop nearby for the three days.',
          then: 'A parcel is handed over only at the shop it was sent to: the other shop’s app cannot hand it out, and the goods have left your care.',
        },
      },
      rule: 'Close in the app, not only the door: the free days of your parcels stop until you reopen.',
    },
  },
  questions: {
    free: {
      ask: 'How long is a parcel for collection free on your shelf?',
      options: {
        three: 'Three days from when it is put on the shelf.',
        seven: 'Seven days, or longer when the receiver asks for more time.',
        one: 'One day, then it goes back to its sender.',
      },
      why: 'The free time is three days from the moment the parcel is on your shelf. After that it is still the receiver’s, and each extra day costs a little.',
    },
    remind: {
      ask: 'How is a receiver reminded about a parcel waiting on your shelf?',
      options: {
        app: 'Once, in their SeeBuyGet app, after a day.',
        text: 'By a text message to their phone, every day until they come.',
        shop: 'Only by you, calling them on the phone.',
      },
      why: 'The network reminds a receiver once, in their app. Nobody is ever sent a text message about a parcel; after the reminder, you can write with “Message”.',
    },
    still: {
      ask: 'A parcel is past the free window, and its receiver comes with the right code. What do you do?',
      options: {
        hand: 'Hand it over as usual, once the cash for the extra days is paid.',
        refuse: 'Refuse it: the free window has passed.',
        staff: 'Ask SeeBuyGet staff for permission before you hand it over.',
      },
      why: 'The end of the free window changes what is owed, never whose parcel it is. The code still opens it.',
    },
    extra: {
      ask: 'The screen says “Collect … for the extra days”. When do you take that money?',
      options: {
        before: 'Before you hand the parcel over.',
        after: 'After the hand-over, if the customer agrees to pay it.',
        never: 'Never: it is charged to the receiver’s account later.',
      },
      why: 'The amount shows before the hand-over button on purpose: asking for money once the parcel is in their hands is a conversation nobody wins.',
    },
    keeps: {
      ask: 'A late receiver pays you for the extra days in cash. Whose money is it?',
      options: {
        shop: 'Your shop’s: it does not come off your float.',
        float: 'SeeBuyGet’s: put it aside for the next top-up of your float.',
        sender: 'The sender’s: they get it back once the parcel is collected.',
      },
      why: 'Your shop held the slot, so the money for the extra days is yours to keep. Nothing is taken off your float for it.',
    },
    cap: {
      ask: 'How much can the extra days cost a receiver at most?',
      options: {
        cap: 'At most 14 days, and never more than the parcel’s journey cost.',
        nolimit: 'There is no limit: every day adds the same amount.',
        value: 'As much as the goods are worth.',
      },
      why: 'A bill larger than the goods would make people give up their parcels. So it stops after 14 days, and never passes what the journey cost.',
    },
    giveup: {
      ask: 'A parcel has waited three weeks on your shelf. Who can give it up?',
      options: {
        receiver: 'Only the person it is for, in their own app.',
        store: 'The store or the sender, because they paid for the journey.',
        shop: 'Your shop, because it holds the slot.',
      },
      why: 'The goods belong to the person they are for. Nobody can give up what is not theirs.',
    },
    queue: {
      ask: 'The receiver answered “I do not want it”. What happens to the parcel?',
      options: {
        staff: 'It stays in its slot until SeeBuyGet staff close it.',
        bin: 'It is yours now: sell it or throw it away.',
        sender: 'You send it back to its sender yourself, as a new parcel at your own cost.',
      },
      why: 'A parcel given up goes on a list for SeeBuyGet staff. They close it under your country’s rules and pay your shop for the days it held it. Your bell tells you when it is given up, and when staff close it. Their notice says what to do with the box.',
    },
    notmine: {
      ask: 'The receiver answered “I never ordered this”. What do you do with the parcel?',
      options: {
        stays: 'Keep it in its slot: it is not given up.',
        throw: 'Throw it away: nobody wants it.',
        give: 'Give it to whoever comes first and asks for it, since nobody claims it.',
      },
      why: '“I never ordered this” is written on the parcel’s record, and SeeBuyGet staff are told. It is not the same as giving it up: the parcel stays where it is.',
    },
    silence: {
      ask: 'A receiver never answers about a parcel past its free time. What happens after 14 days?',
      options: {
        staff: 'It goes to SeeBuyGet staff to decide, and stays in its slot until they close it.',
        shop: 'It becomes your shop’s, to sell or to keep.',
        wait: 'Nothing at all: it waits on your shelf for as long as it takes, however many weeks or months that is.',
      },
      why: 'Silence has an end: 14 days past the free time it goes on the staff list, still its receiver’s. Your bell tells you, and your shop is paid for the days it held it.',
    },
    closed: {
      ask: 'You close with “Close for now” for two days. What happens to the free days of the parcels on your shelf?',
      options: {
        stop: 'They stop running, and the time you were closed is added back when you reopen.',
        run: 'They run on as usual.',
        end: 'They end at once, and the parcels go back.',
      },
      why: 'Nobody can collect from a closed shop, so nobody’s free time runs out while it is closed, and no extra days are counted.',
    },
    proxycode: {
      ask: 'Somebody the receiver named comes to collect the parcel. What do they show you?',
      options: {
        col: 'A code that starts with COL-, given to them by the receiver.',
        id: 'Only their ID card; no code is needed.',
        nothing: 'Nothing: the receiver phoned you, and you know their voice well.',
      },
      why: 'The receiver gets a code for the person they name. It opens the parcel as their own code does, and the record shows who took it.',
    },
    wayback: {
      ask: 'The screen says “Collect … in cash: its way back”. What is true?',
      options: {
        cash: 'Take the cash first: the amount comes off your float as you hand the parcel over.',
        free: 'Nothing is due: the sender paid when they first sent it.',
        float: 'Hand it over: SeeBuyGet takes it from the sender’s account.',
      },
      why: 'The way back is a journey of its own, paid by the sender in cash at your counter. Your float is charged as you hand it over, so the cash comes first.',
    },
    refused: {
      ask: 'A load you posted was refused at the door, and nobody answered within 48 hours. What happens?',
      options: {
        back: 'It goes back to where it was picked up, at your cost.',
        kept: 'The driver keeps the goods, and they are now the driver’s to sell.',
        free: 'It is left at the receiver’s door for nothing.',
      },
      why: 'With no answer from the sender in time, the driver who has the goods brings them back to where they were picked up, and the sender pays.',
    },
    whopays: {
      ask: 'Goods you posted as freight are refused at the door. Who decides where they go, and pays the way?',
      options: {
        sender: 'The sender: for a load you posted, your shop.',
        receiver: 'The receiver who refused them, because the goods went to their door.',
        driver: 'The driver who has them, out of the price they were paid.',
      },
      why: 'Refused goods are still the sender’s. The sender says where they go, and pays the way.',
    },
  },
};
