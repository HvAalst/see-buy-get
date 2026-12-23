# The exchange rates

Owner, 2026-12-24: "If exchange is automated then build it." Every price across two currencies stands on one rate book:
how many of a currency one US dollar buys (`foundation/money/fx.service.ts`). It used to be typed when the platform was
built, and nobody could see or change it in the console.

## Read by the server itself

`exchange-rates.service.ts` reads twice a day, 20 seconds after a start and then every hour where a source gave nothing:

| Source | What it is | Its part |
|---|---|---|
| Frankfurter (`api.frankfurter.dev`) | central banks' published rates | leads |
| Exchange Rate API (`open.er-api.com`) | the market's rate; asks to be named wherever it is used | checks |

What is done with the two answers (`fx-feed.ts`, pure and tested):

- both within a tenth of each other: the central banks' rate is used;
- one source only: used where it is within a tenth of the rate in use;
- anything else is **held**: the rate in use stays and staff are told (console bell, "Exchange rates");
- the central banks silent for three days: the market's rate leads, by the same rules;
- a rate of a market day older than a week is not used at all;
- a rate from the seeded table was never confirmed, so nothing is measured against it: the first real one needs both sources.

## By hand

Staff with the money role set a rate for a contract, or where a source is wrong: a reason, and a different member of staff
approves. The daily rate then no longer replaces it and is shown beside it; 5% or more apart is told. Going back to the
daily rate is one person's act. A country's staff see only the currencies their countries pay with.

## What does not change

A price already agreed keeps the rate it was agreed at: every quote and every job freezes its own. Where a currency has no
rate at all, the act that needs one is refused in words; nothing is guessed.

## The setting

`FX_FEED` in the server's `.env`: `on` or `off`. Left out, a real server reads and a laptop does not: a demo and a test
must give the same figures tomorrow.
