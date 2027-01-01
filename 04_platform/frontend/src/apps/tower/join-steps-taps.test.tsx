// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { pastLink, tap, withText } from '../../shared/taps';
import { JoinSecondPanel, JoinSteps } from './screens/JoinSteps';
import { keepJoin, takeJoiningAsk, type JoinRow, type JoinSheet } from './joinSteps';
import { stampDayUtc } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — LETTING A SHOP, A HUB OR A DRIVER IN, TAPPED THROUGH (JoinSteps.tsx; the owner: "Build them and push"). Held here: each photo comes
 * through the door of its own record and never through the general one, the number of the card is never shown, what is the same is decided by one,
 * what is not goes back with words they can act on or to a second person, and typed words outlive a refusal.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const AT = '2027-01-01T08:00:00.000Z';
const sheet = (over: Partial<JoinSheet> = {}): JoinSheet => ({ who: 'shop~did:amani', kind: 'shop', name: 'Duka la Amani', country: 'KE', sentAt: AT, person: 'Grace Wanjiru', numberHeld: true, idPhoto: 'med_id', licencePhoto: 'med_licence', placePhotos: ['med_front'], place: { address: 'Kibera Drive 4', by: 'pin' } as JoinSheet['place'], recordToCheck: false, seconds: [BRIAN], ...over });
const waiting = (over: Partial<JoinRow> = {}): JoinRow => ({ who: 'shop~did:amani', kind: 'shop', name: 'Duka la Amani', country: 'KE', state: 'waits', differs: ['name'], why: 'The card has the name from before their marriage.', by: AMINA, at: AT, yours: false, ...over });

