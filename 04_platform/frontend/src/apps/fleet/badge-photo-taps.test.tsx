// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { BadgePhotoSheet, NoBadgePhotoCard } from './screens/BadgePhotoSheet';
import type { DriverRow } from './types';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-05 — A FLEET OFFICE SENDS A DRIVER'S NEW BADGE PHOTO, TAPPED THROUGH (the owner: "Improve as recommended"): the face
 * and the photo of the driver's ID each taken on their own; "Send both to SeeBuyGet" waits for both, sends the two for that
 * driver, and closes the sheet once SeeBuyGet has them; a refusal is said in the sheet, which stays open with both photos.
 */
const amos = { did: 'did:glos:amos', displayName: 'Amos Kiprotich' } as DriverRow;

describe('an office sends a driver’s new badge photo', () => {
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
  const open = async (sendBadgePhoto: FleetActions['sendBadgePhoto'], onClose = vi.fn()) => {
    const uploads: string[] = [];
    const actions = {
      badgePhotoShown: async () => ({}),
      sendBadgePhoto,
      uploadPhoto: vi.fn(async (kind: string) => {
        uploads.push(kind);
        return kind === 'avatar' ? 'med_face' : 'med_id';
      }),
    } as unknown as FleetActions;
    await act(async () => render(<BadgePhotoSheet driver={amos} state={{ busy: null } as unknown as FleetState} actions={actions} onClose={onClose} />, host));
    return { uploads, onClose };
  };
  const send = () => withText(host, 'button', t('fleet.badgePhoto.send')) as HTMLButtonElement | undefined;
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

  it('waits for both photos, sends the two for that driver, and closes once SeeBuyGet has them', async () => {
    const sendBadgePhoto = vi.fn(async () => null);
    const { uploads, onClose } = await open(sendBadgePhoto);
    expect(send()?.disabled).toBe(true);
    await take('badge-face');
    expect(uploads).toEqual(['avatar']);
    expect(send()?.disabled).toBe(true);
    await tap(send());
    expect(sendBadgePhoto).not.toHaveBeenCalled();
    await take('badge-id');
    expect(uploads).toEqual(['avatar', 'kyc_id']);
    expect(send()?.disabled).toBe(false);
    await tap(send());
    expect(sendBadgePhoto).toHaveBeenCalledWith('did:glos:amos', 'med_face', 'med_id');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the ID alone sends nothing either', async () => {
    await open(vi.fn(async () => null));
    await take('badge-id');
    expect(send()?.disabled).toBe(true);
  });

  it('a refusal is said in the sheet, which stays open with both photos', async () => {
    const sendBadgePhoto = vi.fn(async () => ({ code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'That driver is not in your fleet.', retryable: false }));
    const { onClose } = await open(sendBadgePhoto as unknown as FleetActions['sendBadgePhoto']);
    await take('badge-face');
    await take('badge-id');
    await tap(send());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('That driver is not in your fleet.');
    expect(onClose).not.toHaveBeenCalled();
    expect(send()?.disabled).toBe(false);
  });

  it('2026-12-05 — a photo SeeBuyGet put back after the driver said it is not them says why, under the photo counters show', async () => {
    const shown = async (driver: DriverRow, photo: string | undefined) => {
      const actions = { badgePhotoShown: async () => (photo ? { photo } : {}), sendBadgePhoto: vi.fn(), uploadPhoto: vi.fn() } as unknown as FleetActions;
      await act(async () => render(<BadgePhotoSheet driver={driver} state={{ busy: null } as unknown as FleetState} actions={actions} onClose={() => undefined} />, host));
      await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    };
    const kept = { ...amos, portrait: { photoRef: 'med_1', addedAt: '2026-12-01T08:00:00.000Z', upheld: { reason: 'We called the driver: it is them', at: '2026-12-05T08:00:00.000Z' } } } as DriverRow;
    await shown(kept, 'data:image/png;base64,iVBORw0KGgo=');
    expect(host.textContent).toContain(t('fleet.badgePhoto.keptTitle'));
    expect(host.textContent).toContain('We called the driver: it is them');
    // Counters show no photo after all: nothing is said under one.
    await act(async () => render(null, host));
    await shown(kept, undefined);
    expect(host.textContent).not.toContain('We called the driver: it is them');
  });

  it('2026-12-06 — the home screen’s count of drivers with no badge photo opens Drivers in one tap', async () => {
    const onOpen = vi.fn();
    await act(async () => render(<NoBadgePhotoCard drivers={[amos, { ...amos, did: 'did:glos:wanjiru' } as DriverRow]} onOpen={onOpen} />, host));
    expect(host.textContent).toContain(t('fleet.badgePhoto.homeBody', { n: 2 }));
    await tap(withText(host, 'button', t('fleet.nav.drivers')));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
