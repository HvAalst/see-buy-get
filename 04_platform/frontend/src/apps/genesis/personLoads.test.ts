import { describe, expect, it } from 'vitest';
import { EMPTY_PERSON_LOAD, personLoadBlocker, personLoadBody, type PersonLoadForm } from './personLoads';
import { emptyLine, type PackageLineForm } from '../../shared/packageLines';

/** One package of its weight, as most people send. */
const one = (weightKg: string, over: Partial<PackageLineForm> = {}): PackageLineForm => ({ ...emptyLine('piece', weightKg), ...over });

/** 2026-11-13 — a person posts a load (unusual loads, U5): asked in order, sent as said; a person names no rate. */
const filled = (over: Partial<PersonLoadForm> = {}): PersonLoadForm => ({
  ...EMPTY_PERSON_LOAD('+256700123456'),
  description: 'A fridge',
  lines: [one('60')],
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
    expect(personLoadBlocker(filled({ lines: [one('0')] }))).toBe('packages.needWeight');
    expect(personLoadBlocker(filled({ from: { label: 'Ntinda', pin: null } }))).toBe('send.load.needFrom');
    expect(personLoadBlocker(filled({ to: { label: '', pin: { lat: 0, lng: 32 } } }))).toBe('send.load.needTo');
    expect(personLoadBlocker(filled({ contactPhone: ' ' }))).toBe('send.load.needPhone');
    // 2026-12-22 — who sends it, and their word that it is right.
    expect(personLoadBlocker(filled({ senderAddress: ' ' }))).toBe('send.load.needSender');
    expect(personLoadBlocker(filled({ senderName: '' }))).toBe('send.load.needSender');
    expect(personLoadBlocker(filled({ senderConfirmed: false }))).toBe('send.load.needSenderConfirm');
    // 2026-12-24 — the packages, line by line: a whole number of each, 500 at most together, and what a truck can carry.
    for (const count of ['0', '501', '1.5', '']) expect(personLoadBlocker(filled({ lines: [one('60', { count })] })), count).toBe('packages.needCount');
    expect(personLoadBlocker(filled({ lines: [one('60', { count: '300' }), one('60', { count: '201' })] }))).toBe('packages.needFewer');
    expect(personLoadBlocker(filled({ lines: [one('60', { count: '3', lengthCm: '120' })] }))).toBe('packages.needSize');
    expect(personLoadBlocker(filled({ lines: [one('500', { count: '100' })] }))).toBe('send.load.needKg');
    expect(personLoadBlocker(filled({ lines: [one('60'), one('')] }))).toBe('packages.needWeight');
    expect(personLoadBlocker(filled({ lines: [one('60', { count: '3' }), one('12,5')] }))).toBeNull();
    expect(personLoadBlocker(filled({ work: { ...filled().work, needs: 'two' } }))).toBe('work.needHandsPickup');
    expect(personLoadBlocker(filled())).toBeNull();
  });

  it('sends what was said, and no rate', () => {
    const body = personLoadBody(filled({ lines: [one('60,5')], note: ' Ring twice ' }));
    expect(body).toEqual({ description: 'A fridge', weightKg: 60.5, packageLines: [{ count: 1, kind: 'piece', weightKg: 60.5 }], sender: { name: 'Sam', address: 'Plot 12, Ntinda' }, pickupLabel: 'Ntinda', pickupLocation: { lat: 0.35, lng: 32.6 }, destLabel: 'Entebbe', destLocation: { lat: 0.05, lng: 32.46 }, contactPhone: '+256700123456', instructions: 'Ring twice' });
    expect(body).not.toHaveProperty('commitMode');
    // How many there are follows from the lines, on the server: never said twice.
    expect(body).not.toHaveProperty('packages');
    // 2026-12-24 — several packages in one load: a line for each kind, and the weight they come to.
    expect(personLoadBody(filled({ senderName: ' Sam ', lines: [one('240', { count: '2', kind: 'euro_pallet', lengthCm: '120', widthCm: '80', heightCm: '145', contents: ' Tiles ' }), one('60', { kind: 'roll_cage' })] }))).toMatchObject({
      weightKg: 540,
      packageLines: [
        { count: 2, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145, contents: 'Tiles' },
        { count: 1, kind: 'roll_cage', weightKg: 60 },
      ],
      sender: { name: 'Sam', address: 'Plot 12, Ntinda' },
    });
  });

  it('2026-11-15 — names who receives it: their number, email and name go with it; a broken email is said first (plan R2)', () => {
    expect(personLoadBlocker(filled({ receiverEmail: 'not-an-email' }))).toBe('send.load.needEmail');
    expect(personLoadBlocker(filled({ receiverEmail: '' }))).toBeNull();
    const body = personLoadBody(filled({ receiverName: ' Achieng Otieno ', receiverPhone: ' +254712000111 ', receiverEmail: ' achieng@example.com ' }));
    expect(body).toMatchObject({ buyerMobile: '+254712000111', receiverEmail: 'achieng@example.com', receiverName: 'Achieng Otieno' });
    expect(personLoadBody(filled({}))).not.toHaveProperty('buyerMobile');
  });
});
