import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { answerLine, confirmBlocker, draftBlocker, draftOf, valueOf, WAITING_LIMITS_DEFAULT, type ChecklistItemView } from './checklist';
import { readinessLine } from './company';

/*
 * 2026-12-15 — A COUNTRY'S TICK LIST under Where we operate (E8): what stops a tick or a confirmation before it is sent, what a
 * tick sends, and each answer said in words. The server refuses the same whatever a screen lets through.
 */
const rule = { keptDays: 30, notice: 'app' as const, after: 'charity' as const, shopDoes: 'to_hub' as const };
const answer = (over: Partial<ChecklistItemView['current'] & object> = {}) => ({ value: rule, source: 'Unclaimed Goods Act, s. 12', by: 'Amina Otieno', at: '2026-12-15T10:00:00Z', mine: false, ...over });

describe('a country’s tick list', () => {
  it('says an answer in words: the rule for goods nobody collects, and whose record the law asks', () => {
    expect(answerLine('unclaimed_goods', rule, t)).toBe('Kept 30 days after notice, given in the app; then given to charity. A box staff closed: the shop gives it to the next driver who comes for the hub.');
    expect(answerLine('criminal_record', { asked: ['shop', 'driver'] }, t)).toBe('Asked of shop owners, drivers');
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
    const d = { keptDays: '30', notice: 'app', after: 'charity', shopDoes: 'to_hub', who: [], limits, hours: { shiftHours: '13', restHours: '9', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15', weekHours: '60', weeklyRestHours: '24' }, heavy: { shiftHours: '13', restHours: '11', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15' }, switches: { breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false }, source: 'Unclaimed Goods Act, s. 12', note: '' };
    expect(draftBlocker('unclaimed_goods', d)).toBeNull();
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '0' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '366' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, keptDays: '2.5' })).toBe('tower.checklist.block.days');
    expect(draftBlocker('unclaimed_goods', { ...d, shopDoes: '' })).toBe('tower.checklist.block.every');
    expect(draftBlocker('unclaimed_goods', { ...d, source: 'law' })).toBe('tower.checklist.block.source');
    // Nobody ticked is an answer: the law asks nobody.
    expect(draftBlocker('criminal_record', { ...d, who: [] })).toBeNull();
    expect(valueOf('criminal_record', { ...d, who: ['driver', 'shop'] })).toEqual({ asked: ['shop', 'driver'] });
    expect(valueOf('unclaimed_goods', d)).toEqual({ keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' });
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
