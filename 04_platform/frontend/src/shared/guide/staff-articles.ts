import { articles, type GuideArticle } from './articles';

/**
 * THE STAFF'S OWN HELP — imported by the operator console and by nothing else, so no other app's code carries it (the
 * user, 2026-10-22: the help was public, and with it how the setup key, staff roles and two-person decisions work; the
 * console's entrance is not advertised, 2026-10-03, and its procedures are not either). English only for now, like the
 * articles it extends.
 *
 * `STAFF_ARTICLES` are the console's alone. `STAFF_LINES` are the steps and notes, written for staff, of articles partners
 * read too: the console shows them in place, every other app and the public help without them.
 */
export const STAFF_ARTICLES: GuideArticle[] = [
  {
    id: "staff-roles",
    apps: [
      "console"
    ],
    title: "Staff roles: what each member of staff can open",
    summary: "Every member of staff holds one or more of four roles, and the console shows each person only the screens of theirs: support for parcels, loads and cases; vetting for joining and papers; money for payouts and books; administration for staff and settings.",
    steps: [
      "To see who holds what: At a glance, then Network staff. The Roles column lists what each person holds. Only staff who hold administration see this panel.",
      "To ask for a new account: press Add a person, type their name and email, and tick the roles they will hold, at least one. A second member of staff approves the account and its roles together.",
      "To change somebody’s roles: press Change roles beside them, tick the roles they should hold, and press Ask for this change. Nothing changes until a second member of staff approves it in the list of what waits for a second member of staff.",
      "Once it is approved, that person is signed out. When they sign in again, the console shows the screens of their new roles."
    ],
    notes: [
      "A change of your own roles is decided by others: whoever asked for it, and a second member of staff. You see it waiting, and you can neither approve nor decline it.",
      "A screen that is not for your roles is not in your menu, and the server refuses what it would read. The first account the setup key makes holds every role, because that person sets the network up."
    ]
  },
  // 2026-11-01 — staff separated by country (the owner: "everything needs to be separated by country").
  {
    id: "staff-countries",
    apps: [
      "console"
    ],
    title: "Staff countries: which country’s records each member of staff sees",
    summary: "Every member of staff works in named countries, or in every country. They see the records and lists of their own countries and nothing of any other: a record of another country answers as one that does not exist.",
    steps: [
      "To see who works where: At a glance, then Network staff. The Countries column lists each person’s countries, or Every country.",
      "A new colleague is asked for in named countries, under The countries they work in. Only countries you work in yourself are offered, and Every country only to somebody who works in every country. A second member of staff approves the account with its countries.",
      "To change somebody’s countries: press Change countries beside them, add or take away countries, and press Ask for this change. Nothing changes until a second member of staff approves it; the person is then signed out, and signs in again to work in the new countries.",
      "Working in more than one country? Country, beside your name, narrows your lists to one of them. A record of another of your countries still opens. The choice is kept on this computer until you sign out."
    ],
    notes: [
      "A change that only takes countries away from somebody they may approve themselves: fewer countries is never a way in. A change that adds a country is always somebody else’s to approve.",
      "A load across a border belongs to both its countries, and staff of either see it.",
      "Figures across every country, settings that bind every country, and screens not yet split by country open only for somebody who works in every country.",
      "What staff opened is noted with the country of what was opened.",
      "An account from before countries works in every country, as one from before roles holds all four. The first account the setup key makes works in every country."
    ]
  },
  {
    id: "console-staff",
    apps: [
      "console"
    ],
    title: "Staff sign-in",
    summary: "Everybody who works for the network has their own sign-in, so every decision carries a real name.",
    steps: [
      "Open the console at the address staff were given — it is not linked from the public site. Choose Network staff and type your email and password.",
      "Then the 6-digit code from your authenticator app. The first time, the console shows a QR code to scan with the app; the first code turns two-step sign-in on.",
      "New here? You were emailed a link: open it and choose your password. Nobody on staff was shown one for you. Then sign in as above. (Only the very first account on a new installation is given a password; change that one straight away: your name at the top, then Settings.)",
      "Add a colleague: Overview, then Network staff, then Add a person, and ask for the account. Nothing is made yet. A second member of staff approves it in the same place. Your colleague is then emailed a link to choose their own password; nobody on staff is shown one.",
      "Somebody leaving: Take away. Their open sessions end at once; their decisions keep their name. An account they asked for that nobody approved yet is dropped with it."
    ],
    notes: [
      "Lost your phone? Two other members of staff reset your two-step sign-in: Overview, then Network staff, then Reset two-step. One asks, a second approves; you are signed out and set it up again at your next sign-in.",
      "The console may only open from the networks SeeBuyGet staff work on.",
      "Five wrong passwords lock your sign-in for 15 minutes, and for longer each time it happens again: an hour, six hours, then a day. While it is locked nobody gets in, not even with the right password. You get an email saying so. A new password you choose cannot be one that is easy to guess: a common word with a number on the end, your own name or email address, only digits, or a run like 12345678.",
      "Why a new sign-in takes two of you: if one sign-in could make another alone, whoever held it could become a second person and approve their own decisions. Approve an account only if you know the person and the address is theirs. Everybody else on staff gets an email when one is asked for. If the colleague named in it did not ask, decline it and take their sign-in away. A request waits 7 days; you can take back your own, and decline somebody else’s with a reason they are told.",
      "The link to choose a password works once, for 48 hours, and only the newest one works. If it did not arrive or has lapsed, anybody on staff sends a new one: Overview, then Network staff, then Send a new link. It always goes to the colleague’s own address.",
      "If you are the only one who can sign in, there is no colleague to approve what you ask for: the setup key approves it. Whoever holds the key signs in with it and finds your request under Network staff."
    ]
  },
  {
    id: "console-setup-key",
    apps: [
      "console"
    ],
    title: "The setup key",
    summary: "The one shared operator key, for the first staff account on a new installation. On a laptop it also runs the seeder and the tests.",
    notes: [
      "In a sandbox it has full operator rights but cannot say who is holding it, so the console marks your name “name not verified”.",
      "Outside a sandbox it sets network staff up and does nothing else. The console shows that one screen; the key opens no other, decides nothing and acts for nobody. Nothing signs in as a shop, a driver or a company but they themselves.",
      "Outside a sandbox it makes a staff account alone only while nobody can sign in. When one person can sign in, that person asks for the next account and the setup key approves it. With two or more, a second member of staff approves, and the setup key adds nobody.",
      "Outside a sandbox it takes no sign-in away at once. Asking with the setup key tells everybody on staff by email and waits 24 hours, and any member of staff can stop it: Overview, then Network staff, then Stop it. That is the way back for somebody alone on staff who lost their phone, and it is no quiet way in for whoever finds the key."
    ]
  },
  {
    id: "console-company",
    apps: [
      "console"
    ],
    title: "Signing in for a company",
    summary: "A company’s administrators sign in with an email and password created by whoever administers that company.",
    steps: [
      "Choose A company, then type your email and password.",
      "Change the password you were given: your name at the top, then Settings.",
      "The company’s administrators are listed on its rates screen, where they can be added or taken away."
    ],
    notes: [
      "Importers, clearing agents and other customers do not sign in here: they use the Business app.",
      "A licence or an insurance policy on a company’s record has an expiry date, and the day after it what the paper permits is switched off in that country: a courier licence, charging customers; a goods-in-transit policy, paying claims. The company’s own administrators are emailed 60, 30, 14, 7 and 1 days ahead, and on the day it has lapsed; from a week out the administrators of the company above it are emailed too. A company with no administrator login cannot be told: the Companies screen says so on that row.",
      "As a company’s administrator you see your own papers that are running out at the top of your Company record, with a number beside it in the menu once one has lapsed or is in its last two weeks. To renew one: get the new paper from whoever issues it, then under Licences or Insurance press “Change, with its paper”, enter the new date and attach the paper. It counts from that moment; nobody at SeeBuyGet enters anything.",
      "Once a company is switched on, it keeps its own record: its administrators change it, and SeeBuyGet staff no longer do. A licence, an insurance policy, a bank account and who may sign each change one at a time, together with the paper behind it; the company’s other administrators, and those of the company above it, are emailed each such change. What a licence or policy permits cannot be changed by the company, and one that permits something cannot be taken off the record: it is renewed, or it runs out on its date. Until a company is switched on, staff enter its record and a second person verifies each paper, as before.",
      "Anybody who can read a switched-on company’s record can say one of its papers is not right: under Papers press “Report this paper”, say what is wrong and attach what shows it, such as a screenshot of the issuer’s register. Nothing changes by reporting. The paper keeps counting; the company is told what was said, never who said it, and has seven days to answer under the same paper with “Answer”. Then SeeBuyGet staff decide under Reported papers: one of them may dismiss the report with the reason; striking the paper takes two, one proposing and another approving. A strike puts back what the paper changed: a struck renewal, and the previous date counts again.",
      "Five wrong passwords lock your sign-in for 15 minutes, and for longer each time it happens again: an hour, six hours, then a day. While it is locked nobody gets in, not even with the right password. You get an email saying so. A new password you choose cannot be one that is easy to guess: a common word with a number on the end, your own name or email address, only digits, or a run like 12345678."
    ]
  },
  {
    id: "console-fleet-setup",
    apps: [
      "console"
    ],
    title: "Setting up a fleet",
    summary: "A fleet does not sign itself up. Network staff register it, put its four papers on record, a second member of staff approves them, and its bond is recorded. Then its office has a code to sign in with.",
    steps: [
      "Waiting on you, then Joining the network, then Fleets. Open “Register a fleet” and fill in the company, its country, its depot, its owner, its three numbers (business registration, transport operator’s licence, tax) and the phone number of its first manager. Press Register the fleet.",
      "On the fleet’s row, choose a photograph or scan of each of the four papers: the certificate of registration, the transport operator’s licence, the owner’s ID and a proof of address. Press Put on record.",
      "A different member of staff opens the same screen, looks at the four pictures and presses Approve its papers. Whoever put them on record sees no such button.",
      "When the fleet’s operating bond has been received, press Record the bond. The fleet is now active.",
      "The row now shows the fleet’s code. Give it to the fleet’s office. In the Fleet app they type it and tap “Forgot your PIN?”: a code is texted to the first manager’s phone, they add a recovery email and choose their own PIN."
    ],
    notes: [
      "Papers that are not right are sent back with the reason, by either of you. The row then asks for the four pictures again, and shows who sent them back and why.",
      "Why it takes two: one person entering a company’s papers and approving them is one person letting a carrier onto the network alone. The number beside Joining the network counts a fleet whose papers are waiting for you, and not one that is waiting for a colleague.",
      "A fleet can be registered only in a country that is switched on. Once it is active, the fleet keeps its own papers and people in the Fleet app; staff issue a new code under Overview, then The fleets, then New code."
    ]
  },
  {
    id: "console-stores",
    apps: [
      "console"
    ],
    title: "Finding a store, and what opening one shows",
    summary: "Operator console, Stores: every store that ships through the network, found by the name it gives on the phone. Opening one shows what its call is usually about — whether it has float, whether a payment arrived, whether its systems are answering. Staff read there and change nothing.",
    steps: [
      "Operator console, Stores, in the first group beside At a glance. Type any of: the store’s name, its store number, its street, its country, or the company of ours it pays. Every word typed has to be found, in any order.",
      "A row gives the country, the company that settles the store and its float. A tag is shown only where something differs from the ordinary: “Float empty”; “No float held here”, where no company of ours runs a till in that country; or “Signs in by its secret”, where it has not set up an email and password yet.",
      "Open a store. The top says what is likely wrong, a sentence each, with where it is put right: labels waiting on float, a payment started and not arrived, messages to its systems given up on, returns it has not answered. “Nothing stands out” means none of those.",
      "Its money: the float, any payment it has started that has not arrived, with the reference to confirm it by under Money in, and its last five entries.",
      "Its shipments: how many in all, how many on the way and how many not paid for, and its newest five by parcel number. To see where one is, look it up by that number under Find a parcel.",
      "Its systems: the address they are told at, how many messages arrived, are still owed or were given up on, and why the last ones failed, in our words. A store with no address set has no software of its own to tell, which is ordinary and not a fault. Under that, the keys it has made: in use, never used, or revoked."
    ],
    notes: [
      "Staff are shown no buyer, no collection code, no signing secret and no key. The number on file for a store is shown by its last three digits only. Nor can a staff sign-in read them anywhere else: a store’s orders, its checkouts and the messages to its systems are read by the store, signed in as itself.",
      "Nothing is changed from this screen, and a staff sign-in cannot change a store anywhere else either: its address, its keys, its dock, its orders and the payments it starts are the store’s own to make, signed in as itself in the Store app. What staff do about a store they do under their own names: a payment is confirmed under Money in."
    ]
  },
  {
    id: "console-amounts",
    apps: [
      "console"
    ],
    title: "What a parcel costs and what each step pays",
    summary: "Each country’s company keeps its own list of amounts, in its own money: what a parcel costs a shop’s float, and what a shop, a hub or a driver is paid for each step. Network staff and that company’s own administrators set it.",
    steps: [
      "Setup, then Rates & tax. Choose the company. Below the table of rates: “What a parcel costs, what each step pays, and what the road starts from”.",
      "Type a figure in the box of the amount you want to set, in that company’s currency. An empty box stands at the figure shown greyed in it, which is what every company starts from. Type 0 for a step the company pays nothing for.",
      "Read the line under the boxes before you save: what one parcel taken in at a counter brings in, and what sorting, shelving and handing it over pay out. It turns red when the second is more than the first, which nearly always means a figure is in the wrong box.",
      "Press Save. The change is listed under “What changed, and who changed it”, with your name and what the figure was before."
    ],
    notes: [
      "A change counts for every step done from then on. It does not re-price what has happened: a parcel that is cancelled is refunded what its shop was charged, and a parcel already past its free collection time keeps the daily holding rate it started at.",
      "The price of a parcel is also the float a shop needs to take the next one in, and a shop’s credit line is twenty parcels at that price. Change the price and both follow; there is no second figure to keep in step.",
      "Whose list counts is the company of whoever does the step. A parcel shelved in another country is paid for at that country’s figure, in that country’s money.",
      "A hub and a shop each set their own fee, and it is what senders are charged. A hub is paid its own fee for each parcel it sorts — the sorting figure here is only where a new hub starts. A shop is paid at least its own fee for each parcel it takes in or shelves, and these figures where they come to more. Staff change neither fee."
    ]
  },
  {
    id: "console-account-moves",
    apps: [
      "console"
    ],
    title: "Account moves: two of us move an account for somebody locked out",
    summary: "Somebody who has lost their phone number, forgotten their PIN and cannot read their recovery email asks for their account to be moved to a new number. One member of staff checks who is asking, and a second approves.",
    steps: [
      "Open Account moves, under Waiting on you. The person gives you a reference, such as MV-ABCD-2345: open the request with that reference.",
      "Ask them for both phone numbers and compare the last three digits with the screen. No whole phone number is ever shown.",
      "Read The account it names: who is on it, whether a national ID is on record, and anything shown in red or orange. Check who is asking. Where the account has an ID on record, ask to see it.",
      "Write what you checked and how, then press I checked who is asking. Nothing moves yet.",
      "A second member of staff opens the same request, reads what you wrote, and presses Approve: move the account. The account moves at once.",
      "To refuse instead, write why and press Refuse. The person reads your reason when they enter their reference, so say what they can do next."
    ],
    notes: [
      "The same member of staff can never check and approve. Either one can refuse, at either step.",
      "The account’s holder is told as soon as somebody asks, in their app and by email. They can stop it from Settings, or simply by signing in with their PIN. A stopped request says which of the two happened.",
      "If the screen says the account’s PIN was used after the request was made, do not approve: the person asking said they had lost it. Pressing Check or Approve stops the request instead.",
      "If the number they gave names no account, there is nothing to move. Refuse it, and do not tell them whether that number has an account: the person asking may not be its owner.",
      "An account that only sends and collects parcels has no ID on record and no name we can see. There is little to check against, so ask what they sent or collected lately, and from where.",
      "After a move the holder can undo it for 24 hours with the old number and the PIN as it was, or with a code to their email. The old number is kept for them until then.",
      "A request nobody decides lapses after two weeks. The person can ask again.",
      "Outside a sandbox this needs a named sign-in for each member of staff. The shared operator key cannot say who is at the keyboard, so it is refused."
    ]
  },
  {
    id: "console-id-disputes",
    apps: [
      "console"
    ],
    title: "ID disputes: two of us say whose national ID it is",
    summary: "Two people say one national ID number is theirs. One holds it on a driver or shop registration; the other was refused. Each sends three photographs. One member of staff says whose it is, and a second approves.",
    steps: [
      "Open ID disputes, under Waiting on you, and open the dispute. The two people are side by side: the one who was refused, and the one who holds the number.",
      "Look at each first picture. It should show the person’s face, their ID card, and their own reference handwritten on paper. The reference to look for is shown beside each person. A picture without it was not taken for this.",
      "Open the close-ups and read the number on each card. Type it under that person and press Check this number. You are told whether it is the disputed number. The number is not kept.",
      "If a picture is blurred, has glare on the card, or has no reference in it, write what is wrong and press Ask them to take the photographs again. They read your words and have another week.",
      "Read What to weigh. Then choose whose ID it is, write what you checked and how, write the reason the other person will read, and press Propose this. Nothing changes yet.",
      "A second member of staff opens the same dispute, reads what you wrote, and presses Approve. Both people are told. To disagree instead, write why and press Send it back."
    ],
    notes: [
      "The same member of staff can never propose and approve.",
      "The ID can only go to somebody whose card you read as carrying the number. If the claimant’s own card carries a different number, they typed somebody else’s: the ID stays where it is.",
      "If the holder’s own card carries a different number, theirs was mistyped. When the ID goes to the claimant, the holder’s record takes the number you read, and nobody is held.",
      "If the holder sends nothing in their week, the dispute can be decided without them.",
      "If both cards carry the number, one is not genuine, and a photograph cannot always say which. Compare each face with its card, and with what the holder sent when they registered. If you cannot tell, leave it with the holder and say so in the reason: the other person can come in with the card itself.",
      "A registration that loses its ID is held, not removed. A driver cannot start a shift, a run or a load. A shop cannot be chosen for a new parcel, as the place to hand it in or to collect it, and cannot take in a walk-up; parcels booked to it before the hold are still handed in, and everything on its shelf is still collected. The hold ends when they put the number of their own ID card on record, in Settings.",
      "Whoever does not get the ID has two weeks to choose a day to come in. Both people are given a ticket. From that day, say who came, read the card in the hand, and propose again; a second member of staff approves, and that is final. The decision can change only for somebody who came.",
      "Where people are sent, and on which days, is each country’s own company’s to set: signed in to the console as that company, under Settings, How to reach you. It writes its address, ticks the days and hours it receives visitors, lists the dates it is closed, and says how many visitors it sees in an hour. A day is then offered only if it is one of its days and not a closed date; with a number of visitors an hour, each person chooses an hour, and an hour that is full is not offered. We do not type either for them. Until it has, the ticket says to ask staff, and the dispute tells you what is missing.",
      "The ID number and whole phone numbers are never shown. The photographs are deleted 30 days after the decision, or 30 days after an appointment.",
      "Outside a sandbox this needs a named sign-in for each member of staff.",
      "If the company changes its days, its hours or its closed dates after an appointment was made, both tickets say that it no longer fits, and the person who made the appointment can choose again.",
      "A country’s company cannot be switched on until it has written its address and set its visiting days and hours. Both are on its Company record, in the list of what is still missing.",
      "The day before an appointment, whoever of the two has an account is reminded in the app and by email, with what to bring. The dispute shows when the reminder went. Somebody with no account cannot be reminded, and their ticket tells them so."
    ]
  },
  {
    id: "console-connections",
    apps: [
      "console"
    ],
    title: "Connections: routing, the adviser, email, push and texts",
    summary: "The Connections screen says whether the services this server leans on are set up and answering: the routing server and the adviser behind the fleets’ planning, and email, push and the text that carries a code for everybody.",
    steps: [
      "Open Connections, under Setup. Only SeeBuyGet staff see it.",
      "Read the word beside each service: Not set up, Set up and not asked yet, Answering, or Not answering. The line under it says what the last plan, or the last office to ask, met.",
      "For the routing server, tap Check it now. It asks for the road distance between a fleet’s depot and a place a little way off it, and says what came back.",
      "For Email and for Push to a phone, read whether anything leaves this server at all. Kept, not sent means each one is written and kept on the server, and reaches nobody.",
      "For Text messages, read the same. On a sandbox, Kept, not sent is as it should be: a code is shown on the screen that asked for it. Anywhere else the word is No code can be sent, in red: a text is the only way a code reaches a phone, so nobody can sign up, confirm a new phone or replace a PIN until Twilio is set up."
    ],
    notes: [
      "A routing server that is not set up, or not answering, stops nothing. Each day’s plan is made on estimated distances instead, and says so to the office that made it.",
      "If a check answers with a distance that cannot be right for two places that close together, the routing server may hold another country’s map.",
      "The adviser is not checked from here, because every question to it is paid for. What the last office’s question met says whether it is answering.",
      "All five are set where the server runs, not on this screen. The routing server’s address is shown without anything secret in it. The adviser’s key, the mail provider’s token, the private push key and everything of Twilio’s are never shown. Nobody’s email address is shown either: the last email is named by what it was, not by who it was for.",
      "What each service last met, and the counts of emails and pushes, are kept only since the server started. After a restart, check the routing server again.",
      "Kept, not sent is how a sandbox is meant to run. On a server that real people rely on it is said in red for email and texts: reset codes, invitations and notices are written and reach nobody. Push is never kept there: it is sent.",
      "Email is sent only when the server was started with both the provider’s token and its sending address, each copied from the provider account’s API page. A token on its own sends nothing, and the screen says what is missing or wrong with the address.",
      "A notification is always written to the person’s bell in their app, whatever becomes of the push. Push is only what lights a phone whose app is closed.",
      "Every notice is said in the reader’s language: in the bell, in the language the app is set to; on a phone, in the language its app had when notifications were turned on or last opened. A business’s or a partner’s shared bell is said to each of its people in their own. A notice that is not written in that language is said in English, all of it, never half and half. Names, codes and what somebody wrote are never translated. A country’s own words for a notice, written on the Languages screen with the notices picked, reach its readers from the next notice they open; a phrase is saved only with every place of its English. Every email is written in the language its reader last used their app in (for staff, the console’s language), with their country’s own words for it, all of it or none: one phrase not written in that language and the whole email is English. A receiver with no account of ours is written to in the language the sender chose for them beside their email (their own by default), or the store gave with the order; with none said, English. Every email can be seen in each language on the sandbox’s email preview. What an app is told when something is refused is said in the app’s language too — every refusal a person meets, with the reasons and lists inside it (why a vehicle cannot take a load, what a paper still lacks, the items of a vehicle check); a status in it is said in words; a form the server refuses is told plainly by its first problem, the field named the way a person knows it, also inside a list (“Name (Items, number 1)”). The driver’s board says why a load cannot be taken in the driver’s language as well, the road’s height and weight limits with their figures written that language’s way. A program on the machine API (a fleet’s, a business’s or a store’s own system) is told in English, unless it asks for a language with the x-sbg-lang header: then its refusals and the board’s reasons come in that language too. These are on the Languages screen with the notices and emails. Staff’s own refusals stay English. Before a country is switched on, its company’s readiness list warns how many of these phrases nobody in the country has read yet, for each language its apps speak; on the Languages screen, with the notices picked and Not reviewed chosen, a reviewer who has read the phrases shown keeps them all as written in one go — never over the country’s own words, each kept with their name and the time.",
      "Push is signed with one key of the server’s own, set where the server runs; the half a phone enrols against is worked out from it, so there are not two to keep in step. A sandbox uses the key written in its source code and sends nothing. Anywhere else the server does not start without a key of its own, and sends: straight to the push service of whoever made the person’s browser (Google, Mozilla, Apple or Microsoft), sealed so that only that phone can read it, with no account at any of them. Changing the key ends every enrolment: each phone has to turn notifications on again.",
      "When an email cannot be handed over, the screen says whose it is to put right. Refused by the provider and Sending limit reached are about the account: the token, the domain email is sent from, or the provider’s credit. They stop every email and are shown in red. One email turned down is about that email only. Not getting through means the provider could not be reached, or answered with a fault.",
      "The screen shows the provider’s own code for a failure, to look up with the provider. It never shows the token, the full sending address, or who an email was for.",
      "A notice that could not be handed over is kept and tried again: after a minute, then five minutes, then fifteen, then every hour, for one to three days depending on the notice. A code is never sent late: a reset code that did not go has to be asked for again.",
      "An email to an address that cannot exist is never handed to the provider, because it could only bounce: example.com, or an address ending .example or .test. The screen counts them. A sandbox given a real token therefore does not email its made-up people.",
      "Waiting to be tried again says how many notices are kept, and since when the oldest. They are kept in the server’s memory and nowhere else, so restarting the server loses them. If some are waiting, put right what the provider refused before you restart, or wait until the count is back to none.",
      "Given up on counts the emails that will not be sent: the provider turned that one email down, it may already have gone, or it waited too long to be worth sending. The person it was for was not told. Under the line about the last email, the screen says whether that email is kept or will not be sent again.",
      "Bounce notices says whether this server hears of email that comes back. It listens only when ZEPTOMAIL_WEBHOOK_KEY is set to the authentication key of a webhook you add at the provider, for hard and soft bounces, pointed at /v1/mail/provider/events on this server’s public address. A notice is taken only when it is signed with that key.",
      "An address email came back from for good is not written to again, and its owner is told in Settings in their own app. It is written to again once they confirm it with a code, and a code is always sent. After a soft bounce, such as a full mailbox, the address is left alone for a day. The screen counts the addresses not being written to. It never shows an address.",
      "If signed bounce notices are being refused, the screen says how many and why, until one is taken again. Refused because the signature does not match means the key set here is not the one on the provider’s webhook. Requests with no signature are only counted: the address is public, and anything can find it. If the provider’s own notices are counted there, its webhook has no authentication key. No notice has yet come from the real provider, so watch the first one here.",
      "A text that carries a code is sent once. When Twilio does not take it, the person is told it could not be sent and asks again; that try is not counted against their number. The screen says whose the failure was: Refused by the provider is the account’s to put right, One number turned down is a number that cannot receive a text. Handed to Twilio is not delivered: whether a text reached the phone is not heard of here.",
      "Countries a code is texted to shows the countries that are switched on: a code is texted to a number in one of those and to no other, and there is no separate list to keep. When you switch a country on, also switch it on under SMS Geo Permissions in the Twilio console. Twilio does not let that be done for you, and refuses texts to a country that is off there.",
      "A push that a phone’s push service no longer knows (the browser was wiped, or notifications were turned off there) is not tried again: that phone is forgotten, and the count of phones on the screen falls by one. A push is only ever sent to a browser maker’s own push service; an address that is not one is refused when a phone enrols."
    ]
  },
  {
    id: "two-person",
    apps: [
      "console"
    ],
    title: "Decisions that need two people",
    summary: "Switching a country on, verifying a company’s documents, and a new staff account or a change of a colleague’s roles or countries each need a second, different person.",
    notes: [
      "The console compares the names your sign-ins carry, so both people must sign in as themselves."
    ]
  },
  {
    id: "trail",
    apps: [
      "console"
    ],
    title: "The trail: each step anchored, and whether it still matches",
    summary: "A load taken over and delivered, its seals written, read, broken or replaced, every copy of its consignment note, tampering reported, a bag closed, taken and received, a parcel’s scans and its damage claim report: each is anchored in the network’s chain as it is kept, and staff can check that the record still says what was anchored.",
    steps: [
      "Operator console, Find a parcel: type a load’s code or a parcel’s number. Under the load’s consignment note, or the parcel’s scans, “The trail” lists each step with when it was kept. A parcel’s trail starts after it was made: its making is its creation receipt.",
      "The case of a held load, bag or parcel shows its trail too.",
      "“Intact”: the record as it stands is what was anchored. “Changed since it was anchored”: somebody changed it afterwards — say so to the person responsible for the systems at once. “Made before the trail”: kept before steps were anchored, so there is nothing to check it against.",
      "Beside the title, the chain as a whole: how many anchors it holds and whether it is whole, or the block where it breaks."
    ],
    notes: [
      "Only fingerprints go into the chain — never a name, a phone number or an amount. Parcel scans have been anchored all along."
    ]
  },
  {
    id: "staff-reads",
    apps: [
      "console"
    ],
    title: "What staff opened",
    summary: "Every record a member of staff opens by its name or number is noted: who, which, when, and how many times in a row — and looking at the list is noted too.",
    steps: [
      "Operator console, Setup, “What staff opened”: newest first. Show the lines of one member of staff by their name, or of one record by its number, code or id.",
      "Each line is one record opened by one person: its number or code, who — a member of staff by their own account, or “the shared key”, which is nobody — when, and, opened again within ten minutes, how many times.",
      "Lists are not noted, only a record opened by its name or number. What staff change is on the record of the thing they changed."
    ],
    notes: [
      "Sign in with your own staff account: what the shared key opens is noted as nobody’s."
    ]
  }
,
  // 2026-11-22 — opening a route across a border, step by step (the owner: "there are no extensive help pages for staff and step by step
  // instructions on how to legally facilitate cross border routes"; the Netherlands–Bulgaria plan, part 1).
  {
    id: "border-route-law",
    apps: [
      "console"
    ],
    title: "A route across a border, 1: the companies and the law",
    summary: "Before a parcel crosses, both countries are open to us, somebody of ours answers at each end, and the law of both is checked. Seven checks, each on its screen or with the lawyer. A route is not switched on while any of them is open.",
    steps: [
      "Where we operate: the sending country stands at Established. That means a company of ours is registered there and sells. A route is not sold from a country that does not.",
      "Where we operate: the receiving country stands at Matching only or higher. If it does not, propose its standing; a second member of staff approves it. Testers only keeps a country to the numbers on its test list while you test.",
      "The companies: open the company that answers at the receiving end. Our own company there has its documents verified by a second member of staff. Where a local partner answers instead, the country stands at Local partner, and the partner’s contract is signed.",
      "Courier registration: ask the lawyer whether we, and whoever carries for us, must register as a courier in each of the two countries, and register where the answer is yes.",
      "Parcel reporting: ask the lawyer what the EU’s rules on parcel delivery ask us to report, and to whom, in each of the two countries.",
      "Terms and notices: the receiving country’s terms are written in its own language and name the company that answers there. A country takes no parcels in until its terms are in force.",
      "Insurance: check that the carrier’s liability is insured for the whole road: both countries, and every country between them."
    ],
    notes: [
      "The questions for a route between the Netherlands and Bulgaria are with the other legal questions, for the lawyer and the accountant. Until an answer is in, its check stays open.",
      "Between EU countries there is no customs, but each country’s rules on couriers, buyers and personal data still apply. The company or partner of the receiving country answers to them there.",
      "Who answers in Bulgaria: a local partner, chosen on 22 November 2026, and not yet signed.",
      "Romania and Bulgaria follow goods on their roads by a code: Romania’s UIT of RO e-Transport, Bulgaria’s UTN for goods with high fiscal risk. The buyer or seller in that country declares it. A load taken over or delivered in either country is posted with its code, or with the sender’s word, and why, that none is needed. It goes on box 13 of the consignment note and on the driver’s card. The sender also ticks that the codes, or its reasons for none, are accurate; that is printed too. A day before a code runs out, the sender, the driver and the driver’s office are told in the bell, and the fleet’s own system by its webhook. Once a code has run out, the goods are not taken over until the sender gives a new one, in the Business, Send or Shop app. Passing through Romania asks nothing. A company’s own system is warned until 21 February 2027 (the codes) and 22 February 2027 (the tick), and refused from then. Each vehicle on a shift has a master manifest, “What is aboard”: in the Driver app, on the Fleet app’s shifts, and for the fleet’s own system by plate. It lists every load, bag and booking aboard with its codes, the totals, the crossings, and what wants a look first (a code missing or running out, Romania’s 500 kg or RON 10,000), and downloads as CSV or JSON. A vehicle carrying a load with a UIT, or anything between two countries, is watched by GPS: from the Driver app, or from the fleet’s own system by its key. In Romania, and within 50 km of it, the Driver app sends a position every minute; a silence of 15 minutes in Romania rings the driver and the office. The watch ends three readings after the vehicle leaves Romania with nothing left to deliver there. SeeBuyGet sends nothing to ANAF: the carrier does, through its registered GPS provider or ANAF’s own app. Positions are kept 90 days after the watch ends, then deleted. A bag from another country dropped at a hub is handed over by name on both sides: the hub scans the pass on the phone of the driver who brought it, one of the hub’s people, signed in under their own name, takes it over (the hub’s own sign-in is refused), and anything wrong with the bag is written down there with a photograph. Its parcels leave that hub only in a bag on a coded seal, photographed; a whole bag passed on unopened is resealed there first. The pass of the driver who loads it closes the record. The hub sees these handovers on its Home, under “Handed over from another country”; staff read them too. Each parcel’s trail says who handed it over to whom, and on which seal it went on. The consignment note of a load carries what the GPS watch saw of it: Romania entered and left, and its silences. A road route between two EU countries keeps its price per size and a charge for each price group of the zones at either end, on each country’s zone map (Parcels abroad, while the route is off). A partner running a country keeps that country’s zones. A Dutch shop sees a walk-up’s price to the other country before taking it in, and works it out with no signal from the price list its phone keeps. The Send app always offers a load beside the shops: picked up and delivered where the sender says. Where the pickup’s country offers both, the sender chooses when to pay: to the driver at pickup (by the QR code on the driver’s phone), or now, held until delivery. How is the country’s: euros by iDEAL on our own Mollie account, shillings by M-Pesa; nobody chooses a provider. In a country where a partner contracts and pays, its shops, hubs and drivers are paid by the partner, at its list, also for parcels a company of ours sold; that company owes the partner for them. Each week, Sunday to Saturday, makes a statement on the partner’s company page (“What we owe the partner, week by week”): once the week is over, pay it by bank transfer and press Paid with the transfer’s reference. The partner sees the same weeks in the Partner app. In a country of the European Union, a partner pays its shops, hubs and drivers to their own bank accounts, which each sets in its Settings (an IBAN and the name on it; a change pauses its payouts for a day), from the partner’s own Revolut Business account. Its key is made by the partner in Revolut (under API, without request signing) and entered on the partner’s company page by one of us, by name: tried first, then kept sealed and never shown again. A test key pays test money at once. A live key pays real money only once a second member of staff switches it on, and a new key needs switching on again. Until then the hands are paid on test money. A payout waiting for a bank account says so on the partner’s page. A load a person paid upfront in euros pays its carrier through Mollie, once Mollie has switched on delayed routing for our account and the server setting is on: when the carrier’s pay is released, 24 hours after delivery, it goes from the person’s payment straight into the carrier’s own Mollie account, if the carrier connected that account before the person paid. If Mollie refuses, the carrier is paid by hand as before. Money going back to the person goes back to the account they paid from, as a Mollie refund. Saving a bank account in Settings asks again for the PIN (in the Driver and Fleet apps) or the password (in the Shop and Hub apps); a change is told in the bell and by email, and the bell opens Settings on it. On the Driver app’s board, a load paid upfront in euros says, where it matters, to connect Mollie before naming a price, with a button to Settings: Mollie routes only to an account connected before the person pays. A fleet driver is told that the office connects it. In a country of the European Union, a sender pays at a partner’s counter from a QR code on the Shop app’s screen, on a Mollie page, into the partner’s own Mollie account; no phone number is asked. The partner connects that account itself, in the Partner app under Money, by signing in to Mollie: we never hold a key. Until it is connected, and while Mollie still checks the account, its counters take test money by phone as before. The partner’s company page says which Mollie organization it is connected to, by whom and when. A parcel voided after it was paid goes back to the card it was paid from. The account must be the partner’s own company’s: Mollie gives its registration number, and where that is another one than the partner’s record has, the account is not used and both the Partner app and the partner’s page say so. Each time it is connected, the partner’s page shows a check to look at, urgent where it is another company’s; where the partner’s record has no registration number, compare Mollie’s with the contract, and add it to the record. Every member of the partner is emailed when the account is connected or disconnected. A try of the account by our staff, on test money, shows a code to scan instead of asking a phone. A live Mollie account takes real money only once the partner’s company registration number is on its company record: add it there. The Partner app has its own bell, the company’s inbox, read by its people: it says when the counters’ Mollie account is connected or disconnected, when a week’s statement stands and when it is paid, and when payouts wait because the partner’s account is short; each notice opens Money."
    ]
  },
  // 2026-11-22 — opening a route across a border, step by step (the owner: "there are no extensive help pages for staff and step by step
  // instructions on how to legally facilitate cross border routes"; the Netherlands–Bulgaria plan, part 1).
  {
    id: "border-route-road",
    apps: [
      "console"
    ],
    title: "A route across a border, 2: the road",
    summary: "The places at both ends, the fleet that drives between them, its line, the rule for its vehicles in the other country, what may not go, and the price.",
    steps: [
      "Zones: both ends have zones. Where a country has none, import its areas and publish them. A company still in draft places its pins on the map only once it is switched on.",
      "Joining the network: approve the shops that hand parcels out at the receiving end, and the hubs on both sides.",
      "Papers: check the fleet’s papers for the line: its EU community licence for carrying goods between member states, its insurance, and its drivers’ papers.",
      "Corridors: publish the fleet’s line between the two zones.",
      "Borders: record a rule each way, with Vehicles from and Entering, the permits the fleet carries, and whether it may carry loads inside the country it enters. Between two EU countries, leave the crossings empty: there is no border post.",
      "What may not go: between two EU countries nobody makes a list of contents, so the sender says what the goods do not hold: a tick that they hold no alcohol, tobacco, medicines or weapons. A store ticks it in the Store app, and its system sends the same; a business ticks it on a load in the Business app; a person in the Send app, and a shop at its counter, tick it when a load is to another EU country. Without it, nothing is sent. Goods marked as medicines are refused whatever is said.",
      "Prices: check the price a shop quotes for the two places."
    ],
    notes: [
      "Between two EU countries the network asks for no customs declaration and no commercial invoice, plans no wait at a border, and holds nothing for customs. A driver is not asked to say they reached a border post. Outside the EU a crossing is papered as before.",
      "Loads inside a country after a load into it: between two EU countries, choose “counted the EU way” on the rule. The network then lets a vehicle carry up to three loads inside the country within seven days of unloading a load into it, then none for four days after its last one. The last of the three must also be delivered within the seven days, which the driver plans.",
      "Dangerous goods follow the road rules for dangerous goods between EU countries, as they do inside one.",
      "Places inside an EU country that are outside its tax area, such as the Canary Islands or Åland, look like the rest of their country to the network. Open no route to them.",
      "A price card of its own for a pair of countries is not built yet."
    ]
  },
  // 2026-11-22 — opening a route across a border, step by step (the owner: "there are no extensive help pages for staff and step by step
  // instructions on how to legally facilitate cross border routes"; the Netherlands–Bulgaria plan, part 1).
  {
    id: "border-route-switch-on",
    apps: [
      "console"
    ],
    title: "A route across a border, 3: switch on, and watch",
    summary: "One test parcel first. Then two people switch the route on, and the first week is watched.",
    steps: [
      "Test: put both countries on Testers only, with your own numbers on their test lists. Send one parcel on test money, from booking to collection, and read its whole journey on Find a parcel.",
      "Parcels abroad, to a country outside the EU: one member of staff proposes the route, another approves it, once its arrival airport is open with its customs warehouse.",
      "Parcels abroad, between two EU countries: the route goes by road, with no airport, customs warehouse or clearing. Name the fleet whose drivers alone carry it across, its central hub in the arrival country, and its prices per size; then one member of staff proposes it and another approves it.",
      "Watch the first week on Parcels abroad and on Cases. A driver held by police or customs, or goods standing still, shows on Cases."
    ],
    notes: [
      "Once a road route is on, parcels to the other country are booked only on it, at its price per size, which the sender pays the whole way: in the Send app, in the Business app, at a shop’s counter (in cash) and by stores. Each asks the sender’s word on what the parcel does not hold. With no route on, every one of them refuses, by name.",
      "On a road route, each parcel goes in a bag from its first shop to the route’s central hub, and on from there inside the arrival country. Those bags are offered only to the drivers of the route’s fleet. In the Driver app they see every bag waiting for the route across the sending country, the way to each, and how full their vehicle would be, and take the ones that fit in one tap. They hand them in at the central hub as any bag is handed in.",
      "One member of staff switches a route off. Parcels already on the way finish their journey."
    ]
  },
  {
    id: "staff-older-parcels",
    apps: [
      "console"
    ],
    title: "Parcels finished more than 60 days ago",
    summary: "A parcel delivered or cancelled more than 60 days ago is kept in the archive. Nothing is deleted: it opens by its code, its tracking link works, and a person still sees it in their own list. A shop’s and a store’s list show the recent ones first.",
    steps: [
      "To open an older parcel: type or scan its code, as for any parcel. It opens with every step and photograph.",
      "If a shop or a store cannot find an older parcel in its list: under the list, a line says how many were finished more than 60 days ago. Tapping “Show them too” adds them, and the search then covers them as well.",
      "An export of a shop’s or a store’s parcels always holds everything, the older ones included."
    ],
    notes: [
      "A parcel that was ever lost, damaged, held or in dispute, and one not paid, is never archived, whatever its age.",
      "A parcel somebody changes again — a report on it, a return — is back among the recent ones from that moment.",
      "A load delivered or withdrawn more than 60 days ago is archived the same way (see “Lists: search, pages and older records”)."
    ]
  },
  {
    id: "staff-lists-search-pages",
    apps: [
      "console"
    ],
    title: "Lists: search, pages and older records",
    summary: "Every list of records, in every app and in this console, reads the same way. A list longer than a handful has a search box above it; a list longer than one page shows 20 rows with arrows under it to go on. Loads delivered or withdrawn more than 60 days ago, and notifications read more than 60 days ago, are kept in the archive like parcels: nothing is deleted.",
    steps: [
      "To find a row: type any words the row shows — a code, a name, a plate, a place, a state. Several words narrow it: every word must be in the row, in any order.",
      "To go on: the arrows under the list. The line between them says which rows are shown and how many there are, for example “21–40 of 143”.",
      "If a business, a shop or a person cannot find an older load: under their list of loads a line says how many were finished more than 60 days ago. Tapping “Show them too” adds them.",
      "To open an older load here: type its code (FRT-…) as for any load. It opens with every step.",
      "If somebody cannot find an old notification: the bell opens on the newest 50. “Show older notifications” under the list brings the next ones, and the search box searches all of them, the archived ones too."
    ],
    notes: [
      "A search box appears from six rows, the arrows from twenty-one: a short list reads as it always did.",
      "The hubs under Network are read the same way, twenty at a time; each hub’s card shows the bags being filled there and how many stand free.",
      "If a list says it could not be read just now, press “Try again”. It never means the list is empty.",
      "Above the hubs under Network, “State” shows the hubs that are working, down or full. A hub that is down and full is shown as down.",
      "Above the shops under Network, “State” shows the shops in one state only: offline, low float, locked and so on. Choose “Every state” to see all again. Tapping a pin on the map shows that shop whatever its state.",
      "The shops under Network are read from the server twenty at a time, and searched there by name, zone or location number. Tapping a pin on the map searches the list for that shop, so its row is shown whichever page it was on.",
      "The approval queues (shops, drivers, riders’ IDs, hubs) are searched and paged too. A reason or a date you have started typing in a row stays in it while you search or turn the page; leaving the screen forgets it, as before.",
      "If you work in one country, a page and its count are of your country’s rows only.",
      "The search looks at the list as it was loaded. A list that says it shows only the recent ones is searched in full after “Show them too”.",
      "A load with a problem ever reported on it, a refusal, a hold, pay held or taken back, a billing that failed, or a payment said not to have come is never archived, whatever its age. A notification nobody has read is never archived.",
      "A list where every row must be acted on now — what a driver must scan at this stop, the parcels to put away from a bag — is shown whole, without pages.",
      "For a company’s own system: any list of the API may be asked with q (words), limit and offset (a page). The answer says how many there are in all: total beside items, or the X-Total-Count header beside a bare list."
    ]
  },
  {
    id: "staff-regulations",
    apps: [
      "console"
    ],
    title: "Regulations: a country’s own rule, enforced, warn only or on hold",
    summary: "Some rules are one country’s law: Bulgaria’s UTN number, Romania’s UIT code and its watch on vehicle positions, Kenya’s eTIMS invoices. Under Setup, Regulations shows each with the state it is in. When a regulator changes a rule, an administrator of that country can set it aside at once, so loads are not refused for a rule that no longer reads as we built it.",
    steps: [
      "Open Setup, then Regulations. You see the rules of the countries you work in.",
      "To stop a rule being asked: press “Put on hold”. To keep asking but refuse nothing: press “Set to warn only”.",
      "Write why in a sentence, say where the change of the law can be read (a link, or the gazette and its number), and choose a review day at most 30 days on. Press the button again to set it.",
      "It counts at once. Every administrator who works in that country gets an email.",
      "Ask a second administrator to open the rule and press “Confirm” within 3 days. Without it the rule is enforced again by itself.",
      "When the law is clear again: press “Enforce again” and write why. One administrator is enough.",
      "When the law changes a number, such as how many days a code lasts: press “Change” beside the number, give the new number, why, and the source."
    ],
    notes: [
      "Enforced: asked, and refused without it. Warn only: asked, and nothing is refused for it. On hold: not asked.",
      "A load accepted while a rule was on hold or warn only keeps a mark, and its consignment note says so. Nobody later reads a missing code as a mistake.",
      "On its review day a rule still stands as set; the day after, it is enforced again unless somebody set it again.",
      "You cannot confirm what you set aside yourself.",
      "eTIMS on hold: invoices are still made and numbered, and wait. They go to the Kenya Revenue Authority in order when the rule is enforced again.",
      "The Romania watch on hold: no vehicle is watched and nobody is told of a silence.",
      "A rule marked “cannot be set aside” is changed in a release, never held: a tax rate, and which driving licence covers a van with a trailer.",
      "Three days before a review day every administrator of the country gets an email. Set the rule aside again before that day if the law is still not as we built it.",
      "Romania’s two thresholds, 500 kg and RON 10,000, are numbers of its UIT rule. Changed here, the forms, the driver’s card, the vehicle’s list and the consignment note all say the new figure.",
      "Also on this screen: the border manifest at Moyale (Kenya’s rule for loads to Ethiopia, Ethiopia’s for loads to Kenya), Kenya’s stamp on a scale, and a trailer’s registration card in Kenya and the Netherlands.",
      "Warn only, on a sender’s form: the code is still asked, with the line “Not refused for now”, and the load goes through without it.",
      "While any rule of your countries is not enforced, the overview says so in a line at the top, with each rule’s name and state. Every member of staff sees it; only administration can open Regulations from it.",
      "Kenya’s KRA PIN of a buyer is on this screen too. Warn only keeps a number of another shape, for the day the tax office changes it. On hold, it is not asked and invoices carry none; the numbers already given are kept and come back when the rule is enforced again.",
      "Rules that hold in every country, such as dangerous goods, prohibited goods and EU cabotage, are not national and are not on this screen.",
      "A hold is a bridge, not the fix. Tell the people who build the system what changed, so the rule itself is brought up to date.",
      "Every change is listed under the rule with who made it, when and why."
    ]
  }
];

