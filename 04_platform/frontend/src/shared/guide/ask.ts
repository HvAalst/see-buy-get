import { makeConfig, publicRequest, type Result } from '../../lib/sbg';
import type { components } from '../../lib/sbg/schema';
import { deviceCountry, rememberedCountry } from '../phone/dial';
import type { PublicApp } from './articles';

export type AskView = components['schemas']['AskView'];
export type AskPageLink = components['schemas']['AskPageLink'];

/** The two doors a question goes through: asked, and whether the answer helped. */
export interface AskDoors {
  ask(question: string): Promise<Result<AskView>>;
  helped(askId: string, helped: boolean): Promise<unknown>;
}

/** An answer may take the AI a while; the server itself shows the closest pages after 40 seconds. */
const ASK_TIMEOUT_MS = 50_000;

/**
 * 2026-12-24 — A QUESTION IN THE HELP, WITHOUT WHO ASKS IT: no sign-in goes with it, in an app where somebody is signed in either. The
 * country is the phone's own say, so that country's staff see what our pages do not answer.
 */
export function publicAsk(app: PublicApp): AskDoors {
  const config = makeConfig(app, 'help', { timeoutMs: ASK_TIMEOUT_MS });
  return {
    ask: (question) => {
      const country = rememberedCountry() ?? deviceCountry();
      return publicRequest<AskView>(config, '/v1/sbg/ask', { body: { question, app, ...(country ? { country } : {}) } });
    },
    helped: (askId, helped) => publicRequest(config, '/v1/sbg/ask/helped', { body: { askId, helped } }),
  };
}

export type AnswerPart = { kind: 'steps'; steps: string[] } | { kind: 'words'; text: string };

/** An answer as it is drawn: lines that start with a number are steps, numbered as every article's are; the rest are sentences. */
export function answerParts(answer: string): AnswerPart[] {
  const out: AnswerPart[] = [];
  for (const raw of answer.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const step = /^\(?\d{1,2}[.)]\s+(.+)$/.exec(line);
    const last = out[out.length - 1];
    if (!step) out.push({ kind: 'words', text: line });
    else if (last?.kind === 'steps') last.steps.push(step[1]);
    else out.push({ kind: 'steps', steps: [step[1]] });
  }
  return out;
}

/** The question carried to "Write to us" behind the #, which no server is sent: nobody types it twice. */
export const contactHash = (question: string): string => (question.trim() ? `#ask=${encodeURIComponent(question.trim())}` : '');
export function questionFromHash(hash: string): string {
  const m = /^#ask=(.+)$/.exec(hash);
  if (!m) return '';
  try {
    return decodeURIComponent(m[1]).slice(0, 400);
  } catch {
    return '';
  }
}
