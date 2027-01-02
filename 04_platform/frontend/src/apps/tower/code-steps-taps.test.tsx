// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { components } from '../../lib/sbg';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { CodeSteps, heldRows } from './screens/CodeSteps';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-02 — A NEW CODE TO COLLECT A PARCEL, TAPPED THROUGH (CodeSteps.tsx). Held here: the code goes to whoever reads it by themselves and is
 * then never on our screen; on the phone it is read out only after the number on the parcel was called and the answer was right; what we hold stays
 * closed until they say that the parcel is theirs; and a code that was shown is shown once.
 */
type Desk = components['schemas']['ReleaseCodeDesk'];
const AMINA = 'Amina Otieno';
const ID = 'PUDO-7K2M';
const desk = (over: Partial<Desk> = {}): Desk => ({
  parcelId: ID,
  atShop: 'Duka Moja',
  closedAt: '2027-01-02T08:00:00.000Z',
  readers: ['receiver', 'sender'],
  call: ['receiver', 'sender'],
  held: { fromShop: 'Riverside Corner', fromPlace: 'Nakuru', handedInAt: '2026-12-30T08:00:00.000Z', senderName: 'Zawadi N.' },
  mayRead: false,
  ...over,
});

describe('a new code to collect a parcel, step by step', () => {
  let host: HTMLElement;
  let now: Desk;
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let onLeave: ReturnType<typeof vi.fn>;
  let actions: TowerActions;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    now = desk();
    calls = [];
    refuse = null;
    onLeave = vi.fn();
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 400, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])), error: null };
    };
    const api = {
      releaseCode: async () => ({ data: now, error: null }),
      reachForCode: said('reach', () => ({ held: true, phone: '+254700000412' })),
      codeCalled: said('called', (_id: string, b: { side: 'receiver'; said: 'theirs'; right?: boolean }) => (now = { ...now, mayRead: b.said === 'theirs' && b.right === true })),
      giveCode: said('give', (_id: string, b: { onThePhone?: boolean }) => ({ sentTo: now.readers, ...(b.onThePhone ? { code: '5208' } : {}) })),
    };
    const client = { api };
    actions = { client: () => client } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async (over: Partial<Desk> = {}) => {
    now = desk(over);
    await act(async () => render(<CodeSteps state={{ who: { name: AMINA } } as unknown as TowerState} actions={actions} parcelId={ID} onLeave={onLeave} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (key: MessageKey) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const press = async (b: Element | null | undefined) => {
    if (!b) throw new Error('nothing to press');
    await tap(b as HTMLElement);
    await settle();
  };
  const choose = (key: MessageKey) => press([...host.querySelectorAll('[role="radio"]')].find((x) => x.querySelector('.twr-choice__t')?.textContent === t(key)));
  const next = () => press(button('common.next'));
  const sent = (name: string) => calls.filter(([x]) => x === name);

  it('somebody can open it: nobody is called, the code is never on our screen, and who reads it is said', async () => {
    await draw();
    expect(text()).toContain('Duka Moja');
    expect(text()).toContain(t('tower.rc.r.receiver'));
    expect(button('common.next')!.disabled).toBe(true);
    await choose('tower.rc.way.send');
    await next();
    await press(button('tower.rc.do.send'));
    expect(calls).toEqual([['give', ID, { by: AMINA }]]);
    expect(text()).toContain(t('tower.rc.done.sent'));
    expect(text()).toContain(t('tower.rc.tell.receiver'));
    expect(text()).toContain(t('tower.rc.tell.sender'));
    expect(host.querySelector('.twr-reveal__pw')).toBeNull();
    await press(button('common.done'));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('on the phone: the number is called first, what we hold opens once they say it is theirs, and the code shows once', async () => {
    await draw();
    await choose('tower.rc.way.call');
    await next();
    expect(text()).toContain(t('tower.rc.say.receiverQ'));
    // What came of a call that was not made cannot be said, and nothing we hold is open.
    expect(withText(host, '[role="radio"]', t('tower.rc.called.theirs'))).toBeUndefined();
    expect(text()).not.toContain('Zawadi N.');
    await press(button('tower.rc.call.receiver'));
    expect(sent('reach')).toEqual([['reach', ID, 'receiver', AMINA]]);
    expect(host.querySelector('[data-call="receiver"] a')!.getAttribute('href')).toBe('tel:+254700000412');
    expect(text()).not.toContain('Zawadi N.');
    await choose('tower.rc.called.theirs');
    expect(text()).toContain('Riverside Corner · Nakuru');
    expect(text()).toContain('Zawadi N.');
    expect(button('common.next')!.disabled).toBe(true);
    await choose('tower.mv.same');
    await next();
    expect(sent('called')).toEqual([['called', ID, { side: 'receiver', said: 'theirs', right: true, by: AMINA }]]);
    await press(button('tower.rc.do.read'));
    expect(sent('give')).toEqual([['give', ID, { onThePhone: true, by: AMINA }]]);
    expect(host.querySelector('.twr-reveal__pw')!.textContent).toBe('5208');
    await press(button('tower.rc.read.done'));
    expect(text()).not.toContain('5208');
    expect(text()).toContain(t('tower.rc.done.read'));
  });

  it('not theirs, or a wrong answer: no code from this call, the other one can be called, and that starts over', async () => {
    await draw();
    await choose('tower.rc.way.call');
    await next();
    await press(button('tower.rc.call.receiver'));
    await choose('tower.rc.called.theirs');
    await choose('tower.mv.other');
    expect(text()).toContain(t('tower.rc.no'));
    expect(text()).toContain(t('tower.rc.no.say'));
    expect(button('common.next')).toBeUndefined();
    await press(button('tower.rc.call.sender'));
    expect(text()).toContain(t('tower.rc.say.senderQ'));
    expect(text()).not.toContain(t('tower.rc.no'));
    expect(withText(host, '[role="radio"]', t('tower.rc.called.theirs'))).toBeUndefined();
    await press(button('tower.rc.call.sender'));
    expect(sent('reach')[1]).toEqual(['reach', ID, 'sender', AMINA]);
    await choose('tower.mv.called.noAnswer');
    expect(button('common.next')).toBeUndefined();
    expect(sent('give')).toEqual([]);
  });

  it('nobody reads it by themselves: straight to the call, nothing asked about it; a store’s code only goes to the store', async () => {
    await draw({ readers: [], call: ['receiver'] });
    expect(text()).toContain(t('tower.rc.who.none'));
    expect(host.querySelector('[role="radio"]')).toBeNull();
    await next();
    expect(text()).toContain(t('tower.rc.say.receiver'));
    expect(text()).not.toContain(t('tower.rc.side.q'));
    await act(async () => render(null, host));
    await draw({ readers: ['store'], call: [] });
    expect(text()).toContain(t('tower.rc.r.store'));
    await next();
    await press(button('tower.rc.do.send'));
    expect(sent('give')).toEqual([['give', ID, { by: AMINA }]]);
  });

  it('no way on where it does not lie ready, where the account was just moved, and where nobody can be reached', async () => {
    const cases: Array<[Partial<Desk>, string]> = [
      [{ notNow: 'notReady', readers: [], call: [] }, t('tower.rc.not.notReady')],
      [{ heldUntil: '2027-01-03T08:00:00.000Z', call: [] }, t('tower.rc.held', { when: '|' }).split('|')[0]!],
      [{ readers: [], call: [] }, t('tower.rc.nobody')],
    ];
    for (const [over, words] of cases) {
      await draw(over);
      expect(text()).toContain(words);
      expect(button('common.next')).toBeUndefined();
      await act(async () => render(null, host));
    }
  });

  it('a refusal is said in the steps and nothing is lost', async () => {
    await draw();
    await choose('tower.rc.way.send');
    await next();
    refuse = 'It was collected a minute ago.';
    await press(button('tower.rc.do.send'));
    expect(text()).toContain('It was collected a minute ago.');
    expect(button('tower.rc.do.send')!.disabled).toBe(false);
  });

  it('what we hold is only for the question that was asked', () => {
    const { held } = desk();
    expect(heldRows(held, 'receiver').map(([k]) => k)).toEqual(['tower.rc.h.shop', 'tower.rc.h.sender']);
    expect(heldRows(held, 'sender').map(([k]) => k)).toEqual(['tower.rc.h.shop', 'tower.rc.h.day']);
    expect(heldRows({ ...held, ordered: 'Blue dress', seller: 'Hana Fashion' }, 'receiver').map(([, v]) => v)).toEqual(['Blue dress', 'Hana Fashion']);
  });
});
