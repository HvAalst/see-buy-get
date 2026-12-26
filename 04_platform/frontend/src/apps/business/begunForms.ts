import type { SbgClient } from '../../lib/sbg';
import type { FormStore } from '../../shared/keptForm';
import { practiceRun } from '../../shared/learn/practice-boot';

/**
 * 2026-12-26 — WHAT SOMEBODY BEGAN IN THE BUSINESS APP AND DID NOT SEND YET, KEPT BY OUR SERVER (shared/keptForm.ts; the owner: "Fix the
 * weaknesses, also for the business app"). This app keeps nothing of a business on a device (keeps-no-data.test.ts), so a form a
 * phone closed halfway was gone. It is kept for the person who typed it, in the business they typed it for, for three days — and what
 * is begun on the phone goes on at the office's computer. Nobody else reads it: no colleague, and nobody of ours.
 *
 * It says nothing when it does not work: with no signal the form is still on the screen, as it was before this.
 */
const PATH = '/v1/sbg/business/me/begun/{kind}';

export function begunForms(sbg: SbgClient): FormStore | null {
  // A practice round has an example business, and nothing in it is kept.
  if (practiceRun()) return null;
  const of = (kind: string) => ({ params: { path: { kind } } });
  const quietly = (sent: Promise<unknown>) => void sent.catch(() => undefined);
  return {
    // A pause in the typing, not a letter: it is a call each time.
    wait: 1500,
    read: async (kind) => (await sbg.request((c) => c.GET(PATH, of(kind)))).data?.begun?.form ?? null,
    keep: (kind, form) => quietly(sbg.request((c) => c.PUT(PATH, { ...of(kind), body: { form: form as Record<string, never> } }))),
    drop: (kind) => quietly(sbg.request((c) => c.DELETE(PATH, of(kind)))),
  };
}
