import type { components } from '../../lib/sbg';
import { t, type MessageKey } from '../../shared/i18n';
import type { AskDoors, AskView } from '../../shared/guide/ask';
import { GUIDE_APPS, type PublicApp } from '../../shared/guide/articles';
import type { TowerClient } from './api';

/** 2026-12-24 — what people asked in the help and our pages did not answer, as staff read it (backend ask.types.ts). Never who asked. */
export type QuestionList = components['schemas']['AskQuestionList'];
export type Question = components['schemas']['AskQuestionView'];
export type QuestionStatus = QuestionList['status'];
export type QuestionSettled = NonNullable<Question['settled']>;

export const WHY_LABEL: Record<Question['why'], MessageKey> = {
  no_page: 'tower.questions.why.no_page',
  not_in_pages: 'tower.questions.why.not_in_pages',
  unsure: 'tower.questions.why.unsure',
  not_helped: 'tower.questions.why.not_helped',
};

export const SETTLED_LABEL: Record<QuestionSettled, MessageKey> = { covered: 'tower.questions.covered', not_ours: 'tower.questions.notOurs' };

/** Questions nobody has dealt with. Null until read — never a nought that has not been counted. */
export function questionsWaiting(list: QuestionList | null): number | null {
  return list ? list.items.length : null;
}

/** The AI's own line: whether it writes answers, and how much of the day's allowance is used. */
export function aiLine(ai: QuestionList['ai']): string {
  if (ai.state === 'on') return t('tower.questions.ai.on', { today: ai.today, most: ai.most });
  return t(ai.state === 'off' ? 'tower.questions.ai.off' : 'tower.questions.ai.noKey');
}

/** The apps a question came from, by the names people know them by. */
export function appsOf(q: Question): string {
  return q.apps.map((a) => (a in GUIDE_APPS ? t(GUIDE_APPS[a as PublicApp]) : t('tower.questions.console'))).join(', ');
}

/** The list as words to hand to whoever writes the help: a question a line, with how often, its English and where it was asked. */
export function listAsText(items: readonly Question[]): string {
  return items.map((q) => `${q.times} × ${q.words}${q.gist ? ` (${q.gist})` : ''} [${[...q.apps, q.lang, q.country].filter(Boolean).join(', ')}]`).join('\n');
}

/** The help's question field in the console: asked as staff, answered from the staff's own help. */
export function staffAsk(client: () => TowerClient | null): AskDoors {
  return {
    ask: async (question) => {
      const c = client();
      return (c ? await c.api.askHelp(question) : { data: null, error: null, status: 0 }) as Awaited<ReturnType<AskDoors['ask']>> & { data: AskView };
    },
    helped: async (askId, helped) => client()?.api.helpHelped(askId, helped),
  };
}
