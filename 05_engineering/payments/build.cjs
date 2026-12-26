// Builds two things from the research kept beside this file:
//   financial-progress.html (repo root): how far each country is, what being paid costs there, and where every figure was read;
//   04_platform/backend/src/modules/pudo/country-payment.facts.ts: the same ways and figures, for the console's card per country.
// Research: countries/<CC>.json (the ten questions, with sources). Steps, ways, next and the log: progress.json.
// Run from anywhere: node 05_engineering/payments/build.cjs        (--check only says whether both are up to date)
const fs = require('fs');
const path = require('path');
const G = path.join(__dirname, '..', '..') + path.sep;
const PAGE = G + 'financial-progress.html';
const FACTS = G + ['04_platform', 'backend', 'src', 'modules', 'pudo', 'country-payment.facts.ts'].join(path.sep);
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const p = read('progress.json');

/* ------------------------------------------------------------------ the figures -- */

const STATES = {
  done: { mark: '✔', word: 'Done' },
  now: { mark: '▶', word: 'Can start now' },
  waits: { mark: '…', word: 'Waits' },
  lawyer: { mark: '§', word: 'Waits for the lawyer' },
  not: { mark: '–', word: 'Not needed' },
  later: { mark: '○', word: 'Not started' },
};
const SOURCES = { official: 'From the bank, operator or provider itself', press: 'Second hand: ask them before relying on it', not_found: 'Not published: ask them' };
const QUESTIONS = {
  how_people_pay: 'How people pay in a shop',
  national_qr: 'The national square code',
  cost_to_receive: 'What being paid costs',
  automatic_confirmation: 'Who can tell us that money came',
  who_can_open: 'Who can open a business account',
  licence: 'What the payment law asks',
  paying_out: 'Paying shops and drivers',
  giving_back: 'Giving money back',
  tax_on_payments: 'Tax on payments',
  watch_out: 'What changes soon',
  eu_rules: 'What the law of the European Union says',
};

/** The same sum as the server's costOf (country-payment.service.ts). */
function costOf(w, amount) {
  if (w.pct === undefined && w.fixed === undefined) return undefined;
  if (w.freeUpTo !== undefined && amount <= w.freeUpTo) return 0;
  const fee = Math.max((amount * (w.pct || 0)) / 100 + (w.fixed || 0), w.least || 0);
  return Math.round((w.most !== undefined ? Math.min(fee, w.most) : fee) * 100) / 100;
}

const stepIds = p.steps.map((s) => s.id);
const seen = new Set();
const countries = p.countries.map((c) => {
  const research = read('countries/' + c.country + '.json');
  for (const id of stepIds) if (!STATES[(c.steps[id] || {}).s]) throw new Error(c.country + ': no state for ' + id);
  if (!p.groups.some((g) => g.id === c.group)) throw new Error(c.country + ': no such group ' + c.group);
  for (const a of research.answers) {
    if (!QUESTIONS[a.id]) throw new Error(c.country + ': no such question ' + a.id);
    for (const f of a.facts) if (!research.sources.some((s) => s.n === f.source)) throw new Error(c.country + ' ' + a.id + ': no source ' + f.source);
  }
  for (const id of Object.keys(QUESTIONS)) if (id !== 'eu_rules' && !research.answers.some((a) => a.id === id)) throw new Error(c.country + ': ' + id + ' is not answered');
  for (const w of c.ways) {
    if (seen.has(c.country + w.id)) throw new Error(c.country + ': twice ' + w.id);
    seen.add(c.country + w.id);
    if (![1, 2, 3].includes(w.step) || !SOURCES[w.from]) throw new Error(c.country + ' ' + w.id + ': step or source is wrong');
    if ((w.from === 'not_found') !== (costOf(w, c.example) === undefined)) throw new Error(c.country + ' ' + w.id + ': a figure without a source, or a source without a figure');
  }
  return { ...c, currency: research.currency, research };
});

/* -------------------------------------------------------------- the server's facts -- */

// The console says by itself whether a way is built: the note need not say it again.
const bare = (w) => (w.note ? { ...w, note: w.note.replace(/^(Not built|Built)\.\s*/, '') } : w);
// …and the countries nobody looked into, where the lawyer answers first all the same (sanctions): held in the console from the first day.
const held = p.lawyerFirst.filter((code) => !countries.some((c) => c.country === code)).map((country) => ({ country, example: 0, lawyerFirst: true, ways: [] }));
const facts = [...countries.map((c) => ({ country: c.country, example: c.example, readOn: c.readOn, ...(c.lawyerFirst ? { lawyerFirst: true } : {}), ways: c.ways.map(bare) })), ...held];
const factsTs = `import type { CountryPaymentFacts } from './country-payment.types';

/**
 * MADE BY 05_engineering/payments/build.cjs — never edited here. The research with every source is in 05_engineering/payments/countries,
 * and how far each country is stands on financial-progress.html. A figure staff correct in the console is kept over these.
 */
export const COUNTRY_PAYMENT_FACTS: CountryPaymentFacts[] = ${JSON.stringify(facts, null, 2).replace(/"([a-zA-Z]+)":/g, '$1:').replace(/'/g, '’').replace(/"/g, "'")};
`;

