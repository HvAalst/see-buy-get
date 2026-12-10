// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { setPickedCountry } from '../../lib/sbg/pickedCountry';
import { tap, withText } from '../../shared/taps';
import { LISTING_PAGE } from '../../shared/ui/Listing';
import { BadgePhotosPanel } from './screens/QueuesScreen';
import type { BadgeDisputeRow, BadgeIdMissCounterRow, BadgeIdMissRow, BadgePhotoRow, BadgeStoppedRow, CounterFoundRow } from './queues';
import { countryNameOf } from './presence';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-05 — A BADGE PHOTO IN STAFF'S QUEUE, TAPPED THROUGH (the owner: "Improve as recommended"): what was sent — the new
 * face, then the driver's ID — beside what counters show now, and who sent it; accepted only with the ID number typed off the
 * photo (the server holds it against the number the driver signed up with); sent back only with a reason, which whoever sent
 * it is shown; nothing pressed while the row is being answered.
 */
const SENT = '2026-12-05T08:00:00.000Z';
const row = (over: Partial<BadgePhotoRow> = {}): BadgePhotoRow => ({
  did: 'did:glos:amos',
  displayName: 'Amos Kiprotich',
  badgeId: 'SBG-D-7Q2K',
  country: 'KE',
  fleetName: 'Face Fleet',
  sent: { photoRef: 'med_face', idPhotoRef: 'med_id', sentAt: SENT, sentBy: 'office', senderName: 'Face Fleet' },
  currentPhotoRef: 'med_now',
  ...over,
});

describe('a badge photo in staff’s queue', () => {
  let host: HTMLElement;
  let decide: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    // The server's rule book (what a country's law asks of an ID number) is never reached here: the law as written stands.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    decide = vi.fn(async () => undefined);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (rows: BadgePhotoRow[] | null, busyId: string | null = null) => {
    const state = { badgePhotos: rows, busyId, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, decideBadgePhoto: decide } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0], tag: 'input' | 'textarea') => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector(tag) as HTMLInputElement | HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('shows what was sent beside what counters show now, and who sent it', async () => {
    await show([row()]);
    expect(text()).toContain(t('tower.badgePhotos.title'));
    expect(text()).toContain(t('tower.badgePhotos.count', { n: 1 }));
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).toContain('SBG-D-7Q2K');
    expect(text()).toContain(`${new Date(SENT).toLocaleDateString(readerLocale())} · ${t('tower.badgePhotos.byOffice', { fleet: 'Face Fleet' })}`);
    expect(text()).toContain(t('tower.badgePhotos.whatWasSent', { n: 2 }));
    expect(text()).toContain(t('tower.badgePhotos.shownNow', { n: 1 }));
    // A courier's own, with no photo shown at counters yet: said as theirs, and nothing to set it beside.
    await show([row({ fleetName: undefined, sent: { photoRef: 'med_face', idPhotoRef: 'med_id', sentAt: SENT, sentBy: 'driver' }, currentPhotoRef: undefined })]);
    expect(text()).toContain(t('tower.badgePhotos.byDriver'));
    expect(text()).not.toContain(t('tower.badgePhotos.shownNow', { n: 1 }));
  });

  it('accepts only with the ID number typed off the photo — trimmed, and never spaces alone', async () => {
    await show([row()]);
    expect(button('tower.badgePhotos.accept')?.disabled).toBe(true);
    await tap(button('tower.badgePhotos.accept'));
    expect(decide).not.toHaveBeenCalled();
    const idField = fieldOf('tower.badgePhotos.idNumberLabel', 'input');
    expect(idField?.getAttribute('autocomplete')).toBe('off');
    await typeInto(idField, '   ');
    expect(button('tower.badgePhotos.accept')?.disabled).toBe(true);
    await typeInto(idField, '  ID-778899 ');
    expect(button('tower.badgePhotos.accept')?.disabled).toBe(false);
    await tap(button('tower.badgePhotos.accept'));
    expect(decide).toHaveBeenCalledTimes(1);
    expect(decide).toHaveBeenCalledWith('did:glos:amos', { accepted: true, idNumber: 'ID-778899' });
  });

  it('2026-12-05 — a driver who works in the Netherlands: the card’s own number, never the BSN; another country’s card, ticked, is sent as said', async () => {
    await show([row()]);
    expect(text()).not.toContain(t('common.idNumber.noBsn'));
    await show([row({ workCountry: 'NL' })]);
    expect(text()).toContain(t('common.idNumber.noBsn'));
    const idField = fieldOf('tower.badgePhotos.idNumberLabel', 'input');
    await typeInto(idField, '111222333');
    // Shaped like a BSN: asked at once whether it is a card from another country, and sent unticked as typed.
    const box = () => host.querySelector<HTMLInputElement>('label.cfield--check input[type="checkbox"]');
    expect(box()?.closest('label')?.textContent).toContain(t('common.idNumber.foreign'));
    expect(box()?.checked).toBe(false);
    await tap(button('tower.badgePhotos.accept'));
    expect(decide).toHaveBeenLastCalledWith('did:glos:amos', { accepted: true, idNumber: '111222333' });
    await act(async () => {
      box()!.click();
    });
    expect(box()?.checked).toBe(true);
    await tap(button('tower.badgePhotos.accept'));
    expect(decide).toHaveBeenLastCalledWith('did:glos:amos', { accepted: true, idNumber: '111222333', foreignDocument: true });
  });

  it('sends back only with a reason, which whoever sent it is shown', async () => {
    await show([row()]);
    expect(fieldOf('tower.badgePhotos.whyLabel', 'textarea')).toBeFalsy();
    expect(button('tower.badgePhotos.notIt')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.notIt'));
    expect(button('tower.badgePhotos.notIt')?.getAttribute('aria-expanded')).toBe('true');
    expect(button('tower.badgePhotos.sendBack')?.disabled).toBe(true);
    await tap(button('tower.badgePhotos.sendBack'));
    expect(decide).not.toHaveBeenCalled();
    await typeInto(fieldOf('tower.badgePhotos.whyLabel', 'textarea'), ' The face is not the face on the ID. ');
    await tap(button('tower.badgePhotos.sendBack'));
    expect(decide).toHaveBeenCalledWith('did:glos:amos', { accepted: false, reason: 'The face is not the face on the ID.' });
    // Changed their mind: the reason folds away again.
    await tap(button('tower.badgePhotos.notIt'));
    expect(fieldOf('tower.badgePhotos.whyLabel', 'textarea')).toBeFalsy();
  });

  it('presses nothing while the row is being answered', async () => {
    await show([row()], 'did:glos:amos');
    expect(button('tower.badgePhotos.accept')?.disabled).toBe(true);
    expect(button('tower.badgePhotos.notIt')?.disabled).toBe(true);
    expect(fieldOf('tower.badgePhotos.idNumberLabel', 'input')?.disabled).toBe(true);
  });

  it('says none are waiting, and that the list is still being read', async () => {
    await show([]);
    expect(text()).toContain(t('tower.badgePhotos.none'));
    await show(null);
    expect(text()).toContain(t('tower.queues.loading'));
    expect(text()).not.toContain(t('tower.badgePhotos.none'));
  });

  it('stands on the approvals screen, beside the riders’ ID photos — and is counted wherever the screen’s number is', () => {
    const src = readFileSync(join(__dirname, 'screens', 'QueuesScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toMatch(/<RiderIdsPanel state=\{state\} actions=\{actions\} \/>\s*<BadgePhotosPanel state=\{state\} actions=\{actions\} \/>/);
    // The number beside "Joining the network" in the menu, and the line at the top: both count a badge photo waiting.
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8');
    const counted = app.match(/joiningWaiting\([^)]*\)/g) ?? [];
    expect(counted.length).toBeGreaterThanOrEqual(2);
    // 2026-12-05 — and a badge photo a driver said is not them, off every counter until one of us decides; 2026-12-06 — and a
    // driver whose ID numbers at counters were not theirs, until one of us has looked into it; and a shop or hub where they
    // were not the driver's for five or more drivers in a day, likewise. 2026-12-10 — and an approved shop or hub whose address changed.
    for (const call of counted) expect(call).toMatch(/, state\.badgePhotos, state\.badgeDisputes, state\.badgeIdMisses, state\.badgeIdMissCounters, state\.addressChanges\)$/);
  });
});

/*
 * 2026-12-05 — "THIS IS NOT ME", A PHOTO TAKEN OFF, A RENEWED CARD, TAPPED THROUGH (the owner: "build in the order as
 * recommended", the fourth of the five): a driver who said the photo counters showed is not them is listed with that photo and
 * the day; it is put back or taken off only with a reason, the driver and their office shown it; a driver is found by their
 * badge number and the photo counters show taken off with a reason; a renewed card's number is read by one of us and read
 * again by another, nobody shown the number another typed.
 */
