import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE HUB APP, MODULE 1: ON THE FLOOR, A BAG IN AND A BAG OUT. What it says is what the app does (the help
 * articles "Close, take and receive a sealed bag", "Hold and report goods that look opened", "The round of the floor",
 * "Parcels going abroad", "Called off here, or going to a door" and "Sort and receive with no signal" are its source); a
 * change of the floor's screens changes this in the same commit, and raises the version. Names of buttons and notes are
 * the app's own words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Receiving and sending bags on the floor',
  summary: 'A bag comes in on its seal and a bag goes out to a driver. Read the seal before you open anything, hold what is not as it was closed, hand a bag only to the person whose badge it is, and know what waits for customs, for a driver or for signal.',
  scenes: {
    seal: {
      situation: 'In “Drop a bag” you type the number you read off a bag’s seal. The app says it is not the number the bag was closed with.',
      options: {
        guess: {
          say: 'Type other numbers close to it until one is taken.',
          then: 'Each wrong number is counted, and the screen says how many so far. At the third wrong number in a row the bag is held and SeeBuyGet operations told.',
        },
        again: {
          say: 'Read it again, slowly, off the seal itself. Still not the same: tap “Still not the same? Report it”, and do not open the bag.',
          then: 'A misread is put right at once. A seal that really is another number is reported with a photograph, the bag is held, and SeeBuyGet operations is told.',
        },
        open: {
          say: 'Open the bag and count the parcels. If they are all there, the seal does not matter.',
          then: 'Once you open it, nobody can tell any more what was inside when it was closed. What is missing later is your hub’s to answer for.',
        },
      },
      rule: 'Read the seal before you open a bag. A number that is not the one it was closed with is read again, then reported, never opened.',
    },
    cut: {
      situation: 'A bag the bus brought in has its zip cut. The seal is still on it.',
      options: {
        report: {
          say: 'Tap “Cut, opened or the seal broken”, photograph the bag as it is, report it and keep it closed where it is.',
          then: 'The bag is held and SeeBuyGet operations is told at once. It is received once operations has looked and released it.',
        },
        open: {
          say: 'Open it to see what is missing, then report it.',
          then: 'The photograph now shows a bag you opened, not the bag as it arrived. What was found can no longer be told apart from what you did.',
        },
        sort: {
          say: 'Empty it and sort the parcels as usual. Tell the driver next time.',
          then: 'Parcels that may have been opened travel on to their receivers, and nobody has been told. Nothing was held, so nothing can be looked into.',
        },
      },
      rule: 'A bag that is not as it was closed is held, photographed and reported. Nobody opens it until SeeBuyGet operations has looked.',
    },
    badge: {
      situation: 'In “Load a bag onward” you scan the badge on a driver’s phone. The photo and name shown under the badge are of somebody else. The driver says the badge is their colleague’s, who told them to collect the bag.',
      options: {
        plate: {
          say: 'Load it: the plate shown is the vehicle standing outside.',
          then: 'The bag goes on the colleague’s record while a person you have not checked drives away with it. If it does not arrive, the record points to the wrong person, and your hub loaded it.',
        },
        lend: {
          say: 'Load it: the colleague said on the phone that it is all right.',
          then: 'A word on the phone is not a check. The bag leaves on another person’s badge, and your hub loaded it.',
        },
        photo: {
          say: 'Load nothing. Ask the colleague whose badge it is to come, or ask the driver in front of you to open their own badge.',
          then: 'The bag waits on your floor until the right person is in front of you. Nothing has left under the wrong name.',
        },
      },
      rule: 'Load a bag only for the person in the badge photo. Not the person, nothing is handed over.',
    },
    abroad: {
      situation: 'A parcel from abroad is on the customs shelf under “Waiting for customs”. Customs’ notice says it is held until a sum is paid.',
      options: {
        release: {
          say: 'Tap “Released by customs” so it is not stuck on the shelf.',
          then: 'The parcel is sorted on as any parcel while customs still holds it. It leaves your hub against customs’ decision, under your hub’s name.',
        },
        hold: {
          say: 'Tap “Held by customs”, type what customs asks to be paid and its reference as on the notice, and tap “Save the hold”.',
          then: 'It stays on the customs shelf. The screen says what is to be paid, the reference, and who pays by when. Once it is paid, “Paid: customs released it”.',
        },
        sort: {
          say: 'Sort it on: the receiver can pay customs when they collect it.',
          then: 'A parcel customs holds is not yours to send on. It stays here until what customs asks is paid.',
        },
      },
      rule: 'A parcel from abroad waits on the customs shelf. Say exactly what customs decided, as on its notice.',
    },
    door: {
      situation: 'The Sort screen shows a parcel under “Going to a door: set aside for its driver”. A driver comes in and asks for it by its load code. The card says no driver has taken the load yet.',
      options: {
        hand: {
          say: 'Give it to them: they know the load code.',
          then: 'The card shows no button until a driver has taken the load. Handed over by hand, it leaves with no record of who has it.',
        },
        bag: {
          say: 'Sort it into the bag for that area so it is not in the way.',
          then: 'It goes to a shop instead of the door it was meant for. The load waits for a parcel that is no longer here.',
        },
        wait: {
          say: 'Keep it aside. Once a driver has taken the load, scan that driver’s pass under “The driver’s pass” and tap “Hand it over”.',
          then: 'The parcel goes only to the driver who took the load, and the record says who has it.',
        },
      },
      rule: 'A parcel set aside for a door goes only to the driver who took its load, scanned by their pass.',
    },
    signal: {
      situation: 'There is no signal on the floor. A driver has come for a full bag and is in a hurry.',
      options: {
        wait: {
          say: 'Tell the driver the bag is loaded when the signal is back. Go on sorting and receiving from the table on the phone.',
          then: '“Load a bag onward” needs signal: the driver’s badge is checked as you do it. The bag leaves with its record as soon as there is signal.',
        },
        kept: {
          say: 'Load it anyway: the phone keeps it and sends it later.',
          then: 'A bag a hub loads onto a driver’s badge is never kept on the phone: the badge must be checked as it happens. The app says it needs signal.',
        },
        paper: {
          say: 'Write the bag’s code and the badge number on paper and let the driver take it.',
          then: 'The bag leaves with no record and with a badge nobody checked. On the record it is still on your floor.',
        },
      },
      rule: 'Sorting and receiving go on with no signal. Handing a bag to a driver waits for signal.',
    },
  },
  questions: {
    seal: {
      ask: 'You receive a bag. Where do you read its seal number from?',
      options: {
        seal: 'Off the seal itself.',
        screen: 'From the bag’s screen in the Hub app, which shows the seal number it was closed with.',
        tag: 'From the bag’s tag, under its QR code.',
      },
      why: 'The number is never shown to you: your reading of the seal is what counts.',
    },
    third: {
      ask: 'What happens at the third wrong seal number in a row?',
      options: {
        held: 'The bag is held and SeeBuyGet operations told.',
        opened: 'The bag may then be opened, so that its parcels can be counted one by one.',
        driver: 'The driver who brought it takes it back.',
      },
      why: 'Three wrong readings in a row are no longer a slip. The bag is held until operations has looked.',
    },
    held: {
      ask: 'A bag at your hub is held after a report. Who can release it?',
      options: {
        ops: 'SeeBuyGet operations.',
        owner: 'The hub’s owner, from “Hub settings”, once the bag has been photographed.',
        you: 'You, once you have photographed it.',
      },
      why: 'A held bag or parcel is kept apart and handed to nobody. Only SeeBuyGet operations release it.',
    },
    cutparcel: {
      ask: 'While sorting, you find a parcel whose packaging is cut. What do you do?',
      options: {
        tape: 'Tape it closed and sort it into its bag.',
        report: 'Tap “Packaging cut or opened? Report it”, and photograph it as it is.',
        open: 'Open it to see what is missing, then sort it.',
      },
      why: 'It is held here: sorted into no bag, loaded onto no bus, and SeeBuyGet operations is told at once.',
    },
    badge: {
      ask: 'You scan a driver’s badge. The screen shows a photo, a name and a plate. What do you do?',
      options: {
        plate: 'Check that the plate matches the vehicle outside, and load it.',
        trust: 'Load it: a badge that scans is enough.',
        compare: 'Load it only for the person in the photo.',
      },
      why: 'The photo is there so that you hand the bag to that person and nobody else.',
    },
    nophoto: {
      ask: 'There is no badge photo under a driver’s badge. What do you do?',
      options: {
        load: 'Load it: the code was right, and a badge with no photo is still a badge.',
        id: 'Compare their ID card or passport with them, type its number and tap “Check the number”.',
        call: 'Call their fleet office and ask what they look like.',
      },
      why: 'Compare the face and the name on their ID, then type its number: you are told only whether it is the number SeeBuyGet has. In doubt, hand nothing over.',
    },
    weigh: {
      ask: 'On a scale that counts, a parcel weighs more than its sender said. What happens after “Weigh it”?',
      options: {
        price: 'The parcel is priced again, and the sender pays the difference before it moves on.',
        told: 'The weight is kept against the parcel, and its sender is told.',
        stop: 'The parcel stays at the hub until the sender pays.',
      },
      why: 'The weight is kept with the parcel and the sender is told. If it is the same, nothing is kept.',
    },
    whole: {
      ask: 'A whole bag comes in for a hub further on. What do you do with it?',
      options: {
        empty: 'Empty it and sort its parcels into your own bags.',
        hold: 'Keep it on your floor until that hub asks for it by name.',
        pass: 'Receive it on its seal and pass it on unopened.',
      },
      why: 'A whole bag for a hub further on is not emptied here: it is received on its seal and offered to drivers as it is.',
    },
    foreign: {
      ask: 'A bag from another country arrives. Who takes it over at your hub?',
      options: {
        person: 'One of the hub’s own people, signed in under their own name.',
        hub: 'Anybody signed in on the hub’s own sign-in.',
        driver: 'Nobody: the driver scans it in alone.',
      },
      why: 'Such a bag is handed over by name on both sides. The hub’s own sign-in is refused.',
    },
    customs: {
      ask: 'A parcel from abroad is “Waiting for customs”. Where does it stay?',
      options: {
        bag: 'In the bag for its next stop, so that it is ready to go the moment customs lets it.',
        shelf: 'On the customs shelf, until customs lets it go.',
        carrier: 'With the carrier that brought it.',
      },
      why: 'Released by customs, it is sorted as any parcel. Held, it stays on the shelf until what customs asks is paid.',
    },
    nosignal: {
      ask: 'There is no signal at the hub. What can you still do?',
      options: {
        sort: 'Sort parcels and receive bags, from the table kept on the phone.',
        load: 'Load bags onto drivers; the phone sends it later.',
        nothing: 'Nothing: everything waits for signal.',
      },
      why: 'What you did is checked when the signal is back. Loading a bag onto a driver needs signal, as ever.',
    },
    notplanned: {
      ask: 'You empty a bag and a note says “Not planned to come here”. What do you do?',
      options: {
        back: 'Put the parcels back in the bag and give it to the driver.',
        report: 'Report them as cut or opened, so that they are held until somebody explains it.',
        sort: 'Sort them as the screen says.',
      },
      why: 'They are planned on from here, and operations can see it. There is nothing more for you to do.',
    },
    empties: {
      ask: 'A store brought its parcels on pallets. They are unloaded. What happens to the empty pallets?',
      options: {
        keep: 'They stay at the hub for the next arrival.',
        back: 'Count them out at your door to whoever brought them, and tap “Counted out”.',
        driver: 'They go back with the next driver who goes towards the store, so the store gets them later.',
      },
      why: 'Empties go back with whoever brought them, on the same visit. Nothing more is kept of them.',
    },
    waits: {
      ask: 'A closed bag says it waits here for room at the hub it goes to. What do you do?',
      options: {
        load: 'Load it onto the next driver anyway.',
        empty: 'Empty it and sort its parcels into another bag.',
        keep: 'Keep it on your floor.',
      },
      why: 'It is offered to drivers by itself when there is room, and your bell tells you. A driver would otherwise arrive at a hub with no room.',
    },
  },
};
