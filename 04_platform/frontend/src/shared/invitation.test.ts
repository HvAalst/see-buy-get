// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codeFrom, codeSaid, dropInvitation, goToInvitation, heldInvitation, invitationUrl, keepInvitation, readInvitation } from './invitation';

/*
 * 2026-12-28 — THE LINK THAT ASKS FOR A CONTRACT, and the code it leaves on the phone for the app its reader comes out in: read from
 * whatever was typed or pasted, kept for thirty days for the side it is for, brought up once, and gone when it did its work.
 */
const CODE = 'ABCDEFGHJK';
const DAY = 24 * 3600 * 1000;

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('a code', () => {
  it('is read from the code itself, in halves or not, in small letters, and from the whole link pasted', () => {
    for (const given of [CODE, 'ABCDE-FGHJK', ' abcde fghjk ', 'https://seebuyget.com/invitation/?code=ABCDE-FGHJK', 'https://seebuyget.com/sw/invitation/?via=x&code=abcde%2Dfghjk#top', invitationUrl(CODE, 'https://seebuyget.com')]) expect([given, codeFrom(given)]).toEqual([given, CODE]);
    for (const none of ['', null, undefined, 'ABCDE', 'ABCDE-FGHJKL', 'https://seebuyget.com/invitation/', '%E0%A4%A']) expect([none, codeFrom(none)]).toEqual([none, null]);
  });
  it('is said in two halves, and stands so in its link, which names no language', () => {
    expect(codeSaid(CODE)).toBe('ABCDE-FGHJK');
    expect(invitationUrl('abcde-fghjk', 'https://seebuyget.com')).toBe('https://seebuyget.com/invitation/?code=ABCDE-FGHJK');
  });
});

describe('what the phone keeps', () => {
  it('the code and its kind, for the app it is for only, and never a company’s name', () => {
    keepInvitation('carrier', CODE);
    expect(heldInvitation('carrier')).toBe(CODE);
    expect(heldInvitation('contract')).toBeNull();
    expect(Object.keys(JSON.parse(localStorage.getItem('sbg.invitation')!)).sort()).toEqual(['at', 'code', 'kind']);
    dropInvitation();
    expect(heldInvitation('carrier')).toBeNull();
  });
  it('for thirty days, then no more; and nothing at all from what is not one', () => {
    keepInvitation('contract', CODE, 0);
    expect(heldInvitation('contract', 30 * DAY)).toBe(CODE);
    expect(heldInvitation('contract', 30 * DAY + 1)).toBeNull();
    for (const bad of ['nonsense', '{}', '{"kind":"contract","code":5,"at":1}', '{"kind":"contract","code":"SHORT","at":1}']) {
      localStorage.setItem('sbg.invitation', bad);
      expect([bad, heldInvitation('contract', 1)]).toEqual([bad, null]);
    }
  });
  it('calls the app to it once for each time the link is opened, and stays held after that', () => {
    expect(goToInvitation('carrier')).toBe(false);
    keepInvitation('carrier', CODE);
    expect(goToInvitation('contract')).toBe(false);
    expect(goToInvitation('carrier')).toBe(true);
    expect(goToInvitation('carrier')).toBe(false);
    expect(heldInvitation('carrier')).toBe(CODE);
    // Opened again: called again.
    keepInvitation('carrier', CODE);
    expect(goToInvitation('carrier')).toBe(true);
  });
});

describe('reading one', () => {
  it('tells an invitation from one that is not known, and from a server that was not heard', async () => {
    const view = { kind: 'carrier', state: 'open', from: 'Unga Mills', to: 'Rift Haulage', until: '2027-01-27T10:00:00.000Z' };
    const asked: string[] = [];
    const answer = (status: number, body?: unknown) => vi.stubGlobal('fetch', async (url: string) => (asked.push(String(url)), new Response(JSON.stringify(body ?? {}), { status })));
    answer(200, view);
    expect(await readInvitation(CODE)).toEqual({ view });
    expect(asked[0]).toMatch(/\/v1\/sbg\/invitations\/ABCDEFGHJK$/);
    answer(404);
    expect(await readInvitation(CODE)).toEqual({ gone: true });
    for (const s of [429, 500, 503]) {
      answer(s);
      expect([s, await readInvitation(CODE)]).toEqual([s, { away: true }]);
    }
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('no signal')));
    expect(await readInvitation(CODE)).toEqual({ away: true });
  });
});
