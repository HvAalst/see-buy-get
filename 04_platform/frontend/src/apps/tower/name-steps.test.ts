import { describe, expect, it } from 'vitest';
import { becauseOf, chosen, emptyName, homeOf, nameSteps, nameStepsOf, openBefore, saysItself, standsAt, toCredit, wantsIn, type HandPayee, type HandSheet, type NameDraft } from './nameSteps';

/*
 * 2027-01-01 — WHAT THE STEPS FOR A PAYMENT WITHOUT A NAME WORK OUT (nameSteps.ts), with no screen: what each step still wants, when two of us
 * look, and that another name chosen forgets how the last one was known.
 */
const shop = (over: Partial<HandPayee> = {}): HandPayee => ({ kind: 'agent', id: 'did:amani', name: 'Duka la Amani', country: 'KE', twoAbove: 13000, ...over });
const sheet = (over: Partial<HandSheet> = {}): HandSheet => ({ id: 'pay_1', kind: 'unnamed', amount: 2000, currency: 'KES', at: '2027-01-01T08:00:00.000Z', because: 'unknownReference', likely: [], seconds: ['Brian Kamau'], ...over });
const draft = (over: Partial<NameDraft> = {}): NameDraft => ({ ...emptyName(), ...over });
const WHY = 'They showed the message on their phone.';

describe('a payment without a name', () => {
  it('each step says what it still wants, and the decision waits for the first that is open', () => {
    expect(wantsIn('whose', draft())).toBe('to');
    expect(wantsIn('how', draft({ to: shop() }))).toBe('proof');
    expect(wantsIn('how', draft({ to: shop(), proof: 'receipt', receipt: 'QX12' }))).toBe('receipt');
    expect(wantsIn('how', draft({ to: shop(), proof: 'receipt', receipt: 'QX12', receiptSame: true }))).toBeNull();
    expect(wantsIn('how', draft({ to: shop(), proof: 'word', why: 'too short' }))).toBe('why');
    expect(wantsIn('how', draft({ nobody: true, sent: 'RT99' }))).toBe('sent');
    expect(wantsIn('how', draft({ nobody: true, sent: 'RT99', why: WHY }))).toBeNull();
    expect([openBefore(draft(), sheet()), openBefore(draft({ to: shop() }), sheet()), openBefore(draft({ to: shop(), proof: 'near' }), sheet())]).toEqual(['whose', 'how', null]);
  });

  it('two of us: above what their country sets, on our own word, and for what went back; else one', () => {
    expect(becauseOf(draft({ to: shop(), proof: 'receipt' }), sheet())).toEqual([]);
    expect(becauseOf(draft({ to: shop(), proof: 'receipt' }), sheet({ amount: 13000 }))).toEqual([]);
    expect(becauseOf(draft({ to: shop(), proof: 'receipt' }), sheet({ amount: 13001 }))).toEqual(['sum']);
    expect(becauseOf(draft({ to: shop(), proof: 'word' }), sheet({ amount: 13001 }))).toEqual(['word', 'sum']);
    // A country we know no rate for, and none set: always two.
    expect(becauseOf(draft({ to: shop({ twoAbove: undefined }), proof: 'receipt' }), sheet())).toEqual(['sum']);
    expect(becauseOf(draft({ nobody: true }), sheet())).toEqual(['back']);
  });

  it('another one chosen forgets how the last was known, and keeps what was typed', () => {
    const d = chosen(draft({ to: shop(), proof: 'receipt', receipt: 'QX12', receiptSame: true, why: WHY }), shop({ id: 'did:njeri' }));
    expect([d.to?.id, d.proof, d.receipt, d.why, d.nobody]).toEqual(['did:njeri', undefined, 'QX12', WHY, false]);
    expect(chosen(d, null)).toMatchObject({ to: undefined, nobody: true });
  });

  it('the payment says it itself only with nearly their reference and the very sum', () => {
    expect([saysItself(shop({ signsApart: 1, sameSum: true })), saysItself(shop({ signsApart: 1 })), saysItself(shop({ sameSum: true })), saysItself(undefined)]).toEqual([true, false, false, false]);
  });

  it('one read on a statement has two steps, and one that waits for a second person opens at the decision', () => {
    expect([nameStepsOf({ kind: 'unnamed' }), nameStepsOf({ kind: 'statement' }), nameStepsOf({ kind: 'held' })]).toEqual([['came', 'whose', 'how', 'decide'], ['came', 'decide'], ['came', 'decide']]);
    const ask = { id: 'pay_1' } as HandSheet['ask'];
    expect(nameSteps(sheet({ ask }), draft(), 'decide', false).map((x) => `${x.key}:${x.state}:${x.open}`)).toEqual(['came:done:false', 'whose:done:false', 'how:done:false', 'decide:waits:true']);
  });

  it('a company shows what came in its own money, and money no company holds stands at each', () => {
    const all = [{ kind: 'group', currency: 'USD' }, { kind: 'sister', currency: 'KES' }, { kind: 'sister', currency: 'ETB' }] as const;
    expect([standsAt('KES', all[1], all), standsAt('KES', all[2], all), standsAt('USD', all[2], all)]).toEqual([true, false, true]);
  });

  it('leaving the steps at another company’s page goes to the company whose money it is', () => {
    const ke = { entityId: 'sbg-ke', name: 'SeeBuyGet Kenya', kind: 'sister' as const, currency: 'KES' };
    const et = { entityId: 'sbg-et', name: 'SeeBuyGet Ethiopia', kind: 'sister' as const, currency: 'ETB' };
    expect([homeOf('KES', et, [ke, et]), homeOf('KES', ke, [ke, et]), homeOf('USD', et, [ke, et]), homeOf('KES', null, [ke, et]), homeOf(undefined, et, [ke, et])]).toEqual(['sbg-ke', undefined, undefined, undefined, undefined]);
  });

  it('what is sent carries only what that answer needs', () => {
    expect(toCredit(draft({ to: shop({ fundingId: 'fnd_1' }), proof: 'receipt', receipt: ' QX12 ', why: WHY }), 'Amina Otieno')).toEqual({ kind: 'agent', payee: 'did:amani', fundingId: 'fnd_1', proof: 'receipt', receipt: 'QX12', by: 'Amina Otieno' });
    expect(toCredit(draft({ to: shop(), proof: 'word', receipt: 'QX12', why: ` ${WHY} ` }), undefined)).toEqual({ kind: 'agent', payee: 'did:amani', proof: 'word', why: WHY });
  });
});