/* ------------------------------------------------------------------------ the page -- */

const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const money = (n, cur) => cur + ' ' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const share = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
const link = (url, words) => `<a href="${e(url)}" rel="noopener noreferrer" target="_blank">${e(words)}</a>`;

const cell = (s) => `<span class="st st--${s.s}"><span class="mk" aria-hidden="true">${STATES[s.s].mark}</span> ${STATES[s.s].word}</span>`;

const overview = p.groups
  .map((g) => {
    const rows = countries.filter((c) => c.group === g.id);
    if (!rows.length) return '';
    return `<tr class="grp"><th colspan="${stepIds.length + 1}" scope="rowgroup"><span class="stick">${e(g.name)}. <span class="soft">${e(g.what)}</span></span></th></tr>
${rows.map((c) => `<tr><th scope="row"><a href="#${c.country}">${e(c.name)}</a></th>${stepIds.map((id) => `<td>${cell(c.steps[id])}${c.steps[id].t ? `<span class="soft why">${e(c.steps[id].t)}</span>` : ''}</td>`).join('')}</tr>`).join('\n')}`;
  })
  .join('\n');

const STEP_SAID = { 1: 'The carrier’s own number or code', 2: 'The carrier’s own account, and “paid” by itself', 3: 'Our own company collects' };
function feeSaid(w, cur) {
  if (w.from === 'not_found') return 'Not published';
  const bits = [];
  if (w.pct) bits.push(share(w.pct));
  if (w.fixed) bits.push(money(w.fixed, cur));
  let s = bits.join(' and ') || 'Nothing';
  if (w.freeUpTo) s += `; nothing up to ${money(w.freeUpTo, cur)}`;
  if (w.least) s += `; at least ${money(w.least, cur)}`;
  if (w.most) s += `; at most ${money(w.most, cur)}`;
  if (w.monthly) s += `; and ${money(w.monthly, cur)} a month`;
  return s;
}
function costCells(w, c) {
  const cost = costOf(w, c.example);
  if (cost === undefined) return '<td class="num">Ask</td><td><span class="st st--waits"><span class="mk" aria-hidden="true">?</span> Unknown</span></td>';
  const pct = (cost / c.example) * 100;
  const over = pct > p.ceilingPct;
  return `<td class="num">${money(cost, c.currency)}<span class="soft why">${share(pct)}</span></td><td><span class="st st--${over ? 'over' : 'done'}"><span class="mk" aria-hidden="true">${over ? '▲' : '✔'}</span> ${over ? 'Above' : 'Under'}</span></td>`;
}
const BUILT = new Set(['mollie', 'mollie-connect', 'mpesa-paybill']);
const waysTable = (c) => `<div class="scroll"><table><thead><tr><th scope="col">Way to pay</th><th scope="col">Fee</th><th scope="col">On ${money(c.example, c.currency)}</th><th scope="col">${share(p.ceilingPct)} limit</th><th scope="col">The sender pays</th><th scope="col">Where it was read</th></tr></thead><tbody>
${[1, 2, 3]
  .filter((n) => c.ways.some((w) => w.step === n))
  .map(
    (n) => `<tr class="grp"><th colspan="6" scope="rowgroup"><span class="stick">Step ${n}. ${e(STEP_SAID[n])}</span></th></tr>
${c.ways
  .filter((w) => w.step === n)
  .map((w) => `<tr><th scope="row">${e(w.name)}${BUILT.has(w.id) ? ' <span class="soft">(built)</span>' : ''}${w.note ? `<span class="soft why">${e(w.note)}</span>` : ''}</th><td>${e(feeSaid(w, c.currency))}</td>${costCells(w, c)}<td>${w.payer === undefined ? 'Not found' : w.payer ? money(w.payer, c.currency) : 'Nothing'}</td><td>${w.link ? link(w.link, new URL(w.link).hostname.replace(/^www\./, '')) : '–'}<span class="soft why">${SOURCES[w.from]}</span></td></tr>`)
  .join('\n')}`,
  )
  .join('\n')}
</tbody></table></div>`;

