import { qrSvgGroup } from '../../foundation/label/qr';
import { appUrl } from '../../foundation/mail/mail.templates';

/**
 * THE PUBLIC CHECK OF ONE PRINTED COPY — what a frozen document prints so that whoever holds the paper
 * can ask the network "is this the copy you issued?" without typing 64 characters.
 *
 * The full fingerprint is the proof, so it is never shortened: the code carries the whole check link (the
 * same link an e-invoice carries in its code), and the fingerprint is printed too, in groups of four, for
 * anyone comparing two sheets by eye. The check page ignores the spaces, so the groups can be typed as
 * printed.
 */

/** The words beside the code. The printed documents are in English; a border manifest adds Amharic beneath. */
export const COPY_CHECK_CAPTION = 'Scan to check this copy';

/** The page that answers whether this copy is the one the network issued, with the copy's fingerprint in it. */
export function copyCheckLink(sha256: string): string {
  return `${appUrl('home')}?note=${sha256}`;
}

/** The fingerprint in groups of four characters, for reading and comparing by eye. */
export function fingerprintInFours(sha256: string): string {
  return (sha256.match(/.{1,4}/g) ?? []).join(' ');
}

/** The code to scan: the check link as a QR, at error correction Q so a creased or stained sheet still reads. */
export function copyCheckQr(sha256: string, size: number): string {
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${COPY_CHECK_CAPTION}">${qrSvgGroup(copyCheckLink(sha256), 0, 0, size)}</svg>`;
}
