import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { lineOf, sheetOf } from './loadHarness';
import type { Claimable } from './types';

/*
 * 2026-12-09 — S7, ON THE DRIVER'S CARD BEFORE THE DRIVE (the owner: "Only a sender can declare what's on their CMR with a driver
 * carrying the note"). A load whose sender has not yet given its word on its codes is not taken over; the card says so while the
 * load is still to collect, so the driver asks the sender before driving there, not at the gate.
 */
describe('the driver’s card, waiting for the sender’s word', () => {
  const codes = [{ country: 'BG' as const, kind: 'UTN' as const, code: 'BG12345678', validThrough: '2099-01-23' }];
  const claim = (over: Partial<Claimable>): Claimable => ({ kind: 'freight', ref: 'frt_1', code: 'FRT-1', status: 'claimed', pickupLabel: 'Utrecht yard', destLabel: 'Plovdiv store', weightKg: 900, fiscalCodes: codes, ...over }) as unknown as Claimable;
  // 2026-12-27 — the card is the load's sheet, opened from its line in My loads.
  const screen = (c: Claimable) => sheetOf(c);
  const title = t('driver.loads.senderWordTitle');
  const detail = t('driver.loads.senderWordDetail');

  it('says it waits, and to ask the sender before driving there, with a sign beside the words', () => {
    expect(title).toBe('Waits for the sender’s word');
    const html = screen(claim({ fiscalWordAwaited: true }));
    expect(html).toContain(title);
    expect(html).toContain(detail);
    // Never colour alone: the note carries its icon and its words.
    expect(html).toMatch(/note note--warn/);
    // …and on its line in the list, before it is opened.
    expect(lineOf(claim({ fiscalWordAwaited: true }))).toContain(title);
  });

  it('says nothing once the word is given, or on the road', () => {
    expect(screen(claim({}))).not.toContain(title);
    expect(screen(claim({ status: 'in_transit', fiscalWordAwaited: true }))).not.toContain(title);
  });
});