describe('letting somebody in, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let s: JoinSheet;
  let rows: JoinRow[];
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    s = sheet();
    rows = [];
    calls = [];
    refuse = null;
    onLeave = vi.fn();
    takeJoiningAsk();
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 400, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])), error: null };
    };
    const photo = (door: string) => async (id: string, ref: string, variant?: string) => {
      calls.push(['photo', door, id, ref, variant]);
      return { data: new Blob(['x'], { type: 'image/jpeg' }), error: null };
    };
    const api = {
      whoJoins: async () => ({ data: s, error: null }),
      joining: async () => ({ data: { items: rows }, error: null }),
      sameNumberAs: said('number', (_who: string, end: string) => ({ same: end === '4417' })),
      letIn: said('letIn', (_who: string, b: { why?: string }) => ({ state: b.why ? 'waits' : 'in' })),
      letInSecond: said('second', () => ({ state: 'in' })),
      sendPapersBack: said('back', () => ({ state: 'back' })),
      shopPaperBlob: photo('shop'),
      hubPaperBlob: photo('hub'),
      driverPaperBlob: photo('driver'),
      mediaBlob: photo('media'),
    };
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    for (const who of [AMINA, BRIAN]) keepJoin(who, s.who, null);
  });
  const state = () => ({ catalogue: null, readAt: 1, who: { name: me, mode: 'operator', roles: ['vetting'] } }) as unknown as TowerState;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async () => {
    await act(async () => render(<JoinSteps state={state()} actions={actions} who={s.who} onLeave={onLeave} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const press = async (b: Element | null | undefined) => {
    await tap(b as HTMLElement);
    await settle();
  };
  /** An answer to the question with this name. */
  const answer = (of: string, n: number) => press(host.querySelector(`[aria-labelledby="jn-${of}"]`)?.querySelectorAll('[role="radio"]')[n]);
  const type = async (css: string, value: string) => {
    const el = host.querySelector(css) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) throw new Error(`no ${css}`);
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
  };
  const next = () => press(button('common.next'));
  const card = async (name = 0, end = '4417') => {
    await answer('name', name);
    if (host.querySelector('#jn-number')) await type('#jn-number', end);
    await answer('valid', 0);
    await next();
  };
  const licence = async (until = '2031-06-30') => {
    await answer('licence', 0);
    if (host.querySelector('#jn-until')) await type('#jn-until', until);
    await next();
  };
  const sent = (name: string) => calls.find(([x]) => x === name);

  it('a shop where everything is as they told us: one of us lets it in, and every photo came through the shop’s own door', async () => {
    await draw();
    expect(text()).toContain(t('tower.jn.name.q', { person: 'Grace Wanjiru' }));
    expect(button('common.next')!.disabled).toBe(true);
    await card();
    await licence();
    await answer('place', 0);
    await next();
    expect(text()).toContain(t('tower.jn.allSame'));
    expect(text()).toContain(t('tower.jn.b.one'));
    await press(button('tower.approvals.approve'));
    expect(sent('letIn')).toEqual(['letIn', s.who, { sameName: true, numberEnd: '4417', idValid: 'yes', licenceSame: true, licenceUntil: '2031-06-30', placeSame: true, by: AMINA }]);
    expect(text()).toContain(t('tower.jn.done.in', { name: s.name }));
    const doors = calls.filter(([x]) => x === 'photo');
    expect(doors.length).toBeGreaterThanOrEqual(3);
    expect(new Set(doors.map((x) => x[1]))).toEqual(new Set(['shop']));
    expect(new Set(doors.map((x) => x[2]))).toEqual(new Set(['did:amani']));
    await press(button('common.done'));
    expect(onLeave).toHaveBeenCalled();
  });

  it('another name: nobody lets them in alone. Back to them stands ready in words they can act on', async () => {
    await draw();
    await card(1);
    await licence();
    await answer('place', 0);
    await next();
    expect(host.querySelector('[data-differs="name"]')?.textContent).toContain(t('tower.jn.x.name'));
    expect(button('tower.approvals.approve')).toBeUndefined();
    await answer('way', 0);
    expect((host.querySelector('#jn-reason') as HTMLTextAreaElement).value).toBe(t('tower.jn.r.name'));
    await press(button('tower.jn.do.back'));
    expect(sent('back')).toEqual(['back', s.who, { reason: t('tower.jn.r.name'), by: AMINA }]);
    expect(text()).toContain(t('tower.jn.done.back', { name: s.name }));
  });

  it('or to a second person, with why; and what was typed outlives a refusal', async () => {
    await draw();
    await card(1);
    await licence();
    await answer('place', 0);
    await next();
    await answer('way', 1);
    expect(button('tower.jn.do.second')).toBeUndefined();
    await type('#jn-why', 'The card has the name from before their marriage.');
    expect(text()).toContain(t('tower.jn.b.oneOf', { names: BRIAN }));
    refuse = 'A colleague decided meanwhile.';
    await press(button('tower.jn.do.second'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(refuse);
    expect((host.querySelector('#jn-why') as HTMLTextAreaElement).value).toBe('The card has the name from before their marriage.');
    refuse = null;
    await press(button('tower.jn.do.second'));
    expect(calls.filter(([x]) => x === 'letIn').pop()).toMatchObject(['letIn', s.who, { sameName: false, why: 'The card has the name from before their marriage.' }]);
    expect(text()).toContain(t('tower.jn.done.waits', { name: s.name }));
  });

  it('nobody else who checks papers there: a second person cannot be asked, and it says what to do', async () => {
    s = sheet({ seconds: [] });
    await draw();
    await card(1);
    await licence();
    await answer('place', 0);
    await next();
    await answer('way', 1);
    await type('#jn-why', 'The card has the name from before their marriage.');
    expect(text()).toContain(t('tower.jn.noSecond'));
    expect(button('tower.jn.do.second')).toBeUndefined();
  });

  it('a number that is not the same is said, and the one we hold is not on the screen', async () => {
    await draw();
    await type('#jn-number', '4418');
    expect(host.querySelector('[data-number="other"]')?.textContent).toContain(t('tower.jn.number.other'));
    await type('#jn-number', '441');
    expect(host.querySelector('[data-number]')).toBeNull();
    expect(text()).not.toContain('4417');
  });

  it('a photo nobody can read: straight to asking for another, and back to where it was', async () => {
    await draw();
    await press(button('tower.jn.cannotRead'));
    expect(text()).toContain(t('tower.jn.only.unreadable'));
    expect((host.querySelector('#jn-reason') as HTMLTextAreaElement).value).toBe(t('tower.jn.r.unreadableCard'));
    await press(button('tower.jn.notBack'));
    expect(text()).toContain(t('tower.jn.card.lede'));
  });

  it('a photo that will not open says to ask for another, and never to decide without it', async () => {
    const api = (actions.client() as unknown as { api: Record<string, unknown> }).api;
    api.shopPaperBlob = async () => ({ data: null, error: { status: 404 } });
    await draw();
    expect(text()).toContain(t('tower.jn.gone'));
    expect(text()).not.toContain(t('tower.claims.evidenceMissing', { n: 1, of: 1 }));
  });

  it('a licence that ran out has one way: back to them', async () => {
    await draw();
    await card();
    await licence('2020-06-30');
    await answer('place', 0);
    await next();
    expect(text()).toContain(t('tower.jn.only.over'));
    expect(button('tower.approvals.approve')).toBeUndefined();
    expect((host.querySelector('#jn-reason') as HTMLTextAreaElement).value).toBe(t('tower.jn.r.licenceOver.place'));
  });

  it('a shop that has not set its own place waits for it, and the papers can go back meanwhile', async () => {
    s = sheet({ place: { address: 'Kibera Drive 4', by: 'address' } as JoinSheet['place'] });
    await draw();
    await card();
    await licence();
    expect(text()).toContain(t('tower.jn.wants.pin'));
    expect(button('common.next')!.disabled).toBe(true);
    await press([...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(t('tower.jn.decide'))));
    expect(button('tower.approvals.approve')).toBeUndefined();
    await press(button('tower.jn.rather'));
    await type('#jn-reason', 'Put your shop on the map in your Shop app, please.');
    await press(button('tower.jn.do.back'));
    expect(sent('back')).toMatchObject(['back', s.who, { reason: 'Put your shop on the map in your Shop app, please.' }]);
  });

  it('a hub names no person: whether it is a card is asked, no last day of its licence, and its own door is used', async () => {
    s = sheet({ who: 'hub~mdp_1', kind: 'hub', name: 'Ghala', person: undefined, numberHeld: false });
    await draw();
    expect(text()).toContain(t('tower.jn.name.qHub'));
    await card(1);
    expect(host.querySelector('#jn-until')).toBeNull();
    await licence();
    await answer('place', 0);
    await next();
    expect(text()).toContain(t('tower.jn.x.card'));
    await answer('way', 0);
    expect((host.querySelector('#jn-reason') as HTMLTextAreaElement).value).toBe(t('tower.jn.r.card'));
    expect(new Set(calls.filter(([x]) => x === 'photo').map((x) => `${String(x[1])} ${String(x[2])}`))).toEqual(new Set(['hub mdp_1']));
  });

  it('a driver: the day they typed stands beside the one on the photo, and the record waits for a tick of ours', async () => {
    s = sheet({ who: 'driver~did:juma', kind: 'driver', name: 'Juma', person: 'Juma Otieno', place: undefined, placePhotos: [], recordToCheck: true, licence: { number: 'DL-1', classes: ['van'], until: '2035-01-01' } as JoinSheet['licence'] });
    await draw();
    await card();
    await answer('licence', 0);
    await type('#jn-until', '2031-06-30');
    expect(text()).toContain(t('tower.jn.until.typed', { day: stampDayUtc('2035-01-01') }));
    await next();
    expect(button('common.next')!.disabled).toBe(true);
    await act(async () => void (host.querySelector('#jn-record') as HTMLInputElement).click());
    await next();
    await press(button('tower.approvals.approve'));
    expect(sent('letIn')).toEqual(['letIn', s.who, { sameName: true, numberEnd: '4417', idValid: 'yes', licenceSame: true, licenceUntil: '2031-06-30', recordClear: true, by: AMINA }]);
    expect(new Set(calls.filter(([x]) => x === 'photo').map((x) => x[1]))).toEqual(new Set(['driver']));
  });

  it('the second person reads what was not the same and why, and lets them in; whoever asked has no such button', async () => {
    me = BRIAN;
    s = sheet({ waits: waiting() });
    await draw();
    expect(text()).toContain('The card has the name from before their marriage.');
    expect(text()).toContain(t('tower.jn.x.name'));
    await press(button('tower.jn.do.allTheSame'));
    expect(sent('second')).toEqual(['second', s.who, { at: AT, by: BRIAN }]);
    expect(text()).toContain(t('tower.jn.done.in', { name: s.name }));

    await act(async () => render(null, host));
    me = AMINA;
    s = sheet({ waits: waiting({ yours: true }) });
    await draw();
    expect(button('tower.jn.do.allTheSame')).toBeUndefined();
    await press(button('tower.jn.rather'));
    expect((host.querySelector('#jn-reason') as HTMLTextAreaElement).value).toBe(t('tower.jn.r.name'));
  });

  it('on the page: who waits for a second person, one tap from their steps; who came in by two behind a link; nothing of it where there is nobody', async () => {
    const panel = async () => {
      await act(async () => render(<JoinSecondPanel state={state()} actions={actions} />, host));
      await settle();
    };
    await panel();
    expect(host.querySelector('[data-join-second]')).toBeNull();
    await act(async () => render(null, host));
    rows = [waiting(), waiting({ who: 'driver~did:juma', kind: 'driver', name: 'Juma', state: 'in', second: BRIAN, secondAt: AT })];
    await panel();
    expect(text()).toContain(t('tower.jn.panel.by', { by: AMINA }));
    expect(pastLink(host, t('tower.jn.past'))).toBeDefined();
    await press(host.querySelector('[data-who="shop~did:amani"]'));
    expect(takeJoiningAsk()).toBe('shop~did:amani');
  });
});
