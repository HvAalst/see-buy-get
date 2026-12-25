import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { licenceSaid, type LicenceShown } from '../../shared/licence';
import { licenceLine } from '../tower/directoryChoice';
import type { LicenceAsked, LicenceView } from './clearing';
import { LicenceLines, licenceBody, licenceStateKey } from './screens/LicenceParts';
import { FileClearingLines, LicenceWaivedLine, type LicenceWaived } from './screens/MandateParts';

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
    // 2026-12-12 (part 6's W1) — and the day the company agreed to the code, linked to the code in the reader's language.
    expect(finder).toMatch(/\{a\.conductAgreed \? \(\s*<p class="agents__seen">\s*<a href=\{keepLanguage\(CONDUCT_PATH\)\}>\{t\('home\.agents\.conduct'/);
    expect(directory).toMatch(/\{e\.conductAgreed \? \(\s*<p class="land__p">\s*<a class="land__link" href=\{keepLanguage\(CONDUCT_PATH\)\}>\s*\{t\('directory\.conduct'/);
  });

  it('warns before its last day, and shows a renewal beside the one that keeps running until the renewal is checked', () => {
    const soon = renderToString(<LicenceLines l={view({ daysLeft: 12 })} />);
    expect(soon).toContain('Runs out soon');
    expect(soon).toContain('record the renewed one before then');
    expect(renderToString(<LicenceLines l={view()} />)).not.toContain('Runs out soon');
    const renewal = { number: 'KRA-CA-0099', validUntil: '2028-06-30', state: 'checking', checks: [{ outcome: 'matches', at: '2026-12-11T10:00:00Z', source: 'https://www.kra.go.ke/' }], declaredAt: '2026-12-11T09:45:00Z' } as NonNullable<LicenceView['renewal']>;
    const renewing = renderToString(<LicenceLines l={view({ renewal })} />);
    expect(renewing).toContain('KRA-CA-0042');
    expect(renewing).toContain('Renewal recorded');
    expect(renewing).toContain('KRA-CA-0099');
    expect(renewing).toContain('Traders can appoint you to clear in');
    const missed = renderToString(<LicenceLines l={view({ renewal: { ...renewal, state: 'not_found' } })} />);
    expect(missed).toContain('was not found on the authority’s list');
    expect(missed).toContain('This one runs until its last day');
  });

  it('marks a file appointed under “warn only”, on an import, an export and a road route’s clearer', () => {
    const waived = { country: 'ET', authority: 'Ethiopian Customs Commission', state: 'none', at: '2026-12-11T09:00:00Z' } as LicenceWaived;
    const line = renderToString(<LicenceWaivedLine waived={waived} />);
    expect(line).toContain('Licence not checked');
    expect(line).toContain('Ethiopian Customs Commission');
    expect(line).toContain('warn only');
    expect(renderToString(<FileClearingLines />)).toBe('');
    expect(renderToString(<FileClearingLines waived={waived} />)).toContain('Licence not checked');
    const imports = readFileSync(new URL('../tower/screens/ImportsScreen.tsx', import.meta.url), 'utf8');
    const exportsScreen = readFileSync(new URL('./screens/ExportPanel.tsx', import.meta.url), 'utf8');
    const abroad = readFileSync(new URL('../tower/screens/AbroadScreen.tsx', import.meta.url), 'utf8');
    expect(imports).toMatch(/<FileClearingLines mandate=\{detail\.mandate\} waived=\{detail\.agentLicenceWaived\} \/>/);
    expect(exportsScreen).toMatch(/<FileClearingLines mandate=\{d\.mandate\} waived=\{d\.agent\.licenceWaived\} \/>/);
    expect(abroad).toMatch(/a\.clearer\?\.licenceWaived \? <LicenceWaivedLine waived=\{a\.clearer\.licenceWaived\} \/>/);
  });

  it('opens the panel itself from the bell and from the desk, not the top of Business details', () => {
    const app = readFileSync(new URL('./app.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/other: \(key\) => \(key === 'licences' \|\| key === 'authorisations' \? openPanel\(key\) : key === 'exports'/);
    expect(app).toMatch(/r\.kind === 'mandate' \? openPanel\('authorisations'\)/);
    expect(app).toMatch(/<DetailsScreen [^>]*focus=\{panel\} onFocused=\{\(\) => setPanel\(null\)\} \/>/);
    const details = readFileSync(new URL('./screens/DetailsScreen.tsx', import.meta.url), 'utf8');
    expect(details).toMatch(/document\.getElementById\(focus\.id\)/);
    expect(details).toMatch(/scrollIntoView\(/);
    // Staff check a renewal by its own number, and the check buttons stand for it.
    const console_ = readFileSync(new URL('../tower/screens/ClearingLicencesPanel.tsx', import.meta.url), 'utf8');
    expect(console_).toContain('r.renewal && r.waiting ? r.renewal.number : r.number');
    expect(console_).toMatch(/\{l\.waiting \? \(/);
    const licences = readFileSync(new URL('../../../../backend/src/modules/pudo/clearing-licence.service.ts', import.meta.url), 'utf8');
    const mandates = readFileSync(new URL('../../../../backend/src/modules/pudo/clearing-mandate.service.ts', import.meta.url), 'utf8');
    expect(licences).toContain("'/?go=licences'");
    expect(licences).not.toContain("'/?go=details'");
    expect(mandates).toContain("'/?go=authorisations'");
    expect(mandates).not.toContain("'/?go=details'");
  });
});
