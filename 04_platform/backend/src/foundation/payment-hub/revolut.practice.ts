import { createHash } from 'crypto';
import { isSandbox } from '../runtime/sandbox';

/** A practice key begins with this. After it may stand the number of the account it is to open: `practice-BG80BNBG96611020345678`. */
export const PRACTICE_KEY = 'practice-';
const PRACTICE_ACCOUNT = 'LT121000011101001000';

/**
 * 2026-12-31 — A PRACTICE KEY, FOR THE SANDBOX ALONE: the steps for a partner's payment key can be tried to the end on a computer where no
 * partner and no real key exist. It answers as Revolut does — an account in euros, its number, a payee added, a transfer done — and reaches
 * nobody. On the real server it is a key like any other: asked of Revolut, and refused there.
 */
export function practiceAnswer(apiKey: string, path: string, currency: string): { ok: true; status: 200; body: unknown } | undefined {
  if (!isSandbox() || !apiKey.startsWith(PRACTICE_KEY)) return undefined;
  const said = apiKey.slice(PRACTICE_KEY.length).toUpperCase();
  const iban = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(said) ? said : PRACTICE_ACCOUNT;
  const id = createHash('sha256').update(`${apiKey}${path}${Math.random()}`).digest('hex').slice(0, 24);
  const body = path.endsWith('/bank-details')
    ? [{ iban, bic: 'PRACTICE', beneficiary: 'Practice account' }]
    : path === '/accounts'
      ? [{ id: 'practice-account', currency, balance: 1000, state: 'active' }]
      : path === '/counterparty'
        ? { id: `practice-payee-${id}`, accounts: [{ id: `practice-payee-account-${id}`, currency }] }
        : { id: `practice-transfer-${id}`, state: 'completed' };
  return { ok: true, status: 200, body };
}
