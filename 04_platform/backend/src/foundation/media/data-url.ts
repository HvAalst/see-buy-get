/**
 * 2026-12-13 — A `data:<type>[;parameters];base64,<…>` URL TAKEN APART WITHOUT A PATTERN OVER ITS BYTES.
 *
 * Every reader of an upload (a photograph, a recording, a paper) matched the whole URL with one pattern that ended in
 * `([A-Za-z0-9+/=]+)$`. That holds for megabytes only while the engine optimizes the loop. V8 stops optimizing patterns by
 * itself in a process that has already made a great deal of code — a server that has run for a while, the pipeline's test
 * workers — and then every character of the file takes a place on the pattern's stack: a file of about 3 MB was answered
 * "Maximum call stack size exceeded", a 500 marked "send it again", where the route takes 8 MB (a company's paper) or 20 MB
 * (the staff library). Found by the staff library's end-to-end test on the pipeline, which passed on every machine that ran
 * it alone.
 *
 * So: the head, short by its nature, is matched by the reader's own pattern; the body is only SEARCHED for a character that
 * does not belong, which keeps no place per character at any size. What is accepted is what was accepted before, to the
 * letter: the first comma ends the head (no type or parameter may hold one), and the body is one or more base64 characters.
 */

/** A head longer than this is no type and parameters any browser writes. */
export const DATA_URL_HEAD_MOST = 200;

/** Any character that is not base64's: searched for, never matched over. */
const NOT_BASE64 = /[^A-Za-z0-9+/=]/;

/**
 * The type and the base64 body of a data URL, or undefined where it is not one this reader takes. `head` is the reader's
 * pattern for everything BEFORE the comma (`^data:(<types>)…;base64$`), its first group the type.
 */
export function splitDataUrl(dataUrl: unknown, head: RegExp): { type: string; body: string } | undefined {
  const raw = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  const comma = raw.indexOf(',');
  if (comma < 0 || comma > DATA_URL_HEAD_MOST) return undefined;
  const m = head.exec(raw.slice(0, comma));
  if (!m) return undefined;
  const body = raw.slice(comma + 1);
  if (!body || NOT_BASE64.test(body)) return undefined;
  return { type: m[1], body };
}
