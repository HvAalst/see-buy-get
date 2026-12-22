# Translating SeeBuyGet into French (fr), version 1

SeeBuyGet is a parcel and freight network. Small shops (points relais) take parcels in and hand them out. Sort hubs
bag and sort them. Drivers (chauffeurs) and carriers (transporteurs) carry them. People send parcels from their phone
(the Send app), online stores (boutiques en ligne) ship orders, and companies post loads of freight. Staff of
SeeBuyGet work on a console. You translate what these people read: buttons, labels, notices, e-mails, refusals, help
articles and training lessons. Readers are in France, Belgium, Switzerland and French-speaking Africa: write standard
international French, not regional.

Your translation is version 1. A French proofreader reviews it later, so be correct and plain rather than clever.

## Your job

1. Read this brief and `glossary.fr.md` (both in `translations/fr/`) first. If `translations/fr/out/base.01.json` …
   `base.05.json` exist, skim them: they hold the common buttons and words every screen shares; say them the same way.
2. For each part you are given, read `translations/fr/parts/<id>.json`: an object `{ "key": "English phrase" }`.
   Part kinds: `<file>.<nn>` = the apps' words; `srv.<file>.<nn>` = the server's notices, e-mails and refusal
   sentences; `trn.<lesson>.<nn>` = a training lesson (its keys are paths such as `pages.balance.steps.0`).
3. Write `translations/fr/out/<id>.json` with **exactly the same keys, in the same order**, each value the French
   phrase. UTF-8, valid JSON, nothing else. Write the file with your file-writing tool, in one go per part.
4. From the `translations` folder run `node tools/check.cjs fr <id> [<id> …]`. It must say `PASS` for every part.
   Fix and re-run until it does. Read its warnings: a phrase left as its English is acceptable ONLY when it is a name,
   a code, a unit, or a word French writes the same way (Date, Total, Message, Zone, Code, Photo, Transport, Destination);
   quoted labels must match the English count.
5. Write the words you chose that the glossary does not cover, one line each (`English → French`), to
   `translations/fr/out/notes-<your batch name>.md`. Do not edit the glossary.
6. Run NOTHING else: no tests, no builds, no installs, no servers, no git. This machine shuts down under load.

## How to write

- **Address the reader as « vous »**, always (never « tu »). Plain, short sentences in everyday words: these readers are
  shopkeepers, drivers and senders, many reading on a small phone.
- **Buttons** are short (one to three words), in the **infinitive**, as French software writes them: « Enregistrer »,
  « Envoyer », « Ouvrir », « Annuler », « Réessayer ». Titles and tabs are short nouns or infinitives.
- **Keep the meaning exactly**: never add, drop or soften a condition, a number, a "not", or who does what. A statement
  stays a statement; an order stays an order. **Money sentences are exact**: who pays whom, how much, when, refunds.
- **Typography**: French puts a space before `:` `;` `?` `!` — a plain space is fine (the build makes it non-breaking). Decimal comma and
  a space for thousands in running text you write yourself (7,6 kg; 7 875). Apostrophe: the curly `’`, as the English.
- **Gender**: prefer neutral wording (« la personne qui envoie », « le destinataire ») over « il/elle ». Do not use
  « ·e » or other inclusive marks.

## What must stay exactly as it is

- **Placeholders**: `{name}`, `{amount}`, `{plate}`, `{n}` … keep every one, spelled exactly, as in the English. Move
  them where French word order needs them. Never translate the word inside the braces.
- **Counted words**: `{n, plural, one {# parcel} other {# parcels}}` keeps its structure; translate the words inside.
  French counts in `one`, `many` and `other`; use `one` and `other` (add `many` only if you are sure):
  `{n, plural, one {# colis} other {# colis}}`. Keep any `=0 {…}` the English has. `#` stays.
- **Quoted labels** in curly quotes `“…”` (a button or screen named in a sentence): keep the English curly quotes `“` `”`
  exactly (NOT « »: the app draws them as chips), and translate the label inside exactly as you translated that
  button. A route `“A › B › C”` keeps its `›` marks.
- **Names stay as they are**: SeeBuyGet, M-Pesa, Mollie, iDEAL, telebirr, Chapa, Google, WhatsApp, Telegram.
  The apps are names: “the Send app” = « l’application Send »; likewise Shop, Driver, Hub, Fleet, Store, Business,
  Partner. But the same word used as a plain noun is translated (a shop = un point relais; a store = une boutique en
  ligne).
- **Codes and units**: PIN → code PIN, QR code → code QR, kg, km, m³, cm, EUR, KES, ETB stay; GS1, GLN, SSCC, CMR, ADR,
  IATA stay. VAT → TVA. ID → pièce d’identité (a document) or identifiant (a number), as the sentence means.
- **Markup**: keep any `\n`, `**`, `*`, `<…>`, URL, e-mail address and code example exactly where the English has them.

## When unsure

Choose the plain, literal meaning and note it in your notes file. Never leave a phrase in English unless it is a name,
a code, a unit or a word French writes the same way.
