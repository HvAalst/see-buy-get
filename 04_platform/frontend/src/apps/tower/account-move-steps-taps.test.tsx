// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { MoveRow } from './accountMoves';
import { holderIn, keepMove, moveSteps, onlyRefuse, openMoving, readMove, takeMovingAsk, whatsAppOf, type MoveChecks, type MoveDraft, type MoveFile, type MoveQuestion } from './moveSteps';
import { AccountMovesScreen } from './screens/AccountMovesScreen';
import { MoveSteps } from './screens/MoveSteps';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-02 — AN ACCOUNT MOVED TO ANOTHER NUMBER, TAPPED THROUGH (MoveSteps.tsx). Held here: the old number is called first and its holder can end
 * it; what we hold stands beside their card and beside each question, in a file opened in the name of whoever looks; something not as it should be
 * goes on only with why; the second person calls and asks themselves; and a refusal never says whose account it is.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const AT = '2027-01-02T08:00:00.000Z';
const WHY = 'They married in May and showed the certificate at the office.';
const FILE: MoveFile = { email: 'zawadi@example.com', idEnds: ['5678'], licences: [{ ends: '8812', until: '2029-03-12' }], payoutEnds: ['4410'], parcels: [{ parcelId: 'SBG-KE-K7M2QX', acceptedAt: '2026-12-01T08:00:00.000Z' }], parcelsMore: 4, photos: [{ did: 'did:sbg:driver:1', mediaId: 'media_face' }] };

const checks = (over: Partial<MoveChecks> = {}): MoveChecks => ({ names: ['Zawadi Njoroge'], numberHeld: true, oldHeld: true, questions: ['email', 'parcel'], answers: [], wrongLeft: 3, rightLeft: 2, differs: ['few'], mayPass: false, newCalled: false, ownCheck: false, seconds: [BRIAN], ...over });
const request = (over: Partial<MoveRow> = {}): MoveRow => ({
  moveId: 'mv_1',
  reference: 'MV-ABCD-2345',
  state: 'asked',
  askedAt: AT,
  lapsesAt: '2027-01-16T08:00:00.000Z',
  oldEnds: '412',
  newEnds: '907',
  namesAccount: true,
  nationalId: 'matches',
  account: { since: '2026-03-01T08:00:00.000Z', hasPin: true, roles: [{ role: 'driver', name: 'Zawadi N.' }], nationalIdOnRecord: true },
  checks: checks(),
  ...over,
});

describe('moving an account, what the steps work out', () => {
  it('leaves one way where it names no account, its PIN was used since, its holder has the old number, or three answers were wrong', () => {
    expect(onlyRefuse(request())).toBeNull();
    expect(onlyRefuse(request({ namesAccount: false }))).toBe('noAccount');
    expect(onlyRefuse(request({ account: { ...request().account!, pinUsedSince: AT } }))).toBe('pin');
    expect(onlyRefuse(request({ checks: checks({ called: { said: 'theirsYes', by: AMINA, at: AT } }) }))).toBe('hasOld');
    expect(onlyRefuse(request({ checks: checks({ wrongLeft: 0 }) }))).toBe('wrong');
  });

  it('opens a step once the one before it is through, and only the call where its holder still has the old number', () => {
    const d: MoveDraft = { why: '' };
    const opens = (row: MoveRow) => moveSteps(row, d, 'asked', false).filter((x) => x.open).map((x) => x.key);
    expect(opens(request())).toEqual(['asked', 'old', 'decide']);
    expect(opens(request({ checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT } }) }))).toEqual(['asked', 'old', 'card', 'decide']);
    expect(opens(request({ checks: checks({ called: { said: 'theirsYes', by: AMINA, at: AT } }) }))).toEqual(['asked', 'old', 'decide']);
    expect(moveSteps(request({ state: 'checked' }), d, 'decide', false).map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'waits']);
  });

  it('opens the chat with a number as WhatsApp wants it: its digits, and nothing of ours with it', () => {
    expect(whatsAppOf('+254 700 000-907')).toBe('https://wa.me/254700000907');
  });

  it('finds the holder’s name in the words that go to whoever asked, whichever way it is written', () => {
    expect(holderIn('We could not reach ZAWADI on that number.', ['Zawadi Njoroge'])).toBe('Zawadi');
    expect(holderIn('This belongs to Mr. Njoroge.', ['Zawadi Njoroge'])).toBe('Njoroge');
    expect(holderIn(t('tower.mv.r.notSure'), ['Zawadi Njoroge'])).toBeNull();
  });
});

