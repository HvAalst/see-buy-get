// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'preact/hooks';
import { later, runHook, settle } from './hookHarness';
import { FORM_KEPT_MS, FORM_MOST, fitForm, forgetForms, formsHere, useKeptForm, type FormStore } from './keptForm';

/*
 * 2026-12-26 — A FORM HALF FILLED IN IS NOT LOST (keptForm.ts): where it is kept, for how long, for whom, what an older version of it
 * gives back, and the form itself as somebody fills it in, loses the page, and finds it again.
 */

const HOUR = 60 * 60 * 1000;
const onPhone = (coarse: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q.includes('coarse') }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  onPhone(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('where it is kept', () => {
  it('on a phone past the page; on a computer, which may be shared, in that tab only', () => {
    formsHere('send', 'njeri')!.keep('load', { what: 'maize' });
    expect([localStorage.length, sessionStorage.length]).toEqual([1, 0]);
    onPhone(false);
    formsHere('send', 'njeri')!.keep('load', { what: 'maize' });
    expect([localStorage.length, sessionStorage.length]).toEqual([1, 1]);
  });

  it('for that person, that app and that form only; for nobody, nothing', () => {
    formsHere('send', 'njeri')!.keep('load', { what: 'maize' });
    expect(formsHere('send', 'njeri')!.read('load')).toEqual({ what: 'maize' });
    expect(formsHere('send', 'amina')!.read('load')).toBeNull();
    expect(formsHere('send', 'njeri')!.read('parcel')).toBeNull();
    expect(formsHere('driver', 'njeri')!.read('load')).toBeNull();
    expect(formsHere('send', undefined)).toBeNull();
  });

  it('a day and no longer, or as long as the app says — and what ran out is gone without being asked for', () => {
    let now = 1_000_000;
    const at = () => now;
    formsHere('send', 'njeri', FORM_KEPT_MS, at)!.keep('load', { what: 'maize' });
    now += 24 * HOUR;
    expect(formsHere('send', 'njeri', FORM_KEPT_MS, at)!.read('load')).toEqual({ what: 'maize' });
    now += 1;
    formsHere('send', 'amina', FORM_KEPT_MS, at); // somebody else opens the app: the old one goes all the same
    expect(localStorage.length).toBe(0);

    const counter = formsHere('agent', 'kona', HOUR, at)!;
    counter.keep('take-in', { kg: '3' });
    now += HOUR + 1;
    expect(counter.read('take-in')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('at sign-out every form of that app goes, and only that app’s', () => {
    formsHere('send', 'njeri')!.keep('load', { what: 'maize' });
    formsHere('fleet', 'tumaini')!.keep('run', { km: '40' });
    localStorage.setItem('something-else', '1');
    forgetForms('send');
    expect(formsHere('send', 'njeri')!.read('load')).toBeNull();
    expect(formsHere('fleet', 'tumaini')!.read('run')).toEqual({ km: '40' });
    expect(localStorage.getItem('something-else')).toBe('1');
  });

  it('a phone that blocks its storage, or holds something unreadable, is quietly without', () => {
    localStorage.setItem('sbg-form:send:njeri:load', '{not json');
    expect(formsHere('send', 'njeri')!.read('load')).toBeNull();
    vi.stubGlobal('localStorage', undefined);
    const store = formsHere('send', 'njeri')!;
    expect(() => store.keep('load', { a: 1 })).not.toThrow();
    expect(store.read('load')).toBeNull();
  });
});

describe('what an older version kept, as the form asks it now', () => {
  it('only the answers it has, each of the kind it is, row by row', () => {
    const blank = { what: '', kg: '', ok: false, lines: [{ kind: 'piece', count: '' }], pin: null as null | { lat: number }, looks: {} as Record<string, string>, ticks: [] as string[] };
    expect(fitForm(blank, { what: 'maize', kg: 12, ok: true, gone: 'x', lines: [{ kind: 'pallet' }, { count: '4', old: 1 }], pin: { lat: 1 }, looks: { doors: 'p1' }, ticks: ['a'] })).toEqual({
      what: 'maize',
      kg: '',
      ok: true,
      lines: [
        { kind: 'pallet', count: '' },
        { kind: 'piece', count: '4' },
      ],
      pin: { lat: 1 },
      looks: { doors: 'p1' },
      ticks: ['a'],
    });
    expect(fitForm(blank, 'nonsense')).toEqual(blank);
    expect(fitForm(blank, null)).toEqual(blank);
  });
});

interface Form {
  what: string;
  kg: string;
  secret: string;
}
const BLANK: Form = { what: '', kg: '', secret: '' };
const open = (store: FormStore | null, over: { kind?: () => string; live?: () => boolean } = {}) =>
  runHook(() => {
    const [form, setForm] = useState<Form>(BLANK);
    const kept = useKeptForm({ store, kind: over.kind?.() ?? 'load', form, blank: BLANK, put: setForm, live: over.live?.() ?? true, leave: ['secret'] });
    const [, again] = useState(0);
    return { form, kept, set: (p: Partial<Form>) => setForm((f) => ({ ...f, ...p })), redraw: () => again((n) => n + 1) };
  });
const pause = (ms = 350) => new Promise((done) => setTimeout(done, ms));

describe('the form, filled in and lost', () => {
  it('comes back by itself after the page is closed, and says so; without what it leaves out', async () => {
    const before = await open(formsHere('send', 'njeri'));
    expect(before.current.kept.back).toBe(false);
    await before.act((f) => f.set({ what: 'maize', kg: '40', secret: '12345678' }));
    await pause();
    await before.stop();
    expect(localStorage.getItem('sbg-form:send:njeri:load')).not.toContain('12345678');
    const after = await open(formsHere('send', 'njeri'));
    expect(after.current.form).toEqual({ what: 'maize', kg: '40', secret: '' });
    expect(after.current.kept.back).toBe(true);
    await after.stop();
  });

  it('the last letters are written the moment the app goes to the background', async () => {
    const before = await open(formsHere('send', 'njeri'));
    await before.act((f) => f.set({ what: 'mai' }));
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    hidden.mockRestore();
    await before.stop();
    expect(formsHere('send', 'njeri')!.read('load')).toMatchObject({ what: 'mai' });
  });

  it('a form nobody touched is not kept, one emptied is forgotten, and one that was sent is gone', async () => {
    const page = await open(formsHere('send', 'njeri'));
    await pause();
    expect(localStorage.length).toBe(0);
    await page.act((f) => f.set({ what: 'maize' }));
    await pause();
    expect(localStorage.length).toBe(1);
    await page.act((f) => f.set({ what: '' }));
    expect(localStorage.length).toBe(0);
    await page.act((f) => f.set({ what: 'beans' }));
    await pause();
    await page.act((f) => f.kept.done());
    await page.act((f) => f.redraw());
    await pause();
    expect(localStorage.length).toBe(0);
    await page.stop();
  });

  it('one that was sent is not kept again while it is still on the screen, also when it is read anew', async () => {
    let on = true;
    const page = await open(formsHere('send', 'njeri'), { live: () => on });
    await page.act((f) => f.set({ what: 'beans' }));
    await pause();
    await page.act((f) => f.kept.done());
    on = false;
    await page.act((f) => f.redraw());
    on = true;
    await page.act((f) => f.redraw());
    await pause();
    expect(page.current.form.what).toBe('beans');
    expect(localStorage.length).toBe(0);
    await page.stop();
  });

  it('emptied because its person is signed out for a moment: what was kept waits for them', async () => {
    let on = true;
    const page = await open(formsHere('send', 'njeri'), { live: () => on });
    await page.act((f) => f.set({ what: 'maize' }));
    await pause();
    on = false;
    await page.act((f) => f.set({ what: '' }));
    expect(localStorage.length).toBe(1);
    on = true;
    await page.act((f) => f.redraw());
    expect(page.current.form.what).toBe('maize');
    await page.stop();
  });

  it('what was typed while the kept one was still on its way stays: the kept one never writes over it', async () => {
    const reads = later<unknown>();
    const kept: unknown[] = [];
    const slow: FormStore = { wait: 0, read: () => reads.promise, keep: (_, f) => void kept.push(f), drop: () => undefined };
    const page = await open(slow);
    await page.act((f) => f.set({ what: 'beans' }));
    await pause(20);
    expect(kept).toEqual([]); // nothing written over what is not read yet
    reads.resolve({ what: 'maize' });
    await settle();
    await pause(20);
    expect(page.current.form.what).toBe('beans');
    expect(page.current.kept.back).toBe(false);
    expect(kept).toEqual([{ what: 'beans', kg: '', secret: '' }]);
    await page.stop();
  });

  it('closed and opened again without leaving the page: read again, not wiped by the empty form in between', async () => {
    let on = true;
    const page = await open(formsHere('driver', 'amos'), { live: () => on, kind: () => (on ? 'pickup:F1' : '') });
    await page.act((f) => f.set({ what: 'ticked' }));
    await pause();
    on = false;
    await page.act((f) => f.set({ what: '' }));
    expect(localStorage.length).toBe(1);
    on = true;
    await page.act((f) => f.redraw());
    expect(page.current.form.what).toBe('ticked');
    expect(page.current.kept.back).toBe(true);
    await page.stop();
  });

  it('something far larger than a form is not kept: a file does not belong in it', async () => {
    const page = await open(formsHere('send', 'njeri'));
    await page.act((f) => f.set({ what: 'x'.repeat(FORM_MOST + 1) }));
    await pause();
    expect(localStorage.length).toBe(0);
    await page.stop();
  });
});
