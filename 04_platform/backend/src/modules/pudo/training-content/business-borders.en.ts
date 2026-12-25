import type { TrainingWords } from '../training.types';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE: GOODS ACROSS A BORDER. What it says is what the app does: the one page of both
 * (TradeScreen, TradeRegister), imports (the console’s “Imports” screen, hosted by the Business app: ImportsScreen, ImportByAir, ImportByRail, CustomsHolds, QuotePanel, FeeLines),
 * exports (ExportPanel, ExportBySea, ExportByAir, ExportByRail, ExportPacking, ExportInvoice, ExportSli), the clearing desk (DeskScreen,
 * ClearanceParts), the authorisation and the licence (MandateParts, LicenceParts: “Business details”), parcels from abroad
 * (ClearingScreen) and the European Union tick and the codes of Romania and Bulgaria (shared/union, shared/fiscal-codes). The
 * help articles import-by-sea-or-road, air-import, air-export, business-exports, road-meets-rail, customs-clearing,
 * business-clearing-desk, business-clearing-authorisation, business-clearing-licence, quotations, parcel-from-abroad,
 * eu-goods-tick, fiscal-codes-ro-bg and business-people are its source. A change of these screens changes this in the same
 * commit, and raises the version. Names of buttons and cards are the app’s own words, in the app’s quotation marks.
 */
