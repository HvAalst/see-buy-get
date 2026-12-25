import type { TrainingWords } from '../training.types';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE 1: SENDING A LOAD IN THE COUNTRY. What it says is what the app does: a business posts
 * a load one part at a time (PostLoad.tsx, postLoad.ts), pays its carrier itself (LoadsScreen.tsx, "business.loads.settleNote"),
 * reads the consignment note and passes it on by a link (LoadNote.tsx), labels its packages (LoadLabels, PackageList), writes
 * its seals before pickup (LoadSeals.tsx), says what the driver is told (LoadDoor.tsx), answers the driver's reservations
 * (LoadReservations.tsx), gives the delivery code or says "It arrived", decides refused goods within 48 hours
 * (LoadRefusal.tsx), reports a problem within seven days (LoadClaim.tsx, claim.ts), withdraws or rates a load, and answers a
 * driver who says it was not paid (LoadPaidAnswer.tsx). Who may act is logic.ts mayAct and mayManage. The help articles
 * "Post a load for carriers", "Download or pass on a consignment note", "A load of several packages", "Seal a load before
 * pickup", "Leave instructions for the driver", "A load on the road", "The receiver, the delivery code and It arrived",
 * "Withdraw a load, or rate the carrier" and "Add and remove people in your business" are its source. A change of those screens
 * changes this in the same commit, and raises the version. Names of buttons, tabs and cards are the app's own words, in the
 * app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Sending a load: from posting it to the signed consignment note',
  summary: 'For a business that sends goods, or arranges sending for its clients. Learn how to post a load, what the consignment note holds, what you do before pickup, what you see on the road and at the door, and what to do when goods are refused or damaged, or the load must be taken back.',
  pages: {
    post: {
      title: 'Posting a load, one part at a time',
      body: 'Posting a load asks one part at a time, and nothing goes out before the last part. Where you have a contract with a carrier, you choose between the open board and that carrier. An expeditor also says whose goods they are. You pay the carrier directly, or through your own payment system: SeeBuyGet does not take, hold or send the money for your loads. It keeps the record: the price, the carrier’s invoice and whether it is paid. For a truck that is leaving anyway, “Space on runs” lists runs with room: the price is the carrier’s own, and you pay the carrier directly.',
      steps: [
        'Open “Domestic”, then “Loads”, and tap “Post a load”. The bar at the top names each part: “Who carries it”, “From and to”, “What it is”, “When”, “Value and price”, “On the day” and “Check and post”. “Back” goes to the part before. A load you started is kept on the phone for three days, and “Carry on with the load you started” takes it up again.',
        'On the open board, choose how the price is set: “Carriers name their price, and I choose”, or “The first carrier at the board price takes it”. Under a contract there is no price to choose: it is on your own contract, and you give the day it must arrive.',
        'On “Check and post”, read every part. “Change” goes back to one. Under “Who will see it”, read who can see the load once it goes.',
        'Tap “Post the load”, or under a contract “Send the order to …”. The load’s code shows, with “Open the load” and “Post another”.',
      ],
      remember: 'Nothing is public before “Post the load”, and you pay the carrier yourself.',
    },
    note: {
      title: 'The consignment note: made when you post, kept as signed',
      body: 'The consignment note (CMR) is made from what you gave when you posted: nobody retypes it from paper. Posting the load is your confirmation of it, and the carrier confirms it when it takes the goods over. A copy is kept from that moment. Every later signature or remark makes a new copy, and an earlier copy is never changed. The business the goods go to reads its own copy, which carries no carriage price unless the carriage is the receiver’s to pay.',
      steps: [
        'Open the load and tap “Consignment note” on the “Overview”. It opens page by page as it will print.',
        'Once the carrier has taken the goods over, tap “Download this note and its photographs” for one file with every copy as it was signed.',
        'For somebody with no account, open “Papers”, and under “Links to this note” tap “Make a link to pass on”. The link is shown only this once: tap “Send it” or “Copy it” now.',
        'To stop a link, tap “Cancel it” on its row, then “Yes, cancel it”. A cancelled link cannot be switched back on.',
      ],
      remember: 'The note is made from what you posted and kept as it was signed.',
    },
    packages: {
      title: 'Several packages under one consignment note',
      body: 'Three pallets and ten boxes for one receiver are one load with one consignment note. One load is for one receiver, because a note names one: packages for somebody else are a load of their own. Say each kind once, on a line of its own, and the app adds them up. A load holds at most 500 packages. Sand or grain, poured or tipped, is the exception: it has no packages, only a weight.',
      steps: [
        'On “What it is”, fill a line under “The packages”: “How many”, “Kind of package” and “Weight of one, in kg”. “Add other packages” gives another line. For sand or grain, tick “It is loose, in bulk: no packages” instead.',
        'Open the load. Under “How the packages are told apart”, choose “Our label on each package”, the receiver’s name written large on each, or “My own labels”.',
        'With our label, tap “Print labels” and stick one on each package, numbered 1 of 3, 2 of 3. “Packing list” opens a list to print and put with the goods. It carries no price.',
        'Do this before the driver comes: only you change how the packages are marked, and only until the driver takes the goods over.',
      ],
      remember: 'One receiver, one consignment note: say each kind of package once, and mark them before pickup.',
    },
    pickup: {
      title: 'Before pickup: seals, instructions and what the driver notes',
      body: 'Before pickup, you set what the driver reads at the door. You write each seal yourself, and the driver reads it off the door: with a number that is not the one you wrote, the load does not leave. The driver is never shown a seal’s number before pickup. Where the company of the country requires a seal on your kind of load, the goods are not taken over until one is written. What the driver notes about the goods when taking them over shows on the load. It binds you only if you agree to it.',
      steps: [
        'Open the load, then “Papers”, and find “Seals”. Tap “Write a seal”: its number as printed on it, its class, who closed it, and three photographs. Then tap “Write the seal”. “Take it off” removes one before pickup.',
        'On “On the road”, “For the driver” says what the driver is told. “Change the instructions” rewrites it until the goods are taken over. After that, “Add a note for the driver”: the driver is told at once, and what you said before stays.',
        'If the driver noted something, “Papers” shows “What the driver noted at pickup”. Tap “Agree”, or tap “Dispute it” and say why. You answer once, and your words go on the note beside the driver’s.',
      ],
      remember: 'Seals, labels and instructions are yours to set until the goods are taken over, and a driver’s note binds you only if you agree.',
    },
    road: {
      title: 'On the road: where the load is, and who to tell',
      body: 'Open the load and tap “On the road”. It shows what the driver said on the road, in order, and when the load is expected. A load held by the police or customs says “Held by an authority”, by whom and since when, until it is let go. You are told both times under the bell. The driver and you can message each other from when the driver takes the load until seven days after it is delivered. When a load should have arrived, the app asks the driver. Two hours on with no answer, you and the driver’s fleet are told.',
      steps: [
        'Tap “Message the driver” and write, or tap a ready question such as “Where are you now?”. The driver is told at once. A viewer cannot message the driver.',
        'Under “Photos of this load” you see the photos taken at loading and at delivery.',
        'Tap the bell. A notice opens the load on the part it is about. “Mark as read” and “Mark all read” clear the number. The inbox belongs to the whole business, and a viewer can read it but cannot mark a notice read.',
        'Share “Tracking” on the “Overview” with whoever receives the goods. It shows that a load is held on the way, but never by whom or where.',
      ],
      remember: 'Whatever happens on the road comes to the load’s “On the road” part and to the bell.',
    },
    door: {
      title: 'Delivery: the code, the door and a refusal',
      body: 'A load that names who receives it gets a delivery code, and once a driver has the load it reaches the receiver without you. The driver can mark the load delivered only with that code, or after you say it arrived. At the door the driver records the receiver’s name and anything the receiver found not as the note says: that is reported, never judged. If the receiver refuses the goods, the driver keeps them, and you say within 48 hours where they go, and pay the way. With no answer in time, they go back to where they were picked up, at your cost.',
      steps: [
        'On “On the day”, give “Receiver’s name, as on their ID”, “Receiver’s phone” and “Receiver’s email”. The code shows as “Delivery code” on the “Overview”. If the email came back, give the code yourself, or type “Another email address” and tap “Send the code there”.',
        'If the receiver has the goods but no code, and you spoke to them yourself, tap “It arrived”, tick “I spoke to the receiver myself, and they have it”, then tap “Yes, it arrived”.',
        'Refused at the door: on the “Overview”, choose “Back to …” where the goods were picked up, “To another place”, or “Give them up”. Back or elsewhere, the driver who has them carries them as a new load at their vehicle’s price, and you pay it. Given up, nothing travels.',
        'Part refused: the rest was delivered and signed for as usual. Only the refused part waits for your answer.',
      ],
      remember: 'The sender decides within 48 hours where refused goods go, and pays.',
    },
    wrong: {
      title: 'When something goes wrong afterwards',
      body: 'A problem with the goods is reported, not judged. You report it within seven days of delivery, and SeeBuyGet decides nothing: unless a company of SeeBuyGet stated cover for the load, nobody of the network decides it or pays. The note, frozen with your words on it, is the damage claim report, for you to hand to the carrier or your insurer by a link. Where the agreed trade term passed the risk to the receiver, the receiver claims, not you. Only somebody who may act, not a viewer, withdraws a load, rates the carrier or reports a problem.',
      steps: [
        'Open the load, then “Claim”, and tap “Report a problem with the goods”. Choose “Damaged”, “Short: some of it is missing” or “Not received at all”, say what you found, add a photo if you have one, and tap “Send the claim”.',
        'To take a load back, open it, fill “Why (the carrier is told)” and tap “Withdraw it”. This is offered only until the goods are taken over.',
        'Once the load is delivered, “How did the carrier do?” asks for a number from 1 to 5. Your score goes on the carrier’s record.',
        'A driver who says you have not paid shows on the load as “Not paid, says the driver”. If you did pay, tap “We paid — give the reference”: a mobile money code, a bank reference, or when and to whom you handed cash. One answer is kept.',
      ],
      remember: 'Report within seven days: the frozen note is the report, and nobody of SeeBuyGet judges it.',
    },
    after: {
      title: 'After the load: papers, older records and who may do what',
      body: 'A load that crosses a customs border is not taken over until you sign its commercial invoice, or say your own invoice travels with the goods. Between EU countries no invoice is needed. Between Kenya and Ethiopia the load also carries a border manifest for the Moyale post. Loads finished more than 60 days ago are not in the list until you ask. Each person of the business has a role, and what they do is recorded under their name.',
      steps: [
        'Open the load, then “Papers”. Under “Papers for the goods”, tap “Write the commercial invoice”, give each line with its value and code, and tap “Sign the invoice”. Or tap “Our own invoice travels with the goods”.',
        'Under the list of loads, tap “Show them too” to see loads finished more than 60 days ago.',
        'Under “People”, an owner taps “Add someone”. Owner: everything, including the people. Booker: the day-to-day work. Finance: the same work as a booker. Viewer: sees everything, changes nothing.',
        'Only an owner links a contract with a carrier under “Carriers”, or ends one. Loads already ordered are still delivered.',
      ],
      remember: 'A viewer sees everything and changes nothing; only an owner manages people and carriers.',
    },
  },
  scenes: {
    refused: {
      situation: 'Daniel sends sacks of beans from Mombasa for Kilima Traders. The receiver in Nairobi refuses 4 of the 10 sacks and says they are damp. The driver has signed for the other 6 as delivered, and keeps the 4 refused.',
      options: {
        wait: {
          say: 'Do nothing, and let the driver sort it out with the receiver.',
          then: 'Nobody decides. After 48 hours the 4 sacks go back to where they were picked up, at his cost, because that is what happens with no answer.',
        },
        decide: {
          say: 'Open the load, and choose “Back to …” where they were picked up, “To another place”, or “Give them up”, within 48 hours.',
          then: 'The goods go as he said. Back or elsewhere, the driver carries them as a new load at their vehicle’s price, and he pays it. The 6 delivered stay delivered.',
        },
        receiver: {
          say: 'Tell the driver to leave the 4 sacks with the receiver, who refused them.',
          then: 'The driver keeps refused goods until the sender says where they go. Leaving them is only “Give them up”, which Daniel must choose on the load, and any cost of that is his.',
        },
      },
      rule: 'Refused goods wait for the sender, who decides within 48 hours where they go, and pays.',
    },
    seal: {
      situation: 'Pieter ships a container of flowers from Rotterdam to Sofia for Noord Fruit. “Seals” says a seal is required, and none is written. The driver arrives in an hour.',
      options: {
        write: {
          say: 'Open “Papers”, tap “Write a seal”, give the number, the class and who closed it, add the three photographs, and tap “Write the seal”.',
          then: 'The seal is on the record, against the container and the load’s packages. The driver reads it off the door at pickup, and the load can be taken over.',
        },
        phone: {
          say: 'Tell the driver the seal number by phone, and let the driver take the load over.',
          then: 'The driver is never shown a seal’s number before pickup, and where a seal is required the goods are not taken over until one is written in the app.',
        },
        skip: {
          say: 'Skip it: the load is only travelling one day.',
          then: 'Where the company of the country requires a seal, the goods are not taken over without one, and the load does not leave.',
        },
      },
      rule: 'Write every seal in the app before pickup: the driver reads it off the door.',
    },
    nocode: {
      situation: 'Amina sent a load of tiles from Plovdiv. The receiver in Varna has the goods, but lost the delivery code. Amina has just spoken to the receiver herself.',
      options: {
        driver: {
          say: 'Tell the driver by chat to deliver anyway.',
          then: 'The driver cannot mark the load delivered without the code, or without Amina’s own word on the load. A chat message is not that word.',
        },
        post: {
          say: 'Post the load again, so that it gets a new code.',
          then: 'It would be a second load for the same goods. The first stays open, and nothing is delivered.',
        },
        arrived: {
          say: 'Open the load, tap “It arrived”, tick “I spoke to the receiver myself, and they have it”, and tap “Yes, it arrived”.',
          then: 'The load says she said it arrived. The driver can now deliver without the code.',
        },
      },
      rule: 'Only if you spoke to the receiver yourself, tap “It arrived”: the driver can then deliver without the code.',
    },
    reserve: {
      situation: 'Wanjiru ships maize meal from Eldoret. At pickup the driver wrote that one sack was torn. She watched the loading, and every sack was whole. “What the driver noted at pickup” shows “Not answered”.',
      options: {
        dispute: {
          say: 'Tap “Dispute it”, say why the sack was whole, and send it.',
          then: 'Her words go on the consignment note beside the driver’s. She answers once.',
        },
        agree: {
          say: 'Tap “Agree”, so that nothing is left open.',
          then: 'A reservation binds the sender only if it agrees. Agreeing says on the note that she accepts a torn sack, which she does not.',
        },
        ignore: {
          say: 'Leave it: it will go away by itself.',
          then: 'The driver’s note stays on the note and on the load as “Not answered”. It does not bind her, but her side of it is never said.',
        },
      },
      rule: 'A driver’s reservation binds you only if you agree. Answer once, and say why if you dispute it.',
    },
    viewer: {
      situation: 'Hannah is a viewer in a business that ships from Rotterdam. A load is still on the open board, and she sees that its address is wrong. She wants to withdraw it.',
      options: {
        try: {
          say: 'Look for “Withdraw it” on the load’s “Overview” and tap it.',
          then: 'A viewer sees everything and changes nothing, so the button is not offered to her.',
        },
        owner: {
          say: 'Tell somebody who may act, a booker or an owner, and ask them to withdraw it.',
          then: 'They open the load, fill “Why (the carrier is told)” and tap “Withdraw it”. A new load can be posted with the right address.',
        },
        again: {
          say: 'Post a second load with the right address, and leave the first one.',
          then: 'A viewer cannot post a load either, and the first load would stay on the open board with the wrong address.',
        },
      },
      rule: 'A viewer sees everything and changes nothing: ask somebody who may act.',
    },
    paid: {
      situation: 'Pieter handed cash to the driver’s fleet office in Sofia last Tuesday. Now his load says “Not paid, says the driver”.',
      options: {
        pay: {
          say: 'Pay again, so that the driver is satisfied.',
          then: 'There is no need: SeeBuyGet judges neither side, and he can answer with what he already did.',
        },
        wait: {
          say: 'Wait: SeeBuyGet will settle it between them.',
          then: 'SeeBuyGet holds no money for the load and settles nothing. A week later with no answer, drivers are shown it before they take his loads.',
        },
        reference: {
          say: 'Tap “We paid — give the reference”, and write when and to whom he handed the cash.',
          then: 'The driver is told, and drivers see his answer beside what was said, as disputed rather than unpaid. One answer is kept.',
        },
      },
      rule: 'If you did pay, answer with a reference the driver can check. SeeBuyGet judges neither side.',
    },
  },
  questions: {
    board: {
      ask: 'You post a load on the open board with no collection day. Who can read it once you tap “Post the load”?',
      options: {
        all: 'Every carrier on SeeBuyGet, at once.',
        contract: 'Only the carriers you have a contract with, who pick it up first.',
        accept: 'Nobody, until you accept a carrier’s price.',
      },
      why: 'On the open board every carrier on SeeBuyGet can read the load. Only an order under a contract goes to that one carrier.',
    },
    money: {
      ask: 'Who pays the carrier for a load you post?',
      options: {
        seebuyget: 'SeeBuyGet collects the price from you and pays the carrier.',
        receiver: 'The receiver always pays the carrier at the door.',
        you: 'You do, directly or through your own payment system.',
      },
      why: 'SeeBuyGet does not take, hold or send the money for your loads. It keeps the record: the price, the carrier’s invoice and whether it is paid.',
    },
    collectday: {
      ask: 'You give a collection day next week under “Collect on (optional)”, and post. What happens?',
      options: {
        now: 'It goes on the open board at once, with that day shown.',
        waits: 'It waits, seen by no carrier, until 08:00 on that day. Then it goes on the board.',
        refused: 'It is refused: a load is posted for today only.',
      },
      why: 'A load with a later collection day waits off the board until 08:00 on that day. “Check and post” says so before you post.',
    },
    contractprice: {
      ask: 'You order a load under a contract with a carrier. Where is its price?',
      options: {
        contract: 'On your own contract with the carrier. SeeBuyGet keeps the order, the note and the tracking.',
        board: 'The board’s price for this distance.',
        step: 'You name it on “Value and price”.',
      },
      why: 'Under a contract the price and how you pay are between you and the carrier. There is no price to choose in the app.',
    },
    noteprice: {
      ask: 'Does the receiver’s copy of the consignment note show the carriage price?',
      options: {
        always: 'Always, so that the receiver can check it.',
        never: 'Never, whoever pays for the carriage.',
        unless: 'No, unless the carriage is the receiver’s to pay.',
      },
      why: 'The price is between the sender and the carrier. The receiver’s copy shows it only where the agreed term makes the carriage the receiver’s to pay.',
    },
    link: {
      ask: 'Your insurer has no account and needs the consignment note. What do you do?',
      options: {
        login: 'Give them your own sign-in.',
        once: 'Make a link to pass on, and send it at once: it is shown only once.',
        mail: 'Ask SeeBuyGet to email them the file.',
      },
      why: 'Under “Links to this note”, “Make a link to pass on” shows the link only this once, because SeeBuyGet keeps no copy of it. A lost link is cancelled and another made.',
    },
    packages: {
      ask: 'Three pallets and ten boxes go to one receiver. How are they posted?',
      options: {
        one: 'As one load, with a line for each kind.',
        many: 'As thirteen loads, one for each package, each with a note of its own.',
        single: 'On one line, as thirteen packages of the same kind.',
      },
      why: 'One load is for one receiver, because a consignment note names one. Each kind or weight is a line of its own, and the app adds them up.',
    },
    labelsuntil: {
      ask: 'Until when can you change how a load’s packages are marked?',
      options: {
        delivered: 'Until the load is delivered to the receiver.',
        taken: 'Until the driver takes the goods over.',
        price: 'Until a price is agreed.',
      },
      why: 'Only the sender changes how packages are marked, and only until the driver takes the goods over. The consignment note says how they are marked.',
    },
    sealnum: {
      ask: 'You wrote a seal on a load. Who sees its number before pickup?',
      options: {
        shown: 'The driver, on the load card, so that the driver can check it.',
        staff: 'SeeBuyGet staff, who then tell the driver.',
        read: 'Nobody: the driver reads it off the door.',
      },
      why: 'A number looked up cannot stand in for a number read. With a number that is not the one you wrote, the load does not leave.',
    },
    reserve: {
      ask: 'At pickup the driver wrote a note about the goods on the load. When does it bind you?',
      options: {
        written: 'The moment the driver writes it.',
        hours: 'After 48 hours with no answer.',
        agree: 'Only if you agree to it.',
      },
      why: 'A reservation binds the sender only if the sender agrees. If you dispute it, your words go on the note beside the driver’s. You answer once.',
    },
    code: {
      ask: 'When can the driver mark a load delivered without the delivery code?',
      options: {
        arrived: 'After you tap “It arrived”, having spoken to the receiver.',
        driver: 'When the driver says the receiver has the goods and gives their name.',
        staff: 'When SeeBuyGet staff say so.',
      },
      why: 'Without the code, or the sender’s “It arrived”, the driver cannot mark the load delivered. You tick that you spoke to the receiver yourself.',
    },
    refuse48: {
      ask: 'A receiver refused part of a load, and you do not answer for 48 hours. What happens to the refused goods?',
      options: {
        kept: 'The driver keeps them for as long as it takes, and nobody pays.',
        back: 'They go back to the pickup place, at your cost.',
        receiver: 'The receiver keeps them and pays for them.',
      },
      why: 'The sender decides and pays. With no answer within 48 hours the goods go back to the pickup place, at the sender’s cost.',
    },
    claim7: {
      ask: 'Your goods were delivered damaged. How long do you have to report it with “Report a problem with the goods”?',
      options: {
        day: 'One day.',
        month: 'A month.',
        seven: 'Seven days from delivery.',
      },
      why: 'A problem is reported within seven days of delivery. After that, the claim part says the time has passed.',
    },
    viewer: {
      ask: 'What can a viewer of the business do on a load?',
      options: {
        see: 'See everything, and change nothing.',
        post: 'Post loads, but not withdraw them.',
        rate: 'Rate the carrier, but not post loads.',
      },
      why: 'A viewer sees everything and changes nothing: not posting, withdrawing, rating or reporting a problem. A booker, finance or an owner may act.',
    },
  },
};
