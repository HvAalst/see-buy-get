import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';
import { deploymentSecret } from '../runtime/secrets';

/**
 * 2026-12-31 — WHAT NAMES A PERSON AND THEIR ACCOUNT IS NOT READABLE WHERE IT IS KEPT (the owner: "my worry is rather when we would be
 * hacked and the data is on the street, do we keep these two together visible").
 *
 * A seller's account stood in one record with the name on it, a driver's passport number with the name printed on it: whoever got hold of
 * the database, or of a copy made by hand, read both. A map made with `sealed: true` (PersistentMap) keeps each record locked as a
 * whole, and a photo of an ID is locked on the disk (MediaService). In the server's memory they are what they always were, so nothing
 * that reads a record knows about this.
 *
 * AES-256-GCM. The key is made from GLOS_VAULT_KEY, which already locks the ID numbers, for this one use (HKDF). The collection and the
 * record's own key are bound into it: a locked account put in another seller's record does not open.
 *
 * WHAT IT DOES NOT DO: whoever takes over the whole server has the key too, as it stands in the server's settings beside the data
 * (05_engineering/data-leak-plan.md says what is done then).
 *
 * TWO RELEASES. Reading what is locked came first (4295fc9e8), writing it a release later: a server that goes back to the release
 * before this one must still read what this one wrote (scripts/deploy.sh --rollback puts back the program, not the records).
 */
const SEALS_BY_DEFAULT = 'on';

/** Whether what is written now is locked. What is locked already is always read. */
export function sealing(env: Record<string, string | undefined> = process.env): boolean {
  return (env.GLOS_SEAL_RECORDS || SEALS_BY_DEFAULT).trim().toLowerCase() === 'on';
}

/** The key is not the one a record was locked with, or the record was changed: never answered with an empty one. */
export class SealError extends Error {}

const NONCE = 12;
const TAG = 16;
const TEXT_START = '{"sealed":"1:';
const TEXT_END = '"}';
const BYTES_START = Buffer.from('SBGSEAL1', 'latin1');

const keys = new Map<string, Buffer>();
function keyFor(use: 'records' | 'photos'): Buffer {
  const secret = deploymentSecret('GLOS_VAULT_KEY', 'glos-dev-vault-key-change-me');
  const known = keys.get(`${use}:${secret}`);
  if (known) return known;
  const made = Buffer.from(hkdfSync('sha256', secret, 'seebuyget store', use, 32));
  keys.set(`${use}:${secret}`, made);
  return made;
}

function lock(use: 'records' | 'photos', name: string, plain: Buffer): Buffer {
  const nonce = randomBytes(NONCE);
  const cipher = createCipheriv('aes-256-gcm', keyFor(use), nonce);
  cipher.setAAD(Buffer.from(name, 'utf8'));
  return Buffer.concat([nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}

function unlock(use: 'records' | 'photos', name: string, locked: Buffer): Buffer {
  if (locked.length < NONCE + TAG) throw new SealError(`${name} is cut short`);
  const decipher = createDecipheriv('aes-256-gcm', keyFor(use), locked.subarray(0, NONCE));
  decipher.setAAD(Buffer.from(name, 'utf8'));
  decipher.setAuthTag(locked.subarray(locked.length - TAG));
  try {
    return Buffer.concat([decipher.update(locked.subarray(NONCE, locked.length - TAG)), decipher.final()]);
  } catch {
    throw new SealError(`${name} does not open with this server's GLOS_VAULT_KEY: it is not the key it was locked with, or the record was changed`);
  }
}

/** A record's text as it is kept: JSON still, as the store's column takes nothing else. */
export function sealText(collection: string, key: string, text: string): string {
  return `${TEXT_START}${lock('records', `${collection}/${key}`, Buffer.from(text, 'utf8')).toString('base64')}${TEXT_END}`;
}

export const isSealedText = (stored: string): boolean => stored.startsWith(TEXT_START) && stored.endsWith(TEXT_END);

/** The record's own text: opened where it is locked, else as it stands. */
export function openText(collection: string, key: string, stored: string): string {
  if (!isSealedText(stored)) return stored;
  return unlock('records', `${collection}/${key}`, Buffer.from(stored.slice(TEXT_START.length, -TEXT_END.length), 'base64')).toString('utf8');
}

/** A photo's bytes as they are kept. */
export const sealBytes = (name: string, bytes: Buffer): Buffer => Buffer.concat([BYTES_START, lock('photos', name, bytes)]);

export const areSealedBytes = (bytes: Buffer): boolean => bytes.length > BYTES_START.length && bytes.subarray(0, BYTES_START.length).equals(BYTES_START);

export function openBytes(name: string, bytes: Buffer): Buffer {
  return areSealedBytes(bytes) ? unlock('photos', name, bytes.subarray(BYTES_START.length)) : bytes;
}
