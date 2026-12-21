// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import '../driver/english';
import { BadgePhotoSheet } from './screens/BadgePhotoSheet';
import type { DriverActions, DriverState } from './useDriverApp';

/*
 * 2026-12-05 — A COURIER'S NEW BADGE PHOTO, TAPPED THROUGH (the owner: "Improve as recommended"): the face and the photo of
 * the ID are each taken and sent up on their own; "Send both to SeeBuyGet" waits for both — the face alone, or the ID alone,
 * sends nothing — then sends the two the phone holds and clears them once SeeBuyGet has them; a refusal is said in the sheet,
 * and both photos stay, to send again.
 */
type Driver = NonNullable<DriverState['driver']>;
const courier = { did: 'did:glos:neema', displayName: 'Neema Wanjiru' } as Driver;

describe('a courier sends a new badge photo', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    if (typeof URL.createObjectURL !== 'function') URL.createObjectURL = vi.fn(() => 'blob:photo') as never;
    if (typeof URL.revokeObjectURL !== 'function') URL.revokeObjectURL = vi.fn() as never;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const open = async (sendBadgePhoto: DriverActions['sendBadgePhoto']) => {
    const uploads: string[] = [];
    const actions = {
      badgePhotoShown: async () => ({}),
      sendBadgePhoto,
      uploadPhoto: vi.fn(async (kind: string) => {
        uploads.push(kind);
        return kind === 'avatar' ? 'med_face' : 'med_id';
      }),
    } as unknown as DriverActions;
    await act(async () => render(<BadgePhotoSheet state={{ driver: courier, busy: null } as unknown as DriverState} actions={actions} onClose={() => undefined} />, host));
    return uploads;
  };
  const send = () => withText(host, 'button', t('driver.badgePhoto.send')) as HTMLButtonElement | undefined;
  /** A photo taken in a field, as the phone's camera hands it over. */
  const take = async (id: string) => {
    const input = host.querySelector(`#${id}`) as HTMLInputElement | null;
    if (!input) throw new Error(`no field #${id}`);
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], `${id}.jpg`, { type: 'image/jpeg' })] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };

  it('waits for both photos, sends the two, and clears them once SeeBuyGet has them', async () => {
    const sendBadgePhoto = vi.fn(async () => null);
    const uploads = await open(sendBadgePhoto);
    expect(send()?.disabled).toBe(true);
    expect(document.body.textContent).not.toContain(t('driver.badgePhoto.notSentTitle'));
    // The face alone sends nothing.
    await take('badge-face');
    expect(uploads).toEqual(['avatar']);
    // 2026-12-21 — a photo just taken is said to be not sent yet, under what counters see, with what is still to do.
    expect(document.body.textContent).toContain(t('driver.badgePhoto.notSentTitle'));
    expect(document.body.textContent).toContain(t('driver.badgePhoto.notSentNeedsId'));
    expect(send()?.disabled).toBe(true);
    await tap(send());
    expect(sendBadgePhoto).not.toHaveBeenCalled();
    // With the ID too: the two the phone holds.
    await take('badge-id');
    expect(uploads).toEqual(['avatar', 'kyc_id']);
    expect(send()?.disabled).toBe(false);
    expect(document.body.textContent).toContain(t('driver.badgePhoto.notSentReady'));
    await tap(send());
    expect(sendBadgePhoto).toHaveBeenCalledTimes(1);
    expect(sendBadgePhoto).toHaveBeenCalledWith('med_face', 'med_id');
    // With SeeBuyGet: both fields empty again, so nothing goes twice.
    expect(send()?.disabled).toBe(true);
    expect(document.body.textContent).not.toContain(t('driver.badgePhoto.notSentTitle'));
  });

  it('the ID alone sends nothing either', async () => {
    const sendBadgePhoto = vi.fn(async () => null);
    await open(sendBadgePhoto);
    await take('badge-id');
    expect(send()?.disabled).toBe(true);
  });

  it('a refusal is said in the sheet, and both photos stay to send again', async () => {
    const sendBadgePhoto = vi.fn(async () => ({ code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'The two photos could not be attached.', retryable: false }));
    await open(sendBadgePhoto as unknown as DriverActions['sendBadgePhoto']);
    await take('badge-face');
    await take('badge-id');
    await tap(send());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('The two photos could not be attached.');
    expect(send()?.disabled).toBe(false);
    await tap(send());
    expect(sendBadgePhoto).toHaveBeenCalledTimes(2);
  });
});

/*
 * 2026-12-05 — "THIS IS NOT ME", TAPPED THROUGH (the owner: "build in the order as recommended", the fourth of the five):
 * under the photo counters show, one tap asks, and only "Yes, take it off" takes it off every counter; "Keep it" sends nothing.
 * A refusal is said where it was asked. A photo SeeBuyGet kept after the driver said so says why and where to write, with no
 * way to say it again; with no photo shown, there is nothing to say it of.
 */
