import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { answerLine, confirmBlocker, draftBlocker, draftOf, valueOf, type ChecklistItemView } from './checklist';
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
    const d = { keptDays: '30', notice: 'app', after: 'charity', shopDoes: 'to_hub', who: [], source: 'Unclaimed Goods Act, s. 12', note: '' };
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
