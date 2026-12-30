# Translating the SeeBuyGet Driver app into Polish (pl), version 1

SeeBuyGet is a parcel and freight network. Small shops take parcels in and hand them out, sort hubs sort them in bags, companies post loads
of freight, and drivers and couriers carry all of it: with a lorry, a van, a motorbike, a bicycle. You translate what a DRIVER reads: the
buttons, labels and sentences of the Driver app, its help, the notices on the phone, the reasons why something was refused, and a lesson.
Readers: drivers from Poland who drive in the Netherlands, Germany, Belgium and France, often for a foreign company. Many do not read much: they stand at a gate, with gloves on, with a small phone. Short sentences, everyday words.

A native speaker reviews this later: be correct and plain rather than clever.

## Your job

1. Read this brief and `glossary.pl.md` (both in `translations/pl/`) first. Use the glossary's words every time.
2. For each part you are given, read `translations/pl/parts/<id>.txt`. Each line is `number|key|English`. The key tells you where the words
   stand (`…title`, `…btn`, `…hint`, `refuse.…` = why something was refused, `dispatch.….body` = the text of a notice); it is never translated.
   `\n` in a line is a line break and stays `\n`.
3. Write `translations/pl/out/<id>.json`: `{ "1": "…", "2": "…" }`, one entry for EVERY number, in order, nothing else. UTF-8, valid JSON
   (a straight `"` inside a text is written `\"`). Use your file-writing tool, one go per part.
4. From the folder `translations` run `node tools/check.cjs pl <id> [<id> …]`. It must say PASS for every part; correct and run again until it
   does. (After PASS it writes the keys back into your file; that is right. To correct a phrase after that, edit it by its key.) Read its
   warnings: "left as its English" is right ONLY for a name, a code, a unit or a word Polish writes the same; "numbers ≠ English" means a
   figure was dropped or added: put it right, unless it is a number written out in words.
5. Then `node tools/voice.cjs pl <id> [<id> …]`: it lists forms that guess whether somebody is a man or a woman. Rewrite each one, unless its subject is a masculine
   noun (kierowca, водитель) or it is no verb at all; then check again.
6. Run NOTHING else: no tests, no builds, no installs, no servers, no git, no searching through the project. This machine shuts down under load.

## Keep the meaning exactly

- Never add, drop or soften a condition, a number, a "not", or who does what. A statement stays a statement; an order stays an order; a
  question stays a question. "may" is permission or possibility, "must" is a duty: keep which one it is.
- **Money sentences are exact**: who pays whom, how much, when, and what is NOT paid. Read them twice.
- **Safety sentences are exact**: resting, hours, heights, weights, dangerous goods, "only when you stand still".
- Do not translate from the first words alone: read the whole sentence, and the lines before and after it.

## How to write Polish

- **Address the driver directly, second person singular, as Polish apps do**: „Wybierz język”, „Twoja zmiana”, „Możesz jechać”. Never „Pan/Pani”.
- **Never guess whether the driver is a man or a woman.** No past tense in the second person („zrobiłeś”, „zrobiłaś”, „zrobiłeś(-aś)”): say it
  another way: „Zmiana rozpoczęta”, „Kod wysłano”, „Masz już konto”, „Nie udało się…”. The same for `{name}`: not „{name} przyjął(-ęła)”
  but „Przyjęte przez: {name}” or „{name}: oferta przyjęta”. Nouns such as kierowca, nadawca, odbiorca take their own gender: „nadawca zapłacił”.
- **Buttons** are short, in the imperative: „Zapisz”, „Wyślij”, „Anuluj”, „Otwórz”, „Spróbuj ponownie”. Titles are short nouns: „Twój pojazd”.
- What „we” do stays „my”: „Wyślemy kod”, „Nie znamy tej drogi”.
- Decimal comma and a space for thousands in figures you write yourself (7,6 kg; 7 875). A long dash with spaces ( — ) as the English.
- Polish letters always (ą ć ę ł ń ó ś ź ż). No English words where Polish has its own.

## What must stay exactly as it is

- **Placeholders** `{name}`, `{amount}`, `{plate}`, `{n}` …: keep every one, spelled exactly. Never translate the word inside the braces. Move
  them where the word order needs them.
- **A placeholder is not declined.** Its value is a name, a code or a figure in its basic form, so put a noun before it that takes the
  ending: „w hubie {hub}”, „do punktu {shop}”, „ładunek {code}”, „pojazd {plate}”, „firma {company}”, „kierowca {name}”, „kraj: {country}”. Never „do {shop}” where the name would need another ending.
- **Counted words.** `{n, plural, one {# parcel} other {# parcels}}` keeps its structure and ALWAYS gets four forms, one, few, many and other:
  `{n, plural, one {# paczka} few {# paczki} many {# paczek} other {# paczki}}` (one = 1; few = 2, 3, 4, 22; many = 0, 5–21, 25; other = fractions: genitive singular).
  Keep any `=0 {…}` the English has. `#` is the number and stays. If a verb or adjective goes with the number, put it inside the forms.
- **Quoted labels** in curly quotes “…” name a button or a screen: keep the English curly quotes “ ” exactly (NOT „ ” and not « »: the app draws them as buttons), and
  translate the label inside exactly as that button is translated. A path “A › B › C” keeps its › marks.
- **Names stay**: SeeBuyGet, M-Pesa, Mollie, iDEAL, telebirr, Chapa, Google Maps, WhatsApp, Telegram, Android, iPhone. The apps are names and are
  not translated: “the Driver app” = „aplikacja Driver”, “the Fleet app” = „aplikacja Fleet”, likewise Send, Shop, Hub, Store, Business. The same word as a plain noun IS translated (a driver = kierowca, a shop = punkt).
- **Codes and units** stay: PIN, QR, GPS, GS1, SSCC, CMR, ADR, IATA, kg, km, m³, cm, km/h, EUR, KES. VAT = VAT. ID = dokument tożsamości (a document) or numer (a number), as the sentence means.
- Keep any `**`, `*`, `<…>`, web address, e-mail address and code example where the English has them. “·”, “—”, “→” and “…” stay.
- Never leave a phrase in English because it is hard: choose the plain, literal meaning.