export const STAFF_LINES: Record<string, { steps?: string[]; notes?: string[] }> = {
  "new-partner-limit": {
    steps: [
      "Operator console: Joining the network, Riders’ ID photos."
    ]
  },
  "parcel-problem": {
    steps: [
      "Operator console, Damage claims, lists every report made, and staff can download one; they decide nothing there."
    ]
  },
  "risk-register": {
    steps: [
      "Operator console: Waiting on you, “Risk register”. What incidents proposed comes first — tampering found at a hub proposes a raise for pilferage there, and for the corridor of whoever carried it. Raise it, or keep it as it is with a reason."
    ]
  },
  "security-declaration": {
    steps: [
      "Operator console: Papers, “Security declarations” — who has none in force, then who is due within the month. Staff read it; nobody signs for anybody else."
    ]
  },
  "fleet-code": {
    notes: [
      "Network staff can issue a new code from the operator console: Overview, then The fleets, then New code."
    ]
  },
  "business-check": {
    steps: [
      "Operator console, Businesses: open the business, open each paper and verify it, then approve. A second, different member of staff gives the second approval."
    ]
  },
  "held-on-the-road": {
    steps: [
      "Operator console, Cases: “Held by police or customs”, critical. Call the driver. It clears itself when they say they were let go.",
      "Operator console, signed in for a country’s company: Settings, “How to reach you”, Operations desk. Its number is shown to every driver held in your country, and is never published."
    ]
  },
  "papers-that-expire": {
    steps: [
      "Operator console, Papers: couriers without a fleet are a list of people. A card somebody sent comes first; open it and the photo is shown at a readable size beside the date field. Record the date you read — a date that differs from theirs is pointed out before it is saved — or refuse the card with a reason the courier is shown. The same sheet gives their name and phone from the identity vault, one recorded look at a time. Vehicles no fleet owns are recorded here too, and the screen runs the six-hourly check by hand and shows when it last ran."
    ]
  }
};

/** The console's help: every article it shows, the staff's lines back in their place, then the staff's own. */
export function consoleArticles(): GuideArticle[] {
  const shared = articles().filter((a) => a.apps.includes('console')).map((a) => {
    const more = STAFF_LINES[a.id];
    if (!more) return a;
    return { ...a, ...(more.steps ? { steps: [...(a.steps ?? []), ...more.steps] } : {}), ...(more.notes ? { notes: [...(a.notes ?? []), ...more.notes] } : {}) };
  });
  return [...shared, ...STAFF_ARTICLES];
}