describe('moving an account, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let row: MoveRow;
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  /** What the server works out of what was found (account-move.service.ts, standing). */
  const standing = () => {
    const c = row.checks!;
    const card = c.card && c.card.seen !== 'none' ? c.card : undefined;
    const same = Boolean(card && card.sameName !== false && card.sameNumber !== false);
    const last = (of: MoveChecks['answers']) => [...new Map(of.map((a) => [a.question, a])).values()];
    const rights = last(c.answers).filter((a) => a.right).length;
    const rightLeft = Math.max(0, (same ? Math.min(1, c.questions.length) : 2) - rights);
    const wrongLeft = 3 - c.answers.filter((a) => !a.right).length;
    const own = (x?: { by: string; at: string }) => Boolean(x && row.checkedAt && x.by === me && x.at >= row.checkedAt);
    row = {
      ...row,
      checks: {
        ...c,
        rightLeft,
        wrongLeft,
        mayPass: wrongLeft > 0 && (rights > 0 || Boolean(card?.sameName || card?.sameNumber)),
        differs: [...(card?.sameName === false ? (['name'] as const) : []), ...(card?.sameNumber === false ? (['number'] as const) : []), ...(rightLeft ? (['few'] as const) : [])],
        ownCheck: c.questions.length ? last(c.answers.filter(own)).some((a) => a.right) : own(c.card) && same,
      },
    };
    return row;
  };
  const find = (over: Partial<MoveChecks>) => {
    row = { ...row, checks: { ...row.checks!, ...over } };
    return standing();
  };

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    row = request();
    calls = [];
    refuse = null;
    onLeave = vi.fn();
    takeMovingAsk();
    const now = () => new Date().toISOString();
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 400, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])), error: null };
    };
    const api = {
      accountMove: async () => ({ data: standing(), error: null }),
      reachForMove: said('reach', (_id: string, which: 'old' | 'new') => {
        if (which === 'new') find({ newCalled: true });
        return { held: true, phone: which === 'old' ? '+254700000412' : '+254700000907' };
      }),
      moveFile: said('file', () => FILE),
      portraitBlob: async () => ({ data: null, error: 'gone' }),
      moveCalled: said('called', (_id: string, b: { said: 'noAnswer' }) => {
        find({ called: { said: b.said, by: me, at: now() } });
        if ((b.said as string) === 'theirsNo') row = { ...row, state: 'stopped', stoppedBy: 'call', decidedAt: now() };
        return row;
      }),
      moveCard: said('card', (_id: string, b: { seen: 'office' | 'video' | 'none'; sameName?: boolean; sameNumber?: boolean }) =>
        find({ card: { seen: b.seen, ...(b.seen === 'none' ? {} : { sameName: b.sameName, sameNumber: b.sameNumber }), by: me, at: now() } }),
      ),
      moveAnswer: said('answer', (_id: string, b: { question: MoveQuestion; right: boolean }) => find({ answers: [...row.checks!.answers, { question: b.question, right: b.right, by: me, at: now() }] })),
      checkAccountMove: said('check', (_id: string, what?: string) => {
        row = { ...row, state: 'checked', checkedBy: me, checkedAt: now(), ...(what ? { checkedWhat: what } : {}), differs: row.checks!.differs };
        return row;
      }),
      approveAccountMove: said('approve', () => (row = { ...row, state: 'moved', decidedBy: me, decidedAt: now() })),
      refuseAccountMove: said('refuse', (_id: string, reason: string) => (row = { ...row, state: 'refused', decidedBy: me, decidedAt: now(), reason })),
    };
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    for (const who of [AMINA, BRIAN]) keepMove(who, 'mv_1', null);
  });

  const state = (rows: MoveRow[] | null = null) => ({ catalogue: null, readAt: 1, accountMoves: rows, who: { name: me, mode: 'operator', roles: ['vetting'] } }) as unknown as TowerState;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async () => {
    await act(async () => render(null, host));
    await act(async () => render(<MoveSteps state={state()} actions={actions} moveId="mv_1" onLeave={onLeave} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const press = async (b: Element | null | undefined) => {
    if (!b) throw new Error('nothing to press');
    await tap(b as HTMLElement);
    await settle();
  };
  const choose = (key: Parameters<typeof t>[0]) => press([...host.querySelectorAll('[role="radio"]')].find((x) => x.querySelector('.twr-choice__t')?.textContent === t(key)));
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
  const sent = (name: string) => calls.filter(([x]) => x === name);
  const callOld = async (key: Parameters<typeof t>[0]) => {
    await press(button('tower.mv.old.call'));
    await choose(key);
  };
  const asked = (q: MoveQuestion) => host.querySelector(`[data-question="${q}"]`) as HTMLElement;
  const ask = (q: MoveQuestion, right: boolean) => press(withText(asked(q), 'button', t(right ? 'tower.mv.same' : 'tower.mv.other')));
  const yesNo = (id: string, yes: boolean) => press([...host.querySelectorAll(`[aria-labelledby="jn-move-${id}"] [role="radio"]`)][yes ? 0 : 1]);
  const cardSame = async (number = true) => {
    await choose('tower.mv.seen.office');
    await yesNo('name', true);
    await yesNo('number', number);
    await next();
  };

  it('calls the old number, holds the card, asks one thing, and passes it on: then the second person calls, asks and moves it', async () => {
    await draw();
    expect(text()).toContain(t('tower.mv.asked.lede'));
    await next();
    // Nothing can be said of a call that was not made.
    expect(host.querySelector('[role="radio"]')).toBeNull();
    expect(button('common.next')!.disabled).toBe(true);
    await callOld('tower.mv.called.noAnswer');
    expect(sent('reach')).toEqual([['reach', 'mv_1', 'old', AMINA]]);
    expect(host.querySelector('[data-call="old"] a')!.getAttribute('href')).toBe('tel:+254700000412');
    await next();
    expect(sent('called')).toEqual([['called', 'mv_1', { said: 'noAnswer', by: AMINA }]]);
    expect(button('common.next')!.disabled).toBe(true);
    // Their file is opened, and noted, at the card and not before.
    expect(sent('file')).toEqual([['file', 'mv_1', AMINA]]);
    await cardSame();
    expect(sent('card')).toEqual([['card', 'mv_1', { seen: 'office', sameName: true, sameNumber: true, by: AMINA }]]);
    // One question at least, and with a card that is the same one right answer is enough.
    expect(button('common.next')!.disabled).toBe(true);
    expect(asked('email').textContent).toContain('zawadi@example.com');
    expect(asked('parcel').textContent).toContain('SBG-KE-K7M2QX');
    expect(asked('parcel').textContent).toContain(t('tower.mv.file.older', { n: 4 }));
    await ask('parcel', true);
    expect(sent('answer')).toEqual([['answer', 'mv_1', { question: 'parcel', right: true, by: AMINA }]]);
    expect(text()).toContain(t('tower.mv.knows.enough'));
    expect(sent('file')).toHaveLength(1);
    await next();
    expect(text()).toContain(t('tower.mv.allGood'));
    expect(text()).toContain(BRIAN);
    await press(button('tower.jn.do.second'));
    expect(sent('check')).toEqual([['check', 'mv_1', undefined, AMINA]]);
    expect(text()).toContain(t('tower.mv.done.on', { ref: 'MV-ABCD-2345' }));
    // Passed on is not decided: the last step says that it waits.
    expect([...host.querySelectorAll('.twr-steps__state')].pop()?.textContent).toBe(t('tower.steps.st.waits'));

    me = BRIAN;
    await new Promise((r) => setTimeout(r, 5));
    await draw();
    expect(text()).toContain(t('tower.mv.called.noAnswer'));
    expect(button('tower.moves.approveCta')).toBeUndefined();
    await press(button('tower.mv.new.call'));
    expect(host.querySelector('[data-call="new"] a')!.getAttribute('href')).toBe('tel:+254700000907');
    expect(text()).toContain(t('tower.mv.wants.own'));
    // What the first one asked does not count for the second: it is asked anew.
    await ask('email', true);
    await press(button('tower.moves.approveCta'));
    expect(sent('approve')).toEqual([['approve', 'mv_1', BRIAN]]);
    expect(text()).toContain(t('tower.mv.done.moved'));
  });

  it('ends at once where its holder answers and asked for nothing, and is refused with ready words where they asked and still have the number', async () => {
    await draw();
    await next();
    await callOld('tower.mv.called.theirsNo');
    expect(button('common.next')).toBeUndefined();
    await press(button('tower.mv.do.stop'));
    expect(row).toMatchObject({ state: 'stopped', stoppedBy: 'call' });
    expect(text()).toContain(t('tower.mv.done.stopped'));
    // Nobody was at the card or asked anything: the steps do not say that they did.
    expect([...document.querySelectorAll('.twr-steps__state')].map((x) => x.textContent)).toEqual(['done', 'done', 'skip', 'skip', 'done'].map((s) => t(`tower.steps.st.${s}` as 'tower.steps.st.done')));

    row = request();
    await draw();
    await next();
    await callOld('tower.mv.called.theirsYes');
    await press(button('tower.mv.refuse'));
    expect(text()).toContain(t('tower.mv.only.hasOld'));
    expect((host.querySelector('#mv-reason') as HTMLTextAreaElement).value).toBe(t('tower.mv.r.hasOld'));
    await press(button('tower.mv.refuse'));
    expect(sent('refuse')).toEqual([['refuse', 'mv_1', t('tower.mv.r.hasOld'), AMINA]]);
  });

  it('a number on the card that is another goes on only with why', async () => {
    row = request({ checks: checks({ called: { said: 'notInUse', by: AMINA, at: AT } }) });
    await draw();
    await choose('tower.mv.seen.office');
    expect(text()).toContain(t('tower.mv.file.ends', { ends: '5678' }));
    await yesNo('name', true);
    expect(text()).toContain(t('tower.mv.wants.number'));
    expect(button('common.next')!.disabled).toBe(true);
    await yesNo('number', false);
    await next();
    await ask('email', true);
    await ask('parcel', true);
    await next();
    expect(host.querySelector('[data-differs="number"]')).not.toBeNull();
    expect(button('tower.jn.do.second')).toBeUndefined();
    await choose('tower.mv.way.on');
    await type('#mv-why', 'ok');
    expect(button('tower.jn.do.second')).toBeUndefined();
    await type('#mv-why', WHY);
    await press(button('tower.jn.do.second'));
    expect(sent('check')).toEqual([['check', 'mv_1', WHY, AMINA]]);

    // Whoever passed it on reads that it waits for somebody else, and can still refuse it.
    await draw();
    expect(text()).toContain(t('tower.mv.second.yours', { names: BRIAN }));
    expect(text()).toContain(WHY);
    expect(button('tower.mv.new.call')).toBeUndefined();
    expect(button('tower.mv.refuse')).toBeDefined();
  });

  it('three wrong answers leave one way, and the refusal says nothing of whose account it is', async () => {
    row = request({ checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT }, card: { seen: 'none', by: AMINA, at: AT } }) });
    await draw();
    await ask('email', false);
    expect(text()).toContain(t('tower.mv.wrongLeft', { n: 2 }));
    await ask('email', false);
    await ask('parcel', false);
    expect(text()).toContain(t('tower.mv.only.wrong'));
    await press(button('tower.mv.refuse'));
    expect((host.querySelector('#mv-reason') as HTMLTextAreaElement).value).toBe(t('tower.mv.r.notSure'));
    await type('#mv-reason', 'This is the account of Zawadi, and not yours.');
    expect(text()).toContain(t('tower.mv.reason.holder', { name: 'Zawadi' }));
    expect(button('tower.mv.refuse')).toBeUndefined();
    await type('#mv-reason', 'Please come to our office with your ID card and ask again there.');
    await press(button('tower.mv.refuse'));
    expect(row.state).toBe('refused');
  });

  it('puts right what was pressed by mistake', async () => {
    row = request({ checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT }, card: { seen: 'office', sameName: true, sameNumber: true, by: AMINA, at: AT } }) });
    await draw();
    await ask('email', true);
    expect(text()).toContain(t('tower.mv.knows.enough'));
    await press(withText(asked('email'), 'button', t('tower.mv.sameNot')));
    expect(text()).not.toContain(t('tower.mv.knows.enough'));
    expect(asked('email').textContent).toContain(t('tower.mv.wrongTimes', { n: 1 }));
  });

  it('shows their file on every step, and what we hold none of; where it does not open, that stands there with a way to try again', async () => {
    await draw();
    expect(sent('file')).toEqual([]);
    await press(button('tower.mv.file'));
    expect(sent('file')).toEqual([['file', 'mv_1', AMINA]]);
    const file = () => host.querySelector('[data-file]')?.textContent ?? '';
    for (const line of ['Zawadi Njoroge', 'zawadi@example.com', t('tower.mv.file.ends', { ends: '5678' }), t('tower.mv.file.ends', { ends: '8812' }), t('tower.mv.file.ends', { ends: '4410' }), 'SBG-KE-K7M2QX', t('tower.mv.file.kept'), t('tower.mv.file.photo')]) expect(file()).toContain(line);
    expect(file()).toMatch(/2029/);
    await next();
    expect(file()).toContain('zawadi@example.com');
    await press(button('tower.mv.file.close'));
    expect(host.querySelector('[data-file]')).toBeNull();

    row = request({ checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT } }) });
    refuse = 'The server did not answer.';
    await draw();
    await choose('tower.mv.seen.video');
    expect(text()).toContain('The server did not answer.');
    expect(host.querySelector('[aria-labelledby="jn-move-number"]')).toBeNull();
    refuse = null;
    await press(button('common.retry'));
    expect(host.querySelector('[aria-labelledby="jn-move-number"]')).not.toBeNull();
  });

  it('a number that names no account has no file to open', async () => {
    row = request({ namesAccount: false, account: undefined, checks: checks({ names: [], numberHeld: false, questions: [] }) });
    await draw();
    expect(button('tower.mv.file')).toBeUndefined();
    expect(sent('file')).toEqual([]);
  });

  it('keeps what was said when the server says no, and reads again what stands there', async () => {
    row = request({ checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT } }) });
    await draw();
    await choose('tower.mv.seen.video');
    await yesNo('name', false);
    await yesNo('number', true);
    refuse = 'This request is over.';
    await next();
    expect(text()).toContain('This request is over.');
    expect(readMove(AMINA, 'mv_1')).toMatchObject({ seen: 'video', sameName: false, sameNumber: true });
    // Ended meanwhile, by its PIN: what stands there says so, and there is nothing left to press but out.
    row = { ...row, state: 'stopped', stoppedBy: 'pin', decidedAt: AT };
    await next();
    expect(text()).toContain('PIN was used after this was asked');
    await press(button('common.done'));
    expect(onLeave).toHaveBeenCalled();
  });

  it('each call has its words ready: no name of ours or of the holder, and that a colleague calls too, said the same whatever came out', async () => {
    const said = (part: 'start' | 'end') => [...host.querySelectorAll(`[data-say="${part}"] li`)].map((x) => x.textContent);
    const end = (['tower.mv.say.colleague', 'tower.mv.say.keep', 'tower.mv.say.read', 'tower.mv.say.never'] as const).map((k) => t(k));
    await draw();
    await next();
    expect(said('start')).toEqual([t('tower.mv.say.hello'), t('tower.mv.say.old')]);
    await callOld('tower.mv.called.noAnswer');
    await next();
    // The one who asked is called by the first person too: before, only the second one had a button for it.
    expect(said('start')).toEqual([t('tower.mv.say.first'), t('tower.mv.say.ref'), t('tower.mv.say.card'), t('tower.mv.say.video')]);
    expect(text()).toContain(t('tower.mv.say.refIs', { ref: 'MV-ABCD-2345' }));
    await press(button('tower.mv.new.call'));
    expect(sent('reach').pop()).toEqual(['reach', 'mv_1', 'new', AMINA]);
    // Their card is to be seen: WhatsApp stands beside the call, with what it gets by it.
    const chat = [...host.querySelectorAll('[data-call="new"] a')].find((a) => a.textContent === t('tower.mv.wa'))!;
    expect([chat.getAttribute('href'), chat.getAttribute('rel')]).toEqual(['https://wa.me/254700000907', 'noopener noreferrer']);
    expect(text()).toContain(t('tower.mv.wa.ask'));
    await cardSame();
    expect(said('end')).toEqual(end);
    for (let i = 0; i < 3; i += 1) await ask('email', false);
    expect(text()).toContain(t('tower.mv.only.wrong'));
    expect(said('end')).toEqual(end);
    expect(said('end').concat(said('start')).join(' ')).not.toMatch(/Amina|Brian|Zawadi/);

    // The second person: their own words, and first what the first one did not ask.
    row = request({ state: 'checked', checkedBy: AMINA, checkedAt: new Date().toISOString(), checks: checks({ called: { said: 'noAnswer', by: AMINA, at: AT }, card: { seen: 'office', sameName: true, sameNumber: true, by: AMINA, at: AT }, answers: [{ question: 'email', right: true, by: AMINA, at: AT }] }) });
    me = BRIAN;
    await draw();
    expect(said('start')).toEqual([t('tower.mv.say.second'), t('tower.mv.say.ref'), t('tower.mv.say.only')]);
    expect(said('end')).toEqual([t('tower.mv.say.read'), t('tower.mv.say.never')]);
    const order = [...host.querySelectorAll('[data-question]')].map((x) => x.getAttribute('data-question'));
    expect(order.length).toBeGreaterThan(1);
    expect(order[order.length - 1]).toBe('email');
    // They ask and see no card: there is no video call to make.
    await press(button('tower.mv.new.call'));
    expect(text()).not.toContain(t('tower.mv.wa'));
  });

  it('where there is nothing to ask, the second person sees the card themselves: what the first one said of it is not filled in', async () => {
    row = request({ state: 'checked', checkedBy: AMINA, checkedAt: AT, checks: checks({ questions: [], called: { said: 'noAnswer', by: AMINA, at: AT }, card: { seen: 'office', sameName: true, sameNumber: true, by: AMINA, at: '2027-01-02T07:00:00.000Z' } }) });
    me = BRIAN;
    await draw();
    expect(host.querySelector('[role="radio"][aria-checked="true"]')).toBeNull();
    await press(button('tower.mv.new.call'));
    expect(text()).toContain(t('tower.mv.wants.ownCard'));
    await choose('tower.mv.seen.video');
    await yesNo('name', true);
    await yesNo('number', true);
    await press(button('tower.mv.own.cardKeep'));
    expect(button('tower.moves.approveCta')).toBeDefined();
  });

  it('a notice opens the steps of one that waits, and what was found on one that is over', async () => {
    const show = async (rows: MoveRow[]) => {
      await act(async () => render(null, host));
      openMoving('mv_1');
      await act(async () => render(<AccountMovesScreen state={state(rows)} actions={actions} />, host));
      await settle();
    };
    await show([row]);
    expect(text()).toContain(t('tower.mv.titleOf', { ref: 'MV-ABCD-2345' }));
    row = request({ state: 'refused', decidedBy: BRIAN, decidedAt: AT, reason: 'Ask again at our office.', checkedBy: AMINA, checkedAt: AT, checks: checks({ questions: [], called: { said: 'another', by: AMINA, at: AT } }) });
    await show([row]);
    expect(document.body.textContent).toContain('Ask again at our office.');
    expect(document.body.textContent).toContain(t('tower.mv.called.another'));
  });
});
