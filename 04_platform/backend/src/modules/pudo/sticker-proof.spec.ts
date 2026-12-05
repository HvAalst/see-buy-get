import { GlosError } from '../../foundation/http/glos-error';
import { said } from './notice-words/say';
import { checkTyped, LIVE_GRACE_MS, LIVE_WINDOW_MS, slipOf, STICKER_ALPHABET, stickerParts, StickerProofs, TRIED_KEPT, WRONG_TO_CLOSE } from './sticker-proof';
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
  // 2026-12-05 — a wrong check code with every character moved on by `k`: never a slip of the right one, and another for
  // each `k`, so each is counted (the same wrong code again counts once); and a made-up secret of its own for each `k`.
  const wrongOf = (check: string, k: number) => [...check].map((c) => STICKER_ALPHABET[(STICKER_ALPHABET.indexOf(c) + k) % STICKER_ALPHABET.length]).join('');
  const madeUp = (k: number) => STICKER_ALPHABET[k % STICKER_ALPHABET.length].repeat(24);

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
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('tote_2', { check: wrongOf(label.check, i) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.typingClosed('tote_2')).toBe(false);
    expect(codeOf(() => proofs.prove('tote_2', { check: wrongOf(label.check, WRONG_TO_CLOSE) }, words))).toBe('CODE_LOCKED');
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
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('tote_2', { qr: `BAG-X:${madeUp(i)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.typingClosed('tote_2')).toBe(false);
    expect(codeOf(() => proofs.prove('tote_2', { qr: `BAG-X:${madeUp(WRONG_TO_CLOSE)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.typingClosed('tote_2')).toBe(true);
    expect(codeOf(() => proofs.prove('tote_2', { check: label.check }, words))).toBe('CODE_LOCKED');
  });

  it('starts the count again after a right one', () => {
    const proofs = fresh();
    const label = proofs.label('vehicle', 'veh_1', 'VEH-1');
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('veh_1', { check: wrongOf(label.check, i) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.prove('veh_1', { check: label.check }, words)).toBe('typed');
    for (let i = 1; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('veh_1', { check: wrongOf(label.check, i) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.typingClosed('veh_1')).toBe(false);
  });

  // 2026-12-05 — the badge's rules for a sticker's check code (the owner: "Improve as recommended").
  it('counts no slip of the check code, and the same wrong code once — five different ones still close typing', () => {
    const proofs = fresh();
    const { check } = proofs.label('tote', 'tote_slip', 'BAG-S');
    const at = (i: number, c: string) => check.slice(0, i) + c + check.slice(i + 1);
    const nextTo = (c: string) => STICKER_ALPHABET[(STICKER_ALPHABET.indexOf(c) + 1) % STICKER_ALPHABET.length];
    // A character off anywhere, or two side by side swapped where they differ: refused in the same words, counted nowhere.
    const slips = [...check].map((c, i) => at(i, nextTo(c)));
    const swapAt = [...check].findIndex((c, i) => i < check.length - 1 && c !== check[i + 1]);
    if (swapAt >= 0) slips.push(check.slice(0, swapAt) + check[swapAt + 1] + check[swapAt] + check.slice(swapAt + 2));
    for (const slip of slips) {
      expect(slipOf(check, slip)).toBe(true);
      expect(() => proofs.prove('tote_slip', { check: slip }, words)).toThrow(/not the check code of bag BAG-X/);
      expect(codeOf(() => proofs.prove('tote_slip', { check: slip.toLowerCase() }, words))).toBe('CHECK_CODE_WRONG');
    }
    expect(proofs.of('tote_slip').wrong).toBe(0);
    expect(proofs.typingClosed('tote_slip')).toBe(false);
    // Two side by side changed but not swapped, or two apart: no slip — a wrong code.
    expect(slipOf(check, nextTo(check[0]) + nextTo(check[1]) + check.slice(2))).toBe(false);
    expect(slipOf(check, nextTo(check[0]) + check[1] + nextTo(check[2]) + check.slice(3))).toBe(false);
    // The same wrong code ten times: counted once.
    for (let i = 0; i < 10; i += 1) expect(codeOf(() => proofs.prove('tote_slip', { check: wrongOf(check, 1) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.of('tote_slip').wrong).toBe(1);
    // Four more, each another: the fifth different one closes typing.
    for (let i = 2; i < WRONG_TO_CLOSE; i += 1) expect(codeOf(() => proofs.prove('tote_slip', { check: wrongOf(check, i) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.typingClosed('tote_slip')).toBe(false);
    expect(codeOf(() => proofs.prove('tote_slip', { check: wrongOf(check, WRONG_TO_CLOSE) }, words))).toBe('CODE_LOCKED');
    // Its QR code opens it again, and forgets what was tried: the first wrong code counts again from there.
    expect(proofs.prove('tote_slip', { qr: proofs.label('tote', 'tote_slip', 'BAG-S').qr }, words)).toBe('scanned');
    expect(proofs.of('tote_slip')).toMatchObject({ wrong: 0 });
    expect(proofs.of('tote_slip').tried).toBeUndefined();
    expect(codeOf(() => proofs.prove('tote_slip', { check: wrongOf(check, 1) }, words))).toBe('CHECK_CODE_WRONG');
    expect(proofs.of('tote_slip').wrong).toBe(1);
    // The right one typed forgets them too.
    expect(proofs.prove('tote_slip', { check }, words)).toBe('typed');
    expect(proofs.of('tote_slip')).toMatchObject({ wrong: 0 });
    expect(proofs.of('tote_slip').tried).toBeUndefined();
  });

  it('counts the same made-up QR code once, and keeps no more than the last twenty wrong codes', () => {
    const proofs = fresh();
    proofs.label('tote', 'tote_qr', 'BAG-Q');
    for (let i = 0; i < 10; i += 1) expect(codeOf(() => proofs.prove('tote_qr', { qr: `BAG-Q:${madeUp(1)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.of('tote_qr').wrong).toBe(1);
    // Each another made-up one counts, typing closed or not, and only the last twenty are kept to tell a repeat by.
    for (let i = 2; i <= TRIED_KEPT + 5; i += 1) expect(codeOf(() => proofs.prove('tote_qr', { qr: `BAG-Q:${madeUp(i)}` }, words))).toBe('INVALID_INPUT');
    expect(proofs.of('tote_qr').wrong).toBe(TRIED_KEPT + 5);
    expect(proofs.of('tote_qr').tried).toHaveLength(TRIED_KEPT);
    expect(proofs.typingClosed('tote_qr')).toBe(true);
  });

  it('a new sticker stops the old one working, and opens typing', () => {
    const proofs = fresh();
    const old = proofs.label('vehicle', 'veh_2', 'VEH-2');
    for (let i = 1; i <= WRONG_TO_CLOSE; i += 1) codeOf(() => proofs.prove('veh_2', { check: wrongOf(old.check, i) }, words));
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
    expect(() => totes.proveHeld(a, { qr: tagA.qr })).toThrow(/a new tag was made for it/);
    expect(totes.proveHeld(a, { qr: renewed.qr })).toBe('scanned');
  });

  // 2026-12-04 — the code on the screen of whoever holds the bag (the owner: "I love the idea of point 1 and 2").
  it('makes a live code that changes every 30 seconds, is good for its window and a grace, and is never the printed one', () => {
    const proofs = fresh();
    const printed = proofs.label('tote', 'tote_live', 'BAG-L');
    const t0 = Date.parse('2026-12-04T10:00:00.000Z');
    const a = proofs.live('tote', 'tote_live', 'BAG-L', t0);
    // The same shape as a printed tag, so every scanner reads it; the same check code; said when it changes.
    expect(a.qr).toMatch(/^sbg:tote:BAG-L:[2-9A-HJKMNP-Z]{24}$/);
    expect(a.qr).not.toBe(printed.qr);
    expect(a.check).toBe(printed.check);
    expect(a.changesAt).toBe(new Date(t0 + LIVE_WINDOW_MS).toISOString());
    // The same within its window; another after it.
    expect(proofs.live('tote', 'tote_live', 'BAG-L', t0 + LIVE_WINDOW_MS - 1).qr).toBe(a.qr);
    const b = proofs.live('tote', 'tote_live', 'BAG-L', t0 + LIVE_WINDOW_MS);
    expect(b.qr).not.toBe(a.qr);
    const secretOf = (qr: string) => qr.split(':').pop()!;
    expect(proofs.seen('tote_live', secretOf(printed.qr), t0)).toBe('printed');
    expect(proofs.seen('tote_live', secretOf(a.qr), t0 + 5_000)).toBe('live');
    expect(proofs.seen('tote_live', secretOf(a.qr), t0 + LIVE_WINDOW_MS + LIVE_GRACE_MS)).toBe('live');
    // Past its grace it is still the bag's, but late: a step kept on a phone without signal, or a photo of a screen.
    expect(proofs.seen('tote_live', secretOf(a.qr), t0 + LIVE_WINDOW_MS + LIVE_GRACE_MS + 1)).toBe('late');
    // A window not come yet is no code of ours; nor is one altered by a letter.
    expect(proofs.seen('tote_live', secretOf(b.qr), t0)).toBe('other');
    const altered = secretOf(a.qr).slice(0, 23) + (secretOf(a.qr).endsWith('Z') ? 'Y' : 'Z');
    expect(proofs.seen('tote_live', altered, t0 + 5_000)).toBe('other');
    // Scanned, it proves the bag as its printed tag does, and opens typing closed by five wrong codes.
    for (let i = 1; i <= WRONG_TO_CLOSE; i += 1) codeOf(() => proofs.prove('tote_live', { check: wrongOf(printed.check, i) }, words));
    expect(proofs.typingClosed('tote_live')).toBe(true);
    expect(proofs.prove('tote_live', { qr: proofs.live('tote', 'tote_live', 'BAG-L').qr }, words)).toBe('scanned');
    expect(proofs.typingClosed('tote_live')).toBe(false);
    // One that reached us late proves it too: at a counter the bag is in front of whoever scans it, and for a driver's own
    // load where the phone stood is judged before this (MdpService.assertAtBag).
    expect(proofs.prove('tote_live', { qr: a.qr }, words, t0 + LIVE_WINDOW_MS + LIVE_GRACE_MS + 60_000)).toBe('scanned');
  });

  it('a new tag stops its live codes working too, and gives it a key of its own', () => {
    const proofs = fresh();
    proofs.label('tote', 'tote_renew', 'BAG-R');
    const t0 = Date.parse('2026-12-04T11:00:00.000Z');
    const before = proofs.live('tote', 'tote_renew', 'BAG-R', t0);
    proofs.renew('tote_renew');
    const after = proofs.live('tote', 'tote_renew', 'BAG-R', t0);
    expect(after.qr).not.toBe(before.qr);
    expect(proofs.seen('tote_renew', before.qr.split(':').pop()!, t0 + 1_000)).toBe('other');
    expect(codeOf(() => proofs.prove('tote_renew', { qr: before.qr }, words))).toBe('INVALID_INPUT');
    // Another store's codes are not ours: a key of one store proves nothing in another.
    const elsewhere = fresh();
    elsewhere.label('tote', 'tote_renew', 'BAG-R');
    expect(elsewhere.seen('tote_renew', after.qr.split(':').pop()!, t0 + 1_000)).toBe('other');
  });
});
