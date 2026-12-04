import { describe, expect, it } from 'vitest';
import { CHECK_LENGTH, STICKER_ALPHABET, bagTagRead, checkComplete, checkPrinted, checkTyped, stickerProof, stickerScanned } from './sticker';

/**
 * 2026-12-03 — A QR CODE AND A CHECK CODE THAT MUST MATCH. What a screen does with a scan or a typed number: shows the
 * number, keeps the QR code's text aside to send, and sends the check code only when it has the printed shape.
 */
const SECRET = 'K7M2QXABCDEFGHJK23456789';

describe('a sticker scanned or typed', () => {
  it('splits a scan into the number shown and the text sent, with or without the app prefix', () => {
    expect(stickerScanned(`sbg:vehicle:KDA 123A:${SECRET}`)).toEqual({ code: 'KDA 123A', qr: `KDA 123A:${SECRET}` });
    expect(stickerScanned(`BAG-7Q4M2K:${SECRET}`)).toEqual({ code: 'BAG-7Q4M2K', qr: `BAG-7Q4M2K:${SECRET}` });
    // A driver's pass: the number has dashes of its own, the secret is after the last colon.
    expect(stickerScanned(`sbg:badge:DRV-7CFC59B2-482913:${SECRET}`)).toEqual({ code: 'DRV-7CFC59B2-482913', qr: `DRV-7CFC59B2-482913:${SECRET}` });
    // A scanner that gives small letters: the secret is read in capitals, as printed.
    expect(stickerScanned(`BAG-1:${SECRET.toLowerCase()}`).qr).toBe(`BAG-1:${SECRET}`);
  });

  it('leaves a number typed, an old QR code and anything else with a colon whole — no secret is made up', () => {
    expect(stickerScanned('BAG-7Q4M2K')).toEqual({ code: 'BAG-7Q4M2K' });
    expect(stickerScanned('sbg:tote:BAG-7Q4M2K')).toEqual({ code: 'BAG-7Q4M2K' });
    // Too short, too long, or a letter the stickers never print (0, O, 1, I, L): not a secret.
    expect(stickerScanned(`BAG-1:${SECRET.slice(1)}`)).toEqual({ code: `BAG-1:${SECRET.slice(1)}` });
    expect(stickerScanned(`BAG-1:${SECRET}2`)).toEqual({ code: `BAG-1:${SECRET}2` });
    expect(stickerScanned(`BAG-1:${SECRET.slice(1)}0`)).toEqual({ code: `BAG-1:${SECRET.slice(1)}0` });
    expect(stickerScanned(`:${SECRET}`)).toEqual({ code: `:${SECRET}` });
    expect(stickerScanned(undefined)).toEqual({ code: '' });
    expect(stickerScanned('  BAG-1  ')).toEqual({ code: 'BAG-1' });
  });

  it('reads a check code as typed, and prints it in two groups of three', () => {
    expect(checkTyped(' k7m 2qx ')).toBe('K7M2QX');
    expect(checkTyped('k7m-2qx')).toBe('K7M2QX');
    expect(checkComplete('k7m 2qx')).toBe(true);
    expect(checkComplete('K7M2Q')).toBe(false);
    expect(checkComplete('K7M2QXA')).toBe(false);
    // 0 and O, 1, I and L are never printed: a code with one is mistyped, not complete.
    expect(checkComplete('K7M2Q0')).toBe(false);
    expect(checkComplete('K7M2QI')).toBe(false);
    expect(checkPrinted('K7M2QX')).toBe('K7M 2QX');
    expect(checkPrinted('K7M')).toBe('K7M');
    expect(CHECK_LENGTH).toBe(6);
    expect(STICKER_ALPHABET).not.toMatch(/[01ILO]/);
  });

  it('sends the QR code’s text when it was scanned, else the check code once complete — never both, never half', () => {
    const scanned = stickerScanned(`BAG-1:${SECRET}`);
    expect(stickerProof(scanned, '')).toEqual({ qr: `BAG-1:${SECRET}` });
    // A check code typed beside a scan is not sent: the scan is the stronger proof.
    expect(stickerProof(scanned, 'K7M2QX')).toEqual({ qr: `BAG-1:${SECRET}` });
    const typed = stickerScanned('BAG-1');
    expect(stickerProof(typed, 'k7m 2qx')).toEqual({ check: 'K7M2QX' });
    expect(stickerProof(typed, 'K7M2Q')).toBeNull();
    expect(stickerProof(typed, '')).toBeNull();
  });

  it('knows a bag’s tag by its number, or by the barcode under its QR code — its whole GRAI, never its serial alone (2026-12-04)', () => {
    const bag = { code: 'BAG-007', grai: '08712345999995BAG-007' };
    // The bag's own GRAI, in every form a scanner hands it over.
    for (const scan of ['08712345999995BAG-007', '(8003)08712345999995BAG-007', '800308712345999995BAG-007', ']C18003 08712345999995BAG-007']) expect([scan, bagTagRead(scan, bag)]).toEqual([scan, 'barcode']);
    // Another company's GRAI with the same serial is another bag's tag (the review of 12-04: the serial alone was compared).
    expect(bagTagRead('09412345000019BAG-007', bag)).toBe('other');
    // A bag with no GRAI of its own: any GRAI read is another tag.
    expect(bagTagRead('08712345999995BAG-007', { code: 'BAG-007' })).toBe('other');
    // A check digit that does not hold is no GRAI: compared as a number, which it is not.
    expect(bagTagRead('08712345999996BAG-007', bag)).toBe('other');
    // Its number, as scanned or typed, in any case; nothing read is nothing.
    expect(bagTagRead('bag-007', bag)).toBe('same');
    expect(bagTagRead('BAG-008', bag)).toBe('other');
    expect(bagTagRead('  ', bag)).toBe('none');
  });
});
