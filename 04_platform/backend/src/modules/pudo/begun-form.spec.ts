import 'reflect-metadata';
import { GlosError } from '../../foundation/http/glos-error';
import { FleetBegunFormController } from './begun-form.controller';
import { BEGUN_KEEP_MS, BEGUN_MAX_BYTES, BEGUN_MOST, BegunFormService } from './begun-form.service';

/*
 * 2026-12-26 — A FORM BEGUN IN THE BUSINESS APP AND NOT SENT YET (begun-form.service.ts): kept for the one who typed it, in the business
 * they typed it for, and for nobody else; for three days; gone when it is sent, and when they are.
 */
const NOW = Date.parse('2026-12-26T09:00:00.000Z');
const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};
let n = 0;
const aBusiness = () => `did:biz:${(n += 1)}-${Math.random()}`;

describe('a form begun and not sent', () => {
  it('is read back as it was typed, by whoever typed it, in that business — by no colleague, and in no other business', () => {
    const forms = new BegunFormService();
    const biz = aBusiness();
    const form = { way: 'export', basics: { goods: 'Coffee', from: 'KE', to: 'NL' }, at: 1 };
    forms.keep(biz, 'did:njeri', 'trade', form, NOW);
    expect(forms.read(biz, 'did:njeri', 'trade', NOW)).toEqual({ form, savedAt: '2026-12-26T09:00:00.000Z' });
    expect(forms.read(biz, 'did:otieno', 'trade', NOW)).toBeUndefined();
    expect(forms.read(aBusiness(), 'did:njeri', 'trade', NOW)).toBeUndefined();
    expect(forms.read(biz, 'did:njeri', 'parcel', NOW)).toBeUndefined();
    // Typed on: in its place, never a second one.
    forms.keep(biz, 'did:njeri', 'trade', { ...form, at: 2 }, NOW + 1000);
    expect(forms.read(biz, 'did:njeri', 'trade', NOW + 1000)!.form).toMatchObject({ at: 2 });
    forms.drop(biz, 'did:njeri', 'trade');
    expect(forms.read(biz, 'did:njeri', 'trade', NOW + 1000)).toBeUndefined();
  });

  it('is gone after three days, and is then taken out of the records as well', () => {
    const forms = new BegunFormService();
    const biz = aBusiness();
    forms.keep(biz, 'did:njeri', 'trade', { goods: 'Tea' }, NOW);
    expect(forms.read(biz, 'did:njeri', 'trade', NOW + BEGUN_KEEP_MS - 1)).toBeDefined();
    expect(forms.read(biz, 'did:njeri', 'trade', NOW + BEGUN_KEEP_MS)).toBeUndefined();
    forms.keep(biz, 'did:otieno', 'parcel', { kg: '2' }, NOW + BEGUN_KEEP_MS);
    // Read with an old clock, it is not there either: it was deleted, not hidden.
    expect(forms.read(biz, 'did:njeri', 'trade', NOW)).toBeUndefined();
    // Nobody typing anything else, the hourly sweep does it: what is within its days stays.
    forms.sweep(NOW + 2 * BEGUN_KEEP_MS - 1);
    expect(forms.read(biz, 'did:otieno', 'parcel', NOW + BEGUN_KEEP_MS)).toBeDefined();
    forms.sweep(NOW + 2 * BEGUN_KEEP_MS);
    expect(forms.read(biz, 'did:otieno', 'parcel', NOW + BEGUN_KEEP_MS)).toBeUndefined();
  });

  it('a file in it, or a name no form has, is refused; and only so many are kept, the one left alone longest going first', () => {
    const forms = new BegunFormService();
    const biz = aBusiness();
    expect(codeOf(() => forms.keep(biz, 'did:njeri', 'trade', { photo: 'x'.repeat(BEGUN_MAX_BYTES) }, NOW))).toBe('VALIDATION_FAILED');
    expect(codeOf(() => forms.keep(biz, 'did:njeri', '../trade', { a: 1 }, NOW))).toBe('VALIDATION_FAILED');
    for (let i = 0; i <= BEGUN_MOST; i += 1) forms.keep(biz, 'did:njeri', `invoice:FRT-${i}`, { i }, NOW + i);
    expect(forms.read(biz, 'did:njeri', 'invoice:FRT-0', NOW + 100)).toBeUndefined();
    expect(forms.read(biz, 'did:njeri', 'invoice:FRT-1', NOW + 100)).toBeDefined();
    expect(forms.read(biz, 'did:njeri', `invoice:FRT-${BEGUN_MOST}`, NOW + 100)).toBeDefined();
  });

  it('in a fleet’s office the same: one person’s, in that fleet — never a colleague’s, another fleet’s, staff’s, or the setup key’s', () => {
    const door = new FleetBegunFormController(new BegunFormService());
    const [one, two] = [`did:fleet:${Math.random()}`, `did:fleet:${Math.random()}`];
    const as = (tenant: string, personDid: string | undefined, role = 'fleet_manager') => ({ active: true, role, did: tenant, tenant, personDid }) as never;
    const form = { displayName: 'Amos', classes: ['truck'] };
    door.keep('driver', { form }, as(one, 'did:wanjiru'));
    expect(door.read('driver', as(one, 'did:wanjiru')).begun?.form).toEqual(form);
    expect([door.read('driver', as(one, 'did:kamau')), door.read('driver', as(two, 'did:wanjiru')), door.read('vehicle', as(one, 'did:wanjiru'))]).toEqual([{}, {}, {}]);
    expect(codeOf(() => door.read('driver', as(one, 'did:wanjiru', 'operator')))).toBe('FORBIDDEN');
    expect(codeOf(() => door.keep('driver', { form }, as(one, undefined)))).toMatch(/sign in with your phone and PIN/);
    door.drop('driver', as(one, 'did:kamau'));
    expect(door.read('driver', as(one, 'did:wanjiru')).begun).toBeDefined();
    door.drop('driver', as(one, 'did:wanjiru'));
    expect(door.read('driver', as(one, 'did:wanjiru'))).toEqual({});
  });

  it('goes with whoever leaves the business, and with a closed account', () => {
    let gone: ((business: string, person: string) => void) | undefined;
    const forms = new BegunFormService({ onMemberGone: (told: typeof gone) => (gone = told) } as never);
    const [one, two] = [aBusiness(), aBusiness()];
    for (const biz of [one, two]) for (const who of ['did:njeri', 'did:otieno']) forms.keep(biz, who, 'trade', { biz, who }, NOW);
    gone!(one, 'did:njeri');
    const left = () => [one, two].flatMap((biz) => ['did:njeri', 'did:otieno'].map((who) => Boolean(forms.read(biz, who, 'trade', NOW))));
    expect(left()).toEqual([false, true, true, true]);
    forms.forgetPerson('did:otieno');
    expect(left()).toEqual([false, false, true, false]);
  });
});
