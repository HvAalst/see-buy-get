// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { BegunStore } from '../../shared/begunForms';
import { emptyLine } from '../../shared/packageLines';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { BusinessView } from './api';
import './english';
import { draftOf, draftTouched, forgetPhoneLoads, keptOf, useLoadDraft, type LoadDraftKept } from './loadDraft';
import { startForm, type PostForm } from './postLoad';
import { LoadsScreen } from './screens/LoadsScreen';

/*
 * A LOAD BEGUN AND NOT POSTED. 2026-12-26 — the one form of the Business app that was kept on the phone (it names the goods, their receiver and
 * a phone number) is kept by our server now, for whoever typed it (loadDraft.ts): begun on the phone, posted at the desk, and nothing of
 * it on either.
 */
vi.mock('../../lib/sbg', async (original) => ({
  ...(await original<typeof import('../../lib/sbg')>()),
  publicRequest: vi.fn(async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] }, error: null })),
}));

const NOW = new Date(2026, 10, 3, 10, 0, 0);
const started: PostForm = { ...startForm('KE', NOW), description: 'Coffee', lines: [{ ...emptyLine('bag', '60'), count: '300' }] };
const at = (iso: string, form: unknown) => ({ savedAt: iso, form });

describe('what is kept of a load begun', () => {
  it('what was typed and where, never what our server said: the receiving point is asked again by its code', () => {
    const kept = keptOf({ step: 'goods', form: { ...started, receivingPoint: '7KQ3-PX9M' }, toReceiver: true, typedCode: '7kq3 px9m' });
    expect(kept.form.receivingPoint).toBe('');
    const back = draftOf(at('2026-11-03T07:00:00.000Z', JSON.parse(JSON.stringify(kept))))!;
    expect(back).toMatchObject({ step: 'goods', toReceiver: true, typedCode: '7kq3 px9m', savedAt: Date.parse('2026-11-03T07:00:00.000Z') });
    expect(back.form.description).toBe('Coffee');
    expect(back.form.lines).toEqual(started.lines);
  });

  it('only once something is typed', () => {
    const fresh = startForm('KE', NOW);
    expect(draftTouched({ form: fresh, toReceiver: false, typedCode: '' }, fresh)).toBe(false);
    expect(draftTouched({ form: { ...fresh, description: 'C' }, toReceiver: false, typedCode: '' }, fresh)).toBe(true);
    expect(draftTouched({ form: fresh, toReceiver: true, typedCode: '' }, fresh)).toBe(true);
  });

  it('one kept by an older version opens with what still fits, and nothing that does not', () => {
    const d = draftOf(at('2026-11-03T07:00:00.000Z', { step: 'nowhere', form: { description: 'Tea', weightKg: 900, commitMode: 'auction', receivingPoint: 'X', gone: 'x' } }))!;
    expect(d.step).toBe('route');
    expect(d.form).toMatchObject({ description: 'Tea', weightKg: '', commitMode: 'negotiate', receivingPoint: '' });
    expect(d.form.lines).toEqual([emptyLine()]);
    expect('gone' in d.form).toBe(false);
    for (const nothing of [null, at('2026-11-03T07:00:00.000Z', null), at('2026-11-03T07:00:00.000Z', { step: 'route' }), at('', { form: {} })]) expect(draftOf(nothing)).toBeNull();
  });

  it('what an earlier version left on this phone goes as the app opens, and nothing else does', () => {
    localStorage.setItem('sbg-load-draft:ent_kudu:mem_1', '{}');
    localStorage.setItem('sbg-load-draft:ent_b:mem_9', '{}');
    localStorage.setItem('sbg.lang', 'en');
    forgetPhoneLoads();
    expect(Object.keys(localStorage)).toEqual(['sbg.lang']);
  });
});

/** Our server, as this person's loads see it: one shelf, whatever computer or phone asks. */
interface Shelf {
  begun: { form: unknown; savedAt: string } | null;
  log: string[];
  hold: Promise<void> | null;
  store: BegunStore;
}
function shelf(begun: unknown = null): Shelf {
  const s: Shelf = {
    begun: begun as Shelf['begun'],
    log: [],
    hold: null,
    store: {
      wait: 0,
      saved: async (kind: string) => {
        s.log.push(`read ${kind}`);
        await s.hold;
        return s.begun;
      },
      read: async () => s.begun?.form ?? null,
      keep: (kind: string, form: unknown) => void (s.log.push(`keep ${kind}`), (s.begun = at(new Date().toISOString(), JSON.parse(JSON.stringify(form))))),
      put: () => undefined,
      drop: (kind: string) => void (s.log.push(`drop ${kind}`), (s.begun = null)),
    } as BegunStore,
  };
  return s;
}

