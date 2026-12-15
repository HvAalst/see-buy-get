import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE HUB APP, MODULE 2: THE HUB'S FEES. What it says is what the app does: a hub is paid the fees it sets (the
 * owner, 2026-10-26: "Its own fee"; MdpService.setPrice, sortPayOf, passOnFeeOf; HubArrivalService.setBulk, book, receive;
 * WalletGateService.sortLabour, passOnLabour, receivingLabour), and the help articles "Your sort fee", "Hand parcels in at a
 * hub, in bulk" and "Choose the zones your hub serves" are its source. A change of the fee screens changes this in the same
 * commit, and raises the version. Names of buttons and cards are the app's own words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'The hub’s fees: what it charges and what it is paid',
  summary: 'Your hub is paid the fees it sets: one for each parcel it sorts, one for each whole bag it passes on, and, where it takes stores’ parcels in bulk, one for each unit it counts in. Learn who sets them, what senders pay on top, what happens when a fee changes or goes above the ceiling, and when each is earned.',
  pages: {
    own: {
      title: 'Your hub’s fees are its own',
      body: 'A hub is paid the fees it sets: a sort fee for each parcel it sorts, and a fee for each whole bag it passes on unopened. A hub that takes stores’ parcels in bulk can charge for each unit it takes in, and a hub with a counter has a counter fee of its own. Only the hub’s owner sets them. A hub that never set a sort fee starts at its company’s list figure. SeeBuyGet staff never set a hub’s fee.',
      steps: [
        'Open “Hub settings”: tap your picture.',
        'The card “Your sort fee” shows your fee for one parcel and, under it, your fee for a bag passed on unopened.',
        'The people who work your floor do not see this card: the fee and the hub’s money stay with the owner.',
      ],
      remember: 'Only the hub’s owner sets the hub’s fees, and the hub is paid the fees it sets.',
    },
    paid: {
      title: 'What the sender pays, and what you are paid',
      body: 'Senders pay your sort fee for every parcel your hub sorts. What they pay is more than your fee: SeeBuyGet’s own fee is added on top, and tax. Your receiving fee works the same way: the store pays it with SeeBuyGet’s fee and tax on top. You are paid your fee in full, in your own money. Nothing is taken off it.',
      remember: 'Your fee reaches you whole: what SeeBuyGet charges on top is never taken from it.',
    },
    near: {
      title: 'Your fee is public, and nearby hubs compete on it',
      body: 'Nearby hubs see your sort fee, as you see theirs. A shop sends its parcels to the nearest hub that serves its zone and has room on its floor. A cheaper hub with room is chosen instead when it is no more than a tenth farther.',
      steps: [
        'In “Hub settings”, on the card “Your sort fee”, tap “Fees near you”.',
        'Read what most nearby hubs charge, and their fees “Hub by hub”, each with how far it is.',
        'Where your fee differs from theirs, a button offers to set yours to the fee in the middle of theirs. Whether you tap it is your choice.',
      ],
      remember: 'A cheaper hub with room wins a shop’s parcels when it is no more than a tenth farther than the nearest.',
    },
    change: {
      title: 'Change your fee',
      body: 'The owner changes the fee for a parcel and the fee for a bag passed on together, on one sheet. The sheet says the ceiling for your country: up to it, the new fee is yours at once.',
      steps: [
        'In “Hub settings”, on the card “Your sort fee”, tap “Change my fee”.',
        'Give the fee for one parcel under “Fee per parcel”, and the fee under “Your fee for a bag passed on unopened”.',
        'Tap “Save the new fee”. Changed your mind? Tap “Keep it as it is”.',
        'Up to the ceiling, the app says “Sort fee updated”. Above it, the app says “Sent for approval”.',
      ],
      remember: 'Up to the ceiling the sheet names, your new fee is yours at once.',
    },
    ceiling: {
      title: 'Above the ceiling, SeeBuyGet approves first',
      body: 'A fee above your country’s ceiling waits for SeeBuyGet staff. Until they decide, the card says which fee waits, and you are paid your fee as it was. Your bell tells you when they have decided. If they do not approve it, the card says why, and your fee stays as it was.',
      steps: [
        'Read the line on the card “Your sort fee”: it says which fee waits for approval.',
        'Go on working as on any day: nothing on the floor waits for the answer.',
        'Not approved: read why on the card. You can ask again, or choose a fee up to the ceiling.',
      ],
      remember: 'While a fee waits for approval, you are paid your fee as it was.',
    },
    sold: {
      title: 'A parcel already sold keeps its fee',
      body: 'A parcel is priced when it is sold, with your fee as it was then. When you change your fee, the parcels already sold keep the fee they were sold at, whether you raised it or lowered it. Only parcels sold after the change carry the new fee. A store’s booking for parcels in bulk keeps the receiving fee it was booked at, in the same way.',
      remember: 'Change your fee whenever you choose: what was sold before keeps the fee it was sold at.',
    },
    receiving: {
      title: 'Your fee for stores’ parcels in bulk',
      body: 'A hub that takes stores’ parcels in bulk can charge for each pallet, carton, cage or sack it takes in. The store pays when it books, for each unit. You are paid for each unit you count in at your door. A kind left blank is taken in for nothing.',
      steps: [
        'In “Coming in”, the owner taps “Take parcels in bulk”, or “Change days, hours or doors” where the hub takes them already.',
        'Under “What you charge to take in each unit (optional)”, give a fee for each kind, or leave it blank. Tap “Save”.',
        'At the door, count what came and tap “Taken in at the door”. The arrival then says what was paid to you for receiving.',
        'Fewer than booked: the store gets the rest back. More: the store pays for the others now, at the fee it booked at; where it cannot, take in only what it booked.',
      ],
      remember: 'You are paid for what you count in at your door, at the fee the store booked at.',
    },
    earned: {
      title: 'When you earn your fee, and where you see it',
      body: 'Your fee is earned the moment the work is done: a parcel when it is sorted, into its bag or onto your own counter’s shelf; a whole bag when it is received on its seal and passed on; units when they are counted in at your door. It waits for nothing else, not even for the receiver to collect the parcel.',
      steps: [
        'In “Hub settings”, the card “What you earned and were paid” shows this week and last, Sunday to Saturday: sorting, bags passed on and receiving, how many and how much. Tap a line to see each one. In “Coming in”, an arrival you took in also says “Paid to you for receiving”, with the sum.',
        'Where a partner company contracts and pays for the network in your country, that card is not shown: the owner’s home screen shows “What the partner owes you” instead, step by step.',
        'Where your country pays to a number or a bank account, say which under Settings, on the row “Payout number” or “Payout bank account”.',
      ],
      remember: 'Your fee is earned when the work is done: the sort, the bag passed on, the count at your door.',
    },
  },
  scenes: {
    lower: {
      situation: 'Amina owns a hub in Kibera. She wants to lower her sort fee from 50 to 40 a parcel. Two hundred parcels sold last week are on her floor, still to be sorted.',
      options: {
        wait: {
          say: 'Wait until those parcels are sorted, so that they are not paid at the lower fee.',
          then: 'Nothing is gained: they keep the fee they were sold at, whenever she changes it. Meanwhile, new parcels are sold at her old fee for days longer.',
        },
        now: {
          say: 'Change it now, with “Change my fee” in “Hub settings”.',
          then: 'The two hundred parcels are paid 50 each, the fee they were sold at. Parcels sold from now on carry 40.',
        },
        ask: {
          say: 'Ask SeeBuyGet staff to change it for new parcels only.',
          then: 'Staff never set a hub’s fee: it is the owner’s. And there is nothing to ask: a new fee already counts only for parcels sold after it.',
        },
      },
      rule: 'A parcel already sold keeps the fee it was sold at. A new fee counts for parcels sold after it.',
    },
    ceiling: {
      situation: 'Amina saves a fee of 80 a parcel. The sheet said up to 60 is hers at once. The card now says the fee waits for SeeBuyGet to approve it. The floor is full of parcels.',
      options: {
        sort: {
          say: 'Go on sorting as on any day, and wait for the bell.',
          then: 'Each parcel is paid her fee as it was until staff decide. The bell tells her what they decided; if they do not approve it, the card says why.',
        },
        stop: {
          say: 'Stop sorting until the new fee is approved, so that no parcel is sorted at the old fee.',
          then: 'Parcels stand still and bags leave late, and nothing is gained: those parcels were sold at the old fee and keep it, whatever staff decide.',
        },
        again: {
          say: 'Save 80 again and again until it goes through.',
          then: 'Each save is a new ask above the ceiling, and staff take the oldest asks first: she only moves to the back. Her fee stays as it was.',
        },
      },
      rule: 'Above the ceiling a fee waits for SeeBuyGet staff. Until they decide, the hub is paid its fee as it was.',
    },
    clerk: {
      situation: 'Peter works the floor at a hub. A store’s driver asks him to charge their store less for each parcel, since they bring so many.',
      options: {
        staff: {
          say: 'Ask SeeBuyGet staff to set a lower fee for that store.',
          then: 'Staff never set a hub’s fee, for one store or for all. The fee stays the owner’s to decide.',
        },
        promise: {
          say: 'Promise them a lower fee, and tell the owner later.',
          then: 'Peter cannot change the fee, and the store pays the fee the hub shows, as every sender does. The promise cannot be kept.',
        },
        owner: {
          say: 'Tell them the fee is the owner’s to set, one fee for every sender, and pass their request on to the owner.',
          then: 'The store hears the truth, and the owner decides. Whatever the owner sets shows on the card “Your sort fee”, and nearby hubs see it.',
        },
      },
      rule: 'The hub’s fee is its owner’s to set, one fee for every sender. The people on the floor pass a request on and promise nothing.',
    },
    near: {
      situation: 'Amina charges 60 a parcel. “Fees near you” says most nearby hubs charge between 35 and 45. Her hub serves three zones, yet few parcels come to it.',
      options: {
        zones: {
          say: 'Serve more zones: the fee has nothing to do with where parcels go.',
          then: 'More zones can bring more parcels, but the fee does count: where a cheaper hub with room is no more than a tenth farther than hers, the shop’s parcels go there.',
        },
        fee: {
          say: 'Look at the fees “Hub by hub” and decide her fee, knowing that a cheaper hub with room is chosen when it is no more than a tenth farther.',
          then: 'She decides with the rule in front of her. Whatever she sets is what she is paid, and nearby hubs see it.',
        },
        wait: {
          say: 'Wait: shops choose their hub themselves, and will come to her in time.',
          then: 'Shops do not pick a hub by hand. Their parcels go to the nearest hub serving their zone with room, or a cheaper one no more than a tenth farther.',
        },
      },
      rule: 'A hub’s fee is public. A cheaper hub with room is chosen when it is no more than a tenth farther than the nearest.',
    },
    bulk: {
      situation: 'A store booked 10 pallets at Amina’s hub when she charged 200 a pallet. She has raised it to 250 since. On the day, 12 pallets come.',
      options: {
        new: {
          say: 'Ask the store’s driver for 50 more on each pallet, in cash, since the fee is 250 now.',
          then: 'The booking keeps the fee it was booked at. Cash at the door is outside the app, and nothing of it is on the record.',
        },
        short: {
          say: 'Count 10, so that nothing more is charged, and take the other 2 in anyway.',
          then: 'The record is now wrong: two pallets stand on her floor that nobody counted in, and she is paid for 10.',
        },
        count: {
          say: 'Count 12 and tap “Taken in at the door”.',
          then: 'The store pays for the other 2 now, at the 200 it booked at. If its balance cannot carry them, the app says so, and she takes in only the 10. She is paid 200 for each pallet counted in.',
        },
      },
      rule: 'Count what really came. A booking keeps the receiving fee it was booked at, for the extra units too.',
    },
    passon: {
      situation: 'A whole bag for a hub further on is dropped at your hub. Peter says the hub earns more by sorting each parcel than by passing one bag on, so he wants to open it.',
      options: {
        pass: {
          say: 'Receive it on its seal and let it go on unopened, as the app says.',
          then: 'The hub is paid its fee for a bag passed on, and the bag reaches the next hub as it was closed.',
        },
        open: {
          say: 'Open it and sort the parcels one by one.',
          then: 'A whole bag for further on is not sorted here. Opened, its seal is broken, and the next hub finds it not as it was closed.',
        },
        hold: {
          say: 'Keep it on the floor until the hub it is for asks for it.',
          then: 'A whole bag for further on is offered to drivers as it is. Kept back, its parcels arrive late, and nothing more is earned.',
        },
      },
      rule: 'A whole bag for a hub further on is passed on unopened, for your fee for a bag passed on.',
    },
  },
  questions: {
    who: {
      ask: 'Who sets your hub’s sort fee?',
      options: {
        owner: 'The hub’s owner.',
        staff: 'SeeBuyGet staff, one fee for every hub in the country.',
        people: 'Whoever runs the floor that day.',
      },
      why: 'Only the owner sees the card “Your sort fee” and changes it. SeeBuyGet staff never set it; they only approve a fee above the ceiling.',
    },
    start: {
      ask: 'A hub has never set a sort fee. What is it paid for each parcel it sorts?',
      options: {
        list: 'Its company’s list figure.',
        nothing: 'Nothing, until its owner sets a fee of its own for the hub.',
        median: 'What the nearby hubs charge.',
      },
      why: 'A hub that set no fee starts at its company’s list figure, until its owner sets its own.',
    },
    ontop: {
      ask: 'A sender pays for a parcel your hub sorts. How much of your sort fee reaches you?',
      options: {
        all: 'All of it.',
        less: 'Your fee, less a share that SeeBuyGet keeps for running the network.',
        half: 'Half: the other half goes to the shop.',
      },
      why: 'SeeBuyGet’s own fee and tax are added on top of yours for the sender. Nothing is taken off your fee.',
    },
    sold: {
      ask: 'You raise your sort fee from 40 to 50. A parcel sold yesterday is sorted today. What are you paid for it?',
      options: {
        old: '40: the fee it was sold at.',
        new: '50, because the fee in force on the day it is sorted is the one that counts.',
        both: '45, halfway between the two.',
      },
      why: 'A parcel already sold keeps the fee it was sold at. The new fee counts for parcels sold after the change.',
    },
    ceiling: {
      ask: 'You asked for a fee above your country’s ceiling. What are you paid until SeeBuyGet staff decide?',
      options: {
        was: 'Your fee as it was.',
        asked: 'The fee you asked for, from the moment you saved it on the sheet.',
        none: 'Nothing for sorting.',
      },
      why: 'A fee above the ceiling waits for staff. Until they decide, you are paid your fee as it was.',
    },
    refused: {
      ask: 'SeeBuyGet staff did not approve the fee you asked for. Where do you read why?',
      options: {
        card: 'On the card “Your sort fee”.',
        email: 'In a letter sent to the hub’s email address a few days later.',
        never: 'Nowhere: staff do not say why.',
      },
      why: 'The card says why, and your bell tells you that they decided. Your fee stays as it was.',
    },
    near: {
      ask: 'What does “Fees near you” show?',
      options: {
        hubs: 'What nearby hubs charge to sort one parcel, as a range and hub by hub.',
        shops: 'What shops near you charge senders.',
        paid: 'What each nearby hub was paid last month.',
      },
      why: 'Your sort fee is public: nearby hubs see yours as you see theirs, and compete on it.',
    },
    cheaper: {
      ask: 'Two hubs serve a shop’s zone, and both have room. Yours is a little farther, and cheaper. Where do the shop’s parcels go?',
      options: {
        yours: 'To yours, if it is no more than a tenth farther.',
        nearest: 'To the nearest one, always, whatever the two of them charge for sorting.',
        shop: 'Wherever the shop chooses.',
      },
      why: 'A cheaper hub with room is chosen when it is no more than a tenth farther than the nearest.',
    },
    passon: {
      ask: 'When are you paid your fee for a bag passed on?',
      options: {
        passed: 'When a whole bag for a hub further on is received on its seal here and passed on.',
        opened: 'When you open a bag and sort what is in it.',
        loaded: 'When a driver loads any bag at your door.',
      },
      why: 'A whole bag for further on is not opened here: it is received on its seal and sent on, and you are paid your fee for it.',
    },
    counter: {
      ask: 'Your hub also hands out at a counter. What does the counter charge for a parcel?',
      options: {
        own: 'Its own fee, said when you open it.',
        same: 'Your sort fee, because the counter belongs to the same hub and its owner.',
        list: 'The company’s list figure.',
      },
      why: 'The counter’s fee is its own, beside your sort fee: senders and buyers see it as they see a shop’s.',
    },
    bulkfee: {
      ask: 'Under “What you charge to take in each unit (optional)”, you leave sacks blank. What happens?',
      options: {
        free: 'You take sacks in for nothing.',
        list: 'The store pays the company’s list figure for each sack.',
        refused: 'Stores cannot book sacks.',
      },
      why: 'A kind left blank is taken in for nothing. Stores can still book it.',
    },
    booked: {
      ask: 'A store booked pallets at your old receiving fee. You have raised it since. What fee counts when they come?',
      options: {
        booked: 'The fee it booked at.',
        new: 'Your new fee: the store pays the difference at the door.',
        choose: 'Whichever you choose.',
      },
      why: 'A booking keeps the receiving fee it was booked at, for any extra units too.',
    },
    fewer: {
      ask: 'A store booked 8 pallets and 6 come. You count 6 and tap “Taken in at the door”. What happens?',
      options: {
        six: 'You are paid for 6, and the store gets the other 2 back.',
        eight: 'You are paid for 8: the store booked them.',
        none: 'Nothing is paid until all 8 have come.',
      },
      why: 'You are paid for each unit you count in. What was booked and not counted goes back to the store.',
    },
    when: {
      ask: 'When is your sort fee earned for a parcel?',
      options: {
        sorted: 'When it is sorted at your hub: into its bag, or onto your counter’s shelf.',
        collected: 'When its receiver collects it.',
        month: 'At the end of the month.',
      },
      why: 'Your fee is earned the moment the work is done at your hub.',
    },
  },
};
