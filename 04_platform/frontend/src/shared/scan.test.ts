import { describe, expect, it } from 'vitest';
import { checkScan, kindWord, parseScan } from './scan';
import { setLocale, t, wordsReady } from './i18n';

describe('parseScan', () => {
  it('splits a namespaced code into kind + value', () => {
    expect(parseScan('sbg:parcel:PUD-049410ED6B')).toMatchObject({ kind: 'parcel', value: 'PUD-049410ED6B' });
    expect(parseScan('sbg:tote:BAG-004')).toMatchObject({ kind: 'tote', value: 'BAG-004' });
    expect(parseScan('sbg:badge:DRV-7CFC59B2')).toMatchObject({ kind: 'badge', value: 'DRV-7CFC59B2' });
  });

  it('treats a bare code as a value with no kind (a pre-printed sticker roll)', () => {
    expect(parseScan('PUD-1')).toEqual({ kind: null, value: 'PUD-1', raw: 'PUD-1' });
    expect(parseScan('  BAG-9  ')).toMatchObject({ kind: null, value: 'BAG-9' });
  });

  it('is case-insensitive on the scheme and kind, and keeps a value that contains a colon', () => {
    expect(parseScan('SBG:PARCEL:PUD-1')).toMatchObject({ kind: 'parcel', value: 'PUD-1' });
    expect(parseScan('sbg:track:https://x/y:z')).toMatchObject({ kind: 'track', value: 'https://x/y:z' });
  });

  it('an unknown kind falls back to bare rather than rejecting a real-but-odd code', () => {
    expect(parseScan('sbg:whatever:X')).toMatchObject({ kind: null, value: 'sbg:whatever:X' });
  });
});

describe('checkScan', () => {
  it('accepts the right kind and any bare code', () => {
    expect(checkScan('sbg:parcel:PUD-1', 'parcel')).toEqual({ value: 'PUD-1', mismatch: false, scannedKind: 'parcel' });
    expect(checkScan('PUD-1', 'parcel')).toEqual({ value: 'PUD-1', mismatch: false, scannedKind: null });
  });

  it('rejects a namespaced code of the WRONG kind as a mismatch — the red beep', () => {
    const r = checkScan('sbg:vehicle:VEH-1', 'parcel');
    expect(r).toEqual({ value: null, mismatch: true, scannedKind: 'vehicle' });
  });

  it('an empty scan yields no value and no mismatch', () => {
    expect(checkScan('   ', 'tote')).toEqual({ value: null, mismatch: false, scannedKind: null });
  });
});

describe('2026-12-26 — a business’s own payment code', () => {
  it('is kept to the last letter, whoever wrote it; one of our own codes is none', () => {
    const bank = '00020101021126410014A0000006770101115802TZ6304A13E';
    expect(checkScan(` ${bank}\n`, 'paycode')).toEqual({ value: bank, mismatch: false, scannedKind: 'paycode' });
    expect(checkScan('upi://pay?pa=nile@okbank&pn=Nile', 'paycode').value).toBe('upi://pay?pa=nile@okbank&pn=Nile');
    expect(checkScan('https://pay.example-bank.nl/r/abc', 'paycode').value).toBe('https://pay.example-bank.nl/r/abc');
    expect(checkScan('sbg:parcel:PUD-1', 'paycode')).toEqual({ value: null, mismatch: true, scannedKind: 'parcel' });
    for (const ours of ['https://seebuyget.com/send?track=T-1', 'https://www.seebuyget.com/x', '  ']) expect(checkScan(ours, 'paycode')).toMatchObject({ value: null, mismatch: true });
    // A site that only looks like ours is not ours: what it is, the server and the sender's bank app say.
    expect(checkScan('https://notseebuyget.com.example/x', 'paycode').value).not.toBeNull();
    expect(t(kindWord('paycode'))).toBe('payment code of a business');
  });
});

describe('kindWord', () => {
  it('names each kind by its words, said in the reader’s language for the mismatch message (2026-12-08)', () => {
    expect(kindWord('badge')).toBe('common.scan.kind.badge');
    expect(kindWord('tote')).toBe('common.scan.kind.tote');
    expect(kindWord(null)).toBe('common.scan.kind.other');
    expect(t(kindWord('tote'))).toBe('bag');
  });
  it('never English to a Dutch reader', async () => {
    setLocale('nl');
    try {
      await wordsReady('nl');
      expect(t(kindWord('tote'))).toBe('zak');
      expect(t('common.scan.wrongKind', { got: t(kindWord('parcel')), want: t(kindWord('tote')) })).toBe('Die code is voor: pakket. Scan de code voor: zak.');
    } finally {
      setLocale('en');
    }
  });
});
