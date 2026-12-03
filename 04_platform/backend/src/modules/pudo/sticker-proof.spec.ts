import { GlosError } from '../../foundation/http/glos-error';
import { said } from './notice-words/say';
import { checkTyped, stickerParts, StickerProofs, WRONG_TO_CLOSE } from './sticker-proof';
import { ToteService } from './tote.service';

/** 2026-12-03 — a QR code and a typed code that must match (the owner: "someone on a sofa can just try writing codes"). */
describe('a sticker’s QR code and check code', () => {
  const words = {
    needed: said('refuse.sticker.bagProofNeeded', { code: 'BAG-X' }),
    wrongCheck: said('refuse.sticker.bagCheckWrong', { code: 'BAG-X' }),
    closed: said('refuse.sticker.bagTypingClosed', { code: 'BAG-X' }),
    otherQr: said('refuse.sticker.bagOtherQr', { code: 'BAG-X' }),
  };
  const codeOf = (f: () => unknown): string | undefined => {
    try {
      f();
    } catch (e) {
      return (e as GlosError).code;
    }
    return undefined;
  };
  let n = 0;
  const fresh = () => new StickerProofs(`test-stickers-${++n}`);

  it('reads the number and the secret out of what was scanned, and leaves anything else whole', () => {
    expect(stickerParts('sbg:tote:BAG-7K3Q9M:23456789ABCDEFGHJKMNPQRS')).toEqual({ code: 'BAG-7K3Q9M', secret: '23456789ABCDEFGHJKMNPQRS' });
    expect(stickerParts('VEH-1A2B:23456789abcdefghjkmnpqrs')).toEqual({ code: 'VEH-1A2B', secret: '23456789ABCDEFGHJKMNPQRS' });
    expect(stickerParts('sbg:tote:BAG-7K3Q9M')).toEqual({ code: 'BAG-7K3Q9M' });
    expect(stickerParts(' KDA 123A ')).toEqual({ code: 'KDA 123A' });
    // A GS1 web address, or a secret of the wrong length or letters, is no secret: left whole.
    expect(stickerParts('https://id.gs1.org/8003/0871234567890BAG-1')).toEqual({ code: 'https://id.gs1.org/8003/0871234567890BAG-1' });
    expect(stickerParts('BAG-1:ABC')).toEqual({ code: 'BAG-1:ABC' });
    expect(stickerParts('BAG-1:0OIL0OIL0OIL0OIL0OIL0OIL')).toEqual({ code: 'BAG-1:0OIL0OIL0OIL0OIL0OIL0OIL' });
    expect(stickerParts(undefined)).toEqual({ code: '' });
    expect(checkTyped(' k7m-2qx ')).toBe('K7M2QX');
  });

  it('says how it was shown: its QR code scanned, or the check code typed — and needs one of them', () => {
    const proofs = fresh();
    const label = proofs.label('tote', 'tote_1', 'BAG-X');
    expect(label.qr).toMatch(/^sbg:tote:BAG-X:[2-9A-HJKMNP-Z]{24}$/);
    expect(label.check).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect(proofs.label('tote', 'tote_1', 'BAG-X')).toEqual(label); // kept, not made again
    expect(proofs.prove('tote_1', { qr: label.qr }, words)).toBe('scanned');
    expect(proofs.prove('tote_1', { check: `${label.check.slice(0, 3).toLowerCase()} ${label.check.slice(3)}` }, words)).toBe('typed');
    expect(codeOf(() => proofs.prove('tote_1', {}, words))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => proofs.prove('tote_1', undefined, words))).toBe('FIELD_REQUIRED');
    expect(() => proofs.prove('tote_1', {}, words)).toThrow(/Scan the QR code on bag BAG-X, or type its number with the check code/);
  });

  it('counts wrong check codes, closes typing at the fifth until the QR code is scanned, and counts a made-up QR code too', () => {
    const proofs = fresh();
    const label = proofs.label('tote', 'tote_2', 'BAG-X');
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('tote_2', { check: 'ZZZZZZ' }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.typingClosed('tote_2')).toBe(false);
    expect(codeOf(() => proofs.prove('tote_2', { check: 'ZZZZZZ' }, words))).toBe('CODE_LOCKED');
    expect(proofs.typingClosed('tote_2')).toBe(true);
    // Closed: even the right check code is refused…
    expect(codeOf(() => proofs.prove('tote_2', { check: label.check }, words))).toBe('CODE_LOCKED');
    expect(() => proofs.prove('tote_2', { check: label.check }, words)).toThrow(/Typing is closed for bag BAG-X/);
    // …a QR code of this number with another secret is refused as one, and counted…
    expect(codeOf(() => proofs.prove('tote_2', { qr: `sbg:tote:BAG-X:${'Z'.repeat(24)}` }, words))).toBe('INVALID_INPUT');
    // …and the real one opens typing again.
    expect(proofs.prove('tote_2', { qr: label.qr }, words)).toBe('scanned');
    expect(proofs.typingClosed('tote_2')).toBe(false);
    expect(proofs.prove('tote_2', { check: label.check }, words)).toBe('typed');
    // Made-up QR codes count toward closing as wrong check codes do: a guesser cannot switch to inventing secrets.
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('tote_2', { qr: `BAG-X:${'Y'.repeat(24)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.typingClosed('tote_2')).toBe(false);
    expect(codeOf(() => proofs.prove('tote_2', { qr: `BAG-X:${'Y'.repeat(24)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.typingClosed('tote_2')).toBe(true);
    expect(codeOf(() => proofs.prove('tote_2', { check: label.check }, words))).toBe('CODE_LOCKED');
  });

  it('starts the count again after a right one', () => {
    const proofs = fresh();
    const label = proofs.label('vehicle', 'veh_1', 'VEH-1');
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('veh_1', { check: 'ZZZZZZ' }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.prove('veh_1', { check: label.check }, words)).toBe('typed');
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('veh_1', { check: 'ZZZZZZ' }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.typingClosed('veh_1')).toBe(false);
  });

  it('a new sticker stops the old one working, and opens typing', () => {
    const proofs = fresh();
    const old = proofs.label('vehicle', 'veh_2', 'VEH-2');
    for (let i = 0; i < WRONG_TO_CLOSE; i += 1) codeOf(() => proofs.prove('veh_2', { check: 'ZZZZZZ' }, words));
    expect(proofs.typingClosed('veh_2')).toBe(true);
    proofs.renew('veh_2');
    const now = proofs.label('vehicle', 'veh_2', 'VEH-2');
    expect(now.qr).not.toBe(old.qr);
    expect(proofs.typingClosed('veh_2')).toBe(false);
    expect(codeOf(() => proofs.prove('veh_2', { qr: old.qr }, words))).toBe('INVALID_INPUT');
    expect(proofs.prove('veh_2', { qr: now.qr }, words)).toBe('scanned');
  });

  it('gives a bag a number nobody works out from the last one, and proves the bag by its own tag only', () => {
    const totes = new ToteService();
    const a = totes.register('shop-a');
    const b = totes.register('shop-a');
    expect(a.code).toMatch(/^BAG-[2-9A-HJKMNP-Z]{6}$/);
    expect(b.code).not.toBe(a.code);
    const tagA = totes.sticker(a);
    const tagB = totes.sticker(b);
    // Found by the number in its QR code; the secret never in its record.
    expect(totes.byCodeMaybe(tagA.qr)?.toteId).toBe(a.toteId);
    expect(JSON.stringify(totes.requireById(a.toteId))).not.toContain(tagA.qr.split(':').pop());
    expect(totes.proveHeld(a, { qr: tagA.qr })).toBe('scanned');
    expect(totes.proveHeld(a, { check: tagA.check })).toBe('typed');
    // Bag B's QR code shown for bag A: said as another bag's, not counted against A.
    expect(() => totes.proveHeld(a, { qr: tagB.qr })).toThrow(new RegExp(`That QR code is on bag ${b.code}, not bag ${a.code}`));
    expect(() => totes.proveHeld(a, { check: tagB.check === tagA.check ? 'ZZZZZZ' : tagB.check })).toThrow(new RegExp(`not the check code of bag ${a.code}`));
    // A new tag: the one printed before stops working.
    const renewed = totes.renewSticker(a);
    expect(() => totes.proveHeld(a, { qr: tagA.qr })).toThrow(/a new tag was printed for it/);
    expect(totes.proveHeld(a, { qr: renewed.qr })).toBe('scanned');
  });
});
