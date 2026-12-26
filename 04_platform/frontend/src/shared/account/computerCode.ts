/** The letters and digits a computer's code is made of, as a television's (shared/tv/tvCode.ts): none that look alike. */
const SHAPE = /^[A-HJKMNP-Z2-9]{8}$/;

/**
 * 2026-12-26 — THE CODE A COMPUTER SHOWS beside a sign-in (computers.ts), in what was scanned or typed: the address it rides in, small
 * letters, a dash or a space in the middle — or null. A television's address is not one. On its own, so the link reader every page
 * loads (shared/launch.ts) brings nothing else with it.
 */
export function computerCodeOf(raw: string | null | undefined): string | null {
  const text = String(raw ?? '').trim();
  const inAddress = /[?&]computer=([^&#\s]+)/i.exec(text)?.[1];
  const said = (inAddress ?? text).toUpperCase().replace(/[\s\-‐-–]/g, '');
  return SHAPE.test(said) ? said : null;
}
