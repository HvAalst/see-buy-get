# If our data has leaked: the plan for that day

31 December 2026. For the owner, our staff and the lawyer. Not checked by a lawyer yet: question L124 in the console
(Setup › Legal). Keep a printed copy: on that day the site may be off.

A leak is any of these: somebody got into the server or a copy of it; a staff account was used by somebody else; a file or a
link with people's data went to the wrong person; a phone or computer with an open sign-in was lost.

## The clock

**The 72 hours start when one of us knows, not when we are sure.** Write down the day and the hour first. A first notice with
"we are still looking" is allowed and is better than a late one.

## Who does what

| When | What | Who |
|---|---|---|
| At once | Tell the owner by phone, day or night. Write down what was seen, when and by whom. Delete nothing. | whoever sees it |
| First hour | Decide that this plan runs, and who writes the log. Call the lawyer. | the owner |
| First hour | Close the hole (below). Keep a copy of the server as it is first: DigitalOcean › the Droplet › Snapshots. | the owner, with Claude |
| Same day | Find out: which data, of how many people, in which countries, from when to when, and whether the keys went too. | the owner, with Claude |
| Within 72 hours | Tell the authority of each country whose people are in it (below). | the owner, with the lawyer |
| Same day as that | Tell the people, where they must be told. Tell the partner companies of those countries. | that country's staff |
| Within a month | Write down what happened, what we did and what we changed. Keep it, also when no authority had to be told. | the owner |

One person speaks for us outside: the owner. Staff answer a question with: "We are looking into it, and you hear from us."

## What a thief could read

| What | From a copy of the database or of the files | From the whole server, settings file included |
|---|---|---|
| Names, national ID numbers and phone numbers of the people who work with us | locked | readable |
| Where somebody is paid: mobile-money numbers, bank accounts, payment codes | locked | readable |
| Passport and driving licence numbers, border manifests | locked | readable |
| ID photos that still wait for staff | locked | readable |
| Company details and papers, a partner's bank lines | locked | readable |
| Orders made with a link from a chat | locked | readable |
| Passwords and PINs | a print only, never the word itself | a print; a short PIN can be guessed from it |
| **Parcels: names, phone numbers, the shop** | **readable** | readable |
| **Messages, photos of parcels, positions of drivers** | **readable** | readable |
| The nightly copy in the second place | locked with a key of its own | readable |

The keys stand in the server's settings file, beside the data. **So the first question is always: did they have the settings
file?** If nobody can say no, count everything as readable.

## Closing the hole

What fits, in this order:

1. **One sign-in.** Of our staff: Console › Network staff, “Take away”; the open sessions end at once. Of a partner: they change
   their PIN or password under Settings, which signs them out everywhere. Console › “What staff opened” shows what was looked at.
2. **The site off,** when data is still going out. On the server: `cd /opt/seebuyget && docker compose stop web`. Nothing is
   lost. `docker compose start web` puts it back.
3. **Everybody signed out:** a new `GLOS_AUTH_SECRET` in `/opt/seebuyget/.env`, then `docker compose up -d`. Everybody signs in
   again with their own PIN or password.
4. **The settings file was seen:** also new keys at Twilio, ZeptoMail, Cloudflare, DigitalOcean (the storage and the account),
   GitHub, and a new setup key (`GLOS_CLIENT_SECRET`). Take the old ones back at each provider.
5. **A server that was taken over is not cleaned.** Make a new one and put the last good night back on it (DEPLOY.md, "Putting a
   night back").

**Never change `GLOS_VAULT_KEY`, `GLOS_PHONE_PEPPER`, `GLOS_IDENTITY_PEPPER` or `BACKUP_LOCK` by hand.** With a new value, what is
locked no longer opens, for us either. If that key went out, everything has to be locked again with a new one: a program we
do not have yet, and Claude writes it that day.

## Telling the authority

| Country | Whom | By when | Must the people be told? |
|---|---|---|---|
| Netherlands | Autoriteit Persoonsgegevens, web form | 72 hours | yes, where the risk to them is high |
| Bulgaria | КЗЛД (Commission for Personal Data Protection) | 72 hours | the same |
| Romania | ANSPDCP | 72 hours | the same |
| Kenya | Office of the Data Protection Commissioner | 72 hours | yes, unless it was locked and harm is unlikely |
| Ethiopia | Ethiopian Communications Authority | 72 hours | yes, with exceptions; which, the lawyer says |
| Uganda | Personal Data Protection Office | at once | sources differ; the lawyer says |
| Tanzania | Personal Data Protection Commission | "without undue delay"; we take 72 hours | not by law, it seems; we do it where they can be harmed |

In the European Union an authority need not be told only where a risk to people is unlikely. People need not be told where
the data was locked and the key is safe; the authority can still ask us to. A partner company that stands in for us may
have a duty of its own: tell it the same day.

What the notice says: what happened and when; which kinds of data; about how many people; what it can mean for them; what
we have done and will do; whom to call. What we do not know yet, we say so and send later.

## What the people read

In their own language, in the app and by email where we have one. A text carries only sign-in codes (our rule), so no text.

> On [day] somebody got into [what]. They could read [which data] of yours. They could not read [what was locked].
> What you can do: [change your PIN; trust no message that asks you to pay on another number].
> We have [what we did]. Questions: [name, address].

Never write "your data is safe" as long as we do not know it.

## Before it happens

- Fill in, on the printed copy: the phone numbers of the owner, the lawyer and one person who takes over.
- Keep the server's settings in the password manager: without them we cannot open our own data either.
- The copies made before each release (`/opt/seebuyget/backups/`, the last seven) hold what was readable when they were made. Those
  from before the locking are gone after seven more releases.
- Ask the lawyer L124.
- Practise it once, for an hour, with an invented leak: "a partner's laptop with an open sign-in was stolen in Nairobi".
- Before there are many real users: the key with a separate key service, so that a stolen server no longer holds both.

## Where the rules come from

- European Union: GDPR, articles 33 and 34 ([72 hours](https://www.legislation.gov.uk/eur/2016/679/chapter/IV/section/2),
  [locked data](https://gdpr.eu/article-34/)).
- Kenya: Data Protection Act 2019, section 43
  ([summary](https://bowmanslaw.com/insights/kenya-a-few-insights-on-navigating-data-breaches-in-kenya-under-the-kenyan-data-protection-law/),
  [the Commissioner's guidance](https://www.kenyans.co.ke/news/129730-odpc-outlines-steps-companies-must-take-when-kenyans-personal-data-exposed)).
- Ethiopia: Proclamation 1321/2024 ([Mehrteab & Getu](https://mehrteableul.com/insight/legal-update-on-personal-data-protection-under-the-ethiopian-regime/),
  [Michalsons](https://www.michalsons.com/blog/the-ethiopian-data-protection-law/75488)).
- Uganda: Data Protection and Privacy Act 2019, section 23 ([DLA Piper](https://www.dlapiperdataprotection.com/index.html?t=law&c=UG)).
- Tanzania: Personal Data Protection Act, section 27(5)
  ([Clyde & Co](https://www.clydeco.com/en/insights/2026/02/notification-obligations-arising-from-personal-dat)).

For the African countries we read lawyers' and newspapers' summaries, not the Acts themselves.
