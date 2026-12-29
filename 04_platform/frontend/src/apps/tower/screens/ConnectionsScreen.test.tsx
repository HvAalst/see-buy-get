/** @vitest-environment happy-dom */
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connections } from '../connections';
import { ConnectionsScreen } from './ConnectionsScreen';

const at = '2026-12-29T01:30:00Z';
const VIEW: Connections = {
  copy: { state: 'on', missing: [], host: 'copies.fra1.digitaloceanspaces.com', keepDays: 30, busy: false, late: true, last: { at, records: 1204, files: 88, newFiles: 3, bytes: 2_400_000, ms: 900 }, missed: { at, why: 'unreachable' }, next: at },
  router: { configured: false, profile: 'driving', maxPoints: 100 },
  adviser: { configured: false, model: 'm' },
  mail: { sends: false, tokenSet: false, from: 'x@y.example', fromIsPlaceholder: true, written: 0, failed: 0, reserved: 0, bounced: 0, bounces: { listening: false, stopped: 0, received: 0, refused: 0, unsigned: 0 }, waiting: 0, sentLater: 0, gaveUp: 0 },
  push: { sends: true, keys: 'own', devices: 0, people: 0, handed: 0, failed: 0 },
  sms: { sends: false, accountSet: false, standIn: false, countries: [], written: 0, failed: 0, fenced: 0 },
  sandbox: false,
  since: at,
};

describe('Connections: the nightly copy', () => {
  let box: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    box = document.createElement('div');
    document.body.append(box);
  });
  afterEach(() => {
    act(() => render(null, box));
    box.remove();
    vi.useRealTimers();
  });
  const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));

  it('stands first, says what is wrong, and one tap makes a copy: the page reads on until it is there', async () => {
    let now = VIEW;
    const api = {
      connections: vi.fn(async () => ({ data: now })),
      copyRecordsNow: vi.fn(async () => ({ data: { ...VIEW.copy, busy: true } })),
      countryMail: async () => ({}),
    };
    act(() => render(<ConnectionsScreen state={{} as never} actions={{ client: () => ({ api }), go: () => undefined } as never} />, box));
    await settle();
    const panel = box.querySelector('.cons__panel')!;
    expect(panel.querySelector('.cons__panelt')!.textContent).toBe('The nightly copy');
    expect(panel.textContent).toContain('Last night is missing');
    expect(panel.textContent).toContain('1204 records, 88 photos and papers');
    expect(panel.textContent).toContain('2.4 MB, with 3 new photos and papers');
    const button = panel.querySelector('button')!;
    now = { ...VIEW, copy: { ...VIEW.copy, busy: true } };
    act(() => button.click());
    await settle();
    expect(api.copyRecordsNow).toHaveBeenCalledTimes(1);
    expect(panel.textContent).toContain('Being made now');
    expect(button.disabled).toBe(true);
    now = { ...VIEW, copy: { ...VIEW.copy, late: false, missed: undefined, test: { at, ok: true } } };
    await act(async () => void (await vi.advanceTimersByTimeAsync(4_100)));
    expect(panel.textContent).toContain('Saved, and tested');
    expect(button.disabled).toBe(false);
    const asked = api.connections.mock.calls.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)));
    expect(api.connections.mock.calls.length).toBe(asked);
  });

  it('has no button where there is nowhere to copy to, and says where to set it', async () => {
    const api = { connections: async () => ({ data: { ...VIEW, copy: { state: 'off', missing: ['BACKUP_URL'], keepDays: 30, busy: false, late: false } } }), countryMail: async () => ({}) };
    act(() => render(<ConnectionsScreen state={{} as never} actions={{ client: () => ({ api }), go: () => undefined } as never} />, box));
    await settle();
    const panel = box.querySelector('.cons__panel')!;
    expect(panel.querySelector('button')).toBeNull();
    expect(panel.textContent).toContain('BACKUP_LOCK');
  });
});
