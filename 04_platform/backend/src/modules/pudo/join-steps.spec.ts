import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IS_PUBLIC_KEY } from '../../foundation/auth/public.decorator';
import { ROLES_KEY } from '../../foundation/auth/scopes.decorator';
import { RATE_LIMIT_KEY, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { useCountryRuleBook } from './country-checklist';
import { JoinStepsController } from './join-steps.controller';
import { JoinStepsService } from './join-steps.service';
import { JOIN_STEPS_KEPT_DAYS, JOIN_STEPS_READ_DAYS, JoinStepDto } from './join-steps.types';

/*
 * 2026-12-25 — WHERE PEOPLE STOP WHEN THEY SIGN UP (the owner, on a page about sign-ups given up at the papers: "How good are
 * we at it?"). Each step is counted — reached, and gone on from — per day, country and kind of account. What these hold: the
 * arithmetic (stopped is reached less passed, never below zero, never at the last step), that nothing but a count is kept,
 * that the door cannot be made to write a row for a made-up country, and that old days go.
 */
describe('the count of each sign-up step', () => {
  const T0 = Date.parse('2026-12-25T09:00:00Z');
  const DAY = 86_400_000;
  const build = () => {
    const presence = { can: (country: string, what: string) => what === 'signUp' && ['KE', 'NL'].includes(country) };
    const steps = new JoinStepsService(presence as never);
    const kept = (steps as unknown as { days: Map<string, { reached: number; passed: number }> }).days;
    kept.clear();
    return { steps, kept };
  };
  const row = (view: ReturnType<JoinStepsService['read']>, role: string, step: string, country?: string) => view.items.find((r) => r.role === role && r.step === step && r.country === country);

  it('counts a step reached, and the step before it passed — stopped is what was reached and not gone on from', () => {
    const { steps } = build();
    // Three people open a fleet's sign-up; two go on to the code; one of those to the PIN.
    for (let i = 0; i < 3; i += 1) steps.note({ role: 'fleet', step: 'phone', country: 'NL' }, T0);
    for (let i = 0; i < 2; i += 1) steps.note({ role: 'fleet', step: 'code', country: 'NL', after: 'phone', afterCountry: 'NL' }, T0);
    steps.note({ role: 'fleet', step: 'pin', country: 'NL', after: 'code', afterCountry: 'NL' }, T0);
    const view = steps.read(undefined, T0);
    expect(view).toMatchObject({ since: '2026-11-26', days: JOIN_STEPS_READ_DAYS });
    expect(row(view, 'fleet', 'phone', 'NL')).toEqual({ country: 'NL', role: 'fleet', step: 'phone', reached: 3, passed: 2, stopped: 1 });
    expect(row(view, 'fleet', 'code', 'NL')).toEqual({ country: 'NL', role: 'fleet', step: 'code', reached: 2, passed: 1, stopped: 1 });
    expect(row(view, 'fleet', 'pin', 'NL')).toEqual({ country: 'NL', role: 'fleet', step: 'pin', reached: 1, passed: 0, stopped: 1 });
    // The step that stops most people first; equal ones by how many reached them.
    expect(view.items.map((r) => r.step)).toEqual(['phone', 'code', 'pin']);
  });

  it('the last step stops nobody, and a step passed more often than reached is never below zero', () => {
    const { steps } = build();
    steps.note({ role: 'driver', step: 'done', country: 'KE', after: 'pin', afterCountry: 'KE' }, T0);
    steps.note({ role: 'driver', step: 'done', country: 'KE', after: 'pin', afterCountry: 'KE' }, T0);
    const view = steps.read(undefined, T0);
    expect(row(view, 'driver', 'done', 'KE')).toMatchObject({ reached: 2, passed: 0, stopped: 0 });
    expect(row(view, 'driver', 'pin', 'KE')).toMatchObject({ reached: 0, passed: 2, stopped: 0 });
  });

  it('a step before the country is known has none; passing it is counted where it was reached, not where they are now', () => {
    const { steps } = build();
    steps.note({ role: 'pudo', step: 'phone' }, T0);
    steps.note({ role: 'pudo', step: 'code', after: 'phone' }, T0);
    // The country is chosen at "about": the code step was reached without one, and is passed without one.
    steps.note({ role: 'pudo', step: 'about', country: 'KE', after: 'code' }, T0);
    const view = steps.read(undefined, T0);
    expect(row(view, 'pudo', 'phone')).toEqual({ role: 'pudo', step: 'phone', reached: 1, passed: 1, stopped: 0 });
    expect(row(view, 'pudo', 'code')).toEqual({ role: 'pudo', step: 'code', reached: 1, passed: 1, stopped: 0 });
    expect(row(view, 'pudo', 'about', 'KE')).toMatchObject({ reached: 1, passed: 0, stopped: 1 });
    expect(row(view, 'pudo', 'code', 'KE')).toBeUndefined();
  });

  it('a country the network takes no sign-ups in, and anything that is no country, is counted with the steps that have none', () => {
    const { steps, kept } = build();
    for (const country of ['ZZ', 'US', 'ke ', 'Kenya', '']) steps.note({ role: 'mdp', step: 'about', country }, T0);
    const view = steps.read(undefined, T0);
    expect(row(view, 'mdp', 'about', 'KE')).toMatchObject({ reached: 1 });
    expect(row(view, 'mdp', 'about')).toMatchObject({ reached: 4 });
    expect([...kept.keys()].sort()).toEqual(['2026-12-25|-|mdp|about', '2026-12-25|KE|mdp|about']);
  });

  it('keeps a count and nothing else; a kind of account or a step it does not know is not counted at all', () => {
    const { steps, kept } = build();
    steps.note({ role: 'vendor', step: 'login', country: 'NL', after: 'about', afterCountry: 'NL' }, T0);
    steps.note({ role: 'owner', step: 'login', country: 'NL' }, T0);
    steps.note({ role: 'vendor', step: 'payment', country: 'NL' }, T0);
    steps.note({ role: 'vendor', step: 'login', country: 'NL', after: 'payment', afterCountry: 'NL' }, T0);
    // Going on from the step itself is nothing passed.
    steps.note({ role: 'vendor', step: 'login', country: 'NL', after: 'login', afterCountry: 'NL' }, T0);
    expect(Object.fromEntries(kept.entries())).toEqual({
      '2026-12-25|NL|vendor|login': { reached: 3, passed: 0 },
      '2026-12-25|NL|vendor|about': { reached: 0, passed: 1 },
    });
  });

  it('a country that turned the count off is not counted — not under its name, and not with the steps that have no country', () => {
    const { steps, kept } = build();
    useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'signup_counts' && country === 'NL' ? { on: false } : undefined) } as never);
    try {
      steps.note({ role: 'fleet', step: 'about', country: 'NL', after: 'pin' }, T0);
      steps.note({ role: 'fleet', step: 'where', country: 'KE', after: 'about', afterCountry: 'NL' }, T0);
      steps.note({ role: 'fleet', step: 'papers', country: 'KE', after: 'where', afterCountry: 'KE' }, T0);
    } finally {
      useCountryRuleBook(undefined);
    }
    // The Dutch step is nowhere; the step before it had no country and is counted with those; Kenya's are counted as ever.
    expect([...kept.keys()].sort()).toEqual(['2026-12-25|-|fleet|pin', '2026-12-25|KE|fleet|papers', '2026-12-25|KE|fleet|where']);
    expect(kept.get('2026-12-25|KE|fleet|where')).toEqual({ reached: 1, passed: 1 });
    // Turned on again, it counts again.
    steps.note({ role: 'fleet', step: 'about', country: 'NL' }, T0);
    expect(kept.get('2026-12-25|NL|fleet|about')).toEqual({ reached: 1, passed: 0 });
  });

  it('reads the last 30 days unless asked, never more than the 90 kept, and drops the days before those', () => {
    const { steps, kept } = build();
    steps.note({ role: 'fleet', step: 'papers', country: 'NL' }, T0 - 100 * DAY);
    steps.note({ role: 'fleet', step: 'papers', country: 'NL' }, T0 - 89 * DAY);
    steps.note({ role: 'fleet', step: 'papers', country: 'NL' }, T0 - 29 * DAY);
    steps.note({ role: 'fleet', step: 'papers', country: 'NL' }, T0);
    expect(row(steps.read(undefined, T0), 'fleet', 'papers', 'NL')).toMatchObject({ reached: 2 });
    expect(row(steps.read(7, T0), 'fleet', 'papers', 'NL')).toMatchObject({ reached: 1 });
    expect(steps.read(400, T0)).toMatchObject({ days: JOIN_STEPS_KEPT_DAYS, since: '2026-09-27' });
    expect(row(steps.read(400, T0), 'fleet', 'papers', 'NL')).toMatchObject({ reached: 3 });
    expect(steps.read(Number.NaN, T0).days).toBe(JOIN_STEPS_READ_DAYS);
    // The day a hundred days back went when the next count was written.
    expect([...kept.keys()].some((key) => key.startsWith('2026-09-16'))).toBe(false);
    expect(kept.size).toBe(3);
  });

  it('the door reads a kind of account, a step and two-letter countries, and refuses anything else before it is counted', () => {
    const problems = (body: Record<string, unknown>) => validateSync(plainToInstance(JoinStepDto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);
    expect(problems({ role: 'fleet', step: 'papers' })).toEqual([]);
    expect(problems({ role: 'fleet', step: 'papers', country: 'NL', after: 'where', afterCountry: 'NL' })).toEqual([]);
    expect(problems({ role: 'owner', step: 'papers' })).toEqual(['role']);
    expect(problems({ role: 'fleet', step: 'payment' })).toEqual(['step']);
    expect(problems({ role: 'fleet', step: 'papers', country: 'nl' })).toEqual(['country']);
    expect(problems({ role: 'fleet', step: 'papers', after: 'x', afterCountry: 'Netherlands' }).sort()).toEqual(['after', 'afterCountry']);
    // Nothing about the person has a place in what the door takes.
    expect(problems({ role: 'fleet', step: 'papers', phone: '+31600000000' })).toEqual(['phone']);
  });

  it('the door that counts is open to everybody and counted per caller; the counts are read by staff alone', () => {
    const proto = JoinStepsController.prototype;
    // Anybody can add to the count, so one caller may add only so much: the limit AND the guard that reads it.
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.step)).toBe(true);
    expect(Reflect.getMetadata(RATE_LIMIT_KEY, proto.step)).toEqual({ limit: 60, windowSec: 600 });
    expect(Reflect.getMetadata(GUARDS_METADATA, proto.step)).toEqual([RateLimitGuard]);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.read)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, proto.read)).toEqual(['operator']);
  });
});
