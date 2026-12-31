import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { intentOf, withoutIntent } from '../launch';
import { checkScan } from '../scan';
import { COMPUTER_APPS, appAtComputer, computerAddress, computerCodeOf, computerLink, computersApi, numberOf } from './computers';

/*
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE (the owner: "a qr link to connect a computer with the mobile … like WhatsApp
 * connect a device"): what the square code carries, how it is read back, and what the phone sends with its yes.
 */
function mockStorage(kept: Record<string, string> = {}): Storage {
  const m = new Map<string, string>(Object.entries(kept));
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  } as Storage;
}
const keep = (kept: Record<string, string>) => {
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage(kept);
};

describe('a computer’s code', () => {
  it('rides in the app’s own address, and is read back from it, from the letters alone, and however it is typed', () => {
    const link = computerLink({ origin: 'https://seebuyget.com', pathname: '/business/' }, 'K7M2P9QX');
    expect(link).toBe('https://seebuyget.com/business/?computer=K7M2P9QX');
    for (const said of [link, 'K7M2P9QX', ' k7m2-p9qx ', 'K7M2 P9QX']) expect([said, computerCodeOf(said)]).toEqual([said, 'K7M2P9QX']);
    // Not one: a letter never used, too short, a television's address, a parcel's code, nothing.
    for (const said of ['K7M2P9QI', 'K7M2P9', 'https://seebuyget.com/tv?screen=K7M2P9QX', 'sbg:parcel:SBG-1', '', null, undefined]) expect([said, computerCodeOf(said)]).toEqual([said, null]);
    // Where the site has each app, as the front page's own list says it: the Send app is not under its inner name.
    const launcher = readFileSync('src/shared/ui/AppLauncher.tsx', 'utf8');
    for (const app of COMPUTER_APPS) {
      const path = new RegExp(`id: '${app}', path: '([a-z]+/)'`).exec(launcher)?.[1];
      expect(path).toBeTruthy();
      expect(appAtComputer('https://seebuyget.com/', app, 'K7M2P9QX')).toBe(`https://seebuyget.com/${path}?computer=K7M2P9QX`);
    }
  });

  it('opens the app on it with the phone’s own camera, and is scanned as nothing else', () => {
    expect(intentOf('https://seebuyget.com/fleet/?computer=k7m2p9qx')).toMatchObject({ computer: 'K7M2P9QX' });
    expect(intentOf('https://seebuyget.com/fleet/?computer=nonsense')).toBeNull();
    // …and off the address once read: a page loaded again asks nothing twice.
    expect(withoutIntent('https://seebuyget.com/fleet/?computer=K7M2P9QX')).not.toContain('computer');
    expect(checkScan('https://seebuyget.com/fleet/?computer=K7M2P9QX', 'computer')).toEqual({ value: 'K7M2P9QX', mismatch: false, scannedKind: 'computer' });
    expect(checkScan('sbg:parcel:SBG-1', 'computer')).toMatchObject({ value: null, mismatch: true });
  });

  it('says the address to type as short as it is', () => {
    expect(computerAddress({ host: 'seebuyget.com', pathname: '/business/' })).toBe('seebuyget.com/business');
    expect(computerAddress({ host: 'www.seebuyget.com', pathname: '/agent/' })).toBe('seebuyget.com/shop');
    expect([computerAddress({ host: 'seebuyget.com', pathname: '/mdp/' }), computerAddress({ host: 'seebuyget.com', pathname: '/vendor/' })]).toEqual(['seebuyget.com/hub', 'seebuyget.com/store']);
  });
});

describe('the yes on the phone', () => {
  const sent: Array<{ path: string; body: Record<string, unknown> }> = [];
  const post = async <T,>(path: string, body: unknown) => {
    sent.push({ path, body: body as Record<string, unknown> });
    return { data: {} as T, error: null } as never;
  };
  beforeEach(() => void sent.splice(0));

  it('sends every key this phone holds, and with the person’s own: the number it is for, the whole of it where an app remembers it', async () => {
    keep({ 'sbg-device:700000002': 'dvc_other', 'sbg-device:612345678': 'dvc_mine', 'glos-send-phone': '+254 700 000 002', 'glos-business-phone': '+31612345678' });
    const api = computersApi(post as never);
    await api.look('K7M2P9QX');
    expect(sent[0]).toEqual({ path: '/v1/sbg/computers/look', body: { code: 'K7M2P9QX', devices: ['dvc_other', 'dvc_mine'] } });
    await api.connect({ code: 'K7M2P9QX', secret: '48261', keep: true, which: 1 });
    expect(sent[1]).toEqual({ path: '/v1/sbg/computers/connect', body: { code: 'K7M2P9QX', secret: '48261', keep: true, devices: ['dvc_other', 'dvc_mine'], who: '+31612345678' } });
  });

  it('…only the end of it where none does, an address as it is, and nothing for a key that is not theirs', async () => {
    keep({ 'sbg-device:612345678': 'dvc_a', 'sbg-device:@amani@office.example': 'dvc_b' });
    const api = computersApi(post as never);
    for (const which of [0, 1, -1]) await api.connect({ code: 'K7M2P9QX', secret: '48261', keep: false, which });
    expect(sent.map((s) => s.body.who)).toEqual(['612345678', 'amani@office.example', undefined]);
  });

  it('sends a shop’s own key for a shop, never a person’s', async () => {
    keep({ 'sbg-device:612345678': 'dvc_a' });
    const api = computersApi(post as never, () => ['dvc_shop']);
    await api.connect({ code: 'K7M2P9QX', secret: 'duka-la-kona', keep: true, which: 0 });
    expect(sent[0].body).toEqual({ code: 'K7M2P9QX', secret: 'duka-la-kona', keep: true, devices: ['dvc_shop'] });
  });

  it('shows on the computer a whole number only: the end of one is no number to sign in with', () => {
    expect([numberOf('+31612345678'), numberOf('612345678'), numberOf('amani@office.example'), numberOf(undefined)]).toEqual(['+31612345678', '', '', '']);
  });
});
