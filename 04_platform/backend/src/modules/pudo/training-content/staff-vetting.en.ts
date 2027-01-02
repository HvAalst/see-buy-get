import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, VETTING: LETTING PEOPLE IN, AND READING THEIR PAPERS. In English only. Required of whoever holds the
 * vetting role before its screens open. Its source is the console's own help (staff-articles.ts: Joining the network, Badge
 * photos, Account moves, ID disputes, ID numbers, Papers, Stopping a shop, a hub, a driver or a fleet, Setting up a fleet, the help on a company's
 * papers) and the owner's standing rules (no BSN, ID numbers minimal, two people, a company keeps its own record). The names of
 * screens and buttons are the console's own words. A change of those screens changes this in the same commit.
 */
export const en: TrainingWords = {
  title: 'Vetting: letting people in, and reading their papers',
  summary: 'Shops, hubs, drivers and fleets joining the network; badge photos and identity (ID) cards; moving an account for somebody locked out; two people who say one ID number is theirs; a Dutch citizen service number (BSN) never asked for, read or kept; and stopping a place, with why. For staff who hold vetting.',
  pages: {
    join: {
      title: 'Letting a shop, a hub or a driver in',
      body: 'Hold each paper against what they told us before you decide. A shop or a hub goes live only on its exact place: until it drops its own pin in its own app, its row says “Placed from its address”, and it cannot be let in. You can still send its papers back meanwhile.',
      steps: [
        'Open “Joining the network”, under “Waiting on you”, and press “Check and decide” on the row. The steps ask one thing at a time, beside the photo it is about.',
        'Everything is as they told us: press “Let them in”. You alone decide it.',
        'Something is not, such as another name on the card: “Send the papers back”, with what is the matter and what to send, or “Ask a second person”, with why it is right all the same. A different member of staff then decides.',
      ],
      remember: 'What you record is what you read yourself; what an applicant typed is only their claim.',
    },
    papers: {
      title: 'Papers: approved by a second, struck by two',
      body: 'A fleet’s papers that one of us put on record are approved by a different one: whoever put them on record sees no “Approve its papers” button. A report that a company’s paper is false changes nothing by itself: the paper keeps counting, and the company is told what was said, never who, and has seven days to answer.',
      steps: [
        'Under “Reported papers”, read “What was said”, open what was attached, and read what the company answered.',
        'To dismiss the report, write why under “Or dismiss the report: why” and press “Dismiss the report”. One of us may do this.',
        'To strike the paper, once the company has answered or its seven days are up, write under “Why this paper should be struck” and press “Propose to strike the paper”. A different member of staff presses “Approve: strike the paper”.',
      ],
      remember: 'Reporting a paper changes nothing until two of us strike it; one of us may dismiss the report.',
    },
    badge: {
      title: 'Badge photos: read the number off the card',
      body: 'Every counter shows the badge photo before it hands a driver anything, so a new face is first compared with the driver’s ID card. The number you type is the check: read off the card in the photo, it shows the card is the driver’s; copied from the driver’s record, it shows nothing.',
      steps: [
        'Under “Badge photos”, open “What was sent: the new face, then the ID”, and look that the face is the face on the card.',
        'Type the number under “The ID number, as you read it on the photo”, and press “Same face: accept”.',
        'The same face, but a number that differs because the card was renewed: press “The card was renewed”, then “Read the renewed card’s number”. A second, different member of staff reads it off the photo and presses “Record the new number”.',
        'Not the same person, or the card cannot be read: press “Not the same person”, write why, and press “Send it back”.',
      ],
      remember: 'The card in the photo is the evidence; the driver’s record is only what it is checked against.',
    },
    notme: {
      title: '“This is not me”: call before you decide',
      body: 'A driver who presses “This is not me” takes their photo off every counter at once; counters then see only the name and plate, and ask for the ID card. A courier with no fleet is called on their own phone. A fleet’s driver is called through their fleet office, never directly: SeeBuyGet contracts the fleet.',
      steps: [
        'Press “Call the driver” for a courier, or “Call their office” for a fleet’s driver, then “Call now”. The number is never shown, and the call is recorded against your account.',
        'Press “It is them: put it back” or “Take it off”, write why, and press “Put the photo back” or “Take the photo off”. Your words are how the driver and their office hear from us.',
        'If a badge may be in somebody else’s hands, press “Give the badge a new code”, write why, and press “Give a new code”. The code and quick response (QR) code on the driver’s phone stop working at once; the driver opens “Show my badge” again.',
      ],
      remember: 'Hear the driver before a face goes back on every counter.',
    },
    moves: {
      title: 'Account moves: two of us, and the old number first',
      body: 'Somebody locked out asks for their account to be moved to a new number, and somebody after another person’s account would ask for exactly the same. So you call, look and ask, one step at a time. The holder was told in their app and by email when it was asked, and can stop it by signing in with their personal identification number (PIN).',
      steps: [
        'Open “Account moves” and the request by the reference the person gives you. Press “Call the old number” and say what came of it: its holder may answer, and have asked for nothing.',
        'Hold their card against the account, and ask what only they know. What we hold stands beside each question: press whether it is the same, never read it out, and never tell them which it was.',
        'Press “Ask a second person”. A different member of staff calls the new number, asks something too, and presses “Approve: move the account”.',
        'Not sure, a PIN used after the request, or a number that names no account: press “Refuse the request”, and never say whether that number has an account.',
      ],
      remember: 'Trust what the screen records over what a caller tells you.',
    },
    disputes: {
      title: 'ID disputes: the card decides',
      body: 'Two people say one national ID number is theirs. The ID can go only to somebody whose card you read as carrying the number. When both cards carry it and the photographs cannot show which is genuine, it stays with its holder; the other person can bring the card itself on a day the country’s office receives visitors.',
      steps: [
        'Under “ID disputes”, read the number on each card in the close-ups, type it under that person, and press “Check this number”.',
        'Ask for new photographs only when one is blurred, has glare on the card, or has no reference in it: press “Ask them to take the photographs again”.',
        'Choose whose it is, write what you checked and the reason the other person will read, and press “Propose this”. A different member of staff approves.',
      ],
      remember: 'Never move an ID on a feeling: when you cannot tell, leave it with the holder and say so in your reason.',
    },
    bsn: {
      title: 'Never a Dutch citizen service number (BSN)',
      body: 'In the Netherlands a company may use the BSN only where a law asks for it, and none asks for it here. A Dutch ID number is the card’s or passport’s own: nine letters and digits, starting with two letters. A number shaped like a BSN is refused, and nothing is compared or kept.',
      steps: [
        'Reading a Dutch card or passport, type its own number, never the BSN.',
        'A photo of a Dutch ID where the BSN can be read: send it back, and ask for it to be covered, for example with the government’s free KopieID app, and sent again.',
        'Write a BSN nowhere: not in a reason, a note or a message, not even to point it out.',
      ],
      remember: 'The only number we hold from a Dutch ID is the card’s own.',
    },
    stop: {
      title: 'Stopping a place: only new work is refused',
      body: 'A shop or hub you stop stays approved: it takes no new work, and what it already holds goes on, so its shelf is still handed out and collected. The place reads your reason on its home screen, with the day we look again, and can answer there; your name is kept in its “History”, which only staff read. Drivers and the public read nothing of why.',
      steps: [
        'On the shop’s row or the hub’s card, press “Stop this shop” or “Stop this hub”. Go through the six steps: hear them first where you can, read what stands there now, and write why in words they can answer.',
        'Under “Stopped by us” stands what waits for you: an answer, or the day we said we look again. Press “Let them work again” or “Keep the stop”, with why.',
        'A shop is told 30 days before its trading licence runs out; 14 days after it lapses, no new parcel can start there. When the renewed licence comes in, open it under “Papers”, type the last day under “Valid until”, and press “Record the date”.',
      ],
      remember: 'Stopping a place shuts the door to new work; everything already inside still goes out.',
    },
  },
  scenes: {
    move: {
      situation: 'Under Account moves, a colleague called the old number, where nobody answered, saw the person’s card and asked for a second person. You open it to approve. The screen says the account’s personal identification number (PIN) was used after the request was made.',
      options: {
        approve: {
          say: 'Call the new number, ask one question and approve. Your colleague checked, and the card was the same.',
          then: 'The console does not move it, because the PIN was used after it was asked for. What speaks against it stood on the page, and you had not read it.',
        },
        refuse: {
          say: 'Do not approve. The person said they lost the PIN, and it has been used since. Refuse, with a reason that says what they can do next.',
          then: 'The account stays with whoever is signing in with it. If the caller is its holder, they sign in with their PIN; if not, an account was not handed to a voice on the phone.',
        },
        call: {
          say: 'Call the old number once more and ask whether the request is theirs.',
          then: 'That is the right call before a check, and here it is no longer needed: somebody signed in with the PIN. Whoever holds the account has it, and the request is refused.',
        },
      },
      rule: 'A move takes two people, and the record outranks the story. A PIN used after the request means somebody still has it: never approve.',
    },
    badge: {
      situation: 'A fleet sends a new badge photo with a photo of the driver’s ID card. The face is the face on the card. The number you read on the card is not the one the driver signed up with.',
      options: {
        copy: {
          say: 'Type the number from the driver’s record so that it matches, and accept the photo.',
          then: 'The check compares the card with the record; copying the record into it compares the record with itself. Every counter now shows a face nobody checked against this card.',
        },
        back: {
          say: 'Press “Not the same person” and send it back.',
          then: 'It was the same person. The driver is sent back over a card that is simply newer, and counters go on showing the old face.',
        },
        renewed: {
          say: 'With the number as you read it, press “The card was renewed”, then “Read the renewed card’s number”, and leave the second reading to a colleague.',
          then: 'A different member of staff reads the number off the photo and records it. The old card’s number is no longer kept, and the photo is accepted with the new one.',
        },
      },
      rule: 'Read an ID number off the photo, never off the record. A renewed card’s number is recorded only once two of us have read it.',
    },
    notme: {
      situation: 'A courier with no fleet pressed “This is not me” under their badge photo. The photo is off every counter. To you, the face on it looks like the one on their ID card.',
      options: {
        putback: {
          say: 'Press “It is them: put it back” at once, so counters can see the face again.',
          then: 'You decided without asking. If somebody else’s face had been put on this badge, every counter hands that person the courier’s parcels again.',
        },
        leave: {
          say: 'Leave it in the list: the photo is off the counters already, so nothing is at risk.',
          then: 'Counters see only the name and plate and ask for the ID card meanwhile. The courier waits for an answer that nobody gives.',
        },
        call: {
          say: 'Press “Call the driver”, then “Call now”. Hear them, then put it back or take it off, with why.',
          then: 'The number is never shown, and the call is recorded against your account. The reason you write is how the courier hears from us.',
        },
      },
      rule: 'Call before you decide. A courier is called on their own phone; a fleet’s driver through their fleet office.',
    },
    cover: {
      situation: 'A Dutch courier sends a photo of their ID card for their papers. The citizen service number (BSN) can be read on it. Everything else on the card is clear.',
      options: {
        note: {
          say: 'Accept it, and write in your reason that the BSN was visible, with the number, so a colleague can check it later.',
          then: 'A number we may not process now sits in a reason the courier and colleagues read. It has to be found and removed.',
        },
        back: {
          say: 'Send it back: ask them to cover the BSN, for example with the government’s free KopieID app, and send it again. Write no number.',
          then: 'The courier sends a copy with the BSN covered. Nothing on our side ever held it.',
        },
        accept: {
          say: 'Accept it: the card’s own number is what you need, and nobody will look at the other one.',
          then: 'A copy holding a BSN is now kept with the courier’s papers, where every reader of them can see it.',
        },
      },
      rule: 'Never a BSN: not asked, read, kept or written. A photo where it can be read goes back, to be covered.',
    },
    both: {
      situation: 'In an ID dispute, both people’s cards carry the disputed number. Each face matches its own card. The photographs are sharp, and you cannot tell which card is genuine.',
      options: {
        retake: {
          say: 'Ask both of them to take the photographs again.',
          then: 'The photographs were sharp. A second set cannot tell you which card is genuine either, and both people wait another week for nothing.',
        },
        claimant: {
          say: 'Propose the ID for the one who was refused: they went to the trouble of disputing it.',
          then: 'You moved an ID on a feeling. If the holder’s card was the genuine one, their registration is held, and they can no longer work.',
        },
        holder: {
          say: 'Propose leaving it with the holder, and say in the reason that you could not tell.',
          then: 'A second member of staff approves. The other person can come in with the card itself, on a day the country’s office receives visitors.',
        },
      },
      rule: 'The ID goes only to somebody whose card you read as carrying the number. When a photograph cannot tell, it stays where it is, and the card itself decides.',
    },
  },
  questions: {
    licence: {
      ask: 'You check a shop’s trading licence. What do you type under “Valid until, as you read it on the photo”?',
      options: {
        asked: 'The date the shop typed in its application.',
        read: 'The last day written on the licence.',
        year: 'A year from today, as licences there usually run.',
      },
      why: 'You record what you read on the paper. A date the shop gave is a claim; your reading is the check.',
    },
    pin: {
      ask: 'A shop’s row says “Placed from its address”, and it cannot be let in. Why?',
      options: {
        drop: 'You must drop its pin first, from its address.',
        late: 'Its papers arrived after the queue closed for the day.',
        pin: 'A shop goes live only on its exact place: it drops its own pin first, in its Shop app.',
      },
      why: 'Where a shop stands is the shop’s own to say. You can still send its papers back, but not let it in, until it has.',
    },
    fleetpapers: {
      ask: 'You registered a fleet and put its four papers on record. Who approves them?',
      options: {
        me: 'You, once its bond has been recorded.',
        other: 'A different member of staff.',
        owner: 'The fleet’s owner, by signing in to the Fleet app and confirming them.',
      },
      why: 'Whoever put the papers on record sees no button to approve them. One person entering a carrier’s papers and approving them is one person letting a carrier in alone.',
    },
    digits: {
      ask: 'Somebody asks for an account to be moved to a new number. What do you do before anything else?',
      options: {
        whole: 'Ask them to send a photo of their ID card.',
        skip: 'Ask a second person: two of us decide it anyway.',
        three: 'Call the old number, and say what came of it.',
      },
      why: 'A holder who still answers there and asked for nothing is the surest sign that somebody else is after the account. A photo of a card proves nothing: anybody can have one.',
    },
    noaccount: {
      ask: 'The number the person asking for a move gave names no account. What do you tell them?',
      options: {
        refuse: 'Refuse it, without saying whether that number has an account.',
        tell: 'That no account has that number, so that they can try another of theirs.',
        look: 'Where the account is, if it is in another country.',
      },
      why: 'The person asking may not be the owner. Saying which numbers have accounts tells a stranger where to try next.',
    },
    fleetdriver: {
      ask: 'A fleet’s driver says their badge photo is not them. Whom do you call?',
      options: {
        driver: 'The driver, on the phone number on their record, since it is their face.',
        office: 'Their fleet office, never the driver’s own phone.',
        nobody: 'Nobody: you decide from the photographs alone.',
      },
      why: 'SeeBuyGet contracts the fleet, so a fleet’s driver is reached through their office. A courier with no fleet is called on their own phone.',
    },
    typed: {
      ask: 'Accepting a badge photo, where do you read the ID number from?',
      options: {
        record: 'The driver’s record, so that the two match.',
        photo: 'The photo of the ID card.',
        office: 'The fleet office, which keeps a copy of the card.',
      },
      why: 'The number is the check. Read off the card in the photo, it shows the card is the driver’s; copied from the record, it shows nothing.',
    },
    second: {
      ask: 'A driver’s ID card was renewed. Who records its new number?',
      options: {
        first: 'You, as soon as you have read it on the photo.',
        office: 'The fleet office, in the Fleet app.',
        two: 'A second, different member of staff, who reads it off the photo too.',
      },
      why: 'Whoever read it cannot record it alone, and nobody is shown the number another typed. Two readings that agree are what is recorded.',
    },
    dutch: {
      ask: 'You type the ID number of a Dutch identity card. Which number is it?',
      options: {
        bsn: 'The citizen service number (BSN) printed on it.',
        any: 'Either one: both identify the person.',
        card: 'The card’s own number: nine letters and digits, starting with two letters.',
      },
      why: 'A BSN may be used only where a law asks for it, and none asks for it here. A number shaped like one is refused, and nothing is compared or kept.',
    },
    stop: {
      ask: 'You stop a shop from taking new work. What happens to the parcels already on its shelf?',
      options: {
        collect: 'They are still handed out and collected.',
        moved: 'They are moved to the nearest shop that takes new work.',
        held: 'They stay on the shelf, held, until the stop is lifted.',
      },
      why: 'A stop refuses new work only. The shop stays approved, and what it already holds goes on, so no parcel is stranded.',
    },
    whosees: {
      ask: 'You stopped a hub, with why. Who reads your name?',
      options: {
        hub: 'The hub, beside your reason.',
        staff: 'Staff alone, in its History.',
        public: 'Everybody who sends a parcel through that hub.',
      },
      why: 'The hub reads the reason, never who. Drivers and the public read nothing of why.',
    },
    reported: {
      ask: 'Somebody reports that a paper on a company’s record is false, with a screenshot of the issuer’s register. What changes at once?',
      options: {
        struck: 'The paper is struck off until the company answers.',
        nothing: 'Nothing: the paper keeps counting while the company has seven days to answer.',
        lowered: 'What the paper permits is switched off while staff look into it.',
      },
      why: 'A report raises a question; it never acts by itself. The company is told what was said, never who said it.',
    },
    strike: {
      ask: 'Who strikes a reported paper off a company’s record?',
      options: {
        one: 'Any one of us who holds vetting, with the reason.',
        reporter: 'The person who reported it, once seven days have gone by.',
        two: 'Two of us: one proposes, a different one approves.',
      },
      why: 'One of us may dismiss a report, with the reason. Striking a paper changes what a company may do, so it takes two.',
    },
    lapsed: {
      ask: 'A shop’s trading licence ran out 14 days ago, and no renewed one is recorded. What happens there?',
      options: {
        nonew: 'No new parcel can start there until a renewed licence is recorded.',
        closed: 'The shop is closed, and its shelf is emptied by drivers.',
        nothing: 'Nothing, until somebody who holds vetting stops it by hand.',
      },
      why: 'The shop was told 30 days before it ran out, and had 14 days of grace after. Recording the renewed licence is the way back.',
    },
    newcode: {
      ask: 'A counter tells you a driver’s badge may be in somebody else’s hands. What stops it at once?',
      options: {
        photo: 'Asking the driver to send a new badge photo.',
        call: 'Calling the counters in that town to warn them.',
        code: '“Give the badge a new code”, with why.',
      },
      why: 'The code and quick response (QR) code on the driver’s phone stop working at once. The driver opens “Show my badge” again for the new ones.',
    },
  },
};
