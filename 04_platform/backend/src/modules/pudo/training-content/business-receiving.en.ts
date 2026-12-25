import type { TrainingWords } from '../training.types';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE: RECEIVING GOODS. What it says is what the app does for a business that receives:
 * “Coming in” (InboundScreen, InboundDetail), the code of a place (inbound.ts), what the driver records at the door
 * (dispatch.service.ts: the receiver’s name, a photo, what was found), “Still expected”, the receiver’s copy of the
 * consignment note (without the carriage price unless the carriage is the receiver’s), a claim (LoadClaimPanel, side
 * “receiver”: the trade term says who claims, seven days) and refused goods (the sender decides and pays, 48 hours). The
 * help articles business-coming-in and electronic-note are its source. A change of these screens changes this in the same
 * commit, and raises the version. Names of buttons and cards are the app’s own words, in the app’s quotation marks.
 */
export const en: TrainingWords = {
  title: 'Receiving goods: your places, what is coming in, and your copy of the note',
  summary: 'For a business that receives goods from its suppliers. Learn how a place of yours gets a code, how to read what is on its way, what is recorded at the door, what stays expected when not everything came, and what your copy of the consignment note is for. SeeBuyGet keeps the record and judges no claim.',
  pages: {
    places: {
      title: 'Where you receive: a code for each place',
      body: 'A business that receives goods works in one section, “Coming in”. Each place of yours that receives has a code. You give the code to your suppliers. When they post a load on SeeBuyGet they write it, so the load comes to that place and shows in your list. The code tells a supplier the place, with the receiving hours you give it, and nothing else of yours. An owner, a booker and a person in finance can do this. A viewer sees everything and changes nothing.',
      steps: [
        'Add the place first, under “Business details”, “Your places”: a yard, a store, a factory gate.',
        'Open “Coming in”, under “Places”. Under “Where you receive”, tap “Receive goods here” on the place: it has a code now.',
        'Tap “Set receiving hours” to say when goods are received there, day by day. Your supplier reads the hours when it types the code, the driver reads them on the load, and no order can be placed for a day the place is closed.',
        'Tap “Send the code” to pass it to a supplier, with how to use it. The supplier ticks “Deliver to another business, by the code it gave you” and types it, with your order number if you gave one.',
        '“New code” makes the old one name nothing. “Stop receiving here” closes the place, and what was already sent there still shows.',
      ],
      remember: 'One code for each place. It names the place and its receiving hours, and nothing else of yours.',
    },
    coming: {
      title: 'On its way to you: reading a line',
      body: 'Under “On its way to you” is every load your suppliers posted to your places, as it moves. A line starts with your own order number if your supplier gave it, and otherwise with what the goods are. It says who it is from, how many packages and how heavy, which place it comes to, when it is expected, and who is bringing it: the carrier, the driver and the plate. It never says the carriage price. That is between your supplier and its carrier, unless your trade term makes the carriage yours to pay. A load from abroad also says whether it has cleared customs, and whose it is to clear by the agreed trade term.',
      steps: [
        'Read the tag on the line: “Waiting for a carrier”, “Carrier coming to collect” or “On its way”. When a load is late, its line says so, with when it was expected.',
        'Tap “Follow it” to open the load’s tracking page.',
        'A load your supplier called off moves down to “Arrived or withdrawn, the last fortnight”, and says it is not coming.',
        'A television at your dock can show the same list: open “Screens”, then tap “Connect a screen”.',
      ],
      remember: 'You see what comes, from whom, when and with whom. Never its price.',
    },
    door: {
      title: 'At the door: the driver records, and you say what you find',
      body: 'You confirm nothing in the app when goods arrive. At the door the driver records the name of whoever receives, a photo of the goods as delivered, and anything that is not as the note says: packages short, more than the note says, damaged, not the goods on the note, or refused. A damaged package needs a photo. It is written beside your name and frozen into a new copy of the consignment note, and your supplier is told what was found. So say it at the door, before the driver leaves. You may refuse a load, or some of its packages. Where refused goods go is your supplier’s to say and to pay for: back, to another place, or given up. With no answer in 48 hours they go back.',
      steps: [
        'Count the packages against the note while the driver is there, and look at each one.',
        'Tell the driver what is short, damaged or not the goods, and see it recorded before you give your name.',
        'To refuse, say so to the driver. The load then shows as “Refused at your door” in “Coming in”.',
      ],
      remember: 'What you find is said at the door. Refused goods are your supplier’s to decide and to pay for.',
    },
    still: {
      title: 'Delivered, but not all of it: “Still expected”',
      body: 'When a load is delivered with packages short, or with packages that are not the goods, what is missing stays under “Still expected” until you close it. The line says how many packages are still expected and what was found at the handover. Closing it is your own record. It is not written on the note and your supplier is not told, because what was found is already on its note as on yours. A line is closed once, and it then says who closed it and when.',
      steps: [
        'When the missing packages arrive after all, tap “It came”, then “Close: it came”.',
        'When you stop waiting for them, tap “Not coming”, then “Close: not coming”.',
        'Either way, you can add a line for your own records first.',
      ],
      remember: 'What did not come stays in sight until you close it yourself.',
    },
    note: {
      title: 'Your copy of the note, and a problem with the goods',
      body: 'A delivered load stays for a fortnight under “Arrived or withdrawn, the last fortnight”. Open it for your copy of the consignment note, kept for you as it was signed. A problem with the goods is yours to claim only where the agreed trade term passed the risk to you at the origin, and only within seven days of delivery. Otherwise your supplier claims, and the load says so. SeeBuyGet judges no claim. Unless a company of SeeBuyGet stated cover for the load, nobody of the network decides it or pays: the note, frozen with your claim on it, is your report for the carrier or your insurer.',
      steps: [
        'Tap “Open” on the delivered load, then “Your copy of the note”.',
        'For your bookkeeper or your insurer, tap “Make a link to pass on” under “Links to this note”. A link opens the note without signing in, and stops by itself.',
        'Where the claim is yours, tap “Report a problem with the goods”. Say what is wrong, add a photo if you have one, and tap “Send the claim”.',
      ],
      remember: 'Your copy is kept as signed. A claim is reported on the note, and SeeBuyGet does not judge it.',
    },
  },
  scenes: {
    code: {
      situation: 'Achieng keeps the yard of Jenga Hardware in Kisumu. A new supplier, Mabati Mills, asks where to send forty bundles of roofing sheets.',
      options: {
        address: {
          say: 'Message them the yard’s address and her own phone number.',
          then: 'The load would be posted to an address, not to the yard’s code. It would not show under “Coming in”, and Achieng would not see it move.',
        },
        send: {
          say: 'Tap “Send the code” on the yard, and pass it to Mabati Mills.',
          then: 'Mabati Mills writes the code when it posts the load. The load comes to the yard and shows in Achieng’s list as it moves.',
        },
        signin: {
          say: 'Add the supplier’s clerk under “People”, so that they can see the yard.',
          then: 'That would let a supplier into the whole business. The code shows a supplier one place, with its receiving hours, and nothing else.',
        },
      },
      rule: 'A supplier gets the code of a place, never a sign-in.',
    },
    short: {
      situation: 'The driver unloads cement at the yard. The note says 40 bags. Achieng counts 36, and two of them are torn open.',
      options: {
        sign: {
          say: 'Give her name and let the driver go. She will call the supplier later.',
          then: 'The note would say that all 40 came in good order. Nothing was found at the handover, so nothing is on anybody’s note.',
        },
        refuse: {
          say: 'Refuse the whole load and send the driver away.',
          then: 'She may. But the 36 bags she needs go away too, and her supplier decides where they go. What is wrong can be recorded without refusing the rest.',
        },
        tell: {
          say: 'Tell the driver before she gives her name: four bags short and two damaged, with a photo.',
          then: 'The driver records it beside her name. It is frozen on the note, her supplier is told, and the four bags stay under “Still expected”.',
        },
      },
      rule: 'What is not as the note says is recorded at the door, beside the receiver’s name.',
    },
    damaged: {
      situation: 'Two days after a delivery, Achieng unpacks a pallet of tiles and finds a third of them cracked. No trade term was agreed for the load.',
      options: {
        supplier: {
          say: 'Open the load, read who claims, and send her supplier the photos and a link to the note.',
          then: 'With no trade term the risk stayed with her supplier, so the supplier claims. The load says so, and the link gives it the note.',
        },
        staff: {
          say: 'Write to SeeBuyGet staff and ask them to decide who pays.',
          then: 'SeeBuyGet judges no claim. Unless a company of SeeBuyGet stated cover for the load, nobody of the network decides it or pays.',
        },
        wait: {
          say: 'Wait for the supplier’s next delivery and mention it then.',
          then: 'A claim is made within seven days of delivery. After that, the load says that the time to claim has passed.',
        },
      },
      rule: 'The trade term says who claims, and a claim is made within seven days.',
    },
    wrong: {
      situation: 'A truck brings twelve pallets of floor paint. Achieng ordered wall paint, and the note says wall paint too.',
      options: {
        keep: {
          say: 'Take the pallets in and sort it out with the supplier next week.',
          then: 'The note would say the goods were delivered as written. The yard holds goods nobody ordered, and nothing is recorded.',
        },
        refuse: {
          say: 'Refuse them at the door, and let the driver record why.',
          then: 'The load shows as “Refused at your door”. Her supplier says where the goods go and pays the way. With no answer in 48 hours they go back.',
        },
        pay: {
          say: 'Pay the driver to take them straight back to the supplier.',
          then: 'Where refused goods go is her supplier’s to say, and its to pay for. The driver keeps them until the supplier answers.',
        },
      },
      rule: 'Goods refused at the door are the sender’s to decide and to pay for.',
    },
  },
  questions: {
    code: {
      ask: 'What does the code of a place tell your supplier?',
      options: {
        place: 'The place and its receiving hours, and nothing else of yours.',
        all: 'Every place of your business, with its hours and its people.',
        price: 'The place, and the price you agreed with your supplier for the goods.',
      },
      why: 'A code names one place. Your supplier writes it when it posts a load, and sees that place and its receiving hours — nothing else of your business.',
    },
    price: {
      ask: 'Why does “Coming in” show no carriage price?',
      options: {
        between: 'It is between your supplier and its carrier, unless your trade term makes the carriage yours to pay.',
        owners: 'It is shown to owners only.',
        later: 'It appears once the load is delivered.',
      },
      why: 'What your supplier pays its carrier is between them. It is on your copy of the note only where the trade term makes the carriage yours.',
    },
    door: {
      ask: 'Who records that the goods were delivered, and what was found?',
      options: {
        driver: 'The driver, at the door, with your name and a photo.',
        you: 'You, in “Coming in”, by tapping the load once the driver has left your place.',
        supplier: 'Your supplier, after you have called to say that everything has come.',
      },
      why: 'The driver records the receiver’s name, a photo and anything not as the note says. You confirm nothing in the app.',
    },
    refused: {
      ask: 'You refuse a load at the door. Who decides where the goods go, and who pays the way?',
      options: {
        you: 'You decide, and you pay the driver for the way back.',
        sender: 'Your supplier decides, and pays.',
        staff: 'SeeBuyGet staff decide, and the carrier pays the way.',
      },
      why: 'The sender decides: back, to another place, or given up, and pays the way. With no answer in 48 hours the goods go back.',
    },
    still: {
      ask: 'Four bags did not come with a delivered load. Where do they stay until you close them?',
      options: {
        claim: 'With SeeBuyGet staff, as a claim against the carrier.',
        gone: 'Nowhere: a delivered load is finished.',
        still: 'Under “Still expected”.',
      },
      why: 'What is short, or is not the goods, stays under “Still expected” until you tap “It came” or “Not coming”.',
    },
    closed: {
      ask: 'You tap “Not coming” and close what was still expected. Who is told?',
      options: {
        both: 'The carrier and your supplier, each by a notice and an email that same day.',
        nobody: 'Nobody: it is your own record, and it is not on the note.',
        supplier: 'Your supplier, who must then send the missing goods again.',
      },
      why: 'Closing is your own record. What was found at the handover is already on your supplier’s note as on yours.',
    },
    claim: {
      ask: 'When is a problem with delivered goods yours to claim?',
      options: {
        always: 'Always: whoever receives the goods claims.',
        term: 'Where the agreed trade term passed the risk to you at the origin, within seven days of delivery.',
        never: 'Never: only the carrier can claim.',
      },
      why: 'The trade term decides who claims. With no term, or a term that keeps the risk with the sender, your supplier claims.',
    },
    judge: {
      ask: 'You sent a claim, and no company of SeeBuyGet stated cover for the load. What happens to it?',
      options: {
        pays: 'SeeBuyGet staff look at the photos, decide who is at fault and pay you within a month.',
        report: 'It is on the note, frozen: your report for the carrier or your insurer.',
        charged: 'The carrier is charged at once.',
      },
      why: 'SeeBuyGet judges no claim. Without stated cover, nobody of the network decides it or pays: the frozen note is the report.',
    },
    viewer: {
      ask: 'Who in the business cannot give a place a code, or close what was still expected?',
      options: {
        booker: 'A booker, who needs an owner beside them for each act.',
        finance: 'A person in finance, who only reads the notes.',
        viewer: 'A viewer.',
      },
      why: 'An owner, a booker and a person in finance do the work. A viewer sees everything and changes nothing.',
    },
  },
};
