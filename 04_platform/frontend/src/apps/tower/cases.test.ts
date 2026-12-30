import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { caseScreenOf, closedLine, doneBlocker, eventLine, kindCountLine, kindWords, openFor, ownerLine, partyWord, SALE_KIND, saidWord, severityTone } from './cases';

describe('flags as cases, in the console', () => {
  it('reads only a critical case in the danger colour', () => {
    expect(['critical', 'high', 'medium', 'low'].map((s) => severityTone(s as never))).toEqual(['danger', 'warn', 'info', 'quiet']);
  });

  it('says every kind in words, and an unknown one as it came', () => {
    expect(kindWords('Ghost_Bus', t)).toBe('A bus nobody can account for');
    expect(kindWords('Something_New', t)).toBe('Something_New');
    // 2026-12-30 — sold in a chat: the kind, and the two people it is between.
    expect(kindWords(SALE_KIND, t)).toBe('A buyer at the shop says they paid, and the seller does not confirm it');
    expect(['seller', 'buyer'].map((p) => partyWord(p, t))).toEqual(['Seller', 'Buyer']);
  });

  it('says how long, whose, and what happened, as a person would', () => {
    expect(openFor(5, t)).toBe('5 h');
    expect(openFor(72, t)).toBe('3 d');
    expect(ownerLine({ state: 'taken', owner: { name: 'Amina' } }, t)).toBe('Amina has it');
    expect(ownerLine({ state: 'open' }, t)).toBe('Nobody has it yet');
    expect(ownerLine({ state: 'open', escalatedAt: '2026-10-18T09:00:00Z' }, t)).toBe('Nobody has it — escalated');
    expect(eventLine({ at: '', act: 'note', by: 'Otieno', text: 'Called the shop' }, t)).toBe('Otieno noted: Called the shop');
    expect(eventLine({ at: '', act: 'escalated', text: 'Nobody took it within 1 h' }, t)).toBe('Escalated: Nobody took it within 1 h');
  });

  it('says what was done from the case: whose number, that nobody answered, and what the driver said', () => {
    expect(eventLine({ at: '', act: 'number', by: 'Amina', party: 'driver', who: 'Okello' }, t)).toBe('Amina looked up the number of Okello');
    expect(eventLine({ at: '', act: 'no_answer', by: 'Amina', party: 'office', who: 'Kilima' }, t)).toBe('Amina called Kilima: no answer');
    expect(eventLine({ at: '', act: 'asked_driver', by: 'Amina', party: 'driver', who: 'Okello' }, t)).toBe('Amina asked Okello in the app');
    expect(eventLine({ at: '', act: 'driver_said', by: 'Amina', party: 'driver', who: 'Okello', said: 'tomorrow' }, t)).toBe('Amina spoke to Okello by phone, who said: Tomorrow');
    // A person who sends for themselves has no name we show: their part stands in for it. A word this build does not know is shown as sent.
    expect(eventLine({ at: '', act: 'number', by: 'Amina', party: 'sender', who: '' }, t)).toBe('Amina looked up the number of Sender');
    expect(saidWord('next_week', t)).toBe('next_week');
    expect(partyWord('neighbour', t)).toBe('neighbour');
  });

  it('opens what a case is about on the screen it lives on', () => {
    expect((['drivers', 'shops', 'hubs', 'parcels', 'loads', 'bags'] as const).map(caseScreenOf)).toEqual(['papers', 'network', 'network', 'support', 'support', 'support']);
  });

  it('says under a kind only the counts that are not zero', () => {
    expect(kindCountLine({ count: 1, waiting: 0, escalated: 0 }, t)).toBe('1 case');
    expect(kindCountLine({ count: 1430, waiting: 1400, escalated: 12 }, t)).toBe('1430 cases · 1400 nobody has · 12 escalated');
  });

  it('says how a closed case was closed: by whom and why, or by itself', () => {
    const history = [
      { at: '', act: 'opened' as const, text: 'At_PUDO 50h' },
      { at: '', act: 'done' as const, by: 'Amina', text: 'Receiver collects tomorrow' },
    ];
    expect(closedLine({ history }, t)).toBe('Amina closed it: Receiver collects tomorrow');
    expect(closedLine({ history: [history[0], { at: '', act: 'cleared', text: 'The flag is gone' }] }, t)).toBe('Closed by itself: The flag is gone');
  });

  it('asks for a reason and a time to look again before a case is closed', () => {
    expect(doneBlocker('ok', 24, t)).toBe(t('tower.cases.needReason'));
    expect(doneBlocker('Rerouted via Voi', 500, t)).toBe(t('tower.cases.needRecheck'));
    expect(doneBlocker('Rerouted via Voi', 24, t)).toBeNull();
  });
});
