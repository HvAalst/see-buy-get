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

### 2. Lists by page, and searched — BUILT 2026-11-29 (the owner: "apply pagination for every list. Every listing should also have a search functionality")
- **On the server, every list** (`ListPageInterceptor`): any GET that answers with a list — the bare list or
  `{ items }` — may be asked with `q` (words), `limit` and `offset` (20 a page unless asked, 200 at most). The count is
  `total` in a `{ items }` answer and the `X-Total-Count` header beside a bare list. Asked with none of the three, a
  list comes as it always did. A route that reads one of the three itself (the registers, the bell, posted loads, a
  directory search) keeps that one: found from the route's own parameters, nothing to remember. A row is found by the
  words and numbers it carries two levels deep, never by a field that is a secret. **This saves what travels to a
  phone; the list is still made whole on the server** — a list that costs the server is given an index or the archive.
- **In the apps, every list of records** (`shared/ui/Listing.tsx`, about 150 lists): a search box from six rows, pages
  of 20 from twenty-one, over the list the screen holds. Not paged on purpose: what must all be acted on now (a stop's
  scans, a bag's put-away), rows holding typed input, options to choose from, the parts of one record.
- **Posted loads** (`GET dispatch/posted`): searched (`q`), by page when asked, the archived ones counted (`older`)
  and read with `older=1`; one load by its id is `postedOne`, no longer a search of the whole list.
- **The bell**: by page (`limit`, `offset`, `total`), searched by the words the reader sees (`q`), read by index.
- **2026-11-30 — a page is cut AFTER the country filter.** `ListPageInterceptor` is named first among the module’s
  interceptors, so it is the last to touch an answer. Named last it cut the page first: a member of staff who works
  in one country, asking for a page, got a page of every country’s rows with the others taken out, and a total that
  counted them. Nothing of another country was shown; the pages and the count were wrong. Checked over the wire
  (`test/staff-countries.e2e-spec.ts`).
- **2026-11-30 — lists the server pages** (`useServerListing`, `ServerListing` in `shared/ui/Listing.tsx`): the
  screen holds the twenty rows it shows; the search is asked of the server 300 ms after the last letter.
  - The console’s shops (Network): `GET agents?view=light` gives staff every shop’s name, place, state and last
    sign of life, from the record alone — for the map, the count of shops heard from, the zones, and a pick by
    name. The rows with float, shelf, rating and tools come a page at a time (`q`, `limit`, `offset`, the total in
    `X-Total-Count`). The whole heavy list is no longer read by any screen; asked without a page it still answers
    as before, and for a page the server still works the heavy fields out for every shop before cutting — a paged
    route of its own, after the country filter, is the next step if a country passes a few thousand shops.
  - A business’s parcels: by page from the server (it already took `q`, `limit`, `offset`); the newest 200 were
    all the screen could reach.
  - The console’s hubs (Network), the same way: `GET mdps?view=light` gives staff every hub’s name, country and
    zones (for the pick of zones); the cards come a page at a time. Each hub’s row says the bags standing there
    (`bags: { filling, free }`, staff only), so the console no longer reads EVERY bag of the network to draw the
    hubs it shows; the number of bags on the road is the total of a page of one (`totes?status=in_transit&limit=1`).
  - A list that could not be read says so (`common.listFailed`, five languages) with a way to ask again.
  - The console’s shops can be asked by state (`GET agents?state=offline`, staff only): the server says one word of
    each shop on its row (`state`, `shop-state.ts`) and the console’s tag follows it. A search on the server reads
    the row’s fields, not the word the screen prints, so typing “offline” had stopped finding anything.
  - The hubs the same way (`GET mdps?state=working|down|full`, staff only; `hub-state.ts`): down before full.
    A business’s account book is asked by kind (`type=TOP_UP|BILLING|REBATE`, which the route already took).
    The rule for any list searched on the server: a word the SCREEN prints is not found — give the row a field
    and the list a pick.
  - A business’s account book (top-ups, parcels paid, money back) comes by page and is searched on the server
    (the route already took `q`, `limit`, `offset`): every line is reachable, where the newest 200 were.
- **2026-11-30 — rows holding typed input can be paged** (`useKept`): what is typed in a row is kept by its list
  while the row is off the page. The console’s four approval queues (shops, drivers, riders’ IDs, hubs) are
  searched and paged with it. The Store app’s “sent as freight” list is searched and paged, and opens on the page
  of the load a notice named.

What was written before this was built:

#### (2026-11-29, earlier) Lists by page — mostly there already
Read 2026-11-29: the lists that grow without end already come a page at a time, with a count (`limit`, `offset`,
`{ items, total }`, 20 a page): a shop's parcel register, a store's shipments, a business's parcels, the ledgers. The
counter's own pile is only what is on the shelf, and the bell shows the newest 50. So this step became smaller than planned:

- **Built with step 3:** a register shows what is open and what finished in the last 60 days, says how many older ones
  there are (`older` in the answer), and reads them too when asked (`older=1`; "Show them too" on the Shop's and the
  Store's register). An export is always everything.
- **Still to do:** a business's posted loads (`GET dispatch/posted` returns every load — three apps count, search and
  find in the whole list, so it needs a count and a by-code read first); the bell beyond its newest 50.

### 3. Finished records out of memory — BUILT 2026-11-29 for parcels (the owner: "60 days is fine")
A parcel delivered or cancelled, with nothing open on it, is **archived** 60 days after: it stays in Postgres, marked
(`archived_at`), and leaves the server's memory — not loaded at start-up, not gone through by the backstop. Nothing is
ever deleted by this. `GLOS_ARCHIVE_DAYS` sets the age (`off` archives nothing).

- **In the storage layer** (`PersistentMap.archiveWhen`): any map can say when a record is done. By its key an archived
  record is found as before (`get`, `has`). A read of the whole map gives what is not archived. **Any change brings it
  back**: a record read from the archive and then changed — by `set()` or in place — is a live record again until it has
  been done for the age once more; so the archive only holds what nobody is changing, and no caller has to know where a
  record was. Only the keys of archived records are kept in memory.
- **What reads history asks for it**: `index.all(value)` (everything under a value, archived or not), `index.older(...)`
  (a page at a time), `index.archivedFold(...)` (a count or total of the archived part, worked out once and kept until
  that part changes — what a cap at every take-in reads), `map.archivedCopies()` (everything, for a report over a period).
  An archived record is found under what the map's indexes filed it under on the day it was archived (`tags`): **an
  index added later to a map that already has archived records does not find them — re-tag first.**
- **Never archived** (`parcelDoneAt`): anything on its way or on a shelf; lost, in dispute, returned; one that has EVER
  had a damage report, a loss or a hold; one not paid.
- **Readers moved to history** (each would have given a short answer): a person's own parcels, closing an account
  (the number and email leave archived parcels too), a number moving to another account, a tracking link, a shop's and a
  courier's custody standing, a store's counts, record and scorecard, both registers' exports, the rate report, the
  status mix, the pilot's first week, the price report and plan-against-actual over a period that reaches back, and
  whether a driver served a shop.
- **How it is checked**: `GLOS_ARCHIVE_EAGER=on` under the tests archives every record the moment it is done, so the
  whole suite runs as against a server whose finished parcels are ALL archived — a reader that still needed one fails
  its own test. Run so by hand before a change to the parcel service is pushed.
- **If the archive's columns cannot be made, or Postgres is on files (a laptop)**: nothing is archived; everything else
  works as before.

**Loads are archived too (BUILT 2026-11-29, later the same day)** — `freightDoneAt`: delivered or withdrawn, and never
one with a problem ever reported, a refusal, a hold, pay held or taken back, a billing that failed, or a payment between
the parties said not to have come. Readers moved: a driver's and a fleet's registers and the rider's delivered count
(index `claimedBy`), a poster's loads and how many were delivered (index `poster`), a receiver's shipments and a number
moving to another account (index `buyer`), a load by its code or tracking key, an order's loads (`root`), a duplicate
order number (`orderRef`), a vehicle's deliveries (`vehicle`), a carrier's whole record and a fleet's orders (index
`carrier`, read for the ARCHIVED loads only — who a driver drives for can change without the load being written — the
rest gone through as before: `index.archived`), the market series and who carried a lane (the archive read when the
period reaches back), lane times over ninety days (a kept summary of the archived trips). The next load code counts the
archived loads (`size + archivedSize`). **Notices** are archived once read for 60 days (`noticeDoneAt`); one nobody
has read never is. **A store's scorecard** reads a kept summary of its archive, not the archive at every open.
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
  over a period with archived records is the same before and after (the whole suite under `GLOS_ARCHIVE_EAGER=on`).

## Measured (2026-11-29, this machine, 200,000 parcels in 2,000 shops)

| What | Before | After |
|---|---|---|
| One shop's parcels | 3.2 ms (a full read) | 0.15 ms (by index) — 22 times faster |
| The backstop's check of the parcels | 506 ms every 2 s, nothing else answered meanwhile | at most about 40 ms a turn |
| The parcels held as text beside the records (what the backstop compares with) | 379 MB | unchanged — step 3 takes finished parcels out of it |

What this says: the lookups were not the ceiling — the backstop and the memory are. Step 3 (finished records out of
memory) is the step that matters most next; paging (step 2) matters for phones on thin connections more than for the server.

## Decisions that are the owner's

1. Step 3: DECIDED 2026-11-29 — 60 days (one age for every country; `GLOS_ARCHIVE_DAYS`).
2. Step 5: who reads reports and how fresh they must be (P5 on the assessment page).
3. Step 6: when — it is worth doing only when one server is no longer enough, which the benchmark of step 1 and the
   live server's own figures will show.
