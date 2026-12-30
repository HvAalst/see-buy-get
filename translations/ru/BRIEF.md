# Translating the SeeBuyGet Driver app into Russian (ru), version 1

SeeBuyGet is a parcel and freight network. Small shops take parcels in and hand them out, sort hubs sort them in bags, companies post loads
of freight, and drivers and couriers carry all of it: with a lorry, a van, a motorbike, a bicycle. You translate what a DRIVER reads: the
buttons, labels and sentences of the Driver app, its help, the notices on the phone, the reasons why something was refused, and a lesson.
Readers: drivers who read Russian as their first or second language: from Belarus, Ukraine, Moldova, the Baltic states, Georgia, Kazakhstan, Uzbekistan, Kyrgyzstan and Tajikistan. They drive in the European Union, often for a Polish or Lithuanian company. So: neutral, standard Russian; nothing that belongs to Russia alone (no госуслуги, СТС, ОСАГО, рубли, ГИБДД). Many do not read much: they stand at a gate, with gloves on, with a small phone. Short sentences, everyday words.

A native speaker reviews this later: be correct and plain rather than clever.

## Your job

1. Read this brief and `glossary.ru.md` (both in `translations/ru/`) first. Use the glossary's words every time.
2. For each part you are given, read `translations/ru/parts/<id>.txt`. Each line is `number|key|English`. The key tells you where the words
   stand (`…title`, `…btn`, `…hint`, `refuse.…` = why something was refused, `dispatch.….body` = the text of a notice); it is never translated.
   `\n` in a line is a line break and stays `\n`.
3. Write `translations/ru/out/<id>.json`: `{ "1": "…", "2": "…" }`, one entry for EVERY number, in order, nothing else. UTF-8, valid JSON
   (a straight `"` inside a text is written `\"`). Use your file-writing tool, one go per part.
4. From the folder `translations` run `node tools/check.cjs ru <id> [<id> …]`. It must say PASS for every part; correct and run again until it
   does. (After PASS it writes the keys back into your file; that is right. To correct a phrase after that, edit it by its key.) Read its
   warnings: "left as its English" is right ONLY for a name, a code, a unit or a word Russian writes the same; "numbers ≠ English" means a
   figure was dropped or added: put it right, unless it is a number written out in words.
5. Then `node tools/voice.cjs ru <id> [<id> …]`: it lists forms that guess whether somebody is a man or a woman. Rewrite each one, unless its subject is a masculine
   noun (kierowca, водитель) or it is no verb at all; then check again.
6. Run NOTHING else: no tests, no builds, no installs, no servers, no git, no searching through the project. This machine shuts down under load.

## Keep the meaning exactly

- Never add, drop or soften a condition, a number, a "not", or who does what. A statement stays a statement; an order stays an order; a
  question stays a question. "may" is permission or possibility, "must" is a duty: keep which one it is.
- **Money sentences are exact**: who pays whom, how much, when, and what is NOT paid. Read them twice.
- **Safety sentences are exact**: resting, hours, heights, weights, dangerous goods, "only when you stand still".
- Do not translate from the first words alone: read the whole sentence, and the lines before and after it.

## How to write Russian

- **Address the driver as «вы»**, with a small letter («ваш», «вам»). Never «ты». The past tense with «вы» is plural and names no gender: «вы начали смену».
- **Never guess whether a person is a man or a woman.** For `{name}`: not «{name} принял(а)» but «Принято: {name}» or the present tense
  «{name} принимает». Nouns such as водитель, отправитель, получатель take their own gender: «отправитель заплатил».
- **Buttons** are short, in the infinitive: «Сохранить», «Отправить», «Отменить», «Открыть», «Повторить». Instructions inside a sentence are in the
  imperative: «Выберите язык», «Покажите код». Titles are short nouns: «Ваша машина».
- What „we” do stays «мы»: «Мы отправим код».
- Decimal comma and a space for thousands in figures you write yourself (7,6 кг; 7 875). A long dash with spaces ( — ).
- Write ё where it is ё (ещё, её, счёт). Cyrillic letters only inside Russian words: never a Latin a, e, o, c, p, x among them.

## What must stay exactly as it is

- **Placeholders** `{name}`, `{amount}`, `{plate}`, `{n}` …: keep every one, spelled exactly. Never translate the word inside the braces. Move
  them where the word order needs them.
- **A placeholder is not declined.** Its value is a name, a code or a figure in its basic form, so put a noun before it that takes the
  ending: «в хаб {hub}», «в пункт {shop}», «груз {code}», «машина {plate}», «компания {company}», «водитель {name}», «страна: {country}». Never «в {shop}» where the name would need another ending.
- **Counted words.** `{n, plural, one {# parcel} other {# parcels}}` keeps its structure and ALWAYS gets four forms, one, few, many and other:
  `{n, plural, one {# посылка} few {# посылки} many {# посылок} other {# посылки}}` (one = 1, 21, 31; few = 2, 3, 4, 22; many = 0, 5–20, 25; other = fractions: genitive singular). Because „one” is also 21, always write `#` in it, never the word «один» alone.
  Keep any `=0 {…}` the English has. `#` is the number and stays. If a verb or adjective goes with the number, put it inside the forms.
- **Quoted labels** in curly quotes “…” name a button or a screen: keep the English curly quotes “ ” exactly (NOT « » and not „ ”: the app draws them as buttons), and
  translate the label inside exactly as that button is translated. A path “A › B › C” keeps its › marks.
- **Names stay**: SeeBuyGet, M-Pesa, Mollie, iDEAL, telebirr, Chapa, Google Maps, WhatsApp, Telegram, Android, iPhone. The apps are names and are
  not translated: “the Driver app” = «приложение Driver», “the Fleet app” = «приложение Fleet», likewise Send, Shop, Hub, Store, Business. The same word as a plain noun IS translated (a driver = водитель, a shop = пункт выдачи).
- **Codes and units** stay: PIN, QR, GPS, GS1, SSCC, CMR, ADR, IATA, kg, km, m³, cm, km/h, EUR, KES. In a Russian sentence the units are written кг, км, м³, см, км/ч, л, мин, ч. VAT = НДС. ID = удостоверение личности (a document) or номер (a number), as the sentence means.
- Keep any `**`, `*`, `<…>`, web address, e-mail address and code example where the English has them. “·”, “—”, “→” and “…” stay.
- Never leave a phrase in English because it is hard: choose the plain, literal meaning.
