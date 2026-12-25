import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { t } from '../../shared/i18n';
import { authoriseBody, authoriseReady, signersFor, type MandateAsk, type MandateView } from './clearing';
import { renderToString } from 'preact-render-to-string';
import { FileClearingLines, MandateLines, mandateStateKey, mandateWords } from './screens/MandateParts';
import { deskStepKey } from './screens/DeskScreen';

/*
 * 2026-12-11 — THE AUTHORISATION FROM TRADER TO CLEARING AGENT (the clearing-agent plan, part 2; the owner, D2). Signed between
 * choosing an agent and appointing it, by an owner, as the company record says; the agent accepts it on its desk.
 */
const view = (o: Partial<MandateView> = {}): MandateView => ({
  mandateId: 'mnd_1',
  code: 'AUT-001',
  traderEntityId: 'ent_t',
  traderName: 'Yukel Trading',
  agentEntityId: 'ent_a',
  agentName: 'Mombasa Clearing',
  representation: 'direct',
  scope: 'all',
  countries: ['KE'],
  validFrom: '2026-12-11',
  validUntil: '2027-12-11',
  signingRule: 'alone',
  signatures: [{ name: 'Amina Yusuf', as: 'Amina Yusuf', at: '2026-12-11T09:00:00Z' }],
  state: 'awaiting_agent',
  you: 'trader',
  ...o,
});
const ask = (o: Partial<MandateAsk> = {}): MandateAsk => ({ signers: [], maySign: true, ...o });
const empty = { representation: '' as const, signAs: '', declare: false, validUntil: '' };

describe('the authorisation a trader gives its clearing agent', () => {
  it('sends nothing where one already covers the agent in that country: the appointment runs under it', () => {
    const covered = ask({ covering: view({ state: 'in_force' }) });
    expect(authoriseReady(covered, empty)).toBe(true);
    expect(authoriseBody(covered, { ...empty, representation: 'direct', declare: true })).toBeUndefined();
  });

  it('asks for a representation, and the owner’s declaration where the record names nobody who signs', () => {
    expect(authoriseReady(ask(), empty)).toBe(false);
    expect(authoriseReady(ask(), { ...empty, representation: 'indirect' })).toBe(false);
    const form = { ...empty, representation: 'indirect' as const, declare: true, validUntil: '2027-06-30' };
    expect(authoriseReady(ask(), form)).toBe(true);
    expect(authoriseBody(ask(), form)).toEqual({ representation: 'indirect', validUntil: '2027-06-30', declare: true });
    expect(authoriseReady(ask({ maySign: false }), form)).toBe(false);
  });

  it('signs as one the record names — with an appointment only one who signs alone', () => {
    const named = ask({ signers: [{ name: 'Amina Yusuf', signing: 'alone' }, { name: 'Selam Bekele', signing: 'jointly' }] });
    expect(signersFor(named, true).map((s) => s.name)).toEqual(['Amina Yusuf']);
    expect(signersFor(named, false).map((s) => s.name)).toEqual(['Amina Yusuf', 'Selam Bekele']);
    expect(authoriseReady(named, { ...empty, representation: 'direct', signAs: 'Selam Bekele' })).toBe(false);
    expect(authoriseReady(named, { ...empty, representation: 'direct', signAs: 'Selam Bekele' }, false)).toBe(true);
    expect(authoriseBody(named, { ...empty, representation: 'direct', signAs: 'Amina Yusuf', declare: true })).toEqual({ representation: 'direct', signAs: 'Amina Yusuf' });
  });

  it('says each state, and the desk row the agent accepts it from, in words', () => {
    for (const state of ['awaiting_signature', 'awaiting_agent', 'in_force', 'expired', 'ended'] as const) {
      expect(t(mandateStateKey({ state }))).not.toMatch(/^business\./);
    }
    expect(t(deskStepKey({ step: 'accept_mandate' } as never))).toBe('Read the authorisation and accept it');
  });

  it('shows staff the same lines the companies see, under Businesses, with nothing to tap', () => {
    const ended = view({ state: 'ended', you: 'agent', fingerprint: 'a'.repeat(64), endedAt: '2026-12-20T10:00:00Z', endReason: 'Contract over' });
    const html = renderToString(<MandateLines m={ended} />);
    expect(html).toContain('AUT-001');
    expect(html).toContain(t('business.mandate.from', { name: 'Yukel Trading' }));
    expect(html).toContain('a'.repeat(64));
    expect(html).toContain('Contract over');
    expect(html).not.toContain('<button');
    const screen = readFileSync(new URL('../tower/screens/BusinessesScreen.tsx', import.meta.url), 'utf8');
    const staff = screen.slice(screen.indexOf('function StaffMandates'));
    expect(staff).toMatch(/client\.api\.clearingMandates\(entityId\)/);
    // 2026-12-25 — the console draws a list of records as a table: staff read the same WORDS as the card, from the one function
    // the card is drawn from too.
    expect(staff).toMatch(/mandateWords\(m, t, /);
    const parts = readFileSync(new URL('./screens/MandateParts.tsx', import.meta.url), 'utf8');
    expect(parts.slice(parts.indexOf('export function MandateLines'), parts.indexOf('export function mandateWords'))).toMatch(/const w = mandateWords\(m, t\);/);
    const said = mandateWords(ended, t);
    for (const line of [said.party, said.terms, said.signed, said.fingerprint, said.ended]) expect(html).toContain(line.replace(/&/g, '&amp;'));
    expect(staff.slice(0, staff.indexOf('\n}\n'))).not.toMatch(/<button|acceptMandate|endMandate|cosignMandate/);
    expect(screen).toMatch(/<StaffMandates entityId=\{row\.entityId\} client=\{client\} \/>/);
    expect(t('tower.biz.mandatesEmpty')).not.toMatch(/^tower\./);
  });

  it('stands between choosing an agent and appointing it, on an import and on an export', () => {
    const exportsScreen = readFileSync(new URL('./screens/ExportsScreen.tsx', import.meta.url), 'utf8');
    const importsScreen = readFileSync(new URL('../tower/screens/ImportsScreen.tsx', import.meta.url), 'utf8');
    expect(exportsScreen).toMatch(/<AuthoriseStep[\s\S]{0,200}country=\{c\.originCountry\}[\s\S]{0,80}inline/);
    expect(importsScreen).toMatch(/<AuthoriseStep[\s\S]{0,200}country=\{detail\.destCountry\}[\s\S]{0,80}inline/);
    expect(exportsScreen).not.toMatch(/onPick=\{\(row\) => \{\s*setPicking\(false\);\s*void act\(\(\) => client\.exports\.appointAgent/);
  });

  it('says on the file which authorisation the appointment runs under, and until when', () => {
    const line = renderToString(<FileClearingLines mandate={view({ state: 'in_force' })} />);
    expect(line).toContain('Runs under authorisation AUT-001');
    expect(line).not.toContain('Licence not checked');
  });
});
