import type { Translate } from '../i18n';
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
  // 2026-12-30 — whoever sells in a chat with an order link (seller.service.ts, sale.service.ts; QueuesScreen.tsx, SaleCasePanel.tsx).
  {
    id: "chat-sellers",
    apps: [
      "console"
    ],
    title: "Sellers in a chat: their ID photo, their account, and the switch for a country",
    summary: "Somebody who sells on Telegram, TikTok or Instagram makes an order link in the Store app. Their links take no orders until one of us has looked at a photo of their ID.",
    steps: [
      "Open Joining the network. Under “Sellers in a chat: their ID and their account” stands each seller who waits. Open the photo and go through “What to look at”.",
      "Is it right? Press “It is their ID”. Can it not be read, has it expired, or is it not theirs? Press “Ask for another photo” and write why: the seller reads your words.",
      "Look at the name as well. With your yes they get a page of their own, with the name you see under “What to look at”, and that name stays for good. Is it the name of a shop or a brand that is not theirs? Press “Ask for another photo”, and write that they choose another name: they can change it when they send the photo.",
      "Look before you answer: yes or no, the photo is deleted at once.",
      "A line can also say that buyers pay a seller on the account of somebody we stopped. It can be the same person under another name, or two people who share one account, so read why we stopped the first one. Nothing wrong? Press “They may go on”. The same person again? Press “Stop their order links” and write why. Nothing is stopped by itself.",
      "Does somebody cheat their buyers? Open Stores, choose the seller, and press “Stop their order links”. Write why: the seller reads it. What is ordered already goes on, and “Let them sell again” undoes it.",
      "To turn selling in a chat off in a country, or to set the most one order may cost there: open Where we operate, choose the country, and find “Selling in a chat with an order link” in its tick list. A second member of staff confirms it."
    ],
    notes: [
      "In the Netherlands the citizen service number (BSN) must be covered. Can you read it? Ask for another photo, and write nothing of the number down.",
      "As long as a country has not said otherwise it is on, and one order may cost about 200 US dollars in the country’s own money.",
      "A new seller has at most 5 open orders at the same time. After 3 that went well, that limit ends.",
      "You never see the account a seller is paid on. It is kept locked, and of a stopped seller’s account only a coded fingerprint stays, for two years: enough to recognise it, not to read it."
    ]
  },
  // 2026-12-31 — what a seller shows on our own page, what somebody told us of, and a buyer who does not come (ThingsPanel.tsx, SoldInChatPanel.tsx).
  {
    id: "chat-things",
    apps: [
      "console"
    ],
    title: "Things sold in a chat: the photo check, what people tell us, and a buyer who cannot order",
    summary: "Until three sales of a seller went well, one of us looks at each photo and name before it stands on seebuyget.com/store. Anybody can tell us that something for sale is not right. And a buyer who does not come for two parcels is held back for 90 days.",
    steps: [
      "Open Joining the network. “What sellers show on our own page” has each thing that waits. What somebody told us of stands there too, with what they saw.",
      "Look at the photo, and go through “What to look at”. Is it all right? Press “It may stand on our page”, or “Nothing is wrong with it” where somebody told us of it.",
      "Is only the photo bad, for example dark? Press “Not on our page” and write why. The seller goes on selling it with their own link.",
      "May it not be sold, is it a copy of a brand, or is the photo indecent? Press “Take it down” and write why. Its link takes no orders from then on, and nobody sees the photo any more but a buyer who has ordered.",
      "To take down a thing that does not wait, or to put one back: open Stores and choose the seller. Under “What they sell” each thing has “Take it down” or “Put it back”.",
      "Does a buyer write to us that they cannot order, and that it was not their fault? Open Find a parcel and look up the one they name. Under it stands “Sold in a chat”, with until when they cannot order. Press “Let this buyer order again”: they start from nothing.",
      "To turn the limit for buyers off in a country: open Where we operate, choose the country, and find “Selling in a chat with an order link” in its tick list. Untick “Hold back buyers who do not come”. A second member of staff confirms it."
    ],
    notes: [
      "The seller reads your reason word for word. Say what is wrong and what would help, and never who told us.",
      "Whoever told us and left an email address hears from us by itself what you decided. Then the address is deleted.",
      "Told of a thing that nobody looked at yet, we take it off our own page at once, until one of us has looked. The seller’s own link goes on meanwhile.",
      "Was something of a seller taken down in the last 90 days? Then their photos wait for one of us again, also after three good sales.",
      "What counts for a buyer: nobody came before the free days at the shop were over, or they said from home that they do not want it while it stood there. Coming, looking and leaving it there does not count."
    ]
  },
  {
    id: "chat-sale-not-answered",
    apps: [
      "console"
    ],
    title: "A buyer says they paid, and the seller does not answer",
    summary: "With an order link the buyer pays the seller directly, at the counter. When the seller has not said within 30 minutes that the money is there, a case opens for us. Somebody is waiting at a shop, so take it first.",
    steps: [
      "Open the case. “The order and the payment” says what was ordered, for how much, and what the buyer and the seller each say.",
      "Speak with both. Ask the buyer to show the payment in their own payment app, with its number. Ask the seller to look in their own account.",
      "The money is there: press “The money is there: hand it over”. The shop may hand the parcel over at once, and you cannot take that back.",
      "The money is not there: press “The money did not arrive”. The parcel stays at the shop, and the buyer can still pay.",
      "Write what you found and how you know it. The seller and the buyer both read it, so write no phone number and no account number."
    ],
    notes: [
      "We never pay for goods and never give money for goods back: it went from the buyer to the seller. A buyer who wants it back asks the seller.",
      "A picture that somebody sends you proves little. The payment in the payment app itself, with its number, says more.",
      "Under the order stands the seller: since when they sell and how many orders went well. If they cheat, you can stop their order links there."
    ]
  },
  // 2026-12-31 — the first hour of a leak, as staff meet it (05_engineering/data-leak-plan.md has the whole of it).
  {
    id: "data-leaked",
    apps: [
      "console"
    ],
    title: "You think our data has leaked: what you do first",
    summary: "Somebody else used a sign-in, a file or a link with people’s data went to the wrong person, or a phone or computer with an open sign-in is gone. Tell it at once: in most countries we have 72 hours to tell the authority, and they start when one of us knows.",
    steps: [
      "Call the owner, day or night. Do not wait until you are sure.",
      "Write down what you saw, when, and who told you. Delete nothing, also not what looks wrong.",
      "Is it a colleague’s sign-in? Open Network staff, and press “Take away” at their name: their open sessions end at once. They get a new account later.",
      "Is it somebody of a shop, a fleet or another partner? Ask them to change their PIN or password under Settings: it signs them out everywhere, on the lost phone too.",
      "Look under “What staff opened”: which records were opened with that sign-in, and when. Give that list to the owner.",
      "The owner decides who is told, and when. Somebody asks you? Say that we are looking into it, and that they hear from us."
    ],
    notes: [
      "Tell it as well when you made the mistake yourself. A mistake told at once is easy to put right; one told late is what costs us.",
      "Where somebody is paid, numbers of passports and driving licences, ID photos and the papers of a company are kept locked. Parcels, messages and photos of parcels are not.",
      "Never write to anybody that their data is safe as long as we do not know it."
    ]
  },
  // 2026-12-28 — clearing work traders put out for clearing agents to offer on.
  {
    id: "clearing-work-put-out",
    apps: [
      "console"
    ],
    title: "Clearing work put out: where a clearing agent is missing",
    summary: "A trader can ask the clearing agents for an offer on an import, an export or a road load. You read every request on Businesses, and find an agent where none works yet. The trader chooses, never you.",
    steps: [
      "Open Businesses. Under “Clearing work put out” stands each request: whose it is, the goods, the place, how many agents were told and what they offered. Those still open come first.",
      "“No agent there” means nobody was told, because no clearing agent who may take the work is at that place or elsewhere in that country, and nobody has offered since. It is also in your bell until an agent offers or the trader takes it off.",
      "Look for a clearing agent who works there and ask them to sign up in the Business app as a business that clears. Once their papers are checked, they agree to the code of conduct, hold a licence where the country asks for one, and name the place under “What you clear”, they find the work on their Clearing desk.",
      "A trader who asks why nobody offered: tell them how many agents were told. They can change nothing on a request that is out; they take it off and ask again, for example with another place."
    ],
    notes: [
      "Name no agent to a trader as the better one, and tell no agent what another offered: SeeBuyGet ranks nobody. The public list is in alphabetical order.",
      "The places are the same on every map: ports, airports, border posts and inland customs stations. A place that is not on the map is typed in words, and agents who work in that country are told of it all the same."
    ]
  },
  {
    id: "staff-roles",
    apps: [
      "console"
    ],
    title: "Staff roles: what each member of staff can open",
    summary: "Every member of staff holds one or more of four working roles, and the console shows each person only the screens of theirs: support for parcels, loads and cases; vetting for joining and papers; money for payouts and books; administration for staff and settings. A fifth role, Languages, is a proofreader’s: it opens the Languages screen for their country and nothing else.",
    steps: [
      "To see who holds what: Staff tools, then Network staff. The Roles column lists what each person holds. Only staff who hold administration see this page. The same list is also at the foot of At a glance.",
      "For a new account, press “Add a person”: the steps ask what the colleague will do, and show the pages each role opens. A second member of staff approves the account and its roles together.",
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
      "To see who works where: Staff tools, then Network staff. The Countries column lists each person’s countries, or Every country.",
      "A new colleague is asked for in named countries, in the step “Where they work”. Only countries you work in yourself are offered, and Every country only to somebody who works in every country. A second member of staff approves the account with its countries.",
      "To change somebody’s countries: press Change countries beside them, add or take away countries, and press Ask for this change. Nothing changes until a second member of staff approves it; the person is then signed out, and signs in again to work in the new countries.",
      "Working in more than one country? Country, beside your name, narrows your lists to one of them, and the money too: At a glance and The network’s ledger then say that country’s money alone. With several countries in view, each one’s money is on a line with its name. A record of another of your countries still opens. The choice is kept on this computer until you sign out."
    ],
    notes: [
      "A change that only takes countries away from somebody they may approve themselves: fewer countries is never a way in. A change that adds a country is always somebody else’s to approve.",
      "A load across a border belongs to both its countries, and staff of either see it.",
      "At a glance, the map of shops, the lanes and the ledger are worked out over your own countries only. Money is never added up across countries.",
      "Other figures across every country, settings that bind every country, and screens not yet split by country open only for somebody who works in every country.",
      "What staff opened is noted with the country of what was opened.",
      "An account from before countries works in every country, as one from before roles holds all four. The first account the setup key makes works in every country."
    ]
  },
  {
    id: "console-open-company",
    apps: [
      "console"
    ],
    title: "Open a company: its own pages",
    summary: "Everything about one company is together. Open it from The companies and the sidebar becomes that company’s pages, starting with what waits on somebody there.",
    steps: [
      "Open The companies, under Setup. Each company’s card has one button that opens it, the mother company’s and a local partner’s too: press it.",
      "The sidebar is now that company’s: The companies at the top to go back, the company’s name, and its pages under it. On a phone the first place in the bar at the bottom goes back, and the company’s name stands over each page.",
      "What is happening comes first. Under “Waiting on somebody” it lists what waits at this company: a licence or policy that ran out or runs out soon, a paper somebody reported, nobody able to sign in, books that do not balance, payouts and shops’ take-outs waiting. Each line has a button to the page it is seen to on. Below: “This company”, “Its money now” and “What changed lately”.",
      "People and sign-ins: who can sign in to the console for this company. Press “Add somebody”, type the name and email, and press “Create the login”. The new person is emailed a link to choose their own password, good for 48 hours; a first password is also shown once, to pass on in person, and it works until they have chosen their own. Until then their row says “Has not chosen a password yet”, with “Send a new link”. “Revoke” ends a sign-in, and leaves its address free for a login made again.",
      "Then Company record, Rates & tax, Rules for shops, hubs and carriers, Zones, Prices, Where hubs are needed and Money. A local partner and the mother company have fewer pages: only those that apply to them."
    ],
    notes: [
      "You see the pages of your roles: the record for administration and vetting, money for the money role, rates, rules, zones, prices and sign-ins for administration. A line under “Waiting on somebody” is shown only to somebody who can open its page.",
      "A company’s own administrator has the same pages for their own company when they sign in, without the rates and the rules, which staff keep.",
      "The network’s ledger and the closed fleets still owed belong to no single company: they are under Money and figures.",
      "A company found with Search opens the same way, on What is happening."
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
      "New here? You were emailed a link, and a colleague tells you six digits by phone or face to face. Open the link, type the digits, choose your password, read what everybody on staff promises and type your name under it. Nobody on staff was shown a password for you. Then sign in as above. (Only the very first account on a new installation is given a password; change that one straight away: your name at the top, then Settings.)",
      "Add a colleague: Network staff (under Staff tools), then “Add a person”. Six steps do it with you: see “A new colleague, step by step”.",
      "Forgot your password? On the sign-in screen, under Network staff, press “Forgot your password?”, type your address and press “Send the link”. The link comes to your own mailbox, works once and for one hour, and you choose a new password with it. You are signed out everywhere, and the code from your authenticator app is still asked for.",
      "A company’s own sign-ins are not on that page. They are kept with the company: The companies (under Setup), open the company, then People and sign-ins, and press “Add somebody”. A staff email and password do not work at the company sign-in, and a company’s do not work at the staff one.",
      "Somebody leaving: Take away. Their open sessions end at once; their decisions keep their name. An account they asked for that nobody approved yet is dropped with it."
    ],
    notes: [
      "Lost your phone? The emailed link does not help there: it changes the password only. Two other members of staff reset your two-step sign-in: Network staff (under Staff tools), then Reset two-step. One asks, a second approves; you are signed out and set it up again at your next sign-in.",
      "The console may only open from the networks SeeBuyGet staff work on.",
      "The console in another language: your name at the top, then Settings, then Language. It changes at once and is remembered on this computer; the server answers in it too. This help stays in English.",
      "Larger text: your name at the top, then Settings, then Text size, then Larger. Every size in the console goes up at once; it is remembered on this computer.",
      "Five wrong passwords lock your sign-in for 15 minutes, and for longer each time it happens again: an hour, six hours, then a day. While it is locked nobody gets in, not even with the right password. You get an email saying so. “Forgot your password?” opens it at once: a password chosen with the link ends the lock. A new password you choose cannot be one that is easy to guess: a common word with a number on the end, your own name or email address, only digits, or a run like 12345678.",
      "Why a new sign-in takes two of you: if one sign-in could make another alone, whoever held it could become a second person and approve their own decisions. Approve an account only if you know the person and the address is theirs. Everybody else on staff gets an email when one is asked for. If the colleague named in it did not ask, give it back and take their sign-in away. A request waits 7 days; you can take back your own, and give somebody else’s back with a reason they are told.",
      "If nobody else on staff can approve what you ask for, the setup key does. That is so when you are the only one who can sign in, and when nobody else holds administration in the same countries as you. Whoever holds the key signs in with it and finds your request under Network staff. Give the new colleague administration in your countries, and the two of you need the key no more.",
      "What everybody on staff promises stands in Settings too. Whoever was on staff before it was asked types their name under it there. Network staff shows under each name when it was signed."
    ]
  },
  // 2027-01-01 — a new colleague, step by step (apps/tower/screens/StaffSteps.tsx; the owner: "after that continue with new staff member").
  {
    id: "new-colleague",
    apps: [
      "console"
    ],
    title: "A new colleague, step by step",
    summary: "From the day you ask until their first lesson: who it is, what they will do, where, a second person who checks it, how they come in, and what they learn first. Only staff who hold administration see it.",
    steps: [
      "Open Network staff, under Staff tools, and press “Add a person”.",
      "Under “Who it is”, type their full name and their own email address, and write who they are and how you know them. “Look at this once more” says what may be wrong: an address one letter beside a known one, a mailbox several people read, somebody who has a sign-in already. Put it right, or tick that it is right as it is.",
      "Under “What they will do”, choose only what they need now. Under your choice stand the pages they will have in their menu.",
      "Under “Where they work”, choose the countries they really work in.",
      "Under “A second person”, read who can approve it and what happens, and press “Ask for the account”. Nothing is made yet, and the new colleague hears nothing.",
      "The second person opens it from their notice. They ask about the person by phone or face to face, read the address letter by letter, tick both, and press “Approve”. Or “Give it back”, with what has to be different.",
      "Under “They come in” stand six digits. Tell them to your colleague by phone or face to face, never in an email. The email carries the link, and the link opens nothing without the digits.",
      "Your colleague opens the link, types the digits, chooses a password, reads what everybody on staff promises and types their name under it. At their first sign-in they set up an authenticator app.",
      "Under “What they learn first” you see which lessons they still have to pass. Where a lesson for vetting or for money is released, its pages stay closed until it is passed. Say so on the first day."
    ],
    notes: [
      "Why six digits: with one wrong letter in the address, the link goes to a stranger. Without the digits it makes nobody a member of staff. After five wrong tries the link closes; call your colleague, check the address, and press “Send a new link”. It comes with new digits.",
      "The link works once, for 48 hours, and only the newest one works. In the list under Network staff, “See where it stands” opens somebody who has not come in yet.",
      "The address was wrong after all? Press “The address is wrong”: the sign-in nobody used is taken away, and you ask again with everything else filled in.",
      "Whoever asked has a notice when it is approved, when it is given back, and when nobody decided within 7 days. Given back, “Go on” in the list opens it with everything still filled in.",
      "What you type is kept while the console is open, and nowhere else: nobody’s name or address is left behind on a computer.",
      "Roles and countries are changed later in the list, with “Change roles” and “Change countries”. Two people again."
    ]
  },
  // 2026-12-24 — the console's standard look (the owner: "Am getting a bit lost on the console pages … we should follow ISO
  // standards"): what a mark, a bar and a date mean, said once.
  {
    id: "console-reading",
    apps: [
      "console"
    ],
    title: "Reading the console: marks, the chosen row, dates and times",
    summary: "The console is set in one typeface and four sizes. A colour means one thing, and every state also carries a shape and a word, so nobody has to tell colours apart. A date is always year, month, day and a time 24 hours, on your own clock.",
    steps: [
      "A tag says how pressing something is by the mark before its word, not by its colour alone. A square: act now. A triangle: a warning. A round dot: information. A tick: done, or in order. A tag with no mark is only a label.",
      "What you chose has a dark bar at its start and heavier words: the row you opened, the screen you are on in the menu, a choice that is on. The colour of a warning is never used for it.",
      "A list of records is a table on every screen: each fact has a column of its own, and the headings say what each column holds. Press a row’s name, or anywhere on the row, to open it; the row you opened is marked with the bar. A record you open is drawn under its list with its name over it, and “Close” at the end of that line puts it away. Its fields stand under the same words as the columns.",
      "A form for one row, such as a reason to give or a driver to choose, opens right under that row, and the buttons of a row stand in its last column, under “Action”.",
      "A date is written year, month, day, and a time in 24 hours: 2026-12-24 22:37. Never seconds. Every time is on the clock of the computer you read it on; a colleague in another country reads the same moment on theirs.",
      "A refusal starts with the square, a note with the round dot. Read the words: they say what to do next."
    ],
    notes: [
      "A day with no time, such as a closing day or the day on a paper, is that day wherever it is read. A day of the week is written as a word before it.",
      "On a phone or in a narrow window a table is stacked: each row is a block, and each value stands under its heading.",
      "A list you choose from, such as the countries or what the search found, is not a table: pick one and it is taken.",
      "Nothing you read is smaller than 14 pixels. For larger text: your name at the top, then Settings, then Text size, then Larger.",
      "Light or dark: your name at the top, then Settings, then Light or dark. “As this computer is set” follows your computer, also when it turns dark in the evening; “Light” and “Dark” hold the console to one. In the dark every word and mark is measured to read as well as by day, and a state still has its shape and its word. A street map and a lesson’s picture of a phone screen stay light, and what you print stays as on paper. Kept on this computer.",
      "A code somebody reads out or types over is set in a face that tells a zero from the letter O.",
      "The apps and the website keep the SeeBuyGet look. The console does not, because no customer sees it: it follows the international standards for screens people read lists and alarms on all day."
    ]
  },
  // 2026-12-05 — notices when the console is closed (the owner: "We need notification of staff when they do not have their
  // console open. One way to do it is to install it on desktop and send push notices").
  {
    id: "console-notices",
    apps: [
      "console"
    ],
    title: "Notices: what waits on you, the console open or closed",
    summary: "What waits on you is told on your computer even when the console is closed, and in the bell at the top of the console. Only what your roles and countries reach, and never something you did the first part of. A notice says how many and on which screen: never a name, a number or a place.",
    steps: [
      "Install the console on your computer, so its notices come under its own name and it opens in a window of its own: your name at the top, then Settings, then “Install the console on this computer”. Where there is no such button: in Chrome or Edge, the install button at the end of the address bar; in Safari on a Mac, File → Add to Dock.",
      "Under “Notices when the console is closed”, press “Turn on for this computer”, and allow notifications when the browser asks. Then press “Send a test”: a notice arrives on this computer.",
      "Click a notice to open the console on the screen it names. In the bell, press “Open” beside it.",
      "Not working for a while? Tick “Off duty”. Never at night? Give both times under “Quiet hours” and press “Save quiet hours”. Both go by your clock: the clock of the computer you turned notices on for. “Use this computer’s clock” puts it right when it is not.",
      "Leaving a computer others use: sign out. That takes this computer off your notices. Closing the console does not: its notices keep coming."
    ],
    notes: [
      "At once, even with the console open: a critical case nobody has taken, a case of high priority nobody took in 4 hours, somebody who wrote to us about their safety, a driver who says the badge photo counters showed is not them, and a decision waiting for a second member of staff, a renewed card’s number read once among them. One notice of each, its count kept up to date in place.",
      "A new version of the Terms, the data page or cookies, waiting for a second member of staff, is told at once to the staff who hold administration and work in every country, the people who may publish it. Never to the person who wrote it. The notice opens that text at what waits. Once it is published, announced, given back or taken back, nobody is told of it again, and the one who wrote it is told what became of it.",
      "Anything else at most once an hour, and only while no console of yours is open. And once a day, from 8 in the morning on your clock until noon, what still waits from before: not while you are off duty, in your quiet hours or with the console open.",
      "Something urgent that nobody it is for has opened 30 minutes after it was told goes to everybody it is for who is on duty, or to everybody it is for when nobody is, and by email too, quiet hours or not. Opened means its screen was in front of somebody it is for.",
      "Something urgent that nobody on staff can open, because nobody holds the role or works in the country: the staff who hold administration are told, and by email, so that they can give somebody the role or the country.",
      "Taken or decided, a thing leaves its list, and nobody is told of it again. When nothing of a notice still waits, the notice is marked read.",
      "A tick list waiting for a second member of staff opens that country’s tick list under Where we operate, in one tap, when it is the only one waiting; when several countries wait, the notice opens Where we operate. For a country that is not open yet, the steps that open it come up instead, at what waits; a change of a country that waits for approval opens the same way.",
      "A country taking parcels with no rule for goods nobody collects is told to its administrators: once when it is new, then in the morning’s notice until the rule is ticked and confirmed. It opens that country’s tick list the same way.",
      "Notices come while your browser runs: Chrome and Edge keep running in the background after their windows close, unless that is turned off in their settings.",
      "The number on the installed console’s icon is the number of notices unread in your bell."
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
      "Outside a sandbox it takes no sign-in away at once. Asking with the setup key tells everybody on staff by email and waits 24 hours, and a member of staff who holds administration can stop it: Network staff (under Staff tools), then Stop it. That is the way back for somebody alone on staff who lost their phone, and it is no quiet way in for whoever finds the key."
    ]
  },
  {
    id: "console-company",
    apps: [
      "console"
    ],
    title: "Signing in for a company",
    summary: "A company’s administrators sign in with an email and a password of their own. A new one chooses it by the link in their first email, and one who forgot it asks for a link at the sign-in.",
    steps: [
      "Choose A company, then type your email and password.",
      "New here? You were emailed a link: open it and choose your password. The link works once, for 48 hours. Whoever made your login may also have handed you a first password: it works until you have chosen your own.",
      "Forgot your password? Under the form press “Forgot your password?”, type the address you sign in with and press “Send the link”. The link comes to that address and works once, for one hour. The password you have keeps working until you choose a new one.",
      "Change your password at any time: your name at the top, then Settings.",
      "You open on What is happening: what waits on somebody at your company, each line with a button to the page it is seen to on.",
      "The company’s administrators are listed on People and sign-ins, where they can be added or taken away: press “Add somebody”, type the name and email, and press “Create the login”. The new person is emailed a link to choose their own password; a first password is also shown once, to hand over in person. Until they have chosen their own, their row says “Has not chosen a password yet”: press “Send a new link” if the email did not arrive or its 48 hours passed. A login taken away leaves its address free, so it can be made again. Beneath them, staff read “Logins taken away”: the newest ten, then “Show all” for the whole list, searched by name, email or who made or took away a login, a page at a time."
    ],
    notes: [
      "Importers, clearing agents and other customers do not sign in here: they use the Business app.",
      "A licence or an insurance policy on a company’s record has an expiry date, and the day after it what the paper permits is switched off in that country: a courier licence, charging customers; a goods-in-transit policy, paying claims. The company’s own administrators are emailed 60, 30, 14, 7 and 1 days ahead, and on the day it has lapsed; from a week out the administrators of the company above it are emailed too. A company with no administrator login cannot be told: the Companies screen says so on that row.",
      "As a company’s administrator you see your own papers that are running out at the top of your Company record, with a number beside it in the menu once one has lapsed or is in its last two weeks. To renew one: get the new paper from whoever issues it, then under Licences or Insurance press “Change, with its paper”, enter the new date and attach the paper. It counts from that moment; nobody at SeeBuyGet enters anything.",
      "A link to choose a password always goes to the sign-in’s own address, and only the newest one works. Asking for one for an address that is nobody’s sign-in says the same on screen and sends nothing. SeeBuyGet staff have the same link under their own sign-in.",
      "Once a company is switched on, it keeps its own record: its administrators change it, and SeeBuyGet staff no longer do. A licence, an insurance policy, a bank account and who may sign each change one at a time, together with the paper behind it; the company’s other administrators, and those of the company above it, are emailed each such change. What a licence or policy permits cannot be changed by the company, and one that permits something cannot be taken off the record: it is renewed, or it runs out on its date. Until a company is switched on, staff enter its record and a second person verifies each paper, as before.",
      "Anybody who can read a switched-on company’s record can say one of its papers is not right: under Papers press “Report this paper”, say what is wrong and attach what shows it, such as a screenshot of the issuer’s register. Nothing changes by reporting. The paper keeps counting; the company is told what was said, never who said it, and has seven days to answer under the same paper with “Answer”. Then SeeBuyGet staff decide under Reported papers: one of them may dismiss the report with the reason; striking the paper takes two, one proposing and another approving. A strike puts back what the paper changed: a struck renewal, and the previous date counts again.",
      "Five wrong passwords lock your sign-in for 15 minutes, and for longer each time it happens again: an hour, six hours, then a day. While it is locked nobody gets in with a password, not even the right one. You get an email saying so. “Forgot your password?” opens it at once: the link comes to your address, and a password chosen with it ends the lock. A new password you choose cannot be one that is easy to guess: a common word with a number on the end, your own name or email address, only digits, or a run like 12345678."
    ]
  },
  {
    id: "console-fleet-setup",
    apps: [
      "console"
    ],
    title: "Setting up a fleet",
    summary: "A fleet signs itself up on the front page with its four papers, and one member of staff looks at them. Or network staff register it here and put its four papers on record, and a second member of staff approves them. Either way its bond is then recorded, and its people sign in with their own phone number and PIN — or with the email address and password a fleet signed itself up with.",
    steps: [
      "Checks and approvals, then Joining the network, then Fleets. Open “Register a fleet” and fill in the company, its country, its depot, its owner, its three numbers (business registration, transport operator’s licence, tax) and the phone number of its first manager. Press Register the fleet.",
      "On the fleet’s row, choose a photograph or scan of each of the four papers: the certificate of registration, the transport operator’s licence, the owner’s ID and a proof of address. Press Put on record.",
      "A different member of staff opens the same screen, looks at the four pictures and presses Approve its papers. Whoever put them on record sees no such button.",
      "When the fleet’s operating bond has been received, press Record the bond. The fleet is now active.",
      "The row now shows the fleet’s code. Give it to the fleet’s office. In the Fleet app they type it and tap “Forgot your PIN?”: a code is texted to the first manager’s phone, they add a recovery email and choose their own PIN."
    ],
    notes: [
      "The fleets that wait for you stand first in the list, the longest waiting on top. A fleet marked “Invited” stands before the others: a business invited it with a link, its name is under the fleet’s name, and their contract waits for your check. It is checked as strictly as any other fleet, only sooner. The mark goes once the fleet is active.",
      "Papers that are not right are sent back with the reason, by either of you. The row then asks for the four pictures again, and shows who sent them back and why.",
      "“Not confirmed by a code” under a fleet’s phone number: it signed up with an email address, and no code went to that number. Call it and ask for the owner named on the papers before you approve them. Whoever holds the number cannot open the fleet with it: only the email address it signed up with does.",
      "Why it takes two: one person entering a company’s papers and approving them is one person letting a carrier onto the network alone. The number beside Joining the network counts a fleet whose papers are waiting for you, and not one that is waiting for a colleague.",
      "A fleet can be registered only in a country that is switched on. Once it is active, the fleet keeps its own papers and people in the Fleet app; staff who hold vetting issue a new code under At a glance (under Overview), then The fleets, then New code.",
      "A fleet may sign itself up without its papers and send them later. It then gets an email after 3 days and a last one after 10, each naming the day; after 30 days, and never sooner than a week after the last reminder, its sign-up is removed with what was typed for it. The company’s numbers are free again, and its person can sign it up afresh. A fleet staff registered, and one whose papers are with us, are never removed this way. To stop it in a country: Where we operate, open the country, and under its tick list change “Sign-ups without papers”, with why. A second member of staff confirms it.",
      "At the end of Joining the network, “Where sign-ups stop” shows each step of the front page’s sign-up over the last 30 days: how often it came on screen, how often people went on from it, and how often they stopped there, the step that stops most people first. These are counts only (a country, a kind of account and a step) with nothing of anybody, and anybody can reach the counter, so read them to steer by and not as a record. Staff of one country see their own country’s steps. To stop the counting in a country: Where we operate, open the country, and under its tick list change “Counting where sign-ups stop”, with why. A second member of staff confirms it.",
      "To stop an active fleet from taking new work: under Checks and approvals, then Joining the network, then Fleets, on the fleet’s row press “Stop this fleet”. Six steps do it with you: see “Stopping a shop, a hub, a driver or a fleet”. From then on it takes on nothing new, and it finishes what is under way: loads aboard, runs already sold and orders already placed. Its office reads your words, the day we look again and that it can answer, at the top of its home screen; its drivers read only that it is stopped. On the row of a stopped fleet, “See the stop” opens it: there you let it work again, or keep the stop. Orders taken back from it at the stop are not offered to it again by themselves."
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
      "Its money: the float, any payment it has started that has not arrived, with the reference to confirm it by under “Money coming in” on the Money screen, and its last five entries.",
      "Its shipments: how many in all, how many on the way and how many not paid for, and its newest five by parcel number. To see where one is, look it up by that number under Find a parcel.",
      "Its systems: the address they are told at, how many messages arrived, are still owed or were given up on, and why the last ones failed, in our words. A store with no address set has no software of its own to tell, which is ordinary and not a fault. Under that, the keys it has made: in use, never used, or revoked."
    ],
    notes: [
      "Staff are shown no buyer, no collection code, no signing secret and no key. The number on file for a store is shown by its last three digits only. Nor can a staff sign-in read them anywhere else: a store’s orders, its checkouts and the messages to its systems are read by the store, signed in as itself.",
      "Nothing is changed from this screen, and a staff sign-in cannot change a store anywhere else either: its address, its keys, its dock, its orders and the payments it starts are the store’s own to make, signed in as itself in the Store app. What staff do about a store they do under their own names: a payment is confirmed under “Money coming in”, on the Money screen."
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
      "The companies, under Setup: open the company, then Rates & tax. Below the table of rates: “What a parcel costs, what each step pays, and what the road starts from”. Its boxes are what a parcel costs a shop’s float and what each step pays; under “What the road starts from.”, a vehicle’s rate per kilometre and a truck’s loading fee, where a vehicle’s owner names none; and in the Netherlands, under “Paid straight to the carrier, by Mollie.”, our fee on a payment by Mollie.",
      "Type a figure in the box of the amount you want to set, in that company’s currency. An empty box stands at the figure shown greyed in it, which is what every company starts from. Type 0 for a step the company pays nothing for.",
      "Read the line under the boxes before you save: what one parcel taken in at a counter brings in, and what sorting, shelving and handing it over pay out. When the second is more than the first it says so — “more than it brings in” — which nearly always means a figure is in the wrong box.",
      "Press Save. The change is listed under “What changed, and who changed it”, with your name and what the figure was before."
    ],
    notes: [
      "A change counts for every step done from then on. It does not re-price what has happened: a parcel that is cancelled is refunded what its shop was charged, and a parcel already past its free collection time keeps the daily holding rate it started at.",
      "The price of a parcel is also the float a shop needs to take the next one in, and a shop’s credit line is twenty parcels at that price. Change the price and both follow; there is no second figure to keep in step.",
      "Whose list counts is the company of whoever does the step. A parcel shelved in another country is paid for at that country’s figure, in that country’s money.",
      "A hub and a shop each set their own fee, and it is what senders are charged. A hub is paid its own fee for each parcel it sorts — the sorting figure here is only where a new hub starts. A shop is paid at least its own fee for each parcel it takes in or shelves, and these figures where they come to more. Staff change neither fee.",
      "A hub’s own fees are capped at a multiple of the hub figures here, set under “Hub fees” and starting at 1.5: its fee for a parcel sorted, for a bag passed on, and for each pallet, carton, roll cage and sack a store brings it, each against its own figure. A fee within it is the hub’s at once. A fee above it waits under “Waiting for approval”, each line saying what the hub charges now, what it asked and the ceiling: press “Approve”, or “Refuse” and say why. The hub is told either way, and keeps its fee as it was until then. A store’s delivery already booked keeps the fee it was booked at.",
      "The pass-on fee of every hub a parcel goes through on its way is in the price its sender pays, and is held at the figure it was sold at: the hub is paid that, whatever it charges by the time the bag passes."
    ]
  },
  // 2027-01-02 — PayoutSteps.tsx, from a company’s Money (MoneyScreen.tsx).
  {
    id: "console-payout-answer",
    apps: [
      "console"
    ],
    title: "What became of a payment we made",
    summary: "A payment we sent was paid, did not go, or came back. In three steps you say which, from the statement and never from what somebody tells you. Where the money can go out once more, a second person looks too.",
    steps: [
      "Open the company and its Money. In the row of the payment, press “Say what became of it”. For one that was paid and is back in our account, press “It came back”.",
      "Read who is paid and how much, and choose “It was paid” or “It did not go”. Press “Next”.",
      "Open the M-Pesa portal, or the statement of the account we pay from, and look for the payment there. Type “Its number on the statement” and “The amount on the statement”. The steps say whether it is the same amount.",
      "Did no money leave our account? Choose “No money left our account”, and say why.",
      "Read what happens, and press the button under it. Where two of us are needed, a colleague is asked in the bell, and looks at the statement before reading what you found."
    ],
    notes: [
      "One that did not go, or that came back, is paid again in the next run. That is why a second person always looks at those two. One that was paid needs a second person only above the amount its country sets.",
      "The second person types the last four signs of the number on the statement. They have to be the same as yours.",
      "A number closes one payment only. Typed for a second one, it is refused: it is the line of another payment.",
      "M-Pesa answers by itself what goes through M-Pesa. The button comes only where M-Pesa said nothing for a day, or could not tell.",
      "Is their number not right, or closed? Where M-Pesa pays it, they read that in their app and are asked to look at it. Elsewhere you ask them yourself before the next run.",
      "Money that came back can also stand under “Money we cannot put a name to”. The steps close it there in the same act. Was it credited to somebody already? Then that is taken back first.",
      "Did less come back than was paid? Leave it as it is, and tell whoever keeps our books.",
      "Who said it, who looked and when is kept with the payment."
    ]
  },
  // 2027-01-02 — CodeSteps.tsx, from “Find a parcel” (SupportScreen.tsx).
  {
    id: "console-new-code",
    apps: [
      "console"
    ],
    title: "A new code to collect a parcel",
    summary: "Somebody stands at the counter and the code does not work, or is lost. In three steps a new one goes to whoever it belongs to. On the phone you give it only after you called the number on the parcel yourself.",
    steps: [
      "Open “Find a parcel”, type the number of the parcel, and press “Look it up”. Then press “Give a new code”.",
      "Who reads it: the steps say who sees the new code by themselves, such as whoever it is for, in the app. Can one of them open it? Choose “Yes, one of them can”. Then nobody is called, and you never see the code.",
      "Can nobody open it? Choose “No, none of them can”, and press “Next”. Press “Call whoever it is for” and then “Call now”, and say the words that stand under “Say this”. Do this also when somebody is on the line already: anybody who saw the label can call us.",
      "Say what came of the call. Do they know of it? Then what we hold opens: hold their answer against it, and press “It is the same” or “It is something else”.",
      "Press “Show me the new code”, and read it out twice. It shows once. Then press “I have read it out”."
    ],
    notes: [
      "The old code stops working at once, and does not come back. A new one can always be given.",
      "Five wrong codes at the counter close a code. Whoever it is for is told in the bell, and takes a new one with one press in the app or on the page of their order. So often you only need to say where it is.",
      "Never give the code to the shop. It hands over the parcel, and the code is how we know that it went to the right person.",
      "Do not say where the parcel comes from, who sent it or what is in it. Whoever it belongs to can tell you.",
      "A wrong answer, or somebody who knows of no parcel: no code is given from that call. Where a person sent it, you can call them instead. They pass the code on.",
      "A store’s code goes to the store, and what was sold in a chat is never given to whoever sold it: with the code they could collect what somebody paid for.",
      "Was the account of whoever collects it moved to another number without its PIN? Then nobody is given the code for 24 hours, as the move can be undone in that time. The parcel waits.",
      "The call counts for half an hour, and for you alone. That you opened the number is kept with your name, and the history of the parcel says that a new code was given, and how."
    ]
  },
  {
    id: "console-account-moves",
    apps: [
      "console"
    ],
    title: "Account moves: two of us move an account for somebody locked out",
    summary: "Somebody who has lost their phone number, forgotten their PIN and cannot read their recovery email asks for their account to be moved to a new number. One member of staff checks who is asking, step by step, and a second checks something too before the account moves.",
    steps: [
      "Open Account moves, under Checks and approvals. The person gives you a reference, such as MV-ABCD-2345: open the request with that reference.",
      "What they ask: read who is on the account, what they say happened, and anything that stands out against it. Then press “Next”.",
      "The old number: press “Call the old number” and then “Call now”, say the words that stand under “Say this”, and choose what came of it. Where its holder answers and asked for nothing, the request ends there and the account stays where it is.",
      "Their card: where they are not at an office, press “Call the new number” and let them read out their reference. For the card itself press “Video call on WhatsApp”, once they said that it is all right. Say how you saw the card, and whether the name and the last four signs of its number are the same as what we hold, which stands beside each question.",
      "What only they know: read a question out and let them answer. What we hold stands under it: press “It is the same” or “It is something else”. Never tell them whether it was right. After three wrong answers the request can only be refused. Then say what stands under “At the end, say this”: a colleague calls too and asks a similar question.",
      "The decision: press “Ask a second person”. Where something is not as it should be, you first write why it goes on all the same. Nothing moves yet.",
      "The second person is told in the bell and opens it there. They call the new number, ask one thing themselves, best another one than their colleague did, and press “Approve: move the account”. The account moves at once.",
      "To refuse instead, at any step: press “Refuse the request”. Words stand ready and can be changed. The person reads them when they enter their reference, so they say what to do next, and never whose account it is."
    ],
    notes: [
      "“Their file”, on every step, shows who you have on the phone and everything we hold to compare with: the names, a driver’s photo, the recovery email address, the end of the number of the ID card, the driving licence with its last day, where they are paid and their latest parcels. That you opened it is kept with your name. Do not read anything out of it: let them say it first.",
      "WhatsApp gets their number when you press “Video call on WhatsApp”, so ask first. They see the number and the photo of the WhatsApp you call from. If they do not want it, make the video call with your phone itself, or let them come to an office.",
      "Pressed wrong? Press “I pressed wrong: it is something else”. The last thing you say about a question is what counts; a wrong answer stays in the count of three.",
      "The words to say never give the name on the account, or the name of any of us. They are the same whether the answers were right or wrong: a difference tells somebody who is after the account how far they got.",
      "The same member of staff can never check and approve. Either one can refuse, at either step.",
      "The account’s holder is told as soon as somebody asks, in their app and by email. They can stop it from Settings, or simply by signing in with their PIN. A stopped request says which of the two happened, or that they said so when we called.",
      "If the screen says the account’s PIN was used after the request was made, the account does not move: the person asking said they had lost it. There is one way then, and the request is refused.",
      "If the number they gave names no account, there is nothing to move. Refuse it, and do not tell them whether that number has an account: the person asking may not be its owner.",
      "What can be asked differs per account: the recovery email address, where they are paid, the number of a parcel from more than a week ago, and the number and the last day of a driving licence. Those last two count as one thing: whoever found somebody’s licence knows both. What a neighbour or a colleague knows too, such as the plate or the shop, is not asked.",
      "With a card that is the same, one right answer is enough; without one it takes two. Where there is nothing to ask, the card has to be the same, and the second person sees it too.",
      "A tip for whoever asks: their phone company can often give them a new SIM card with the old number. Then a code gets them in, and nobody of us is needed.",
      "What was found is kept for thirteen months, by whom and when. What they answered and the number on their card are not kept.",
      "After a move the holder can undo it for 24 hours with the old number and the PIN as it was, or with a code to their email. The old number is kept for them until then.",
      "A request nobody decides lapses after two weeks. The person can ask again.",
      "A driver of a fleet who still has their number needs no move. Their office opens Drivers in the Fleet app and presses “New phone, or PIN lost? Let them in again”. The driver scans the code or taps the link, types the six digits sent to their number and chooses a new PIN, without a recovery email. This does not work for a driver who also runs a shop, a hub, a store, a fleet or a company.",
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
      "Open ID disputes, under Checks and approvals, and open the dispute. The two people are side by side: the one who was refused, and the one who holds the number.",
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
      "A registration that loses its ID is held, not removed. A driver cannot start a shift, a run or a load. A driver already on a shift takes on nothing new from that moment: no offers reach them, and every new load, bag or price is refused with why; they deliver what they carry, and hand back what they took on but did not collect. Their office reads why, about the driver by name; a counter or a sender reads only that the driver cannot take on a load now. A shop cannot be chosen for a new parcel, as the place to hand it in or to collect it, and cannot take in a walk-up; parcels booked to it before the hold are still handed in, and everything on its shelf is still collected. The hold ends when they put the number of their own ID card on record, in Settings.",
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
    id: "console-low-ratings",
    apps: [
      "console"
    ],
    title: "Low ratings: decide whether a driver goes on taking loads",
    summary: "A driver rated below 2.5 out of 5, after three ratings or more, stands here. The number stops nothing by itself. One of us decides, with a reason the driver reads.",
    steps: [
      "Open Low ratings, under Checks and approvals. What waits on you stands first. Open a driver.",
      "Read what the rating is made of: the stars, what went wrong, who gave it and about which load. Then read what the driver wrote.",
      "Write your reason. The driver reads it word for word, and never who wrote it. Do not name who gave a rating.",
      "Press Leave the loads open, or choose 1, 2 or 4 weeks and press Pause new loads. The driver is told at once, and so is the office of the fleet they drive for.",
      "When the driver objects, another one of us opens it, looks again, writes a reason and presses Keep the pause or End the pause."
    ],
    notes: [
      "A pause waits until the driver has answered, or has had three days to. Leaving the loads open can be decided at any moment.",
      "A pause stops new loads only. Bags, parcels and loads already taken go on.",
      "A pause ends by itself: on its last day, when the rating is 2.5 or higher again, or when nobody answers an objection in five days.",
      "Whoever paused can end the pause, and cannot answer the objection.",
      "After a decision, the same driver comes back here only after three new ratings.",
      "Two of a country’s staff can turn this off in that country’s tick list, under Looking at drivers with a low rating. A low rating then has no effect there, and a pause that runs ends.",
      "What is over is kept for 13 months, and goes when the driver closes their account."
    ]
  },
  {
    id: "console-connections",
    apps: [
      "console"
    ],
    title: "Connections: the nightly copy, routing, the adviser, email, push and texts",
    summary: "The Connections screen says whether our records are saved every night, and whether the services this server leans on are set up and answering: the routing server and the adviser behind the fleets’ planning, and email, push and the text that carries a code for everybody.",
    steps: [
      "Open Connections, under Staff tools. Only SeeBuyGet staff see it.",
      "Read “The nightly copy” first. “Saved, and tested” means that every record, photo and paper was copied to a second place last night, and that a copy was put back in an empty database within the last week and was whole.",
      "Where it says “Last night is missing”, “No copy yet”, “Could not be put back” or “Not set up”, the line under it says why and whose it is to put right. When that is done, tap “Make a copy now”. It copies everything and tries it out, which takes minutes; you can leave the page, and everybody can go on working.",
      "Read the word beside each service: Not set up, Set up, not asked yet, Answering, or Not answering. The line under it says what the last plan, or the last office to ask, met.",
      "For the routing server, tap Check it now. It asks for the road distance between a fleet’s depot and a place a little way off it, and says what came back.",
      "For Email and for Push to a phone, read whether anything leaves this server at all. Kept, not sent means each one is written and kept on the server, and reaches nobody.",
      "For Text messages, read the same: this panel reads Twilio alone. On a sandbox, Kept, not sent is as it should be: a code is shown on the screen that asked for it. Anywhere else, with Twilio not set up, the word is No code can be sent, marked as a warning. Press “See and steer each route on Sign-in codes” to see every route a code can go by in each country — Africa’s Talking, Twilio, WhatsApp, Telegram, Truecaller — and the one codes go by now."
    ],
    notes: [
      "A routing server that is not set up, or not answering, stops nothing. Each day’s plan is made on estimated distances instead, and says so to the office that made it.",
      "If a check answers with a distance that cannot be right for two places that close together, the routing server may hold another country’s map.",
      "The adviser is not checked from here, because every question to it is paid for. What the last office’s question met says whether it is answering.",
      "The nightly copy is made at 01:30 UTC and locked before it leaves the server. Each night is kept 30 days. A try that failed is made again every hour; from four hours after it was due, the administrators who work in every country are told in their bell, and so they are when a copy cannot be put back, and once a week while a live server has no second place at all. Putting a copy back for real is done on the server, by whoever runs it, never from this screen: everything done since that night is then gone.",
      "The lock of the copies, BACKUP_LOCK, stands in the server’s settings file. Without it nobody can open a copy, we neither. That file belongs in the owner’s password manager.",
      "All six are set where the server runs, not on this screen. The routing server’s address is shown without anything secret in it. The adviser’s key, the mail provider’s token, the private push key and everything of Twilio’s are never shown. Nobody’s email address is shown either: the last email is named by what it was, not by who it was for.",
      "What each service last met, and the counts of emails and pushes, are kept only since the server started. After a restart, check the routing server again.",
      "Kept, not sent is how a sandbox is meant to run. On a server that real people rely on it is marked as a warning for email and texts: reset codes, invitations and notices are written and reach nobody. Push is never kept there: it is sent.",
      "Email is sent only when the server was started with both the provider’s token and its sending address, each copied from the provider account’s API page. A token on its own sends nothing, and the screen says what is missing or wrong with the address.",
      "A notification is always written to the person’s bell in their app, whatever becomes of the push. Push is only what lights a phone whose app is closed.",
      "Every notice is said in the reader’s language: in the bell, in the language the app is set to; on a phone, in the language its app had when notifications were turned on or last opened. A business’s or a partner’s shared bell is said to each of its people in their own. A notice that is not written in that language is said in English, all of it, never half and half. Names, codes and what somebody wrote are never translated. A country’s own words for a notice, written on the Languages screen with the notices picked, reach its readers from the next notice they open; a phrase is saved only with every place of its English. Every email is written in the language its reader last used their app in (for staff, the console’s language), with their country’s own words for it, all of it or none: one phrase not written in that language and the whole email is English. A receiver with no account of ours is written to in the language the sender chose for them beside their email (their own by default), or the store gave with the order; with none said, English. Every email can be seen in each language on the sandbox’s email preview. What an app is told when something is refused is said in the app’s language too — every refusal a person meets, with the reasons and lists inside it (why a vehicle cannot take a load, what a paper still lacks, the items of a vehicle check); a status in it is said in words; a form the server refuses is told plainly by its first problem, the field named the way a person knows it, also inside a list (“Name (Items, number 1)”). The driver’s board says why a load cannot be taken in the driver’s language as well, the road’s height and weight limits with their figures written that language’s way. A program on the machine API (a fleet’s, a business’s or a store’s own system) is told in English, unless it asks for a language with the x-sbg-lang header: then its refusals and the board’s reasons come in that language too. These are on the Languages screen with the notices and emails. Staff’s own refusals stay English. Before a country is switched on, its company’s readiness list warns how many of these phrases nobody in the country has read yet, for each language its apps speak; on the Languages screen, with the notices picked and Not reviewed chosen, a reviewer who has read the phrases shown keeps them all as written in one go — never over the country’s own words, each kept with their name and the time.",
      "Push is signed with one key of the server’s own, set where the server runs; the half a phone enrols against is worked out from it, so there are not two to keep in step. A sandbox uses the key written in its source code and sends nothing. Anywhere else the server does not start without a key of its own, and sends: straight to the push service of whoever made the person’s browser (Google, Mozilla, Apple or Microsoft), sealed so that only that phone can read it, with no account at any of them. Changing the key ends every enrolment: each phone has to turn notifications on again.",
      "When an email cannot be handed over, the screen says whose it is to put right. Refused by the provider and Sending limit reached are about the account: the token, the domain email is sent from, or the provider’s credit. They stop every email and are marked as a warning. One email turned down is about that email only. Not getting through means the provider could not be reached, or answered with a fault.",
      "The screen shows the provider’s own code for a failure, to look up with the provider. It never shows the token, the full sending address, or who an email was for.",
      "A notice that could not be handed over is kept and tried again: after a minute, then five minutes, then fifteen, then every hour, for one to three days depending on the notice. A code is never sent late: a reset code that did not go has to be asked for again.",
      "An email to an address that cannot exist is never handed to the provider, because it could only bounce: example.com, or an address ending .example or .test. The screen counts them. A sandbox given a real token therefore does not email its made-up people.",
      "Waiting to be tried again says how many notices are kept, and since when the oldest. They are kept in the server’s memory and nowhere else, so restarting the server loses them. If some are waiting, put right what the provider refused before you restart, or wait until the count is back to none.",
      "Given up on counts the emails that will not be sent: the provider turned that one email down, it may already have gone, or it waited too long to be worth sending. The person it was for was not told. Under the line about the last email, the screen says whether that email is kept or will not be sent again.",
      "Bounce notices says whether this server hears of email that comes back. It listens only when ZEPTOMAIL_WEBHOOK_KEY is set to the authentication key of a webhook you add at the provider, for hard and soft bounces, pointed at /v1/mail/provider/events on this server’s public address. A notice is taken only when it is signed with that key.",
      "An address email came back from for good is not written to again, and its owner is told in Settings in their own app. It is written to again once they confirm it with a code, and a code is always sent. After a soft bounce, such as a full mailbox, the address is left alone for a day. The screen counts the addresses not being written to. It never shows an address.",
      "If signed bounce notices are being refused, the screen says how many and why, until one is taken again. Refused because the signature does not match means the key set here is not the one on the provider’s webhook. Requests with no signature are only counted: the address is public, and anything can find it. If the provider’s own notices are counted there, its webhook has no authentication key. No notice has yet come from the real provider, so watch the first one here.",
      "A code goes by a country’s routes in the order set on Sign-in codes. A route that will not take it hands it to the next at once; where a route sends delivery reports, a code still not delivered after a minute goes the next way too. With no route left, the person is told it could not be sent and asks again; that try is not counted against their number. For Twilio, this screen says whose a failure was: Refused by the provider is the account’s to put right, One number turned down is a number that cannot receive a text.",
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
    summary: "Many decisions need a second, different person: switching a country on or changing its standing; verifying a company’s documents, a fleet’s papers or a business; a new staff account, or a change of a colleague’s roles or countries; publishing a new version of the terms and notices; approving a price card or a large sender’s own rate; switching a route abroad on; switching a partner’s live payment key on; approving a payout to its rail; a closed fleet’s final settlement; moving an account; deciding an ID dispute or a GS1 prefix dispute; striking a reported paper; going against the protocol on a held payment; and confirming a national rule set aside.",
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
      "Where we operate: the receiving country stands at Matching only or higher. If it does not, “Open a country” on that page takes you through it, and a second member of staff approves it. Testers only keeps a country to the numbers on its test list while you test.",
      "Where we operate, the country’s Change: its tick list before switching on. The rule of its law for goods nobody collects (days kept after notice, how notice is given, what is done after, and what a shop does with a box staff closed), and whose criminal record its law asks: shop owners, hub owners, drivers, or nobody. An administrator of the country ticks each with where the law can be read; a second member of staff confirms. Until both are in force its company is not ready, and the country is not raised to Established or Local partner. Until the rule for goods nobody collects is in force, no parcels move there at all: Matching only or higher is refused. A country that took parcels before this was asked keeps running; its row says “Takes parcels with no rule for goods nobody collects”, with “Open its tick list” beside it. Below the tick list, the country’s own figures, its waiting limits: days before an owner or a fleet office is reminded of a missing declaration (14), before staff are told it is still missing (30), and before staff are told of a closed box still at its shop (7) or still with its driver (2). Set the same way, with why in place of where the law is, each within a least and a most, staff told at least 7 days after the reminder; not part of the tick list, and until they are set the figures in brackets hold. Lower figures also act on what is already open: under the figures you type, and under a change waiting for you to confirm, “What these figures would raise at once” says how many missing declarations or record checks would be reminded or told to vetting staff at once, and how many closed boxes would be told to staff at once. Under each count, whom it reaches, each counted once: the shops, hubs and fleet offices reminded on their own bell (one reminder an office, for all its drivers), or the shops, hubs, fleet offices and drivers staff would chase; a fleet office is also told on its own bell, once for each of its drivers. Read it before you confirm; reading it changes nothing. Beside them, the country’s driving hours: the hours a shift may run before a driver takes nothing new (13), the hours of rest after a working day before the next shift (9), and the break within a shift: the minutes on shift, breaks not counted, before a break is due (270), the minutes of break (45), and the shortest part that counts (15). Set them as the country’s law sets them for drivers, the same way, with why: a shift of 6 to 16 hours, a rest of 7 to 12, a break due after 120 to 480 minutes, 15 to 60 minutes long, in parts of 10 to 30 minutes and never a part longer than the break. The shift limit and the rest hold for every driver working in the country (their fleet’s country, else their own) from the moment a second person confirms them; the break is only ever a reminder to the driver. Under the hours you type, and under a change waiting, “What these hours would do at once” says how many drivers on shift now would be past a lower shift limit (from then nothing new is offered to them, and they are told) and how many off duty would rest longer before the next shift. Four switches go with the hours, changed the same way (why, and a second person): “Remind drivers when a break is due” and “End a shift left running” (on until switched off), “Count a week, Sunday to Saturday” (off until switched on: then a driver past the week’s hours, 60 unless set, 40 to 70, takes nothing new, and a shift starts only after an unbroken rest, 24 hours unless set, 24 to 48, in the 7 days before it; refused with when they can start), and “Own figures for vehicles over 3.5 tonnes” (off until switched on: then a shift on a truck, a bus or a vehicle registered over 3.5 tonnes works under its own five figures, the EU’s by default: nothing new after 13 hours, 11 hours of rest, a 45-minute break after 270 minutes). To answer a driver about their hours, find them by their badge under Approvals, Badge photos, and press “Download shifts” on what is found: the same spreadsheet file the driver downloads from their own Settings.",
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
      "The tick list’s switches, each changed with why and confirmed by a second member of staff like the rest. On the criminal record: “Work goes on while a declaration or check is outstanding” (on unless the law says otherwise; off, a shop or hub takes no new work until its owner declares, a driver is kept off the road until their check is ticked, and each is told why at once); “A fleet office’s tick clears its driver” (off, only your tick counts, and those drivers come to Joining the network like couriers); and “Ask again after this many months” (0 for never, otherwise 6 to 60: a clear mark older than that is asked again as a missing one). On goods nobody collects: “A store is offered its parcel back first” (on unless the law forbids it; a private sender is offered theirs back too, at today’s price for that parcel, which the sender pays; no answer or a no, and it comes to Awaiting disposal as before). Under the country’s own figures, “Bags kept aboard overnight”: whether a driver may end a shift with bags aboard (off, they hand them in at a hub or shop first), and whether they are asked where the bags are kept overnight (the answer is read by you and the fleet office under the bag, never on tracking). “Self-billing: invoices for those we pay” is on in every country until two of you turn it off: at the start of each month the company makes the invoice for the month before for every hub, courier, fleet, shop and partner it paid, on their behalf, and each reads it in its own app. Off, they make their own invoices and send them to you; those already made stay. A real one waits until the company’s VAT number and address are on its Company record (“Invoices”, which counts them as waiting); Kenya makes none here. In the same line, “Ask the invoice details before anyone starts” is on too: a courier starts no shift, a fleet’s drivers start none, and a hub or a shop sends no papers, before its address and its answer on VAT are in; a store or a business pays no money in before its address is. Each app asks them once, where the person stands. A driver with goods still in hand is not held back. Off, they are only reminded. “Show a fleet office where its drivers are, during their shift” is on: a fleet’s office sees each of its drivers on the Fleet app’s live map while a shift runs, the newest place only, and the driver reads so on their shift’s card. Off, an office in that country sees no place of a driver on its map, among its shifts or when it gives out a load, and a driver can give no Google Maps trip link. Turn it off where the law or a works council there does not allow an employer to see it.",
      "Two more, on in every country until two of you turn them off. “Show a driver or a shop where they stand in their town”: in their own app a driver reads how many of the others are on time more often, a shop how many have a higher rating, in quarters, among at least ten; no name is shown and nobody else reads it, not even you. “Let a fleet office read what each of its drivers did”: how much each handed over for it, how much of it on time, and their rating, in order of name; the driver’s app says so. Off, the office reads only its drivers’ total. In the European Union a works council may have to agree to such a list first: where it has not, turn this off.",
      "Romania and Bulgaria follow goods on their roads by a code: Romania’s UIT of RO e-Transport, Bulgaria’s UTN for goods with high fiscal risk. The buyer or seller in that country declares it. A load taken over or delivered in either country is posted with its code, or with the sender’s word, and why, that none is needed. It goes on box 13 of the consignment note and on the driver’s card. The sender also ticks that the codes, or its reasons for none, are accurate; that is printed too. Only the sender gives that word, in its own app, because it answers for it: staff cannot give it, nor a reason why no code is needed, nor a new code, nor the word on what goes to another EU country. Staff post no load, book none at a counter, write no sender’s instructions and rate no carrier: each is the sender’s or the shop’s own. A load that still waits for its sender’s word says so on its consignment note and on the driver’s card, and is not taken over until the sender gives it. A day before a code runs out, the sender, the driver and the driver’s office are told in the bell, and the fleet’s own system by its webhook. Once a code has run out, the goods are not taken over until the sender gives a new one, in the Business, Send or Shop app. Passing through Romania asks nothing. A company’s own system is warned until 21 February 2027 (the codes) and 22 February 2027 (the tick), and refused from then. Each vehicle on a shift has a master manifest, “What is aboard”: in the Driver app, on the Fleet app’s shifts, and for the fleet’s own system by plate. It lists every load, bag and booking aboard with its codes, the totals, the crossings, and what wants a look first (a code missing or running out, Romania’s 500 kg or RON 10,000), and downloads as CSV or JSON. A vehicle carrying a load with a UIT, or anything between two countries, is watched by GPS: from the Driver app, or from the fleet’s own system by its key. In Romania, and within 50 km of it, the Driver app sends a position every minute; a silence of 15 minutes in Romania rings the driver and the office. The watch ends three readings after the vehicle leaves Romania with nothing left to deliver there. SeeBuyGet sends nothing to ANAF: the carrier does, through its registered GPS provider or ANAF’s own app. Positions are kept 90 days after the watch ends, then deleted. A bag from another country dropped at a hub is handed over by name on both sides: the hub scans the pass on the phone of the driver who brought it, one of the hub’s people, signed in under their own name, takes it over (the hub’s own sign-in is refused), and anything wrong with the bag is written down there with a photograph. Its parcels leave that hub only in a bag on a coded seal, photographed; a whole bag passed on unopened is resealed there first. The pass of the driver who loads it closes the record. The hub sees these handovers on its Home, under “Handed over from another country”; staff read them too. Each parcel’s trail says who handed it over to whom, and on which seal it went on. The consignment note of a load carries what the GPS watch saw of it: Romania entered and left, and its silences. A road route between two EU countries keeps its price per size and a charge for each price group of the zones at either end, on each country’s zone map (Parcels abroad, while the route is off). A partner running a country keeps that country’s zones. A Dutch shop sees a walk-up’s price to the other country before taking it in, and works it out with no signal from the price list its phone keeps. The Send app always offers a load beside the shops: picked up and delivered where the sender says. Where the pickup’s country offers both, the sender chooses when to pay: to the driver at pickup (by the QR code on the driver’s phone), or now, held until delivery. How is the country’s: euros by iDEAL on our own Mollie account, shillings by M-Pesa; nobody chooses a provider. In a country where a partner contracts and pays, its shops, hubs and drivers are paid by the partner, at its list, also for parcels a company of ours sold; that company owes the partner for them. Each week, Sunday to Saturday, makes a statement on the partner’s company page (“What we owe the partner, week by week”): once the week is over, pay it by bank transfer and press Paid with the transfer’s reference. The partner sees the same weeks in the Partner app. In a country of the European Union, a partner pays its shops, hubs and drivers to their own bank accounts, which each sets in its Settings (an IBAN and the name on it; a change pauses its payouts for a day), from the partner’s own Revolut Business account. Its key is made by the partner in Revolut (under API, without request signing) and entered on the partner’s company page by one of us, by name: tried first, then kept sealed and never shown again. A test key pays test money at once. A live key pays real money only once a second member of staff switches it on, and a new key needs switching on again. Until then the hands are paid on test money. A payout waiting for a bank account says so on the partner’s page. A load a person paid upfront in euros pays its carrier through Mollie, once Mollie has switched on delayed routing for our account and the server setting is on: when the carrier’s pay is released, 24 hours after delivery, it goes from the person’s payment straight into the carrier’s own Mollie account, if the carrier connected that account before the person paid. If Mollie refuses, the carrier is paid by hand as before. Money going back to the person goes back to the account they paid from, as a Mollie refund. Saving a bank account in Settings asks again for the PIN (in the Driver and Fleet apps) or the password (in the Shop and Hub apps); a change is told in the bell and by email, and the bell opens Settings on it. On the Driver app’s board, a load paid upfront in euros says, where it matters, to connect Mollie before naming a price, with a button to Settings: Mollie routes only to an account connected before the person pays. A fleet driver is told that the office connects it. In a country of the European Union, a sender pays at a partner’s counter from a QR code on the Shop app’s screen, on a Mollie page, into the partner’s own Mollie account; no phone number is asked. The partner connects that account itself, in the Partner app under Money, by signing in to Mollie: we never hold a key. Until it is connected, and while Mollie still checks the account, its counters take test money by phone as before. The partner’s company page says which Mollie organization it is connected to, by whom and when. A parcel voided after it was paid goes back to the card it was paid from. The account must be the partner’s own company’s: Mollie gives its registration number, and where that is another one than the partner’s record has, the account is not used and both the Partner app and the partner’s page say so. Each time it is connected, the partner’s page shows a check to look at, urgent where it is another company’s; where the partner’s record has no registration number, compare Mollie’s with the contract, and add it to the record. Every member of the partner is emailed when the account is connected or disconnected. A try of the account by our staff, on test money, shows a code to scan instead of asking a phone. A live Mollie account takes real money only once the partner’s company registration number is on its company record: add it there. The Partner app has its own bell, the company’s inbox, read by its people: it says when the counters’ Mollie account is connected or disconnected, when a week’s statement stands and when it is paid, and when payouts wait because the partner’s account is short; each notice opens Money."
    ]
  },
  // 2026-12-30 — the two ends of a corridor, from the map rather than typed (the owner: "should rather be pinned in place of written").
  {
    id: "corridor-ends",
    apps: [
      "console"
    ],
    title: "Where a corridor starts and ends",
    summary: "Both ends are chosen on a map with our shops and hubs on it. A zone is never typed: a parcel finds a corridor only where its zones are written exactly as the shops at both ends wrote them.",
    steps: [
      "Corridors, “Draw a corridor”: for “From zone” and for “To zone”, tap “Choose it on the map”, or tap one of the zones under it.",
      "On the map one mark stands for a zone. Closer in, each shop and hub stands by itself. Tap a mark, tap anywhere else, or search for a town: the panel says which zone it is and how many shops and hubs are in it. Then “Use this zone”.",
      "With both ends chosen, the line is drawn on a map with the distance in a straight line. Fill in the rest and tap “Draw it”.",
      "In the list, “See it on the map” shows a corridor and what is at each end.",
      "A corridor with an end where no shop or hub of ours is says so under its zones: no parcel goes on it. If one of our zones was meant, tap “Choose … on the map” and pick it. Look at this before you publish a fleet’s line."
    ],
    notes: [
      "A place where we have nobody yet can be chosen: the corridor waits until the first shop or hub opens there. It takes the name the place has on the map, which is the name a shop there signs up with. Only where the map has no name for a place do you type one.",
      "A fleet changes the zones of its own line until the line is published. After that staff change them, and only an end where nobody of ours is: moving an end that is in use would send parcels nowhere. Close that corridor and draw another."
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
      "Corridors: publish the fleet’s line between the two zones. Read first what stands under them: an end where no shop or hub of ours is carries no parcel.",
      "Borders: record a rule each way, with Vehicles from and Entering, the permits the fleet carries, and whether it may carry loads inside the country it enters. Between two EU countries, leave the crossings empty: there is no border post.",
      "What may not go: between two EU countries nobody makes a list of contents, so the sender says what the goods do not hold: a tick that they hold no alcohol, tobacco, medicines or weapons. A store ticks it in the Store app, and its system sends the same; a business ticks it on a load in the Business app; a person in the Send app, and a shop at its counter, tick it when a load is to another EU country. Without it, nothing is sent. Goods marked as medicines are refused whatever is said.",
      "Prices: check the price a shop quotes for the two places."
    ],
    notes: [
      "Between two EU countries the network asks for no customs declaration and no commercial invoice, plans no wait at a border, and holds nothing for customs. A driver is not asked to say they reached a border post. Outside the EU a crossing is papered as before.",
      "Loads inside a country after a load into it: between two EU countries, choose “counted the EU way” on the rule. The network then lets a vehicle carry up to three loads inside the country within seven days of unloading a load into it, then none for four days after its last one. The last of the three must also be delivered within the seven days, which the driver plans.",
      "Dangerous goods follow the road rules for dangerous goods between EU countries, as they do inside one.",
      "Places inside an EU country that are outside its tax area, such as the Canary Islands or Åland, look like the rest of their country to the network. Open no route to them.",
      "A pair of countries has no price card of its own: a road route keeps its price per size, and under “At the ends” on Parcels abroad a charge added by the price group of the zone a parcel starts in and of the zone it goes to, on each country’s zone map."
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
      "Once a road route is on, parcels to the other country are booked only on it, at its price per size, which the sender pays the whole way: in the Send app, in the Business app, at a shop’s counter (by phone, QR code or in cash at a counter of ours; at a partner’s counter from the sender’s own phone, never in cash) and by stores. Each asks the sender’s word on what the parcel does not hold. With no route on, every one of them refuses, by name.",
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
    id: "console-site-stop",
    apps: [
      "console"
    ],
    title: "Stopping a shop, a hub, a driver or a fleet",
    summary: "Six steps: who it is, what it is about, whether they were heard, what stands there now, what they read, and the day we look again. They stay approved: what they already have goes on, and only new work is refused. They read why, and can answer.",
    steps: [
      "Press “Go through the steps” on the page “Stopped by us”, under Checks and approvals. Or begin where you are: “Stop this shop” or “Stop this hub” under Network, “Stop this fleet” or “Stop this driver” under Joining the network, “Stop somebody” under a case. Only staff who hold vetting see it.",
      "“Who it is”: type a name, a badge or the whole phone number, and press “Look up”. Read the facts, so that it is the right one: two places can carry one name.",
      "“What it is about”: read first whether there is a better way, such as a hub that says it is down, or one driver in place of a whole fleet. Then choose what it is about and where we know it from, with the case when there is one. Only staff read this.",
      "“Whether they were heard”: call them from there, and write down what they said. Not reached, or it cannot wait? Say so, with why.",
      "“What stands there now”: read what is on the shelf, on the floor, aboard or on its way, and what becomes of each. For a driver with something aboard you choose: “They bring it first”, or “They stop at once”.",
      "“What they read”: write why, in words they can answer, in the language they read. What should not stand there is pointed out: a phone number, the name of whoever told us, your own name, a word that says they are guilty. Choose “When do we look again?”, read what happens, and press the button that stops them.",
      "“The day we look again”: what the stop did at once, and what is left for you to arrange, such as a load nobody brings now.",
      "Did they answer, or is the day there? Then it stands first on “Stopped by us”, with a notice. Open it and read it. Is something not clear? Call them from there, where we hold a number. Then press “Let them work again” or “Keep the stop”, with why."
    ],
    notes: [
      "They read your words, the day we look again, and that they can answer, on the first page of their app and in the bell. They never read who of us stopped them, or who told us. A driver’s office reads the same. A fleet’s drivers read only that the fleet is stopped. Whoever sends a parcel and the public read nothing of why.",
      "Their answer is decided on within two weeks, by somebody else of us than whoever stopped them: who stopped them can let them work again, and cannot keep the stop. Letting somebody work again is something each of us can do, at any time.",
      "Up to three photos can come with an answer. They stand under its words: press one to see it large. Each look is kept with your name, and the photos are deleted 180 days after the stop is over.",
      "Keeping a stop asks a reason and a new day. They read both, and can answer again.",
      "A stopped shop takes no walk-up parcel in, and no new booking names it, at either end. Its shelf is still handed out and collected by drivers, and a parcel booked to be handed in there before the stop is still taken in.",
      "A stopped hub is sent no new bag, and no new booking goes through it. Bags offered for it and not yet taken by a driver go to another hub for their zones; where no other hub takes them, a bag whose parcels are all for one shop goes straight to that shop; any other bag waits where it stands, its holder told, without the reason. Its floor is still sorted and goes out, and a bag a driver already took for it is still brought. A shop that is its counter takes no new parcel in either.",
      "A stopped driver starts no shift, and no counter hands them anything. With “They bring it first” they drive what is aboard to its end, and the shift ends by itself once the vehicle is empty. What they had taken on and not fetched yet is offered to others at once. Did they stop at once with something aboard? “Let them bring what is aboard” undoes that part only.",
      "A stopped fleet takes no new trip, order or load. What is under way is finished by its own drivers.",
      "Under Network, “Hubs stopped by staff” lists every hub stopped now, with how many bags wait because of it. Once a stop has held any bag more than a day, staff who vet places in the hub’s country are told, and once a day again while bags wait.",
      "This is not a hub being down: that is the hub’s own word, and stays as it is beside the stop.",
      "Every stop and every way back is kept with who and why, under “Stops that are over” and in the “History” of the place, the fleet or the driver. Only staff read it. On a live server this needs your own staff sign-in.",
      "If somebody let them work again, or stopped them again, since you opened the page, your act is refused and the page says so: read it again first."
    ]
  },
  // 2026-12-09 — one vehicle out of service by staff's order (w2-fleet 1): it replaced "ground", which took no reason and told nobody.
  {
    id: "console-vehicle-out-of-service",
    apps: [
      "console"
    ],
    title: "Taking one vehicle out of service",
    summary: "Staff who hold vetting can take one vehicle out of service, with why, and put it back in service, with why. Use it when that vehicle must not carry: a failed roadside check, a dangerous defect, false papers. Its fleet and its driver read your words and since when, never your name.",
    steps: [
      "A fleet’s vehicle: under At a glance (under Overview), then The fleets, press “Vehicles” on the fleet’s row. Its vehicles are listed, those out of service first; search by plate, driver or why.",
      "A vehicle no fleet owns: under Papers, open it among the vehicles no fleet owns; the order is under “Out of service by SeeBuyGet staff”.",
      "Open the vehicle, press “Take out of service”, write why under “Why it is out of service”, and press “Take it out of service”. The vehicle then says “Out of service — SeeBuyGet staff”, since when, by whom and why.",
      "To put it back, open the same vehicle, press “Put back in service”, write why under “Why it may carry again”, and press “Put it back in service”.",
      "To read every order and every way back, with who and why, press “History” on the vehicle."
    ],
    notes: [
      "Out of service, the vehicle starts no shift, is planned for no day and is put on no new run, and its driver on a shift in it is offered no new load, parcel or bag. What is aboard is still delivered: the shift goes on. Its fleet cannot put it back on the road itself.",
      "The fleet’s office and the vehicle’s driver are told in the bell, with your words; the fleet’s Vehicles and the driver’s app show it with since when. Your name is kept in the vehicle’s “History”, which only staff read. On a live server this needs your own staff sign-in.",
      "To stop a whole fleet, stop the fleet itself under Joining the network: taking one vehicle out of service is for that vehicle only.",
      "If somebody took it out of service again since you opened it, putting it back is refused: open it again first."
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
      "Each hub’s card also says how many wall screens it has connected now, for example 2 wall screens: the number only. Which screens they are, who connected them and when is the hub’s own, in its Hub settings; staff neither connect nor take one off. A hub may have five; a sort centre, twenty. A hub whose level went down keeps the screens it has and connects no more until fewer than its new most are left, so a card can show more than five.",
      "A business has screens of its own, ten at most, under “Screens” in the Business app; staff see none of them. A shop has screens of its own too, three at most, under “Screens” in the Shop app: they show its shelf places and its parcels by the end of their number, and staff see none of them. If somebody asks how to connect a television, for a hub, a shop or a business: open seebuyget.com/tv on the television, then scan the square code it shows from their own app. A code lasts ten minutes, and the television shows a new one by itself. In a hub only its owner or a supervisor connects one; in a shop, only its owner; in a business, anybody whose role is not only to view. Never connect a screen for somebody from a code they read out to you.",
      "A shop or a hub can keep itself open longer on a busy day: today’s closing time moves 30 minutes, 1 hour or 2 hours later, for that day only; tomorrow its usual hours count again. It is their own act, from the Shop app or the Hub app; staff do not do it in their name. To stop it in a country, for example where the law fixes closing times: Where we operate, open the country, and under its tick list change “Open longer today”, with why. A second member of staff confirms it.",
      "If a list says it could not be read just now, press “Try again”. It never means the list is empty.",
      "Above the hubs under Network, “State” shows the hubs that are working, down or full. A hub that is down and full is shown as down.",
      "Above the shops under Network, “State” shows the shops in one state only: offline, low float, locked and so on. Choose “Every state” to see all again. Tapping a pin on the map shows that shop whatever its state.",
      "The shops under Network are read from the server twenty at a time, and searched there by name, zone or location number. Tapping a pin on the map searches the list for that shop, so its row is shown whichever page it was on.",
      "A shop that changed its name is found by its former name too, for 90 days after the change: its row shows the name now, with “formerly …” under it. After the 90 days the former name finds nothing. The same holds under “Find a shop or hub”, beside the badge photos. Only the shop changes its name, in its own app, once every 30 days; staff never type one. A hub is found by its former name the same way, and its counter takes its name. A name that is offensive or misleading is refused by staff who vet places: “Refuse this name” on the shop’s row or the hub’s card, with why. It is shown by its previous name again at once, is told why but never who, and its next name does not wait 30 days. Who and why are in its staff history.",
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
  },
  {
    id: "console-pilot",
    apps: [
      "console"
    ],
    title: "The pilot: four numbers, week by week",
    summary: "The pilot shows the four numbers the pilot is judged on, each week against its target. A week that has ended is frozen and never counted again; the week still running is counted so far.",
    steps: [
      "Open The pilot, under Overview. Only staff who hold administration see it.",
      "Read each week’s row: “Handshake”, “Lost or damaged”, “Take-in time” and “Original shops working”. Under each number are the counts it comes from.",
      "Open “How each is counted” for what each counts, its target, and the level that needs a look.",
      "Weeks run Sunday to Saturday, UTC."
    ],
    notes: [
      "Handovers and take-in times are counted from 18 October 2026, when they began to be kept; weeks before show no number for them.",
      "A number off target opens a case, “A pilot number off target”, under Cases."
    ]
  },
  {
    id: "console-market",
    apps: [
      "console"
    ],
    title: "The market: what freight is doing",
    summary: "The market reads what loads already say — posted, taken, how long they waited, what agreed prices cleared at — lane by lane. Nobody reports anything for it.",
    steps: [
      "Open The market, under Overview.",
      "Choose “How far back to read”, and under “Near” a place and how far from it counts, or “Anywhere”.",
      "Read “The shape of it”: loads posted against taken, how long a load waits to be taken, and “What agreed prices cleared at” against the rate card.",
      "Under “Lanes”, find a lane by its two ends with “Find a lane”. The map draws the page’s lanes between their two ends, not along the road."
    ],
    notes: [
      "Where too few loads were posted, the counts are shown and no verdict is drawn from them: the screen says the window is thin.",
      "“Moved” is a different count: loads taken in the window, whenever they were posted.",
      "“Empty running” is shown beside the moved figure, never inside it."
    ]
  },
  {
    id: "console-movers",
    apps: [
      "console"
    ],
    title: "Movers: who moves loads",
    summary: "Movers shows each fleet’s record as its public page carries it, with two things that page does not show: why each load was handed back, and which driver handed it back.",
    steps: [
      "Open Movers, under Overview. Only staff who hold support see it.",
      "Rows are ordered by how busy a fleet is, never by how well it did.",
      "Open a fleet for “Why loads were handed back” and “By driver”."
    ],
    notes: [
      "Every number here is the number on the fleet’s public page.",
      "Why the reasons and names stay off the public page: a driver whose rest was due did right to hand a load back, and a driver named for it stops taking the difficult ones.",
      "Too few loads, and no rate is given: the row says how many it needs."
    ]
  },
  {
    id: "console-yards",
    apps: [
      "console"
    ],
    title: "Empty yards: finding a yard",
    summary: "Empty yards lists the yards that hold empty containers, and what each says it is holding, in its own words. Nobody verifies it.",
    steps: [
      "Open Empty yards, under Overview.",
      "Under “Find a yard”, look a yard up. The list is alphabetical, never ranked.",
      "Open a yard for what it says it holds, how to reach it, and where it is on the map."
    ],
    notes: [
      "A yard keeps its own list from its own sign-in: “Say you hold empties”, then each box with “It is here” and “It left”. Staff do not change it.",
      "A yard’s place on the map is a pin it dropped on its gate; with none, the middle of the place its name gives — ring them for the gate."
    ]
  },
  {
    id: "console-messages",
    apps: [
      "console"
    ],
    title: "Messages: answering what people wrote",
    summary: "Messages holds what people wrote from the help’s “Write to us”, and what they wrote by email to the address of a country, sorted by what it is about. Safety comes first, then whoever has waited longest. You answer by email, signed by SeeBuyGet and never with your name.",
    steps: [
      "Open Messages, under Waiting on you. Only staff who hold support see it.",
      "Choose “Waiting for an answer”, “Answered” or “Closed”, and what it is about. Where a partner answers the emails of its country, choose “For us” or “With a partner” as well: what stands under “For us” is yours.",
      "Open one: “What was written”, oldest first, the address to answer to, when, from which app and help article or to which address of a country, and in which language.",
      "Write “Your answer, by email to …” in plain words, and press “Send the answer”.",
      "When nothing more is needed, press “Close it”. What was answered and gets no new email for 28 days closes by itself."
    ],
    notes: [
      "Never ask for a PIN, a code or a password.",
      "A partner has one working day of its country to answer. After that the message says “Late” and stands under “For us”, and its contact is told under the bell. Answer it yourself, and open the partner from there to see who of us looks after it. A partner can pass a message to us as well: its reason stands in the message.",
      "“Nothing confirms that this address sent it” means that anybody can have written it. Do nothing it asks, above all not with money or a number, before you have called the person on a number we already had.",
      "Files sent with an email are not kept: only their names stand there. Ask for what you need in words, or let the person add it in the app.",
      "Where no mail provider is connected, the answer is kept in the outbox and no email leaves the server: the message says so.",
      "Somebody who wrote more than once: the message says how many more from them are open.",
      "A closed message, and the address with it, is deleted after the number of days the screen says."
    ]
  },
  // 2026-12-24 — a question asked in the help, and what our pages do not answer yet.
  {
    id: "console-questions",
    apps: [
      "console"
    ],
    title: "Questions in the help: what our pages do not answer yet",
    summary: "The help of every app, and of the website, opens with “Ask a question”. The answer comes from our own pages and from nothing else: the help, the lessons in that app, the logistics directory and the countries that are open. What those pages do not answer is kept here, without who asked it.",
    steps: [
      "Open Questions in the help, under Waiting on you. Only staff who hold support see it. The question asked most comes first.",
      "Open one: the question as it was typed, why it is here, how often it was asked, in which app, language and country, and the pages that came closest.",
      "A page is missing or unclear? Press “Copy the list” and pass it to whoever writes the help. A help page comes with a new version of the apps; a lesson you change yourself, on the Training screen.",
      "Once a page answers it, press “A page answers it now”. If the same question still finds no answer after that, it comes back by itself.",
      "Not something SeeBuyGet does? Press “Not about SeeBuyGet”. It stays away, however often it is asked.",
      "To stop AI answers in a country: Where we operate, open the country, and under its tick list change “AI answers in the help”, with why. A second member of staff confirms it. People there are then shown the closest pages, and nothing they type goes to any AI."
    ],
    notes: [
      "The line at the top of the screen says whether an AI writes answers, and how many questions were put to it today. Without one, or past the day’s number, people are shown the closest pages instead.",
      "An answer from the AI is checked before anybody sees it: it must name the pages it is from, and every number, button and address in it must stand on those pages. One that does not is not shown, and its question is kept here.",
      "The AI is not told who asks, and it cannot look up a parcel, a load, a payment or an account. Email addresses and long numbers are taken out of a question before it is searched, sent or kept.",
      "In this console, Help answers you from the staff’s own help. A question of yours that finds no answer is kept here too, marked as asked by our own staff.",
      "A question is deleted after the number of days the screen says, counted from when it was last asked."
    ]
  },
  {
    id: "console-hazards",
    apps: [
      "console"
    ],
    title: "Road hazards: clearing a disputed hazard",
    summary: "Drivers report what is on the road. A driver saying a hazard is gone does not remove it: it keeps warning every driver until a member of staff clears it here, with a reason.",
    steps: [
      "Open Road hazards, under Waiting on you. Only staff who hold support see it.",
      "Each row: the hazard, what it measures, where, how many drivers saw it and how many say it is gone, and how long it has waited. “Open in a map” shows the place.",
      "Read “Say it is there” and “Say it is gone”: who said what, and their notes.",
      "Sure it is gone? Press “Clear this”, write under “Why is it being cleared?”, and press “Clear it”. It stops warning at once, everywhere.",
      "Not sure? Press “Keep it”: it goes on warning."
    ],
    notes: [
      "Everything in this list is still warning every driver. A dispute changes nothing on its own.",
      "Clearing is not deleting: the record keeps your name and reason, and a driver who meets the hazard again reports it afresh.",
      "A border reported closed is a country decision: the row says “Switch it off under Presence” — the Where we operate screen, for staff who hold administration.",
      "Reported before accounts were kept, only the note and the counts are there: ring the fleet before clearing it.",
      "The drivers’ photographs open only for staff who hold support, and only while the hazard waits here: once it is cleared, they are not opened from here again. Each look is kept under What staff opened.",
      "A hazard keeps the country of the driver who first reported it (their fleet’s, or its company’s where the fleet has none, or their own): it is listed, its photographs open and it is cleared only by staff who work in that country. One whose country is not known is for staff who work in every country."
    ]
  },
  {
    id: "console-disposal",
    apps: [
      "console"
    ],
    title: "Awaiting disposal: parcels nobody wants",
    summary: "Parcels the receiver gave up, or never answered about, still on a shop’s shelf. What happens to them is the law of the shop’s country, as its tick list under Where we operate says: the screen shows the list, that rule, and what closing one costs.",
    steps: [
      "Open Awaiting disposal, under Waiting on you. Only staff who hold support see it. Oldest first.",
      "Each row: the parcel, the shop it is at, its declared worth, what is owed to the shop, how long it has been held, and its country’s rule for goods nobody collects, or that there is none in force yet.",
      "Press “Close it”. Closing pays the shop for the slot it has been holding. Under a rule, the shop’s notice says what to do with the box: give it to the next driver for the hub, or keep it aside until staff collect it; and a parcel cannot be closed before its days after notice are over. With no rule in force, the box stays in its slot, its owner’s code still opens it, and it comes back to this list, marked “Kept on its shelf”, once the rule is in force.",
      "Write under “Under what rule?” the local rule you are applying, and press “Close it” again. Or press “Leave it”.",
      "A box closed under a rule that sends it to the hub stays on this list, marked “Closed · going to the hub”, with where it is: at the shop, with a driver, or kept at the hub. Once the hub has it and the rule’s days are over, do what the rule says, then press “Record what was done”, add a note if you have one, and press “Record as done”. Who and when are kept with the parcel."
    ],
    notes: [
      "The reason is kept for ever: somebody may have to answer for the parcel years from now.",
      "The network pays the shop for the slot.",
      "A box still at its shop a week after it was closed (or the days its country set on its tick list), with no driver collecting a bag there for its hub, is marked “No driver has taken it for” its hub “in” so many days, and you are told on your notices. Find a driver going to that hub and ask them to collect a bag there: the shop hands them the box when it scans their pass. The driver is told of the box on their own notices, once a day, while it waits where they collect.",
      "A box with its driver two days (or the days its country set) after the shop handed it over, and not yet scanned in at its hub, is marked “With” the driver “for” so many days, “not yet at” the hub, and you are told on your notices. Ask the driver to hand it in at that hub; they cannot end a shift while it is with them.",
      "A notice about one box or parcel opens this screen at its row: outlined, marked “This one”, and found for you on a later page. A notice about several opens the screen.",
      "Where the country’s rule is in force, the store that sent a parcel nobody collected is offered, on its bell, to have it brought home for what the journey and the shelf cost."
    ]
  },
  {
    id: "console-containers",
    apps: [
      "console"
    ],
    title: "Containers: reading an import",
    summary: "Containers shows goods on their way in, by sea or by air, the papers they need, and the agent appointed to clear them. Staff read over the network’s shoulder: these are somebody else’s papers, and nothing here is staff’s to act on.",
    steps: [
      "Open Containers, under Checks and approvals. Only staff who hold support see it.",
      "Find one with “Search”: its code, container number, goods, port or agent.",
      "Open it: the route, the agent, and how many of the papers asked for are accepted."
    ],
    notes: [
      "The importer records it, puts its papers on record and appoints an agent; the agent says what it needs and accepts papers. Both do so from their own sign-in.",
      "No tariff classification and no duty figure are shown: what a border asks for is the agent’s knowledge. Arrival dates are typed by hand."
    ]
  },
  {
    id: "console-reported-messages",
    apps: [
      "console"
    ],
    title: "Reported messages",
    summary: "Messages a driver, a shop or a store reported in a conversation about a load, and the dispute reports a party shared. The console never reads a conversation: a party chose to show these.",
    steps: [
      "Open Reported messages, under Waiting on you. Only staff who hold support see it.",
      "Each row: the reason, what was said, who said it, who reported it, and when.",
      "Below, the dispute reports: the messages a party chose and shared, with the load, who shared them and their fingerprint. A voice message has “Play”.",
      "Act on the person, not the message: a pattern across several reporters is what matters."
    ],
    notes: [
      "Nothing here removes anything. Conversations are never edited or deleted, so they can be shown if two people disagree.",
      "A shared copy is fixed and fingerprinted, so it cannot change after it was shared. The other side was told in the conversation."
    ]
  },
  {
    id: "console-pictures",
    apps: [
      "console"
    ],
    title: "Pictures for the pickers",
    summary: "The network ships a drawing for every option a person chooses between. Upload your own where the drawing does not match what arrives at your counters.",
    steps: [
      "Open Pictures, under Staff tools. Only staff who hold administration see it.",
      "Choose “Which vocabulary”: “Packaging”, “Truck bodies”, “Handling kit” or “Cargo nature”. The count says how many options are illustrated, and how many of them are yours.",
      "On an option, press “Upload”, “Use your own” or “Replace”, and choose a picture. It is scaled down before it is uploaded.",
      "To go back to the network’s drawing, press “Revert”."
    ],
    notes: [
      "Every picker that asks about that option shows it at once.",
      "An option with no picture is normal: its picker shows the words. The words themselves are not changed here."
    ]
  },
  {
    id: "console-hubs-needed",
    apps: [
      "console"
    ],
    title: "Where hubs are needed",
    summary: "A country’s zones on a map, coloured by how far their shops are from a hub or by their parcels; its hubs and how full they run; what the map suggests, each with its reason; and the hub list staff work through. It suggests; you decide. It never approves, moves or closes a hub.",
    steps: [
      "Open The companies, under Setup, open the country’s company, then Where hubs are needed. Only staff who hold administration see it. It needs the country’s zones in force.",
      "Switch between “Coverage” and “Demand”. The key under the map shows each colour and mark with its word beside it. Coverage: within reach of a hub, far (within twice that), or too far. Demand: the darker a zone, the more parcels in the last 30 days. Hover over a zone to read its own numbers and words; a hub that is down is a cross.",
      "Read the suggestions — “A hub is needed”, “An extra hub is needed”, “Too close”, “A gap on the road”, “A hub is a bottleneck” — each with its reason in figures.",
      "Under “How the hubs run”: the days full of the last 14, what each sorts a day, and the bags waiting for room.",
      "Under “The hub list”: every hub place — the hubs, the places the map suggests, and those you add with “Add a hub place”. Press “Fill in” to write its name, address, phone, email and status: open, negotiating or rejected, with why.",
      "Press “Copy an invitation link” and send it to a business you know there: it opens the hub sign-up with the place filled in. A hub that signs up through it turns the row to joined by itself."
    ],
    notes: [
      "Under “How far is within reach”, set how far by road a zone’s shops may be from a hub, for urban, rural and remote zones.",
      "Nothing is sent by itself."
    ]
  },
  {
    id: "console-sign-in-codes",
    apps: [
      "console"
    ],
    title: "Sign-in codes: the routes a code goes by",
    summary: "Every way a sign-in code reaches a phone and whether each is set up; and for each country the order the text routes are tried in, which are off, where codes go now, and the apps offered as the person’s own choice.",
    steps: [
      "Open Sign-in codes, under Setup, or from Connections with “See and steer each route on Sign-in codes”. Only staff who hold administration see it.",
      "Read each route — Africa’s Talking, Twilio, WhatsApp, Telegram, Truecaller — and its state: “Sending”, “Partly set up”, “Set up, held back on this test server” or “Not set up”, and whether “Delivery reports” are coming in.",
      "Under “By country”, each switched-on country: its routes in order, and the line saying which route codes go by now, and why if not the first.",
      "Press “Up” or “Down” to change the order, and “Switch off” or “Switch on” to take a route out or put it back. The last route on stays on.",
      "Under “Offered as the person’s choice on the code screen:”, press “Offer” or “Withdraw” for WhatsApp, Telegram and Truecaller in that country.",
      "Read each route’s last 7 days: tried, delivered, typed in, not delivered. Every change is listed under “Changes”, with who made it."
    ],
    notes: [
      "A route that will not take a code hands it to the next at once. Where a route sends delivery reports, a code still not delivered after a minute goes the next way too. The route that got a code typed in goes first for that number next time.",
      "WhatsApp and Telegram are never chosen for a person: they choose on the code screen. Truecaller confirms a number without a code, on Android phones.",
      "A route is set up in the server’s settings, not here: the screen says what each needs. One offered but not set up shows “Offered, not set up yet: nobody sees it”."
    ]
  },
  // 2026-12-31 — opening a country, step by step (OpenCountrySteps.tsx; the owner: "opening a country is next").
  {
    id: "console-open-country",
    apps: [
      "console"
    ],
    title: "Open a country, step by step",
    summary: "Seven steps take a country from nothing to open: how we work there, sign-ups, its rules, the company, its prices, a test with a few people, and the opening. Every change that opens something is asked for by one member of staff and approved by another. The steps can be left at any point and gone on with by a colleague.",
    steps: [
      "Open Where we operate, under Prices and places. Under “Open a country”, choose the country and press “Start”. A country somebody began stands in the list above it: press “Go on”.",
      "How we work there: “We only match” needs no company, “A local partner stands in for us” needs theirs, and “A company of our own” needs the most. You can begin with matching and go further later, by the same steps.",
      "Sign-ups first: people make their account before anything moves, so that shops, hubs and drivers are ready on the first day. You may leave it out. It cannot be done any more once goods could move there.",
      "What its law says: what happens to goods nobody collects and, where a company answers for them, whether a criminal record is asked. One of you fills it in with where the law can be read, another confirms it.",
      "The company: write its name and press “Create the draft”. What is still to do stands in a list, each line with whose it is: yours, a second one of you, its own administrator, or its terms. Press a line and the part it is done in opens. Put its papers on record and let a colleague look at each, press “Put these terms ready”, and give its administrator an account.",
      "Zones and prices: the same six steps as on the Prices page. Leaving them brings you back to the country.",
      "Try it with testers: put a few numbers on the test list and press “Ask for approval”. A colleague approves it from their notice. The real apps then work for those numbers alone. Send one real parcel from the first hand to the last.",
      "Open to everybody: read what happens when you press, and press “Ask for approval”. A colleague approves it, and the country is open."
    ],
    notes: [
      "Before each of these buttons stands what changes, for whom, from when, who is told, and whether it can be undone.",
      "Whoever wrote the terms that go out with a company cannot approve its switch-on. With two of you, the one who wrote the terms has to be the one who asks. It is said on the screen, and “Ask for it myself” turns it round in one press.",
      "A country cannot be kept to its testers with nobody on the test list: put somebody on it first. The last number taken off before the approval holds the approval up too.",
      "An exchange rate for the country’s money comes before goods can move, under Exchange rates. A company of ours cannot be switched on where the apps are not written in the country’s main language; matching can begin there.",
      "The address for visitors, the days a company is open and the number of its desk can only be written by the company’s own administrator, in its own console.",
      "Opened without a price card, parcels are priced by their distance on the direct route. The last step says so before the opening, and after it until a card is approved.",
      "To stop: Where we operate, the country’s Change, and a lower standing. One of you can do that at once, and whoever it stops is told. Taking sign-ups alone does not come back once goods could move."
    ]
  },
  {
    id: "console-zones",
    apps: [
      "console"
    ],
    title: "Zones: a country’s map of zones",
    summary: "A country’s company brings in its official areas once, groups them into zones in a draft, puts each zone in one of its price groups, and publishes the map from a date. Shops and hubs take the zone their pin lies in.",
    steps: [
      "Open The companies, under Setup, open the country’s company, then Zones. Only staff who hold administration see it.",
      "No zones yet? Under “Bring in your country’s areas”, choose the “Boundary file”, say “Where it comes from”, “Its licence” and the credit it asks for, and press “Bring them in”. Each area becomes a zone of its own in a draft. Where a first map is proposed, “Start from the proposed map” opens it as a draft instead.",
      "Under “Price groups”, name up to 8 groups in your own words and press “Save the groups”.",
      "On the map, tap areas to choose them, then “Move them” to a zone or “Make them a new zone”. Merge chosen zones into one, rename a zone, and put each in a group.",
      "Mark a zone under “What it is marked as”: “Island”, “No door delivery” or “Not served”.",
      "Press “Publish” with a date under “From”. Today means now; on a later date the map in force stays until then."
    ],
    notes: [
      "“Zones and prices, step by step”, at the top of the page, does the same in order: it opens the proposed map, says what to look at before you publish it, and goes on to the prices.",
      "Not served: no new parcel to or from it. No door delivery: parcels there are collected at its shops. Island: said beside its name. Each takes effect when the map is published.",
      "With a map in force, “Which hubs serve each zone” lists each zone’s hubs: every approved hub serves the zone it stands in, a hub may add neighbouring zones from its own app, and you add a hub to a zone or take one away.",
      "“Road map of hubs”: which hubs are stops on the road, which are local only, and which stops are neighbours. Press “Make the proposal”, change it, then “Confirm the road map”. Until it is confirmed, parcels go as they always have.",
      "A shop or hub in no zone is listed: check its pin."
    ]
  },
  {
    id: "console-prices",
    apps: [
      "console"
    ],
    title: "Prices: a country’s price card",
    summary: "Each country chooses how parcels are priced: one price for each size anywhere, or by distance, on the country’s zones. Six steps make the card in the right order, and a second person approves it. The steps can be left at any point and gone on with by a colleague.",
    steps: [
      "Open The companies, under Setup, open the country’s company, then Prices. Only staff who hold administration see it.",
      "Beside “Zones and prices, step by step”, press “Start”, or “Go on” where somebody began already. The zones come first: only prices by distance need them.",
      "Choose how parcels are priced, and press “Start the card”.",
      "Under “First: your own figures”, write what a carrier, a hub and a driver are paid in your money, and press “Save these figures”. Then “Fill in the prices” puts a price on every size, from what it costs with a part on top. Change each one you want different, and press “Save and go on”.",
      "Look at what a small, a medium and a large parcel leave, in a full bag and alone in one. Go back and raise a price that loses money in a full bag.",
      "Under “From when”, look at the days of notice. A country’s first card can start right away: “Set the notice to 0 days”. Press “Ask for approval”.",
      "A different member of staff gets a notice that opens the card, and approves it there, or presses “Give it back to be changed” and says what has to change. Every price is kept."
    ],
    notes: [
      "A card prices parcels from the day it starts, whichever way the country priced before. A parcel booked before keeps its price.",
      "Everything can be done on the Prices page itself too: “How parcels are priced here”, “Start a fixed card” or “Start a zones card”, “Save the card”, “Make it ready” and “Approve”. One zone or one pair of zones with a price of its own is set there.",
      "Where your regulator must clear a card first, the last step asks for the reference of the filing and of the answer.",
      "With no card in force, parcels are priced by distance on the direct route until one is approved.",
      "Under each price stands about what that parcel costs us in a full bag; a price below that says so.",
      "“How a card goes live”: whether your regulator must clear every card first, and how many days’ notice a new card needs.",
      "“Price and cost per pair of zones”, week by week: what the card priced each pair at, against what carrying it was planned to cost. A card in force is withdrawn with “Withdraw it”."
    ]
  },
  {
    id: "console-languages",
    apps: [
      "console"
    ],
    title: "Languages: reviewing the apps’ words for a country",
    summary: "Every phrase of the apps in English, in version 1 as written into the apps, and in your country’s version 2. You write your country’s own words where version 1 reads wrong, or keep version 1 as it is. Version 1 is never changed, and every step is kept with who made it and when.",
    steps: [
      "Open Languages. Only staff who hold the Languages role see it; a proofreader holds that role and sees nothing else.",
      "Choose the “Language”, and the “Country” you review: one you work in.",
      "Under “Which words”, choose “The apps’ words” or “Notices and emails”.",
      "Under “Which phrases”, choose all, not reviewed, reviewed, or in your own words — or search a word in either language, or a phrase’s key.",
      "On a phrase, press “Keep version 1”; or press “Write our own words”, write them under “Your country’s words (version 2)”, and press “Save as version 2”.",
      "Read every phrase shown with not reviewed chosen, and found nothing wrong? The button under them keeps them all as written, each with your name and the time."
    ],
    notes: [
      "Keep every placeholder in curly brackets exactly as the English has it; without it the screen shows a gap, and the phrase is not saved.",
      "Keeping in one go never replaces your country’s own words.",
      "Notices, emails and refusals reach their readers in your country’s words from the next one they get.",
      "Each phrase’s history lists every step, with who and when."
    ]
  },
  {
    id: "console-terms",
    apps: [
      "console"
    ],
    title: "Terms and notices: a new version, published by two",
    summary: "What everybody agrees to when they sign up: the terms of use, their data, and cookies. The general texts, and what a country’s law adds. A change is a new version, in six steps: one member of staff writes it, a different one publishes it.",
    steps: [
      "Open Terms and notices, under Setup. Only staff who hold administration see it. Each text has one row, and its button says what waits there: “See what is new” when a release changed the system’s text, “Write a new version” when nothing waits.",
      "Under “Where it stands”, choose what the new version starts from. “Take it as it is” takes the system’s text word for word. “Start from version …” takes the text in use, for a change of our own.",
      "Under “The text”, write it or paste it. “What stands out in this text” says what may be wrong: a place left open, a figure the system does not keep to, a part that is gone, the company of another country. Put right what has to be, look at the rest, and tick that you did.",
      "Answer “Where does the text come from, or who checked it?”: a lawyer and the day of their letter, a law, a decision of ours. The second person holds the text against it.",
      "Under “What people read about it”, say what changed in plain words. Everybody it is for reads this in their app.",
      "Under “Who agrees, and from when”, say whether something changes for the people who agreed before. “Yes, something changes” stops each of them at their next opening until they agree. Then choose the day: “At once”, or told 15 or 30 days ahead.",
      "Read what happens, and press “Send it to a second person”.",
      "The second person opens it from their notice, reads every change, holds the figures against where the text comes from, and ticks both. Then they press “Publish as version …”, or “Announce version …” when people are told ahead. Or “Give it back”, with what has to change.",
      "For a country’s own text, press “Write a country’s own”, and choose the “Country” and “Which document”."
    ],
    notes: [
      "You cannot publish a version you wrote. Publishing is for an administrator who works in every country; who that can be is said by name before you send it.",
      "A version that was announced starts by itself on its day. Until then the one in use counts, the page on the site says what comes, and “Take it back” stops it: everybody who was told is then told that it does not come.",
      "In the European Union, somebody who sells to people through us has to be told of changed terms 15 days ahead. The step says so when you choose less.",
      "Whoever wrote a version has a notice when it is published, announced or given back. Given back, “Go on with it” opens it again with every word kept.",
      "A text you began is kept in your browser until you send it.",
      "The system’s text never replaces the version in use by itself. Sent as it is or changed first, it is published by a different member of staff, like any other.",
      "The general texts, under “For everybody”, are shown to staff who work in every country, whichever country is chosen at the top. Staff of one country see that country’s own texts.",
      "Every version is kept, under “In use”: “Compare with the one before” shows what changed, word by word.",
      "A country’s own text adds to the general one, never replaces it: everybody in that country agrees to both.",
      "A text that names a company not switched on yet is published by the approval that switches the country on."
    ]
  },
  {
    id: "console-money",
    apps: [
      "console"
    ],
    title: "Money: a company’s payouts and money coming in, and the network’s ledger",
    summary: "What a company holds, what it owes, and paying the people it owes it to. Nothing on this screen moves money by itself: a run raises payouts, a second member of staff approves each to its rail, and only the rail’s answer changes the books.",
    steps: [
      "Open The companies, under Setup, open the company, then Money. Only staff who hold the money role see it.",
      "Read the top first: “Cash held”, “Owed to everybody”, “Cover (held − owed)” and “Credit out with shops”.",
      "Payouts: the system raises a run every morning on the company’s own clock, and emails the money staff when it has payouts in it; or press “Run today’s payouts”. A run skips anybody the cover cannot carry, and says who and why.",
      "Each payout raised by one member of staff, or by the morning run, is approved by another with “Approve and send”. By M-Pesa its answer marks it paid or failed by itself; paid by hand, or left without an answer, press “Say what became of it”, and the steps take you past the statement.",
      "The network’s ledger, under Money and figures, is no single company’s: every country’s money as it moves. Under it, a line counts the closed fleets still owed money; press “Show them”. Each shows its country, what it is owed in its own currency, and since when it closed. Press “Propose final settlement” and say why. A different member of staff who holds the money role presses “Approve and pay”; it is paid once, through the country’s payout rail, to the destination on record. Either may press “Decline”, with why.",
      "Under “Money coming in”: each top-up a shop or a store asked for, with the reference it quotes. Press “Confirm from a statement” and give the “Provider reference” and “What actually arrived”; or “Nobody paid it”, or “It came back”.",
      "Under “Money we cannot put a name to”: a payment with no reference, or one nobody waits on. Press “Find whose it is”: the steps open in place of the page. The next article goes through them.",
      "Under “Paybill payments M-Pesa has not confirmed”: look for each on the M-Pesa statement, and press “On the statement — credit it”, or “Not on the statement — refuse” with why."
    ],
    notes: [
      "A shop asking to top up moves nothing: its balance changes only when the provider confirms the payment, at the amount it confirms.",
      "A shop taking out what it earned is tagged “A shop takes out what it earned”: the morning run raises it like any payout, and it is approved with “Approve and send”. Before that, “Refuse” puts it straight back into the shop’s balance, and the shop is told. A payout stopped before it was sent — refused, put back or passed by on three mornings — reads “Cancelled”, with who stopped it; one the shop called back itself reads “Called back by the shop”. Either way no money left, and it is never counted as a failure. “Failed” is only one the rail could not pay. Whether a company’s shops may take money out is set on Rates, under “Shops take out what they earned”: proposed by one administrator, approved by another, switched off by one at once.",
      "Under “Shops’ take-outs waiting to be paid”: each take-out a shop asked that is not yet paid, where it stands, and why a morning run passed it by. One passed by on three mornings goes back into the shop’s balance by itself, and the shop is told. “Put back” returns one now: give why, and press “Put back into the balance”; one person is enough. The shop reads your reason as you write it, on that take-out in its app. One already sent is left to the rail’s answer. Until it is sent, the shop may also call it back itself.",
      "The least and the most one take-out may be are set on Rates, in the same fold, under “The least and the most per take-out”: they start at what one payment of the country’s way carries (M-Pesa: 10 to 150,000 shillings), and are changed as switching on is, proposed by one administrator and approved by another.",
      "While Money is open, it reads itself again when a payout or a shop’s take-out of a country you work in changes: approved, paid, refused, or called back by the shop. Anything else stays as you opened it until you press Refresh. A take-out not yet sent says the shop may still call it back.",
      "Each night the server checks every shop’s take-out against its payout. One still saying asked while its payout was paid, refused or came back is put right, the books first, and the shop is told as it would have been. Above “Shops’ take-outs waiting to be paid”, a line then says on which day and how many, tagged “Brought in line”, for a week. Staff who keep the money in that country are told once, on their own, and “Open” in the notice opens Money at that company with the line marked “This one”. It means the server stopped between the payment and the take-out, or a step after a payment broke: if it comes back, tell whoever runs the server.",
      "“Invoice details missing” lists whoever the chosen company pays for work this month or last, whose invoice (made by us on the 1st) lacks an address or a VAT number: a hub, a courier, a fleet, a shop or a partner. In the last five days of a month each is reminded once, in its own app, by day on its country’s clock, and the notice opens the form. Staff who keep the money in that country are told the same day how many were reminded, and again two days before the month ends how many are still left; “Open” in the notice opens this list. Call whoever is left. The party fills it in itself: one without a VAT number saves its details without it, and is not asked again. Whoever joins now fills it in before it starts (the country’s tick list, “Self-billing: invoices for those we pay”), so the list is for those who were let in before that, or where it is off. A partner’s details are its company record, which staff change. Nothing is asked where the country’s tick list has self-billing off, or where the tax office takes each invoice itself, as in Kenya.",
      "Money that cannot be matched is recorded and deliberately not posted: a guess in the books is worse than a hole in them.",
      "A large sum is credited by two of us, also when you confirm it from a statement or find a held payment on M-Pesa’s: it then stands under “Waits for a second person”, and somebody else opens it, finds the receipt on the statement and presses “Yes, credit it”. Each country sets what is large in its tick list, under “When two of us look at a payment”; until it does, it is about 100 US dollars.",
      "The morning run never pays a fleet whose account closed: what it is owed is held for its final settlement. The one who proposed it can never approve it, and a second approval does nothing. With no payout destination on record, or in a country that does not pay out yet, it is refused and the money stays held. The fleet’s staff history keeps who proposed it, who approved or declined it, and why; the fleet is told in its bell and by email, without a staff name. You see only the closed fleets of your own countries.",
      "“The network’s own ledger” lists every fee, top-up and payout recorded; “Show all …” shows them all.",
      "Kenya: “Tax invoices (KRA eTIMS)” lists every sale and every sale given back, as KRA knows it. “Send again” resends one KRA refused; the invoices after it wait until it goes."
    ]
  },
  // 2027-01-01 — whose a payment is, step by step (screens/NameSteps.tsx; backend hand-credit.types.ts).
  {
    id: "console-naming",
    apps: [
      "console"
    ],
    title: "A payment that came without a name",
    summary: "Somebody paid, and no reference says who. Four steps find out whose it is, how we know, and credit it: by one of us for a small sum, by two for a large one.",
    steps: [
      "Open Money. Under “Money we cannot put a name to”, press “Find whose it is” in the row of the payment.",
      "“What came in” shows the sum, when it came, what they typed and why it has no name. You see only how the number on the receipt begins.",
      "“Whose it is”: those who asked to pay stand there with what speaks for each. Not among them? Look for the shop or store by name.",
      "“How we know”: call them, and let them read out the number on their receipt. Type it, and the screen says whether it is the number of this payment.",
      "They typed it in their own app themselves? They stand first under “Whose it is”, and “They typed the number in their own app” is chosen for you. A picture they sent stands under it.",
      "They have no receipt any more? Choose “We know it in another way” and write how. A second person then looks at it too.",
      "Read what happens, and press “Yes, credit it”. Above the sum the country set it says “Ask a second person” instead.",
      "Asked as the second person? Open it from your notice, look at it yourself, tick that you did, and press “Yes, credit it”. Something wrong? Press “No, not this” and write why."
    ],
    notes: [
      "Never tell anybody how the number begins, or help them with a part of it. Whoever paid can read the whole of it; somebody who guesses cannot.",
      "“The payment says so itself” is there only when the reference they typed is one or two signs away from theirs and the sum is exactly what they asked to pay.",
      "Nobody of ours? Send it back first, with the provider or the bank: the console sends no money. Then choose “Nobody of ours” and type the number on the receipt of what you sent back. A second person finds it on the statement.",
      "Credited to the wrong shop? Open “Given a name afterwards”, press “Take it back” and write why. The shop reads that it was credited by mistake, and the payment waits for a name again.",
      "A shop or a store can find its own payment: “Top up”, then “I have paid, and it is not here”. Up to the sum the country set it is credited at once. One of us looks first when the sum is larger, when the reference is somebody else’s, when another one typed the same number, when it was taken back before, or when we stopped the shop.",
      "“Paid, they say, and not here” lists numbers that no payment has: typed a day ago or longer, or sent with a picture. Look for them on the statement. Found? Press “Confirm from a statement” there. We forget a number after 30 days.",
      "Not on the statement? Press “It is not on the statement”, choose what you found and press “Tell them”. They hear it in their own app, with what they can do. Should it arrive after all, it is credited all the same.",
      "A picture helps you look and is never the proof: anybody can make one. Nobody is credited on a picture. Somebody sends you one in WhatsApp? Ask them to add it in their app, under the number on their receipt: there it stands with the payment, and not on one of our phones.",
      "Whoever asked for a second person can take the question back as long as nobody decided.",
      "What you wrote is kept for thirteen months. Who was credited, and who of us decided, stays with the books."
    ]
  },
  {
    id: "console-cases",
    apps: [
      "console"
    ],
    title: "Cases: what is on fire",
    summary: "Every automatic flag is a case: take it, note what you did, close it with a reason. One nobody takes in time is escalated; one whose flag goes away closes itself.",
    steps: [
      "Open Cases, under Waiting on you. Only staff who hold support see it. The most pressing come first: escalated, then nobody’s, then the most severe.",
      "Choose “Live”, “Taken” or “Closed”, and under “Which kind of case” one kind to work through, or “Every kind”.",
      "The list is a table: “Priority”, “Case”, “About”, “Open for” and “Who has it”. The headings stay in place while you scroll the list. Press a case’s name to open it under the list: its row is marked with a bar at its start, and the case’s name stands over what opened. “Close” puts it away.",
      "Open a case and press “Take it”: it is yours. “Let it go” hands it back.",
      "“Who to call” lists the people of the load, the parcel or the bag: the driver, the fleet office, the sender, the shop, the hub or the contact at the delivery. Press “Show the number” beside one: the number stands there, and “Call now” dials it on a phone. A case nobody had becomes yours.",
      "After the call, press what the driver said: “Within the hour”, “Later today”, “Tomorrow” or “Delivered already”. A time is told to whoever sent the load, and the case closes; it comes back two and a half hours after that time if nothing more is heard. “Delivered already” asks the driver to record it in the app: only the driver can. Nobody picked up? Press “No answer”.",
      "“Ask the driver in the app” sends a notice that opens the load, once in 30 minutes. “Consignment note” shows the load’s papers, and “Open the load” its record.",
      "Write under “What you did or found” and press “Add the note”.",
      "Has somebody of this case to stop working? Under the numbers, “Stop somebody” opens the steps with the people of this case to choose from, and the case already filled in. Only staff who hold vetting as well see it.",
      "To close it, press “Close with a reason”, write “What was done”, choose when to “Look again”, within a week, and press “Close the case”. If the flag is still there then, a following case opens.",
      "Closed bags waiting long for a driver: the case lists its bags. Press “Choose a driver”, then “Offer it” beside a driver near with room. “Not now”, or no answer in 20 minutes, passes it to the next nearest.",
      "Bags kept aboard after a shift: a driver may end a shift with bags still aboard by choosing why (a run over several days, a breakdown, the hub or shop was closed, another reason, with a few words). The case’s “Bags kept aboard” lists each bag, its parcels, the reason and the driver’s own words, its next place and when it is chased. A bag on a local run is chased from 08:00 the next morning; one on a run over several days once its planned arrival has passed; a shift ended by staff, or with no reason, within 30 minutes. Call the driver, and if the bag cannot go on, offer it to another driver as above."
    ],
    notes: [
      "The list shows the most pressing only: pick a kind to see all of it.",
      "A case that closed by itself, with nothing anybody did on it, is kept for 30 days; one somebody worked on is kept.",
      "Under “What happened”, every step on a case is on a line of its own, with its time and who did it. The times are on your own clock.",
      "“Nobody” with the tag “Escalated” is a case no one took in time: 1 hour for critical, 4 for high, 24 for medium, 72 for low. The tag carries a square: act on it first. Critical and high are also told at once to the staff who hold support in that country.",
      "“Load not arrived”: a load past the time it was expected. An hour after that time the app asks its driver whether it is delivered, later on a long trip. Two hours on without an answer, whoever sent it is told and the case opens. Call the driver under “Who to call”. The case closes by itself once the load is delivered, or once the driver says when it comes, to you or in the app.",
      "“Load without a driver”: a load no driver takes. It opens a day before the load is to be picked up, or, with no day named, after a day with the drivers; its sender is told at the same time. “Fleets that can carry it” lists the active fleets of the country it is picked up in with a vehicle that fits, the one with the nearest office first. Call one and give it the code of the load. A driver finds the load in the Driver app by its code; the office finds it in the Fleet app, under “Dispatch” with “The whole market”, for a driver who is on a shift. Only the sender can change what the load pays or its day, or take it back: call the sender when the fleets say that the price or the day is the trouble. The case closes by itself once a driver has the load, or once its sender changes it or takes it back.",
      "Each number you open is noted in the case with your name, never the number itself. A sender who is a person and not a business has no number there: they and the driver write to each other in the app.",
      "A driver on a break is not rung by a notice, and one who has not switched notices on gets it only when the app is open: the page says so. Call instead.",
      "Goods held for tampering: the parcel, bag or load, what was found, its photographs and its trail open for staff who hold support in its country, who may also release it. The photographs stay with it after it is released, because a claim may follow; each look is kept under What staff opened."
    ]
  },
  {
    id: "console-joining",
    apps: [
      "console"
    ],
    title: "Joining the network: shops, drivers and hubs",
    summary: "Shops, drivers and hubs waiting to be let onto the network, riders’ ID photos, drivers’ new badge photos, and fleets being set up. Until somebody decides, they wait.",
    steps: [
      "Open Joining the network, under Checks and approvals. Only staff who hold vetting see it. The number beside it counts what waits for you.",
      "Shops, drivers and hubs: each row says who asks and how many papers they sent. Press “Check and decide”. The steps open in place of the list: “Who it is”, “The licence”, then “The place” for a shop or a hub, or “The criminal record” for a driver whose country’s law asks it, and “Decide”. Each photo stands beside what they told us; tap it to see it large. Only staff who check papers in that country see the photos, and the photo of the ID card is deleted when you decide, either way.",
      "Who it is: say whether the name on the card is the name they gave us, and type the last four signs of the number on it. You read whether they are the same; the number itself is never shown. Say whether the card is still valid: some cards have no last day on them. A hub gives no person’s name at sign-up: there you say whether the photo is the ID card of a person, and can be read.",
      "The licence: say whether it is theirs, and type its last day as you read it on the photo. For a driver that day counts from then on, and not the one they typed. With a licence that has run out nobody comes in: the papers go back.",
      "The place: say whether the photos show the shop or the hub at the address it gave. One that is still “Placed from its address” cannot be let in until it drops its own pin, in its own app. Its papers can go back meanwhile.",
      "Driver applications: new drivers on a motorcycle or anything larger, and drivers in no fleet who ask to ride for themselves. Where the law of the driver’s country asks it (its tick list under Where we operate), tick “I have cleared the criminal-record check” once you have seen it yourself; elsewhere there is no such step.",
      "Decide: where everything is as they told us, press “Let them in”: you alone decide. Where something is not, choose “Back to them”: words that say what is the matter and what to send stand ready, and they read them as you leave them. Or choose “In all the same”, write why, and press “Ask a second person”: a colleague who checks papers in that country is told, and decides.",
      "A photo you cannot read: press “I cannot read this photo” under it, and the papers go back with a request for a new one. “Send the papers back to them” is there before you are through too, for anything no question asks about. Sent back, every photo is deleted, and they send new ones from their own app.",
      "“Waits for a second person” lists who waits for a colleague. Behind a link under it stands whom two of us let in, with what was not the same and why: kept for 13 months, or until the account of that shop or driver is closed.",
      "Declarations missing: shops, hubs and drivers let in before their country’s law asked a criminal record, whose tick list asks it now. Nobody is stopped by it, unless the country’s tick list says new work waits for it. A shop’s or a hub’s owner is asked on their bell, and declares it on their app’s home screen with one tick; the row says when they were asked, and goes once they have. Not declared 14 days after the ask (or the days the country set on its tick list), the owner is reminded once. A driver who rides for themselves is checked by you, as at joining: press “I checked their record”, then “Yes, record checked”; your name is kept on the driver, never shown to them. A fleet’s driver is not on this list: their own fleet office checks the record and ticks it in its Fleet app, as at registration, told once on its bell and reminded once after 14 days; the console refuses you that tick. Still unchecked 30 days after the office was asked, the fleet office itself becomes a line here, in the drivers’ country: its name, how many drivers, and how many days since it was asked, with “Call the office” and “Show the fleet” (its row under Fleets, brought into view and marked “This one”). Chase the office: the tick stays theirs. The office is told on its bell, for each driver, that you were told; the bell opens that driver’s record check in its Fleet app. Your own notice about one office opens its line here, marked “This one”. Anything here more than 30 days (since the owner or the office was asked, or the courier was listed) is told to you once in your notices. Each of these days is the country’s own where it set them on its tick list; 14 and 30 otherwise. Where a country’s law asks no criminal record of drivers, nothing about it is kept at all.",
      "Hub applications: hubs that signed themselves up and sent their papers: the licence, the ID of the person who answers for the hub, and the premises. Until one is let in, it sorts nothing and nothing is routed to it.",
      "Every picture on this screen, a rider’s ID photo and a badge photo included, opens only for staff who check papers in its country, and only while it waits for a decision. Each look is kept under What staff opened. A picture that will not open says so in words: it may have been decided already.",
      "Addresses changed: approved shops and hubs that typed a new address. Each keeps working while it waits here. Read the address before and now, and the map with its own pin beside where the new address places it; where the two are far apart, call the place and ask which is right, or press “Ask for a pin”: the place is sent a notice in its own language that opens its map in one tap, and the row says when you asked. Asking again waits a day: before then, the console says when it was last asked. Once it has dropped its own pin since the change, the row says so and there is nothing to ask; when it drops it after you asked, staff of its country who vet places are told at the next hourly notice. Press “Looked at”: it goes off the list, and the place’s “History” says when, and by whom.",
      "Shop hours and closures: a shop is open at least 5 days a week, at least 8 hours on each of them, to join and to stay. A shop’s row in the queue says whether its hours meet that. Below the queue, “Shop hours and closures” lists every approved shop whose hours fell below it, and every closure a shop planned that is still to come or going on: its days, when it was planned, “short notice” where it was planned fewer than 14 days ahead, and why in the shop’s own words where it gave a reason. Nothing there is a hold: the shop keeps working and is never closed by itself. A shop below the hours was told on its bell, with its hours a tap away; call it if it stays there. Staff of the shop’s country who vet places are told of each at the next hourly notice."
    ],
    notes: [
      "Riders’ ID photos, badge photos and fleets are on this screen too; their own help says how to decide them.",
      "A closure is the shop’s own: whole days, planned from its Shop app, 21 days in a row at most and 42 days in a calendar year (the owner, E11), shortened or called off there. Closures with fewer than 7 open days between them count as one stretch for the 21 days; a closure across New Year counts its days in each year; “Close for now” is not a planned closure and is not counted. The row says how many closed days the shop planned this year, of the 42. A closure over either limit is refused to the shop before anything is kept, saying what is left. While it is closed no new parcel names it, the receivers of the parcels on its shelf, and of those on their way that are due there while it is closed, are told the days by notice and email (never by text), and their free days do not run; the days are given back when it opens again, once, even where a closure and “Close for now” overlap. No driver is offered or given its bags to collect while it is closed. Senders see the days, never why. A closure is deleted 90 days after it ended.",
      "The queues are searched and paged: a reason or a date you started typing stays while you search or turn the page.",
      "A shop is told 30 days before its licence runs out; 14 days after it lapses, no new parcel can start there until a renewed one is recorded."
    ]
  },
  // 2026-12-05 — a badge photo any time, compared with the driver's ID before any counter shows it (the owner: "Improve as recommended").
  {
    id: "console-badge-photos",
    apps: [
      "console"
    ],
    title: "Badge photos: a new face for a driver’s badge",
    summary: "A fleet office, or a courier for themselves, can send a new badge photo at any time, with a photo of the driver’s ID. Every counter shows the badge photo before it hands a driver anything, so no counter shows a new face until a member of staff has compared it with the ID here.",
    steps: [
      "Open Joining the network, under Checks and approvals. Only staff who hold vetting see it. “Badge photos” lists each driver waiting, who sent the photo, and when.",
      "Open the photos under “What was sent: the new face, then the ID”, and the face counters show today under “What counters show now”.",
      "Look that the face is the face on the ID. Type the ID number under “The ID number, as you read it on the photo”, reading it off the photo, never copying it from the driver’s record. Press “Same face: accept”. A number that is not the one the driver signed up with is refused, and nothing changes. If the ID card was renewed, its number is new: see the next step.",
      "A renewed card: with the new number typed above as you read it on the photo, press “The card was renewed”, then “Read the renewed card’s number”. A second, different member of staff opens the same driver, reads the number on the photo, types it and presses “Record the new number”: the same number is then recorded in place of the old one, and the old card’s number is no longer kept. Then accept the photo with it. If the second reading differs, read the card again; if you are sure, press “Put my reading in its place”, and somebody else reads it too.",
      "Not the same person, or the ID cannot be read: press “Not the same person”, write under “Why not: whoever sent it is shown this” what was wrong and what to send instead, and press “Send it back”.",
      "Said not to be them: a driver who presses “This is not me” under the photo counters show takes it off every counter at once. They are listed under the badge photos with that photo and the day. Call before you decide: under the photo, press “Call the driver” for a courier, or “Call their office” for a fleet’s driver, then “Call now”: your phone or computer dials the number, which is never shown. On a computer with no app for calls nothing opens: open the console on your phone and call from there. Then press “It is them: put it back” or “Take it off”, write why, and press “Put the photo back” or “Take the photo off”. The driver and their office are shown your words.",
      "Take a badge photo off at any time, when a counter, a fleet office or a driver tells us the face on a badge is not right: under “Take a badge photo off”, type the badge number and press “Find”. The photo counters show opens, for staff who check papers in the driver’s country, while it is the photo shown; each look is kept under What staff opened. Write why under “Why it is taken off” and press “Take the photo off”.",
      "Before you decide, press “History” under a driver: what was done to their badge photo, newest first, with when, by whom and why. It is read again each time you open it.",
      "ID numbers that were not theirs: a driver is listed when counters with no badge photo typed an ID number that is not the one they signed up with three times in a day. The row says how many, since when, and where each was typed: a shop or hub by its name, or SeeBuyGet staff. Look into it: call the shop or hub, and the driver or their office: in the row, press “Call the driver” for a courier, or “Call their office” for a fleet’s driver, then “Call now”, as under a photo said not to be them. Open “History”. Then press “Looked into”, write under “What you found or did”, and press “Take it off the list”.",
      "If the badge may be in somebody else’s hands, stop it while you look: press “Give the badge a new code”, write under “Why the badge gets a new code”, and press “Give a new code”. The code and QR code on the driver’s phone stop working at once; the driver opens “Show my badge” again for the new ones. The row then says when, and by whom, so nobody gives it another without knowing.",
      "If the driver must not drive while you look, stop them: in their row under “This is not me” or under ID numbers that were not theirs, or under the badge found with “Find”, press “Stop this driver”. Six steps do it with you: see “Stopping a shop, a hub, a driver or a fleet”. The driver is then listed among the drivers stopped by staff, the longest stopped first, with the call button and “History”; “See the stop” opens the stop, where you let them work again or keep it.",
      "A shop or hub can type numbers that are not the driver’s for many drivers, one or two each, which no driver’s own count shows: a counter that does not read the card, or one handing parcels to people who are not the drivers. Such a shop or hub is listed under the drivers when the ID numbers typed there for five or more different drivers in a day were not theirs, and those drivers were at least one in four of the drivers whose number was typed there that day: a busy hub is not listed for a few slips among many. The row says its name, how many drivers, and since when, and of how many drivers checked there on the day you were told; never the numbers, never which drivers. What one of us found there before is under the row, the latest first. “History” shows every step kept with it, newest first: when staff were told and of how many drivers, who looked into it and what they found, and who looked its number up to call it. Look into it: press “Call the shop” or “Call the hub”, then “Call now”, and ask how it reads the ID card; its number is looked up only then, and the look is kept with the shop or hub under your name. Then press “Looked into”, write under “What you found or did”, and press “Take it off the list”.",
      "A shop or hub leaves that list once looked into, but what is kept with it stays. Under “Find a shop or hub”, type part of its name under “Part of its name” and press “Find shops and hubs”. Each shop and hub whose name has every word you typed is listed, with how many steps are kept with it and the day of the latest, or that nothing is kept. Only the countries your lists show are looked in: the one picked with Country, at the top of the console beside your name, if you picked one. Press “History” under one with steps kept to read every step, as on the list. One still on the list says so: call it and look into it there."
    ],
    notes: [
      "Either way the photo of the ID is deleted at your decision; a face sent back is deleted with it.",
      "Accepted: every counter shows the new face from then on. Whoever sent it is told. The driver is told too: a fleet’s driver is told their badge photo was changed, so they can say so if it is not them.",
      "A photo taken off is deleted at once, and counters see the driver’s name and plate only until a new photo has been compared with the ID. Meanwhile counters ask for the ID card or passport the driver signed up with: the driver is told to carry it, and their fleet office if they have one. A photo put back is shown again, and “This is not me” no longer takes it off: a driver who still says so writes from the help’s “Write to us”, and it reaches Messages.",
      "Nobody is shown the number another member of staff typed: the list says only who read a renewed card, and when. Whoever read it cannot record it alone.",
      "A courier’s number is looked up only when you press “Call the driver”, and only while their “This is not me” waits, while they are listed under ID numbers that were not theirs, or while they are stopped; each look is recorded against your account. A fleet’s driver is called through their fleet office, never on their own phone: SeeBuyGet contracts the fleet. When no number is held, the button says so. Under a photo said not to be them, and for a driver stopped, the reason you write is then how the driver and their office hear from us; under ID numbers that were not theirs, nothing you write reaches them, so ask at the counters where the numbers were typed.",
      "The history keeps every step: a photo sent with the papers or sent later, accepted or sent back, “This is not me”, taken off or put back, a renewed card’s number read and recorded, each number looked up to call, and a driver stopped from driving or let drive again. It holds no number and no photo, only staff see it, and it is deleted when the driver closes their account.",
      "A driver who says the photo is not them, and a renewed card waiting for a second reading, are told to staff at once, even with the console open; the help about notices says how.",
      "With no badge photo, a counter is told to compare the face and the name with the driver’s ID card, passport or driving licence, and may type the number of the ID card or passport the driver signed up with: it is told only whether that is the number on record. Nothing typed is kept, and a BSN is refused before it is compared. A renewed card’s number does not match until two of us have recorded it, as in the steps above.",
      "A number that is not the driver’s is counted against them for a day from the first, with where it was typed, never the number and never who at the counter typed it. The right number typed at the same counter within the hour takes that counter’s misses back, as slips of the finger. At the third in a day the driver is told, and their fleet office if they have one, once that day, with where the last was typed, and the driver is listed here; more that day are added to the row. What you write when you take it off the list goes in the history, and counting starts again from nothing.",
      "A new code for the badge: the driver is told, and their fleet office if they have one, but not why: what you write goes in the history. Only a driver on shift has a code to replace; the next shift starts with a new one of its own. The history keeps each new code given, with when, by whom and why, and never the code.",
      "Each shop and hub counts too: the different drivers a number typed there was not theirs for, for a day from the first. Numbers typed by SeeBuyGet staff count against the driver only. At the fifth different driver, when they are at least one in four of the drivers whose number was typed there that day, staff are told the shop’s or hub’s name, how many and of how many, once that day; each driver is counted once, so typing one driver’s right number again and again does not change the share; more drivers that day are added to the row. The shop or hub is not told. What you write when you take it off the list is kept with the shop or hub, its latest 20 steps, which only staff see, and counting there starts again from nothing. When a driver closes their account, nothing kept there says it was them.",
      "A stop does not go by itself: taking a case off its list, a new code or an accepted photo does not lift it. On the day it names, one of us looks again and lets them drive, or keeps it with a reason. While stopped, a driver can still send a badge photo and papers; their fleet’s roster and plans leave them out. Who stopped them, and who let them drive again, is kept in the history only: the driver and their office see the reason, never the name."
    ]
  },
  // 2026-12-05 — what is counted when a code is typed wrong, for when a shop, a hub, a fleet or a driver asks.
  {
    id: "console-wrong-codes",
    apps: [
      "console"
    ],
    title: "Wrong codes: badges, stickers and bag tags",
    summary: "A driver’s badge, a vehicle’s sticker and a bag’s tag each carry a QR code and a code to type. Wrong codes typed are counted, so nobody can guess their way to a vehicle or a bag. What is counted, and what happens at each limit, for when somebody asks.",
    steps: [
      "A driver’s badge: five wrong codes for one shift give the badge a new code and a new QR code at once. The driver and their fleet office are told where the codes were typed; the driver opens “Show my badge” again.",
      "A shop’s or hub’s sign-in: after ten wrong badge codes within 24 hours of the first, it takes only a scanned badge until those 24 hours are out. Each person who signs in as themselves is counted on their own. The place’s own sign-in is one count for everybody who shares it: when it reaches ten, the owner is told, and the notice opens People at the counter or People on the floor.",
      "A vehicle’s sticker or a bag’s tag: five different wrong codes (check codes typed, or the QR code of an old sticker or tag scanned) close typing its number, for everyone, until its QR code is scanned again. The bag is not held for it. Whoever holds the bag, or the vehicle’s owner, is told, with who typed the fifth."
    ],
    notes: [
      "A slip is never counted: a code with one character wrong, or two side by side swapped. It is refused in the same words as any wrong code, so a guesser learns nothing from it.",
      "The same wrong code typed again is counted once: a badge’s by the same person for the same shift, a sticker’s or a tag’s by anybody.",
      "A member of staff typing a badge code is counted under their own name, and named to the driver as SeeBuyGet staff.",
      "Scanning the QR code shown now always works: the limits stop typing, never a scan."
    ]
  },
  // 2026-12-05 — in the Netherlands an ID number is the card's own, never the BSN (the owner: "In the Netherlands it is
  // recommended not to share bsn as it is used for identity fraud").
  {
    id: "console-id-numbers",
    apps: [
      "console"
    ],
    title: "ID numbers and photos of an ID: never a Dutch BSN",
    summary: "In the Netherlands a company may use the citizen service number (BSN) only where a law asks for it, and none asks for it here. So an ID number for a Dutch registration is the number of the ID card or passport, and a photo of an ID never shows the BSN. The same holds for what you type.",
    steps: [
      "Reading an ID number off a photo (a badge photo, the card in an ID dispute) or typing a fleet owner’s: type the card’s or passport’s own number. On a Dutch card or passport it is nine letters and digits and starts with two letters. A number shaped like a BSN is refused, and nothing is compared or kept.",
      "Only where you read it yourself off a card or passport from another country: tick “This is the number of a card or passport from another country” and press again.",
      "A photo of a Dutch ID where the BSN can be read: send it back, and write why: cover the citizen service number (BSN), for example with the government’s free KopieID app, and send it again.",
      "Never write a BSN anywhere: not in a reason, a note or a message."
    ],
    notes: [
      "The rule is “Netherlands: no citizen service number (BSN)” among the national rules. It cannot be set aside: the law allows a BSN only where a law asks for it.",
      "No ID number is shown beside a name in public, and the console never shows a typed number back: only whether it matched."
    ]
  },
  {
    id: "console-papers-plates-licences",
    apps: [
      "console"
    ],
    title: "Papers: plates nobody answered about, and shops’ trading licences",
    summary: "Two lists on Papers: a vehicle somebody says they bought whose owner did not answer, and the dates shops’ trading licences run to.",
    steps: [
      "Open Papers, under Checks and approvals. Only staff who hold vetting see it.",
      "Under “Plates nobody answered about”, each row: who says they bought it, the owner, when they asked, and when it last went out on a shift.",
      "Press “Decide”. See whether it went out since it was asked. Press “Take it off the owner’s vehicles”, or “Leave it”, with a reason: both are told.",
      "Under “Shops’ trading licences”: a renewed licence a shop sent comes first; then shops whose new parcels have stopped, those in their grace, those running out, and those approved before a date was asked.",
      "Open one: the licence is shown beside the date field. Type the last day under “Valid until”, as written on it, and press “Record the date”. Or press “Send it back”, write why, and press “Send it back and tell them”."
    ],
    notes: [
      "Two readings of one licence that disagree — the shop’s and yours — are pointed out before you save.",
      "Each plate is decided in the country of the vehicle.",
      "A shop’s licence photo opens only for staff who check papers in the shop’s country: a renewed one while it waits for you, the one its date was read from while it is on record. A fleet’s own papers open the same way, in the fleet’s country. Each look is kept under What staff opened."
    ]
  },
  {
    id: "console-partner-money",
    apps: [
      "console"
    ],
    title: "A partner company’s money and its people",
    summary: "On a partner company’s Money page, staff read what it owes its shops, hubs and drivers, keep its payment account, look at checks on its figures, and pay what we owe it week by week. Its people in the Partner app are on its People and sign-ins page.",
    steps: [
      "Open The companies, under Setup, open the partner company, then Money.",
      "“What the partner owes”: what it owes in all, what it owes each shop, hub, courier and fleet, and every step, newest first. Read only: the partner pays.",
      "“Its account and its payment key, step by step”, at the top, says whose turn it is and opens the steps: its bank account, what its counters take, the key it pays with, real money, and our fee. “Payment account” lower on the page shows where each of them stands, and every payment.",
      "“Checks on the figures”: findings of the fixed rules, every hour, and of the daily AI review, each with why in figures. Press “Looked at”, with what you found. “Review now” runs the AI review at once.",
      "“People in the Partner app”, on the company’s People and sign-ins page: add a person by the number they sign in with and a name, and press “Add”. “Take out” removes one. The person taken out is told in their bell and by email that SeeBuyGet staff took them out, with the SeeBuyGet office of the partner’s country, never your name; the partner’s own administrators read in the same list who was taken out and when, said as “SeeBuyGet staff”.",
      "“What we owe the partner, week by week”: once a week is over, pay it by bank transfer and press “Paid” with the transfer’s reference."
    ],
    notes: [
      "Nothing in the checks stops a step or holds a payout: they tell staff where to look.",
      "“Payments at its counters”: the partner connects its own Mollie account from the Partner app. The page says what Mollie gives as its registration number; check it against the partner’s record or contract.",
      "“Our fee”: a percentage of every parcel’s payment into the partner’s account. “Set the fee” opens the step where it is set, which says what it comes to before you press. Nobody at the partner has a notice of it: tell them yourself.",
      "“Try a payment” sends a payment prompt to a phone, or shows a code to scan on Mollie’s test page."
    ]
  },
  // 2027-01-01 — the steps (PartnerMoneySteps.tsx; the owner: "continue with partner bank account and payment key").
  {
    id: "console-partner-steps",
    apps: [
      "console"
    ],
    title: "A partner’s bank account and its payment key, step by step",
    summary: "Seven steps take a partner from no account to paying its shops, hubs and drivers with real money. Its own people do two of them in the Partner app, and two different members of our staff look at the account and at the key. The steps can be left at any point and gone on with by a colleague.",
    steps: [
      "Press the notice in your bell, or open the partner under The companies. “Its account and its payment key, step by step” says whose turn it is. Press “Start” or “Go on”: the steps open at what waits for you.",
      "“The account is given”: its own people do this in the Partner app. The step says line by line what they press, and whether anybody there can sign in yet. In the European Union the account has to be at Revolut Business, or our system cannot pay from it. Say so before the company opens one.",
      "“The first check”: press “Open the proof of the bank”, a statement or a letter of not more than three months old, and compare the bank, the name and the number. “Agreed by” says who signed for the company, when, and the end of the number they sign in with. Then call the company on the number we already had, never on one in that paper or in an email, and let somebody there read the number to you. Tick both, and press “It is right”. Not right? Press “It is not right” and say why: the company reads it.",
      "A different member of staff has a notice, opens the proof too, and presses “Confirm it”. One of the two at least may not be a contact of this partner. Who can do it is said before the first check is done.",
      "“Payments at its counters”: in the European Union senders pay at the counter into the partner’s own Mollie account. Its own people connect it in the Partner app, under “Money”. Is our own server not connected to Mollie yet? Then the step says so, and nobody there sees a button.",
      "“The payment key”: best put in by its own people in the Partner app. There, three steps say what to press at Revolut, and show the public key to paste if Revolut asks for one. Somebody of the company sits beside you? Then they can type it here. Never let anybody send you a key by email or chat: whoever has it can pay out of the account.",
      "“Real money”: a different member of staff than the one who put the key in looks at which account it opens, and presses “Switch real money on”. From then the partner’s shops, hubs, drivers and fleets are paid once a day.",
      "“Our fee”: fill in the percentage, read what it comes to, and press “Set the fee”."
    ],
    notes: [
      "Before each of these buttons stands what changes, for whom, from when, who is told, and whether it can be undone.",
      "Does the key open another account than the one two of us confirmed? The step warns you. Call the company before you go on: money would leave from an account nobody checked.",
      "A newer key waits beside the one in use, which goes on paying until the newer one is switched on. So a partner can change its key without a day on which nobody is paid.",
      "“Take the key away” stops the payments at once, and one of us alone can do it. The partner can do it too, in its own app. What it owes is kept, and waits for a new key.",
      "A test key pays nobody real money, and is never switched on. It is only there to try with.",
      "No payment provider works with us in the country yet? Then the steps about counters, key and real money say that they are not needed, and no real payment goes through us there. The account and our fee can be done already.",
      "A carrier that sells its own trips is paid by the sender directly. It needs none of these steps."
    ]
  },
  // 2026-12-29 — the owner: "We will demand a dedicated bank account so we can track on the payments", read only.
  {
    id: "console-partner-account",
    apps: [
      "console"
    ],
    title: "A partner’s bank account for our money: check it, and read its lines",
    summary: "A partner that stands in for us keeps one bank account for this work alone. It gives the account in the Partner app. Two of us confirm it before the partner can start, and after that we read the lines the partner puts in once a week. We have no password of its bank and cannot block the account. Only with a payment key the partner gave does our system pay from it, and only what the partner owes.",
    steps: [
      "Your bell says that a partner gave its account; one tap opens the partner. All of them stand under The companies, in “Partners’ accounts for SeeBuyGet money”: what waits for us comes first.",
      "It is checked and confirmed in the steps, which the notice opens: “The first check” with the statement or letter of its bank and a call to the company, then a different member of staff. The screen says whether the name is the one on the company’s record, and whether another partner gave the same number. The call is what stops fraud: do not skip it, not for a change either.",
      "Once a week the partner puts in the file of its bank. Lines our books know are explained by themselves; the partner says what the others are. Does a line take long, or look odd? Press “Ask what this is”. The partner reads your question beside the line, without your name.",
      "Does it say “amounts our books paid are not on the account”? The files cover those days, and the payment is not there. Call the partner. The bank may have sent it back, or it was paid from another account."
    ],
    notes: [
      "Only staff with the money role in the partner’s country see the account and its lines. The partner’s own app shows the last four characters of the number.",
      "A carrier that sells its own trips in its own name does not have to have such an account. If it gives one, it is checked the same way.",
      "What we owe a partner is paid to this account: on its Money page, above the weeks, stands the number that two of us confirmed. Never pay to a number from an email or a telephone call.",
      "“Paid by senders through its payment provider” and “Arrived from its payment provider” stand beside each other and are not subtracted: a provider pays days later, and less its own costs.",
      "We keep a line for 24 months, and never the file itself.",
      "Whether a country asks for the account is a switch on its tick list: “A partner’s own bank account for our money”. An administrator changes it and a second member of staff confirms. Off: no account is asked for, no file is taken, and a partner can start without one."
    ]
  },
  // 2026-12-29 — the owner: "messages from the partner come with the SBG branding and are dedicated via us".
  {
    id: "console-country-mail",
    apps: [
      "console"
    ],
    title: "Email per country: an address of its own, tried before it is used",
    summary: "Every country can have two email addresses of ours: support@ for questions and finance@ for money. Emails about that country leave from them, and what people write there is answered by the partner that stands in for us, or by us where there is none. An address is used only after it was tried both ways.",
    steps: [
      "Open Connections, under Staff tools, and read “Email per country”. Each country says how it stands: “Not in use”, “Reply to the test”, “Ready to switch on”, “On” or “Not sending”.",
      "Open the country. Before the first time, its part of our domain has to be added at Cloudflare, so that email comes in, and at ZeptoMail, so that it goes out. The steps are in 04_platform/mail-in/README.md, for whoever keeps our domain.",
      "Press “Send the test”. Two emails come to your own address, one from each. Reply to both, with any word. The page finds out by itself when your replies arrived.",
      "Press “Switch it on”. From then on the emails about this country leave from its own addresses, and what comes in stands under Messages: here, and in the app of the partner where there is one."
    ],
    notes: [
      "Only an administrator sends the test and switches an address on or off.",
      "“Not sending” means that our mail provider refused an email from this address. Everything leaves from our own sender meanwhile, so nobody misses an email. Check that the country’s part of the domain is still verified there, then press “Send the test again”.",
      "“Switch it off”: emails leave from our own sender again, and whoever writes to the country’s address gets their email back. What was written before stays under Messages.",
      "Emails with a code or a link to sign in always leave from our own sender, never from a country’s address. Nobody has to guess whether one is real.",
      "Automatic emails, such as a word that somebody is away, are counted and not kept."
    ]
  },
  // 2026-12-22 — the owner: "the VAT (BTW) number should be an input field per country. Same for the trade name that sends the invoice".
  {
    id: "console-invoicing",
    apps: [
      "console"
    ],
    title: "Who sends a country’s invoices",
    summary: "Each country’s company sends its stores and businesses a monthly invoice, and its fee invoices. The name they go out under and the VAT number on them are typed on that company’s Company record, under “Invoices”. A real invoice waits until they are there.",
    steps: [
      "Open The companies, under Setup, open the country’s company, then Company record.",
      "Open “Invoices”. It opens by itself while something is missing, and says what real invoices wait for and how many wait.",
      "Type the company’s VAT number under “VAT number” and press “Save the number”. It is the same number as Rates & tax › Tax: saved in either place, it is the one on every invoice.",
      "Type the name invoices go out under under “Trade name” and press “Save the name”. Left empty, the company’s legal name is used; when the two differ, the legal name is printed under it.",
      "Where the registered address is missing, add it under “Addresses” on the same page."
    ],
    notes: [
      "A real invoice is not numbered or made without the registered address, nor without the VAT number where it carries tax. It waits, and is made within the hour once they are in. A test invoice, on test money, goes ahead.",
      "Where the company charges no tax, no VAT number is needed.",
      "Once the company is switched on, it keeps its own record, the trade name included: then only it can change the name, signed in as itself.",
      "In Kenya each sale already has its own tax invoice, so no monthly invoice is made; the name and number still go on the statements."
    ]
  },
  // 2026-12-09 — the owner: "refuse staff acting for a company". What staff no longer do, and who does it.
  {
    id: "console-act-for-none",
    apps: [
      "console"
    ],
    title: "What staff do not do for a company",
    summary: "Staff read a company’s work and answer for the network. What a company does is its own, done while signed in as that company: staff are refused there, and the console shows no button for it.",
    steps: [
      "A carrier’s reservations on a load: the sender answers them, signed in as the sender. You read what was asked and what was answered.",
      "A shop’s settings: its hours, its shelf, its bag room, its map pin, its photo, and opening or closing it. The shop sets them in its own app. You still record its papers and its licence, decide its checks and its deposit, and read its record.",
      "A hub’s floor: receiving a bag, taking over a bag from another country, sorting, and taking in a store’s arrival. The hub’s own people do it in the Hub app. You read what came, the check-ins and the arrivals.",
      "A fleet’s office: its contracts and their codes, orders from a sheet, splitting, joining or withdrawing an order, accepting and sending the day’s plan, giving a load or a run to a driver, who drives on which day, its clock, its partners and handing orders on. The fleet does these in the Fleet app. You may still ask for a plan and its advice, which change nothing, and read all of it.",
      "An import: every step, from appointing a clearing agent to the container going back, and what a clearing agent says it clears. The importer or its clearing agent does it, signed in as that company. On Imports you read the whole record, and its buttons are not shown to you.",
      "A fleet’s runs and drivers: putting up a run, its own loads, changing a run’s truck or status, answering a claim on a run, letting waiting time go, offering work to a driver or taking that offer back, taking a driver off the fleet, and its tracking settings. The fleet’s office does these in the Fleet app. You read its runs, its offers and its tracking.",
      "A fleet’s vehicles: adding one to a fleet, taking one off, and what it takes, carries, tows and charges. The fleet or its driver says these. You still record a vehicle’s papers and may ground one. A courier with no fleet is not a company: their vehicle stays with you as before.",
      "Prices offered on a load: taking, answering or turning one down is the poster’s, signed in as the poster. A load on the open board that nobody posted stays with you.",
      "A company’s contact card and its places (ports, delivery addresses, terminals): the company writes them, signed in. You read them.",
      "An empty-container yard: saying it holds empties, its register, its gate book, its profile, answering a haulier and closing it are the yard’s; announcing a visit, calling one off and saying what was found are the haulier’s. On Empty yards you see the finder only, with a note that says why.",
      "A shop being online: only the shop’s own phone says so. You cannot make a shop look online.",
      "Putting a shop on the network: send its name, address, owner and checks, without hours, shelf or map pin. Sent with them, it is refused and says which. The address must find a place on the map: one that finds none is refused and says so — type the street and the town, or the nearest town. The shop sets all three in its own app after it signs in; until it drops its pin it stands where its address puts it, and the network screen and the vetting queue say “Placed from its address”. Its home screen lists what it has still to set, each one tap away, and holds its papers until its hours and shelf are set; they are checked again when you approve it. Approve stays switched off, and says why, until the shop has dropped its own pin: a pick-up point goes live only on its exact place.",
      "A counter’s bags: taking a bag in at a shop, registering a new bag tag at a hub, and opening, filling, sealing, addressing, putting on a driver or putting a bag up for drivers before it is full. The people of the shop or hub where the bag stands do these in their own app. You read the bags, their tags and where they are; a bag that has waited too long you can still offer straight to one driver from its case.",
      "A company that asks you to do one of these: tell them where it is in their own app. If they cannot get in, help them sign in first."
    ],
    notes: [
      "Since 9 December 2026. What staff did for a company before then keeps its mark: the company reads that staff did it, never who; you read who.",
      "Tried anyway, the step is refused and says who does it, in the reader’s language. Nothing is written."
    ]
  },
  // 2026-12-13 — the staff library (the owner: "a folder structure in the console for staff per country").
  {
    id: "console-files",
    apps: [
      "console"
    ],
    title: "Files: what staff keep per country, and what goes outside",
    summary: "Setup, then Files. Every country has a shelf, and there is one for every country. Each shelf has the same five folders: Marketing, Training, Forms, Operations, and Company and legal. A file is a PDF, a PNG or a JPEG of at most 20 MB. It goes outside, by a link or in the Shop app, only once a second member of staff approved it.",
    steps: [
      "To add files: open the shelf and the folder and press Add files. Choose one file, or several at once (at most 20). A file whose name ends on a language, like poster-fr.pdf, has its language filled in already; look at it, and change it if it is wrong. Files that are the same thing in several languages share one title; other files each have their own. Say the kind, tick that there is no personal data in them, and press the button that says how many you add. They are added one after another. A file that is refused stays there with why; the others are on the shelf.",
      "To keep a folder tidy: press New folder inside one of the five. Folders go two deep. Only an empty folder is removed.",
      "To put a newer file in the place of an older one: open Details, choose the new file under A new version, say what changed, and press Add as the new version. The ten newest versions are kept, and each can still be opened.",
      "To share files outside while you add them: tick Ask a colleague at once to approve for outside. In Marketing and Training a second box appears; tick it if shops should see them in their app. For a file that is there already: open Details, tick that box if you want it, and press Ask a colleague to approve.",
      "To approve what a colleague asked for: open Files, the shelf, then Waiting for approval. Open each file and look at it. Tick the ones that are right, or Tick all on this page, and press the button that says how many you approve. What you asked for yourself has no box. To refuse one, open its Details, press Do not approve and say why.",
      "To pass an approved file on: open Details and press Make a link. Copy the address at once: it is shown one time. The link opens the approved version for 30 days, for anybody who has it. Send the link in a message, never the file itself.",
      "To stop sharing: open Details and press Stop sharing, with why. It stops at once: the links open nothing and shops no longer see the file.",
      "To remove a file: open Details and press Put in the bin. It stays in the bin for 30 days and can be put back. Administration can delete a file at once, with why, when it should never have been here."
    ],
    notes: [
      "No personal data in the library: no ID, no list of customers, no sign-up papers of a company. Those have their own protected places. A file with personal data added by mistake is deleted at once by administration.",
      "You see the shelves of the countries you work in, and the shelf of every country. The shelf of every country is kept by staff who work in every country; everybody else reads it.",
      "Company and legal is for administration only, and nothing in it is ever shared outside.",
      "The one who asked does not approve. When a newer version is added to a shared file, outside keeps getting the approved version until a colleague approves the new one.",
      "History shows who added, changed, shared and removed what on a shelf. A shelf holds about 1,000 MB; files in the bin count until they are gone."
    ]
  },
  // 2026-12-14 — training (the owner: "training language English first always"; "I can check each of the modules").
  {
    id: "console-training",
    apps: [
      "console"
    ],
    title: "Training: your own lessons, who passed, and checking a lesson before it is released",
    summary: "Staff tools, then Training. Every member of staff takes the staff lessons here, in English, each with a test against the clock. Administrators also see who passed, per country. An administrator who works in every country reads every lesson before it is offered to anybody.",
    steps: [
      "To take a lesson: open My training and press the lesson. Press Read the lesson and read it page by page: what to know, what you do (the console’s buttons are drawn as buttons, some pages with a picture of the screen) and what to remember. Then choose what you would do in each situation, and read what happens next and the rule. Then press Start the test; the first time, it opens once you have read the lesson. The clock starts at once and cannot be stopped. Press Send my answers before it runs out.",
      "After the test you see whether you passed, and every wrong answer is explained. A test not passed can be taken again; the questions are drawn again.",
      "To see who passed (administrators): open Who passed. Staff are listed by name against each staff lesson, with the day a lesson is to be passed by. Search by name; the list goes by page.",
      "To check a lesson (administrators who work in every country): open To check and press Read it. The lesson is shown page by page with its pictures, then every situation and every question with its answer marked, in each language the lesson is written in. For a lesson with a practice round, press Try its practice round to walk through it in the app it is for.",
      "To release it: press Release version. From then on it is offered to the people it is for. To take it back: press Take it away, with why.",
      "To print a lesson’s hand-out: in To check, press Read it, choose the language, then Print the hand-out. One sheet opens with the lesson page by page, then each situation, the choice to make and the rule, never the test. Choose “Save as PDF” in the print window and add the file under Files, in the folder Training, for staff or shops to print. If the browser opens no window, the sheet is saved as a file instead.",
      "To give a member of staff more time (administrators): open Who passed and press Give more time beside their name. Choose the lesson, how many days from today (3, 7, 14 or 30) and write why. They are told on their bell, and who gave it and why stays beside the lesson. You cannot give yourself more time."
    ],
    notes: [
      "A lesson required of you shows the day it is to be passed by: 14 days after it was released, or after your account was made. The lesson for all staff is asked again every year.",
      "People outside SeeBuyGet (a shop’s own people, for one) are counted per lesson and never named: how many passed, and at how many places.",
      "Questions most often answered wrong are listed under Who passed, once a question was asked five times. They show what to write more clearly, or which screen to make plainer.",
      "When a lesson is changed, its new version waits under To check. Until it is released people see only its title and cannot take its test; a pass already made still counts unless the new version asks again.",
      "A lesson is the same in every country. That is why To check is shown only to an administrator who works in every country; an administrator of one country sees My training and Who passed.",
      "A practice round runs the real app on example parcels: nothing is saved or sent, and the real sign-in on the device is not used.",
      "The Business app has three lessons for the people of a business: sending a load in the country (with a practice round on an example business), goods across a border, and a short one on receiving goods at a business’s own places. They wait under To check like any new lesson. Once released, each person of a business takes them under Learn on the app’s Overview, and the business’s owner sees Trained beside a name under People. On Who passed they are counted, never named.",
      "Vetting and money: the screens of these roles open once you pass the role’s own lesson. Until then they answer that they wait for it, and every screen of the console says which lesson, with Open Training. More time from an administrator opens them again until its day.",
      "The lesson for all staff, and those for support and administration, are asked within 14 days, and nothing is closed meanwhile.",
      "Reminders come on the bell: when a lesson is asked of you, a few days before its day, and when the day has passed. Each comes once.",
      "When a member of staff leaves, their results are kept for a year and then deleted. A shop’s counter person who is removed has their results deleted at once."
    ]
  },
  // 2026-12-15 — returns buyers asked for (BuyerReturnsPanel.tsx): read by support, decided by the store.
  {
    id: "console-buyer-returns",
    apps: [
      "console"
    ],
    title: "Returns buyers asked for: what support sees",
    summary: "The buyer of a store’s parcel can ask the store to take it back, within the days the store set (14 where it set none). The store decides; support sees where each return stands, in its parcel’s country, to answer the buyer or the store. Nothing here is decided by staff, and no refund passes through SeeBuyGet.",
    steps: [
      "Open Find a parcel. Under Returns buyers asked for, twenty at a time, searched by any word of the row (a parcel, a store, a country): each return shows its store, the parcel’s country, the day it was asked, who pays the way back, how many photos the buyer added, and the buyer’s own words. Under them, the photos themselves: press one to open it in full.",
      "Its state says where it is: waiting for the store; accepted, the buyer taking it to the shop they collected at; declined, with the store’s reason; handed in, with the parcel it travels back as; or lapsed.",
      "Press Open beside a parcel to look it up above: the parcel the buyer collected, or the one carrying it back. Its trail shows who held it, and when.",
      "A buyer asks why nothing happens: a return waits up to 14 days for the store’s answer, then lapses, and the buyer may ask again while the store’s days last. An accepted return’s code is good for 14 days, at that one shop."
    ],
    notes: [
      "The buyer’s photos open only from their return, for support of the parcel’s country, and each look is kept under What staff opened. They are deleted 90 days after the return was asked for; the row then says so.",
      "A store that pays is refused its yes while its balance is short, and is billed only when the buyer hands the parcel in. Short again by then? The shop is refused, the store told on its bell, and the buyer comes back with the same code.",
      "A return across a border is refused for now: the returned-goods declaration it needs is not written by any counter yet.",
      "How many wait for their store, beside the title, counts those in your countries alone, whichever page you are on.",
      "An order the store did not hand in at a shop comes back to a shop the store chooses when it accepts, from its own shop list and map."
    ]
  },
  // 2026-12-24 — the exchange rates (ExchangeRatesScreen.tsx, exchange-rates.service.ts): read daily, set by hand by two.
  {
    id: "exchange-rates",
    apps: [
      "console"
    ],
    title: "Exchange rates: read by themselves, or set by hand",
    summary: "Every price between two currencies stands on a rate: a load offered in Kenya to a driver paid in euros, a parcel whose stops are paid in different money. The live server reads the rates by itself twice a day. You see the money of the countries you work in, and no other.",
    steps: [
      "Open Exchange rates, under Money and figures. Each row says how much of a currency one US dollar buys, where the rate comes from and of which day. What waits for somebody stands on top, and the one button of each row says what that is.",
      "Most days there is nothing to do: “Daily rate” means it is read by itself. To set a rate yourself, for a contract with a bank or where a source is wrong, press “Set it by hand” in the row of that currency. Five steps take you through it. You can leave them at any step: the row then says “Go on”, until you sign out or close the page.",
      "“The figure”: choose the line that looks like the one you read, for example 1 USD = … KES or 1 EUR = … KES, and copy the figure the way it is written there. What it comes to is said beside it. If it looks like another line of the same list, or a comma out of place, that is asked. Write where you read it, and its link if it has one. Press “Next”.",
      "“Why, and until when”: write why the daily rate does not serve, and choose “One week”, “30 days”, “Until a day I choose” or “Without a last day”. Read what happens when you press, then press “Ask for this rate”. Nothing has changed yet.",
      "“The second person”: a colleague who keeps the money has a notice of it, which opens it there. They read the figure at the place you wrote down, tick that they did, and press “Approve and use it”, or “Decline” with the reason. You have a notice of their answer. You can never approve your own, but you can press “Take it back”.",
      "“Back to the daily rate”: press “Use the daily rate again”. One person is enough: it puts back the rate everybody gets anyway. With a last day this happens by itself, the day after it."
    ],
    notes: [
      "The daily rate is the central banks’, gathered from their own publications. A second source guards it. A figure that moved more than a tenth is used only when both say about the same; otherwise it is held back, the rate in use stays, and staff who keep the money in that country are told. Press “See what is wrong” in its row: both figures stand there, and “Use this figure” takes one over for a colleague to approve.",
      "A bank often writes a rate at which it buys and one at which it sells. Take the one between them.",
      "A weekend or a holiday has no new rate: the row then shows the last market day. That is normal. A rate is called “Not confirmed lately” only after two days in which neither source confirmed it.",
      "While a rate is set by hand, the daily one is still read and shown beside it. Staff who keep the money are told once the daily rate moved 5% since the other was approved, and when a last day is over and there is no daily rate to take over.",
      "A price already agreed keeps the rate it was agreed at. A new rate changes only what is priced from then on.",
      "“Other currencies” holds the money of countries that are not switched on yet. They are ready for the day one is: a country cannot be switched on without a rate for its currency. While you open a country, the same steps open from there and lead back to it.",
      "The euro and any other money shared by several countries has one rate: a rate set by hand for it counts in all of them."
    ]
  },
  // 2026-12-20 — figures (FiguresScreen.tsx, figures.service.ts): named questions over the daily counts, kept by two.
  {
    id: "staff-figures",
    apps: [
      "console"
    ],
    title: "Figures: questions answered from the daily counts",
    summary: "Figures answers named questions — how many deliveries in each country, what share went by bike in the capital, what SeeBuyGet paid for holding days — from daily counts of the parcels that reached their end. The counts hold no names, phone numbers, addresses or codes, are worked out again every hour (yesterday and today; every day of the last 59 once a day), and are counted in your own countries only.",
    steps: [
      "Open Figures, under Money and figures. At the top, “What changed last week” names at most three changes, the largest first; press one to read its figure for that week. Under it every figure in use is listed, the built-in ones first; search by any word of its name.",
      "Or ask in your own words: press “Search or ask” at the top of any screen (Ctrl+K), then “Ask”, and type your question. Where an AI is switched on, press “Find the figure”: it picks the figure and the days, and they open with your question above them. Read the question and the days before you use the number, for the AI can choose wrongly. Without an AI, the figures whose names hold your words are offered.",
      "Open a figure. Choose its period: this week (Sunday to Saturday), this month, this quarter, or your own first and last day. Before and After step a whole period back or on.",
      "Read the table: each row a group, with its bar. A group of fewer than 10 deliveries says so instead of its number, and a share is worked out on the groups that are shown. Money stays in its own currency, one row for each; where the figure can, a converted total is given below it, and a currency with no exchange rate today is named there as left out of it.",
      "Read “How it is counted” under the table: what is counted, what is left out, how it is split, and the smallest group shown.",
      "Press “Download for a spreadsheet” to take the table as it stands: the same rows, the small groups still hidden.",
      "To ask a new question, if you keep the money: press “Propose a figure”, name it, choose what it counts, how it is split and what it keeps to, and propose it. It can be read at once, so a second member of staff who keeps the money sees what it gives before they press “Approve” or “Decline” with a reason. You cannot approve your own. Where no figure answers a question you asked, the AI writes one out: press “Read it and propose it”, change what is wrong, and propose it as your own.",
      "A figure no longer needed: press “Take out of use” and write why. It stays in use until a second member of staff who keeps the money approves. Built-in figures cannot be changed or taken out of use."
    ],
    notes: [
      "A question the counts cannot answer — a fact they do not keep — is refused, and kept under “Figures asked for that the counts cannot give”, so the people who build the counts see what staff wanted. A question to the AI about such a fact is noted there too.",
      "The AI is given your question, without addresses, codes and long numbers, and the list of the figures. It is given none of our numbers and nobody’s name, so leave names out of your question. It never writes a number: SeeBuyGet counts the figure, in your own countries, and a group of fewer than 10 stays hidden.",
      "“What changed last week” is written by fixed rules, not by an AI. A change is named only where it is larger than chance would make it. It says what moved and not why: look at the figure, and ask the people there.",
      "A figure split by capital reads each country’s capital cities when it is read, from the country’s tick list under Where we operate; a change applies to past days too. A country with none set counts nothing as a capital, and the figure says so.",
      "A parcel is counted on the day it reached its end: collected at a shop, handed over at the door, sent back, or given up after nobody collected it. A door parcel counts only once its driver is at the door. Days older than 59 are never counted again.",
      "The kind of vehicle is the kind that carried the parcel’s last leg, as it stood when that leg ended; unknown where it was not known. It is never changed afterwards. A figure that reads the vehicle says under its table what share of its deliveries has no known vehicle: parcels that ended before 20 December 2026 have none.",
      "Three figures are about time. “Ready by the time promised” is the share of the parcels promised a time that were ready to collect by then; one late parcel of a hundred is said, for it is our own lateness and nobody’s name. “Average time from taken in to ready” and “Average wait until collected” are averages, which a few very long ones raise. Each counts only the parcels it is about, and none can be split by driver.",
      "Under the figures, “Towns the map does not know” lists towns shops and hubs gave that are not on the map, with how many gave each: perhaps another town’s spelling. Merge them in the country’s tick list under “Town names merged”."
    ]
  },
  // 2026-12-27 — where people stop in our apps (StopsScreen.tsx, use-days.service.ts); the country's switch is use_counts.
  {
    id: "where-people-stop",
    apps: [
      "console"
    ],
    title: "Where people stop in our apps",
    summary: "“Where people stop” shows how far people get in our apps and at which step most of them stop, and below it what the server refused, with the reason they read. The counts hold nobody: no name, number, account or parcel. A country is counted only once two of its staff turn it on.",
    steps: [
      "Turn it on first, once for each country. Open Where we operate, choose the country, and find “Counting how our apps are used” in its tick list. Do this only after “Your data” has been published with the sentence about counting. A second member of staff confirms it.",
      "Open Where people stop, under Money and figures. Choose the last 7, 30 or 90 days, and one app or all of them.",
      "Start with “How far people get”. Each line is one thing people come to do: how many finished it, out of how many who began, and the step most of them stop at.",
      "Open a line and read it step by step: how many stopped at each step, how long the step took, and what went wrong there. A step where many stop and nothing went wrong is a step people do not understand or do not want.",
      "Under “Show who stopped, for”, pick one step. The blocks below then say who stopped there, by kind of device, by language, by version of the app and by town.",
      "Then read “What the server refused”: what people tried, in which app and country, how often it was refused, that number as a share of all the times it was tried, and the reason most of them read. Open a line for every reason and the same four blocks.",
      "Compare within one block. If one language is refused far more often than the others, read that screen’s words in that language. If one version stands out, a release changed something. If one kind of phone stands out, try it on such a phone."
    ],
    notes: [
      "A number under ten is said as “fewer than 10”, and a town is named only where at least ten accounts of that kind work there. So nobody can be recognised, and a small country shows little at first.",
      "A long form on one screen counts as steps too: the step is the first part that is not filled in yet. A form nobody touched is not counted as begun.",
      "Signing up on the front page has a count of its own: “Where sign-ups stop”, at the end of Joining the network.",
      "What people only look up is counted when it is refused, and not when it goes well. Those lines have a number and no share.",
      "The console is never counted. Somebody who turned “Help improve the app” off in their own Settings is not counted either.",
      "Never use these counts to judge a shop, a driver or a colleague. They cannot say who it was, and they are not meant to: they say what we should make easier."
    ]
  },
  // 2026-12-28 — the visits to our site (VisitorsScreen.tsx, visit-days.service.ts); the country's switch is visit_counts.
  {
    id: "console-visitors",
    apps: [
      "console"
    ],
    title: "Visitors: what they tap first, and how many sign up",
    summary: "“Visitors” shows how many new visitors open our site, what they tap first, and how many of them sign up. The counts hold nobody. A country is counted only once two of its staff turn it on.",
    steps: [
      "Turn it on first, once for each country. Publish “Your data” and “Cookies” with the sentences about visits. Then open Where we operate, choose the country, and find “Counting visits to our site” in its tick list. A second member of staff confirms it.",
      "Open Visitors, under Money and figures. Choose the last 7, 30 or 90 days, and one country or all of them together.",
      "Start with “From a visit to a sign-up”: how many opened the site, tapped something, began a sign-up and finished it. The sentence under it gives the share that signed up, and between which two numbers the true share lies.",
      "Look where the largest group is lost. Many opened and few tapped: the front page does not say clearly enough what it is for. Many tapped and few began: they did not find what they looked for behind that button. Many began and few finished: open “Where sign-ups stop”, which says at which step.",
      "Read “What they tap first”. For each button it says how many tapped it first, and how many of those signed up. A button many tap and few sign up after is a page to look at.",
      "Read “Where they came from” before you pay for posters or advertisements. Use seebuyget.com/?via=ad in an advertisement, and print seebuyget.com/?via=poster on a poster that opens the front page: then each is counted apart, and you see what it brings. The two codes on the shop poster open the Send app and the Shop app. On the new print they say that they are a poster’s; visits from an older print stand under “Typed, or not said”.",
      "Read “The page they opened first”. “The first page of the Send app” and “The first page of the Shop app” are mostly people who scanned a poster or got the address from somebody. Beside each stands how many signed up, and how many booked a first parcel or load in the same visit."
    ],
    notes: [
      "A visit is not a person. Who looks today and signs up tomorrow is two visits, so the true share of people is somewhat higher.",
      "New means: nobody signed in to one of our apps in that browser. Visits of people who did are counted apart, and are not in the numbers.",
      "The Send app and the Shop app are counted here only for somebody new who opens them in a browser. Whoever uses them already, or has them on the home screen, is not in these numbers.",
      "Senders often book their first parcel in the same visit. That number stands under “A sender”, and says more than the sign-up itself.",
      "WhatsApp and many other apps do not say that a link was opened from them. Those visits stand under “Typed, or not said”.",
      "Search engines and the previews of a link in a chat are left out where they say what they are.",
      "Do not compare two versions of a page on a few hundred visits: chance alone moves the share more than most changes do. It takes about five thousand visits to each version.",
      "A number under ten is said as “fewer than 10”. Somebody who turned “Help improve the app” off is not counted."
    ]
  },
  // 2026-12-27 — how our apps do (HealthScreen.tsx, use-health.service.ts): each release beside the one before it.
  {
    id: "app-health",
    apps: [
      "console"
    ],
    title: "Whether our apps do as well as they did",
    summary: "“App health” compares each version of an app with the one before it, and the last two days with the two weeks before them: how fast it opens, how fast our server answers, how many errors it makes, and how many people finish what they began. Administrators of a country get a notice when something goes less well.",
    steps: [
      "The counting must be on for the country: it is the same switch as for “Where people stop”.",
      "Open App health, under Money and figures. The notice opens it for you.",
      "Read “Less well than before” first. Each line says what goes less well, in which app and country, how it is now and how it was, and since which version. Where no version of ours began it, look at what we depend on: the text messages, a payment provider, our own server.",
      "Open a line to see the last versions of that app beside each other. If people finish less, open “Where people stop” from there: it says at which step, and what went wrong.",
      "After every release, look at “The newest version of each app” the next day and again after a week. Compare each number with the one under it, which is the version before.",
      "Open an error under “Errors in our own code” and give the line in it to whoever repairs the code: it brings them to the exact place."
    ],
    notes: [
      "A version is named by the day and time it was first used. Its technical name stands under it once you open the line.",
      "Nothing is compared on fewer than 50 on either side, and nothing under ten is a number. A new version says little in its first days.",
      "An app counts as opened quickly within 2.5 seconds. That is the line commonly used for websites.",
      "“A part of the app did not arrive” is no fault in the code: the connection fell away, or a new version had just replaced that part.",
      "Of an error only its kind and place are sent, never what it said. A photo or a paper on its way to us does not count as a slow answer: it says how big it was.",
      "You get one notice for all that was found on one day, not one every day. If it goes away and comes back after three days, you get a new one.",
      "An app that does not start at all, on a very old phone, cannot count itself. Those people write to us, or stay away."
    ]
  },
  // 2026-12-27 — whether a counter takes cash (country-checklist.ts, counter_cash): counter-pay.service.ts, carrier-settle.service.ts.
  {
    id: "counter-cash",
    apps: [
      "console"
    ],
    title: "Whether a shop’s counter takes cash",
    summary: "A counter always offers a payment by phone or QR code first. Each country decides whether cash is still taken as the second choice; two members of staff set it.",
    steps: [
      "Open Setup, then Legal, and read question L111 first: in some countries a shop may not refuse cash.",
      "Open Where we operate, then the country’s Change, then its tick list.",
      "Under “A shop’s counter takes cash”, tick or untick “Let shops take cash at the counter”. Write why, and send it.",
      "A second, different member of staff confirms it. Shops then take no more cash from their next parcel on."
    ],
    notes: [
      "Off, cash is still taken where no payment by phone or QR code works: where our server has no payment provider for that country’s money (the one shops top up with), or a carrier that sells the trip gave no number or code to pay to. No shop is closed by this switch.",
      "Where we only match and a carrier sells the trip, the sender pays that carrier straight. SeeBuyGet does not see that money.",
      "A payment by phone or QR code at the counter is money of SeeBuyGet. The list of money in names it with the parcel and the shop. One that no parcel used goes back by itself after four hours.",
      "Off, a phone with no signal can take in no paid parcel until the signal is back. Think of that before you turn cash off where the signal is weak."
    ]
  },
  // 2026-12-20 — a country's capital cities (country-checklist.ts, capital_cities): read by figures split by capital.
  {
    id: "capital-cities",
    apps: [
      "console"
    ],
    title: "A country’s capital cities",
    summary: "Figures split by capital count a parcel as a capital’s when it ended in one of the country’s capital cities. Each country sets its own, one to four names, set by two members of staff.",
    steps: [
      "Open Where we operate, then the country’s Change, then its tick list.",
      "Under “Capital cities”, type one to four names, as the place is called on the map. Where the capital and the seat of government differ, give both.",
      "Write why, and send it. A second, different member of staff confirms it; until then the figures read the cities in force."
    ],
    notes: [
      "A parcel’s city is the town or city its shop said, under “Where your shop is” in the Shop app, or the town its hub gave beside its address in the Hub app; else where its shop or hub stands on the map: the nearest city within 15 km, else the nearest town within 25 km. A change of capital applies to past days too, since the capital is read when a figure is read."
    ]
  },
  // 2026-12-20 — a town spelt two ways, counted as one (country-checklist.ts, town_names): read by figures when they are read.
  {
    id: "town-names",
    apps: [
      "console"
    ],
    title: "A town spelt two ways, counted as one",
    summary: "Shops and hubs give their own town. Where two spell one town apart, the figures count them as two towns until the country merges the names, set by two members of staff.",
    steps: [
      "Open Figures, under Money and figures, and read “Towns the map does not know”: each town, its country, and how many shops and hubs gave it.",
      "Open Where we operate, then the country’s Change, then its tick list.",
      "Under “Town names merged”, type the town as it was given, and beside it the name to count it as. “Add a pair” gives another row, up to 25. Before you send, and for the second person before they confirm, the row says how many shops and hubs each pair would move.",
      "A town on the list that is spelt right — a real place the map does not know — goes under “Spelt right” in the same line, up to 25: it leaves the list.",
      "Write why, and send it. A second, different member of staff confirms it; until then the figures count the names as they were given."
    ],
    notes: [
      "A merge changes only how figures count: no shop’s or hub’s own record is changed, and each still shows the town it gave. Figures read the merges when they are read, so a merge applies to past days too, and to capital cities."
    ]
  },
  // 2026-12-20 — a tester's sign-in code made in the console and sent by WhatsApp (foundation/presence/tester-code.ts).
  {
    id: "tester-codes",
    apps: [
      "console"
    ],
    title: "A tester’s sign-in code, sent by WhatsApp",
    summary: "While texts cannot go out, a tester on a country’s test list signs up with a code you make in the console and send them yourself. One who has an account already confirms a new phone or browser with it.",
    steps: [
      "Open Where we operate, then the country’s Change. Under its test list, add the tester: their number with its country code, their name, and what they test.",
      "Press “Sign-in code” on their row. The code is shown once, with how long it is good for.",
      "Press “Open WhatsApp”: the message is ready; choose the tester and send it. Or press “Copy message” and send it another way.",
      "Tell the tester: in their app, type their number, then the code, then choose their own PIN. One who has an account already types the PIN they use, then this code when their new phone or browser asks for one: the console says which it is under the code.",
      "Press “Done”. The row says a code waits, and until when, never which."
    ],
    notes: [
      "A code is good for 72 hours. Made for somebody new, it is done with once their account is made. Made for somebody who has an account, it works once, on one phone or browser.",
      "A code never opens an account by itself: the tester’s own PIN is still asked, and a new PIN in place of a forgotten one also needs the code sent to their email. The tester is told that their PIN now works on another phone.",
      "“New code” replaces the one before. Taking the tester off the list ends their code too.",
      "Only numbers on the test list can be given a code, so the country stays closed to everybody else. Who made each code is kept in the list’s changes; the code itself is never kept or shown again."
    ]
  },
  // 2026-12-30 — the legal questions and the advisers they are shared with (backend legal.types.ts; apps/tower LegalScreen.tsx).
  {
    id: "legal-questions",
    apps: [
      "console"
    ],
    title: "Ask a lawyer, and record the answer",
    summary: "Every question about the law stands in one list. Share the ones you choose with an adviser outside by a link, read what they write, and record the answer we go by.",
    steps: [
      "Open Setup, then Legal. The list opens with what advisers wrote, or else with the questions that need an answer. Open a question to read all of it.",
      "To ask an adviser, tick the questions and press “Share questions”. Write their name and their email address, and choose what they may do: “Read”, “Read and write remarks” or “Propose answers”. Choose for how long, and press “Make the link”.",
      "Press “Copy the link” and send it yourself, or tick “Email the link to them now” before you make it. The adviser opens it, and types a code that we send to the email address you wrote. They see only the questions you ticked.",
      "What an adviser writes stands with the question, under “What advisers wrote”. Press “Take this answer over” to make it the answer we go by: you can change the words first. Or press “Decline” and say why; the adviser reads your reason.",
      "An answer from elsewhere, such as a letter from an authority: open the question and press “Record an answer”. Say for which countries it is and on whose word.",
      "Under “Advisers” you see who has which questions and when they were last there. There you give a link more days, change its questions, or press “Withdraw the link”: it stops at once."
    ],
    notes: [
      "Everybody on our staff reads the questions of the countries they work in. Only administration shares questions and records answers.",
      "An answer changes no rule by itself. Each country turns its own rules on and off, under Regulations.",
      "An adviser never sees another adviser, our own notes, or which of us wrote to them.",
      "An answer that turns out wrong is taken back with a reason, and is kept under “Answers taken back”.",
      "The adviser’s email address is deleted 90 days after the link has ended. Their name and what they advised stay."
    ]
  },
  {
    id: "console-bar",
    apps: [
      "console"
    ],
    title: "Search or ask, at the top of the console",
    summary: "One bar on every screen: Search finds a record, a person or a page; Ask answers from the figures.",
    steps: [
      "Press the bar at the top, or Ctrl+K on a computer. On a phone it is the magnifier.",
      "Search: type a parcel’s number, a load’s or a bag’s code, a number plate, a driver’s pass, a case’s number, or the start of a shop’s, hub’s or company’s name (three letters or more). Each thing found opens where it lives with one tap; Enter opens the first.",
      "A page is found by its name too: type “fig” for Figures.",
      "To find a person, type their whole phone number. Part of a number finds nobody: numbers are kept only as fingerprints. A driver, shop or hub shows as that account; a customer shows under Customers, with how many parcels they sent and received in your countries, and opens on their latest parcel. A number written without its country code is read in each country you work in (every country, if you work in all); with + and the code it is read as written.",
      "Ask: type a question, such as “bike deliveries in capitals”. The figures whose names hold your words are offered; the one you choose opens with its answer. Where an AI is switched on, press “Find the figure”: the one it chooses opens at once, for the days in your question."
    ],
    notes: [
      "You find only what your roles and countries let you open on its own screen: the search never shows more than the screens do.",
      "A search by a person’s phone number is noted in What staff opened, with who and when and which accounts it found; never the number.",
      "Ask works from the figures list. Where an AI is switched on, it chooses the figure and the days from your question, and never sees a number, a name or a record; SeeBuyGet counts the figure. Without one, the words you type are matched with the figures’ names. Where no figure answers, the AI writes one out for you to read and propose, or propose one yourself on the Figures screen."
    ]
  },
  {
    id: "console-carriers",
    apps: [
      "console"
    ],
    title: "Let a local carrier sell trips where we only match",
    summary: "Where SeeBuyGet has no company that sells the trip, one local carrier may do it with our permission. Staff give and take back the permission; the carrier does the rest itself in the Partner app.",
    steps: [
      "Open Joining the network. Under “Carriers that sell trips” are those that wait for you; all of them are listed in The companies. Open one: its Company record holds “Permission to sell trips”.",
      "“Still missing before it can be given” lists what is not there yet. The company sets its prices and says yes in the Partner app. Its papers, its address and its first person are recorded here, under Company record and People and sign-ins.",
      "Agree our fee with the company, type it under “Our fee, in percent”, and choose the company of ours that invoices it. Then “Put it forward”.",
      "A different member of staff who checks companies reads the terms and presses “Confirm: it may sell trips”, or “Not given” with a reason. Whoever put it forward can take that back until then.",
      "From then on the shops of that country take parcels in for it. Its Money page shows “What it pays, week by week”, late ones first, and “Our fee for its sales”: mark an invoice paid with the reference of the transfer."
    ],
    notes: [
      "In a country where we only match, shops take in no new parcel until a carrier has the permission. Parcels on their way go on.",
      "It stops by itself: when somebody waits more than a week past the day to be paid, when it says again that it paid what did not come, when three different ones say within 30 days that a payment did not come, when a paper of the company runs out, when one of you puts it on hold, or when the country’s switch is turned off. It starts again by itself once that is put right. Somebody who set no number and no bank account yet stops nobody: the week says “Waits for a number”, that person is asked in their own app once a week, and the carrier’s days to pay start on the day they set it.",
      "One person may take the permission back, with a reason the company reads. It works at once, and the carrier still pays everybody for what is on its way.",
      "The switch and the days to pay are in Where we operate, in the country’s own list: “A local carrier sells trips, where we only match”.",
      "Every week is read only here. A payment somebody says never came is counted beside the carrier: call it. Did it show you that it paid, a statement of its bank or a message of the mobile-money company? Open that week on its Money page, write what you saw under “Paid, it says; and it did not come”, and press “Proof seen”: the payment then counts as paid, and both sides read what you wrote. Staff who handle money do this.",
      "“It also does the work on parcels our companies send into this country” is for one carrier per country. Our companies then owe it for that work, on its weekly statement.",
      "“Where its senders pay it straight” says the carrier’s own number or payment code, who of the carrier set it, and, after a change, from when shops show it. The carrier sets this itself in the Partner app; staff cannot. A change waits a day, so that a stolen sign-in cannot send its money elsewhere unseen: if the carrier rings that it was not them, let them put it back at once in the Partner app, and put the company on hold if they cannot sign in."
    ]
  },
  // 2026-12-26 — how a parcel is paid for in each country (CountryPaymentsScreen.tsx, country-payment.service.ts): what each way costs,
  // which one was chosen and why, and what the lawyer said.
  {
    id: "country-payments",
    apps: [
      "console"
    ],
    title: "Payments per country: what each way costs, and which one was chosen",
    summary: "No provider works everywhere, and each one keeps a part of the price. So every country has a card: who is paid there, what each way to pay costs on a usual parcel, which way was chosen and why, and what the lawyer said.",
    steps: [
      "Open Payments per country, under Money and figures. Each row is a country of yours. Tap one to open its card.",
      "“The carrier’s own number or code” comes first: where we only match, it needs no contract and no key, and costs us nothing. Then “The carrier’s own account, and we hear when the money came”. “A company of ours sells and collects” is only for where a company of ours sells the parcel.",
      "Read “On a usual parcel”. It says what the fee comes to in money and in percent, and whether that is “Within the limit”. The limit is 3% unless your country set another.",
      "An administrator presses “Choose” beside a way. Over the limit, or where “They publish no price”, it asks why; write it so that a colleague understands it a year from now.",
      "A figure is no longer right? Staff who keep the money press “Correct”, or “Add a way to pay”, and give the page where they read it. “Back to what was researched” puts the first figures back."
    ],
    notes: [
      "A choice is a decision, not a switch: nothing is connected or switched on by it. What works in the apps today says “Works in the apps”.",
      "“The lawyer answers first here” stands on a country where the law of our own seat may forbid it: today Russia, Belarus, Iran and North Korea. No way can be chosen there, and nobody can propose or approve switching the country on, until an administrator writes “May go ahead” with what the lawyer said.",
      "A usual parcel is an example until at least ten were sold there in 90 days; after that it is the average of what was really sold.",
      "“Second hand: ask them first” means a newspaper or somebody else’s page said it. Ask the provider before you choose on that figure."
    ]
  },
  {
    id: "console-partner-hold",
    apps: [
      "console"
    ],
    title: "Put a partner on hold, and let it go on",
    summary: "A hold stops new parcels for one partner while something is looked into. It is for now: nothing is taken away from the partner, and everything on its way goes on.",
    steps: [
      "Open The companies and open the partner. On its Company record, open “Put this partner on hold”.",
      "Under “Why, in words the company reads”, write what is wrong and what you need from the company.",
      "Press “Put on hold now”. It works at once. The company reads your reason in the Partner app and by email, never your name.",
      "Is it settled? Open the partner again, write what was settled if you want it on record, and press “Let it go on”. New parcels start again at once."
    ],
    notes: [
      "One member of staff who checks papers does this alone, both ways: a hold that waits for a second person comes too late.",
      "What stops: new parcels in its name, at the shops and in the Send app. What goes on: parcels already sold, loads, sign-ups, and the pay of everybody who handles its parcels.",
      "In a country that has one partner, and no company of ours, its hold stops new parcels in the whole country. The shops there are told so on their own screen.",
      "After two weeks a hold is brought back to you under the bell: lift it, or end it for good by taking the permission back.",
      "The companies shows “On hold” beside every partner that is."
    ]
  },
  // 2026-12-29 — the owner: "it is important that I can assign a staff member to every partner company … see everything first hand".
  {
    id: "console-partner-contact",
    apps: [
      "console"
    ],
    title: "Look after a partner: its contact, its app, and where it stands",
    summary: "Every partner has one of us who looks after it, by a name the partner reads. That person can open the partner’s app as the partner sees it, and reads at which step it stands. An example company is there to practise on.",
    steps: [
      "Open The companies and open the partner. On What is happening stands “Who looks after this partner”.",
      "An administrator presses “Choose its contact”, picks somebody who works in that country, adds whoever helps, and presses “Save”. The partner reads the contact’s name in its app, with the phone number and the email of our office there, never your own number.",
      "Press “Open its app as it sees it”. The Partner app opens in a new tab with everything this partner sees. Nothing can be changed there, and it ends after an hour. “Stop looking” closes it.",
      "To press every button yourself, press “Practise on an example company”. An example company asks you to join, and a strip above the screen says each step, from the invitation to the end. Nothing is saved or sent, and nobody’s papers are needed.",
      "On The companies, “Where each partner stands” lists them all: the next step, whose turn it is, how long ago the last step was, and the contact. A partner where nothing happened for a week stands first. Above the list it says at which step they wait now: where many wait, look at what we ask there."
    ],
    notes: [
      "A contact prepares the papers, the prices and the questions. The last approval of that partner is always given by a different one of us.",
      "Do not add your own number to a real partner: a number of our staff is refused there. Open its app from the console, or practise on the example company.",
      "A partner’s app is opened by its contact, by whoever helps, and by staff with the money role in its country. Each time is on record under What staff opened.",
      "You read it under the bell when a partner becomes yours, and when nothing happened for a week at one of yours.",
      "Was something hard to find or to understand while you practised or looked along? Write it down and pass it on: every partner meets the same."
    ]
  },
  {
    id: "console-partner-applications",
    apps: [
      "console"
    ],
    title: "Answer a company that wants to become a partner",
    summary: "The page at seebuyget.com/partner tells companies what a partner does and has a form. What they send waits for you in The companies.",
    steps: [
      "Open The companies. The number beside it in the menu says how many wait. Open “Companies that want to become a partner”.",
      "Open one: what the company does now, who to ask for, and how to call or write to them. Call first if anything is not clear.",
      "Do you go on with it? Choose its contact first, under “Its contact at SeeBuyGet”: who of us looks after this company from now on. Then press “Go on with it”. That makes a draft company in its name, and invites the person who applied to the Partner app on the phone number they gave.",
      "Not now? Press “Not now”, write why in words the company reads, and press “Send the answer”.",
      "Went on with it? “Open its record” brings you to the draft: its papers, its address and its permission come next, as for every partner."
    ],
    notes: [
      "The company reads your answer by email, in the language it wrote in. It never reads who of us answered.",
      "“Go on with it” is no permission to sell: that still takes two of you, once its papers and its prices are there.",
      "Staff who may make a company answer. Everybody else on the staff can read what was sent.",
      "An answered one is deleted after 180 days. One that waits stays until you answer it."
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
      "Operator console, Damage claims: every damage claim report made is listed there, and staff can download one; they decide nothing on a report. A claim waits there to be decided only where the company that carried the parcel has stated cover. Above them, “Payment held: a problem reported” lists loads a person paid first with a problem reported within 24 hours of delivery: apply the protocol with one tap, or say “The record is wrong here” with a reason and ask a second member of staff. Its photographs open only for staff who work the claims in the load’s country, and only while it waits.",
      "A report downloaded from the console is sealed in English. Where the console is set to another language, the page in the file carries a column in that language beside the English, marked as outside the report; report.json holds the English alone, so the fingerprint is the same whichever language a copy was taken in."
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
      "Network staff who hold vetting can issue a new code from the operator console: At a glance (under Overview), then The fleets, then New code. Write why under “Why it gets a new code” and press Issue it. The fleet’s office is told your words in the bell and by email, with the SeeBuyGet office of its country, never your name. The new code goes to the fleet alone: from then on the console says “Only the fleet reads it” where the code was. If nobody of the fleet has signed in yet, the code is texted to the manager who signed the fleet up, or, where that cannot be done, emailed to an address the fleet proved or gave itself — never to an address staff typed when they registered it. With neither, nothing is sent and its manager signs in with their phone number and PIN. The console says which, never the code. Your name and why are kept in the fleet’s “History”."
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
      "Operator console, Papers: couriers without a fleet are a list of people. A card somebody sent comes first; open it and the photo is shown at a readable size beside the date field. Record the date you read — a date that differs from theirs is pointed out before it is saved — or refuse the card with a reason the courier is shown. A driving licence is an ID in many countries: the card, and a policy a courier sent, open only for staff who check papers in the courier’s country, and only until you record it or refuse it: then the card is deleted, and the policy is no longer opened here. The same sheet gives their name and phone from the identity vault, one recorded look at a time. Vehicles no fleet owns are recorded here too, and the screen runs the six-hourly check by hand and shows when it last ran."
    ]
  }
};

/** The console's help: every article it shows, the staff's lines back in their place, then the staff's own. */
export function consoleArticles(t?: Translate): GuideArticle[] {
  const shared = articles(t).filter((a) => a.apps.includes('console')).map((a) => {
    const more = STAFF_LINES[a.id];
    if (!more) return a;
    return { ...a, ...(more.steps ? { steps: [...(a.steps ?? []), ...more.steps] } : {}), ...(more.notes ? { notes: [...(a.notes ?? []), ...more.notes] } : {}) };
  });
  return [...shared, ...STAFF_ARTICLES];
}
