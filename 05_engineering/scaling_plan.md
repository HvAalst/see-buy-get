# Staying fast as the network grows — the plan

*2026-11-29. The owner: "check if the architecture is optimized for all the different apps that we have now and see that
we try to centralize and access data in a way that remains rapidly and flexible scalable", then "build, plan, check, act".*

## Where we stand

What is right, and stays:

- **One server, one contract, one client.** Ten apps (Shop, Business, Driver, Fleet, Hub, Partner, Store, the console,
  the public site, sign-up) call one API through one generated contract (`backend/contracts/openapi.json` →
  `frontend/src/lib/sbg/schema.d.ts`) and one client (`frontend/src/lib/sbg/`).
- **One storage seam.** Every record collection (268 of them) is a `PersistentMap`
  (`backend/src/foundation/store/persistent-map.ts`): files on a laptop, Postgres on a server. How records are kept
  changes in that one file.
- **One writer.** A second server against the same records refuses to start (`one-writer.ts`). It protects the books.

What will not hold as volume grows (read from the code, then measured on this machine with 200,000 parcels of about 1.9 kB each — see "Measured" below):

| # | Limit | Why it bites |
|---|---|---|
| A | Every record is loaded into the server's memory when it starts | Memory and start-up time grow with every parcel ever made |
| B | About 400 lookups read a whole collection to find a few records | Every board, list and count slows together |
| C | Every 2 seconds each collection is written out as text and compared with what was last kept (the backstop for records changed in place) | The cost is the size of ALL records, every 2 seconds, whether anything changed or not |
| D | Lists return everything they match | A shop with years of parcels downloads all of them, on a thin connection |
| E | One table of JSON (`glos_store`) | The database cannot answer a question itself; a report goes through the live server |
| F | One server | No second one for load or for a failure; a restart is a short stop for every app |
| G | Three files carry most of the work (`pudo.controller.ts` 9,600 lines, `dispatch.service.ts` 6,200, `parcel.service.ts` 5,100) | Slow to change, hard to split out later |

## The steps, in order

Each step is safe on its own, and each makes the next one smaller.

### 1. Lookups by index — BUILT 2026-11-29
An index is kept beside a collection, in the storage layer: `map.indexBy('agent', (parcel) => [parcel.originAgentDid,
parcel.destAgentDid])`, then `index.of(shopDid)` gives that shop's parcels without reading the others.

- Kept in step on every `set`, `setMany` and `delete`, and on the backstop's own find of a record changed in place.
- The answer is in the same order a full read gives, so no screen changes.
- **Checked by every test:** under the test suites each indexed lookup is also done the slow way and compared; a
  difference fails the test. An index can never quietly give a different answer from the full read.
- First on the lookups every screen makes: a shop's and a store's parcels, a parcel by its tracking key, a driver's loads,
  a poster's loads. The rest follow file by file, measured (limit B).
- Built: `PersistentMap.indexBy` and `StoreIndex` (`foundation/store/persistent-map.ts`); a shop's and a store's parcels and a
  parcel by its tracking key (`ParcelService.list`, `track`); a driver's loads (`DispatchService`, four lookups). The check
  found two tests that changed a record by hand without saving it, and no production code that does.

### 2. Lists by page
A list takes `limit` and `after` and answers with `next`; the apps load more as the person scrolls. Old callers that
send neither get what they got. First the lists that grow without end: a shop's parcels, a store's shipments, a
business's loads, the bell (limit D).

### 3. Finished records out of memory
A parcel delivered, or a load closed, longer ago than a set age is marked *archived*: it stays in Postgres, it is no
longer loaded at start-up nor compared every 2 seconds, and it is read from Postgres when somebody asks for it by its
code (a trail, a dispute, a statement). What reads history as a whole (statements, earnings, ratings) reads the archive
too. The age is the owner's to set per kind of record; nothing is ever deleted by this (limits A and C).

### 4. The backstop only where something changed — FIRST PART BUILT 2026-11-29
**Built:** on Postgres the backstop goes through a map in slices inside a time budget (40 ms a turn, `GLOS_BACKSTOP_BUDGET_MS`),
taking up where it left off (`SliceRound`), so it never holds the server for the size of the whole map. A small map is still
gone through whole each turn. `set()` and `delete()` are kept before they return, as before; a record changed in place and
never `set()` is kept within one round of its map — for 200,000 parcels about half a minute instead of 2 seconds — and at
once when the server is told to stop. **Still to do:**
Records are saved by `set` where they change; the 2-second comparison of everything then becomes a check of the
records touched since the last one. Needs every "changed in place, never saved" site found first — the index check
of step 1 finds them, test by test (limit C).

### 5. A reporting copy (assessment P5)
A second database fed from the live one, with real tables (parcels, loads, money lines), so a report, an export or
an auditor's question never touches the live server (limit E).

### 6. Real tables for the busiest records, then a second server
Parcels, loads and money lines move behind the same seam to their own tables, the database does the filtering, and
the one-writer rule can be relaxed to one writer per record. Only then is a second server safe (limits E and F).

### Alongside: the big files split by app area
`pudo.controller.ts` into one controller per app (shop, hub, driver, fleet, business, staff), route by route with
`npm run spec` as the gate — the contract must not change by a byte (limit G).

## How each step is checked

- The full backend suite and the 145 end-to-end files, as every change.
- Step 1: the index check inside every test; a benchmark (`backend/scripts/bench-store-index.cjs`) on 200,000 records,
  full read against index, written into this file when run.
- Step 2: a list read page by page gives exactly the records of the whole list, in order, none twice.
- Step 3: a record archived reads back byte for byte; a start-up with archived records loads none of them; a statement
  over a period with archived records is the same before and after.

## Measured (2026-11-29, this machine, 200,000 parcels in 2,000 shops)

| What | Before | After |
|---|---|---|
| One shop's parcels | 3.2 ms (a full read) | 0.15 ms (by index) — 22 times faster |
| The backstop's check of the parcels | 506 ms every 2 s, nothing else answered meanwhile | at most about 40 ms a turn |
| The parcels held as text beside the records (what the backstop compares with) | 379 MB | unchanged — step 3 takes finished parcels out of it |

What this says: the lookups were not the ceiling — the backstop and the memory are. Step 3 (finished records out of
memory) is the step that matters most next; paging (step 2) matters for phones on thin connections more than for the server.

## Decisions that are the owner's

1. Step 3: after how long a delivered parcel and a closed load leave the server's memory (proposed: 90 days), and
   whether a country may set its own.
2. Step 5: who reads reports and how fresh they must be (P5 on the assessment page).
3. Step 6: when — it is worth doing only when one server is no longer enough, which the benchmark of step 1 and the
   live server's own figures will show.
