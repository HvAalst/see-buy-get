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

Staff with the money role set a rate for a contract, or where a source is wrong. It goes step by step in the console
("Exchange rates" › the button in the row; `screens/ExchangeRateSteps.tsx`, 2027-01-01):

1. **How it stands**: the rate in use, where it comes from, what a hundred of one money is in another.
2. **The figure**, copied the way its source writes it: `1 USD = … KES`, `1 EUR = … KES`, or `1 EUR = … USD` for the euro. The
   server turns it round and keeps both. A figure that fits another line of the same list, or a slipped comma, is asked about.
   Where it was read is asked too, with its link if it has one.
3. **Why, and until when**: a week, 30 days, a day of one's own (a year at most), or no last day.
4. **The second person** reads the figure where it stands, ticks that, and approves or declines. What is approved is the rate
   that was looked at: another one asked for since is refused. Whoever asked has a notice of the answer.
5. **Back to the daily rate** is one person's act.

The daily rate does not replace a rate by hand and is shown beside it. The day after its last day the daily rate takes over by
itself, if there is one to take over; where there is none, staff are told and it is tried again every hour. Without a last day it
stays, and staff are told once the daily rate moved 5% or more since it was approved. A country's staff see only the currencies
their countries pay with.

## What does not change

A price already agreed keeps the rate it was agreed at: every quote and every job freezes its own. Where a currency has no
rate at all, the act that needs one is refused in words; nothing is guessed.

## The setting

`FX_FEED` in the server's `.env`: `on` or `off`. Left out, a real server reads and a laptop does not: a demo and a test
must give the same figures tomorrow.
