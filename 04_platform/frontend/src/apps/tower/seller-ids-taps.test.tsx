// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { SellerIdsPanel } from './screens/QueuesScreen';
import { stamp, stampDay, standardStamps } from './stamp';
import type { SellerIdRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-30 — THE ID OF SOMEBODY WHO SELLS IN A CHAT, TAPPED THROUGH: the photo comes through its own door; what to look at, and that
 * the photo is deleted with the answer, are said before anybody answers; a no needs the reason the seller reads. Everybody here is made up.
 */
const row = (over: Partial<SellerIdRow> = {}): SellerIdRow => ({ vendorId: 'vnd_1', name: 'Wanjiku’s bags', country: 'KE', since: '2026-12-29T08:00:00.000Z', sentAt: '2026-12-30T08:00:00.000Z', photoRef: 'med_card', ...over });

describe('a seller’s ID in staff’s queue', () => {
  let host: HTMLElement;
  let decide: ReturnType<typeof vi.fn>;
  let account: ReturnType<typeof vi.fn>;
  let photo: ReturnType<typeof vi.fn>;
  let general: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    standardStamps();
    // The server's rule book is never reached here: the law as written stands (shared/idNumbers.ts).
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:card', revokeObjectURL: () => undefined }));
    host = document.createElement('div');
    document.body.appendChild(host);
    decide = vi.fn(async () => undefined);
    account = vi.fn(async () => undefined);
    photo = vi.fn(async () => ({ data: new Blob(['png'], { type: 'image/png' }), error: undefined }));
    general = vi.fn(async () => ({ data: null, error: { status: 404 } }));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
    standardStamps(false);
  });
  const show = async (rows: SellerIdRow[] | null, busyId: string | null = null) => {
    const state = { sellerIds: rows, busyId, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const client = { api: { sellerIdPhotoBlob: photo, mediaBlob: general } };
    const actions = { client: () => client, decideSellerId: decide, decideSellerAccount: account } as unknown as TowerActions;
    await act(async () => render(<SellerIdsPanel state={state} actions={actions} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const why = () => withText(host, '.cfield__label', t('tower.sellerIds.whyLabel'))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | undefined;
  const type = async (value: string) => {
    const el = why()!;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('shows who sells, since when the photo waits, and the photo through the seller’s own door', async () => {
    await show([row()]);
    expect(text()).toContain(t('tower.sellerIds.count', { n: 1 }));
    expect(text()).toContain('Wanjiku’s bags');
    expect(text()).toContain(stamp('2026-12-30T08:00:00.000Z'));
    expect(photo.mock.calls).toEqual([['vnd_1']]);
    expect(general).not.toHaveBeenCalled();
  });

  it('says what to look at and that the photo is deleted, before anything is pressed; the BSN only for a seller in the Netherlands', async () => {
    await show([row()]);
    expect([...host.querySelectorAll('[data-seller-look] li')].map((li) => li.textContent)).toEqual([t('tower.sellerIds.look.id'), t('tower.sellerIds.look.read'), t('tower.sellerIds.look.date'), t('tower.sellerIds.look.theirs'), t('tower.sellerIds.look.name', { page: '@wanjikus-bags' })]);
    // A name in other letters than ours gives the page name the server falls back on.
    await show([row({ name: 'ሐና ፋሽን', country: 'ET' })]);
    expect(host.querySelector('[data-seller-page]')!.textContent).toBe(t('tower.sellerIds.look.name', { page: '@seller-et' }));
    await show([row()]);
    expect(host.querySelector('[data-seller-deleted]')!.textContent).toBe(t('tower.sellerIds.deleted'));
    expect(host.querySelector('[data-seller-bsn]')).toBeNull();
    await show([row({ country: 'NL' })]);
    expect(host.querySelector('[data-seller-bsn]')!.textContent).toContain('BSN');
  });

  it('one tap says it is their ID', async () => {
    await show([row()]);
    await tap(button('tower.sellerIds.yes'));
    expect(decide.mock.calls).toEqual([['vnd_1', 'med_card', true]]);
  });

  it('asks for another photo only with a reason, which the seller reads', async () => {
    await show([row()]);
    expect(why()).toBeUndefined();
    await tap(button('tower.sellerIds.no'));
    expect(button('tower.sellerIds.sendBack')!.disabled).toBe(true);
    await type('   ');
    await tap(button('tower.sellerIds.sendBack'));
    expect(decide).not.toHaveBeenCalled();
    await type(' The date cannot be read ');
    await tap(button('tower.sellerIds.sendBack'));
    expect(decide.mock.calls).toEqual([['vnd_1', 'med_card', false, 'The date cannot be read']]);
  });

  it('a photo sent again is a new one: the reason written about the first is not on it', async () => {
    await show([row()]);
    await tap(button('tower.sellerIds.no'));
    await type('Too dark');
    await show([row({ sentAt: '2026-12-30T09:00:00.000Z', photoRef: 'med_card2' })]);
    expect(why()).toBeUndefined();
    expect(photo).toHaveBeenCalledTimes(2);
  });

  it('says beside the ID that they are paid on the account of a seller we stopped, and asks about that alone once the ID was looked at', async () => {
    const twin = { at: '2026-12-20T08:00:00.000Z', country: 'KE', name: 'Bags of A.', reason: 'Took money and sent nothing' };
    const said = t('tower.twin.same', { name: 'Bags of A.', date: stampDay(twin.at), reason: twin.reason });
    await show([row({ twin })]);
    expect(text()).toContain(said);
    expect(text()).toContain(t('tower.twin.look'));
    await tap(button('tower.sellerIds.yes'));
    expect(decide).toHaveBeenCalledTimes(1);

    await show([row({ twin, photoRef: undefined, sentAt: '2026-12-31T08:00:00.000Z' })]);
    expect(text()).toContain(said);
    expect(text()).toContain(t('tower.twin.about'));
    expect(host.querySelector('[data-seller-look]')).toBeNull();
    expect(button('tower.sellerIds.yes')).toBeUndefined();
    await tap(button('tower.twin.ok'));
    expect(account.mock.calls).toEqual([['vnd_1', true]]);
    await tap(button('tower.seller.stop'));
    const el = withText(host, '.cfield__label', t('tower.seller.why'))!.closest('label')!.querySelector('textarea')!;
    await act(async () => {
      el.value = 'The same person again';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap([...host.querySelectorAll('button')].filter((b) => b.textContent?.includes(t('tower.seller.stop'))).pop());
    expect(account.mock.calls[1]).toEqual(['vnd_1', false, 'The same person again']);
    expect(decide).toHaveBeenCalledTimes(1);

    // Left since, and stopped in another country: only what may be said.
    await show([row({ twin: { ...twin, name: undefined }, photoRef: undefined })]);
    expect(text()).toContain(t('tower.twin.left', { date: stampDay(twin.at), reason: twin.reason }));
    await show([row({ twin: { at: twin.at, country: 'UG' }, photoRef: undefined })]);
    expect(text()).toContain(t('tower.twin.abroad', { date: stampDay(twin.at), country: 'Uganda' }));
  });

  it('presses nothing while the row is being answered; none waiting and not read yet are two sentences', async () => {
    await show([row()], 'vnd_1');
    expect([button('tower.sellerIds.yes')!.disabled, button('tower.sellerIds.no')!.disabled]).toEqual([true, true]);
    await show([]);
    expect(text()).toContain(t('tower.sellerIds.none'));
    await show(null);
    expect(text()).toContain(t('tower.queues.loading'));
    expect(text()).not.toContain(t('tower.sellerIds.none'));
  });

  it('stands on the screen “Joining the network”, before the riders’ ID photos', () => {
    const src = readFileSync(join('src', 'apps/tower/screens/QueuesScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toMatch(/<SellerIdsPanel state=\{state\} actions=\{actions\} \/>\s*<RiderIdsPanel state=\{state\} actions=\{actions\} \/>/);
  });
});
