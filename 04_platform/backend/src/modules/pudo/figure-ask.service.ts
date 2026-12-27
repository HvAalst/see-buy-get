import { Injectable, Logger } from '@nestjs/common';
import { AskModel } from './ask-model';
import { wordsOfText } from './ask-pages';
import { FIGURE_BRIEF, FIGURE_REPLY_SCHEMA, figureAskText, pickOf, questionOf, type FigurePick } from './figure-ask';
import type { FigureAskView } from './figure-ask.types';
import { FiguresService, type FigureStaff } from './figures.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** Questions put to the AI in a day, and at one moment: our own staff ask, not the public. */
export const FIGURE_ASKS_DAILY = 200;
const AT_ONCE = 3;
/** Whoever asked waits no longer than this; then the console looks for their words in the names of the figures. */
const WAIT_MS = 25_000;
/** The same question on the same day is not asked twice: "last week" is another week tomorrow. */
const KEPT_MOST = 200;

/**
 * 2026-12-27 — THE CONSOLE'S QUESTIONS (figure-ask.ts says what the AI is given, and what it may answer). On where the server's AI is on
 * (ASK_AI, ask-model.ts), with a limit a day of its own. A question is not kept: only what we do not count is noted, as a wish, with the
 * words without addresses and numbers, and who asked, as a proposal refused for it is.
 */
@Injectable()
export class FigureAskService {
  private readonly logger = new Logger(FigureAskService.name);
  private readonly picks = new Map<string, FigurePick>();
  private day = '';
  private today = 0;
  private busy = 0;

  constructor(
    private readonly model: AskModel,
    private readonly figures: FiguresService,
  ) {}

  on(): boolean {
    return this.model.state() === 'on';
  }

  async ask(typed: string, by: FigureStaff, now: number = Date.now()): Promise<FigureAskView> {
    const question = questionOf(typed);
    if (!wordsOfText(question).length) throw refused('VALIDATION_FAILED', said('refuse.ask.tooShort'), { field: 'question' });
    const state = this.model.state();
    if (state !== 'on') return { outcome: 'by_words', why: state };
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.today = 0;
      this.picks.clear();
    }
    const list = this.figures.inUse();
    // A figure approved or taken out since makes it another question.
    const key = JSON.stringify([question.toLowerCase(), list.map((f) => f.id)]);
    let pick = this.picks.get(key) ?? null;
    if (!pick) {
      if (this.today >= FIGURE_ASKS_DAILY || this.busy >= AT_ONCE) return { outcome: 'by_words', why: 'enough_today' };
      this.today += 1;
      pick = await this.picked(question, now);
      if (pick) {
        if (this.picks.size >= KEPT_MOST) this.picks.delete(this.picks.keys().next().value as string);
        this.picks.set(key, pick);
      }
      if (pick?.outcome === 'not_counted') this.figures.noteWish(question.slice(0, 80), pick.wanted, by, now);
    }
    return pick ?? { outcome: 'by_words', why: 'no_answer' };
  }

  private async picked(question: string, now: number): Promise<FigurePick | null> {
    const list = this.figures.inUse();
    this.busy += 1;
    const asked = this.model
      .put({ system: FIGURE_BRIEF, text: figureAskText(question, list, now), schema: FIGURE_REPLY_SCHEMA, about: 'a question about the figures' }, (text) => pickOf(text, list, now))
      .catch((e: unknown) => {
        this.logger.warn(`a question about the figures was not answered: ${e instanceof Error ? e.message.slice(0, 200) : 'unknown error'}`);
        return null;
      })
      .finally(() => {
        this.busy -= 1;
      });
    let timer: NodeJS.Timeout | undefined;
    const waited = new Promise<null>((done) => {
      timer = setTimeout(() => done(null), WAIT_MS);
    });
    return Promise.race([asked, waited]).finally(() => clearTimeout(timer));
  }
}
