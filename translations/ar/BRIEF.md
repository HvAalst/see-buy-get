# Translating SeeBuyGet into Arabic (ar), version 1

SeeBuyGet is a parcel and freight network. Small shops take parcels in and hand them out. Sort hubs bag and sort them.
Drivers and carriers carry them. People send parcels from their phone (the Send app), online stores ship orders, and
companies post loads of freight. Staff of SeeBuyGet work on a console. You translate what these people read: buttons,
labels, notices, e-mails, refusals, help articles and training lessons. Readers are in Egypt, the Gulf, the Levant,
Sudan and North Africa: write **Modern Standard Arabic** (الفصحى المعاصرة), plain and current, never a dialect.

Your translation is version 1. An Arabic proofreader reviews it later, so be correct and plain rather than clever.

## Your job

1. Read this brief and `glossary.ar.md` (both in `translations/ar/`) first. If `translations/ar/out/base.01.json` …
   `base.05.json` exist, skim them: they hold the common buttons and words every screen shares; say them the same way.
2. For each part you are given, read `translations/ar/parts/<id>.json`: an object `{ "key": "English phrase" }`.
   Part kinds: `<file>.<nn>` = the apps' words; `srv.<file>.<nn>` = the server's notices, e-mails and refusal
   sentences; `trn.<lesson>.<nn>` = a training lesson (its keys are paths such as `pages.balance.steps.0`).
3. Write `translations/ar/out/<id>.json` with **exactly the same keys, in the same order**, each value the Arabic
   phrase. UTF-8, valid JSON, nothing else. Write the file with your file-writing tool, in one go per part.
4. From the `translations` folder run `node tools/check.cjs ar <id> [<id> …]`. It must say `PASS` for every part.
   Fix and re-run until it does. Read its warnings: a phrase with no Arabic letter is acceptable ONLY when it is a
   name, a code or a unit; quoted labels must match the English count.
5. Write the words you chose that the glossary does not cover, one line each (`English → Arabic`), to
   `translations/ar/out/notes-<your batch name>.md`. Do not edit the glossary.
6. Run NOTHING else: no tests, no builds, no installs, no servers, no git. This machine shuts down under load.

## How to write

- **Plain Modern Standard Arabic**, short sentences, everyday words: these readers are shopkeepers, drivers and
  senders, many reading on a small phone. Avoid heavy classical constructions.
- **Buttons** are short (one to three words), as a **verbal noun (مصدر)**, the way Arabic software writes them:
  «حفظ»، «إرسال»، «فتح»، «إلغاء»، «إعادة المحاولة». Titles and tabs are short nouns.
- **Addressing the reader**: prefer wording that needs no gender (a verbal noun, a passive, «يمكنك» …). Where a
  gendered form cannot be avoided, use the masculine singular, the convention of Arabic software. Never mix
  singular and plural address in one sentence.
- **Keep the meaning exactly**: never add, drop or soften a condition, a number, a "not", or who does what. A statement
  stays a statement; an order stays an order. **Money sentences are exact**: who pays whom, how much, when, refunds.
- **Punctuation**: the Arabic comma «،», semicolon «؛» and question mark «؟». Numbers you write yourself in Western
  digits (0–9), as the app writes amounts and dates: «24 ساعة».
- The screen runs right to left; mixed Latin names and placeholders inside Arabic text are fine.

## What must stay exactly as it is

- **Placeholders**: `{name}`, `{amount}`, `{plate}`, `{n}` … keep every one, spelled exactly in Latin letters, as in the
  English. Move them where Arabic word order needs them. Never translate the word inside the braces.
- **Counted words**: `{n, plural, one {# parcel} other {# parcels}}` keeps its structure; translate the words inside.
  Arabic counts in `zero`, `one`, `two`, `few` (3–10), `many` (11–99) and `other`. Use `one`, `two`, `few`, `many` and
  `other` so the noun agrees with the number:
  `{n, plural, one {طرد واحد} two {طردان} few {# طرود} many {# طردًا} other {# طرد}}`.
  Keep any `=0 {…}` the English has. `#` stays. Every counted phrase must keep `other`.
- **Quoted labels** in curly quotes `“…”` (a button or screen named in a sentence): keep the English curly quotes `“` `”`
  exactly (NOT « » and not "…": the app draws them as chips), and translate the label inside exactly as you translated
  that button. A route `“A › B › C”` keeps its `›` marks.
- **Names stay in Latin letters**: SeeBuyGet, M-Pesa, Mollie, iDEAL, telebirr, Chapa, Google, WhatsApp, Telegram.
  The apps are names: “the Send app” = «تطبيق Send»; likewise Shop, Driver, Hub, Fleet, Store, Business, Partner. But
  the same word used as a plain noun is translated (a shop = محل; a store = متجر إلكتروني).
- **Codes and units**: PIN stays PIN («رمز PIN»), QR code = «رمز QR», and kg, km, m³, cm, EUR, KES, ETB stay in Latin
  letters; GS1, GLN, SSCC, CMR, ADR, IATA stay. VAT = ضريبة القيمة المضافة.
- **Markup**: keep any `\n`, `**`, `*`, `<…>`, URL, e-mail address and code example exactly where the English has them.

## When unsure

Choose the plain, literal meaning and note it in your notes file. Never leave a phrase in English unless it is a name,
a code or a unit.
