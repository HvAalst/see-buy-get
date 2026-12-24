import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { openHoursLine } from './logic';

/*
 * 2026-12-17 — ITS SWITCH AND ITS HOURS DISAGREE (the coordinator): the public pages show a shop open only when both say open, so
 * the shop is told in one line beside its switch on its home screen — never by a notice.
 */
describe('the shop’s open switch against its hours', () => {
  it('says the one that disagrees, and nothing where they agree or the hours cannot say', () => {
    expect(openHoursLine({ openState: 'open', hoursSayOpen: false }, t)).toBe(t('agent.home.openOutsideHours'));
    expect(openHoursLine({ openState: 'closed', hoursSayOpen: true }, t)).toBe(t('agent.home.closedInHours'));
    expect(openHoursLine({ openState: 'open', hoursSayOpen: true }, t)).toBeUndefined();
    expect(openHoursLine({ openState: 'closed', hoursSayOpen: false }, t)).toBeUndefined();
    expect(openHoursLine({ openState: 'open' }, t)).toBeUndefined();
    expect(openHoursLine(null, t)).toBeUndefined();
  });

  it('is said on the home screen beside the switch, as a live line and not a notice', () => {
    const src = readFileSync('src/apps/agent/screens/HomeScreen.tsx', 'utf8');
    const pill = src.indexOf("<Pill tone={open ? 'ok' : 'idle'} dot>");
    const line = src.indexOf('openHoursLine(agent, t) ? (');
    expect(pill).toBeGreaterThan(0);
    expect(line).toBeGreaterThan(pill);
    // 2026-12-24 — the switch has a row of its own with "Stay open longer today" (ShopOpenActions), drawn right under that line.
    const row = src.indexOf('<ShopOpenActions agent={agent}');
    expect(row).toBeGreaterThan(line);
    expect(src.indexOf("t('agent.home.closeForNow')")).toBeGreaterThan(src.indexOf('export function ShopOpenActions'));
  });
});