export const en: TrainingWords = {
  title: 'Goods across a border: imports, exports and clearing at customs',
  summary: 'For a business that imports, exports, arranges it for clients or clears goods for others. Learn who does what at a border, how an import and an export are kept, how a clearing agent is appointed and licensed, what the clearing desk shows, what a customs hold and a release do, and how a quotation is agreed. SeeBuyGet keeps the record and never the payments.',
  pages: {
    roles: {
      title: 'Who does what at a border',
      body: 'The importer or exporter owns the goods and their record. A clearing agent clears them at customs for that business, and acts only on the business’s written authorisation. SeeBuyGet keeps the papers, the steps and the quotations in one place, and carries the road. It does not decide for customs, it chooses no tariff code and works out no duty, and it never handles a business’s payments to its agent. Your menu shows the sections your business’s work needs.',
      steps: [
        'Open “Import & export” in the menu, under “Shipments”: each crossing is kept there as a record.',
        'A business that clears for others, or is appointed on a file, also has “Clearing desk” in the menu.',
        'Under “Business details”, “Authorisations” shows who is authorised to clear for you, and “Clearing licences” shows your own licence if you clear.',
      ],
      remember: 'Customs decides, the agent acts on your authorisation, and SeeBuyGet keeps the record and never your payments.',
    },
    import: {
      title: 'An import: by sea or road, by air, by rail',
      body: 'Record an import the moment it is on its way, not when it arrives. The papers it needs are listed, so you see what is still missing. By sea or road the box has free days: SeeBuyGet counts days and never money. By air the cargo waits in the handler’s shed, and no truck is offered the road leg from there until every release is recorded. By rail the road leg waits for the railway’s word that the box is at the terminal. The importer may send the truck anyway, and then pays for any waiting.',
      steps: [
        'In “Import & export”, tap the plus and choose “Import”. Say how it comes, give what is in it, the two countries and where it is cleared, and tap “Record the import”.',
        'Tap “Put a paper on record” for each paper. “What this container needs” lists what the agent asks for.',
        'By air, “By air” lists each release: the handler’s notice of arrival, customs’ release, the delivery order, and the handler’s charges paid. The road leg opens when the last one is recorded.',
        'By rail, under “Inland by rail”, tap “Record the arrival” once the railway says the box is there. Tap “Send it anyway” only on your own word, with a reason.',
      ],
      remember: 'No truck is sent for goods that customs, the handler or the railway has not yet let go, unless the importer sends it anyway and pays for the waiting.',
    },
    export: {
      title: 'An export: the papers, and the road to the terminal',
      body: 'Record the booking your forwarder or the shipping line confirmed. SeeBuyGet carries the road to the terminal before the gate closes and keeps the papers ready. It books no ship and no flight. Under “The papers” are three groups: needed on every export, asked for these goods, and kept with the export. Your packing list comes from your own file, your commercial invoice is drawn from it, and your letter of instruction to the forwarder is mostly filled in from the export; each is signed and kept exactly as signed. By air the latest acceptance time replaces the gate’s cut-off, and by rail the train’s cut-off must come before the gate closes.',
      steps: [
        'In “Import & export”, tap the plus, choose “Export”, then “Sea” or “Air”, and copy the booking off its confirmation.',
        'Under “Packing list”, tap “Bring in your packing list”, then “Upload your file” or “Paste from a spreadsheet”. Check it, then sign it.',
        'Fill in “Commercial invoice” and “Shipper’s letter of instruction”, and sign each. If the export changes after you signed, the letter says it is out of date: sign it again.',
        'Tap “Open the handover file” for your forwarder: what is still missing is marked in it.',
      ],
      remember: 'Every paper is signed and kept as signed. A change makes a new version, and what still misses is marked.',
    },
    agent: {
      title: 'Appointing a clearing agent, and the agent’s licence',
      body: 'A clearing agent acts for your company only on its written authorisation. You sign it once, when you first appoint an agent in a country, and it covers every file there until its last day. Only an owner of the business signs it, and the agent accepts it. Either side may end it at once: no new file can be appointed under it, and files under way carry on. Where a country lets only a licensed agent clear, two different members of SeeBuyGet staff check the agent’s licence against the authority’s own list before traders can appoint it there. A licence that runs out stops new appointments only.',
      steps: [
        'On an import or an export, tap “Choose a clearing agent”, then “Appoint”.',
        'Where no authorisation covers that agent in that country yet, an owner taps “Sign and appoint”: direct representation acts in your company’s name, indirect in the agent’s own name. A last day is optional: left empty it is a year, and three years at most.',
        'The agent is told and accepts it on its “Clearing desk”. Either side ends it with “End it”, under “Business details”, “Authorisations”.',
        'An agent opens “Business details”, “Clearing licences”, taps “Record a licence”, types the number as printed on it, and taps “Record it”. When it is renewed, it taps “Record the renewed one”.',
      ],
      remember: 'An agent acts only on a signed authorisation, and a licence staff have checked is what lets traders appoint it.',
    },
    desk: {
      title: 'The clearing desk: every file you clear',
      body: 'The “Clearing desk” is a clearing agent’s day in one list: imports and exports it is appointed on, parcels into countries it clears, authorisations and road loads. It shows for a business that clears, is appointed on a file, or is named by SeeBuyGet staff to clear parcels into a country. Files are grouped by whose move it is, with the longest waiting at the top of each group. Each row says since when it has waited at its step: that is not a score, and SeeBuyGet ranks no agent on speed. What customs does is shown apart as customs’ own doing, never counted against you.',
      steps: [
        'Open “Clearing desk” in the menu and read from the top: “Waiting on you”, then “With customs”, “Waiting on the other side” and “Done this month”.',
        'Tap a row. An import or an export opens on that file, a parcel or a country under “Customs clearing”. Do the act there: the desk only shows what waits.',
        'On an import, under “Customs clearance”, tap “Record a step” as customs’ system shows it, with the day it happened: declared with its entry number, duty assessed, duty paid, released, out of the port.',
        'A step recorded wrongly is taken back with “Take it back” and a reason. It stays on the file, marked as taken back.',
      ],
      remember: 'The desk shows what waits on you first, and the act is done on the file itself.',
    },
    holds: {
      title: 'A customs hold, a release, and a parcel from abroad',
      body: 'A hold is what customs did: the box selected for inspection, physically examined, queried at the counter, or waiting in a queue. Either side may record one, and the other can say it happened differently. Both accounts stay, SeeBuyGet decides between neither, and none of it counts for or against the agent. The clearing agent records the release, and the road leg for delivery waits for it. A parcel from abroad waits in SeeBuyGet’s customs warehouse while customs decides: released, it goes on to the receiver’s shop; held, customs asks for duty first. The duty is paid to the clearing agent, and none of customs’ money passes through SeeBuyGet.',
      steps: [
        'On an import, under “What customs did”, tap “Record it” for a hold. The other side taps “Say it happened differently” if it did not happen so. “It has been released” closes the hold.',
        'Under “Customs released it”, the clearing agent taps “Record the release”. Then the road leg can be posted with “Mint the road leg”.',
        'For a parcel, under “Customs clearing” and “Waiting for customs”, tap “Released by customs”. Or tap “Held by customs”, give what customs asks and its reference, and tap “Save the hold”.',
        'Once the duty is paid and customs lets it go, tap “Paid: customs released it”. Not paid in time, the sender is asked what to do.',
      ],
      remember: 'A hold is customs’ doing, kept apart from the agent’s. A held parcel stays in the warehouse until the duty is paid.',
    },
    quotes: {
      title: 'Quotations and fee lines: agreeing is not paying',
      body: 'An agent quotes its fee on the file, with its own quotation number, and the importer or exporter agrees it. Agreeing is not paying: either side says when it is paid, with its reference, and SeeBuyGet moves no money between them. On an export, a new figure asks the exporter to agree again. The quotation is line by line: the agent’s own fee apart from what it pays out for you, such as duty and taxes, levies, and port charges and storage. A cost paid out can carry its receipt, and one without says “No receipt” and is never refused.',
      steps: [
        'The agent quotes: on an import, under “What the agent charges”, tap “Quote this fee”; on an export, under “Its fee”, tap “Send the quotation”.',
        'The importer taps “Agree this fee”. The exporter taps “Agree to the fee”.',
        'When it is paid, either side says so on the file, with the payment’s reference if there is one.',
      ],
      remember: 'A quotation is a record. Agreeing is not paying, and the money is between the two businesses.',
    },
    eu: {
      title: 'Inside the European Union, the codes, and who may do what',
      body: 'Between European Union (EU) countries there are no customs, so there is no invoice and no declaration. Instead the sender ticks that the load or parcel holds no alcohol, tobacco, medicines or weapons, and without the tick it cannot be sent. A load taken over or delivered in Romania or Bulgaria carries that country’s transport code, or the sender’s word, with why, that none is needed. In the business, an owner can do everything, including the people and signing an authorisation. A booker and a person in finance do the day-to-day work. A viewer sees everything and changes nothing.',
      steps: [
        'On a load, “From and to” says “To another EU country”. For a parcel, “Send a parcel” does. Tick the line that says it holds no alcohol, tobacco, medicines or weapons.',
        'For Romania or Bulgaria, “Codes for Romania and Bulgaria” asks for each country: “I have the code”, with the code and its day, or a reason why none is needed.',
        'A load that waits for your word cannot be taken over yet. Read the line under it and tap “Give my word”: staff cannot give it for you.',
        'For a new code, open the load and tap “Give a new code”. It is under “On the road”, and the driver is told.',
      ],
      remember: 'Inside the EU you tick the goods, not a customs form. As the sender, you answer for the codes you give.',
    },
  },
  scenes: {
    sentback: {
      situation: 'Pieter ships a container of apples for Noord Fruit from Rotterdam. Amina, the clearing agent, has sent the packing list back with a reason: two lines have no weight. The gate closes in four days.',
      options: {
        wait: {
          say: 'Wait: the agent will correct the list.',
          then: 'The agent cannot change the list, which is Pieter’s own file. It shows as missing, and the export says what is still missing before the gate.',
        },
        forwarder: {
          say: 'Hand the old list to the forwarder and say nothing.',
          then: 'The export still counts the paper as missing, and the handover file marks it. The forwarder would hold a list the agent did not accept.',
        },
        again: {
          say: 'Read the reason, correct the list in Pieter’s own file, tap “Bring in a new list”, and sign it.',
          then: 'The new version is signed and kept as signed, and the agent can accept it. The missing line clears.',
        },
      },
      rule: 'A paper sent back shows as missing until you give it again.',
    },
    hold: {
      situation: 'Daniel imports solar panels for Kilima Traders into Mombasa. His agent, Wanjiru, recorded that customs physically examined the container. Daniel was told it only waited in the queue.',
      options: {
        blame: {
          say: 'Blame Wanjiru for the delay, and look for another agent.',
          then: 'A hold is what customs did, kept apart from what the agent did. It counts for or against the agent nowhere, so the record gives no ground to blame Wanjiru.',
        },
        differ: {
          say: 'Tap “Say it happened differently” under “What customs did”, and give what happened.',
          then: 'Daniel’s account stands on the record beside Wanjiru’s. Both stay, and SeeBuyGet does not decide between them.',
        },
        staff: {
          say: 'Ask SeeBuyGet staff to delete Wanjiru’s record.',
          then: 'Staff do not decide between the two accounts. The way to answer a record is to put your own account beside it.',
        },
      },
      rule: 'Either side may record a hold, and the other may say it happened differently. Both accounts stay.',
    },
    sign: {
      situation: 'Peter is a booker at Kilima Traders. Peter records an import into Uganda and chooses a clearing agent, but the app says appointing needs a signed authorisation, and only an owner signs one. Nadia is an owner.',
      options: {
        owner: {
          say: 'Ask Nadia to tap “Sign and appoint”, choosing the kind of representation and, if wanted, a last day.',
          then: 'The authorisation covers every file in Uganda until its last day. The agent is told and accepts it on its “Clearing desk”.',
        },
        again: {
          say: 'Tap “Appoint” again until it goes through.',
          then: 'Nothing changes. No authorisation covers that agent in that country yet, and a booker cannot sign one.',
        },
        borrow: {
          say: 'Use Nadia’s sign-in, and sign for Nadia.',
          then: 'An authorisation is kept with who signed it, and its fingerprint. A false name on it is a fault of its own. Nadia signs for Nadia.',
        },
      },
      rule: 'Only an owner signs an authorisation. A booker asks the owner.',
    },
    licence: {
      situation: 'Zeynep clears goods in Plovdiv. Zeynep’s clearing licence for Bulgaria runs out in three weeks. Twelve files are under way there.',
      options: {
        wait: {
          say: 'Wait for the last day, then record the new licence.',
          then: 'On the last day the licence stops, and no new file can be appointed to Zeynep in Bulgaria until the renewal has been checked. Two members of staff must find it first.',
        },
        renew: {
          say: 'Tap “Record the renewed one” now, with the new last day.',
          then: 'The licence Zeynep holds keeps running while staff check the new one, which then takes its place. Zeynep is told 30 and 7 days before the last day.',
        },
        stop: {
          say: 'Tell the clients that the twelve files stop on the last day.',
          then: 'Files already under way carry on, whatever happens to the licence. Only new appointments stop.',
        },
      },
      rule: 'Record the renewal before the last day: the old licence runs while staff check the new one.',
    },
    parcel: {
      situation: 'Wanjiru’s business is named to clear parcels into Kenya. Customs holds a parcel and asks for duty. The receiver cannot pay, and the day to pay by has passed.',
      options: {
        release: {
          say: 'Tap “Paid: customs released it”, so that the receiver can collect.',
          then: 'The parcel would show as paid and released, and it is neither. That tap is for a parcel whose duty is paid and which customs has released.',
        },
        dispose: {
          say: 'Record it as given up, to close the file.',
          then: 'Only the sender gives a parcel up. Wanjiru records what customs did, not the sender’s choice.',
        },
        leave: {
          say: 'Leave it held as recorded: the sender is asked what to do.',
          then: 'The sender chooses: someone else takes it, or it is given up. The row says if the sender named someone else, and a parcel given up is listed under “Given up by the sender”.',
        },
      },
      rule: 'An unpaid held parcel goes back to the sender to decide. The agent records what customs did, never the sender’s choice.',
    },
    word: {
      situation: 'Pieter posts a load from Rotterdam to Plovdiv in Bulgaria. The codes for Bulgaria are given, and the load waits for the sender’s word: Pieter must certify them before the driver can take it over.',
      options: {
        staff: {
          say: 'Ask SeeBuyGet staff to give the word for Pieter.',
          then: 'Staff cannot give it for the sender. The load stays waiting.',
        },
        word: {
          say: 'Read the line under it, and tap “Give my word”.',
          then: 'As the sender, Pieter answers for the codes, or for the reasons given for none. Now the driver can take the load over.',
        },
        driver: {
          say: 'Let the driver collect it, and give the word later.',
          then: 'The driver does not take the load over before the sender gives the word, so it waits at the gate.',
        },
      },
      rule: 'The sender gives the word on the codes, and the driver takes the load over only after.',
    },
  },
  questions: {
    decides: {
      ask: 'Goods are held at the port. Who decides whether they are held or released?',
      options: {
        customs: 'Customs. SeeBuyGet only keeps the record.',
        agent: 'The clearing agent, as soon as it has every paper.',
        app: 'SeeBuyGet, once the papers are on record.',
      },
      why: 'Customs decides. SeeBuyGet judges none of it, and shows customs’ own doing apart, never counted against the agent.',
    },
    fee: {
      ask: 'You agree an agent’s fee. What does SeeBuyGet do with the money?',
      options: {
        holds: 'It keeps it until customs releases the goods, then pays the agent.',
        pays: 'It pays the agent at once from your balance.',
        between: 'Nothing. You and the agent settle it between you.',
      },
      why: 'Agreeing is not paying. SeeBuyGet keeps the quotation, and moves no money between you.',
    },
    written: {
      ask: 'What must a clearing agent have before it can act for your company in a country?',
      options: {
        licence: 'Only its own licence: your company signs nothing.',
        written: 'Your written authorisation, signed once and covering every file there.',
        message: 'A message from you naming the file.',
      },
      why: 'The agent acts on a written authorisation, signed once when you first appoint it in that country. It covers every file there until its last day.',
    },
    codes: {
      ask: 'A load will be delivered in Romania. Who passes the sender Romania’s transport code (UIT)?',
      options: {
        buyer: 'The Romanian buyer or supplier, who declares the transport.',
        app: 'SeeBuyGet, from the load’s papers.',
        driver: 'The driver, at the first check on the road.',
      },
      why: 'The Romanian buyer or supplier declares the transport and passes you the code. Ask for it before the load is posted.',
    },
    signs: {
      ask: 'A booker tries to appoint a clearing agent in a country with no authorisation yet. Who signs it?',
      options: {
        anyone: 'Anybody who works in the business, once signed in.',
        owner: 'An owner of the business.',
        finance: 'The person in finance, who also does the day-to-day work.',
      },
      why: 'Appointing needs a signed authorisation, and only an owner of the business signs it.',
    },
    check: {
      ask: 'An agent records its clearing licence. When can traders appoint it in that country?',
      options: {
        typed: 'At once: the number it typed is enough.',
        one: 'After one member of staff has read a copy it sent.',
        two: 'Once two different members of staff have found it on the authority’s own list.',
      },
      why: 'The check is against the authority’s own list, never a copy you send. Two different members of staff each look it up.',
    },
    lapse: {
      ask: 'An agent’s licence passes its last day, and no renewal is checked yet. What happens to a file it already holds there?',
      options: {
        carry: 'It carries on; only new appointments are stopped.',
        stop: 'It stops at once until the renewal is checked.',
        move: 'SeeBuyGet hands it to another licensed agent in that country.',
      },
      why: 'Files under way carry on. No new file can be appointed to the agent there until the renewed licence is checked.',
    },
    desk: {
      ask: 'Where does the “Clearing desk” put the file that has waited longest on you?',
      options: {
        bottom: 'At the bottom of “With customs”, since customs is slow.',
        top: 'At the top of “Waiting on you”.',
        done: 'Under “Done this month”, with a note that it is late.',
      },
      why: '“Waiting on you” comes first, with the longest waiting at the top. It is not a score: SeeBuyGet ranks no agent on speed.',
    },
    hold: {
      ask: 'The agent recorded that customs examined the box, and the importer says it did not. What does the importer do?',
      options: {
        staff: 'Asks staff to delete the agent’s record.',
        agree: 'Accepts it, since the agent was at the counter.',
        differ: 'Taps “Say it happened differently”, and both accounts stay.',
      },
      why: 'The other side may say it happened differently. Both accounts stay, and SeeBuyGet decides between neither.',
    },
    air: {
      ask: 'Cargo has landed and the handler’s notice of arrival is recorded. Is the road leg offered to a truck?',
      options: {
        not: 'No. The notice only says the cargo landed; every release must be recorded first.',
        yes: 'Yes, because the cargo has landed and the free hours have begun.',
        after: 'Yes, but only to a driver the importer names.',
      },
      why: 'The notice says the cargo has landed, not that it may leave. The road leg opens when the last release is recorded, unless the importer sends it anyway and pays for the waiting.',
    },
    rail: {
      ask: 'The terminal says by phone that the box is there, but the railway’s notice is late. Who may send the truck anyway?',
      options: {
        agent: 'The clearing agent, since it knows customs.',
        importer: 'The importer, who then pays for any waiting.',
        driver: 'The driver, on arriving at the terminal.',
      },
      why: 'It is the importer’s decision alone, because the importer pays for a truck that waits. The reason is kept beside the road leg.',
    },
    stale: {
      ask: 'You signed the letter of instruction. Then the box’s weight on the export changed. What does the letter say?',
      options: {
        same: 'Nothing changes: it stays as signed.',
        gone: 'The signature is taken away, and the export cannot go on until you sign.',
        out: 'That it is out of date: sign it again for a new version.',
      },
      why: 'A signed letter is kept exactly as signed. When the export changes under it, you are asked to sign again, and the earlier version stays readable.',
    },
    tick: {
      ask: 'You book a parcel from Rotterdam to Sofia. The app says there are no customs. What do you do?',
      options: {
        tick: 'Tick that it holds no alcohol, tobacco, medicines or weapons.',
        invoice: 'Attach a commercial invoice and a customs declaration for the parcel.',
        nothing: 'Nothing more: it is booked as it is.',
      },
      why: 'Between European Union countries there are no customs, so no invoice and no declaration. Without the tick, it cannot be sent.',
    },
    agree: {
      ask: 'You tap “Agree this fee” on an import. What has happened?',
      options: {
        paid: 'The agent has been paid from your balance.',
        agreed: 'You agreed the figure. Nobody has paid yet.',
        held: 'SeeBuyGet holds the money for the agent.',
      },
      why: 'Agreeing is not paying. Either side says when it is paid, and SeeBuyGet moves no money between you.',
    },
  },
};
