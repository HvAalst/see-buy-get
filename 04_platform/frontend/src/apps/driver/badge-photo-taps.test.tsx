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
    // The face alone sends nothing.
    await take('badge-face');
    expect(uploads).toEqual(['avatar']);
    expect(send()?.disabled).toBe(true);
    await tap(send());
    expect(sendBadgePhoto).not.toHaveBeenCalled();
    // With the ID too: the two the phone holds.
    await take('badge-id');
    expect(uploads).toEqual(['avatar', 'kyc_id']);
    expect(send()?.disabled).toBe(false);
    await tap(send());
    expect(sendBadgePhoto).toHaveBeenCalledTimes(1);
    expect(sendBadgePhoto).toHaveBeenCalledWith('med_face', 'med_id');
    // With SeeBuyGet: both fields empty again, so nothing goes twice.
    expect(send()?.disabled).toBe(true);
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
