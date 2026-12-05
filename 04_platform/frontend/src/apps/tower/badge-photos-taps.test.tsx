// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { BadgePhotosPanel } from './screens/QueuesScreen';
import type { BadgePhotoRow } from './queues';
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
    host = document.createElement('div');
    document.body.appendChild(host);
    decide = vi.fn(async () => undefined);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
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
    for (const call of counted) expect(call).toMatch(/, state\.badgePhotos\)$/);
  });
});
