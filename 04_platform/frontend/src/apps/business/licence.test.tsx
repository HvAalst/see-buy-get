import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { licenceSaid, type LicenceShown } from '../../shared/licence';
import { licenceLine } from '../tower/directoryChoice';
import type { LicenceAsked, LicenceView } from './clearing';
import { LicenceLines, licenceBody, licenceStateKey } from './screens/LicenceParts';

/*
 * 2026-12-11 — A CLEARING AGENT'S LICENCE, CHECKED (the clearing-agent plan, part 3; D4). The agent records the number; two members
 * of staff check it against the authority's own list; only then may it be appointed there, and the public pages say what was
 * checked, against which list and when — "by SeeBuyGet staff", never a name.
 */
const shown = (o: Partial<LicenceShown> = {}): LicenceShown => ({
  country: 'KE',
  authority: 'Kenya Revenue Authority',
  kind: 'licence',
  number: 'KRA-CA-0042',
  validUntil: '2027-06-30',
  checkedAt: '2026-12-11T09:30:00Z',
  state: 'checked',
  ...o,
});
const view = (o: Partial<LicenceView> = {}): LicenceView =>
  ({
    licenceId: 'lic_1',
    entityId: 'ent_a',
    country: 'KE',
    authority: 'Kenya Revenue Authority',
    kind: 'licence',
    number: 'KRA-CA-0042',
    validUntil: '2027-06-30',
    state: 'checked',
    checkedAt: '2026-12-11T09:30:00Z',
    checks: [
      { outcome: 'matches', at: '2026-12-11T09:00:00Z', source: 'https://www.kra.go.ke/' },
      { outcome: 'matches', at: '2026-12-11T09:30:00Z', source: 'https://www.kra.go.ke/' },
    ],
    declaredAt: '2026-12-10T08:00:00Z',
    mayClear: true,
    ...o,
  }) as LicenceView;
const asked: LicenceAsked[] = [
  { country: 'KE', authority: 'Kenya Revenue Authority', kind: 'licence', dated: true, rule: 'enforced' },
  { country: 'NL', authority: 'Douane', kind: 'eori', dated: false, rule: 'enforced' },
] as LicenceAsked[];