const answers = (c) =>
  c.research.answers
    .map(
      (a) => `<h4>${e(QUESTIONS[a.id])}</h4><p>${e(a.short)}</p>
<ul>${a.facts.map((f) => `<li>${e(f.said)} <span class="soft">[${f.source}, ${f.kind === 'official' ? 'official' : f.kind === 'press' ? 'press' : 'other'}]</span></li>`).join('')}</ul>${a.notFound ? `<p class="soft"><strong>Not found:</strong> ${e(a.notFound)}</p>` : ''}`,
    )
    .join('\n');

const cards = countries
  .map(
    (c) => `<section class="card" id="${c.country}">
<h3>${e(c.name)}</h3>
<p>${e(c.headline)}</p>
<p><strong>Next:</strong> ${e(c.next)}</p>
${waysTable(c)}
<details><summary>The research, with its sources (${day(c.readOn)})</summary>
${answers(c)}
<h4>For the lawyer</h4><ul>${c.research.lawyer.map((q) => `<li>${e(q)}</li>`).join('')}</ul>
<h4>Sources</h4><ol class="src">${c.research.sources.map((s) => `<li value="${s.n}">${link(s.url, s.title || s.url)}${s.publisher ? `, ${e(s.publisher)}` : ''}${s.date && s.date !== 'unknown' ? `, ${e(s.date)}` : ''}</li>`).join('')}</ol>
</details>
</section>`,
  )
  .join('\n');

const done = (id) => countries.filter((c) => c.steps[id].s === 'done').length;
const css = fs.readFileSync(path.join(__dirname, 'page.css'), 'utf8');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>SBG · Payments per country</title>
<style>
${css}</style>
</head>
<body>
<div class="wrap">
<h1>Payments per country: how far we are</h1>
<p class="sub">One row per country, eight steps each. ${countries.length} countries are researched, ${done('chosen')} have a way chosen, ${done('live')} ${done('live') === 1 ? 'is' : 'are'} live.</p>
<p class="soft">Brought up to date ${day(p.updated)}. Fees were read on public pages, on the day named with each country; ask the provider before signing anything.</p>

<h2>The order we follow</h2>
<ol class="steps3">
<li><strong>The carrier’s own number or code.</strong> The sender pays the carrier itself at the shop. No contract, no key and no fee of ours, so nothing has to be built per country.</li>
<li><strong>The carrier’s own account, and “paid” by itself.</strong> The provider tells our server that the money came, so nobody has to believe a word at the counter.</li>
<li><strong>Our own company collects.</strong> Only where a company of ours sells the parcel. Only here is the provider’s fee ours.</li>
</ol>
<p>Two limits keep the margin: a way that costs more than ${share(p.ceilingPct)} of a usual parcel is chosen only with a reason, and there are at most two providers per region.</p>

<h2>Where each country is</h2>
<div class="scroll"><table class="over"><thead><tr><th scope="col">Country</th>${p.steps.map((s) => `<th scope="col">${e(s.name)}</th>`).join('')}</tr></thead><tbody>
${overview}
</tbody></table></div>
<details><summary>What each step means</summary><ul>${p.steps.map((s) => `<li><strong>${e(s.name)}:</strong> ${e(s.what)}</li>`).join('')}</ul></details>

<h2>Your steps</h2>
<ol>${p.owner.map((s) => `<li>${e(s)}</li>`).join('\n')}</ol>

<h2>Country by country</h2>
${cards}

<h2>Not researched yet</h2>
<p>In the order I would take them.</p>
<ol>${p.queue.map((q) => `<li><strong>${e(q.name)}:</strong> ${e(q.countries.join(', '))}. ${e(q.why)}</li>`).join('\n')}</ol>

<h2>What changed</h2>
<ul>${[...p.log].reverse().map((l) => `<li><strong>${day(l.on)}.</strong> ${e(l.said)}</li>`).join('\n')}</ul>

<p class="soft foot">Kept with the code. This page and the console’s cards are made from 05_engineering/payments: change progress.json or a file in countries, then run <code>node 05_engineering/payments/build.cjs</code>. What staff decide in the console stays in the console; the steps here are brought up to date by hand.</p>
</div>
</body>
</html>
`;

const now = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
if (process.argv.includes('--check')) {
  const old = [[PAGE, html], [FACTS, factsTs]].filter(([f, t]) => now(f) !== t.replace(/\r\n/g, '\n')).map(([f]) => path.basename(f));
  if (old.length) {
    console.error('Not up to date: ' + old.join(', ') + '. Run node 05_engineering/payments/build.cjs');
    process.exit(1);
  }
  console.log('Up to date.');
} else {
  fs.writeFileSync(PAGE, html);
  fs.writeFileSync(FACTS, factsTs);
  console.log(`financial-progress.html (${countries.length} countries) and country-payment.facts.ts written`);
}
