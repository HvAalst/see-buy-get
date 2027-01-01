import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — STAFF, VETTING, DEEPER: LETTING A SHOP IN, ITS CRIMINAL RECORD AND THE OTHER JOINING REQUIREMENTS; AND A DRIVER'S
 * RECORD CHECK. In English only. Written from the code, not from what a check could be: a shop's six requirements
 * (AgentService.unmetRequirementsSaid, asked at sign-up, with its papers and at approval); its record, the owner's own
 * declaration at sign-up (home.join.shop.record), shown to staff as "clean record declared" and never ticked by staff; a driver's
 * record, ticked by staff ("I have cleared the criminal-record check") or by the driver's fleet when it adds them, and on every
 * ask to ride alone by staff (DriverService.decideKyc, FleetMoveService.decideRideAlone). No certificate is asked for, shown or
 * kept anywhere. The names of screens and buttons are the console's own words; a change of those screens changes this in the
 * same commit. 2026-12-15 (version 2) — a record is asked only where the law of the country asks it, as its tick list under
 * Where we operate says (country-checklist.ts criminalRecordAsked, E5): of shop owners, of hub owners at their sign-up, and of
 * drivers, each apart. Elsewhere nobody is asked, no box is shown, and nobody is refused for it. 2027-01-01 (version 3) — letting somebody in
 * goes in steps (JoinSteps.tsx, join-desk.service.ts): each photo beside what they told us, and a second person where something is not the same.
 */
