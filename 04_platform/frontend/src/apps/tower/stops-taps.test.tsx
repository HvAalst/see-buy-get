// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { StopsScreen } from './screens/StopsScreen';
import type { PathsView, StopsView } from './stops';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-27 — WHERE PEOPLE STOP, TAPPED THROUGH (StopsScreen.tsx): off everywhere, it says how to switch it on and claims nothing; on, the most
 * refused act first with its share and the reason people read; opened, the same by device, language, version and town, under ten never a number.
 * Above it how far people get: finished of begun, where most stop, and opened step by step, then who stopped at the one step picked.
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

const none = { device: [], lang: [], version: [], town: [] };
const paths = (): PathsView => ({
  since: '2026-11-28',
  days: 30,
  least: 10,
  countingIn: ['KE'],
  items: [
    {
      country: 'KE', app: 'agent', path: 'take-in', begun: 400, finished: 300, took: 4, ...none, device: [part('android', 380, 90)],
      steps: [
        { step: 'size', reached: 400, left: 20, took: 2, problems: [], ...none },
        { step: 'photo', reached: 380, left: 60, took: 3, problems: [{ code: 'CAMERA_DENIED', times: 31 }], ...none, device: [part('android', 360, 58), part('iphone', 20)] },
        { step: 'pay', reached: 310, problems: [], ...none },
      ],
    },
    { country: 'KE', app: 'driver', path: 'sign-in', begun: 30, ...none, steps: [{ step: 'ask', reached: 30, problems: [], ...none }] },
  ],
});

describe('where people stop, under Money and figures', () => {
  let host: HTMLElement;
  let asked: number[];
  let answer: StopsView;
  let far: PathsView;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    const client = { api: { useActs: async (days: number) => (asked.push(days), { data: answer }), usePaths: async () => ({ data: far }) } };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mount = async (a: StopsView, p: PathsView = { ...paths(), items: [] }) => {
    answer = a;
    far = p;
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

  it('how far people get: finished of begun and where most stop; opened, each step, and who stopped at the one picked', async () => {
    await mount(on(), paths());
    const row = host.querySelector('[data-path="agent|take-in"]') as HTMLElement;
    expect(row.textContent).toContain(t('tower.stops.act.takeIn'));
    expect(row.textContent).toMatch(/300 · 75\s?%/);
    expect(row.textContent).toContain(t('tower.stops.ofBegun', { n: '400' }));
    expect(row.textContent).toContain(t('tower.stops.step.photo'));
    // Begun by thirty, finished by fewer than ten: said so, with no share and no step to blame.
    const few = t('tower.figures.small', { n: 10 });
    expect(host.querySelector('[data-path="driver|sign-in"]')!.textContent).toContain(few);
    await tap(row.querySelector('button') ?? row);
    await settle();
    const step = (s: string) => document.querySelector(`[data-step="${s}"]`)!.textContent!;
    expect(step('photo')).toMatch(/60 · 16\s?%/);
    expect(step('photo')).toContain(t('tower.stops.took.3'));
    expect(step('photo')).toContain(t('tower.stops.code.CAMERA_DENIED'));
    expect(step('pay')).toContain(few);
    const device = () => document.querySelector('[data-cut="device"]')!.textContent!;
    expect(device()).toMatch(/90 · 24\s?%/);
    expect(document.querySelector('[data-pick-step]')!.textContent).not.toContain(t('tower.stops.wrongTitle'));
    await tap(document.querySelector('[data-pick-step] button')!);
    await settle();
    await tap([...document.querySelectorAll('[role="dialog"] button')].reverse().find((b) => b.textContent!.includes(t('tower.stops.step.photo')))!);
    await settle();
    expect(document.querySelector('[data-pick-step]')!.textContent).toContain(t('tower.stops.code.CAMERA_DENIED'));
    expect(device()).toMatch(/58 · 16\s?%/);
    expect(device()).toContain(few);
  });
});
