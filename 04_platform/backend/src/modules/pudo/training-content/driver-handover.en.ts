import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE DRIVER APP, MODULE 1: TAKING AND HANDING OVER. What it says is what the app does (the help articles
 * "Carry a road route’s bags, and show your badge", "Confirming a hub’s load-out list", "Close, take and receive a sealed
 * bag", "Deliver with a code", "Deliver a load and record who took it" and "Work with no signal" are its source); a change
 * of a hand-over changes this in the same commit, and raises the version. Names of buttons and notes are the app's own
 * words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Taking and handing over parcels, bags and loads',
  summary: 'What a shop or hub hands you goes by your badge and is counted. What you hand over goes by the receiver’s code. Know what to do when a count is short, a bag is cut, a receiver has no code, goods are damaged, or there is no signal.',
  pages: {
    badge: {
      title: 'Your badge is yours alone',
      body: 'A shop or hub hands you parcels and bags by your badge: they scan it, or type the code under it. That code is new each shift, so your badge number alone hands over nothing. Whatever they hand over against your badge is on your record, whoever carries it.',
      steps: [
        'At the counter, tap “Show my badge” and hold it up yourself.',
        'Never send a photo of your badge, or its code, to anybody, a colleague included.',
        'Open “Badge photo” in the menu and look that it is you. Not you: tap “This is not me” at once, then “Yes, take it off”.',
      ],
      remember: 'The counter compares you with the photo beside your badge, and hands nothing to anybody else.',
    },
    count: {
      title: 'Count before you confirm',
      body: 'A hub that loads bags onto you sends a load-out list, and a shop that hands you loose parcels sends a notice. Both come into your bell. What you confirm says all of it is with you, and once confirmed it stays confirmed.',
      steps: [
        'Count what is in your vehicle against the list or the notice.',
        'A hub’s list, all there: tap “Confirm: this is what I took”. Not right: say so at the hub before you drive off, and do not confirm it.',
        'Loose parcels, all there: tap “All of them are with me”.',
        'Some missing: tap “Some are not with me”, tick each one that is not with you, and tap “Send the ones not with me”. The shop is told, and answers what it found.',
      ],
      remember: 'Confirm only what is in your vehicle, and say what is short before you leave.',
    },
    bags: {
      title: 'Bags: read the seal, report what is wrong',
      body: 'A bag a shop or hub loaded onto you by your badge is received nowhere until you read its seal and photograph it. Your reading shows the bag as you took it. A bag that is cut, or not as it was closed, is never opened and never taped: it is reported where it is.',
      steps: [
        'Under “My loads”, tap the bag, then “Read its seal”, read the number off the seal and photograph the bag.',
        'Cut or not right: tap “Something is not right with this bag”, photograph it as it is, and send the report. The bag is held and SeeBuyGet operations is told.',
        'Its shop shut when you came: tap “Shop shut when you came?”, pick up to three shops under “Shops near it with room”, and tap “Ask the buyers”.',
        'No shop near it has room: keep the bag with you and call operations.',
      ],
      remember: 'Whoever receives a bag reads its seal again before opening it, so what you found must be on record before it leaves your hands.',
    },
    pickup: {
      title: 'Taking a load, and on the road',
      body: 'At pickup, what is already wrong with the goods goes on the consignment note as your reservation: the note then shows they were like that before you took them. Until the goods are on your vehicle, you can hand a load back. On the road, a load held by police or customs is said in the app at once.',
      steps: [
        'A torn sack or a short count: write it under “Anything wrong with the goods as handed over? (optional)” before you tap “Confirm pickup”.',
        'You cannot take it: open the load, tap “I cannot take this load”, and say why. It goes back on the market, with your reason on the record.',
        'Held: tap “Held by police or customs?”, say who holds it, then “Say it — operations is told”. Operations, the shipper and your office are told.',
        'When you drive on, tap “Let go — we drive on”.',
      ],
      remember: 'Say it in the app as it happens: a reservation at pickup, a hand-back with its reason, a hold on the road.',
    },
    door: {
      title: 'At the door: the code, nobody there, refused',
      body: 'A load the sender paid first is handed over only against its delivery code. Without the code, or the sender saying it arrived, it is not delivered and you are not paid for it. When you cannot deliver, the goods stay with you and the sender is told in their app. SeeBuyGet never texts a receiver.',
      steps: [
        'Ask for the code and type it under “Delivery code”. Where the app shows a name, check it is the person in front of you.',
        'No code: tap “I could not deliver”, choose “They do not have the delivery code”, wait a moment, then try again.',
        'Nobody there: tap “I could not deliver”, say what happened, and tap “Record the failed attempt”.',
        'Refused: keep the goods. Within 48 hours the sender says where they go: back, another place, or given up. You carry them on as a new load the sender pays for; with no answer, they go back to where they were picked up.',
      ],
      remember: 'Hand over against the code, and keep what you could not deliver until the sender says where it goes.',
    },
    damage: {
      title: 'Damage is reported, not judged',
      body: 'At the door nobody decides whose fault damage is, and nobody pays: not you, not the receiver, not SeeBuyGet. You write down only what the receiver found, with a photo. It goes on the consignment note beside the receiver’s name, the delivery still stands, and the sender is told.',
      steps: [
        'Count the packages with the receiver against the note.',
        'Tick “The receiver found something not as the note says”, write only what was found, and add a photo of what is damaged.',
        'A problem reported later is under “My loads”, in “Problems reported”. Answer once: what you saw at pickup and at the door, with a photo of your own if you have one. Your answer is shown beside the report.',
      ],
      remember: 'Write what was found, never who is to blame, and hand over no cash.',
    },
    paid: {
      title: 'A load the shipper pays you for directly',
      body: 'Some loads say that the shipper pays you directly, at the price agreed. For those, SeeBuyGet pays you nothing: the shipper pays you. A payment message on somebody else’s phone can be faked.',
      steps: [
        'Look on your own phone that the money came.',
        'Once the shipper has paid you, tick “The shipper paid me …” as you hand the goods over.',
        'Not paid at the door: you decide whether to hand it over. Later, say “I was paid”, or “Not paid yet” under Earnings.',
      ],
      remember: 'Believe your own phone, never the shipper’s screen.',
    },
    signal: {
      title: 'No signal',
      body: 'A shop or hub hands you nothing while there is no signal: your badge must be checked as it happens. You can still take a bag yourself by scanning its QR code at the bag: it waits on your phone, not yet confirmed, and goes when there is signal. A number typed with its check code needs signal.',
      steps: [
        'Turn your phone’s location on, and stand by the bag.',
        'Scan its QR code, read its seal and photograph the bag.',
      ],
      remember: 'Start your shift where there is signal: ending it, and a seal reading, can wait on your phone.',
    },
  },
  scenes: {
    badge: {
      situation: 'A colleague on another vehicle offers to collect your bags at a shop across town. They ask you to send them a photo of your badge screen.',
      options: {
        photo: {
          say: 'Send the photo: the shop can scan it from their phone.',
          then: 'The shop sees your photo and your name beside the badge, not your colleague’s, and should hand nothing over. If it does, the bags are on your record while somebody else carries them.',
        },
        no: {
          say: 'Say no, and collect them yourself.',
          then: 'The bags go to the person whose badge is scanned, and the record says who has them. Nothing is on your name that is not in your hands.',
        },
        code: {
          say: 'Send them the code under your badge instead of the photo.',
          then: 'The code works all shift long. What is handed over against it is on your record, carried by somebody the counter never checked.',
        },
      },
      rule: 'Your badge is yours alone. A counter hands over only to the person in the badge photo, and what it hands over is on that person’s record.',
    },
    loose: {
      situation: 'A shop handed you loose parcels. The notice in your bell lists seven. In your vehicle you count six.',
      options: {
        all: {
          say: 'Tap “All of them are with me”. The shop will find the last one.',
          then: 'You have confirmed a parcel that is not with you. If it is missing later, your own answer says you had it.',
        },
        ignore: {
          say: 'Leave the notice. It is only one parcel.',
          then: 'The shop is not told that one is missing, so nobody looks for it while it may still be on the shop’s floor.',
        },
        some: {
          say: 'Tap “Some are not with me”, tick the one that is not with you, and tap “Send the ones not with me”.',
          then: 'The shop is told which one and answers what it found. Your answer moves no parcel and charges nobody.',
        },
      },
      rule: 'Count before you confirm. Confirm only what is in your vehicle.',
    },
    cut: {
      situation: 'At a stop you see that a bag you carry has been cut open along one side.',
      options: {
        report: {
          say: 'Tap “Something is not right with this bag”, photograph it as it is, and send the report.',
          then: 'The bag is held where it is and SeeBuyGet operations is told. It changes hands with nobody until operations has looked and released it.',
        },
        tape: {
          say: 'Tape it closed and deliver it as usual.',
          then: 'Whoever receives it looks at the bag before opening it. The tape is found there, and the bag was last in your hands.',
        },
        check: {
          say: 'Open it to see what is missing, then report it.',
          then: 'Once you have opened it, nobody can tell what was taken before it came to you and what after.',
        },
      },
      rule: 'A bag that is not as it was closed is reported with a photograph and held. Never open it.',
    },
    door: {
      situation: 'You deliver a load the sender paid first. The app asks for the “Delivery code”. The person at the door says they are the receiver and shows an ID card, but they do not have the code.',
      options: {
        hand: {
          say: 'Hand it over: the ID card shows who they are.',
          then: 'Without the code, or the sender saying it arrived, it was not delivered: the carriage price goes back to the person who paid, and you are not paid for the load.',
        },
        nocode: {
          say: 'Tap “I could not deliver”, choose “They do not have the delivery code”, and wait a moment.',
          then: 'The code is sent to them again and the sender is asked to say it arrived. Then try again, and hand it over with the code.',
        },
        later: {
          say: 'Leave the goods with them, and type the code when they find it.',
          then: 'The goods are out of your hands with nothing to show for it. If the code never comes, it was not delivered, and you are not paid.',
        },
      },
      rule: 'A load the sender paid first is handed over against its delivery code.',
    },
    damage: {
      situation: 'At the door the receiver opens a box and finds a broken part. They ask you to pay for it now.',
      options: {
        pay: {
          say: 'Give them some cash so that everybody can move on.',
          then: 'SeeBuyGet does not judge the claim or pay it, and neither does anybody at the door. Cash you hand over is recorded nowhere, and a claim can still be made.',
        },
        judge: {
          say: 'Write on the note that it is the sender’s packing, not your fault.',
          then: 'Fault is not decided at the door, by you or by anybody. The note keeps what was found, and your words of blame are kept with it.',
        },
        note: {
          say: 'Tick “The receiver found something not as the note says”, write only what they found, and add a photo.',
          then: 'It goes on the note beside the receiver’s name, the delivery still stands, and the sender is told.',
        },
      },
      rule: 'Damage is reported, not judged. Write what was found, add a photo, and nobody pays at the door.',
    },
    signal: {
      situation: 'There is no signal at a shop. You have come for a closed bag that is on your loads. The shopkeeper offers to scan your badge so that you can go.',
      options: {
        scan: {
          say: 'With your phone’s location on, stand by the bag, scan its QR code, read its seal and photograph it.',
          then: 'The bag is kept on your phone, not yet confirmed, and goes the moment there is signal.',
        },
        badge: {
          say: 'Let them scan your badge: it goes through when the signal is back.',
          then: 'A shop or hub hands a bag to a driver only with signal: the badge is checked as it happens. Nothing is kept on their phone.',
        },
        typed: {
          say: 'Type the bag’s number and the check code under its QR code.',
          then: 'A number typed with its check code needs signal too. The app says so, and the bag stays at the shop.',
        },
      },
      rule: 'No signal: take a bag yourself by scanning its QR code at the bag. A shop or hub hands you nothing until there is signal.',
    },
  },
  questions: {
    badgecode: {
      ask: 'What does a shop or hub need from you to hand you their parcels?',
      options: {
        number: 'Your badge number, read out to them.',
        badge: 'Your badge from “Show my badge”, scanned or its code typed.',
        plate: 'Your vehicle’s plate and the name you signed up with.',
      },
      why: 'The code at the end is new each shift: your badge number on its own hands over nothing.',
    },
    photo: {
      ask: 'The badge photo that counters show is not you. What do you do?',
      options: {
        wait: 'Tell your office about it at the end of the month.',
        id: 'Say nothing, and show counters your ID card instead.',
        notme: 'Tap “This is not me” under it at once.',
      },
      why: 'Counters stop showing it at once, and SeeBuyGet looks at it. A counter hands nothing to someone who is not the person in the photo.',
    },
    loadout: {
      ask: 'A hub’s load-out list says five bags. Four are in your vehicle. What do you do?',
      options: {
        say: 'Say so at the hub before you drive off, and do not confirm it.',
        confirm: 'Confirm it, and send the hub a message about it later in the day.',
        drive: 'Drive off: the next hub will count them.',
      },
      why: 'Once confirmed, it stays confirmed. A list you confirm says all of it is with you.',
    },
    carried: {
      ask: 'A hub loaded a bag onto you by your badge. Under “My loads” it says “Read its seal”. Why?',
      options: {
        records: 'It is for your own records only.',
        pay: 'It is how you are paid for carrying the bag.',
        received: 'The bag is received nowhere until you read its seal and photograph it.',
      },
      why: 'Your reading shows the bag as you took it. Whoever receives it reads the seal again before opening it.',
    },
    closed: {
      ask: 'You arrive with a bag and its shop is shut. What do you do?',
      options: {
        leave: 'Leave the bag with a neighbour of the shop and take a photo as proof.',
        find: 'Tap “Shop shut when you came?”, pick up to three shops near it, and tap “Ask the buyers”.',
        home: 'Keep it until the shop opens again, and tell nobody.',
      },
      why: 'The shop and operations are told it was shut, and the buyers choose from your pick. Where no shop near it has room, keep the bag and call operations.',
    },
    text: {
      ask: 'Nobody is at the door to take a load. What do you do?',
      options: {
        sms: 'Look up the receiver’s phone number and send them a text message saying that you were there.',
        leave: 'Leave the goods at the door and take a photo.',
        app: 'Tap “I could not deliver”, say what happened, and tap “Record the failed attempt”.',
      },
      why: 'The goods stay with you and the sender is told in their app, so they can ring the receiver or tell you where to take them. SeeBuyGet never texts a receiver.',
    },
    refused: {
      ask: 'The receiver refuses the goods at the door. What happens to them?',
      options: {
        keep: 'You keep them until the sender says where they go.',
        leave: 'You leave them at the door: refused or not, they were brought there and the job is done.',
        hub: 'You take them to the nearest hub.',
      },
      why: 'The sender has 48 hours to say: back, another place, or given up. You carry them on as a new load the sender pays for. With no answer they go back to where they were picked up.',
    },
    reservation: {
      ask: 'At pickup one sack is torn. What do you do?',
      options: {
        later: 'Say so at the door when you deliver.',
        note: 'Write it in the box for anything wrong before you tap “Confirm pickup”.',
        fix: 'Tape it and say nothing; it is only a small tear.',
      },
      why: 'It goes on the consignment note as your reservation: the note then shows the goods were like that before you took them over.',
    },
    held: {
      ask: 'Police stop you on the road and hold a load. What do you do in the app?',
      options: {
        office: 'Nothing in the app: ring your office, and let them tell the shipper and SeeBuyGet if they want to.',
        drive: 'Mark the load delivered, because it is out of your hands.',
        say: 'Tap “Held by police or customs?”, say who holds it, then “Say it — operations is told”.',
      },
      why: 'Operations, the shipper and your office are told at once. When you drive on, tap “Let go — we drive on”.',
    },
    nosignal: {
      ask: 'Which of these needs signal?',
      options: {
        end: 'Ending your shift.',
        start: 'Starting a shift.',
        seal: 'Reading the seal of a bag a hub loaded onto you.',
      },
      why: 'Ending a shift and a seal reading wait on your phone and go when there is signal. Starting a shift and taking an offer need a connection.',
    },
    shipper: {
      ask: 'A load says “The shipper pays you directly, at the price agreed here.” Who pays you for it?',
      options: {
        sbg: 'SeeBuyGet, a day after delivery.',
        receiver: 'The receiver, in cash at the door.',
        shipper: 'The shipper, at the price agreed.',
      },
      why: 'SeeBuyGet pays nothing for such a load. Once they have paid, tick that you were paid; if they have not, you can say so later under Earnings.',
    },
    payphone: {
      ask: 'The shipper shows you a payment message on their phone. What do you do?',
      options: {
        theirs: 'Their screen is enough: tick that you were paid.',
        own: 'Look on your own phone that the money came.',
        photo: 'Photograph their screen as proof, and tick that you were paid.',
      },
      why: 'A payment message can be faked. Your own phone shows whether you were paid.',
    },
    handback: {
      ask: 'You claimed a load. Before pickup your vehicle has a problem. What do you do?',
      options: {
        handback: 'Open the load, tap “I cannot take this load”, and say why.',
        silent: 'Do not go; the load lapses by itself after a while.',
        friend: 'Give the load to another driver you know, without telling anybody.',
      },
      why: 'Until the goods are on the vehicle, a load can be handed back. It goes back on the market, and your reason is on the record.',
    },
    answer: {
      ask: 'A problem is reported on a load you delivered, under “My loads › Problems reported”. What do you do?',
      options: {
        call: 'Ring the person who reported it and agree between the two of you what should be paid back to them.',
        once: 'Answer once: what you saw at pickup and at the door, with a photo of your own if you have one.',
        nothing: 'Nothing: staff decide it without you.',
      },
      why: 'Your answer is shown beside the report. The outcome is read from what was recorded, the same for everybody.',
    },
  },
};
