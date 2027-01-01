import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { townMoves, answerLine, confirmBlocker, draftBlocker, draftOf, valueOf, WAITING_LIMITS_DEFAULT, type ChecklistItemView } from './checklist';
import { readinessLine } from './company';

/*
 * 2026-12-15 — A COUNTRY'S TICK LIST under Where we operate (E8): what stops a tick or a confirmation before it is sent, what a
 * tick sends, and each answer said in words. The server refuses the same whatever a screen lets through.
 */
const rule = { keptDays: 30, notice: 'app' as const, after: 'charity' as const, shopDoes: 'to_hub' as const };
const answer = (over: Partial<ChecklistItemView['current'] & object> = {}) => ({ value: rule, source: 'Unclaimed Goods Act, s. 12', by: 'Amina Otieno', at: '2026-12-15T10:00:00Z', mine: false, ...over });

describe('a country’s tick list', () => {
  it('says an answer in words: the rule for goods nobody collects, and whose record the law asks', () => {
    expect(answerLine('unclaimed_goods', rule, t)).toBe('Kept 30 days after notice, given in the app; then given to charity. A box staff closed: the shop gives it to the next driver who comes for the hub. A store is offered its parcel back. A private sender pays the days it waited.');
    expect(answerLine('criminal_record', { asked: ['shop', 'driver'] }, t)).toBe('Asked of shop owners, drivers · Work goes on meanwhile. · A fleet office’s tick counts. · Never asked again.');
    expect(answerLine('criminal_record', { asked: [] }, t)).toBe('Asked of nobody');
  });

  it('starts a change from the answer waiting, else the one in force; empty where nobody answered', () => {
    const open: ChecklistItemView = { item: 'unclaimed_goods', state: 'open', changes: [] };
    expect(draftOf(open)).toMatchObject({ keptDays: '', notice: '', source: '' });
    const done: ChecklistItemView = { item: 'unclaimed_goods', state: 'done', current: answer(), changes: [] };
    expect(draftOf(done)).toMatchObject({ keptDays: '30', notice: 'app', after: 'charity', shopDoes: 'to_hub', source: 'Unclaimed Goods Act, s. 12' });
    const changing: ChecklistItemView = { ...done, state: 'changing', pending: answer({ value: { ...rule, keptDays: 60 } }) };
    expect(draftOf(changing).keptDays).toBe('60');
  });

  it('refuses a tick with a part unsaid, a day count out of the law’s range, or no source', () => {
    const limits = { recordRemindDays: '14', recordOverdueDays: '30', boxAtShopDays: '7', boxWithDriverDays: '2' };
    const d = { keptDays: '30', notice: 'app', after: 'charity', shopDoes: 'to_hub', who: [], limits, hours: { shiftHours: '13', restHours: '9', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15', weekHours: '60', weeklyRestHours: '24' }, heavy: { shiftHours: '13', restHours: '11', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15' }, switches: { breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false }, record: { keepWorkingWhileOutstanding: true, fleetTickCounts: true }, months: '0', returnToSender: true, senderPaysHolding: true, bags: { allowed: true, askWhereKept: false }, selfBilling: true, detailsFirst: true, aiAnswers: true, openLonger: true, signupPapers: true, signupCounts: true, liveMap: true, counterCash: true, on: true, carrierSales: true, carrierPayDays: '7', handAbove: '', chatSales: true, chatSalesMost: '', chatSalesShown: true, chatSalesLimit: true, capitals: ['', '', '', ''], towns: Array.from({ length: 8 }, () => ({ from: '', to: '' })), source: 'Unclaimed Goods Act, s. 12', note: '' };
    expect(draftBlocker('unclaimed_goods', d)).toBeNull();
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '0' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '366' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '2.5' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, shopDoes: '' })).toBe('tower.checklist.block.every');
    expect(draftBlocker('unclaimed_goods', { ...d, source: 'law' })).toBe('tower.checklist.block.source');
    // Nobody ticked is an answer: the law asks nobody.
    expect(draftBlocker('criminal_record', { ...d, who: [] })).toBeNull();
    expect(valueOf('criminal_record', { ...d, who: ['driver', 'shop'] })).toEqual({ asked: ['shop', 'driver'], keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 });
    expect(valueOf('unclaimed_goods', d)).toEqual({ keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub', returnToSender: true, senderPaysHolding: true });
    // 2026-12-18 (L95) — the months: 0 (never), or 6 to 60; L97 — bags overnight: its two switches, with why.
    expect(draftBlocker('criminal_record', { ...d, months: '5' })).toBe('tower.checklist.block.months');
    expect(draftBlocker('criminal_record', { ...d, months: '61' })).toBe('tower.checklist.block.months');
    expect(draftBlocker('criminal_record', { ...d, months: '12' })).toBeNull();
    expect(valueOf('criminal_record', { ...d, who: ['driver'], record: { keepWorkingWhileOutstanding: false, fleetTickCounts: false }, months: '24' })).toEqual({ asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 24 });
    expect(valueOf('unclaimed_goods', { ...d, returnToSender: false })).toMatchObject({ returnToSender: false });
    expect(valueOf('bags_overnight', { ...d, bags: { allowed: false, askWhereKept: true } })).toEqual({ allowed: false, askWhereKept: true });
    expect(draftBlocker('bags_overnight', { ...d, source: 'no' })).toBe('tower.checklist.block.why');
    // 2026-12-22 — self-billing: its switches sent as they stand (2026-12-23 — with the details asked first); a reason, as every setting.
    expect(valueOf('self_billing', { ...d, selfBilling: false })).toEqual({ on: false, detailsFirst: true });
    expect(valueOf('self_billing', { ...d, detailsFirst: false })).toEqual({ on: true, detailsFirst: false });
    expect(draftBlocker('self_billing', { ...d, source: 'no' })).toBe('tower.checklist.block.why');
    expect(draftBlocker('self_billing', d)).toBeNull();
    // 2026-12-24 — AI answers in the help: its one switch, with why.
    expect(valueOf('ai_answers', { ...d, aiAnswers: false })).toEqual({ on: false });
    expect(valueOf('ai_answers', d)).toEqual({ on: true });
    expect(draftBlocker('ai_answers', { ...d, source: 'no' })).toBe('tower.checklist.block.why');
    expect(draftBlocker('ai_answers', d)).toBeNull();
    // 2026-12-24 — open longer today: its one switch, with why.
    expect(valueOf('open_longer', { ...d, openLonger: false })).toEqual({ on: false });
    expect(valueOf('open_longer', d)).toEqual({ on: true });
    expect(draftBlocker('open_longer', { ...d, source: 'no' })).toBe('tower.checklist.block.why');
    expect(draftBlocker('open_longer', d)).toBeNull();
    // 2026-12-25 — a fleet's papers awaited, and the steps of a sign-up counted: one switch each, with why.
    expect([valueOf('signup_papers', { ...d, signupPapers: false }), valueOf('signup_papers', d)]).toEqual([{ on: false }, { on: true }]);
    expect([valueOf('signup_counts', { ...d, signupCounts: false }), valueOf('signup_counts', d)]).toEqual([{ on: false }, { on: true }]);
    // Each sends its own switch, never its neighbour's.
    expect(valueOf('signup_papers', { ...d, signupCounts: false })).toEqual({ on: true });
    expect(valueOf('signup_counts', { ...d, signupPapers: false })).toEqual({ on: true });
    expect([draftBlocker('signup_papers', { ...d, source: 'no' }), draftBlocker('signup_counts', { ...d, source: 'no' })]).toEqual(['tower.checklist.block.why', 'tower.checklist.block.why']);
    expect([draftBlocker('signup_papers', d), draftBlocker('signup_counts', d)]).toEqual([null, null]);
    // 2026-12-26 — whether an office sees where its drivers are: its one switch, with why, and nobody else's.
    expect([valueOf('live_map', { ...d, liveMap: false }), valueOf('live_map', d), valueOf('live_map', { ...d, signupCounts: false })]).toEqual([{ on: false }, { on: true }, { on: true }]);
    expect([draftBlocker('live_map', { ...d, source: 'no' }), draftBlocker('live_map', d)]).toEqual(['tower.checklist.block.why', null]);
    // 2026-12-27 — cash at a shop's counter: its own switch, and why.
    expect([valueOf('counter_cash', { ...d, counterCash: false }), valueOf('counter_cash', d), valueOf('counter_cash', { ...d, liveMap: false })]).toEqual([{ on: false }, { on: true }, { on: true }]);
    expect([draftBlocker('counter_cash', { ...d, source: 'no' }), draftBlocker('counter_cash', d)]).toEqual(['tower.checklist.block.why', null]);
    // 2026-12-27 — the switches that are only on or off: one form for all of them, and why.
    for (const item of ['town_standing', 'fleet_numbers', 'low_rating_pause', 'partner_account'] as const) {
      expect([valueOf(item, { ...d, on: false }), valueOf(item, d), valueOf(item, { ...d, liveMap: false })]).toEqual([{ on: false }, { on: true }, { on: true }]);
      expect([draftBlocker(item, { ...d, source: 'no' }), draftBlocker(item, d)]).toEqual(['tower.checklist.block.why', null]);
      expect(draftOf({ item, state: 'done', current: { value: { on: false }, source: 'The works council decides first', by: 'Amina Otieno', at: '2026-12-27T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ on: false });
      expect(draftOf({ item, state: 'open', changes: [] })).toMatchObject({ on: true });
    }
    // 2026-12-27 — counting how the apps are used starts off, and so does counting the visits to our site (2026-12-28): a country turns each on once its "Your data" says so.
    for (const item of ['use_counts', 'visit_counts'] as const) expect(draftOf({ item, state: 'open', changes: [] })).toMatchObject({ on: false });
    expect(draftOf({ item: 'use_counts', state: 'done', current: { value: { on: true }, source: 'Your data says it since 3 January', by: 'Amina Otieno', at: '2027-01-03T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ on: true });
    expect([valueOf('use_counts', { ...d, on: true }), valueOf('use_counts', { ...d, on: false })]).toEqual([{ on: true }, { on: false }]);
    // 2026-12-26 — carriers selling trips where we only match: on or off, and in how many whole days they pay everybody after a week.
    expect([valueOf('carrier_sales', d), valueOf('carrier_sales', { ...d, carrierSales: false, carrierPayDays: ' 14 ' })]).toEqual([{ on: true, payDays: 7 }, { on: false, payDays: 14 }]);
    for (const wrong of ['0', '31', '', '2.5', 'a week']) expect(`${wrong}: ${draftBlocker('carrier_sales', { ...d, carrierPayDays: wrong })}`).toBe(`${wrong}: tower.checklist.block.carrierDays`);
    expect([draftBlocker('carrier_sales', { ...d, source: 'no' }), draftBlocker('carrier_sales', { ...d, carrierPayDays: '1' }), draftBlocker('carrier_sales', { ...d, carrierPayDays: '30' })]).toEqual(['tower.checklist.block.why', null, null]);
    // 2026-12-30 — selling in a chat: on or off, and the most one order may cost, a whole number in the country's money; an empty box takes the country's own away.
    expect([valueOf('chat_sales', d), valueOf('chat_sales', { ...d, chatSales: false, chatSalesMost: ' 25000 ' })]).toEqual([{ on: true, most: 0, shown: true, limit: true }, { on: false, most: 25000, shown: true, limit: true }]);
    // 2026-12-31 — kept off our own page for sellers, by itself.
    expect(valueOf('chat_sales', { ...d, chatSalesShown: false })).toEqual({ on: true, most: 0, shown: false, limit: true });
    expect(valueOf('chat_sales', { ...d, chatSalesLimit: false })).toEqual({ on: true, most: 0, shown: true, limit: false });
    for (const wrong of ['0', '-5', '2.5', '1000000001', 'a lot']) expect(`${wrong}: ${draftBlocker('chat_sales', { ...d, chatSalesMost: wrong })}`).toBe(`${wrong}: tower.checklist.block.chatMost`);
    expect([draftBlocker('chat_sales', { ...d, source: 'no' }), draftBlocker('chat_sales', d), draftBlocker('chat_sales', { ...d, chatSalesMost: '1' }), draftBlocker('chat_sales', { ...d, chatSalesMost: '1000000000' })]).toEqual(['tower.checklist.block.why', null, null, null]);
    // 2027-01-01 — above what sum two of us look at a payment credited on our word: a whole number, 0 is always, and an empty box is no answer.
    expect([valueOf('hand_credits', { ...d, handAbove: ' 13000 ' }), valueOf('hand_credits', { ...d, handAbove: '0' })]).toEqual([{ above: 13000 }, { above: 0 }]);
    for (const wrong of ['', '-5', '2.5', '1000000001', 'a lot']) expect(`${wrong}: ${draftBlocker('hand_credits', { ...d, handAbove: wrong })}`).toBe(`${wrong}: tower.checklist.block.handAbove`);
    expect([draftBlocker('hand_credits', { ...d, handAbove: '0', source: 'no' }), draftBlocker('hand_credits', { ...d, handAbove: '0' })]).toEqual(['tower.checklist.block.why', null]);
    // 2026-12-20 — capital cities: one to four names of 2 to 60 characters; the empty boxes left out, spaces folded.
    expect(draftBlocker('capital_cities', d)).toBe('tower.checklist.block.capitals');
    expect(draftBlocker('capital_cities', { ...d, capitals: ['N', '', '', ''] })).toBe('tower.checklist.block.capitals');
    expect(draftBlocker('capital_cities', { ...d, capitals: ['Addis Ababa', '', '', ''] })).toBeNull();
    // 2026-12-20 — town names merged: at least one pair, both names given, never a town into itself or one twice; empty pairs left out.
    const pair = (from: string, to: string) => [{ from, to }, ...Array.from({ length: 7 }, () => ({ from: '', to: '' }))];
    expect(draftBlocker('town_names', d)).toBe('tower.checklist.block.towns');
    expect(draftBlocker('town_names', { ...d, towns: pair('Kisumu Town', '') })).toBe('tower.checklist.block.towns');
    expect(draftBlocker('town_names', { ...d, towns: pair('Kisumu', 'kisumu') })).toBe('tower.checklist.block.towns');
    expect(draftBlocker('town_names', { ...d, towns: [{ from: 'Kibos', to: 'Kisumu' }, { from: 'kibos', to: 'Kisumu' }, ...pair('', '').slice(2)] })).toBe('tower.checklist.block.towns');
    expect(draftBlocker('town_names', { ...d, towns: pair(' Kisumu  Town', 'Kisumu') })).toBeNull();
    expect(valueOf('town_names', { ...d, towns: pair(' Kisumu  Town', 'Kisumu') })).toEqual({ merges: [{ from: 'Kisumu Town', to: 'Kisumu' }], correct: [] });
    // Round 3: towns spelt right alone are enough; one both merged away and spelt right is refused; what a merge would move, per country.
    expect(draftBlocker('town_names', { ...d, towns: pair('', ''), correctTowns: [' Kibos ', ''] })).toBeNull();
    expect(draftBlocker('town_names', { ...d, towns: pair('Kibos', 'Kisumu'), correctTowns: ['kibos'] })).toBe('tower.checklist.block.towns');
    expect(valueOf('town_names', { ...d, towns: pair('', ''), correctTowns: [' Kibos ', ''] })).toEqual({ merges: [], correct: ['Kibos'] });
    expect(townMoves([{ from: 'kisumu  townn', to: 'Kisumu' }, { from: 'Nowhere', to: 'Kisumu' }], [{ country: 'KE', town: 'Kisumu Townn', places: 2 }, { country: 'UG', town: 'Kisumu Townn', places: 5 }], 'KE')).toEqual([
      { from: 'kisumu  townn', to: 'Kisumu', places: 2 },
      { from: 'Nowhere', to: 'Kisumu', places: 0 },
    ]);
    expect(valueOf('capital_cities', { ...d, capitals: ['  Den  Haag ', '', 'Amsterdam', ''] })).toEqual({ cities: ['Den Haag', 'Amsterdam'] });
  });

  it('2026-12-18 — the record switches, a store offered its parcel back, and bags overnight: started from the answer in force, else the defaults; each said in the answer line', () => {
    const t = ((k: string, p?: Record<string, unknown>) => (p ? k + JSON.stringify(p) : k)) as unknown as Parameters<typeof answerLine>[2];
    expect(draftOf({ item: 'bags_overnight', state: 'open', changes: [] }).bags).toEqual({ allowed: true, askWhereKept: false });
    expect(draftOf({ item: 'criminal_record', state: 'open', changes: [] })).toMatchObject({ record: { keepWorkingWhileOutstanding: true, fleetTickCounts: true }, months: '0' });
    expect(draftOf({ item: 'unclaimed_goods', state: 'open', changes: [] }).returnToSender).toBe(true);
    expect(answerLine('bags_overnight', { allowed: false }, t)).toBe('tower.checklist.bags.allowedOff tower.checklist.bags.askWhereOff');
    expect(draftOf({ item: 'self_billing', state: 'open', changes: [] })).toMatchObject({ selfBilling: true, detailsFirst: true });
    // An answer from before the details were asked first leaves it out: it reads as on, and is said so.
    expect(answerLine('self_billing', { on: false }, t)).toBe('tower.checklist.self.lineOff tower.checklist.self.lineFirst');
    expect(answerLine('self_billing', {}, t)).toBe('tower.checklist.self.lineOn tower.checklist.self.lineFirst');
    expect(answerLine('self_billing', { on: true, detailsFirst: false }, t)).toBe('tower.checklist.self.lineOn tower.checklist.self.lineNotFirst');
    // 2026-12-24 — AI answers in the help: on while nobody answered.
    expect(draftOf({ item: 'ai_answers', state: 'open', changes: [] })).toMatchObject({ aiAnswers: true });
    expect(draftOf({ item: 'ai_answers', state: 'done', current: { value: { on: false }, source: 'Not yet agreed', by: 'Amina Otieno', at: '2026-12-24T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ aiAnswers: false });
    expect(answerLine('ai_answers', {}, t)).toBe('tower.checklist.ai.lineOn');
    expect(answerLine('ai_answers', { on: false }, t)).toBe('tower.checklist.ai.lineOff');
    // 2026-12-24 — open longer today: on while nobody answered.
    expect(draftOf({ item: 'open_longer', state: 'open', changes: [] })).toMatchObject({ openLonger: true });
    expect(draftOf({ item: 'open_longer', state: 'done', current: { value: { on: false }, source: 'Closing times are fixed by law', by: 'Amina Otieno', at: '2026-12-24T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ openLonger: false });
    expect(answerLine('open_longer', {}, t)).toBe('tower.checklist.longer.lineOn');
    expect(answerLine('open_longer', { on: false }, t)).toBe('tower.checklist.longer.lineOff');
    // 2026-12-25 — on while nobody answered, both.
    expect(draftOf({ item: 'signup_papers', state: 'open', changes: [] })).toMatchObject({ signupPapers: true });
    expect(draftOf({ item: 'signup_papers', state: 'done', current: { value: { on: false }, source: 'Fleets here wait as long as they like', by: 'Amina Otieno', at: '2026-12-25T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ signupPapers: false });
    expect([answerLine('signup_papers', {}, t), answerLine('signup_papers', { on: false }, t)]).toEqual(['tower.checklist.papers.lineOn', 'tower.checklist.papers.lineOff']);
    expect(draftOf({ item: 'signup_counts', state: 'open', changes: [] })).toMatchObject({ signupCounts: true });
    expect(draftOf({ item: 'signup_counts', state: 'done', current: { value: { on: false }, source: 'The regulator asks leave first', by: 'Amina Otieno', at: '2026-12-25T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ signupCounts: false });
    expect([answerLine('signup_counts', {}, t), answerLine('signup_counts', { on: false }, t)]).toEqual(['tower.checklist.counts.lineOn', 'tower.checklist.counts.lineOff']);
    // 2026-12-26 — on while nobody answered.
    expect(draftOf({ item: 'live_map', state: 'open', changes: [] })).toMatchObject({ liveMap: true });
    expect(draftOf({ item: 'live_map', state: 'done', current: { value: { on: false }, source: 'The works council decides first', by: 'Amina Otieno', at: '2026-12-26T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ liveMap: false });
    expect([answerLine('live_map', {}, t), answerLine('live_map', { on: false }, t)]).toEqual(['tower.checklist.map.lineOn', 'tower.checklist.map.lineOff']);
    // 2026-12-27 — cash at a shop's counter.
    expect(draftOf({ item: 'counter_cash', state: 'open', changes: [] })).toMatchObject({ counterCash: true });
    expect(draftOf({ item: 'counter_cash', state: 'done', current: { value: { on: false }, source: 'All money digital here', by: 'Amina Otieno', at: '2026-12-27T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ counterCash: false });
    expect([answerLine('counter_cash', {}, t), answerLine('counter_cash', { on: false }, t)]).toEqual(['tower.checklist.cash.lineOn', 'tower.checklist.cash.lineOff']);
    expect([answerLine('town_standing', {}, t), answerLine('town_standing', { on: false }, t)]).toEqual(['tower.checklist.standing.lineOn', 'tower.checklist.standing.lineOff']);
    expect([answerLine('fleet_numbers', {}, t), answerLine('fleet_numbers', { on: false }, t)]).toEqual(['tower.checklist.crew.lineOn', 'tower.checklist.crew.lineOff']);
    expect([answerLine('low_rating_pause', {}, t), answerLine('low_rating_pause', { on: false }, t)]).toEqual(['tower.checklist.rating.lineOn', 'tower.checklist.rating.lineOff']);
    expect([answerLine('use_counts', {}, t), answerLine('use_counts', { on: true }, t)]).toEqual(['tower.checklist.use.lineOff', 'tower.checklist.use.lineOn']);
    expect([answerLine('visit_counts', {}, t), answerLine('visit_counts', { on: true }, t)]).toEqual(['tower.checklist.visits.lineOff', 'tower.checklist.visits.lineOn']);
    expect(draftOf({ item: 'carrier_sales', state: 'open', changes: [] })).toMatchObject({ carrierSales: true, carrierPayDays: '7' });
    expect(draftOf({ item: 'carrier_sales', state: 'done', current: { value: { on: false, payDays: 14 }, source: 'No carrier licensed here yet', by: 'Amina Otieno', at: '2026-12-26T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ carrierSales: false, carrierPayDays: '14' });
    expect([answerLine('carrier_sales', {}, t), answerLine('carrier_sales', { on: false, payDays: 14 }, t)]).toEqual(['tower.checklist.carriers.lineOn{"n":7}', 'tower.checklist.carriers.lineOff']);
    expect([draftOf({ item: 'hand_credits', state: 'open', changes: [] }).handAbove, draftOf({ item: 'hand_credits', state: 'done', current: { value: { above: 0 }, source: 'We start carefully here', by: 'Amina Otieno', at: '2027-01-01T08:00:00Z', mine: false }, changes: [] }).handAbove]).toEqual(['', '0']);
    expect([answerLine('hand_credits', {}, t), answerLine('hand_credits', { above: 13000 }, t), answerLine('hand_credits', { above: 0 }, t)]).toEqual(['tower.checklist.hand.line', expect.stringContaining('tower.checklist.hand.lineAbove'), 'tower.checklist.hand.lineAlways']);
    expect(draftOf({ item: 'chat_sales', state: 'open', changes: [] })).toMatchObject({ chatSales: true, chatSalesMost: '', chatSalesShown: true, chatSalesLimit: true });
    expect(draftOf({ item: 'chat_sales', state: 'done', current: { value: { on: true, limit: false }, source: 'The authority asked for it', by: 'Amina Otieno', at: '2026-12-31T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ chatSalesShown: true, chatSalesLimit: false });
    expect(answerLine('chat_sales', { on: true, shown: false, limit: false }, t)).toBe('tower.checklist.chat.lineOn tower.checklist.chat.lineHidden tower.checklist.chat.lineNoLimit');
    expect(draftOf({ item: 'chat_sales', state: 'done', current: { value: { on: true, shown: false }, source: 'The authority asked for it', by: 'Amina Otieno', at: '2026-12-31T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ chatSales: true, chatSalesShown: false });
    expect([answerLine('chat_sales', { on: true, shown: false }, t), answerLine('chat_sales', { on: false, shown: false }, t)]).toEqual(['tower.checklist.chat.lineOn tower.checklist.chat.lineHidden', 'tower.checklist.chat.lineOff']);
    expect(draftOf({ item: 'chat_sales', state: 'done', current: { value: { on: false, most: 25000 }, source: 'The consumer law here asks more', by: 'Amina Otieno', at: '2026-12-30T08:00:00Z', mine: false }, changes: [] })).toMatchObject({ chatSales: false, chatSalesMost: '25000' });
    expect([answerLine('chat_sales', {}, t), answerLine('chat_sales', { on: true, most: 25000 }, t), answerLine('chat_sales', { on: false, most: 25000 }, t)]).toEqual(['tower.checklist.chat.lineOn', 'tower.checklist.chat.lineOnMost{"sum":"25,000"}', 'tower.checklist.chat.lineOff']);
    expect(answerLine('criminal_record', { asked: ['driver'], fleetTickCounts: false, checkAgainMonths: 12 }, t)).toContain('tower.checklist.rec.keepWorkingOn · tower.checklist.rec.fleetTickOff · tower.checklist.rec.monthsEvery{"n":12}');
    expect(answerLine('criminal_record', { asked: [] }, t)).toBe('tower.checklist.recordNone');
    expect(answerLine('unclaimed_goods', { ...rule, returnToSender: false }, t)).toContain('tower.checklist.ret.off');
    expect(answerLine('unclaimed_goods', rule, t)).toContain('tower.checklist.ret.on');
    // 2026-12-18 — a private sender taking it back pays the days it waited: on by default, said in the line, sent with the tick.
    expect(draftOf({ item: 'unclaimed_goods', state: 'open', changes: [] }).senderPaysHolding).toBe(true);
    expect(answerLine('unclaimed_goods', rule, t)).toContain('tower.checklist.days.on');
    expect(answerLine('unclaimed_goods', { ...rule, senderPaysHolding: false }, t)).toContain('tower.checklist.days.off');
    const drafted = { ...draftOf({ item: 'unclaimed_goods', state: 'open', changes: [] }), keptDays: '30', notice: 'app', after: 'charity', shopDoes: 'to_hub', senderPaysHolding: false };
    expect(valueOf('unclaimed_goods', drafted as never)).toMatchObject({ senderPaysHolding: false, returnToSender: true });
  });

  it('2026-12-17 (round 4) — the country’s own waiting limits: started from the figures in force, else the defaults; each within its bounds, and why', () => {
    const open: ChecklistItemView = { item: 'waiting_limits', state: 'open', changes: [] };
    const d = draftOf(open);
    expect(d.limits).toEqual({ recordRemindDays: '14', recordOverdueDays: '30', boxAtShopDays: '7', boxWithDriverDays: '2' });
    expect(answerLine('waiting_limits', WAITING_LIMITS_DEFAULT, t)).toBe('A missing declaration: a reminder after 14 days, staff told after 30 days. A closed box: staff told after 7 days at its shop, or 2 days with its driver.');
    expect(answerLine('waiting_limits', {}, t)).toBe('—');
    const set = { recordRemindDays: 10, recordOverdueDays: 21, boxAtShopDays: 1 + 4, boxWithDriverDays: 1 };
    const done: ChecklistItemView = { item: 'waiting_limits', state: 'done', current: answer({ value: set, source: 'Twice-weekly rounds' }), changes: [] };
    expect(draftOf(done).limits).toEqual({ recordRemindDays: '10', recordOverdueDays: '21', boxAtShopDays: '5', boxWithDriverDays: '1' });
    expect(answerLine('waiting_limits', set, t)).toContain('1 day with its driver');
    // Why is asked, not where the law is; each figure a whole number within its least and most; staff told a week after the reminder.
    expect(draftBlocker('waiting_limits', d)).toBe('tower.checklist.block.why');
    const why = { ...d, source: 'Twice-weekly rounds' };
    expect(draftBlocker('waiting_limits', why)).toBeNull();
    expect(draftBlocker('waiting_limits', { ...why, limits: { ...why.limits, recordRemindDays: '6' } })).toBe('tower.checklist.block.limits');
    expect(draftBlocker('waiting_limits', { ...why, limits: { ...why.limits, boxAtShopDays: '22' } })).toBe('tower.checklist.block.limits');
    expect(draftBlocker('waiting_limits', { ...why, limits: { ...why.limits, boxWithDriverDays: '1.5' } })).toBe('tower.checklist.block.limits');
    expect(draftBlocker('waiting_limits', { ...why, limits: { ...why.limits, recordOverdueDays: '20' } })).toBe('tower.checklist.block.limitsGap');
    expect(draftBlocker('waiting_limits', { ...why, limits: { ...why.limits, recordOverdueDays: '21' } })).toBeNull();
    expect(valueOf('waiting_limits', why)).toEqual({ recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 7, boxWithDriverDays: 2 });
  });

  it('a second person confirms: not the one who ticked, nor somebody with no name to confirm under', () => {
    const waiting: ChecklistItemView = { item: 'criminal_record', state: 'waiting', pending: answer({ value: { asked: ['hub'] } }), changes: [] };
    expect(confirmBlocker(waiting, 'Boris Petrov')).toBeNull();
    expect(confirmBlocker({ ...waiting, pending: { ...waiting.pending!, mine: true } }, 'Amina Otieno')).toBe('tower.checklist.mine');
    expect(confirmBlocker(waiting, undefined)).toBe('tower.presence.needName');
    expect(confirmBlocker({ item: 'criminal_record', state: 'open', changes: [] }, 'Boris Petrov')).toBeNull();
  });

  it('its items are lines of the company’s readiness, said with the country they name', () => {
    expect(readinessLine({ key: 'checklist:unclaimed_goods', met: false, label: 'x', vars: { country: 'KE' } }, t)).toContain('goods nobody collects');
    expect(readinessLine({ key: 'checklist:criminal_record', met: false, label: 'x', vars: { country: 'KE' } }, t)).toContain('criminal record');
  });
});
