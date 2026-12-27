import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { faultCommand, faultName, measureOf, worseName, type ReleaseRow, type WorseRow } from './health';

/** APP HEALTH (health.ts, 2026-12-27): what a release is judged by, and how what went worse is said. */
describe('how our apps do, as the console reads it', () => {
  it('a share only of what is known, "few" where the part is under ten, and errors per opening', () => {
    const r: ReleaseRow = { version: 'v', opened: 200, openedFast: 150, answered: 40, faults: 30, begun: 0 };
    expect(measureOf(r, 'open')).toBe(0.75);
    expect(measureOf(r, 'answer')).toBe('few');
    expect(measureOf(r, 'faults')).toBe(0.15);
    expect(measureOf(r, 'finish')).toBeNull();
    expect(measureOf(undefined, 'open')).toBeNull();
    // A number of one day can be a little behind the other: never over a hundred of a hundred.
    expect(measureOf({ version: 'v', begun: 20, finished: 21 }, 'finish')).toBe(1);
  });

  it('says what went worse by what people came to do, and names the four measures the server has', () => {
    const w = (over: Partial<WorseRow>) => ({ country: 'KE', app: 'agent', what: 'finish', before: 1, now: 0, since: '2026-12-27', ...over }) as WorseRow;
    expect(worseName(w({ path: 'take-in' }), t)).toBe(t('tower.health.worse.finish', { what: t('tower.stops.act.takeIn') }));
    expect(new Set((['faults', 'open', 'answer'] as const).map((what) => worseName(w({ what }), t))).size).toBe(3);
    const types = readFileSync('../backend/src/modules/pudo/use-health.types.ts', 'utf8');
    expect(types).toContain("HEALTH_MEASURES = ['finish', 'faults', 'open', 'answer']");
    // What the screen says about when something is named is what the server does.
    expect(types).toMatch(/HEALTH_LEAST = 50;[\s\S]*HEALTH_POINTS = 0\.1;/);
    expect(types).toMatch(/HEALTH_LATE_DAYS = 2;\s*export const HEALTH_EARLIER_DAYS = 14;/);
    expect(t('tower.health.worseNote')).toContain('at least 50');
  });

  it('gives whoever repairs it the command for the line, as the script reads it', () => {
    expect(faultCommand({ app: 'genesis', at: 'index:1:20345' })).toBe('npm run fault -- send index:1:20345');
    expect(faultCommand({ app: 'driver' })).toBeNull();
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.fault).toBe('node scripts/where-fault.mjs');
    expect(readFileSync('scripts/where-fault.mjs', 'utf8')).toContain("asked === 'send' ? 'genesis'");
    expect(faultName('NotLoaded', t)).not.toBe(faultName('TypeError', t));
  });
});