export const en: TrainingWords = {
  title: 'Letting a shop in: the criminal record and the other joining requirements',
  summary: 'The six things a shop must meet to join; its criminal record, which its owner declares where its country’s law asks it, and nobody ticks for them; what the row shows you and what is kept once you decide; and a driver’s criminal-record check, which is a tick of yours, or of their fleet’s for its own driver. For staff who hold vetting.',
  pages: {
    six: {
      title: 'Six things every shop must meet',
      body: 'A shop joins only when it meets six things: a shelf of at least 6 slots, rows by columns; open at least 10 hours on an average open day; a phone on Android 10 or newer; power at the shop all day, from mains, solar or a backup; a trading licence number; and a clean criminal record, declared by its owner. The shop answers them itself when it signs up, and its sign-up is not sent until each one is met. The record is asked only where the law of the shop’s country asks it, as the country’s tick list under “Where we operate” says: elsewhere no shop is asked, and its row says nothing of it.',
      steps: [
        'Open “Joining the network”, under “Waiting on you”. On a shop’s row, “Shelf” gives its slots, and “Kit” gives its own answers: its Android version, its power, its hours, its licence number and its record.',
        'Its shelf and its hours are the shop’s own to set, in its Shop app. You never set them for it.',
        'The server asks the six again when the shop sends its papers, and once more when you let it in.',
      ],
      remember: 'The six are the shop’s own answers, and every shop is held to them three times: at sign-up, with its papers, and when you let it in.',
    },
    record: {
      title: 'The criminal record: the owner declares it',
      body: 'Where the law of the shop’s country asks it, the shop’s owner ticks at sign-up “I have no criminal record, and SeeBuyGet may ask to see it.” Without the tick, the sign-up cannot be sent. On the row, “Kit” then ends with “clean record declared”. It is the owner’s own word. For a shop there is no record tick of yours: the console asks for no certificate, shows none and keeps none.',
      steps: [
        'Read the end of the “Kit” line: “clean record declared”.',
        'A row that says “no clean record declared” cannot be let in: the console answers “Cannot approve: clean criminal record required”. Send its papers back, and say why.',
        'Keep no certificate, and no copy of one: not in a reason, an email, a note or “Files”. What SeeBuyGet keeps is the owner’s tick, and nothing more.',
        'In a country whose law asks no shop owner’s record, “Kit” says nothing of a record, and no shop is refused for it. Where its law asks it of hubs, a hub’s owner ticks the same at sign-up.',
      ],
      remember: 'A shop’s clean record is its owner’s declaration. The console keeps the tick, never a certificate.',
    },
    row: {
      title: 'What you look at, and hold against what they told us',
      body: 'Under “Documents”, the row counts what the shop attached: its trading licence, its owner’s ID and a photo of its front, so a full set reads “3 attached”. “Check and decide” opens them in steps, each photo beside what the shop told us: tap one to see it large. Only staff who check papers in the shop’s country see them, and only until we have decided.',
      steps: [
        '“Who it is”: read the name on the ID card against the name they gave us, and type the last four signs of its number. You read whether they are the same; the number itself is never shown. A Dutch ID where the citizen service number (BSN) can be read: send the papers back, and ask for it to be covered and sent again.',
        '“The licence”: look that it is the licence of this shop, and type its last day under “Valid until, as you read it on the photo”. With one that has run out nobody comes in: the papers go back.',
        '“The place”: look that the photos show this shop, at the address it gave.',
        'A photo you cannot read: press “I cannot read this photo” under it. The papers go back, with a request for a new one.',
      ],
      remember: 'What you record is what you read on the papers. What a shop typed is only its claim.',
    },
    blocked: {
      title: 'When the console says “Cannot approve”',
      body: 'When you let a shop in, the server asks the six things again. One that is not met stops it, and is named after “Cannot approve:”, such as “must open ≥ 10 hours/day on average”. What the shop answered at sign-up, its phone, its power, its licence number and its record, was met then, or it could not have signed up. What can change since is what the shop sets for itself, such as its hours.',
      steps: [
        'Read what follows “Cannot approve:”: each thing not met is named.',
        'Hours or a shelf below the least: send the papers back, and say what to change in its Shop app. The shop puts it right and sends its papers again.',
        'The answers given at sign-up cannot be changed afterwards, in the Shop app or here. One not met: send the papers back, and say why.',
      ],
      remember: 'The server has the last word on the six: a shop that does not meet them is not let in.',
    },
    after: {
      title: 'After you decide: what is kept, what is deleted',
      body: 'Let in, the shop is told in its Shop app. The photo of its owner’s ID is deleted at once. Its trading licence and the photo of its front are kept as the shop’s record, with the licence’s last day and who recorded it. Where its country’s company holds a float, the shop pays into it before its first parcel.',
      steps: [
        'A shop let in that has not paid into its float shows under “Started signing up and stopped” as “Approved, never funded its float”.',
        'Sent back, the shop reads your words in its Shop app. All three photos are deleted, its owner’s ID, its licence and its front, and it sends all three again.',
        'Until then it shows under “Started signing up and stopped” as “We refused it — waiting on new documents”, with your reason after “We said:”.',
      ],
      remember: 'An owner’s ID photo goes the moment you decide; the licence and the shop’s photo stay as its record only once it is let in.',
    },
    drivers: {
      title: 'Drivers: the record check is a tick of yours',
      body: 'A driver’s record is never taken on the driver’s own word. A bicycle rider sends no papers and rides at once. A driver on a motorcycle or anything larger sends their ID and driving licence, and waits under “Driver applications”. A fleet adding its own driver can tick “Criminal-record check is clear” in its Fleet app: that driver’s steps then ask you nothing about it. For every other driver, where the law of their country asks it, “The criminal record” is a step of its own.',
      steps: [
        'Press “Check and decide”. Hold the ID card and the driving licence against what they told us, and type the licence’s last day from the photo: that day counts, and not the one they typed.',
        'Tick “I have cleared the criminal-record check” only for a check you made yourself. The way on stays closed until you do.',
        'You cannot say it is clear: do not tick. Open “Decide”, press “Send the papers back to them”, write what is the matter, and press “Send the papers back”. The driver reads it, and can send fresh papers.',
        'In a country whose law asks no driver’s record, there is no such step.',
      ],
      remember: 'A driver is cleared by your tick, or by their fleet’s for its own driver; never by the driver’s own word.',
    },
    ask: {
      title: 'Riding for themselves: the tick every time',
      body: 'A driver in no fleet can ask to ride for themselves with their own vehicle. Their row says “In no fleet, asks to ride for themselves: …”. Where the law of the country asks a driver’s record, “The criminal record” is a step on every ask, even when a fleet once ticked their check: a fleet’s word was for its own driver, not for somebody SeeBuyGet contracts directly.',
      steps: [
        'Hold the two photographs sent with the ask, the ID card and the driving licence, against what they told us.',
        'With a driving licence that has run out nobody comes in: the papers go back, with why.',
        'Tick the box, and press “Let them in” under “Decide”: they ride for themselves with that vehicle from now on, and are told on their phone. Sent back, they read your words, stay in no fleet, and may ask again.',
      ],
      remember: 'Somebody SeeBuyGet contracts directly is checked by SeeBuyGet: a fleet’s tick does not carry over.',
    },
    tick: {
      title: 'Your tick: what it means, and what is kept',
      body: 'Your tick says that you checked the record and it is clear. How the check is made is not set in the console: your country’s administrator says which check your office makes. SeeBuyGet keeps that the check is clear, who approved and when. The ID and licence photos are deleted when you decide; the licence’s number, classes and expiry stay. No certificate is asked for or kept. Where everything is as they told us, letting a shop, a hub or a driver in is one person’s decision. Where something is not, a second member of staff looks at it too.',
      steps: [
        'Never tick on somebody else’s word: a fleet’s by phone, a colleague’s, or the driver’s.',
        'Write no detail of anybody’s record: not in a reason, a note, a message or “Files”. What you write says what the driver can do next.',
        'A tick cannot be taken back in the console: it clears a driver, and never un-clears one. Tick only when you are sure.',
      ],
      remember: 'Your name stands behind every tick: tick only for a check you made yourself.',
    },
  },
  scenes: {
    declare: {
      situation: 'The owner of Duka la Amani phones you. Their sign-up will not go on without the box “I have no criminal record, and SeeBuyGet may ask to see it.” They tell you they were convicted years ago, and ask whether they can still join.',
      options: {
        tick: {
          say: 'Tell them to tick it: it is only a declaration, and nobody checks it.',
          then: 'You advised somebody to declare what they had just told you is not so. Their declaration also says that SeeBuyGet may ask to see it.',
        },
        note: {
          say: 'Write down what they told you, with their name, so that a colleague knows when the shop’s papers come in.',
          then: 'You now hold a note of somebody’s conviction, which SeeBuyGet keeps nowhere. It has to be found and destroyed.',
        },
        own: {
          say: 'Say that the declaration is theirs alone to make, and that a shop joins only with it. You can neither tick it for them nor tell them how to answer. Write nothing of what they said.',
          then: 'The owner decides what they can truly declare. Nothing of what they told you is kept: the console keeps only the tick.',
        },
      },
      rule: 'A shop’s clean record is its owner’s own declaration: you neither make it for them, nor keep what they tell you about it.',
    },
    forgot: {
      situation: 'You check a van driver, and stand at the step “The criminal record”. Their fleet office, Kilima Movers, calls: they checked the driver last week, and forgot to tick “Criminal-record check is clear” when they added them. They ask you to tick it for them.',
      options: {
        tick: {
          say: 'Tick “I have cleared the criminal-record check”: the fleet knows its driver.',
          then: 'Your tick says that you checked. You did not, and the record now names you for a check nobody at SeeBuyGet made.',
        },
        own: {
          say: 'Tick only once you have made the check your country’s administrator has set. Until then they wait, or you send the papers back with why.',
          then: 'The driver is let in on a check made by the person the record names. Sent back, they read your words and can send fresh papers.',
        },
        refuse: {
          say: 'Send the papers back, and tell the fleet to tick the box in its Fleet app and send them again.',
          then: 'The box is on the form a fleet adds a driver with, and this driver is added already. The papers come back to the same step, and the driver has waited for nothing.',
        },
      },
      rule: 'A tick of yours is your own check. Somebody else’s word, a fleet’s by phone included, is not one.',
    },
    ask: {
      situation: 'Amos K. drove for Kilima Movers, whose office ticked their criminal-record check when it added them. Now in no fleet, they ask to ride for themselves with their own van. Their steps show the box “I have cleared the criminal-record check”.',
      options: {
        check: {
          say: 'Make the check your country’s administrator has set. Tick the box only once it is clear, then press “Let them in”.',
          then: 'Amos K. rides for themselves with that van from now on, and is told on their phone. The record names you for the check.',
        },
        carry: {
          say: 'Tick it: their fleet cleared them, and nothing has changed since.',
          then: 'A fleet’s word was for its own driver. SeeBuyGet now contracts Amos K. directly, on a check nobody at SeeBuyGet made.',
        },
        skip: {
          say: 'Go on without the tick: their record already says the check is clear.',
          then: 'The way on stays closed until the box is ticked, and the server refuses the same: “Tick that you checked their record and it is clear: a courier is checked by the network itself”.',
        },
      },
      rule: 'Somebody SeeBuyGet contracts directly is checked by SeeBuyGet, every time. A fleet’s tick does not carry over.',
    },
    lapsed: {
      situation: 'Duka la Amani’s papers are all there, and it has dropped its own pin. At the step “The licence”, the photo shows that its last day was last month.',
      options: {
        year: {
          say: 'Type a day a year from today: the shop is told before it runs out, and will renew it.',
          then: 'You recorded a day you did not read. The shop trades on a licence that has run out, and the rule that stops new parcels there never starts.',
        },
        past: {
          say: 'Leave the shop where it stands: it may renew its licence next week.',
          then: 'The shop waits, and nobody has told it why. It can send a renewed licence only once its papers went back to it.',
        },
        refuse: {
          say: 'Type the last day as you read it, and send the papers back: the licence has run out, and the shop sends one in force.',
          then: 'The shop reads your words, renews its licence, and sends its papers again from its Shop app.',
        },
      },
      rule: 'Record only the last day you read. With a licence that has run out nobody comes in: the papers go back, with what to send.',
    },
    hours: {
      situation: 'You let a shop in, and the console answers “Cannot approve: must open ≥ 10 hours/day on average”. Since it signed up, the shop changed its hours in its Shop app to 08:00 to 16:00.',
      options: {
        refuse: {
          say: 'Send its papers back, and say that a shop opens at least 10 hours on an average open day, set in its Shop app, and then sends its papers again.',
          then: 'The shop reads your words, sets its hours, and sends its papers again. You let it in when it comes back.',
        },
        wait: {
          say: 'Leave the row: the shop will notice, and change its hours back.',
          then: 'Nothing tells the shop. It waits for an approval that cannot come, and the row waits for you.',
        },
        type: {
          say: 'Phone the shop for hours it can keep, and type them in for it.',
          then: 'The console has no place to type a shop’s hours: they are the shop’s own, set in its Shop app. The row still cannot be let in.',
        },
      },
      rule: 'The six are asked again when you let a shop in. What the shop sets for itself, it puts right itself; your words say what.',
    },
    colleague: {
      situation: 'Your colleague Peter K. says they made a courier’s criminal-record check this morning, and it is clear. They are going out, and ask you to tick “I have cleared the criminal-record check” and let the courier in for them.',
      options: {
        tick: {
          say: 'Tick it and press “Let them in”: Peter K. made the check, and the courier has waited long enough.',
          then: 'The record names you for a check you did not make. Whoever reads it later asks you about it, not Peter K.',
        },
        leave: {
          say: 'Leave the row for Peter K. to tick and let in when they are back, or make the check yourself before you tick.',
          then: 'The record names whoever made the check. The courier waits a few hours more, for a decision that is true.',
        },
        refuse: {
          say: 'Send the papers back, and tell the courier to wait for Peter K.',
          then: 'That deletes the photographs the courier sent. They have to send fresh papers, for a check that was already clear.',
        },
      },
      rule: 'A tick is recorded by the person who made the check. Never tick for a colleague, or ask one to tick for you.',
    },
  },
  questions: {
    six: {
      ask: 'Which of these is one of the six things a shop must meet to join?',
      options: {
        float: 'A float paid in before it sends its papers.',
        slots: 'A shelf of at least 6 slots, rows by columns.',
        staff: 'Two people behind the counter whenever it is open.',
      },
      why: 'The six are: 6 slots, 10 hours on an average open day, Android 10 or newer, power all day, a trading licence number, and a clean criminal record declared where the country’s law asks it. A float, where there is one, is paid in after the shop is let in.',
    },
    hours: {
      ask: 'How long must a shop be open to join the network?',
      options: {
        eight: 'At least 8 hours, on every day of the week.',
        twelve: 'At least 12 hours, on weekdays only.',
        ten: 'At least 10 hours on an average open day.',
      },
      why: 'Its hours are averaged over the days it opens. The shop sets them in its Shop app, and they are asked again when it sends its papers and when you let it in.',
    },
    android: {
      ask: 'A shopkeeper’s phone runs Android 9. What happens when they sign the shop up?',
      options: {
        blocked: 'The sign-up is not sent: the counter app needs Android 10 or newer.',
        join: 'It joins, and you decide when you read its row.',
        update: 'It joins, and is reminded to update within 30 days.',
      },
      why: 'A requirement that is not met is said at sign-up, in words, and the sign-up waits. A shop on your row has met all six once already.',
    },
    who: {
      ask: 'Who says that a shop’s owner has a clean criminal record?',
      options: {
        staff: 'You, with a tick of your own when you let the shop in.',
        owner: 'The owner, ticking a declaration at sign-up.',
        paper: 'A certificate the shop sends with its papers.',
      },
      why: 'For a shop the record is the owner’s own declaration: “I have no criminal record, and SeeBuyGet may ask to see it.” There is no tick of yours for a shop, and no certificate is asked for.',
    },
    certificate: {
      ask: 'What does SeeBuyGet keep of a shop owner’s criminal record?',
      options: {
        copy: 'A copy of their certificate, with its number.',
        nothing: 'Nothing: their declaration is deleted once you decide.',
        tick: 'Only the tick of their declaration, given at sign-up.',
      },
      why: 'The tick stays on the shop’s record, read as “clean record declared”. No certificate is asked for, shown or kept, and you keep none either.',
    },
    notdeclared: {
      ask: 'A shop’s “Kit” says “no clean record declared”, and you press “Let them in”. What happens?',
      options: {
        lets: 'The shop is let in, with a warning on its record.',
        asks: 'The console shows you a box, so that you can tick the record for the shop yourself.',
        refused: 'It is refused: “Cannot approve: clean criminal record required”.',
      },
      why: 'The server asks the six again at approval, and the record is one of them where the country’s law asks it. Send its papers back, and say why.',
    },
    idphoto: {
      ask: 'When is the photo of a shop owner’s ID deleted?',
      options: {
        decide: 'The moment you let the shop in, or send its papers back.',
        year: 'A year after the shop closes its account with the network.',
        never: 'Never: it stays with the shop’s record.',
      },
      why: 'It is deleted with your decision, either way. Once you let the shop in, the trading licence and the photo of its front are what is kept; sent back, they are deleted too.',
    },
    kept: {
      ask: 'You let a shop in. What stays on its record of the papers it sent?',
      options: {
        id: 'Its owner’s ID photo, for the next time it is checked.',
        licence: 'Its trading licence and the photo of its front.',
        all: 'All three, until the shop leaves the network.',
      },
      why: 'The licence and the shop’s photo are the shop’s record. The owner’s ID photo is deleted the moment you decide.',
    },
    bike: {
      ask: 'Which driver joins without their papers being read under “Driver applications”?',
      options: {
        moto: 'A motorcycle rider in a fleet.',
        van: 'A van driver whose fleet ticked their check.',
        bike: 'A bicycle rider.',
      },
      why: 'A bicycle rider sends no papers and rides at once. From a motorcycle up, the ID and driving licence are read by staff, in a fleet or not.',
    },
    fleettick: {
      ask: 'A fleet ticked “Criminal-record check is clear” when it added its driver. What do that driver’s steps show you?',
      options: {
        box: 'The box “I have cleared the criminal-record check”, as for every driver.',
        nobox: 'No box to tick: the fleet’s word stands for its own driver.',
        paper: 'The certificate the fleet was shown, to read.',
      },
      why: 'A fleet vouches for its own driver when it adds them. You still read their licence and ID before you let them in.',
    },
    askalways: {
      ask: 'A driver in no fleet asks to ride for themselves. Their record already says their check is clear. Do you tick the box?',
      options: {
        no: 'No: the record already says it is clear.',
        fleet: 'Only if their last fleet did not tick it when it added them.',
        yes: 'Yes: the box is there on every ask, and it is yours.',
      },
      why: 'A fleet’s tick was for its own driver. Somebody SeeBuyGet contracts directly is checked by SeeBuyGet itself.',
    },
    undo: {
      ask: 'You ticked “I have cleared the criminal-record check” and let a driver in. Can the tick be taken back in the console?',
      options: {
        no: 'No: a tick clears a driver and never un-clears one.',
        yes: 'Yes: untick it on the driver’s record.',
        second: 'Yes, once a second member of staff approves taking it back.',
      },
      why: 'The tick is one way. That is why you tick only for a check you made yourself, and only when you are sure.',
    },
    two: {
      ask: 'Everything a shop sent is as it told us. Who approves it after you let it in?',
      options: {
        second: 'A second member of staff, before it can take parcels.',
        admin: 'The administrator of your country.',
        one: 'Nobody: letting it in is your decision alone.',
      },
      why: 'Where everything is as they told us, one of us is enough, and your name is kept with it. Where something is not, a second member of staff looks at it too. A fleet’s papers always take two.',
    },
    othername: {
      ask: 'The ID card of a shop’s owner has another family name than they signed up with. They say it is their name from before a marriage. What do you do?',
      options: {
        alone: 'Let them in: the face on the card is theirs.',
        two: 'Send the papers back and ask, or ask a second person, with why it is right.',
        change: 'Change the name on their account to the one on the card, and let them in.',
      },
      why: 'What is not as they told us is never one person’s decision. It goes back to them, or a colleague looks at it too, and both names are kept with it.',
    },
    counter: {
      ask: 'A hub opens its own counter, worked in the Shop app. Where do you let it in?',
      options: {
        queue: 'Under “Joining the network”, like any other shop.',
        nowhere: 'Nowhere: it opens on the papers of its hub.',
        papers: 'Under “Papers”, once you have recorded its trading licence’s last day.',
      },
      why: 'A hub’s counter is a shop at the hub’s own address. Its papers were the hub’s, checked when the hub was let in, so it never waits in your queue.',
    },
  },
};
