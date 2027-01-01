// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { StoppedScreen } from './screens/StoppedScreen';
import { stamp, stampDayUtc } from './stamp';
import { keepStop, openStop, readStop, takeStopAsk, type StopFound, type StopRow, type StopSubject } from './stopSteps';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — STOPPING A SHOP, A HUB, A DRIVER OR A FLEET, TAPPED THROUGH (StopSteps.tsx, StoppedScreen.tsx; the owner: "then continue with
 * stopping a shop, hub or driver"). A small server that keeps who is stopped, and two of us: what one decides is what the other reads. Held here:
 * what is sent, that nothing is sent while something is open, that typed words outlive a refusal, and that whoever stopped somebody is not
 * offered to keep the stop.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const AT = '2027-01-01T08:00:00.000Z';
const BY = '2027-01-08T08:00:00.000Z';
const REASON = 'A bag left with 12 parcels on 30 December and came in with 9.';
const row = (over: Partial<StopRow> = {}): StopRow => ({ stopId: 's1', who: 'shop~did:njeri', callWho: 'own', callHeld: true, kind: 'shop', name: 'Duka la Njeri', country: 'KE', at: AT, reason: REASON, by: AMINA, cause: 'goods', source: 'seen', sourceWords: 'At the counter', heard: 'spoke', heardWords: 'They will look', lookAgainBy: BY, due: false, kept: [], yours: false, aboard: [], ...over });
const subject = (over: Partial<StopSubject> = {}): StopSubject => ({ who: 'shop~did:njeri', kind: 'shop', name: 'Duka la Njeri', line: 'Ruiru', country: 'KE', stopped: false, callWho: 'own', callHeld: true, before: [], cases: [], shop: { shelf: 4, coming: 1, booked: 0 }, ...over });
const AMOS = subject({ who: 'driver~did:amos', kind: 'driver', name: 'Amos Kiprotich', line: 'DRV-1', shop: undefined, callWho: 'office', driver: { onShift: true, plate: 'KDA 001A', fleet: 'Kilima', aboard: [{ what: 'bag', code: 'HB-1042', parcels: 9, to: 'Ruiru hub' }], toFetch: 1, officeLoads: 2 } });

describe('stopping somebody, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let rows: StopRow[] | null;
  let subjects: StopSubject[];
  let found: StopFound[];
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let go: ReturnType<typeof vi.fn>;
  let onHub: ReturnType<typeof vi.fn>;
  let actions: TowerActions;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    rows = [];
    subjects = [subject(), AMOS];
    found = [];
    calls = [];
    refuse = null;
    go = vi.fn();
    onHub = vi.fn();
    takeStopAsk();
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 409, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])), error: null };
    };
    const change = (who: string, over: (r: StopRow) => Partial<StopRow>) => {
      const was = rows!.find((r) => r.who === who && !r.ended)!;
      const next = { ...was, ...over(was) };
      rows = rows!.map((r) => (r === was ? next : r));
      return next;
    };
    const api = {
      findToStop: said('find', () => ({ items: found })),
      whoToStop: async (who: string) => ({ data: subjects.find((s) => s.who === who), error: null }),
      stopPhotoBlob: async (who: string, id: string, variant?: string) => {
        calls.push(['photo', who, id, variant]);
        return { data: new Blob(['x'], { type: 'image/jpeg' }), error: null };
      },
      reachToStop: said('reach', () => ({ who: 'own', held: true, phone: '+254712345678' })),
      stopThem: said('stop', (who: string, b: { reason: string; by?: string; when?: string }) => {
        const s = subjects.find((x) => x.who === who)!;
        const made = row({ stopId: `s${rows!.length + 1}`, who, kind: s.kind, name: s.name, reason: b.reason, by: b.by, yours: true, aboard: s.driver?.aboard ?? [], ...(b.when === 'empty' ? { bringsFirst: true } : {}), done: { released: 1 } });
        rows = [made, ...rows!];
        return made;
      }),
      letThemWork: said('lift', (who: string, b: { reason: string; by?: string }) => change(who, () => ({ ended: { at: BY, why: 'lifted', reason: b.reason, by: b.by } }))),
      keepStopped: said('keep', (who: string, b: { reason: string; by?: string }) => change(who, (r) => ({ answer: undefined, due: false, kept: [...r.kept, { reason: b.reason, by: b.by ?? '', at: BY, ...(r.answer ? { answered: { words: r.answer.words, at: r.answer.at } } : {}) }] }))),
      letThemBring: said('bring', (who: string) => change(who, () => ({ bringsFirst: true }))),
    };
    const client = { api };
    actions = { client: () => client, go, refresh: vi.fn(async () => void (await draw())) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    for (const s of subjects) for (const who of [AMINA, BRIAN]) keepStop(who, s.who, null);
  });
  const draw = () => act(async () => render(<StoppedScreen state={{ stopped: rows, catalogue: null, who: { name: me, mode: 'operator', roles: ['vetting'] } } as unknown as TowerState} actions={actions} onHub={onHub} />, host));
  const text = () => host.textContent ?? '';
  const all = () => document.body.textContent ?? '';
  const button = (key: Parameters<typeof t>[0], vars?: Record<string, string | number>) => withText(document.body, 'button', t(key, vars)) as HTMLButtonElement | undefined;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const press = async (b: Element | null | undefined) => {
    await tap(b as HTMLElement);
    await settle();
  };
  const choose = (key: Parameters<typeof t>[0]) => press([...host.querySelectorAll('[role="radio"]')].find((r) => (r.textContent ?? '').includes(t(key))));
  const type = async (css: string, value: string) => {
    const el = document.querySelector(css) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) throw new Error(`no ${css}`);
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const next = () => press(button('common.next'));
  /** What it is about, where we know it from, and that they were heard: as far as what stands there. */
  const toThere = async () => {
    await choose('tower.st.cause.goods');
    await choose('tower.st.source.seen');
    await type('#st-source-words', 'At the counter');
    await next();
    await choose('tower.st.heard.spoke');
    await type('#st-heard-words', 'They will look');
    await next();
  };

  it('from a shop’s row: opens at what it is about, sends what was filled in, and goes back to the page it came from', async () => {
    openStop({ steps: { who: 'shop~did:njeri' }, back: 'network' });
    await draw();
    await settle();
    expect(text()).toContain(t('tower.st.titleOf', { name: 'Duka la Njeri' }));
    // Often another way is right: said first.
    expect(host.querySelectorAll('[data-way]')).toHaveLength(2);
    expect(button('common.next')?.disabled).toBe(true);
    expect(text()).toContain(t('tower.st.wants.cause'));
    await toThere();
    expect(text()).toContain(t('tower.st.t.shelf.is', { n: 4 }));
    expect(text()).toContain(t('tower.st.t.none'));
    await next();
    // Too little to answer: nothing to press yet.
    await type('#st-reason', 'Not good');
    expect(button('tower.st.do.shop')).toBeUndefined();
    await type('#st-reason', `  ${REASON} `);
    await press(host.querySelector('[data-days="3"]'));
    await press(button('tower.st.do.shop'));
    expect(calls.find(([name]) => name === 'stop')).toEqual(['stop', 'shop~did:njeri', { cause: 'goods', source: 'seen', sourceWords: 'At the counter', heard: 'spoke', heardWords: 'They will look', reason: REASON, lookInDays: 3, by: AMINA }]);
    expect(text()).toContain(t('tower.st.stoppedDone', { name: 'Duka la Njeri' }));
    expect(text()).toContain(t('tower.st.after.lede', { day: stampDayUtc(BY) }));
    expect(text()).toContain(t('tower.st.did.released', { n: 1 }));
    expect(readStop(AMINA, 'shop~did:njeri')).toBeNull();
    await press(button('common.done'));
    expect(go).toHaveBeenLastCalledWith('network');
  });

  it('a name of ours in the words: pointed out, and not sent until it is left out or looked at; a refusal keeps every word', async () => {
    openStop({ steps: { who: 'shop~did:njeri' } });
    await draw();
    await settle();
    await toThere();
    await next();
    await type('#st-reason', `${REASON} Amina asked you twice.`);
    expect(host.querySelector('[data-found="ours"]')?.textContent).toContain('Amina');
    expect(button('tower.st.do.shop')).toBeUndefined();
    expect(text()).toContain(t('tower.st.wants.looked'));
    await type('#st-reason', `${REASON} We asked you twice.`);
    expect(host.querySelector('[data-found]')).toBeNull();
    refuse = 'Duka la Njeri is stopped already';
    await press(button('tower.st.do.shop'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(refuse);
    expect((document.querySelector('#st-reason') as HTMLTextAreaElement).value).toBe(`${REASON} We asked you twice.`);
    expect(rows).toEqual([]);
  });

  it('a driver is found by name, with what is aboard and where it goes: brought first, or stopped at once with that said', async () => {
    await draw();
    await press(button('tower.st.start.go'));
    await type('#st-find', 'am');
    expect(button('tower.st.find.go')?.disabled).toBe(true);
    await type('#st-find', ' amos ');
    await press(button('tower.st.find.go'));
    expect(calls).toEqual([['find', 'amos']]);
    expect(text()).toContain(t('tower.st.find.none'));
    found = [AMOS];
    await press(button('tower.st.find.go'));
    await press(host.querySelector('[data-who="driver~did:amos"]'));
    // Opened on the part that is open: what it is about. The fleet's office is who is called for a driver of theirs.
    await choose('tower.st.cause.goods');
    await choose('tower.st.source.figures');
    await type('#st-source-words', 'Counts of this week');
    await next();
    await press(button('tower.st.call.office'));
    expect(calls[calls.length - 1]).toEqual(['reach', 'driver~did:amos']);
    expect((host.querySelector('a[href^="tel:"]') as HTMLAnchorElement).href).toContain('254712345678');
    expect(text()).not.toContain('254712345678');
    await choose('tower.st.heard.noAnswer');
    await next();
    expect(text()).toContain(t('tower.st.goesTo', { what: t('tower.st.bag', { code: 'HB-1042', n: 9 }), to: 'Ruiru hub' }));
    expect(text()).toContain(t('tower.st.wants.when'));
    await choose('tower.st.when.now');
    expect(host.querySelector('[data-found="atOnce"]')).toBeTruthy();
    expect(button('common.next')?.disabled).toBe(true);
    await choose('tower.st.when.empty');
    expect(host.querySelector('[data-found]')).toBeNull();
    await next();
    await type('#st-reason', REASON);
    expect(text()).toContain(t('tower.st.b.what.brings', { name: 'Amos Kiprotich' }));
    expect(text()).toContain(t('tower.st.b.toldOffice', { name: 'Amos Kiprotich', fleet: 'Kilima' }));
    await press(button('tower.st.do.driver'));
    expect(calls[calls.length - 1]).toMatchObject(['stop', 'driver~did:amos', { when: 'empty', heard: 'noAnswer' }]);
    expect(text()).toContain(t('tower.st.aboard.brings'));
  });

  it('from a case: its people first, one tap each, and that case is where we know it from', async () => {
    openStop({ steps: { people: [{ who: 'driver~did:amos', name: 'Amos Kiprotich' }, { who: 'shop~did:njeri', name: 'Duka la Njeri' }], caseId: 'case-7' }, back: 'cases' });
    await draw();
    expect(text()).toContain(t('tower.st.fromCase'));
    await press(host.querySelector('[data-who="shop~did:njeri"]'));
    expect(host.querySelector('.cselect__val')?.textContent).toBe('case-7'); // not one about the shop itself: its own number stands there
    await choose('tower.st.cause.goods');
    expect(button('common.next')?.disabled).toBe(false);
  });

  it('somebody stopped already, or whose account is closed, is said on the first step; the stop opens from there', async () => {
    subjects = [subject({ stopped: true }), subject({ who: 'hub~m1', kind: 'hub', name: 'Ruiru hub', shop: undefined, cannot: 'closed' })];
    rows = [row()];
    openStop({ steps: { who: 'hub~m1' } });
    await draw();
    await settle();
    expect(text()).toContain(t('tower.st.cannot.closed'));
    expect(button('common.next')?.disabled).toBe(true);
    await act(async () => openStop({ steps: { who: 'shop~did:njeri' } }));
    await settle();
    expect(text()).toContain(t('tower.st.already', { name: 'Duka la Njeri' }));
    await press(button('tower.st.see'));
    expect(all()).toContain(t('tower.st.theStop'));
    expect(all()).toContain(REASON);
  });

  it('a hub that is only down is sent to its card', async () => {
    subjects = [subject({ who: 'hub~m1', kind: 'hub', name: 'Ruiru hub', shop: undefined, hub: { floor: 0, offered: 0, coming: 0, onlyHubFor: ['Ruiru'] } })];
    openStop({ steps: { who: 'hub~m1' } });
    await draw();
    await settle();
    await press(button('tower.st.way.down.go'));
    expect(onHub).toHaveBeenCalledWith('m1');
  });

  it('an answer: read by somebody else than who stopped them, who keeps the stop with why, or lets them work again', async () => {
    const answer = { words: 'Three were in the back room', at: '2027-01-02T08:00:00.000Z', answerBy: '2027-01-16T08:00:00.000Z' };
    rows = [row({ yours: true, answer })];
    await draw();
    expect(text()).toContain(t('tower.st.waitsNone'));
    await press(host.querySelector('tbody tr button, tbody tr a, tbody tr'));
    expect(all()).toContain(t('tower.st.now.answerYours'));
    expect(button('tower.st.keep')).toBeUndefined();
    // Brian reads the same one.
    await act(async () => render(null, host));
    me = BRIAN;
    rows = [row({ answer })];
    openStop({ show: 'shop~did:njeri' });
    await draw();
    expect(all()).toContain(t('tower.st.now.answer'));
    // “Call them where it is not clear”: the button for it stands there, and the number is dialled, never printed.
    await press(button('tower.st.call.shop'));
    expect(calls[calls.length - 1]).toEqual(['reach', 'shop~did:njeri']);
    expect(document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.href).toBe('tel:+254712345678');
    expect(all()).not.toContain('712345678');
    await press(button('tower.st.keep'));
    // Their words stand right above the field.
    expect(document.querySelector('[data-act="keep"]')?.textContent).toContain(t('tower.st.theySaid', { words: answer.words }));
    await type('#st-why', 'Too short');
    expect(button('tower.st.keep')?.disabled).toBe(true);
    // What they read is looked at here as well: who stopped them is one of us.
    await type('#st-why', 'Amina says that two of the three are still not there.');
    expect(document.querySelector('[data-found="ours"]')?.textContent).toContain(t('tower.st.d.ours', { name: 'Amina' }));
    expect(button('tower.st.keep')?.disabled).toBe(true);
    await type('#st-why', 'Two of the three are still not there. Send us pictures of them.');
    expect(document.querySelector('[data-check]')).toBeNull();
    await press(button('tower.st.keep'));
    expect(calls[calls.length - 1]).toEqual(['keep', 'shop~did:njeri', { stopId: 's1', reason: 'Two of the three are still not there. Send us pictures of them.', lookInDays: 7, by: BRIAN }]);
    expect(all()).toContain(t('tower.st.keptDone', { name: 'Duka la Njeri' }));
    expect(all()).toContain(t('tower.st.onBy', { when: stamp(BY), by: BRIAN }));
    await press(button('tower.st.lift'));
    expect((document.querySelector('#st-why') as HTMLTextAreaElement).value).toBe('');
    await type('#st-why', 'All found.');
    await press(button('tower.st.lift'));
    expect(calls[calls.length - 1]).toEqual(['lift', 'shop~did:njeri', { stopId: 's1', reason: 'All found.', by: BRIAN }]);
    expect(button('tower.st.lift')).toBeUndefined();
  });

  it('a photo that came with an answer: seen where it is decided, and asked at the door of that stop', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:boxes', revokeObjectURL: () => undefined }));
    const answer = { words: 'They stand behind the counter', at: '2027-01-02T08:00:00.000Z', answerBy: '2027-01-16T08:00:00.000Z', photoRefs: ['m1', 'm2'] };
    me = BRIAN;
    rows = [row({ answer, kept: [{ reason: 'Which ones?', by: AMINA, at: BY, answered: { words: 'The three of Monday', at: BY, photoRefs: ['m0'] } }] })];
    openStop({ show: 'shop~did:njeri' });
    await draw();
    await draw();
    // The photos of an earlier answer stand with that answer, not with the newest.
    expect(document.querySelectorAll('.twr-evidence__shot').length).toBe(3);
    const asked = calls.filter((c) => c[0] === 'photo');
    expect(asked.map((c) => c[2]).sort()).toEqual(['m0', 'm1', 'm2']);
    expect(asked.every((c) => c[1] === 'shop~did:njeri')).toBe(true);
    // Without a photo there is no empty row that says so.
    await act(async () => render(null, host));
    rows = [row({ answer: { ...answer, photoRefs: undefined } })];
    openStop({ show: 'shop~did:njeri' });
    await draw();
    expect(all()).toContain(answer.words);
    expect(document.querySelector('.twr-evidence__shot')).toBeNull();
    expect(all()).not.toContain(t('tower.st.photos'));
  });

  it('what is aboard of a driver who was stopped at once can still be brought by them', async () => {
    rows = [row({ who: 'driver~did:amos', callWho: 'office', kind: 'driver', name: 'Amos Kiprotich', aboard: AMOS.driver!.aboard })];
    openStop({ show: 'driver~did:amos', back: 'approvals' });
    await draw();
    expect(button('tower.st.call.office')).toBeDefined();
    expect(all()).toContain(t('tower.st.aboard.stays'));
    await press(button('tower.st.bring'));
    expect(calls[calls.length - 1]).toEqual(['bring', 'driver~did:amos', { stopId: 's1', by: AMINA }]);
    expect(all()).toContain(t('tower.st.aboard.brings'));
    expect(button('tower.st.bring')).toBeUndefined();
  });

  it('while the list is unread it says so, and never that nobody is stopped', async () => {
    rows = null;
    await draw();
    expect(text()).toContain(t('tower.imports.loading'));
    expect(text()).not.toContain(t('tower.st.nobody'));
    rows = [];
    await draw();
    expect(text()).toContain(t('tower.st.nobody'));
  });
});
