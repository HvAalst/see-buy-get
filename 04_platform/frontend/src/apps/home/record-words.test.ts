import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { ClearanceRecordPanel } from '../tower/screens/ClearanceRecordPanel';
import type { ClearanceRecordView } from '../tower/imports';
import { setLocale, t } from '../../shared/i18n';
import { placeSaid } from '../../shared/documents/documents';

/*
 * 2026-12-12 — AN AGENT'S RECORD, SAID IN THE READER'S LANGUAGE (part 8's weaknesses). The server carries what the record
 * measures and what an empty record means beside the figures, so no screen can show the counts without them; the screens say
 * those words in the reader's language. The English must stay the server's own: a caveat changed on one side only would
 * have the page say something the record no longer does.
 */
const backend = readFileSync(new URL('../../../../backend/src/modules/pudo/agent-record.ts', import.meta.url), 'utf8');

/** A constant written as 'a' + 'b' + … in the server's source, joined. */
function constantOf(name: string): string {
  const start = backend.indexOf(`export const ${name} =`);
  expect(start).toBeGreaterThan(-1);
  const body = backend.slice(start, backend.indexOf(';', start));
  return [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'")).join('');
}

describe('an agent’s record, in the reader’s language', () => {
  it('says in English exactly what the server says it measures, and what an empty record means', () => {
    setLocale('en');
    expect(t('home.profile.clearsMeasured')).toBe(constantOf('AGENT_MEASURED'));
    expect(t('tower.imports.recordMeasured')).toBe(constantOf('AGENT_MEASURED'));
    expect(t('home.profile.recordSays')).toBe(constantOf('RECORD_SAYS'));
  });

  it('shows the words in the reader’s language where the server carries them, never the server’s English as it came', () => {
    const profile = readFileSync(new URL('./screens/ProfileScreen.tsx', import.meta.url), 'utf8');
    expect(profile).not.toMatch(/\{p\.clearsMeasured\}|\{p\.recordSays\}/);
    expect(profile).toMatch(/p\.recordSays \? <p class="card__note">\{t\('home\.profile\.recordSays'\)\}/);
    expect(profile).toMatch(/p\.clears && p\.clearsMeasured \?/);
    expect(profile).toMatch(/\{t\('home\.profile\.clearsMeasured'\)\}/);
    const own = readFileSync(new URL('../tower/screens/ClearanceRecordPanel.tsx', import.meta.url), 'utf8');
    expect(own).not.toMatch(/\{mine\.measured\}/);
    expect(own).toMatch(/mine\.measured \? t\('tower\.imports\.recordMeasured'\)/);
  });

  it('shows a company its own record on the Clearing desk where it has no Imports section, with what the trader ended', () => {
    setLocale('en');
    const record = { appointed: 3, listable: 0, listed: 0, quoted: 1, cleared: 1, inFlight: 1, ended: 1, listedLate: 0, latePapers: 0, thin: true, ratesNeed: 3, ports: [], modes: [], kinds: [{ key: 'road', appointed: 3, listed: 0, cleared: 1 }], holds: { containers: 0, recorded: 0, disputed: 0, kinds: [] } } as unknown as ClearanceRecordView;
    const html = renderToString(h(ClearanceRecordPanel, { mine: { record, measured: 'x' } }));
    expect(html).toContain(t('tower.imports.recordTitle'));
    expect(html).toContain(t('tower.imports.recordEnded', { n: 1 }));
    expect(html).toContain(t('tower.imports.recordMeasured'));
    expect(renderToString(h(ClearanceRecordPanel, { mine: { record: { ...record, appointed: 0 } } }))).toBe('');
    const app = readFileSync(new URL('../business/app.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/recordOf=\{sections\.includes\('imports'\) \? undefined : business\.entityId\}/);
    const desk = readFileSync(new URL('../business/screens/DeskScreen.tsx', import.meta.url), 'utf8');
    expect(desk).toMatch(/\{mine \? <ClearanceRecordPanel mine=\{mine\} \/> : null\}/);
  });

  it('says the appointments a trader ended apart, as the trader’s choice', () => {
    setLocale('en');
    expect(t('home.profile.clearsEnded', { n: 2 })).toContain('2');
    expect(t('home.profile.clearsEnded', { n: 2 })).toContain('not a failure');
  });

  it('names a road border by its two countries, and a port, an airport or a border post as it is', () => {
    expect(placeSaid('KE–UG', 'en')).toBe('Kenya–Uganda');
    expect(placeSaid('KE–UG', 'nl')).toBe('Kenia–Oeganda');
    expect(placeSaid('Moyale', 'en')).toBe('Moyale');
    expect(placeSaid('ADD', 'en')).toBe('ADD');
    expect(placeSaid('Mombasa', 'en')).toBe('Mombasa');
  });
});