describe('a badge photo said not to be the driver, taken off, or a renewed card', () => {
  let host: HTMLElement;
  let takeOff: ReturnType<typeof vi.fn>;
  let putBack: ReturnType<typeof vi.fn>;
  let find: ReturnType<typeof vi.fn>;
  let renewed: ReturnType<typeof vi.fn>;
  let reach: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  // Shown since November, said not to be them on the day the queue is read: the day said is the day they said it.
  const DISPUTED: BadgeDisputeRow = { did: 'did:glos:neema', displayName: 'Neema Wanjiru', badgeId: 'DRV-1A2B3C4D', fleetName: 'Face Fleet', disputed: { photoRef: 'med_said', addedAt: '2026-11-20T08:00:00.000Z', saidAt: SENT } };
  const REFUSED = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'This driver has not said a badge photo is not them: there is nothing to put back', retryable: false };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    takeOff = vi.fn(async () => null);
    putBack = vi.fn(async () => null);
    find = vi.fn(async () => ({ items: [] }));
    renewed = vi.fn(async () => null);
    reach = vi.fn(async () => ({ who: 'driver', held: true, phone: '+254 712 345 678' }));
    history = vi.fn(async () => []);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (over: { rows?: BadgePhotoRow[]; disputes?: BadgeDisputeRow[] | null; busyId?: string | null } = {}) => {
    const state = { badgePhotos: over.rows ?? [], badgeDisputes: over.disputes === undefined ? [DISPUTED] : over.disputes, busyId: over.busyId ?? null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, decideBadgePhoto: vi.fn(async () => null), takeOffBadgePhoto: takeOff, putBackBadgePhoto: putBack, findBadgePhoto: find, readRenewedId: renewed, badgePhotoReach: reach, badgePhotoHistory: history } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0], tag: 'input' | 'textarea') => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector(tag) as HTMLInputElement | HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('lists the drivers who said the photo is not them: who, the day, the photo counters showed — and nothing when there are none', async () => {
    await show();
    expect(text()).toContain(t('tower.badgePhotos.disputesTitle', { n: 1 }));
    expect(text()).toContain(t('tower.badgePhotos.disputesLede'));
    expect(text()).toContain('Neema Wanjiru');
    expect(text()).toContain('DRV-1A2B3C4D · Face Fleet');
    expect(text()).toContain(t('tower.badgePhotos.disputedOn', { date: new Date(SENT).toLocaleDateString(readerLocale()) }));
    expect(text()).toContain(t('tower.badgePhotos.disputedPhoto'));
    await show({ disputes: [] });
    expect(text()).not.toContain(t('tower.badgePhotos.disputesTitle', { n: 0 }));
    expect(button('tower.badgePhotos.putBackAsk')).toBeUndefined();
    await show({ disputes: null });
    expect(button('tower.badgePhotos.putBackAsk')).toBeUndefined();
  });

  it('puts it back, or takes it off, only with a reason — trimmed — and folds away once done', async () => {
    await show();
    expect(fieldOf('tower.badgePhotos.putBackWhy', 'textarea')).toBeFalsy();
    // Opened and closed again: nothing asked.
    await tap(button('tower.badgePhotos.putBackAsk'));
    await tap(button('tower.badgePhotos.putBackAsk'));
    expect(fieldOf('tower.badgePhotos.putBackWhy', 'textarea')).toBeFalsy();
    expect(button('tower.badgePhotos.putBackAsk')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.putBackAsk'));
    expect(button('tower.badgePhotos.putBackAsk')?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(t('tower.badgePhotos.reasonShown'));
    expect(button('tower.badgePhotos.putBackDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.putBackWhy', 'textarea'), '   ');
    expect(button('tower.badgePhotos.putBackDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.putBackWhy', 'textarea'), ' We called the driver: it is them ');
    await tap(button('tower.badgePhotos.putBackDo'));
    expect(putBack).toHaveBeenCalledWith('did:glos:neema', 'We called the driver: it is them');
    expect(takeOff).not.toHaveBeenCalled();
    expect(fieldOf('tower.badgePhotos.putBackWhy', 'textarea')).toBeFalsy();
    // The other way: its own words, its own act.
    await tap(button('tower.badgePhotos.takeOffAsk'));
    expect(fieldOf('tower.badgePhotos.takeOffWhy', 'textarea')?.value).toBe('');
    await typeInto(fieldOf('tower.badgePhotos.takeOffWhy', 'textarea'), 'Not the driver: their office says so');
    await tap(button('tower.badgePhotos.takeOff'));
    expect(takeOff).toHaveBeenCalledWith('did:glos:neema', 'Not the driver: their office says so');
  });

  it('a refusal is said on the row, which stays open with the reason', async () => {
    putBack = vi.fn(async () => REFUSED);
    await show();
    await tap(button('tower.badgePhotos.putBackAsk'));
    await typeInto(fieldOf('tower.badgePhotos.putBackWhy', 'textarea'), 'It is them');
    await tap(button('tower.badgePhotos.putBackDo'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(REFUSED.detail);
    expect(fieldOf('tower.badgePhotos.putBackWhy', 'textarea')?.value).toBe('It is them');
  });

  it('presses nothing on a row being answered', async () => {
    await show({ busyId: 'did:glos:neema' });
    expect(button('tower.badgePhotos.putBackAsk')?.disabled).toBe(true);
    expect(button('tower.badgePhotos.takeOffAsk')?.disabled).toBe(true);
  });

  /*
   * 2026-12-06 — THE CALL BUTTON (the owner: "fixthe recommended weaknesses", the third of the five): a courier is called
   * themselves, a fleet's driver through their office; the number is asked only when the button is pressed, and handed to the
   * phone or computer as a call link, never printed.
   */
  const callLink = () => withText(host, 'a', t('tower.badgePhotos.callNow')) as HTMLAnchorElement | undefined;

  it('calls a courier themselves: the number asked only when pressed, then dialled from a call link, never printed', async () => {
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    // Nothing asked by the list itself: the number is looked up when somebody presses, one driver at a time.
    expect(reach).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.badgePhotos.callDriverNote'));
    expect(button('tower.badgePhotos.callOffice')).toBeUndefined();
    expect(host.querySelector('a[href^="tel:"]')).toBeNull();
    await tap(button('tower.badgePhotos.callDriver'));
    expect(reach).toHaveBeenCalledTimes(1);
    expect(reach).toHaveBeenCalledWith('did:glos:neema');
    // A call link the person presses, with the number as the phone app takes it — and nowhere on the screen.
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
    expect(text()).not.toMatch(/712|345 ?678/);
    expect(text()).toContain(t('tower.badgePhotos.callNowNote'));
    expect(text()).not.toContain(t('tower.badgePhotos.callDriverNote'));
    expect(button('tower.badgePhotos.callDriver')).toBeUndefined();
    // Gone with the row: the list read again without them, then with them, asks again.
    await show({ disputes: [] });
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.callDriver')?.disabled).toBe(false);
  });

  it('a fleet’s driver is called through their office; with no number held, the row says nobody can be called', async () => {
    reach = vi.fn(async () => ({ who: 'office', held: false }));
    await show({ disputes: [{ ...DISPUTED, reach: 'office' }] });
    expect(button('tower.badgePhotos.callDriver')).toBeUndefined();
    expect(text()).toContain(t('tower.badgePhotos.callOfficeNote'));
    await tap(button('tower.badgePhotos.callOffice'));
    expect(callLink()).toBeUndefined();
    expect(text()).toContain(t('tower.badgePhotos.callNoneOffice'));
    // Asked once: pressing again would only say it again.
    expect(button('tower.badgePhotos.callOffice')?.disabled).toBe(true);
    // A courier with no phone on record: said in their own words.
    reach = vi.fn(async () => ({ who: 'driver', held: false }));
    await show({ disputes: [] });
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(text()).toContain(t('tower.badgePhotos.callNoneDriver'));
    expect(callLink()).toBeUndefined();
  });

  it('a refusal is said on the row, and the button can be pressed again', async () => {
    reach = vi.fn(async () => ({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Nothing about this driver waits for staff: no badge photo after “This is not me”, and no ID numbers that were not theirs. There is nobody to call about it', retryable: false }));
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Nothing about this driver waits for staff: no badge photo after “This is not me”, and no ID numbers that were not theirs. There is nobody to call about it');
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.callDriver')?.disabled).toBe(false);
    reach.mockResolvedValueOnce({ who: 'driver', held: true, phone: '+254712345678' });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(reach).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
  });

  it('presses once while the number is being asked', async () => {
    let answer: (v: unknown) => void = () => undefined;
    reach = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(button('tower.badgePhotos.callDriver')?.disabled).toBe(true);
    await tap(button('tower.badgePhotos.callDriver'));
    expect(reach).toHaveBeenCalledTimes(1);
    await act(async () => answer({ who: 'driver', held: true, phone: '+254712345678' }));
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
  });

  // 2026-12-06 — the owner: "fix 3 and 4", the fourth: a computer with no app for calls opens nothing at "Call now".
  it('on a computer, says what to do when nothing opens; on a phone, which always has an app for calls, it does not', async () => {
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    // Nothing said before there is a number to call.
    expect(text()).not.toContain(t('tower.badgePhotos.callNowDesk'));
    await tap(button('tower.badgePhotos.callDriver'));
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
    expect(text()).toContain(t('tower.badgePhotos.callNowDesk'));
    // Nobody to call: nothing to open, so nothing said of it.
    reach = vi.fn(async () => ({ who: 'driver', held: false }));
    await show({ disputes: [] });
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(text()).toContain(t('tower.badgePhotos.callNoneDriver'));
    expect(text()).not.toContain(t('tower.badgePhotos.callNowDesk'));
    // An Android phone, an iPhone, and an iPad (which says it is a Mac, with a touch screen): never.
    reach = vi.fn(async () => ({ who: 'driver', held: true, phone: '+254712345678' }));
    const phones = [
      ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36', 5],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', 5],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', 5],
    ] as const;
    for (const [ua, touches] of phones) {
      const agent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
      const points = vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(touches);
      await show({ disputes: [] });
      await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
      await tap(button('tower.badgePhotos.callDriver'));
      expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
      expect(text()).toContain(t('tower.badgePhotos.callNowNote'));
      expect(text()).not.toContain(t('tower.badgePhotos.callNowDesk'));
      agent.mockRestore();
      points.mockRestore();
    }
    // A Mac with no touch screen is a computer: said again.
    const mac = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(phones[2][0]);
    await show({ disputes: [] });
    await show({ disputes: [{ ...DISPUTED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(text()).toContain(t('tower.badgePhotos.callNowDesk'));
    mac.mockRestore();
  });

  /*
   * 2026-12-06 — A DRIVER'S BADGE PHOTO HISTORY (the owner: "fixthe recommended weaknesses", the fifth of the five): asked when
   * History is opened, for that driver, and read again on every opening; each step in words, newest first, with who did it and
   * why; held by the row alone.
   */
  const STEPS = [
    { act: 'takenOff', at: '2026-12-06T12:00:00.000Z', who: 'staff', by: 'Amina', reason: 'Somebody else’s face', disputed: true },
    { act: 'called', at: '2026-12-06T11:00:00.000Z', who: 'staff', by: 'Brian', reach: 'office' },
    { act: 'notMe', at: '2026-12-06T10:00:00.000Z', who: 'driver' },
    { act: 'sentBack', at: '2026-12-05T09:00:00.000Z', who: 'staff', by: 'Brian', reason: 'Two different people' },
    { act: 'sent', at: '2026-12-05T08:00:00.000Z', who: 'office', by: 'Face Fleet' },
    { act: 'withPapers', at: '2026-11-20T08:00:00.000Z' },
  ];
  const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

  it('a driver’s history: asked only when opened, for that driver; each step in words, newest first, with who and why; read again on each opening', async () => {
    history = vi.fn(async () => STEPS);
    await show();
    expect(history).not.toHaveBeenCalled();
    expect(text()).not.toContain(t('tower.badgePhotos.historyNote'));
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledTimes(1);
    expect(history).toHaveBeenCalledWith('did:glos:neema');
    expect(button('tower.badgePhotos.history')?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(t('tower.badgePhotos.historyNote'));
    const said = [
      t('tower.badgePhotos.step.takenOffDisputed'),
      t('tower.badgePhotos.historyBy', { by: 'Amina' }),
      t('tower.badgePhotos.historyWhy', { reason: 'Somebody else’s face' }),
      t('tower.badgePhotos.step.calledOffice'),
      t('tower.badgePhotos.step.notMe'),
      t('tower.badgePhotos.step.sentBack'),
      t('tower.badgePhotos.historyWhy', { reason: 'Two different people' }),
      t('tower.badgePhotos.step.sentOffice'),
      t('tower.badgePhotos.historyBy', { by: 'Face Fleet' }),
      t('tower.badgePhotos.step.withPapers'),
    ];
    for (const words of said) expect(text()).toContain(words);
    // Newest first, as the server wrote it, with the day and the hour of each step.
    expect(text().indexOf(t('tower.badgePhotos.step.takenOffDisputed'))).toBeLessThan(text().indexOf(t('tower.badgePhotos.step.withPapers')));
    for (const s of STEPS) expect(text()).toContain(shownAt(s.at));
    // The driver said it themselves: nobody named.
    expect(text()).not.toContain(t('tower.badgePhotos.historyBy', { by: 'undefined' }));
    // Closed: gone, and nothing asked. Opened again: read again, as something may have happened since.
    await tap(button('tower.badgePhotos.history'));
    expect(text()).not.toContain(t('tower.badgePhotos.historyNote'));
    expect(text()).not.toContain(t('tower.badgePhotos.step.notMe'));
    expect(history).toHaveBeenCalledTimes(1);
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledTimes(2);
  });

  it('every kind of step in its own words', async () => {
    history = vi.fn(async () => [
      { act: 'sent', at: SENT, who: 'driver' },
      { act: 'accepted', at: SENT, who: 'staff', by: 'Amina' },
      { act: 'takenOff', at: SENT, who: 'staff', by: 'Amina', reason: 'Old photo' },
      { act: 'putBack', at: SENT, who: 'staff', by: 'Brian', reason: 'It is them' },
      { act: 'renewedRead', at: SENT, who: 'staff', by: 'Amina' },
      { act: 'renewedRecorded', at: SENT, who: 'staff', by: 'Brian' },
      { act: 'called', at: SENT, who: 'staff', by: 'Amina', reach: 'driver' },
    ]);
    await show();
    await tap(button('tower.badgePhotos.history'));
    for (const key of ['sentDriver', 'accepted', 'takenOff', 'putBack', 'renewedRead', 'renewedRecorded', 'calledDriver'] as const) expect(text()).toContain(t(`tower.badgePhotos.step.${key}`));
    // Not the words of the other kind of the same step.
    for (const key of ['sentOffice', 'takenOffDisputed', 'calledOffice'] as const) expect(text()).not.toContain(t(`tower.badgePhotos.step.${key}`));
  });

  it('none yet is said; while it is read, so; a refusal is said on the row; an answer to an older opening is dropped', async () => {
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.badgePhotos.historyNone'));
    // A refusal, said on the row, and gone once a later reading answers.
    history.mockResolvedValueOnce({ code: 'NOT_FOUND', status: 404, title: 'NOT_FOUND', detail: 'No driver did:glos:neema', retryable: false });
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('No driver did:glos:neema');
    // 2026-12-07 — and what the opening before read is not left beside it, saying "none".
    expect(text()).not.toContain(t('tower.badgePhotos.historyNone'));
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    // Two openings, answered in the wrong order: the later opening's answer stands.
    const answers: Array<(v: unknown) => void> = [];
    history = vi.fn(() => new Promise((resolve) => answers.push(resolve)));
    await show({ disputes: [] });
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.queues.loading'));
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    await act(async () => answers[1]([{ act: 'notMe', at: SENT, who: 'driver' }]));
    await act(async () => answers[0]([{ act: 'withPapers', at: SENT }]));
    expect(text()).toContain(t('tower.badgePhotos.step.notMe'));
    expect(text()).not.toContain(t('tower.badgePhotos.step.withPapers'));
  });

  it('on a photo waiting, and on a driver found by their badge number, too: each asks for its own driver', async () => {
    history = vi.fn(async () => [{ act: 'sent', at: SENT, who: 'office', by: 'Face Fleet' }]);
    await show({ rows: [row()], disputes: [] });
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledWith('did:glos:amos');
    expect(text()).toContain(t('tower.badgePhotos.step.sentOffice'));
    const found = { did: 'did:glos:baraka', displayName: 'Baraka Mwangi', badgeId: 'DRV-0A1B2C3D', portrait: { photoRef: 'med_now', addedAt: SENT } };
    find = vi.fn(async () => ({ items: [found] }));
    await show({ disputes: [] });
    expect(button('tower.badgePhotos.history')).toBeUndefined();
    await typeInto(fieldOf('tower.badgePhotos.findLabel', 'input'), 'DRV-0A1B2C3D');
    await tap(button('tower.badgePhotos.find'));
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenLastCalledWith('did:glos:baraka');
  });

  it('finds a driver by their badge number, and takes the photo counters show off only with a reason', async () => {
    const found = { did: 'did:glos:amos', displayName: 'Amos Kiprotich', badgeId: 'DRV-0A1B2C3D', fleetName: 'Face Fleet', portrait: { photoRef: 'med_now', addedAt: SENT } };
    find = vi.fn(async () => ({ items: [found] }));
    await show({ disputes: [] });
    expect(text()).toContain(t('tower.badgePhotos.findTitle'));
    expect(button('tower.badgePhotos.find')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.findLabel', 'input'), ' 0a1b2c3d ');
    await tap(button('tower.badgePhotos.find'));
    expect(find).toHaveBeenCalledWith('0a1b2c3d');
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).toContain(t('tower.badgePhotos.shownNow'));
    expect(button('tower.badgePhotos.takeOff')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.takeOffWhy', 'textarea'), ' A counter says the face is not the driver ');
    await tap(button('tower.badgePhotos.takeOff'));
    expect(takeOff).toHaveBeenCalledWith('did:glos:amos', 'A counter says the face is not the driver');
    // What it came to, read again.
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('finds with the Enter key too, as typed — and the field keeps the focus while it looks: read-only, never disabled', async () => {
    let answer: (found: { items: [] }) => void = () => undefined;
    find = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    await show({ disputes: [] });
    const field = fieldOf('tower.badgePhotos.findLabel', 'input') as HTMLInputElement;
    await typeInto(field, 'DRV-0A1B2C3D');
    field.focus();
    await act(async () => {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(find).toHaveBeenCalledWith('DRV-0A1B2C3D');
    // 2026-12-08 — a disabled field drops the focus the Enter key was pressed in.
    expect(field.disabled).toBe(false);
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
    await act(async () => answer({ items: [] }));
    expect(field.readOnly).toBe(false);
    expect(text()).toContain(t('tower.badgePhotos.findNone', { badge: 'DRV-0A1B2C3D' }));
  });

  it('says no driver has that badge; one said not to be them, one taken off and why, and one with no photo — with nothing to take off', async () => {
    await show({ disputes: [] });
    await typeInto(fieldOf('tower.badgePhotos.findLabel', 'input'), 'DRV-00000000');
    await tap(button('tower.badgePhotos.find'));
    expect(text()).toContain(t('tower.badgePhotos.findNone', { badge: 'DRV-00000000' }));
    const base = { did: 'did:glos:amos', displayName: 'Amos Kiprotich', badgeId: 'DRV-0A1B2C3D' };
    for (const [row, words] of [
      [{ ...base, disputed: { photoRef: 'med_said', addedAt: SENT, saidAt: SENT } }, t('tower.badgePhotos.foundDisputed')],
      [{ ...base, takenOff: { reason: 'Somebody else’s face', at: SENT } }, t('tower.badgePhotos.foundTakenOff', { date: new Date(SENT).toLocaleDateString(readerLocale()), reason: 'Somebody else’s face' })],
      [base, t('tower.badgePhotos.foundNothing')],
    ] as const) {
      find = vi.fn(async () => ({ items: [row] }));
      await show({ disputes: [] });
      await typeInto(fieldOf('tower.badgePhotos.findLabel', 'input'), 'DRV-0A1B2C3D');
      await tap(button('tower.badgePhotos.find'));
      expect(text()).toContain(words);
      expect(button('tower.badgePhotos.takeOff')).toBeUndefined();
    }
    // A photo kept after the driver said it is not them: why, beside it — and it can still be taken off.
    find = vi.fn(async () => ({ items: [{ ...base, portrait: { photoRef: 'med_now', addedAt: SENT, upheld: { reason: 'Their office confirmed it', at: SENT } } }] }));
    await show({ disputes: [] });
    await typeInto(fieldOf('tower.badgePhotos.findLabel', 'input'), 'DRV-0A1B2C3D');
    await tap(button('tower.badgePhotos.find'));
    expect(text()).toContain(t('tower.badgePhotos.foundKept', { reason: 'Their office confirmed it' }));
    expect(button('tower.badgePhotos.takeOff')).toBeDefined();
  });

  it('a renewed card: read with the number typed off the photo; once read, another reads it again — or puts theirs in its place', async () => {
    await show({ rows: [row()], disputes: [] });
    expect(button('tower.badgePhotos.renewedRead')).toBeUndefined();
    // Opened and closed again: nothing said.
    await tap(button('tower.badgePhotos.renewedAsk'));
    await tap(button('tower.badgePhotos.renewedAsk'));
    expect(text()).not.toContain(t('tower.badgePhotos.renewedLede'));
    expect(button('tower.badgePhotos.renewedAsk')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.renewedAsk'));
    expect(text()).toContain(t('tower.badgePhotos.renewedLede'));
    expect(button('tower.badgePhotos.renewedRead')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.idNumberLabel', 'input'), ' NX4B7K2P9 ');
    await tap(button('tower.badgePhotos.renewedRead'));
    expect(renewed).toHaveBeenCalledWith('did:glos:amos', 'read', 'NX4B7K2P9', undefined);
    // Read by me: somebody else reads it; I may only put a new reading of mine in its place.
    await show({ rows: [row({ renewedId: { at: SENT, by: 'Amina Otieno', mine: true } })], disputes: [] });
    expect(text()).toContain(t('tower.badgePhotos.renewedMine', { date: new Date(SENT).toLocaleDateString(readerLocale()) }));
    expect(button('tower.badgePhotos.renewedConfirm')).toBeUndefined();
    // Mistyped? My own reading put again, in place of the last.
    await tap(button('tower.badgePhotos.renewedReadAgain'));
    expect(renewed).toHaveBeenLastCalledWith('did:glos:amos', 'read', 'NX4B7K2P9', undefined);
    // Read by somebody else: who, and when — never the number they typed.
    await show({ rows: [row({ renewedId: { at: SENT, by: 'Brian Mwangi', mine: false } })], disputes: [] });
    expect(text()).toContain(t('tower.badgePhotos.renewedTheirs', { by: 'Brian Mwangi', date: new Date(SENT).toLocaleDateString(readerLocale()) }));
    expect(button('tower.badgePhotos.renewedReplace')).toBeUndefined();
    await typeInto(fieldOf('tower.badgePhotos.idNumberLabel', 'input'), 'NX4B7K2P8');
    renewed.mockResolvedValueOnce({ code: 'INVALID_INPUT', status: 400, title: 'INVALID_INPUT', detail: 'That is not the number the first member of staff read.', retryable: false, params: { field: 'idNumber', differs: true } });
    await tap(button('tower.badgePhotos.renewedConfirm'));
    expect(renewed).toHaveBeenLastCalledWith('did:glos:amos', 'confirm', 'NX4B7K2P8', undefined);
    // Another number than the first: this reading may take its place.
    await tap(button('tower.badgePhotos.renewedReplace'));
    expect(renewed).toHaveBeenLastCalledWith('did:glos:amos', 'read', 'NX4B7K2P8', undefined);
  });

  it('a renewed card of a driver who works in the Netherlands: another country’s card, ticked, is read as said', async () => {
    await show({ rows: [row({ workCountry: 'NL' })], disputes: [] });
    await typeInto(fieldOf('tower.badgePhotos.idNumberLabel', 'input'), '111222333');
    await act(async () => {
      host.querySelector<HTMLInputElement>('label.cfield--check input[type="checkbox"]')!.click();
    });
    await tap(button('tower.badgePhotos.renewedAsk'));
    await tap(button('tower.badgePhotos.renewedRead'));
    expect(renewed).toHaveBeenLastCalledWith('did:glos:amos', 'read', '111222333', true);
  });
});

/*
 * 2026-12-06 — ID NUMBERS TYPED AT COUNTERS THAT WERE NOT THE DRIVER'S, TAPPED THROUGH (the owner: "fix 3 and 4", the third):
 * a driver listed with how many, since when and where each was typed — a shop or hub by its name, SeeBuyGet staff, or a
 * counter not named — never a number; the history beside it; taken off the list only with what was found, trimmed.
 */
describe('ID numbers typed at counters that were not the driver’s', () => {
  let host: HTMLElement;
  let seen: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  const SINCE = '2026-12-06T08:00:00.000Z';
  const MISSED: BadgeIdMissRow = {
    did: 'did:glos:otieno',
    displayName: 'Otieno Odhiambo',
    badgeId: 'DRV-5E6F7A8B',
    fleetName: 'Miss Fleet',
    misses: {
      count: 3,
      since: SINCE,
      toldAt: '2026-12-06T11:00:00.000Z',
      places: [{ at: SINCE, name: 'Mawe Shop' }, { at: '2026-12-06T10:00:00.000Z', staff: true }, { at: '2026-12-06T11:00:00.000Z' }],
    },
  };
  const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    seen = vi.fn(async () => null);
    newCode = vi.fn(async () => null);
    history = vi.fn(async () => []);
    reach = vi.fn(async () => ({ who: 'driver', held: true, phone: '+254 712 345 678' }));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  let newCode: ReturnType<typeof vi.fn>;
  let reach: ReturnType<typeof vi.fn>;
  const show = async (over: { misses?: BadgeIdMissRow[] | null; busyId?: string | null } = {}) => {
    const state = { badgePhotos: [], badgeDisputes: [], badgeIdMisses: over.misses === undefined ? [MISSED] : over.misses, busyId: over.busyId ?? null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, badgeIdMissesSeen: seen, badgeNewCode: newCode, badgePhotoHistory: history, badgePhotoReach: reach, findBadgePhoto: vi.fn(async () => ({ items: [] })) } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('lists the driver: who, how many since when, and where each was typed with when — never a number; nothing when there are none', async () => {
    await show();
    expect(text()).toContain(t('tower.badgePhotos.idMisses.title', { n: 1 }));
    expect(text()).toContain(t('tower.badgePhotos.idMisses.lede'));
    expect(text()).toContain('Otieno Odhiambo');
    expect(text()).toContain('DRV-5E6F7A8B · Miss Fleet');
    expect(text()).toContain(t('tower.badgePhotos.idMisses.count', { count: 3, date: new Date(SINCE).toLocaleDateString(readerLocale()) }));
    expect(text()).toContain(t('tower.badgePhotos.idMisses.typedAt'));
    const places = [...host.querySelectorAll('.twr-checklist li')].map((li) => li.textContent ?? '');
    expect(places).toEqual([
      `Mawe Shop · ${shownAt(SINCE)}`,
      `${t('tower.badgePhotos.idMisses.atStaff')} · ${shownAt('2026-12-06T10:00:00.000Z')}`,
      `${t('tower.badgePhotos.idMisses.atUnknown')} · ${shownAt('2026-12-06T11:00:00.000Z')}`,
    ]);
    // Its history is beside it, asked only when opened.
    expect(history).not.toHaveBeenCalled();
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledWith('did:glos:otieno');
    await show({ misses: [] });
    expect(text()).not.toContain(t('tower.badgePhotos.idMisses.title', { n: 0 }));
    expect(button('tower.badgePhotos.idMisses.seenAsk')).toBeUndefined();
    await show({ misses: null });
    expect(button('tower.badgePhotos.idMisses.seenAsk')).toBeUndefined();
  });

  it('is taken off the list only with what was found — trimmed — and folds away once done; a refusal is said on the row', async () => {
    await show();
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    // Opened and closed again: nothing asked.
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(t('tower.badgePhotos.idMisses.seenNote'));
    expect(button('tower.badgePhotos.idMisses.seenDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.idMisses.seenWhy'), '   ');
    expect(button('tower.badgePhotos.idMisses.seenDo')?.disabled).toBe(true);
    // Refused: said on the row, the words kept.
    seen.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Nothing waits about this driver’s ID numbers: somebody has looked into it already', retryable: false });
    await typeInto(fieldOf('tower.badgePhotos.idMisses.seenWhy'), ' Called the shop: another driver was in front of them. ');
    await tap(button('tower.badgePhotos.idMisses.seenDo'));
    expect(seen).toHaveBeenCalledWith('did:glos:otieno', 'Called the shop: another driver was in front of them.');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Nothing waits about this driver’s ID numbers: somebody has looked into it already');
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')?.value).toBe(' Called the shop: another driver was in front of them. ');
    // Done: folded away, the words gone.
    await tap(button('tower.badgePhotos.idMisses.seenDo'));
    expect(seen).toHaveBeenCalledTimes(2);
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')?.value).toBe('');
  });

  it('nothing is pressed while the row is being answered', async () => {
    await show({ busyId: 'did:glos:otieno' });
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.disabled).toBe(true);
    expect(button('tower.badgePhotos.idMisses.newCodeAsk')?.disabled).toBe(true);
  });

  // 2026-12-06 — the owner: "fix as recommended", the third: a badge that may be in the wrong hands stops at once.
  it('gives the badge a new code only with why — trimmed — and folds away once done; a refusal is said on the row', async () => {
    await show();
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')).toBeFalsy();
    await tap(button('tower.badgePhotos.idMisses.newCodeAsk'));
    expect(button('tower.badgePhotos.idMisses.newCodeAsk')?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(t('tower.badgePhotos.idMisses.newCodeNote'));
    expect(button('tower.badgePhotos.idMisses.newCodeDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.idMisses.newCodeWhy'), '   ');
    expect(button('tower.badgePhotos.idMisses.newCodeDo')?.disabled).toBe(true);
    // One at a time: "Looked into" folds the new code's field away, and its words are kept for when it opens again.
    await typeInto(fieldOf('tower.badgePhotos.idMisses.newCodeWhy'), ' Three numbers at two shops were not theirs. ');
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')).toBeFalsy();
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')?.value).toBe('');
    expect(button('tower.badgePhotos.idMisses.newCodeAsk')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.idMisses.newCodeAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')?.value).toBe(' Three numbers at two shops were not theirs. ');
    // Refused — the driver is not on shift — said on the row, the words kept.
    newCode.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'This driver is not on shift, so no badge code is running: their next shift starts with a new code of its own', retryable: false });
    await tap(button('tower.badgePhotos.idMisses.newCodeDo'));
    expect(newCode).toHaveBeenCalledWith('did:glos:otieno', 'Three numbers at two shops were not theirs.');
    expect(seen).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('This driver is not on shift, so no badge code is running: their next shift starts with a new code of its own');
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')?.value).toBe(' Three numbers at two shops were not theirs. ');
    // Done: folded away, the words gone.
    await tap(button('tower.badgePhotos.idMisses.newCodeDo'));
    expect(newCode).toHaveBeenCalledTimes(2);
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')).toBeFalsy();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await tap(button('tower.badgePhotos.idMisses.newCodeAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.newCodeWhy')?.value).toBe('');
  });

  it('says on the row when, and by whom, the badge was given a new code — or when only, with no name kept', async () => {
    const at = '2026-12-06T12:30:00.000Z';
    await show({ misses: [{ ...MISSED, misses: { ...MISSED.misses, newCode: { at, by: 'Juma Mwangi' } } }] });
    expect(text()).toContain(t('tower.badgePhotos.idMisses.newCodeGiven', { when: shownAt(at), name: 'Juma Mwangi' }));
    await show({ misses: [{ ...MISSED, misses: { ...MISSED.misses, newCode: { at } } }] });
    expect(text()).toContain(t('tower.badgePhotos.idMisses.newCodeGivenNoName', { when: shownAt(at) }));
    expect(text()).not.toContain('Juma Mwangi');
    await show();
    expect(text()).not.toContain(t('tower.badgePhotos.idMisses.newCodeGivenNoName', { when: shownAt(at) }));
  });

  it('in the history: told, with where, and looked into, with who and why — each with how many', async () => {
    history = vi.fn(async () => [
      { act: 'idMissesSeen', at: '2026-12-06T12:00:00.000Z', who: 'staff', by: 'Amina', reason: 'Spoke to the shop', count: 3 },
      { act: 'idMisses', at: '2026-12-06T11:00:00.000Z', count: 3, where: [{ name: 'Mawe Shop' }, { staff: true }, {}] },
    ]);
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.badgePhotos.step.idMissesSeen', { count: 3 }));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Amina' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Spoke to the shop' }));
    expect(text()).toContain(t('tower.badgePhotos.step.idMisses', { count: 3 }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhere', { places: ['Mawe Shop', t('tower.badgePhotos.idMisses.atStaff'), t('tower.badgePhotos.idMisses.atUnknown')].join('; ') }));
    // The count is said: never a step's words with no number in them.
    expect(t('tower.badgePhotos.step.idMisses', { count: 3 })).toMatch(/3/);
  });

  it('in the history: a new code given, with who and why', async () => {
    history = vi.fn(async () => [{ act: 'newCode', at: '2026-12-06T12:30:00.000Z', who: 'staff', by: 'Juma', reason: 'Three numbers at two shops were not theirs' }]);
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.badgePhotos.step.newCode'));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Juma' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Three numbers at two shops were not theirs' }));
  });

  /*
   * 2026-12-06 — THE CALL BUTTON ON THIS LIST (the owner: "fix as recommended", the fourth): the same button as under a photo
   * said not to be them — a courier themselves, a fleet's driver through their office, the number asked only when pressed and
   * dialled from a call link, never printed. Nothing written here reaches the driver, so with nobody to call it says where else
   * to ask, never that a reason is shown to them.
   */
  const callLink = () => withText(host, 'a', t('tower.badgePhotos.callNow')) as HTMLAnchorElement | undefined;

  it('calls a courier from the row: the number asked only when pressed, then dialled from a call link, never printed', async () => {
    await show({ misses: [{ ...MISSED, reach: 'driver' }] });
    expect(reach).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.badgePhotos.callDriverNote'));
    expect(button('tower.badgePhotos.callOffice')).toBeUndefined();
    expect(host.querySelector('a[href^="tel:"]')).toBeNull();
    await tap(button('tower.badgePhotos.callDriver'));
    expect(reach).toHaveBeenCalledTimes(1);
    expect(reach).toHaveBeenCalledWith('did:glos:otieno');
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
    expect(text()).not.toMatch(/712|345 ?678/);
    expect(text()).toContain(t('tower.badgePhotos.callNowNote'));
    expect(button('tower.badgePhotos.callDriver')).toBeUndefined();
    // Calling acts on nothing else: neither "Looked into" nor a new code.
    expect(seen).not.toHaveBeenCalled();
    expect(newCode).not.toHaveBeenCalled();
    // Gone with the row: the list read again without them, then with them, asks again.
    await show({ misses: [] });
    await show({ misses: [{ ...MISSED, reach: 'driver' }] });
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.callDriver')?.disabled).toBe(false);
  });

  it('a fleet’s driver is called through their office; with nobody to call, it says to ask at the counters — never that a reason reaches them', async () => {
    reach = vi.fn(async () => ({ who: 'office', held: false }));
    await show({ misses: [{ ...MISSED, reach: 'office' }] });
    expect(button('tower.badgePhotos.callDriver')).toBeUndefined();
    expect(text()).toContain(t('tower.badgePhotos.callOfficeNote'));
    await tap(button('tower.badgePhotos.callOffice'));
    expect(reach).toHaveBeenCalledWith('did:glos:otieno');
    expect(callLink()).toBeUndefined();
    expect(text()).toContain(t('tower.badgePhotos.callNoneOfficePlain'));
    expect(text()).not.toContain(t('tower.badgePhotos.callNoneOffice'));
    expect(button('tower.badgePhotos.callOffice')?.disabled).toBe(true);
    // A courier with no phone on record: their own words, and the same advice.
    reach = vi.fn(async () => ({ who: 'driver', held: false }));
    await show({ misses: [] });
    await show({ misses: [{ ...MISSED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(text()).toContain(t('tower.badgePhotos.callNoneDriverPlain'));
    expect(text()).not.toContain(t('tower.badgePhotos.callNoneDriver'));
    expect(callLink()).toBeUndefined();
  });

  it('a refusal is said on the row, and the button can be pressed again', async () => {
    const said = 'Nothing about this driver waits for staff: no badge photo after “This is not me”, and no ID numbers that were not theirs. There is nobody to call about it';
    reach = vi.fn(async () => ({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false }));
    await show({ misses: [{ ...MISSED, reach: 'driver' }] });
    await tap(button('tower.badgePhotos.callDriver'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.callDriver')?.disabled).toBe(false);
  });
});

/*
 * 2026-12-06 — A SHOP OR HUB WHERE THE ID NUMBERS TYPED WERE NOT THE DRIVER'S FOR FIVE OR MORE DRIVERS IN A DAY, TAPPED THROUGH
 * (the owner: "fix as recommended", the fifth): listed by its name — or what it is, with no name kept — its country, how many
 * drivers since when; never a number, never which drivers. What was found there before beside it. Taken off the list only with
 * what was found, trimmed.
 */
describe('a shop or hub where ID numbers typed were not the drivers’', () => {
  let host: HTMLElement;
  let seen: ReturnType<typeof vi.fn>;
  let driverSeen: ReturnType<typeof vi.fn>;
  let reach: ReturnType<typeof vi.fn>;
  let driverReach: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  const SINCE = '2026-12-06T08:00:00.000Z';
  const COUNTER: BadgeIdMissCounterRow = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', drivers: 5, since: SINCE, toldAt: '2026-12-06T11:00:00.000Z' };
  const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    seen = vi.fn(async () => null);
    driverSeen = vi.fn(async () => null);
    reach = vi.fn(async () => ({ who: 'shop', held: true, phone: '+254 712 345 678' }));
    driverReach = vi.fn(async () => ({ who: 'driver', held: true, phone: '+254 799 000 111' }));
    history = vi.fn(async () => []);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (over: { counters?: BadgeIdMissCounterRow[] | null; busyId?: string | null } = {}) => {
    const state = { badgePhotos: [], badgeDisputes: [], badgeIdMisses: [], badgeIdMissCounters: over.counters === undefined ? [COUNTER] : over.counters, busyId: over.busyId ?? null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, badgeIdMissCounterSeen: seen, badgeIdMissesSeen: driverSeen, counterReach: reach, badgePhotoReach: driverReach, counterHistory: history, findBadgePhoto: vi.fn(async () => ({ items: [] })) } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('lists the shop or hub: its name, what it is and its country, how many drivers since when — and nothing when there are none', async () => {
    await show();
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.title', { n: 1 }));
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.lede'));
    expect(text()).toContain('Mawe Shop');
    expect(text()).toContain(`${t('tower.badgePhotos.idMissCounters.kindShop')} · ${countryNameOf('KE', null)}`);
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.drivers', { count: 5, date: new Date(SINCE).toLocaleDateString(readerLocale()) }));
    // The count is said: never a line with no number in it.
    expect(t('tower.badgePhotos.idMissCounters.drivers', { count: 5, date: 'x' })).toMatch(/5/);
    // Nothing looked into before: no lines under the row, and nothing to fill in until asked.
    expect(host.querySelector('.twr-checklist')).toBeNull();
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    await show({ counters: [] });
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.title', { n: 0 }));
    expect(button('tower.badgePhotos.idMisses.seenAsk')).toBeUndefined();
    await show({ counters: null });
    expect(button('tower.badgePhotos.idMisses.seenAsk')).toBeUndefined();
  });

  // 2026-12-06 — of how many drivers checked there (the owner: "fix all as recommended", the third).
  it('says of how many drivers checked there on the day staff were told — and nothing of it on a row listed before that was counted', async () => {
    await show({ counters: [{ ...COUNTER, drivers: 6, share: { missed: 6, checked: 22 } }] });
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.share', { missed: 6, checked: 22 }));
    // Both numbers are said, in whichever order the language puts them.
    expect(t('tower.badgePhotos.idMissCounters.share', { missed: 6, checked: 22 })).toMatch(/\b6\b[\s\S]*\b22\b|\b22\b[\s\S]*\b6\b/);
    expect(host.querySelector('td.ctbl__sub > div')?.textContent).toBe(t('tower.badgePhotos.idMissCounters.share', { missed: 6, checked: 22 }));
    await show();
    expect(host.querySelector('td.ctbl__sub > div')).toBeNull();
  });

  it('with no name kept, says what it is — a shop, a hub, or either — and never says it twice', async () => {
    await show({ counters: [{ ...COUNTER, name: undefined }] });
    expect(host.querySelector('.ctbl__strong')?.textContent).toBe(t('tower.badgePhotos.idMissCounters.aShop'));
    expect(text()).not.toContain(`${t('tower.badgePhotos.idMissCounters.kindShop')} ·`);
    expect(text()).toContain(countryNameOf('KE', null));
    await show({ counters: [{ ...COUNTER, name: undefined, kind: 'hub' }] });
    expect(host.querySelector('.ctbl__strong')?.textContent).toBe(t('tower.badgePhotos.idMissCounters.aHub'));
    await show({ counters: [{ ...COUNTER, name: undefined, kind: undefined, country: undefined }] });
    expect(host.querySelector('.ctbl__strong')?.textContent).toBe(t('tower.badgePhotos.idMissCounters.aCounter'));
    // Nothing below the name when there is nothing to say.
    expect(host.querySelector('td > .ctbl__sub')).toBeNull();
    // A hub by its name says it is a hub.
    await show({ counters: [{ ...COUNTER, name: 'Central Sort', kind: 'hub' }] });
    expect(text()).toContain(`${t('tower.badgePhotos.idMissCounters.kindHub')} · ${countryNameOf('KE', null)}`);
  });

  it('is taken off the list only with what was found — trimmed — and folds away once done; a refusal is said on the row', async () => {
    await show();
    // Opened and closed again: nothing asked.
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.getAttribute('aria-expanded')).toBe('false');
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.getAttribute('aria-expanded')).toBe('true');
    // Kept with the shop or hub, never in a driver's history: its own words say so.
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.seenNote'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMisses.seenNote'));
    expect(button('tower.badgePhotos.idMisses.seenDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.idMisses.seenWhy'), '   ');
    expect(button('tower.badgePhotos.idMisses.seenDo')?.disabled).toBe(true);
    // Refused: said on the row, the words kept.
    const said = 'Nothing waits about the ID numbers typed at this shop or hub: somebody has looked into it already';
    seen.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false });
    await typeInto(fieldOf('tower.badgePhotos.idMisses.seenWhy'), ' A new clerk typed the plate; shown how to read the card. ');
    await tap(button('tower.badgePhotos.idMisses.seenDo'));
    expect(seen).toHaveBeenCalledWith('did:glos:shop-mawe', 'A new clerk typed the plate; shown how to read the card.');
    // Never a driver's row acted on.
    expect(driverSeen).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')?.value).toBe(' A new clerk typed the plate; shown how to read the card. ');
    // Done: folded away, the words gone.
    await tap(button('tower.badgePhotos.idMisses.seenDo'));
    expect(seen).toHaveBeenCalledTimes(2);
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await tap(button('tower.badgePhotos.idMisses.seenAsk'));
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')?.value).toBe('');
  });

  it('nothing is pressed while the row is being answered', async () => {
    await show({ busyId: 'did:glos:shop-mawe' });
    expect(button('tower.badgePhotos.idMisses.seenAsk')?.disabled).toBe(true);
  });

  it('what was found there before stands under the row, newest first, with who when a name was kept', async () => {
    const before = [
      { act: 'seen' as const, at: '2026-12-05T15:00:00.000Z', drivers: 6, by: 'Juma Mwangi', reason: 'Clerk reminded to read the card' },
      { act: 'seen' as const, at: '2026-11-28T09:00:00.000Z', drivers: 5, reason: 'Spoke to the owner' },
    ];
    await show({ counters: [{ ...COUNTER, before }] });
    const lines = [...host.querySelectorAll('.twr-checklist li')].map((li) => li.textContent ?? '');
    expect(lines).toEqual([
      t('tower.badgePhotos.idMissCounters.before', { when: shownAt(before[0].at), name: 'Juma Mwangi', reason: 'Clerk reminded to read the card' }),
      t('tower.badgePhotos.idMissCounters.beforeNoName', { when: shownAt(before[1].at), reason: 'Spoke to the owner' }),
    ]);
    // Shown with nothing opened, so whoever looks next starts from what was found.
    expect(fieldOf('tower.badgePhotos.idMisses.seenWhy')).toBeFalsy();
  });

  /*
   * 2026-12-06 — CALL THE SHOP, OR THE HUB (the owner: "fix all as recommended", the second): the number asked only when the
   * button is pressed, and only for this shop or hub, then dialled from a call link: never printed, never a driver's.
   */
  const callLink = () => withText(host, 'a', t('tower.badgePhotos.callNow')) as HTMLAnchorElement | undefined;

  it('calls the shop: its number asked only when pressed, then dialled from a call link, never printed', async () => {
    await show();
    // Nothing asked by the list itself; the line says when the number is looked up.
    expect(reach).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.callNote'));
    expect(button('tower.badgePhotos.idMissCounters.callHub')).toBeUndefined();
    expect(host.querySelector('a[href^="tel:"]')).toBeNull();
    await tap(button('tower.badgePhotos.idMissCounters.callShop'));
    expect(reach).toHaveBeenCalledTimes(1);
    expect(reach).toHaveBeenCalledWith('did:glos:shop-mawe');
    // The shop's, never a driver's: no driver's number is asked from this row.
    expect(driverReach).not.toHaveBeenCalled();
    expect(callLink()?.getAttribute('href')).toBe('tel:+254712345678');
    expect(text()).not.toMatch(/712|345 ?678/);
    expect(text()).toContain(t('tower.badgePhotos.callNowNote'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.callNote'));
    expect(button('tower.badgePhotos.idMissCounters.callShop')).toBeUndefined();
    // Calling is not looking into it.
    expect(seen).not.toHaveBeenCalled();
    // Gone with the row: the list read again without it, then with it, asks again.
    await show({ counters: [] });
    await show();
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.idMissCounters.callShop')?.disabled).toBe(false);
  });

  it('calls a hub as a hub; with no number held it says so in the hub’s own words or the shop’s, asked once', async () => {
    reach = vi.fn(async () => ({ who: 'hub', held: false }));
    await show({ counters: [{ ...COUNTER, did: 'did:glos:hub-thika', name: 'Thika Hub', kind: 'hub' }] });
    expect(button('tower.badgePhotos.idMissCounters.callShop')).toBeUndefined();
    await tap(button('tower.badgePhotos.idMissCounters.callHub'));
    expect(reach).toHaveBeenCalledWith('did:glos:hub-thika');
    expect(callLink()).toBeUndefined();
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.callNoneHub'));
    expect(button('tower.badgePhotos.idMissCounters.callHub')?.disabled).toBe(true);
    reach = vi.fn(async () => ({ who: 'shop', held: false }));
    await show({ counters: [] });
    await show();
    await tap(button('tower.badgePhotos.idMissCounters.callShop'));
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.callNoneShop'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.callNoneHub'));
  });

  it('a refusal is said on the row, and the button can be pressed again', async () => {
    const said = 'Nothing waits about the ID numbers typed at this shop or hub: somebody has looked into it already';
    reach = vi.fn(async () => ({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false }));
    await show();
    await tap(button('tower.badgePhotos.idMissCounters.callShop'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(callLink()).toBeUndefined();
    expect(button('tower.badgePhotos.idMissCounters.callShop')?.disabled).toBe(false);
  });

  /*
   * 2026-12-06 — A SHOP'S OR HUB'S HISTORY (the owner: "fix all as recommended", the fourth): every step kept with it, newest
   * first, asked only when opened and only for this shop or hub; never a driver's history, never a number.
   */
  const STEPS = [
    { act: 'seen' as const, at: '2026-12-06T13:00:00.000Z', drivers: 6, by: 'Juma Mwangi', reason: 'Clerk reminded to read the card' },
    { act: 'called' as const, at: '2026-12-06T12:30:00.000Z', drivers: 6, by: 'Amina Otieno', reach: 'shop' as const },
    { act: 'told' as const, at: '2026-12-06T12:00:00.000Z', drivers: 6, checked: 22 },
    // Kept before the drivers checked there were counted: how many drivers alone.
    { act: 'told' as const, at: '2026-11-28T10:00:00.000Z', drivers: 5 },
  ];

  it('a shop’s history: asked only when opened, for that shop; each step in words, newest first, with who and what was found; read again on each opening', async () => {
    history = vi.fn(async () => STEPS);
    await show();
    expect(history).not.toHaveBeenCalled();
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.historyNote'));
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledTimes(1);
    expect(history).toHaveBeenCalledWith('did:glos:shop-mawe');
    expect(button('tower.badgePhotos.history')?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.historyNote'));
    // Each step in its own words, under it who did it and what they found; the lines in the order the server kept them.
    const lines = [...host.querySelectorAll('.ctbl--stack .ctbl--stack .ctbl__strong, .ctbl--stack .ctbl--stack td > .ctbl__sub')].map((el) => el.textContent ?? '');
    expect(lines).toEqual([
      t('tower.badgePhotos.idMissCounters.step.seen'),
      t('tower.badgePhotos.historyBy', { by: 'Juma Mwangi' }),
      t('tower.badgePhotos.idMissCounters.historyFound', { reason: 'Clerk reminded to read the card' }),
      t('tower.badgePhotos.idMissCounters.step.calledShop'),
      t('tower.badgePhotos.historyBy', { by: 'Amina Otieno' }),
      t('tower.badgePhotos.idMissCounters.step.toldOf', { count: 6, checked: 22 }),
      t('tower.badgePhotos.idMissCounters.step.told', { count: 5 }),
    ]);
    // Both numbers are said, in whichever order the language puts them; the older tell says its count.
    expect(t('tower.badgePhotos.idMissCounters.step.toldOf', { count: 6, checked: 22 })).toMatch(/\b6\b[\s\S]*\b22\b|\b22\b[\s\S]*\b6\b/);
    expect(t('tower.badgePhotos.idMissCounters.step.told', { count: 5 })).toMatch(/\b5\b/);
    for (const s of STEPS) expect(text()).toContain(shownAt(s.at));
    // A shop's number looked up, never a hub's words; nothing asked, called or taken off by reading it.
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.step.calledHub'));
    expect(reach).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
    expect(host.querySelector('a[href^="tel:"]')).toBeNull();
    // Closed: gone, and nothing asked. Opened again: read again, as something may have happened since.
    await tap(button('tower.badgePhotos.history'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.historyNote'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.step.seen'));
    expect(history).toHaveBeenCalledTimes(1);
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledTimes(2);
  });

  it('a hub’s number looked up in the hub’s words; none yet is said; a refusal is said on the row; an answer to an older opening is dropped', async () => {
    history = vi.fn(async () => [{ act: 'called', at: SINCE, drivers: 5, by: 'Amina Otieno', reach: 'hub' }]);
    await show({ counters: [{ ...COUNTER, did: 'did:glos:hub-thika', name: 'Thika Hub', kind: 'hub' }] });
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledWith('did:glos:hub-thika');
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.step.calledHub'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.step.calledShop'));
    // None yet: said.
    history = vi.fn(async () => []);
    await show({ counters: [] });
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.historyNone'));
    // A refusal, said on the row, and gone once a later reading answers.
    history.mockResolvedValueOnce({ code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'Only SeeBuyGet staff', retryable: false });
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Only SeeBuyGet staff');
    // 2026-12-07 — and what the opening before read is not left beside it, saying "none".
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.historyNone'));
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    // Two openings, answered in the wrong order: the later opening's answer stands.
    const answers: Array<(v: unknown) => void> = [];
    history = vi.fn(() => new Promise((resolve) => answers.push(resolve)));
    await show({ counters: [] });
    await show();
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.queues.loading'));
    await tap(button('tower.badgePhotos.history'));
    await tap(button('tower.badgePhotos.history'));
    await act(async () => answers[1]([{ act: 'seen', at: SINCE, drivers: 5, by: 'Juma Mwangi', reason: 'Spoke to the owner' }]));
    await act(async () => answers[0]([{ act: 'told', at: SINCE, drivers: 5, checked: 9 }]));
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.step.seen'));
    expect(text()).not.toContain(t('tower.badgePhotos.idMissCounters.step.toldOf', { count: 5, checked: 9 }));
  });
});

/*
 * 2026-12-06 — A DRIVER STOPPED BY ONE OF US, AND LET DRIVE AGAIN, TAPPED THROUGH (the owner: "fix all as recommended", the
 * first): on a row of ID numbers that were not the driver's, on "This is not me", on the badge found by its number, and on the
 * list of drivers stopped. Each only with why, trimmed, which the driver and their office are shown; who did it is said on the
 * console alone. A stop made by somebody else meanwhile never sends words written to stop as why they may drive again.
 */
/*
 * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): what is kept
 * with it outlives its row on the list, and here it is found again. Asked only when pressed, with the words trimmed; each row
 * says what it is and where, and what is kept in a count and a date or that nothing is; History under a row with steps alone;
 * no call and no "Looked into" here; a page at a time.
 */
describe('a shop or hub found by part of its name, after it left the list', () => {
  let host: HTMLElement;
  let findCounters: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  let reach: ReturnType<typeof vi.fn>;
  let seen: ReturnType<typeof vi.fn>;
  const LAST = '2026-12-06T12:00:00.000Z';
  const SHOP: CounterFoundRow = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', steps: 3, lastAt: LAST, waiting: false };
  const HUB: CounterFoundRow = { did: 'did:glos:hub-mawe', name: 'Mawe Sort Hub', kind: 'hub', country: 'KE', steps: 0, waiting: false };
  const LISTED: CounterFoundRow = { did: 'did:glos:shop-kilima', name: 'Kilima Corner Shop', kind: 'shop', country: 'KE', steps: 1, lastAt: '2026-12-07T09:00:00.000Z', waiting: true };
  const REFUSED = { code: 'FIELD_REQUIRED', status: 400, title: 'FIELD_REQUIRED', detail: 'Type part of the shop’s or hub’s name', retryable: false };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    findCounters = vi.fn(async () => ({ items: [SHOP, HUB], total: 2 }));
    history = vi.fn(async () => [{ act: 'seen', at: LAST, drivers: 5, by: 'Amina Otieno', reason: 'Shown how to read the card.' }]);
    reach = vi.fn(async () => null);
    seen = vi.fn(async () => null);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    setPickedCountry(null);
    vi.unstubAllGlobals();
  });
  /**
   * The panel with the list of shops and hubs above as read (none, or these; null: not read), and the country picked if any —
   * picked as the console's picker does: for the requests first, then on the screen.
   */
  const show = async (counters: BadgeIdMissCounterRow[] | null = [], picked: string | null = null) => {
    setPickedCountry(picked);
    const state = { badgePhotos: [], badgeDisputes: [], badgeIdMisses: [], badgeIdMissCounters: counters, busyId: null, catalogue: null, picked, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, findCounters, counterHistory: history, counterReach: reach, badgeIdMissCounterSeen: seen, findBadgePhoto: vi.fn(async () => ({ items: [] })) } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const settle = async () => {
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const nameField = () => withText(host, '.cfield__label', t('tower.badgePhotos.counterFind.label'))?.closest('label')?.querySelector('input') as HTMLInputElement | null | undefined;
  /** The find's own table: the first after its heading, before the next heading — never the list of shops and hubs above. */
  const findTable = () => {
    let el = withText(host, 'h3', t('tower.badgePhotos.counterFind.title'))?.nextElementSibling ?? null;
    while (el && el.tagName !== 'H3') {
      if (el.tagName === 'TABLE') return el as HTMLTableElement;
      el = el.nextElementSibling;
    }
    return null;
  };
  /** Rows of that table alone, not of a History table opened inside one. */
  const own = (selector: string) => {
    const table = findTable();
    return table ? [...table.querySelectorAll(selector)].filter((n) => n.closest('table') === table) : [];
  };
  const foundText = () => findTable()?.textContent ?? '';
  const loadingSaid = () => [...host.querySelectorAll('[role="status"]')].some((n) => n.textContent === t('common.loading'));
  const alert = () => host.querySelector('[role="alert"]')?.textContent;
  const typeName = async (value: string) => {
    const el = nameField();
    if (!el) throw new Error('no field for the name');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const enter = async () => {
    const el = nameField();
    if (!el) throw new Error('no field for the name');
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const find = async (words: string) => {
    await typeName(words);
    await tap(button('tower.badgePhotos.counterFind.do'));
  };
  /** The names found, in the order drawn. */
  const found = () => own('tr .ctbl__strong').map((n) => n.textContent);
  const historyButtons = () => own('button').filter((b) => (b.textContent ?? '').trim() === t('tower.badgePhotos.history')) as HTMLButtonElement[];
  const none = (name: string) => t('tower.badgePhotos.counterFind.none', { name });
  const nonePicked = (name: string, country: string) => t('tower.badgePhotos.counterFind.nonePicked', { name, country: countryNameOf(country, null) });
  const next = () => host.querySelector('nav.pager button[aria-label="Next page"]') as HTMLButtonElement | null;
  /** A read held until the test answers it: the answer is given by calling what is returned. */
  const hold = () => {
    let answer: (v: unknown) => void = () => undefined;
    findCounters.mockImplementationOnce(
      () =>
        new Promise((done) => {
          answer = done;
        }),
    );
    return async (v: unknown) => {
      await act(async () => answer(v));
      await settle();
    };
  };
  /** A page of twenty hubs, of twenty-one found. */
  const MANY = Array.from({ length: LISTING_PAGE }, (_, i) => ({ ...HUB, did: `did:glos:hub-${i}`, name: `Mawe Hub ${i}` }));
  /** The row of the list above for the shop found still waiting there. */
  const LISTED_ON = { did: 'did:glos:shop-kilima', name: 'Kilima Corner Shop', kind: 'shop', country: 'KE', drivers: 5, since: LAST, toldAt: LAST } as BadgeIdMissCounterRow;

  it('is always there — under the list of shops and hubs when there is one — and asks nothing until pressed with words typed', async () => {
    await show();
    expect(text()).toContain(t('tower.badgePhotos.counterFind.title'));
    expect(text()).toContain(t('tower.badgePhotos.counterFind.lede'));
    expect(nameField()).toBeTruthy();
    expect(button('tower.badgePhotos.counterFind.do')?.disabled).toBe(true);
    await typeName('   ');
    expect(button('tower.badgePhotos.counterFind.do')?.disabled).toBe(true);
    await enter();
    expect(findCounters).not.toHaveBeenCalled();
    // Under the list when there is one, above "Take a badge photo off".
    await show([{ did: 'did:glos:shop-listed', name: 'Listed Shop', kind: 'shop', country: 'KE', drivers: 5, since: LAST, toldAt: LAST }]);
    const at = (words: string) => text().indexOf(words);
    expect(at(t('tower.badgePhotos.idMissCounters.title', { n: 1 }))).toBeGreaterThan(-1);
    expect(at(t('tower.badgePhotos.idMissCounters.title', { n: 1 }))).toBeLessThan(at(t('tower.badgePhotos.counterFind.title')));
    expect(at(t('tower.badgePhotos.counterFind.title'))).toBeLessThan(at(t('tower.badgePhotos.findTitle')));
    expect(findCounters).not.toHaveBeenCalled();
  });

  it('asks with the words trimmed, from the button and from Enter, from the first page', async () => {
    await show();
    await find('  mawe  ');
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    await typeName('mawe shop ');
    await enter();
    expect(findCounters).toHaveBeenLastCalledWith('mawe shop', 0);
    expect(findCounters).toHaveBeenCalledTimes(2);
  });

  it('says of each what it is and where, and what is kept in a count and a date, or that nothing is — History under one with steps alone', async () => {
    await show();
    await find('mawe');
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(text()).toContain(`${t('tower.badgePhotos.idMissCounters.kindShop')} · ${countryNameOf('KE', null)}`);
    expect(text()).toContain(`${t('tower.badgePhotos.idMissCounters.kindHub')} · ${countryNameOf('KE', null)}`);
    expect(text()).toContain(t('tower.badgePhotos.counterFind.steps', { count: 3, date: new Date(LAST).toLocaleDateString(readerLocale()) }));
    expect(text()).toContain(t('tower.badgePhotos.counterFind.nothing'));
    // The count is said: never a line with no number in it.
    expect(t('tower.badgePhotos.counterFind.steps', { count: 3, date: 'x' })).toMatch(/3/);
    // Neither waits on the list now: neither says so.
    expect(text()).not.toContain(t('tower.badgePhotos.counterFind.waiting'));
    // One History: the shop's. The hub has nothing to read.
    expect(historyButtons()).toHaveLength(1);
    await tap(historyButtons()[0]);
    expect(history).toHaveBeenCalledWith('did:glos:shop-mawe');
    expect(history).toHaveBeenCalledTimes(1);
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.step.seen', { count: 5, checked: 0 }));
    expect(text()).toContain(t('tower.badgePhotos.idMissCounters.historyFound', { reason: 'Shown how to read the card.' }));
  });

  it('one on the list above says so, from that list as drawn — and is called and looked into there: no call and no “Looked into” on a row found', async () => {
    findCounters.mockResolvedValue({ items: [LISTED], total: 1 });
    // The list above not read: nothing is said of a list, whatever the answer said when it was read.
    await show(null);
    await find('kilima');
    expect(found()).toEqual(['Kilima Corner Shop']);
    expect(foundText()).not.toContain(t('tower.badgePhotos.counterFind.waiting'));
    // Read with it on: said under the row found.
    await show([LISTED_ON]);
    await settle();
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.waiting'));
    const words = own('button').map((b) => (b.textContent ?? '').trim());
    for (const key of ['tower.badgePhotos.idMissCounters.callShop', 'tower.badgePhotos.idMissCounters.callHub', 'tower.badgePhotos.idMisses.seenAsk'] as const) expect(words).not.toContain(t(key));
    expect(reach).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
  });

  it('one looked into on the list above no longer says it waits there, and its count and date are read again', async () => {
    const LATER = '2026-12-07T15:00:00.000Z';
    findCounters.mockResolvedValueOnce({ items: [LISTED], total: 1 });
    await show([LISTED_ON]);
    await find('kilima');
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.waiting'));
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.steps', { count: 1, date: new Date('2026-12-07T09:00:00.000Z').toLocaleDateString(readerLocale()) }));
    // Looked into — here, or by a colleague — and the list read again without it: the page found is read again by itself.
    findCounters.mockResolvedValueOnce({ items: [{ ...LISTED, steps: 2, lastAt: LATER, waiting: false }], total: 1 });
    await show([]);
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(2);
    expect(findCounters).toHaveBeenLastCalledWith('kilima', 0);
    expect(foundText()).not.toContain(t('tower.badgePhotos.counterFind.waiting'));
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.steps', { count: 2, date: new Date(LATER).toLocaleDateString(readerLocale()) }));
    // Read again by itself, it says nothing while it reads, and the field and the button stay as they were (the second review:
    // held, so this is seen while it reads, not after).
    const refuse = hold();
    await show([LISTED_ON]);
    expect(findCounters).toHaveBeenCalledTimes(3);
    expect(loadingSaid()).toBe(false);
    expect(nameField()?.readOnly).toBe(false);
    expect(button('tower.badgePhotos.counterFind.do')?.disabled).toBe(false);
    // One that cannot be read leaves the page as it was, unsaid — and that it waits on the list is said from the list as drawn,
    // never from the answer read before it went on.
    await refuse({ code: 'TIMEOUT', status: 0, title: 'TIMEOUT', detail: 'signal is aborted without reason', retryable: true });
    expect(found()).toEqual(['Kilima Corner Shop']);
    expect(alert()).toBeUndefined();
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.waiting'));
    // The same list read again changes nothing: nothing is asked.
    await show([{ ...LISTED_ON }]);
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(3);
  });

  it('an answer to an older ask is never shown: a search pressed, or words typed, while the page is read again by itself', async () => {
    let late: (v: unknown) => void = () => undefined;
    findCounters.mockResolvedValueOnce({ items: [SHOP], total: 1 });
    await show([LISTED_ON]);
    await find('mawe');
    expect(found()).toEqual(['Mawe Shop']);
    // The list changes: read again by itself, still unanswered when a search is pressed.
    findCounters.mockImplementationOnce(
      () =>
        new Promise((done) => {
          late = done;
        }),
    );
    await show([]);
    // Read again by itself: nothing said, nothing held — the field takes words and the button can be pressed.
    expect(loadingSaid()).toBe(false);
    expect(nameField()?.readOnly).toBe(false);
    expect(button('tower.badgePhotos.counterFind.do')?.disabled).toBe(false);
    findCounters.mockResolvedValueOnce({ items: [HUB], total: 1 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(found()).toEqual(['Mawe Sort Hub']);
    await act(async () => late({ items: [SHOP, HUB], total: 2 }));
    await settle();
    expect(found()).toEqual(['Mawe Sort Hub']);
    // The list changes again, and other words are typed before the answer comes: it is dropped, and nothing is found.
    findCounters.mockImplementationOnce(
      () =>
        new Promise((done) => {
          late = done;
        }),
    );
    await show([LISTED_ON]);
    await typeName('mawe s');
    await act(async () => late({ items: [SHOP, HUB], total: 2 }));
    await settle();
    expect(findTable()).toBeNull();
    expect(text()).not.toContain(none('mawe s'));
  });

  it('while it reads it says so in words, the field keeps the keyboard, and a second Enter or press asks nothing more', async () => {
    let answer: (v: unknown) => void = () => undefined;
    findCounters.mockImplementationOnce(
      () =>
        new Promise((done) => {
          answer = done;
        }),
    );
    await show();
    await typeName('mawe');
    await enter();
    const field = nameField();
    expect(field?.disabled).toBe(false);
    expect(field?.readOnly).toBe(true);
    expect(field?.getAttribute('aria-busy')).toBe('true');
    expect(loadingSaid()).toBe(true);
    expect(button('tower.badgePhotos.counterFind.do')?.disabled).toBe(true);
    await enter();
    expect(findCounters).toHaveBeenCalledTimes(1);
    await act(async () => answer({ items: [SHOP, HUB], total: 2 }));
    await settle();
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(nameField()?.readOnly).toBe(false);
    expect(loadingSaid()).toBe(false);
  });

  it('a page that cannot be read leaves the page shown and says why in the reader’s words; a new search refused takes what was found away', async () => {
    findCounters.mockResolvedValueOnce({ items: MANY, total: LISTING_PAGE + 1 });
    await show();
    await find('mawe');
    findCounters.mockResolvedValueOnce({ code: 'TIMEOUT', status: 0, title: 'TIMEOUT', detail: 'signal is aborted without reason', retryable: true });
    await tap(next());
    expect(findCounters).toHaveBeenLastCalledWith('mawe', LISTING_PAGE);
    expect(found()).toHaveLength(LISTING_PAGE);
    expect(alert()).toBe(t('common.listFailed'));
    // Read again by itself since (the list above changed): what it read is shown — and the refusal, the answer to the arrow
    // pressed, stays until the next press or typing (the second review: never gone a moment after it was said).
    await show([LISTED_ON]);
    await settle();
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(alert()).toBe(t('common.listFailed'));
    findCounters.mockResolvedValueOnce(REFUSED);
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(found()).toEqual([]);
    expect(alert()).toBe(REFUSED.detail);
  });

  it('a History that gets no answer says so in the reader’s words, never the browser’s', async () => {
    history.mockResolvedValueOnce({ code: 'NETWORK', status: 0, title: 'NETWORK', detail: 'Failed to fetch', retryable: true });
    await show();
    await find('mawe');
    await tap(historyButtons()[0]);
    expect(alert()).toBe(t('common.listFailed'));
    expect(text()).not.toContain('Failed to fetch');
  });

  it('the server’s own failure is said in the reader’s words too, for the find and for History — never its English (the second review)', async () => {
    const FAILED = { code: 'INTERNAL', status: 500, title: 'Something went wrong', detail: 'Something went wrong', retryable: true };
    findCounters.mockResolvedValueOnce(FAILED);
    await show();
    await find('mawe');
    expect(alert()).toBe(t('common.listFailed'));
    expect(text()).not.toContain('Something went wrong');
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(alert()).toBeUndefined();
    history.mockResolvedValueOnce(FAILED);
    await tap(historyButtons()[0]);
    expect(alert()).toBe(t('common.listFailed'));
    expect(text()).not.toContain('Something went wrong');
  });

  it('a changed count or day closes an open History, so what it read is never left beside a newer count; a page read again that changed neither leaves it open', async () => {
    await show();
    await find('mawe');
    await tap(historyButtons()[0]);
    const reasonSaid = t('tower.badgePhotos.idMissCounters.historyFound', { reason: 'Shown how to read the card.' });
    expect(text()).toContain(reasonSaid);
    // The list above changes and the page is read again by itself, the same: History stays open, and is not read again (the
    // second review: a colleague's look at another shop no longer folds it shut).
    await show([LISTED_ON]);
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(2);
    expect(historyButtons()[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain(reasonSaid);
    expect(history).toHaveBeenCalledTimes(1);
    // One more step kept: closed.
    findCounters.mockResolvedValueOnce({ items: [{ ...SHOP, steps: 4 }, HUB], total: 2 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(foundText()).toContain(t('tower.badgePhotos.counterFind.steps', { count: 4, date: new Date(LAST).toLocaleDateString(readerLocale()) }));
    expect(text()).not.toContain(reasonSaid);
    expect(historyButtons()[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(history).toHaveBeenCalledTimes(1);
    // The same count with a later day (twenty kept, the most: a new step only moves the day): closed too.
    await tap(historyButtons()[0]);
    expect(text()).toContain(reasonSaid);
    findCounters.mockResolvedValueOnce({ items: [{ ...SHOP, steps: 4, lastAt: '2026-12-08T07:00:00.000Z' }, HUB], total: 2 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(text()).not.toContain(reasonSaid);
    expect(historyButtons()[0]?.getAttribute('aria-expanded')).toBe('false');
  });

  it('with a country picked, none found names that country and where it was chosen — and another country picked reads the words again', async () => {
    findCounters.mockResolvedValueOnce({ items: [], total: 0 });
    await show([], 'ZM');
    await find('mawe');
    expect(text()).toContain(nonePicked('mawe', 'ZM'));
    expect(text()).not.toContain(none('mawe'));
    // Another country picked: until the words are read again, what is said is of the country they were looked in (the second
    // review: held, so it is seen before the answer).
    const answer = hold();
    await show([], null);
    expect(findCounters).toHaveBeenCalledTimes(2);
    expect(text()).toContain(nonePicked('mawe', 'ZM'));
    await answer({ items: [SHOP], total: 1 });
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    expect(found()).toEqual(['Mawe Shop']);
  });

  it('the list above changed, or another country picked, while a search or a page is read: what it brings is read again once it comes (the second review)', async () => {
    findCounters.mockResolvedValueOnce({ items: MANY, total: LISTING_PAGE + 1 });
    await show();
    await find('mawe');
    // The next page held, and the list above changes meanwhile: nothing more is asked while it is read.
    const page = hold();
    await tap(next());
    expect(findCounters).toHaveBeenCalledTimes(2);
    await show([LISTED_ON]);
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(2);
    // It comes and is shown — then that page, not the one before it, is read again by itself, once.
    findCounters.mockResolvedValueOnce({ items: [SHOP], total: LISTING_PAGE + 1 });
    await page({ items: [HUB], total: LISTING_PAGE + 1 });
    expect(findCounters).toHaveBeenCalledTimes(3);
    expect(findCounters).toHaveBeenLastCalledWith('mawe', LISTING_PAGE);
    expect(found()).toEqual(['Mawe Shop']);
    expect(loadingSaid()).toBe(false);
    // A search held, and another country picked meanwhile: what it brings is read again, in that country, and said of it.
    const search = hold();
    await tap(button('tower.badgePhotos.counterFind.do'));
    await show([LISTED_ON], 'TZ');
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(4);
    findCounters.mockResolvedValueOnce({ items: [], total: 0 });
    await search({ items: [], total: 0 });
    expect(findCounters).toHaveBeenCalledTimes(5);
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    expect(text()).toContain(nonePicked('mawe', 'TZ'));
    expect(text()).not.toContain(none('mawe'));
    // An arrow refused while the list changed: the page still shown is read again, and the refusal stays beside it.
    findCounters.mockResolvedValueOnce({ items: MANY, total: LISTING_PAGE + 1 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    const refused = hold();
    await tap(next());
    await show([], 'TZ');
    await settle();
    expect(findCounters).toHaveBeenCalledTimes(7);
    findCounters.mockResolvedValueOnce({ items: [SHOP, HUB], total: 2 });
    await refused({ code: 'TIMEOUT', status: 0, title: 'TIMEOUT', detail: 'signal is aborted without reason', retryable: true });
    expect(findCounters).toHaveBeenCalledTimes(8);
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(alert()).toBe(t('common.listFailed'));
    // A search refused while the list changed: nothing is left shown, so nothing is owed — the next search is read once.
    const refusedNew = hold();
    await tap(button('tower.badgePhotos.counterFind.do'));
    await show([LISTED_ON], 'TZ');
    await refusedNew(REFUSED);
    expect(found()).toEqual([]);
    expect(alert()).toBe(REFUSED.detail);
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(findCounters).toHaveBeenCalledTimes(10);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    // Words typed while a search is held and the list changes: nothing is owed to words no longer asked.
    const typed = hold();
    await tap(button('tower.badgePhotos.counterFind.do'));
    await show([], 'TZ');
    await typeName('mawe s');
    await typed({ items: [SHOP], total: 1 });
    expect(findCounters).toHaveBeenCalledTimes(11);
    expect(findTable()).toBeNull();
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(findCounters).toHaveBeenCalledTimes(12);
    expect(findCounters).toHaveBeenLastCalledWith('mawe s', 0);
  });

  it('none found is said with the words asked; a refusal is said, with no row and no “none”', async () => {
    findCounters.mockResolvedValueOnce({ items: [], total: 0 });
    await show();
    await find('nowhere');
    expect(text()).toContain(none('nowhere'));
    // Said to a screen reader too, as the list's own "nothing matches" is.
    expect([...host.querySelectorAll('[role="status"]')].map((n) => n.textContent)).toContain(none('nowhere'));
    expect(found()).toEqual([]);
    findCounters.mockResolvedValueOnce(REFUSED);
    await find('mawe');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(REFUSED.detail);
    expect(found()).toEqual([]);
    expect(text()).not.toContain(none('mawe'));
  });

  it('typing again takes away what was found, “none” and a refusal', async () => {
    await show();
    await find('mawe');
    expect(found()).toHaveLength(2);
    await typeName('mawe s');
    expect(found()).toEqual([]);
    findCounters.mockResolvedValueOnce({ items: [], total: 0 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(text()).toContain(none('mawe s'));
    await typeName('mawe sh');
    expect(text()).not.toContain(none('mawe s'));
    findCounters.mockResolvedValueOnce(REFUSED);
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
    await typeName('mawe sho');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('pages: the next page asked with the same words, none when all fit — and a page past the end reads the first again', async () => {
    findCounters.mockResolvedValueOnce({ items: MANY, total: LISTING_PAGE + 1 });
    await show();
    await find('mawe');
    expect(found()).toHaveLength(LISTING_PAGE);
    expect(next()).toBeTruthy();
    findCounters.mockResolvedValueOnce({ items: [SHOP], total: LISTING_PAGE + 1 });
    await tap(next());
    expect(findCounters).toHaveBeenLastCalledWith('mawe', LISTING_PAGE);
    expect(found()).toEqual(['Mawe Shop']);
    // Read again by itself on that page, with fewer found since: the first page, never "none" (the second review).
    findCounters.mockResolvedValueOnce({ items: [], total: 2 }).mockResolvedValueOnce({ items: [SHOP, HUB], total: 2 });
    await show([LISTED_ON]);
    await settle();
    expect(findCounters.mock.calls.slice(-2)).toEqual([
      ['mawe', LISTING_PAGE],
      ['mawe', 0],
    ]);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(text()).not.toContain(none('mawe'));
    // All on one page: no pager.
    await tap(button('tower.badgePhotos.counterFind.do'));
    expect(findCounters).toHaveBeenLastCalledWith('mawe', 0);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(host.querySelector('nav.pager')).toBeNull();
    // Fewer found since the first page was read: the page past the end gives way to the first, never to "none".
    findCounters.mockResolvedValueOnce({ items: MANY, total: LISTING_PAGE + 1 });
    await tap(button('tower.badgePhotos.counterFind.do'));
    findCounters.mockResolvedValueOnce({ items: [], total: 2 }).mockResolvedValueOnce({ items: [SHOP, HUB], total: 2 });
    await tap(next());
    expect(findCounters.mock.calls.slice(-2)).toEqual([
      ['mawe', LISTING_PAGE],
      ['mawe', 0],
    ]);
    expect(found()).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(text()).not.toContain(none('mawe'));
  });
});

describe('a driver stopped by staff, and let drive again', () => {
  let host: HTMLElement;
  let stop: ReturnType<typeof vi.fn>;
  let again: ReturnType<typeof vi.fn>;
  let find: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  let reach: ReturnType<typeof vi.fn>;
  const AT = '2026-12-06T09:30:00.000Z';
  const MISSED: BadgeIdMissRow = {
    did: 'did:glos:otieno',
    displayName: 'Otieno Odhiambo',
    badgeId: 'DRV-5E6F7A8B',
    fleetName: 'Miss Fleet',
    misses: { count: 3, since: AT, toldAt: AT, places: [{ at: AT, name: 'Mawe Shop' }] },
  };
  const DISPUTED: BadgeDisputeRow = { did: 'did:glos:neema', displayName: 'Neema Wanjiru', badgeId: 'DRV-1A2B3C4D', fleetName: 'Face Fleet', disputed: { photoRef: 'med_said', addedAt: AT, saidAt: AT } };
  const STOPPED: BadgeStoppedRow = { did: 'did:glos:baraka', displayName: 'Baraka Mwangi', badgeId: 'DRV-0A1B2C3D', country: 'KE', fleetName: 'Stop Fleet', stopped: { reason: 'Three numbers at two shops were not theirs', at: AT, by: 'Juma Mwangi' }, reach: 'driver' };
  const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    stop = vi.fn(async () => null);
    again = vi.fn(async () => null);
    find = vi.fn(async () => ({ items: [] }));
    history = vi.fn(async () => []);
    reach = vi.fn(async () => ({ who: 'driver', held: false }));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (over: { misses?: BadgeIdMissRow[]; disputes?: BadgeDisputeRow[]; stopped?: BadgeStoppedRow[] | null; busyId?: string | null } = {}) => {
    const state = {
      badgePhotos: [],
      badgeDisputes: over.disputes ?? [],
      badgeIdMisses: over.misses ?? [],
      badgeIdMissCounters: [],
      badgeStopped: over.stopped === undefined ? [] : over.stopped,
      busyId: over.busyId ?? null,
      catalogue: null,
      who: { name: 'Amina Otieno' },
    } as unknown as TowerState;
    const actions = {
      client: () => null,
      stopDriver: stop,
      letDriverDriveAgain: again,
      findBadgePhoto: find,
      badgePhotoHistory: history,
      badgePhotoReach: reach,
      badgeIdMissesSeen: vi.fn(async () => null),
      badgeNewCode: vi.fn(async () => null),
      takeOffBadgePhoto: vi.fn(async () => null),
      putBackBadgePhoto: vi.fn(async () => null),
    } as unknown as TowerActions;
    await act(async () => render(<BadgePhotosPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const buttons = (key: Parameters<typeof t>[0]) => [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t(key)) as HTMLButtonElement[];
  const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const fieldsOf = (key: Parameters<typeof t>[0]) =>
    [...host.querySelectorAll('.cfield__label')].filter((l) => (l.textContent ?? '').trim() === t(key)).map((l) => l.closest('label')?.querySelector('textarea') as HTMLTextAreaElement);
  const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('stops a driver from a row of ID numbers that were not theirs, only with why — trimmed — and folds away once done; a refusal is said on the row', async () => {
    await show({ misses: [MISSED] });
    expect(fieldOf('tower.badgePhotos.stop.why')).toBeFalsy();
    expect(button('tower.badgePhotos.stop.againAsk')).toBeUndefined();
    await tap(button('tower.badgePhotos.stop.ask'));
    expect(button('tower.badgePhotos.stop.ask')?.getAttribute('aria-expanded')).toBe('true');
    // What happens, and who sees the words, said before anything is pressed.
    expect(text()).toContain(t('tower.badgePhotos.stop.note'));
    expect(button('tower.badgePhotos.stop.do')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), '   ');
    expect(button('tower.badgePhotos.stop.do')?.disabled).toBe(true);
    // Refused: said on the row, the words kept.
    const said = 'SeeBuyGet staff have stopped this driver already';
    stop.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false });
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), ' Three numbers at two shops were not theirs. ');
    await tap(button('tower.badgePhotos.stop.do'));
    expect(stop).toHaveBeenCalledWith('did:glos:otieno', 'Three numbers at two shops were not theirs.');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(fieldOf('tower.badgePhotos.stop.why')?.value).toBe(' Three numbers at two shops were not theirs. ');
    // Done: folded away, the words gone; nothing else acted on.
    await tap(button('tower.badgePhotos.stop.do'));
    expect(stop).toHaveBeenCalledTimes(2);
    expect(again).not.toHaveBeenCalled();
    expect(fieldOf('tower.badgePhotos.stop.why')).toBeFalsy();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await tap(button('tower.badgePhotos.stop.ask'));
    expect(fieldOf('tower.badgePhotos.stop.why')?.value).toBe('');
  });

  it('on “This is not me” too, for that driver', async () => {
    await show({ disputes: [DISPUTED] });
    await tap(button('tower.badgePhotos.stop.ask'));
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), 'The face counters showed is not them');
    await tap(button('tower.badgePhotos.stop.do'));
    expect(stop).toHaveBeenCalledWith('did:glos:neema', 'The face counters showed is not them');
  });

  it('a driver stopped already: when, by whom and why on the row — or with no name kept — and let drive again only with why, trimmed', async () => {
    await show({ misses: [{ ...MISSED, stopped: { reason: 'Numbers not theirs', at: AT, by: 'Juma Mwangi' } }] });
    expect(text()).toContain(t('tower.badgePhotos.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Numbers not theirs' }));
    expect(button('tower.badgePhotos.stop.ask')).toBeUndefined();
    await tap(button('tower.badgePhotos.stop.againAsk'));
    expect(text()).toContain(t('tower.badgePhotos.stop.againNote'));
    expect(button('tower.badgePhotos.stop.againDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.badgePhotos.stop.againWhy'), ' Called the driver: their new card, recorded by two of us. ');
    await tap(button('tower.badgePhotos.stop.againDo'));
    // With the stop it lifts: a stop made again since is refused, not lifted (the second review of W5).
    expect(again).toHaveBeenCalledWith('did:glos:otieno', 'Called the driver: their new card, recorded by two of us.', AT);
    expect(stop).not.toHaveBeenCalled();
    expect(fieldOf('tower.badgePhotos.stop.againWhy')).toBeFalsy();
    await show({ misses: [{ ...MISSED, stopped: { reason: 'Numbers not theirs', at: AT } }] });
    expect(text()).toContain(t('tower.badgePhotos.stop.stoppedNoName', { when: shownAt(AT), reason: 'Numbers not theirs' }));
    expect(text()).not.toContain('Juma Mwangi');
  });

  it('stopped by somebody else meanwhile: words written to stop are never sent as why they may drive again', async () => {
    await show({ misses: [MISSED] });
    await tap(button('tower.badgePhotos.stop.ask'));
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), 'Words to stop them');
    // The list read again: another member of staff stopped them first.
    await show({ misses: [{ ...MISSED, stopped: { reason: 'Stopped first by Juma', at: AT, by: 'Juma Mwangi' } }] });
    expect(fieldOf('tower.badgePhotos.stop.why')).toBeFalsy();
    expect(fieldOf('tower.badgePhotos.stop.againWhy')).toBeFalsy();
    await tap(button('tower.badgePhotos.stop.againAsk'));
    expect(fieldOf('tower.badgePhotos.stop.againWhy')?.value).toBe('');
    expect(button('tower.badgePhotos.stop.againDo')?.disabled).toBe(true);
  });

  it('stopped and let drive again by others meanwhile: the Stop form is back closed and empty, never open with words written before both (the third review of W5)', async () => {
    await show({ misses: [MISSED] });
    await tap(button('tower.badgePhotos.stop.ask'));
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), 'Words to stop them');
    // Read again: stopped by somebody else …
    await show({ misses: [{ ...MISSED, stopped: { reason: 'Stopped first by Juma', at: AT, by: 'Juma Mwangi' } }] });
    // … and read again: let drive again by a third, for the case that stopped them.
    await show({ misses: [MISSED] });
    expect(fieldOf('tower.badgePhotos.stop.why')).toBeFalsy();
    expect(button('tower.badgePhotos.stop.ask')?.getAttribute('aria-expanded')).not.toBe('true');
    await tap(button('tower.badgePhotos.stop.ask'));
    expect(fieldOf('tower.badgePhotos.stop.why')?.value).toBe('');
    expect(button('tower.badgePhotos.stop.do')?.disabled).toBe(true);
    expect(stop).not.toHaveBeenCalled();
  });

  it('the same when the stop was read on no row drawn — their row off its own list meanwhile, and on the second page of drivers stopped (the third review of W5)', async () => {
    await show({ misses: [MISSED] });
    await tap(button('tower.badgePhotos.stop.ask'));
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), 'Words to stop them');
    // Read again: their row gone from the ID numbers (looked into), and they are among the drivers stopped — after a page of
    // others stopped longer, so no row of theirs is drawn …
    const longer = Array.from({ length: LISTING_PAGE }, (_, i) => ({ ...STOPPED, did: `did:glos:longer${i}`, displayName: `Longer ${i}` }));
    await show({ misses: [], stopped: [...longer, { ...STOPPED, did: MISSED.did, displayName: MISSED.displayName }] });
    expect(text()).not.toContain(MISSED.displayName);
    // … then let drive again, and new numbers not theirs bring the row back.
    await show({ misses: [MISSED], stopped: [] });
    expect(fieldOf('tower.badgePhotos.stop.why')).toBeFalsy();
    await tap(button('tower.badgePhotos.stop.ask'));
    expect(fieldOf('tower.badgePhotos.stop.why')?.value).toBe('');
  });

  it('stopped again meanwhile, for another reason: words written about the old stop are not shown for the new one, which is lifted by name (the second review of W5)', async () => {
    const LATER = '2026-12-07T11:00:00.000Z';
    await show({ stopped: [STOPPED] });
    await tap(button('tower.badgePhotos.stop.againAsk'));
    await typeInto(fieldOf('tower.badgePhotos.stop.againWhy'), 'Their office showed the new card');
    // Lifted by somebody else and stopped again, for a reason not yet read here.
    const again2 = { ...STOPPED, stopped: { reason: 'Not them at the hub', at: LATER, by: 'Wanjiru Kamau' } };
    await show({ stopped: [again2] });
    expect(fieldOf('tower.badgePhotos.stop.againWhy')).toBeFalsy();
    await tap(button('tower.badgePhotos.stop.againAsk'));
    expect(fieldOf('tower.badgePhotos.stop.againWhy')?.value).toBe('');
    await typeInto(fieldOf('tower.badgePhotos.stop.againWhy'), 'Spoken to them at the hub');
    await tap(button('tower.badgePhotos.stop.againDo'));
    expect(again).toHaveBeenCalledWith('did:glos:baraka', 'Spoken to them at the hub', LATER);
  });

  it('nothing is pressed while the row is being answered', async () => {
    await show({ misses: [MISSED], busyId: 'did:glos:otieno' });
    expect(button('tower.badgePhotos.stop.ask')?.disabled).toBe(true);
    await show({ stopped: [STOPPED], busyId: 'did:glos:baraka' });
    expect(button('tower.badgePhotos.stop.againAsk')?.disabled).toBe(true);
  });

  it('lists the drivers stopped: who, since when, the call button and the history — and nothing when there are none', async () => {
    await show({ stopped: [STOPPED] });
    expect(text()).toContain(t('tower.badgePhotos.stop.title', { n: 1 }));
    expect(text()).toContain(t('tower.badgePhotos.stop.lede'));
    expect(text()).toContain('Baraka Mwangi');
    expect(text()).toContain(`DRV-0A1B2C3D · Stop Fleet · ${countryNameOf('KE', null)}`);
    expect(text()).toContain(t('tower.badgePhotos.stop.since', { date: new Date(AT).toLocaleDateString(readerLocale()) }));
    expect(text()).toContain(t('tower.badgePhotos.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Three numbers at two shops were not theirs' }));
    // The call: the number asked only when pressed; why they may drive again is how a driver with no number hears from us.
    expect(reach).not.toHaveBeenCalled();
    await tap(button('tower.badgePhotos.callDriver'));
    expect(reach).toHaveBeenCalledWith('did:glos:baraka');
    expect(text()).toContain(t('tower.badgePhotos.callNoneDriver'));
    await tap(button('tower.badgePhotos.history'));
    expect(history).toHaveBeenCalledWith('did:glos:baraka');
    await tap(button('tower.badgePhotos.stop.againAsk'));
    await typeInto(fieldOf('tower.badgePhotos.stop.againWhy'), 'Their office showed the new card');
    await tap(button('tower.badgePhotos.stop.againDo'));
    expect(again).toHaveBeenCalledWith('did:glos:baraka', 'Their office showed the new card', AT);
    await show({ stopped: [] });
    expect(text()).not.toContain(t('tower.badgePhotos.stop.title', { n: 0 }));
    expect(button('tower.badgePhotos.stop.againAsk')).toBeUndefined();
    await show({ stopped: null });
    expect(button('tower.badgePhotos.stop.againAsk')).toBeUndefined();
  });

  it('one driver on two lists: what is written on one row stays on that row, also when the other comes back', async () => {
    const both = { reason: 'Numbers not theirs', at: AT, by: 'Juma Mwangi' };
    const missed = { ...MISSED, stopped: both };
    const listed = { ...STOPPED, did: MISSED.did, displayName: MISSED.displayName, stopped: both };
    await show({ misses: [missed], stopped: [listed] });
    const [first, second] = buttons('tower.badgePhotos.stop.againAsk');
    expect(second).toBeTruthy();
    await tap(first);
    expect(fieldsOf('tower.badgePhotos.stop.againWhy')).toHaveLength(1);
    await typeInto(fieldsOf('tower.badgePhotos.stop.againWhy')[0], 'Written on the first row');
    // The list of drivers stopped read again without them, then with them: their row there opens closed, its words empty.
    await show({ misses: [missed], stopped: [] });
    await show({ misses: [missed], stopped: [listed] });
    expect(fieldsOf('tower.badgePhotos.stop.againWhy')).toHaveLength(1);
    await tap(buttons('tower.badgePhotos.stop.againAsk')[1]);
    const fields = fieldsOf('tower.badgePhotos.stop.againWhy');
    expect(fields).toHaveLength(2);
    expect(fields.map((f) => f.value)).toEqual(['Written on the first row', '']);
  });

  it('on the badge found by its number: stopped there, then the badge read again', async () => {
    const found = { did: 'did:glos:amos', displayName: 'Amos Kiprotich', badgeId: 'DRV-9F8E7D6C' };
    find = vi.fn(async () => ({ items: [found] }));
    await show();
    expect(button('tower.badgePhotos.stop.ask')).toBeUndefined();
    await typeInto(withText(host, '.cfield__label', t('tower.badgePhotos.findLabel'))?.closest('label')?.querySelector('input') as unknown as HTMLTextAreaElement, 'DRV-9F8E7D6C');
    await tap(button('tower.badgePhotos.find'));
    expect(find).toHaveBeenCalledTimes(1);
    await tap(button('tower.badgePhotos.stop.ask'));
    await typeInto(fieldOf('tower.badgePhotos.stop.why'), ' A counter says somebody else has the badge ');
    await tap(button('tower.badgePhotos.stop.do'));
    expect(stop).toHaveBeenCalledWith('did:glos:amos', 'A counter says somebody else has the badge');
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('in the history: stopped from driving, and let drive again, each with who and why', async () => {
    history = vi.fn(async () => [
      { act: 'driveAgain', at: '2026-12-06T15:00:00.000Z', who: 'staff', by: 'Amina', reason: 'Their office showed the new card' },
      { act: 'stopped', at: AT, who: 'staff', by: 'Juma', reason: 'Three numbers at two shops were not theirs' },
    ]);
    await show({ stopped: [STOPPED] });
    await tap(button('tower.badgePhotos.history'));
    expect(text()).toContain(t('tower.badgePhotos.step.driveAgain'));
    expect(text()).toContain(t('tower.badgePhotos.step.stopped'));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Juma' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Their office showed the new card' }));
  });
});
