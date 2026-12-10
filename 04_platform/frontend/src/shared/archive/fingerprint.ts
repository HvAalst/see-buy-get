/**
 * A COPY'S FINGERPRINT, OUT OF WHATEVER SOMEBODY HAS — the owner, 2026-12-10: typing 64 characters "is 64 rooms for
 * error". So the check takes what people actually hold: the link the printed code carries
 * (`…?note=<fingerprint>`), a line of text with the fingerprint in it, the fingerprint in the printed groups of four,
 * or the bare 64 characters, in capitals or not.
 *
 * Only a whole fingerprint is taken. 64 letters and numbers with more of them on either side are not one: a 65th
 * character typed by mistake is a wrong fingerprint, and cutting it down to 64 would answer about a document
 * nobody holds. Spaces between the characters do not count, so the printed groups read as they are.
 *
 * Never shortened, and no shorter code stands for it: the full fingerprint is the proof the public check promises.
 * (No look-behind in the pattern: older phones' browsers cannot read one, and would lose the whole screen.)
 */
const IN_TEXT = /(^|[^0-9a-f])([0-9a-f](?:\s*[0-9a-f]){63})(?![0-9a-f])/i;

/** The fingerprint in this text, in small letters and without spaces — or null when there is no whole one. */
export function fingerprintIn(text: string | null | undefined): string | null {
  const m = IN_TEXT.exec(text ?? '');
  return m ? m[2].replace(/\s+/g, '').toLowerCase() : null;
}
