import { useState } from 'preact/hooks';
import { CopyButton } from '../../../shared/CopyButton';
import { readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { languageNameOf } from '../company';
import { ConsoleDetail } from '../ConsoleDetail';
import { countryNameOf } from '../presence';
import { SETTLED_LABEL, WHY_LABEL, aiLine, appsOf, listAsText, type Question, type QuestionSettled, type QuestionStatus } from '../questions';
import type { TowerActions, TowerState } from '../useTowerApp';

const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/**
 * 2026-12-24 — QUESTIONS IN THE HELP (the owner: "it records the questions that it didn't have an answer for. Staff see them."). What
 * people asked in the help and none of our pages answered, the one asked most first: each is a page to write or to make clearer. The
 * list is copied in one tap for whoever writes the pages; a question a page answers since is put away, and comes back by itself when
 * the same question still finds nothing.
 */
export function QuestionsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const list = state.questions;
  const status = state.questionStatus;
  const rows = list?.items ?? [];

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.questions.title')}</h1>
        <p class="cons__lede">{t('tower.questions.lede')}</p>
      </header>
      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}
      {list ? <p class="chint twr-ai" data-ai-line={list.ai.state}>{aiLine(list.ai)}</p> : null}

      <div class="twr-tabs" role="tablist" aria-label={t('tower.questions.statusLabel')}>
        {(['open', 'done'] as QuestionStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            class={`cbtn cbtn--sm ${status === s ? 'cbtn--on' : 'cbtn--ghost'}`}
            onClick={() => {
              setOpen(null);
              void actions.readQuestions(s);
            }}
          >
            {t(`tower.questions.status.${s}`)}
          </button>
        ))}
      </div>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t(`tower.questions.status.${status}`)}</span>
          {list ? <span class="chint">{t('tower.questions.count', { n: rows.length })}</span> : null}
          {status === 'open' && rows.length ? <CopyButton variant="link" text={listAsText(rows)} label={t('tower.questions.copy')} copied={t('tower.files.links.copied')} /> : null}
        </div>
        {list === null ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : rows.length === 0 ? (
          <p class="cons__empty">{t(status === 'open' ? 'tower.questions.noneOpen' : 'tower.questions.none')}</p>
        ) : (
          <Listing rows={rows} words={(q) => [q.words, q.gist, q.lang, q.country, appsOf(q)]}>
            {(shown) => (
              <div class="crows twr-asks">
                {shown.map((q) => (
                  <button type="button" class="crow" key={q.id} onClick={() => setOpen(q.id)}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <span class="crow__name" lang={q.lang}>{q.words}</span>
                        <span class="ctag ctag--quiet">{t('tower.questions.times', { n: q.times })}</span>
                      </span>
                      {q.gist ? <span class="crow__sub">{t('tower.questions.gist', { words: q.gist })}</span> : null}
                      <span class="crow__sub">
                        {[appsOf(q), q.country ? countryNameOf(q.country, null) : null, t(WHY_LABEL[q.why])].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Listing>
        )}
        {list ? <p class="chint">{t('tower.questions.kept', { days: list.keptDays })}</p> : null}
      </section>

      {open ? <QuestionDetail key={open} id={open} question={rows.find((q) => q.id === open) ?? null} actions={actions} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function QuestionDetail({ id, question: q, actions, onClose }: { id: string; question: Question | null; actions: TowerActions; onClose: () => void }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!q) {
    return (
      <ConsoleDetail openKey={id} title={t('tower.questions.detail')} onClose={onClose}>
        <p class="cons__empty">{t('tower.questions.gone')}</p>
      </ConsoleDetail>
    );
  }
  const move = async (state: QuestionStatus, settled?: QuestionSettled) => {
    setBusy(true);
    const kept = await actions.settleQuestion(q.id, { state, ...(settled ? { settled } : {}), ...(state === 'done' && note.trim() ? { note: note.trim() } : {}) });
    setBusy(false);
    if (kept) onClose();
  };
  return (
    <ConsoleDetail openKey={q.id} title={t('tower.questions.detail')} onClose={onClose}>
      <section class="cons__panel">
        <p class="twr-asked twr-asked--question" lang={q.lang}>{q.words}</p>
        {q.gist ? <p class="chint">{t('tower.questions.gist', { words: q.gist })}</p> : null}
        <dl class="cons__facts">
          <Fact k={t('tower.questions.fact.why')} v={t(WHY_LABEL[q.why])} />
          <Fact k={t('tower.questions.fact.times')} v={t('tower.questions.times', { n: q.times })} />
          <Fact k={t('tower.questions.fact.last')} v={when(q.lastAt)} />
          <Fact k={t('tower.questions.fact.app')} v={appsOf(q)} />
          <Fact k={t('tower.questions.fact.lang')} v={languageNameOf(q.lang)} />
          <Fact k={t('tower.questions.fact.country')} v={q.country ? countryNameOf(q.country, null) : t('tower.questions.countryUnknown')} />
        </dl>
        <p class="cfield__label">{t('tower.questions.near')}</p>
        {q.near.length ? (
          <ul class="twr-near">
            {q.near.map((p) => (
              <li key={p.id}>{p.title}</li>
            ))}
          </ul>
        ) : (
          <p class="chint">{t('tower.questions.nearNone')}</p>
        )}
        {q.answered ? (
          <>
            <p class="cfield__label">{t('tower.questions.answered')}</p>
            <p class="twr-asked" lang={q.lang}>{q.answered}</p>
          </>
        ) : null}
      </section>

      {q.state === 'open' ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.questions.settle')}</span>
          </div>
          <p class="chint">{t('tower.questions.hint')}</p>
          <label class="cfield">
            <span class="cfield__label">{t('tower.questions.note')}</span>
            <input class="cinput" maxLength={300} value={note} disabled={busy} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void move('done', 'not_ours')}>
              {t('tower.questions.notOurs')}
            </button>
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void move('done', 'covered')}>
              {t('tower.questions.covered')}
            </button>
          </div>
        </section>
      ) : (
        <section class="cons__panel">
          <p class="chint">{t('tower.questions.doneBy', { what: q.settled ? t(SETTLED_LABEL[q.settled]) : t('tower.questions.status.done'), by: q.by ?? '—', at: q.doneAt ? when(q.doneAt) : '—' })}</p>
          {q.note ? <p class="twr-asked">{q.note}</p> : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void move('open')}>
              {t('tower.questions.reopen')}
            </button>
          </div>
        </section>
      )}
    </ConsoleDetail>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div class="cons__fact">
      <dt class="cons__factk">{k}</dt>
      <dd class="cons__factv">{v}</dd>
    </div>
  );
}
