/** How many of the messages stand on the page at most: the newest, and those that did not arrive. */
export const MESSAGES_ON_PAGE = 5;

/**
 * 2026-12-27 — THE MESSAGES SENT TO SOMEBODY'S OWN SYSTEM, split alike in the Store, Business and Fleet apps: on the page the newest one
 * (where a test just sent is looked for) and those that did not arrive, which ask for something; the rest behind a link (PastLink.tsx).
 * `rows` newest first, as the server lists them.
 */
export function messagesNow<T>(rows: readonly T[], failed: (m: T) => boolean): { now: T[]; earlier: T[] } {
  const now = rows.filter((m, i) => i === 0 || failed(m)).slice(0, MESSAGES_ON_PAGE);
  return { now, earlier: rows.filter((m) => !now.includes(m)) };
}
