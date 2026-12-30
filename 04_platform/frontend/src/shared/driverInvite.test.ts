// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { driverInviteUrl, dropDriverInvite, heldDriverInvite, messageLocale, takeDriverInvite } from './driverInvite';
import { getLocale, localeChosen, setLocale } from './i18n';

/*
 * 2026-12-30 — THE LINK OF AN OFFICE TO ITS DRIVER: what is in it, what the phone keeps of it, and for how long.
 */
const at = (search: string) => history.replaceState(null, '', `/driver/${search}`);

beforeEach(() => {
  localStorage.clear();
  dropDriverInvite();
});
afterEach(() => {
  setLocale('en');
  localStorage.clear();
  dropDriverInvite();
  at('');
});

describe('the link', () => {
  it('opens the Driver app itself with the code and, where the office chose one, the language; nothing about the driver', () => {
    expect(driverInviteUrl('ABCDEFGHJK', 'sw', 'https://seebuyget.com')).toBe('https://seebuyget.com/driver/?invite=ABCDE-FGHJK&lang=sw');
    expect(driverInviteUrl('ABCDE-FGHJK', '', 'https://seebuyget.com')).toBe('https://seebuyget.com/driver/?invite=ABCDE-FGHJK');
    expect(driverInviteUrl('ABCDE-FGHJK', 'xx', 'https://seebuyget.com')).not.toContain('lang');
  });

  it('is kept as it opens, its language taken where nobody chose one here, and it leaves the address', () => {
    at('?invite=abcde-fghjk&lang=sw&go=badge');
    expect(localeChosen()).toBe(false);
    takeDriverInvite();
    expect(heldDriverInvite()).toEqual({ code: 'ABCDEFGHJK', lang: 'sw' });
    expect(getLocale()).toBe('sw');
    expect(location.search).toBe('?go=badge');
  });

  it('leaves the language somebody chose on this phone as it is', () => {
    setLocale('am');
    at('?invite=ABCDE-FGHJK&lang=sw');
    takeDriverInvite();
    expect(getLocale()).toBe('am');
    expect(heldDriverInvite()).toMatchObject({ code: 'ABCDEFGHJK' });
  });

  it('is no invitation where the code is none, and a practice round only takes the language', () => {
    at('?invite=<script>');
    takeDriverInvite();
    expect(heldDriverInvite()).toBeNull();
    expect(location.search).toBe('');

    at('?practice=first-day&lang=am');
    takeDriverInvite();
    expect(heldDriverInvite()).toBeNull();
    expect(getLocale()).toBe('am');
    expect(location.search).toContain('practice=first-day');
  });

  it('is kept for as long as one can be good, and let go of when it did its work', () => {
    const day = 24 * 3600 * 1000;
    at('?invite=ABCDE-FGHJK');
    takeDriverInvite(Date.now() - 15 * day);
    // What this page itself opened stays until the page closes; what the phone kept is over.
    expect(JSON.parse(localStorage.getItem('sbg.driverInvite')!)).toMatchObject({ code: 'ABCDEFGHJK' });
    dropDriverInvite();
    expect(heldDriverInvite()).toBeNull();
    expect(localStorage.getItem('sbg.driverInvite')).toBeNull();
    localStorage.setItem('sbg.driverInvite', JSON.stringify({ code: 'ABCDEFGHJK', at: Date.now() - 15 * day }));
    expect(heldDriverInvite()).toBeNull();
    localStorage.setItem('sbg.driverInvite', JSON.stringify({ code: 'ABCDEFGHJK', at: Date.now() - 13 * day }));
    expect(heldDriverInvite()).toEqual({ code: 'ABCDEFGHJK' });
    localStorage.setItem('sbg.driverInvite', '{broken');
    expect(heldDriverInvite()).toBeNull();
  });

  it('has its message written in the language chosen for the driver, or in the office’s own', () => {
    expect(messageLocale('sw')).toBe('sw');
    expect(messageLocale('')).toBe(getLocale());
    expect(messageLocale(undefined)).toBe(getLocale());
  });
});
