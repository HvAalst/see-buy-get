// Builds go-live.html (repo root): the checklist before the first real people. Lawyer questions from the book the
// console reads (04_platform/backend/assets/legal/questions.json; what staff answered there is not known here), the
// walk-through steps from progress.html, the rest written here. Item ids are stable: the page keeps ticks by id, so
// never rename one. Run from anywhere: node 05_engineering/go-live/build.cjs
const fs = require('fs');
const path = require('path');
const G = path.join(__dirname, '..', '..') + path.sep;
const legalData = JSON.parse(fs.readFileSync(G + '04_platform/backend/assets/legal/questions.json', 'utf8'));
/** The lawyer's questions marked “before the first test” and still open. */
const law = legalData.questions.filter((q) => q.when === 'before-test' && q.status === 'open');
const progress = fs.readFileSync(G + 'progress.html', 'utf8');

/** The numbered steps of a progress.html entry, between “Your steps” and “Checked”. */
function stepsOf(title) {
  const at = progress.indexOf("t: '" + title);
  if (at < 0) throw new Error('no entry: ' + title);
  const dAt = progress.indexOf(', d: ', at);
  const refAt = progress.indexOf(', ref: ', dAt);
  const d = [...progress.slice(dAt, refAt).matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]).join('').replace(/\\'/g, "'");
  const from = d.indexOf('Your steps');
  const to = d.indexOf('Checked', from);
  if (from < 0 || to < 0) throw new Error('no steps in: ' + title);
  return d.slice(d.indexOf(':', from) + 1, to).split(/\(\d+\)\s/).map((s) => s.trim()).filter(Boolean);
}

const SHORT = {
  L01: 'Are we a party to the contract of carriage when we bill the shipper?',
  L02: 'How far a seller of carriage answers for loss by law, above all to a consumer',
  L08: 'What we say about other people’s papers: could somebody rely on it against us?',
  L09: 'Keeping and showing copies of FIATA forms and of other parties’ documents',
  L16: 'Kenyan personal data kept in Frankfurt; registering with Kenya’s Data Commissioner',
  L18: 'How long to keep the log of who looked at whose identity',
  L19: 'The terms of use, the privacy notice and the cookies notice, general and per country',
  L21: 'Tax on our fees: what each company must charge and show, and from when',
  L34: 'A truck sent before the release: who pays the waiting; a countdown we show that is wrong',
  L50: 'A price resting on a counter scale stamped by the county inspector; a stamp run out',
  L53: 'Which providers of sign-in codes the data notice must name, and in what role',
  L81: 'A hub’s owner seeing each of their people’s daily counts',
  L82: 'A sort centre recording the parcels not found in a bag',
  L83: 'Forgetting a closed fleet’s payout details while it is still owed money',
  L84: 'An importer’s written authorisation of its clearing agent',
  L85: 'Clearing agents’ licence numbers, recorded and checked',
  L86: 'The clearing agents’ code of conduct',
  L88: 'A clearing agent on each side of a border for a road load',
  L89: 'A clearing agent’s public record of its work',
  L90: 'The list of goods we never carry, and the sender’s tick',
  L91: 'A bus driver on a printed card, with no photo or ID number checked',
  L92: 'The driver’s tap on a hand-over list as a receipt; keeping it 30 days',
  L95: 'A criminal record check, switched on per country only where required',
  L96: 'A buyer’s return when the parcel crossed a border',
  L97: 'Goods kept overnight in a driver’s own vehicle, with a reason',
  L98: 'Drivers’ breaks and each country’s driving hours',
  L99: 'Waiting fees for a parcel left at a shop',
  L100: 'Figures from our own records, and an AI that reads them',
  L101: 'A monthly invoice to stores and businesses, for parcels paid from their balance',
  L102: 'Self-billing: our company makes the invoice for what it pays',
  L116: 'The terms of use of 28 December 2026, where they are new',
  L117: 'Clearing work put out for clearing agents: are we a broker, and what binds an agent',
  L118: 'A locked copy every night, kept 30 days, also of what somebody had deleted',
  L119: 'A carrier that sells the trip pays its shops and drivers within days, or sells no new trips',
  L124: 'The day our data leaks: whom we tell, by when, and what locked data changes',
  L128: 'The promise of our staff to keep what they see to themselves: is a typed name enough',
  L129: 'Stopping a shop, a hub, a driver or a fleet: what we owe them, and for how long it may last',
  L130: 'Money that arrives without a name: how long we keep it, and what happens to it after that',
  L131: 'Giving an account back to somebody who lost what opens it: is our check enough, and who bears a mistake',
};
const FIRST = new Set(['L01', 'L02', 'L16', 'L19', 'L21']);
// A question newly marked “before the first test” needs its short title here first.
for (const q of law) if (!SHORT[q.id]) throw new Error('no short title for ' + q.id + ': add it to SHORT');