describe('a clearing agent’s licence', () => {
  it('says what was checked: the number, the authority, its last day and the day of the check, read at noon so no clock moves it', () => {
    const days: string[] = [];
    const said = licenceSaid(shown(), (iso) => (days.push(iso), iso.slice(0, 10)));
    expect(said.word).toBe('checked');
    expect(said.params).toEqual({ authority: 'Kenya Revenue Authority', number: 'KRA-CA-0042', until: '2027-06-30', date: '2026-12-11' });
    expect(days).toContain('2027-06-30T12:00:00Z');
    expect(licenceSaid(shown({ kind: 'eori', validUntil: undefined }), (iso) => iso).word).toBe('eori');
    expect(licenceSaid(shown({ state: 'not_checked' }), (iso) => iso).word).toBe('notChecked');
    expect(licenceSaid(shown({ state: 'expired' }), (iso) => iso).word).toBe('expired');
    expect(licenceSaid(shown({ state: 'suspended' }), (iso) => iso).word).toBe('suspended');
  });

  it('puts it in the picker’s line with no staff name: “by our staff”', () => {
    const line = licenceLine(shown(), t) ?? '';
    expect(line).toContain('KRA-CA-0042');
    expect(line).toContain('Kenya Revenue Authority');
    expect(line).toMatch(/by our staff$/);
    expect(licenceLine(undefined, t)).toBeUndefined();
    expect(licenceLine(shown({ state: 'not_checked' }), t)).toBe('Licence from Kenya Revenue Authority not checked by our staff');
  });

  it('sends a number and, where the country’s licence runs out, its last day; an EORI number has none', () => {
    expect(licenceBody(asked, { country: 'KE', number: ' KRA-CA-0042 ', validUntil: '' })).toBeUndefined();
    expect(licenceBody(asked, { country: 'KE', number: 'KRA-CA-0042', validUntil: '2027-06-30' })).toEqual({ country: 'KE', number: 'KRA-CA-0042', validUntil: '2027-06-30' });
    expect(licenceBody(asked, { country: 'NL', number: 'NL123456789', validUntil: '2027-06-30' })).toEqual({ country: 'NL', number: 'NL123456789' });
    expect(licenceBody(asked, { country: 'NL', number: 'NL', validUntil: '' })).toBeUndefined();
    expect(licenceBody(asked, { country: 'BG', number: 'BG123456', validUntil: '' })).toBeUndefined();
  });

  it('says each state in words, and to the agent whether it may be appointed', () => {
    for (const state of ['declared', 'checking', 'checked', 'not_found', 'suspended', 'expired'] as const) {
      expect(t(licenceStateKey({ state }))).not.toMatch(/^business\./);
    }
    const checked = renderToString(<LicenceLines l={view()} />);
    expect(checked).toContain('Checked against the list of Kenya Revenue Authority');
    expect(checked).toContain('KRA-CA-0042');
    expect(checked).toContain('Traders can appoint you to clear in');
    const missing = renderToString(<LicenceLines l={view({ state: 'not_found', mayClear: false, checkedAt: undefined, checks: [{ outcome: 'not_found', at: '2026-12-11T09:00:00Z', source: 'KRA list of 2026-12-11' }] as LicenceView['checks'] })} />);
    expect(missing).toContain('did not find it on the list of Kenya Revenue Authority (KRA list of 2026-12-11)');
    expect(missing).toContain('Traders cannot appoint you to clear in');
    expect(missing).not.toContain('<button');
  });

  it('is recorded under Business details, and checked by staff under Businesses with the four acts', () => {
    const details = readFileSync(new URL('./screens/DetailsScreen.tsx', import.meta.url), 'utf8');
    expect(details).toMatch(/<LicencesPanel client=\{client\} mayAct=\{business\.you\.role !== 'viewer'\} agent=\{business\.activities\.includes\('clearing_agent'\)\} \/>/);
    const panel = readFileSync(new URL('../tower/screens/ClearingLicencesPanel.tsx', import.meta.url), 'utf8');
    expect(panel).toMatch(/client\.api\.clearingLicences\(\)/);
    expect(panel).toMatch(/client\.api\.checkClearingLicence\(entityId, l\.country/);
    expect(panel).toMatch(/client\.api\.suspendClearingLicence\(entityId, l\.country/);
    expect(panel).toMatch(/client\.api\.liftClearingLicence\(entityId, l\.country/);
    const screen = readFileSync(new URL('../tower/screens/BusinessesScreen.tsx', import.meta.url), 'utf8');
    expect(screen).toMatch(/<LicencesWaitingPanel client=/);
    expect(screen).toMatch(/<StaffLicences entityId=\{row\.entityId\} client=\{client\}/);
    for (const key of ['waitingTitle', 'matches', 'notFound', 'suspend', 'lift', 'checkedFound', 'suspendedBy'] as const) {
      expect(t(`tower.licence.${key}` as never)).not.toMatch(/^tower\./);
    }
  });

  it('is said on the public finder and the directory, from the same sentence', () => {
    const finder = readFileSync(new URL('../home/screens/AgentsScreen.tsx', import.meta.url), 'utf8');
    const directory = readFileSync(new URL('../home/screens/DirectoryScreen.tsx', import.meta.url), 'utf8');
    expect(finder).toMatch(/licenceSaid\(l,/);
    expect(finder).toMatch(/\{a\.licence \? <p class="agents__seen">\{licenceWords\(a\.licence\)\}<\/p> : null\}/);
    expect(directory).toMatch(/licenceSaid\(l,/);
    expect(directory).toMatch(/\{e\.licence \? <p class="land__p">\{licenceLine\(e\.licence, t\)\}<\/p> : null\}/);
  });
});
