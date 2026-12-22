import { describe, expect, it } from 'vitest';
import { EMPTY_PERSON_LOAD, personLoadBlocker, personLoadBody, type PersonLoadForm } from './personLoads';

/** 2026-11-13 — a person posts a load (unusual loads, U5): asked in order, sent as said; a person names no rate. */
const filled = (over: Partial<PersonLoadForm> = {}): PersonLoadForm => ({
  ...EMPTY_PERSON_LOAD('+256700123456'),
  description: 'A fridge',
  weightKg: '60',
  from: { label: 'Ntinda', pin: { lat: 0.35, lng: 32.6 } },
  to: { label: 'Entebbe', pin: { lat: 0.05, lng: 32.46 } },
  // 2026-12-22 — CMR box 1, confirmed for this load.
  senderName: 'Sam',
  senderAddress: 'Plot 12, Ntinda',
  senderConfirmed: true,
  ...over,
});

describe('a person’s load, on the Send app', () => {
  it('asks what is missing, in the order the form asks it', () => {
    expect(personLoadBlocker(EMPTY_PERSON_LOAD())).toBe('send.load.needWhat');
    expect(personLoadBlocker(filled({ weightKg: '0' }))).toBe('send.load.needKg');
    expect(personLoadBlocker(filled({ from: { label: 'Ntinda', pin: null } }))).toBe('send.load.needFrom');
    expect(personLoadBlocker(filled({ to: { label: '', pin: { lat: 0, lng: 32 } } }))).toBe('send.load.needTo');
    expect(personLoadBlocker(filled({ contactPhone: ' ' }))).toBe('send.load.needPhone');
    // 2026-12-22 — who sends it, and their word that it is right; how many packages, only where said, and 1 to 99.
    expect(personLoadBlocker(filled({ senderAddress: ' ' }))).toBe('send.load.needSender');
    expect(personLoadBlocker(filled({ senderName: '' }))).toBe('send.load.needSender');
    expect(personLoadBlocker(filled({ senderConfirmed: false }))).toBe('send.load.needSenderConfirm');
    for (const packages of ['0', '100', '1.5']) expect(personLoadBlocker(filled({ packages }))).toBe('send.load.needPackages');
    expect(personLoadBlocker(filled({ packages: '3' }))).toBeNull();
    expect(personLoadBlocker(filled({ work: { ...filled().work, needs: 'two' } }))).toBe('work.needHandsPickup');
    expect(personLoadBlocker(filled())).toBeNull();
  });

  it('sends what was said, and no rate', () => {
    const body = personLoadBody(filled({ weightKg: '60,5', note: ' Ring twice ' }));
    expect(body).toEqual({ description: 'A fridge', weightKg: 60.5, sender: { name: 'Sam', address: 'Plot 12, Ntinda' }, pickupLabel: 'Ntinda', pickupLocation: { lat: 0.35, lng: 32.6 }, destLabel: 'Entebbe', destLocation: { lat: 0.05, lng: 32.46 }, contactPhone: '+256700123456', instructions: 'Ring twice' });
    expect(body).not.toHaveProperty('commitMode');
    expect(body).not.toHaveProperty('packages');
    expect(personLoadBody(filled({ packages: '3', senderName: ' Sam ' }))).toMatchObject({ packages: 3, sender: { name: 'Sam', address: 'Plot 12, Ntinda' } });
  });

  it('2026-11-15 — names who receives it: their number, email and name go with it; a broken email is said first (plan R2)', () => {
    expect(personLoadBlocker(filled({ receiverEmail: 'not-an-email' }))).toBe('send.load.needEmail');
    expect(personLoadBlocker(filled({ receiverEmail: '' }))).toBeNull();
    const body = personLoadBody(filled({ receiverName: ' Achieng Otieno ', receiverPhone: ' +254712000111 ', receiverEmail: ' achieng@example.com ' }));
    expect(body).toMatchObject({ buyerMobile: '+254712000111', receiverEmail: 'achieng@example.com', receiverName: 'Achieng Otieno' });
    expect(personLoadBody(filled({}))).not.toHaveProperty('buyerMobile');
  });
});