const groups = [
  {
    id: 'done', kind: 'done', short: 'Done', title: 'Already done',
    lede: 'Checked on 20 December 2026, each with how I know. GO-LIVE.md still shows its boxes unticked, but the site answering and releasing proves its steps 1 to 8 and the release in step 9.',
    items: [
      { id: 'd-live', title: 'The server runs as live at seebuyget.com', evidence: '`https://seebuyget.com/v1/health` answered “ok” on 20 December 2026, after the Deploy run of 63f609a2 succeeded.' },
      { id: 'd-deploy', title: 'Every push is tested, then released, one release at a time', evidence: 'The releases of 20 December 2026 (1b5c2b7d, 0dd250b0, 63f609a2): each Deploy run succeeded, and the health check answered after each.' },
      { id: 'd-firstday', title: 'The first day, from an empty server, is rehearsed before every release', evidence: 'The test `first-day-from-zero` starts the app empty, as production, and walks it from the first staff account to a parcel collected and the books balanced; the tests run before every release include it, and the release of 63f609a2 passed them.' },
      { id: 'd-choices', title: 'Your choices for the first test are built', why: 'Returns are not in the first test (you, 12 October 2026); disputes and the chaos shelf are; damage is reported, not judged.', evidence: 'progress.html, the rows of 12 October 2026, shipped.' },
      { id: 'd-counter', title: 'The counter, rounds A to C: all twelve recommendations, live', evidence: 'e1d8ecbf and 4a9c99d1 (round A), 2667aceb (round B), 6e83e34d and c1a771a1 (round C), each released and answering.' },
      { id: 'd-testmode', title: 'A country can be opened to listed testers only', why: 'Built: Presence › the country › Test list, and “Testers only”. This is what makes a closed pilot possible (the steps are under “Kenya and the pilot”).', evidence: 'progress.html, the test mode rows (T1 to T6).' },
      { id: 'd-testercodes', title: 'Testers can sign up before texts go out', why: 'Built 20 December 2026: on a country’s test list, “Sign-in code” makes a code you send the tester by WhatsApp; they set their own PIN. Only numbers on the list.', evidence: 'progress.html, the row of 20 December 2026; 7454104a.' },
      { id: 'd-roads', title: 'The weekly road map no longer fails on one dropped connection', evidence: 'd39a0630: each country’s download is tried again, up to five times, a minute apart.' },
    ],
  },
  {
    id: 'server', kind: 'tick', short: 'Server, texts, email', title: 'Yours: the server, texts and email',
    lede: 'Only you can do these: they need the server, your accounts with providers, or your password manager. I cannot see from here whether they are done (I never read the server’s settings file), so tick each as you go.',
    items: [
      { id: 'y-env', need: 'needed', where: 'GO-LIVE.md, step 9', title: 'Keep the server’s settings in your password manager',
        why: 'The file holds the keys that unlock the stored data; they can never be made again.',
        steps: ['Copy it to your computer: `scp root@138.68.77.250:/opt/seebuyget/.env seebuyget.env`', 'Put it in your password manager.', 'Delete the copy on your computer.'] },
      { id: 'y-copy', need: 'needed', where: 'DigitalOcean · the server · about fifteen minutes', title: 'The nightly copy in a second place',
        why: 'Every record and photo stands on one disk. With this, a locked copy of all of it goes to a second data centre every night and is tried out every week. It costs a few dollars a month: DigitalOcean shows the price before you create it.',
        steps: ['DigitalOcean › Create › Spaces Object Storage: region Amsterdam (the server is in Frankfurt), standard storage, no CDN, a name such as `seebuyget-copies`. File listing stays private.', 'Spaces Object Storage › Access Keys › Create Access Key: Limited Access, only this bucket, Read/Write/Delete. Copy the key ID and the secret: the secret is shown once.', 'On the server, open the settings: `nano /opt/seebuyget/.env`. Fill in `BACKUP_URL` (the bucket’s “Origin Endpoint”), `BACKUP_KEY_ID` and `BACKUP_KEY_SECRET`. Leave `BACKUP_LOCK` as it is.', 'Start on them: `cd /opt/seebuyget && docker compose up -d`.', 'After a few minutes, Console › Connections: “The nightly copy” says “Saved, and tested”.', 'Put the settings file in your password manager again: without its `BACKUP_LOCK` nobody can open a copy.', 'DigitalOcean › the Droplet › Backups: on. That copy cannot be deleted from the server itself.'] },
      { id: 'y-staff1', need: 'needed', where: 'ops.seebuyget.com', title: 'The first staff account, with two-step sign-in',
        steps: ['Open ops.seebuyget.com → “Who is signing in”: Setup key → enter `GLOS_CLIENT_SECRET` from the settings file.', 'Give your name and email. The account is made with every role; its first password is shown once: into the password manager.', 'Sign out, choose Network staff, sign in with it. The first time, scan the QR code with an authenticator app and enter its six-digit code.', 'Open Settings: change the password, and type your name under “What everybody on staff promises”.'] },
      { id: 'y-mail', need: 'needed', where: 'ZeptoMail · the domain · the server', title: 'Email through ZeptoMail',
        why: 'Signing up with a PIN confirms a recovery email by a mailed code, and a second member of staff joins by an emailed link.',
        steps: ['Set up ZeptoMail for seebuyget.com.', 'On the domain: add ZeptoMail to the SPF record (today it lists only MijnDomein’s servers) and add its DKIM key. Without them, DMARC holds the mail back.', 'Put the ZeptoMail key in `/opt/seebuyget/.env`, then on the server: `cd /opt/seebuyget && docker compose up -d`.', 'Console › Connections says whether mail leaves.'] },
      { id: 'y-texts', need: 'recommended', where: 'Twilio · the console · the server', title: 'Texts through Twilio, for Kenya',
        why: 'Testers can sign up meanwhile with a code you send them by WhatsApp (the test list’s “Sign-in code”). Texts are needed before anybody else, and for a tester’s new phone or forgotten PIN. Kenya’s sender name takes about four weeks to register, so start it early.',
        steps: ['The Twilio account, registered from the Netherlands (Twilio’s route for Kenya).', 'Kenya’s sender name first: Twilio Console › Messaging › sender ID registration › Kenya. Name SeeBuyGet; use: one-time sign-in codes only; website seebuyget.com; the company’s certificate of incorporation. Safaricom delivers nothing until it is done.', 'A messaging service with SeeBuyGet as its sender, SMS Pumping Protection on, and a usage alert on the account.', 'Geo permissions in Twilio: Kenya and the Netherlands, nothing else.', 'In `/opt/seebuyget/.env`: `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET` (or `TWILIO_AUTH_TOKEN`), `TWILIO_MESSAGING_SERVICE_SID`; then `docker compose up -d`.', 'Console › Connections says texts leave; ask a code for your own number.', 'While Kenya’s name is registered, Dutch numbers already work: test real texts there.'] },
      { id: 'y-staff2', need: 'needed', where: 'the console', title: 'A second member of staff',
        why: 'Switching a country on, publishing a notice and approving staff take two different people. Needs email first.',
        steps: ['In the console: Network staff › “Add a person”. The steps ask who it is, what they will do and where. Give them Administration in every country: then the two of you need the setup key no more.', 'Sign out, sign in with the setup key, and press “Approve” beside their name.', 'Sign out, and sign in as yourself: under Network staff, “See where it stands” shows six digits. Tell them to your colleague by phone or face to face.', 'They open the emailed link, type the digits, choose a password, promise what everybody on staff promises, and set up their authenticator app at the first sign-in.'] },
      { id: 'y-privacy', need: 'needed', where: 'the console · Terms and notices', title: 'The privacy page’s facts, and its new sentences published',
        why: 'Real people’s data comes in with the first sign-up (GDPR, and Kenya’s Data Protection Act). Goes with the lawyer’s L16, L19 and L53.',
        steps: ['Send me the legal company responsible for the data: its name, address, and a contact for data questions. With those I write the rest.', 'Console › Terms and notices: at each text that says “Differs from the system’s text”, press “See what is new”, then “Take it as it is”, and go on to “Send it to a second person”.', 'A different member of staff opens it from their notice, reads every change and publishes it.'] },
      { id: 'y-leak', need: 'needed', where: '05_engineering/data-leak-plan.md · an hour', title: 'The plan for the day our data leaks: printed, filled in, practised once',
        why: 'Most countries give 72 hours to tell the authority, counted from the moment one of us knows. That day there is no time to look anything up, and the site may be off.',
        steps: ['Print the plan. Write on it by hand: your phone number, the lawyer’s, and that of one person who takes over when you cannot be reached.', 'Give a copy to every member of staff, and have them read “You think our data has leaked” in the console’s help.', 'Send L124 to the lawyer: Console › Setup › Legal.', 'Practise it once with an invented leak: “a partner’s laptop with an open sign-in was stolen in Nairobi”. Fill in who does what, up to the notice to the authority.', 'Check that the settings file in your password manager is the newest: since 31 December 2026 more of the stored data opens only with its GLOS_VAULT_KEY.'] },
      { id: 'y-lock', need: 'recommended', where: 'GO-LIVE.md, step 10 · about ten minutes', title: 'Lock the server down',
        steps: ['DigitalOcean › Networking › Firewalls, on the Droplet: port 22 from everywhere; ports 80 and 443 only from Cloudflare’s ranges (cloudflare.com/ips); everything outbound.', 'Cloudflare Zero Trust › Access › Applications: a self-hosted application for ops.seebuyget.com, with a policy listing the staff’s email addresses (free up to 50 people).', 'An uptime check on `https://seebuyget.com/v1/health` (DigitalOcean Monitoring or Cloudflare).'] },
      { id: 'y-dns', need: 'recommended', where: 'Cloudflare · MijnDomein', title: 'DNSSEC, CAA records and a security contact',
        steps: ['Switch DNSSEC on in Cloudflare and add its DS record at MijnDomein.', 'Add CAA records.', 'Choose an address for security.txt, where researchers report a flaw (nothing at seebuyget.com receives mail yet).'] },
    ],
  },
  {
    id: 'country', kind: 'tick', short: 'Kenya and the pilot', title: 'Yours: Kenya and the pilot',
    lede: 'The pilot I recommend: Kenya, a handful of shops, one hub and a few drivers you know, with Kenya open to listed testers only. Everything else can go on while it runs.',
    items: [
      { id: 'k-company', need: 'needed', where: 'the console', title: 'Kenya’s company: its details, bank account, papers and administrator',
        why: 'Senders, shops and drivers in Kenya contract with it, and its money is what parcels are priced in. Only its own administrator sets where and when it receives visitors.',
        steps: ['Console › Where we operate → under “Open a country”, “Go on” beside Kenya, or choose it and press “Start”. Seven steps do this and the next two items in the right order.', 'Step “The company”: each line says what is still to do and whose it is. Press a line, and the part it is done in opens. The bank account is one in Kenyan shillings.', 'A second member of staff looks at each paper.', '“Put these terms ready”, then give its own administrator an account under “Its administrator”: they set the office’s address, its hours and the number of its desk.'] },
      { id: 'k-figures', need: 'needed', where: 'Console › Setup › Rates & tax', title: 'Your real figures for Kenya',
        why: 'Until a figure is typed, each step pays the figure the system started from, at the scale of a dollar.',
        steps: ['Console › Setup › Rates & tax → choose Kenya’s company.', 'Under “What a parcel costs and what each step pays”, fill the eight boxes (type 0 for a step it pays nothing for).', 'Before Save, the panel says what one counter parcel brings in and what its steps pay out, and warns when they pay out more.'] },
      { id: 'k-zones', need: 'needed', where: 'Console › the country’s company › Prices and places', title: 'Kenya’s zones, and a price card made on them',
        why: 'Without a zone map in force a hub serves only the areas typed for it, word for word: a parcel to any other area is refused. Without a price card the figures the system started from can pay out more than the delivery brings in.',
        steps: ['Console › Setup › The companies › Kenya’s company › Prices → “Start”, beside “Zones and prices, step by step”. Six steps do the rest in the right order.', 'Step 1: “Start from the proposed map”, look at it, “Publish the zones”. Step 2: choose “By distance” or “One price for each size”.', 'Step 3: first your own three figures in KES (what a carrier, a hub and a driver are paid), then “Fill in the prices”. Without your own figures the costs shown say nothing in shillings.', 'Step 4: look at what each parcel leaves. Step 5: “Set the notice to 0 days” (a new card otherwise starts 30 days later), then “Ask for approval”.', 'A second member of staff opens the notice in the bell and approves the card.', 'After the first week, look on the Prices page at “Price and cost per pair of zones”: it lists first where a parcel costs more than it brings in.'] },
      { id: 'k-open', need: 'needed', where: 'Console › Where we operate · Presence', title: 'Kenya open to sign-ups, with testers only',
        steps: ['Console › Where we operate → “Go on” beside Kenya, then the step “Try it with testers”.', 'Add each tester’s number with +254, their name and what they test → “Add to the test list”.', 'Add everybody BEFORE the next step: anybody signed up there who is not on the list stops working there until it opens.', 'Read what happens when you press → “Ask for approval”. Whoever put the terms ready asks for it; a second member of staff approves it from their notice.', 'The last step, “Open to everybody”, waits until the test has gone well.'] },
      { id: 'k-people', need: 'needed', where: 'the apps · Console › Joining the network', title: 'The pilot’s people: a handful of shops, one hub, a few drivers',
        why: 'People you know, who will tell you what goes wrong.',
        steps: ['Each signs up in their own app with the number on the test list.', 'Under “Joining the network”, staff press “Check and decide” at each and go through the steps: the card, the licence, the place (a fleet takes two members of staff).', 'Agree a day, and a way for them to reach you.'] },
      { id: 'k-swahili', need: 'recommended', where: 'progress.html', title: 'Swahili read by a speaker',
        why: 'The Swahili words were written by Claude and not yet read by a speaker; a Kenyan pilot reads them. The list is on progress.html (“The shelf’s colour words…”), and each release has a “Words to check” page.' },
    ],
  },
  {
    id: 'law', kind: 'law', short: 'The lawyer', title: 'The lawyer: before the first test',
    lede: 'The ' + law.length + ' questions marked “Before the first test” and still open. In the console, Setup › Legal, share them with your lawyer by a link; the answers come back there. Tap the box to move each one from Not sent, to Sent, to Answered; once answered, record the answer in the console. Each says what the product does meanwhile. Send these five first, because every sign-up touches them: L01, L02, L16, L19 and L21.',
    items: law.map((q) => ({ id: q.id, need: 'needed', title: SHORT[q.id], area: q.area, nations: q.nations, q: q.q, moment: q.moment, case: q.case, meanwhile: q.meanwhile, first: FIRST.has(q.id) }))
      .sort((a, b) => Number(b.first) - Number(a.first) || a.id.localeCompare(b.id)),
  },
  {
    id: 'walk', kind: 'tick', short: 'Walk-through', title: 'Walk through it once, on the live server',
    lede: 'The tests prove the server can do the day; walking it proves a person can. Do each round once on your phone before the testers come. The steps are the ones on progress.html.',
    items: [
      ['w-a', 'The counter, round A: proof of hand-in, what stayed and why, a booked parcel with no signal'],
      ['w-b', 'The counter, round B: the sender’s receipt, a booked parcel refused with why, store orders photographed and weighed, scanned or typed'],
      ['w-c1', 'The counter, round C part 1: goods we never carry, said before booking and at the counter; bus drivers on a printed card'],
      ['w-c2', 'The counter, round C part 2: the driver confirms the loose parcels a shop handed them; the shop answers a short list'],
    ].map(([id, t]) => ({ id, who: 'walk', need: 'needed', title: t.replace(/^The counter, /, 'The counter, ').replace(/: .*/, ''), why: t.replace(/^[^:]*: /, '').replace(/^./, (c) => c.toUpperCase()), steps: stepsOf(t) })),
  },
  {
    id: 'later', kind: 'tick', short: 'Can wait', title: 'Not needed for the first test',
    lede: 'Yours, but none of these stands in the pilot’s way.',
    items: [
      { id: 'l-weight', need: 'later', title: 'Decide: is a store billed when its order weighs more than booked?', why: 'Today the difference is kept and the store told, never re-priced (your rule of 13 November 2026).' },
      { id: 'l-roads', need: 'later', where: 'progress.html, “The road engine on a server of its own”', title: 'Road distances: the road engine on its own Droplet', why: 'Until then, distances are estimated, as now. The 13 steps are on progress.html.' },
      { id: 'l-gs1', need: 'later', where: 'GS1', title: 'SeeBuyGet’s own GS1 company prefix', why: 'Location numbers for hubs and collection points; the steps are on progress.html.' },
      { id: 'l-nl-zones', need: 'later', where: 'Console › the country’s company › Prices and places', title: 'The Netherlands: its zones published, and a price card, before the first order',
        why: 'Found on 31 December by a rehearsal of the whole way: with no zone map no order can be placed between two Dutch towns, and with no price card a small parcel to the next town brought in €1.51 and paid out €2.48. This also comes before the family test game.',
        steps: ['Console › Setup › The companies › the Dutch company › Prices → “Start”, beside “Zones and prices, step by step”.', 'Go through the six steps: publish the proposed zones, choose how parcels are priced, your own three figures in euros, the prices, what they leave, “Set the notice to 0 days”, “Ask for approval”.', 'A second member of staff opens the notice in the bell and approves the card.'] },
      { id: 'l-eu-partner', need: 'later', where: 'Revolut Business · the Partner app · Console › The companies', title: 'A partner in the European Union: its account at Revolut Business, and its payment key',
        why: 'Its shops, hubs and drivers are paid once a day out of its own account, and our system can pay only from an account at Revolut Business. The steps in the console check the account twice and the key once more, and nobody of ours ever sees the key.',
        steps: ['Before the partner opens an account, say that it has to be at Revolut Business, in the company’s own name and in euros.', 'The partner: Partner app › Bank → “Give your account”, with a statement or a letter of the bank, and somebody who agrees with name and phone number.', 'Console › Setup › The companies › the partner → “Its account and its payment key, step by step” → “Start”. One of you checks the account and calls the company, a second one confirms it.', 'The partner: Partner app › Money → “Put in your key”. Three steps say what to press at Revolut Business, and show the public key to paste if it asks for one. It sends the key to nobody.', 'Look along at the first one: whether Revolut’s page reads as the steps say, and whether it asks for a public key. Our system is ready for both, but neither was tried at the real Revolut yet.', 'A second member of staff opens the notice and presses “Switch real money on”.', 'Keep little money in the account for the first day, and look the next morning whether the first payment arrived.'] },
      { id: 'l-mollie-connect', need: 'later', where: 'Mollie · the server', title: 'Mollie connected to our server, for payments at the counters of a partner in the European Union',
        why: 'Without it a partner sees no button to connect its own Mollie account, and its counters take no real payment. Done once, for all partners.',
        steps: ['In your own Mollie account, open Developers and make an app for “Connect”. It asks where people come back to: https://seebuyget.com/v1/sbg/mollie/oauth/callback', 'Put the app’s ID and its secret in the server’s .env, as GLOS_MOLLIE_CLIENT_ID and GLOS_MOLLIE_CLIENT_SECRET. Never in a chat.', 'Leave GLOS_MOLLIE_LIVE out while you try it: everything is then test money. Set it to true on the day it is real.', 'On the server: cd /opt/seebuyget && docker compose up -d', 'Keep both in your password manager.'] },
      { id: 'l-nl', need: 'later', where: 'Console › Presence', title: 'The Netherlands into test mode, and the Netherlands–Bulgaria route', why: 'Both on progress.html, for after the Kenyan pilot.' },
      { id: 'l-car', need: 'later', where: 'Google Play · Firebase', title: 'Messages in the car: a Play developer account and a Firebase project' },
      { id: 'l-review', need: 'later', where: 'GO-LIVE.md, step 9', title: 'The review code, only if you want testers in before Kenya’s sender name is registered', why: 'New accounts sign up with 000000, shown on the screen, until the day you give. Anyone can then sign up with any number, so only together with “Testers only”.' },
      { id: 'l-speed', need: 'later', title: 'The front page’s speed: fewer fonts?', why: '3.7 seconds to its main content on a slow phone, against 2.5; most of the weight is six font files. Fewer fonts changes how the headings look: your call.' },
      { id: 'l-search', need: 'later', where: 'Bing · Search Console · Cloudflare', title: 'The site registered with the search engines' },
    ],
  },
];

const tpl = fs.readFileSync(__dirname + '/go-live.template.html', 'utf8');
const json = JSON.stringify({ groups }).replace(/</g, '\\u003c');
if (!tpl.includes('/*DATA*/')) throw new Error('no placeholder');
fs.writeFileSync(G + 'go-live.html', tpl.replace('/*DATA*/', () => json).replace(/\n/g, '\r\n'));
const n = groups.reduce((a, g) => a + g.items.length, 0);
console.log('ok', n, 'items;', groups.map((g) => g.id + ' ' + g.items.length).join(', '));
console.log('walk steps:', groups.find((g) => g.id === 'walk').items.map((i) => i.steps.length).join(' '));
