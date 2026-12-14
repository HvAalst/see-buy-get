import { readFileSync } from 'fs';
import { join } from 'path';
import { TRAINING_MODULES } from './index';
import { TRAINING_LANGS, type TrainingLang, type TrainingModule, type TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE MODULES AS WRITTEN: every one whole in every language it says it is in, its answers among its choices,
 * its pool larger than one test, and — for staff — in English alone and against the clock (the owner: "training language
 * English first always"). A module with a hole in it would be found by the first person who sat it.
 */
describe('the training modules as written', () => {
  const texts = (w: TrainingWords): Array<[string, string]> => [
    ['title', w.title],
    ['summary', w.summary],
    ...Object.entries(w.scenes).flatMap(([s, scene]): Array<[string, string]> => [
      [`scene ${s} situation`, scene.situation],
      [`scene ${s} rule`, scene.rule],
      ...Object.entries(scene.options).flatMap(([o, opt]): Array<[string, string]> => [[`scene ${s} ${o} say`, opt.say], [`scene ${s} ${o} then`, opt.then]]),
    ]),
    ...Object.entries(w.questions).flatMap(([q, question]): Array<[string, string]> => [
      [`question ${q} ask`, question.ask],
      [`question ${q} why`, question.why],
      ...Object.entries(question.options).map(([o, say]): [string, string] => [`question ${q} ${o}`, say]),
    ]),
  ];
  const each = (fn: (mod: TrainingModule) => void) => TRAINING_MODULES.forEach(fn);

  it('each has an id of its own: its audience, then what it is about', () => {
    const ids = TRAINING_MODULES.map((m) => m.def.id);
    expect(new Set(ids).size).toBe(ids.length);
    each((m) => expect(m.def.id).toMatch(new RegExp(`^${m.def.audience}\\.[a-z][a-z-]*$`)));
  });

  it('a test is smaller than its pool by half again, and can be passed and failed', () => {
    each(({ def }) => {
      expect(def.pool.length).toBeGreaterThanOrEqual(Math.ceil(def.draw * 1.4));
      expect(def.draw).toBeGreaterThanOrEqual(5);
      expect(def.passPercent).toBeGreaterThanOrEqual(70);
      expect(def.passPercent).toBeLessThan(100);
      expect(def.asksAgainFrom).toBeLessThanOrEqual(def.version);
      expect(def.scenes.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('every answer is one of its question’s choices, and every scene’s best choice one of its own', () => {
    each(({ def }) => {
      for (const q of def.pool) {
        expect(q.options).toContain(q.right);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options.length).toBeGreaterThanOrEqual(3);
      }
      for (const s of def.scenes) {
        expect(s.options).toContain(s.best);
        expect(s.options.length).toBeGreaterThanOrEqual(3);
      }
      expect(new Set(def.pool.map((q) => q.id)).size).toBe(def.pool.length);
      expect(new Set(def.scenes.map((s) => s.id)).size).toBe(def.scenes.length);
    });
  });

  it('a scene’s choices are read in the order written, so the best one is not always in the same place', () => {
    each(({ def }) => expect(new Set(def.scenes.map((s) => s.options.indexOf(s.best))).size).toBeGreaterThan(1));
  });

  it('whole in every language it says it is in: the same scenes, questions and choices, none empty', () => {
    each((mod) => {
      expect(mod.def.langs).toContain('en');
      for (const lang of TRAINING_LANGS) {
        const words = mod.words[lang as TrainingLang];
        if (!mod.def.langs.includes(lang)) {
          expect(words).toBeUndefined();
          continue;
        }
        expect(words).toBeDefined();
        expect(Object.keys(words!.scenes)).toEqual(mod.def.scenes.map((s) => s.id).sort((a, b) => Object.keys(mod.words.en.scenes).indexOf(a) - Object.keys(mod.words.en.scenes).indexOf(b)));
        expect(Object.keys(words!.questions).sort()).toEqual(mod.def.pool.map((q) => q.id).sort());
        for (const s of mod.def.scenes) expect(Object.keys(words!.scenes[s.id].options).sort()).toEqual([...s.options].sort());
        for (const q of mod.def.pool) expect(Object.keys(words!.questions[q.id].options).sort()).toEqual([...q.options].sort());
        for (const [where, text] of texts(words!)) {
          expect(`${mod.def.id} ${lang} ${where}: ${text.trim() === text && text.length > 1}`).toBe(`${mod.def.id} ${lang} ${where}: true`);
        }
      }
    });
  });

  it('a translation is never its English left standing', () => {
    each((mod) => {
      const english = new Map(texts(mod.words.en));
      for (const lang of mod.def.langs.filter((l) => l !== 'en')) {
        const same = texts(mod.words[lang]!).filter(([where, text]) => english.get(where) === text).map(([where]) => `${mod.def.id} ${lang} ${where}`);
        expect(same).toEqual([]);
      }
    });
  });

  it('staff modules are in English alone, against the clock, and say whom they are asked of', () => {
    each(({ def }) => {
      if (def.audience === 'staff') {
        expect(def.langs).toEqual(['en']);
        expect(def.secondsEach).toBeGreaterThanOrEqual(30);
        expect(def.staffRole).toBeDefined();
        expect(def.practice?.app ?? 'tower').toBe('tower');
      } else {
        expect([...def.langs].sort()).toEqual([...TRAINING_LANGS].sort());
        expect(def.secondsEach).toBeUndefined();
        expect(def.staffRole).toBeUndefined();
      }
    });
  });

  it('a scene’s help article is one the apps have', () => {
    const articles = readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'frontend', 'src', 'shared', 'guide', 'articles.ts'), 'utf8');
    each(({ def }) => {
      for (const s of def.scenes) if (s.help) expect(`${s.help}: ${articles.includes(`id: '${s.help}'`)}`).toBe(`${s.help}: true`);
    });
  });

  it('the right answer does not give itself away by being the longest every time', () => {
    each((mod) => {
      for (const lang of mod.def.langs) {
        const longest = mod.def.pool.filter((q) => {
          const w = mod.words[lang]!.questions[q.id].options;
          return q.options.every((o) => o === q.right || w[o].length < w[q.right].length);
        });
        // Some right answers need the most words; when most do, a reader passes by picking the longest.
        const most = Math.floor(mod.def.pool.length * 0.6);
        expect(`${mod.def.id} ${lang}: ${longest.length} of ${mod.def.pool.length}`).toBe(`${mod.def.id} ${lang}: ${Math.min(longest.length, most)} of ${mod.def.pool.length}`);
      }
    });
  });
});
