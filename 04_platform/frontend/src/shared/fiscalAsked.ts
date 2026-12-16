import { useEffect, useState } from 'preact/hooks';
import { resolveBaseUrl } from '../lib/sbg/config';
import { setFiscalAsked } from './fiscal-codes';
import { setNoBsn } from './idNumbers';
import { setCriminalRecordAsked } from './criminalRecordAsked';

/**
 * 2026-11-30 — WHAT THE SERVER ASKS NOW OF A LOAD FOR ROMANIA OR BULGARIA, read by any app's form or card: which
 * countries' codes are asked (a rule on hold is not), which only warn, and Romania's figures as its rule has them today
 * (GET national-rules/asked, public: it says what a law asks, nothing of anybody). No screen keeps these itself.
 *
 * Read at most once in five minutes for the whole page. Offline, or refused: nothing changes — every form goes on with
 * the law as written in its words, and the server holds the rule either way.
 */
const FRESH_MS = 300_000;
let reading: Promise<boolean> | null = null;
let readAt = 0;

export function readFiscalAsked(now: number = Date.now()): Promise<boolean> {
  if (reading && now - readAt < FRESH_MS) return reading;
  readAt = now;
  reading = (async () => {
    try {
      const res = await fetch(`${resolveBaseUrl()}/v1/sbg/national-rules/asked`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { fiscalCodes?: unknown; noBsn?: unknown; criminalRecord?: unknown };
      if (!Array.isArray(body.fiscalCodes)) throw new Error('not a list');
      setFiscalAsked(body.fiscalCodes as Array<{ country: string; state: string; weightKg?: number; valueRon?: number }>);
      // 2026-12-05 — where an ID number is never the citizen service number (shared/idNumbers.ts). A server before it said
      // nothing of it: the law as written stands.
      if (Array.isArray(body.noBsn)) setNoBsn(body.noBsn as string[]);
      // 2026-12-15 — whose criminal record each country's law asks (shared/criminalRecordAsked.ts). A server before it said
      // nothing of it: nobody is asked, as the server's own default.
      if (Array.isArray(body.criminalRecord)) setCriminalRecordAsked(body.criminalRecord as Array<{ country: string; who: string[] }>);
      return true;
    } catch {
      // Asked again the next time a form opens.
      reading = null;
      return false;
    }
  })();
  return reading;
}

/** A form or a card that says these words draws again once the server has answered. */
export function useFiscalAsked(): void {
  const [, bump] = useState(0);
  useEffect(() => {
    let live = true;
    void readFiscalAsked().then((ok) => {
      if (ok && live) bump((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, []);
}
