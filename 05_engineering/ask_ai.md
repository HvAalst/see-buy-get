# Questions in the help, answered from our own pages

Owner, 2026-12-24: "It doesn't make up things but it records the questions that it didn't have an answer for. Staff see them.
Based on the data inside the platform."

At the top of every app's Help, and of the public help page, is one field: **Ask a question**. The answer comes from:

- the help articles (every app's; our staff's own only in the console),
- the published lessons of the app it is asked in,
- the public logistics directory (approved firms),
- the list of countries that are open, being tested, or open for signing up.

It looks into nobody's account, parcel, load or payment. Where a page says where in the app to look, the answer says that.

## What somebody sees

| What was found | What is shown |
|---|---|
| The AI is on and our pages hold the answer | a short answer, "Written by AI from the pages below, and from nothing else", and those pages |
| The AI is off, late, or out of its day's number | "These pages come closest", up to four pages, each opening in place |
| No page answers it | "Our pages do not answer this yet", that it is kept without a name, and "Write to us" with the question already typed |

Under an answer: "Did this answer your question?" A No is kept for staff too.

## How it is kept honest (`backend/src/modules/pudo/`)

1. `ask-check.ts` takes email addresses, links and long numbers out of the question before anything else is done with it.
2. `ask-pages.ts` finds the closest pages by itself, in seven languages, without an AI.
3. `ask-model.ts` gives the AI those pages and nothing else, and asks for the sentences its answer stands on.
4. `ask-check.ts` reads the answer again: the sentences must be on those pages letter for letter, and every number, quoted
   button and address in the answer must be there. One that fails is not shown; the question is kept as "The AI's answer did
   not match our pages".
5. `ask.service.ts` keeps what was not answered: words, app, language, country, how often. Never who asked: it is not told.
   Deleted 180 days after it was last asked.

## Staff

- Console › Waiting on you › **Questions in the help** (support role): the one asked most first, its English in one line, the pages
  that came closest, "Copy the list". "A page answers it now" puts it away until the same question finds nothing again;
  "Not about SeeBuyGet" puts it away for good. Staff of a country see their country's questions.
- **AI answers in the help** on a country's tick list (Where we operate): off, and nothing typed there goes to any AI. Two people.
  Where a phone does not say its country, the AI is asked only while every country we list has it on.

## The server's copy of the help

`backend/assets/ask/<language>.json` and `staff.json` are written from the apps' own words. After any change of a help word or
article:

    cd 04_platform/frontend
    npm run ask-pages

`src/shared/guide/ask-pages.test.ts` fails while the copy is behind.

## Switching the AI on

Nothing goes out until this is done. Everything else already works.

1. **The agreement first.** Sign the data processing agreement of the company that runs the model (L100 and L103, in the console under *Setup › Legal*).
   Decided 2026-12-21: DeepSeek's open model at a host in the EU, with Claude as the fallback.
2. **Name that company** on the "Your data" page, where the line about AI answers says "the company that runs that AI".
3. **The settings**, in the server's own `.env` and nowhere else, never in a chat or in the repository:

       ASK_AI=on
       ASK_AI_URL=      the host's address, up to but not including /chat/completions
       ASK_AI_KEY=      its key
       ASK_AI_MODEL=    the model's name, as the host writes it
       ASK_AI_CLAUDE=on only if Claude may be asked where the first gives no answer; needs ANTHROPIC_API_KEY
       ASK_AI_DAILY=500 the most questions a day that go to it

   To try the AI before anybody uses it: fill in the address, the key and the model, leave `ASK_AI=off`, start the api again, and run in
   its container `ASK_AI=on node dist/spec/figure-asks.js`. It puts 20 questions about figures, in seven languages, to the model and says how
   many it had right. Under 18 of 20 the model is not good enough for the console, or its brief (`figure-ask.ts`) is mended first.

4. **Start the api again** so it reads them.
5. **Read the line** at the top of Questions in the help: "AI writes answers from our pages: 0 of at most 500 questions put to it today."
   It says so too when the key is missing.
6. **Ask ten real questions** in two languages, two of them about something we do not do, and read every answer against its page.

The same switch opens **Ask** in the console's bar for staff (`figure-ask.service.ts`, 2026-12-27): there the AI is given the question and the list
of approved figures, and chooses one with its period, or writes one out to be proposed. It is given no number. At most 200 questions a day, beside
the 500 of the help.

To stop it: `ASK_AI=off` and start the api again, or one country's switch.