describe('begun on one device, carried on at another', () => {
  let host: HTMLElement;
  const business = (role = 'owner') => ({ entityId: 'ent_kudu', name: 'Kudu Traders', country: 'KE', activities: ['shipper'], you: { memberId: 'mem_1', name: 'Amina', role } }) as unknown as BusinessView;
  const nothing = async () => ({ data: { items: [] }, error: null });
  const pause = (ms = 20) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
  const draw = async (server: ReturnType<typeof shelf>, role?: string) => {
    const client = { begun: server.store, shipping: { postedFreight: nothing }, contracts: nothing, clients: nothing, api: { sites: async () => ({ data: { sites: [] }, error: null }) } };
    await act(async () => render(<LoadsScreen business={business(role)} actions={{} as never} client={client as never} />, host));
    await pause();
  };
  const close = () => act(async () => render(null, host));
  const receiver = () => [...host.querySelectorAll('.cfield')].find((x) => x.querySelector('.cfield__label')?.textContent === t('business.loads.f.consigneeName'))!.querySelector('input') as HTMLInputElement;
  const type = (el: HTMLInputElement, value: string) =>
    act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key));

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    host = document.createElement('div');
    document.body.append(host);
    window.scrollTo = vi.fn() as never;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
  });
  afterEach(async () => {
    await close();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('typed here, kept by our server alone, offered there with its answers', async () => {
    const server = shelf();
    await draw(server);
    await tap(button('business.loads.newCta'));
    await pause();
    // Opened and nothing typed: nothing is written, and nothing is taken away.
    expect(server.log).toEqual(['read load']);
    await type(receiver(), 'Tana Mills');
    await pause();
    expect(server.log).toContain('keep load');
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
    await close();

    await draw(server);
    expect(host.textContent).toContain(t('business.post.keptTitle'));
    expect([...host.querySelectorAll('button')].map((b) => b.textContent)).not.toContain(t('business.loads.newCta'));
    await tap(button('business.post.carryOn'));
    await pause();
    expect(receiver().value).toBe('Tana Mills');
  });

  it('left for now with a letter just typed: that letter is kept, and the load is offered again at once', async () => {
    const server = shelf();
    server.store.wait = 60_000;
    await draw(server);
    await tap(button('business.loads.newCta'));
    await pause();
    await type(receiver(), 'Tana Mills');
    expect(server.begun).toBeNull();
    await tap(button('business.post.leave'));
    await pause();
    expect(host.textContent).toContain(t('business.post.keptTitle'));
    // Put away with the app: a phone may close it there without a word.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    delete (document as unknown as { visibilityState?: string }).visibilityState;
    expect((server.begun as unknown as { form: { form: PostForm } }).form.form.consigneeName).toBe('Tana Mills');
  });

  it('started again: gone from our server too, and an empty load opens', async () => {
    const server = shelf(at('2026-12-26T08:00:00.000Z', { step: 'route', form: { ...started, consigneeName: 'Tana Mills' }, toReceiver: false, typedCode: '' }));
    await draw(server);
    expect(host.textContent).toContain('Coffee');
    await tap(button('business.post.startAgain'));
    await pause();
    expect(server.begun).toBeNull();
    expect(server.log).toEqual(['read load', 'drop load']);
    expect(receiver().value).toBe('');
  });

  it('“Post a load” tapped before our server answered waits, and never writes over the one begun', async () => {
    const server = shelf(at('2026-12-26T08:00:00.000Z', { step: 'route', form: started, toReceiver: false, typedCode: '' }));
    let answer: () => void = () => undefined;
    server.hold = new Promise<void>((done) => (answer = done));
    await draw(server);
    await tap(button('business.loads.newCta'));
    await pause();
    expect((button('business.loads.newCta') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => answer());
    await pause();
    expect(host.textContent).toContain(t('business.post.keptTitle'));
    expect(server.log).toEqual(['read load']);
  });

  it('an answer that comes after something was typed never takes its place', async () => {
    const server = shelf(at('2026-12-26T08:00:00.000Z', { step: 'route', form: started, toReceiver: false, typedCode: '' }));
    let answer: () => void = () => undefined;
    server.hold = new Promise<void>((done) => (answer = done));
    let draft!: LoadDraftKept;
    const Holder = () => ((draft = useLoadDraft(server.store, true)), null);
    await act(async () => render(<Holder />, host));
    await act(async () => draft.keep({ step: 'goods', form: { ...started, description: 'Tea' }, toReceiver: false, typedCode: '' }));
    await act(async () => answer());
    await pause();
    expect(draft.kept?.form.description).toBe('Tea');
    expect((await draft.asked())?.form.description).toBe('Tea');
  });

  it('is not asked for somebody who may not post', async () => {
    const server = shelf(at('2026-12-26T08:00:00.000Z', { step: 'route', form: started, toReceiver: false, typedCode: '' }));
    await draw(server, 'viewer');
    expect(server.log).toEqual([]);
    expect(host.textContent).not.toContain(t('business.post.keptTitle'));
  });
});
