import type { Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { DELIVERED, DELIVERED_CODE, REFUSED, SEAL_NUMBER } from './world';

/**
 * 2026-12-25 — THE STEPS OF THE BUSINESS APP'S PRACTICE ROUND, said on the strip over the real screens (shared/learn/
 * PracticeCoach.tsx), following what the lesson "Sending a load in the country" teaches: post a load, read its consignment note,
 * write a seal and the instructions for the driver, answer for goods refused at the door, report a problem with goods delivered.
 * A step is done once the app itself did what it asks: it asked the example server what the step is about. Reading is done by the
 * reader's own tap. Each sentence names the app's buttons through the app's own words, never by retyping them.
 */

const FREIGHT = '/v1/sbg/dispatch/freight';
const path = (c: PracticeCall) => decodeURIComponent(c.path);
const asked = (calls: readonly PracticeCall[], method: string, to: string): boolean => calls.some((c) => c.method === method && path(c) === to);
/** A call on one load, or on any: `freight/<id>/<what>`. */
const onLoad = (calls: readonly PracticeCall[], method: string, what: string, id?: string): boolean =>
  calls.some((c) => {
    if (c.method !== method) return false;
    const m = new RegExp(`^${FREIGHT}/([^/]+)/${what}$`).exec(path(c));
    return Boolean(m) && (!id || m![1] === id);
  });

/** "Sending a load in the country": post, the note, a seal and the driver's instructions, refused goods, a claim. */
export function loadsSteps(): PracticeStep[] {
  return [
    // The list of loads reads what the business posted as the screen opens.
    { id: 'open', say: (t: Translate) => t('business.practice.loads.open', { domestic: t('business.nav.domestic'), loads: t('business.nav.loads'), refused: t('refusal.status') }), done: (calls) => asked(calls, 'GET', '/v1/sbg/dispatch/posted') },
    {
      id: 'post',
      say: (t: Translate) =>
        t('business.practice.loads.post', {
          post: t('business.loads.newCta'),
          from: t('business.practice.world.from'),
          to: t('business.practice.world.to'),
          fromLabel: t('business.loads.f.from'),
          toLabel: t('business.loads.f.to'),
          what: t('business.loads.f.description'),
          count: t('packages.count'),
          weight: t('packages.weight'),
          next: t('common.next'),
          cta: t('business.post.postCta'),
          open: t('business.post.open'),
        }),
      done: (calls) => asked(calls, 'POST', FREIGHT),
    },
    { id: 'note', say: (t: Translate) => t('business.practice.loads.note', { code: DELIVERED_CODE, overview: t('business.loads.sec.overview'), note: t('business.loads.note') }), done: (calls) => asked(calls, 'GET', `${FREIGHT}/${DELIVERED}/consignment-note.html`) },
    {
      id: 'seal',
      say: (t: Translate) => t('business.practice.loads.seal', { papers: t('business.loads.sec.papers'), seals: t('business.seals.title'), add: t('business.seals.add'), number: SEAL_NUMBER, write: t('business.seals.write') }),
      done: (calls) => onLoad(calls, 'POST', 'seals'),
    },
    {
      id: 'instructions',
      say: (t: Translate) => t('business.practice.loads.instructions', { road: t('business.loads.sec.road'), door: t('business.door.title'), forDriver: t('business.door.forDriver'), change: t('business.door.change'), save: t('business.door.save') }),
      done: (calls) => onLoad(calls, 'PATCH', 'instructions'),
    },
    {
      id: 'refused',
      say: (t: Translate) => t('business.practice.loads.refused', { status: t('refusal.status'), back: t('refusal.back', { pickup: t('business.practice.world.from') }), elsewhere: t('refusal.elsewhere'), giveUp: t('refusal.giveUp') }),
      done: (calls) => onLoad(calls, 'POST', 'refusal', REFUSED),
    },
    { id: 'after', say: (t: Translate) => t('business.practice.loads.after') },
    {
      id: 'claim',
      say: (t: Translate) => t('business.practice.loads.claim', { claim: t('business.loads.sec.claim'), open: t('business.claim.open'), send: t('business.claim.send') }),
      done: (calls) => onLoad(calls, 'POST', 'claim', DELIVERED),
    },
  ];
}

const STEPS: Record<string, () => PracticeStep[]> = { loads: loadsSteps };

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps());
}
