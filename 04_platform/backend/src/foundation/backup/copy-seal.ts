import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';
import { CopyError } from './backup.types';

/**
 * EVERY PIECE OF A COPY IS LOCKED BEFORE IT LEAVES THIS SERVER, and opened only whole.
 *
 * AES-256-GCM, with a key of its own for each piece (HKDF over the server's lock and a random salt), and the piece's name
 * bound into it: a piece that was changed, cut short, or put in another's place does not open. What stands in the storage is
 * therefore of no use to whoever runs it, or to whoever gets hold of its key.
 *
 *   8 bytes  "SBGCOPY1"   ·   16 salt   ·   12 nonce   ·   the locked bytes   ·   16 tag
 */
const MAGIC = Buffer.from('SBGCOPY1', 'latin1');
const SALT = 16;
const NONCE = 12;
const TAG = 16;
/** What locking adds to a piece: how a file's size in the storage is known without opening it. */
export const SEAL_ADDS = MAGIC.length + SALT + NONCE + TAG;

const keyOf = (lock: string, salt: Buffer): Buffer => Buffer.from(hkdfSync('sha256', lock, salt, 'seebuyget copy', 32));

export function seal(lock: string, name: string, plain: Buffer): Buffer {
  const salt = randomBytes(SALT);
  const nonce = randomBytes(NONCE);
  const cipher = createCipheriv('aes-256-gcm', keyOf(lock, salt), nonce);
  cipher.setAAD(Buffer.from(name, 'utf8'));
  return Buffer.concat([MAGIC, salt, nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}

export function unseal(lock: string, name: string, sealed: Buffer): Buffer {
  if (sealed.length < SEAL_ADDS || !sealed.subarray(0, MAGIC.length).equals(MAGIC)) throw new CopyError('broken', `${name} is not a piece of a copy`);
  const salt = sealed.subarray(MAGIC.length, MAGIC.length + SALT);
  const nonce = sealed.subarray(MAGIC.length + SALT, MAGIC.length + SALT + NONCE);
  const tag = sealed.subarray(sealed.length - TAG);
  const decipher = createDecipheriv('aes-256-gcm', keyOf(lock, salt), nonce);
  decipher.setAAD(Buffer.from(name, 'utf8'));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(sealed.subarray(MAGIC.length + SALT + NONCE, sealed.length - TAG)), decipher.final()]);
  } catch {
    throw new CopyError('broken', `${name} does not open with this lock: another lock, or another piece in its place`);
  }
}
