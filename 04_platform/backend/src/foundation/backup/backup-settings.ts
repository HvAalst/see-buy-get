import { createHmac } from 'crypto';
import { SECRET_MIN_LENGTH } from '../runtime/secrets';

/**
 * Where the nightly copy goes, as the server's own settings file says it (../.env.cloud.example, "The nightly copy").
 *
 *   BACKUP_URL         the space's own address, as DigitalOcean shows it: https://<space>.<region>.digitaloceanspaces.com.
 *                      Any S3-compatible storage will do; an address with the space behind it (https://host/<space>) too.
 *   BACKUP_KEY_ID      the key pair that may write in it, and nothing else.
 *   BACKUP_KEY_SECRET
 *   BACKUP_LOCK        what every copy is locked with. scripts/deploy.sh makes it. WITHOUT IT NO COPY CAN BE OPENED: it is
 *                      kept with the owner, never in the space.
 *   BACKUP_DAYS        how long a night is kept (30 where unset).
 *   BACKUP_REGION      only where the address does not say it.
 */
export interface CopySettings {
  /** The space's address, with nothing after it. */
  url: string;
  region: string;
  keyId: string;
  keySecret: string;
  lock: string;
  days: number;
  /**
   * The folder in the space that is this server's: named from its lock, so two servers given one space never tidy away each
   * other's nights, and what is in it can be opened with the lock it is named from.
   */
  folder: string;
}

export const COPY_DAYS = 30;
const NEEDED = ['BACKUP_URL', 'BACKUP_KEY_ID', 'BACKUP_KEY_SECRET', 'BACKUP_LOCK'] as const;

type Env = Record<string, string | undefined>;
const read = (env: Env, name: string): string => (env[name] ?? '').trim();

/** The space's address made plain: https, no slash on the end, and never the address of its public cache. Null where it names no space. */
export function spaceAddress(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.host.replace('.cdn.digitaloceanspaces.com', '.digitaloceanspaces.com');
  const path = url.pathname.replace(/\/+$/, '');
  // `https://fra1.digitaloceanspaces.com` is the region, not a space in it.
  if (/^[a-z0-9-]+\.digitaloceanspaces\.com$/i.test(host) && !path) return null;
  return `${url.protocol}//${host}${path}`;
}

function regionOf(url: string): string {
  const host = new URL(url).hostname;
  return /([a-z0-9-]+)\.digitaloceanspaces\.com$/i.exec(host)?.[1] ?? /s3[.-]([a-z0-9-]+)\.amazonaws\.com$/i.exec(host)?.[1] ?? 'us-east-1';
}

/** The settings, or which of them are not there. Only a lock made by the server is no sign that anybody set this up. */
export function copySettings(env: Env = process.env): { settings: CopySettings } | { missing: string[]; begun: boolean } {
  const missing: string[] = NEEDED.filter((name) => !read(env, name));
  const url = spaceAddress(read(env, 'BACKUP_URL'));
  if (read(env, 'BACKUP_URL') && !url) missing.push('BACKUP_URL');
  const lock = read(env, 'BACKUP_LOCK');
  if (lock && lock.length < SECRET_MIN_LENGTH) missing.push('BACKUP_LOCK');
  if (missing.length || !url) return { missing, begun: NEEDED.some((name) => name !== 'BACKUP_LOCK' && read(env, name)) };
  const days = Math.floor(Number(read(env, 'BACKUP_DAYS')));
  return {
    settings: {
      url,
      region: read(env, 'BACKUP_REGION') || regionOf(url),
      keyId: read(env, 'BACKUP_KEY_ID'),
      keySecret: read(env, 'BACKUP_KEY_SECRET'),
      lock,
      days: days >= 1 ? days : COPY_DAYS,
      folder: createHmac('sha256', lock).update('seebuyget: the folder of the copies').digest('hex').slice(0, 12),
    },
  };
}