describe('a driver says the badge photo counters show is not them', () => {
  let host: HTMLElement;
  const PHOTO = 'data:image/png;base64,iVBORw0KGgo=';
  const ADDED = '2026-12-01T08:00:00.000Z';
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const open = async (driver: Driver, badgePhotoNotMe: DriverActions['badgePhotoNotMe'], photo: string | null = PHOTO, busy: string | null = null) => {
    const actions = { badgePhotoShown: async () => (photo ? { photo } : {}), badgePhotoNotMe, sendBadgePhoto: vi.fn(), uploadPhoto: vi.fn() } as unknown as DriverActions;
    await act(async () => render(<BadgePhotoSheet state={{ driver, busy } as unknown as DriverState} actions={actions} onClose={() => undefined} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const shown = { ...courier, portrait: { photoRef: 'med_now', addedAt: ADDED } } as Driver;

  it('asks first, and only a yes takes it off every counter', async () => {
    const notMe = vi.fn(async () => null);
    await open(shown, notMe);
    expect(host.textContent).toContain(t('driver.badgePhoto.notMeHint'));
    expect(button('driver.badgePhoto.notMeYes')).toBeUndefined();
    await tap(button('driver.badgePhoto.notMe'));
    expect(host.textContent).toContain(t('driver.badgePhoto.notMeAsk'));
    expect(notMe).not.toHaveBeenCalled();
    // Kept: nothing sent, and the way to say it is back.
    await tap(button('driver.badgePhoto.notMeKeep'));
    expect(notMe).not.toHaveBeenCalled();
    expect(button('driver.badgePhoto.notMeYes')).toBeUndefined();
    await tap(button('driver.badgePhoto.notMe'));
    await tap(button('driver.badgePhoto.notMeYes'));
    expect(notMe).toHaveBeenCalledTimes(1);
    expect(button('driver.badgePhoto.notMeYes')).toBeUndefined();
  });

  it('a refusal is said where it was asked, and the question stays', async () => {
    const notMe = vi.fn(async () => ({ code: 'INVALID_STATE', status: 400, title: 'Refused', detail: 'Counters show no badge photo of you: there is nothing to take off', retryable: false }));
    await open(shown, notMe as unknown as DriverActions['badgePhotoNotMe']);
    await tap(button('driver.badgePhoto.notMe'));
    await tap(button('driver.badgePhoto.notMeYes'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Counters show no badge photo of you: there is nothing to take off');
    expect(button('driver.badgePhoto.notMeYes')).toBeDefined();
    // Asked to keep it after all: the refusal goes with the question, and is not there when it is asked again.
    await tap(button('driver.badgePhoto.notMeKeep'));
    expect(host.textContent).not.toContain('Counters show no badge photo of you');
    await tap(button('driver.badgePhoto.notMe'));
    expect(button('driver.badgePhoto.notMeYes')).toBeDefined();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('a photo counters show that is not on the driver’s record as theirs (one from the papers): nothing to say it of here', async () => {
    // The server takes off only a photo it holds as the driver's badge photo; the sheet offers nothing it would refuse.
    await open({ ...courier } as Driver, vi.fn(async () => null));
    expect(host.querySelector('.badgeholder img')).not.toBeNull();
    expect(button('driver.badgePhoto.notMe')).toBeUndefined();
  });

  it('presses nothing twice while SeeBuyGet is answering', async () => {
    await open(shown, vi.fn(async () => null), PHOTO, 'badge-photo-not-me');
    await tap(button('driver.badgePhoto.notMe'));
    expect(button('driver.badgePhoto.notMeYes')?.disabled).toBe(true);
  });

  it('a photo SeeBuyGet kept after they said so: why, and where to write, with no way to say it again', async () => {
    const notMe = vi.fn(async () => null);
    await open({ ...shown, portrait: { photoRef: 'med_now', addedAt: ADDED, upheld: { reason: 'Your office confirmed it is you', at: ADDED } } } as Driver, notMe);
    expect(host.textContent).toContain(t('driver.badgePhoto.keptTitle'));
    expect(host.textContent).toContain('Your office confirmed it is you');
    expect(host.textContent).toContain(t('driver.badgePhoto.notYou'));
    expect(button('driver.badgePhoto.notMe')).toBeUndefined();
  });

  it('with no photo shown at counters, there is nothing to say it of', async () => {
    await open(shown, vi.fn(async () => null), null);
    expect(button('driver.badgePhoto.notMe')).toBeUndefined();
    expect(host.textContent).not.toContain(t('driver.badgePhoto.notMeHint'));
  });
});
