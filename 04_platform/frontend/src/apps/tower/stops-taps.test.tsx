// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { StopsScreen } from './screens/StopsScreen';
import type { StopsView } from './stops';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-27 — WHERE PEOPLE STOP, TAPPED THROUGH (StopsScreen.tsx): off everywhere, it says how to switch it on and claims nothing; on, the most
 * refused act first with its share and the reason people read; opened, the same by device, language, version and town, under ten never a number.
 */
const part = (name: string, asked?: number, refused?: number, from?: string) => ({ name, asked, refused, from });
const on = (): StopsView => ({
  since: '2026-11-28',
  days: 30,
  least: 10,
  countingIn: ['KE'],
  items: [
    {
      country: 'KE', app: 'driver', act: 'POST sbg/parcels/:id/pickup', asked: 200, refused: 30,
      reasons: [{ code: 'RELEASE_CODE_INVALID', times: 24 }, { code: 'RATE_LIMITED' }],
      device: [part('android', 180, 28), part('iphone', 20)],
      lang: [part('sw', 120, 25)],
      version: [part('gi_gfJOA', 90, 12, '2026-12-20')],
      town: [],
    },
    { country: 'KE', app: 'agent', act: 'GET sbg/parcels/:id', read: true, refused: 14, reasons: [{ code: 'NOT_FOUND', times: 14 }], device: [], lang: [], version: [], town: [part('Kisumu', undefined, 14)] },
  ],
});

describe('where people stop, under Money and figures', () => {
  let host: HTMLElement;
  let asked: number[];
  let answer: StopsView;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    const client = { api: { useActs: async (days: number) => (asked.push(days), { data: answer }) } };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mount = async (a: StopsView) => {
    answer = a;
    await act(async () => render(<StopsScreen actions={actions} />, host));
    await settle();
  };

  it('off everywhere: how to switch it on, and never "nothing was refused"', async () => {
    await mount({ ...on(), countingIn: [], items: [] });
    expect(host.querySelector('[data-stops-off]')!.textContent).toContain(t('tower.checklist.item.use_counts'));
    expect(host.textContent).not.toContain(t('tower.stops.none'));
    expect(asked).toEqual([30]);
  });

  it('on: what, where, how often of how many, and why; one opened says it by device, language, version and town', async () => {
    await mount(on());
    expect(host.querySelector('[data-stops-off]')).toBeNull();
    const first = host.querySelector('[data-act="POST sbg/parcels/:id/pickup"]') as HTMLElement;
    expect(first.textContent).toContain(t('tower.stops.act.handOut'));
    expect(first.textContent).toMatch(/30 · 15\s?%/);
    // A look-up has no share: only its refusals are counted.
    expect(host.querySelector('[data-act="GET sbg/parcels/:id"]')!.textContent).not.toContain('%');
    await tap(first.querySelector('button') ?? first);
    await settle();
    const few = t('tower.figures.small', { n: 10 });
    const at = (cut: string) => document.querySelector(`[data-cut="${cut}"]`)!.textContent!;
    expect(document.querySelector('[data-stop-reasons]')!.textContent).toContain(few);
    expect(at('device')).toContain(t('tower.stops.device.android'));
    expect(at('device')).toContain(few);
    expect(at('version')).toContain('gi_gfJOA');
    expect(at('town')).toContain(t('tower.stops.noTown'));
  });
});
