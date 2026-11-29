// BENCH: a lookup by index against a full read (05_engineering/scaling_plan.md, step 1). Run from backend/ after a build:
//   GLOS_PERSIST=off node scripts/bench-store-index.cjs [records=200000] [shops=2000]
// Nothing is written anywhere: the map is kept in memory only.
process.env.GLOS_PERSIST = 'off';
const { PersistentMap } = require('../dist/foundation/store/persistent-map.js');
const records = Number(process.argv[2] ?? 200000);
const shops = Number(process.argv[3] ?? 2000);
const map = new PersistentMap('bench', { ephemeral: true });
const t0 = Date.now();
for (let i = 0; i < records; i++) {
  map.set(`p${i}`, { parcelId: `p${i}`, originAgentDid: `shop${i % shops}`, destAgentDid: `shop${(i * 7 + 3) % shops}`, status: i % 5 ? 'Delivered' : 'At_PUDO' });
}
const filled = Date.now() - t0;
const t1 = Date.now();
const ofAgent = map.indexBy('agent', (p) => [p.originAgentDid, p.destAgentDid]);
const built = Date.now() - t1;
const ASKS = 200;
let a = 0;
const t2 = process.hrtime.bigint();
for (let i = 0; i < ASKS; i++) {
  const did = `shop${(i * 13) % shops}`;
  a += [...map.values()].filter((p) => p.originAgentDid === did || p.destAgentDid === did).length;
}
const slowMs = Number(process.hrtime.bigint() - t2) / 1e6 / ASKS;
let b = 0;
const t3 = process.hrtime.bigint();
for (let i = 0; i < ASKS; i++) b += ofAgent.of(`shop${(i * 13) % shops}`).length;
const fastMs = Number(process.hrtime.bigint() - t3) / 1e6 / ASKS;
if (a !== b) throw new Error(`the index gave ${b} records where the full read gave ${a}`);
console.log(`${records.toLocaleString('en-GB')} records, ${shops.toLocaleString('en-GB')} shops, ${Math.round(a / ASKS)} records a shop`);
console.log(`filling the map: ${filled} ms; building the index: ${built} ms`);
console.log(`one shop's parcels by a full read: ${slowMs.toFixed(2)} ms; by index: ${fastMs.toFixed(3)} ms; ${Math.round(slowMs / fastMs)} times faster`);
