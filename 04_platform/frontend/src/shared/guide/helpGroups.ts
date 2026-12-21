/**
 * The task headings help articles sit under (the review, 2026-10-22: "split by audience, then by task"). 2026-12-21 — a
 * module of its own: the front page's help addresses (apps/home/help.ts) need these five names and nothing else, and
 * reaching them through articles.ts put every article's shape in the front door's first download.
 */
export type HelpGroup = 'start' | 'daily' | 'freight' | 'wrong' | 'account';
export const HELP_GROUPS: readonly HelpGroup[] = ['start', 'daily', 'freight', 'wrong', 'account'];
