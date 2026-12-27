// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import type { HealthView } from './health';
import { HealthScreen } from './screens/HealthScreen';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-27 — APP HEALTH, TAPPED THROUGH (HealthScreen.tsx): what goes less well first, with what it was and since which version; each app's newest
 * version beside the one before; an error opened to where it is. Off everywhere, it says how to switch the counting on and claims nothing.
 */
const cuts = { device: [], lang: [], version: [], town: [] };
const view = (): HealthView => ({
  since: '2026-11-28',
  days: 30,
  least: 10,
  countingIn: ['KE'],
  worse: [
    { country: 'KE', app: 'agent', what: 'finish', path: 'take-in', before: 0.9, now: 0.72, version: 'NEW', from: '2026-12-26T06:00:00Z', since: '2026-12-27' },
    { country: 'KE', app: 'agent', what: 'answer', before: 0.95, now: 0.5, since: '2026-12-27' },
  ],
  items: [
    { country: 'KE', app: 'agent', releases: [{ version: 'NEW', from: '2026-12-26T06:00:00Z', opened: 200, openedFast: 150, answered: 900, answeredFast: 450, faults: 30, begun: 100, finished: 72 }, { version: 'OLD', from: '2026-12-10T06:00:00Z', opened: 400, openedFast: 380, begun: 300, finished: 270 }] },
    { country: 'KE', app: 'driver', releases: [{ version: 'ONE' }] },
  ],
  faults: [
    { country: 'KE', app: 'agent', name: 'TypeError', at: 'agent:1:20345', times: 28, ...cuts, device: [{ name: 'android', refused: 28 }] },
    { country: 'KE', app: 'driver', name: 'NotLoaded', ...cuts },
  ],
});

describe('app health, under Money and figures', () => {
  let host: HTMLElement;
  let go: ReturnType<typeof vi.fn>;
  let actions: TowerActions;
  let answer: HealthView;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    go = vi.fn();
    const client = { api: { useHealth: async () => ({ data: answer }) } };
    actions = { client: () => client, go } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mount = async (a: HealthView) => {
    answer = a;
    await act(async () => render(<HealthScreen actions={actions} />, host));
    await settle();
  };
  const at = (sel: string) => document.querySelector(sel) as HTMLElement;

  it('off everywhere: how to switch it on, and never "nothing goes less well"', async () => {
    await mount({ ...view(), countingIn: [], worse: [], items: [], faults: [] });
    expect(at('[data-stops-off]').textContent).toContain(t('tower.checklist.item.use_counts'));
    expect(host.textContent).not.toContain(t('tower.health.worseNone'));
  });

  it('nothing worse: said so, in words', async () => {
    await mount({ ...view(), worse: [] });
    expect(at('[data-worse-panel]').textContent).toContain(t('tower.health.worseNone'));
  });

  it('what goes less well, how it was, and with which version; opened, the last versions and the way to where people stop', async () => {
    await mount(view());
    const row = at('[data-what="agent|finish|take-in"]');
    expect(row.textContent).toContain(t('tower.health.worse.finish', { what: t('tower.stops.act.takeIn') }));
    expect(row.textContent).toMatch(/72\s?%/);
    expect(row.textContent).toMatch(/before: 90\s?%/);
    expect(row.textContent).toContain('The version first used');
    expect(at('[data-what="agent|answer|"]').textContent).toContain(t('tower.health.withNone'));
    await tap(row.querySelector('button') ?? row);
    await settle();
    expect(at('[data-release="NEW"]').textContent).toMatch(/200.*75\s?%.*50\s?%.*15.*72\s?%/);
    expect(at('[data-release="OLD"]').textContent).toMatch(/400.*95\s?%/);
    await tap([...at('[data-releases]').querySelectorAll('button')].find((b) => b.textContent!.includes(t('tower.nav.stops')))!);
    expect(go).toHaveBeenCalledWith('stops');
  });

  it('each app’s newest version beside the one before it, and nothing where nothing is known', async () => {
    await mount(view());
    const agent = at('[data-app="KE|agent"]').textContent!;
    expect(agent).toMatch(/75\s?%\s*before: 95\s?%/);
    // Of four hundred openings of the old one, fewer than ten errors.
    expect(agent).toContain(t('tower.health.before', { n: t('tower.figures.small', { n: 10 }) }));
    expect(at('[data-app="KE|driver"]').textContent).not.toMatch(/%|before/);
  });

  it('an error by its kind and place; opened, how to find the line, and on which devices', async () => {
    await mount(view());
    const row = at('[data-fault="TypeError agent:1:20345"]');
    expect(row.textContent).toContain('28');
    await tap(row.querySelector('button') ?? row);
    await settle();
    expect(at('[data-fault-place]').textContent).toContain('npm run fault -- agent agent:1:20345');
    expect(at('[data-cut="device"]').textContent).toContain(t('tower.stops.device.android'));
    const other = at('[data-fault="NotLoaded"]');
    expect(other.textContent).toContain(t('tower.figures.small', { n: 10 }));
    await tap(other.querySelector('button') ?? other);
    await settle();
    expect(at('[data-fault-place]').textContent).toContain(t('tower.health.whereNotLoaded'));
  });
});
