import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Sheet, refusalSentence } from '../../shared/ui';
import { useT } from '../../shared/i18n';
import type { SbgError } from '../../lib/sbg';
import { HIT_HEADING, HIT_KINDS, figuresMatching, pagesMatching, readsAsQuestion, searchable, type BarFound, type BarHit, type BarMode, type HitKind } from './bar';
import { definitionLines, type FigureAsked, type FigureAskView, type FigureList, type FigureView } from './figures';
import type { TowerClient } from './api';
import type { Screen } from './useTowerApp';

export interface ConsoleBarProps {
  client: TowerClient | null;
  /** The pages this person is offered: only those are found by name. */
  offered: readonly Screen[];
  nameOf: (screen: Screen) => string;
  onOpenHit: (kind: HitKind, hit: BarHit) => void;
  onOpenPage: (screen: Screen) => void;
  /** A figure to open, for days of its own where a question named them; or one written out, to be proposed. */
  onFigure: (asked: Omit<FigureAsked, 'seq'>) => void;
  /** Who is at the keyboard, where the sign-in cannot say. */
  by?: string;
  /** Whether the Figures screen is offered: Ask is only for somebody who reads it. */
  asks: boolean;
}

/**
 * 2026-12-21 — THE CONSOLE'S ONE BAR (bar.ts): a box in the masthead on every screen, opened by a tap or Ctrl+K, with two modes.
 * Search finds records, people and pages; Ask answers from the figures. A sheet, as every console choice is, so it is the same at a
 * desk and on a phone.
 *
 * 2026-12-27 — ASK, WITH AN AI (backend figure-ask.ts): it reads the question and picks the figure and the days, which open at once; the
 * figure is counted by the server like any other. Where none fits it writes one out, for a person to propose. The figures whose names hold the
 * words stay under the box all the while: they are the quick way, and the only one where no AI is on or it finds nothing.
 */
export function ConsoleBar({ client, offered, nameOf, onOpenHit, onOpenPage, onFigure, by, asks }: ConsoleBarProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<BarMode>('search');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<BarFound | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [figures, setFigures] = useState<FigureView[] | null>(null);
  const [ai, setAi] = useState(false);
  const [asking, setAsking] = useState(false);
  const [got, setGot] = useState<FigureAskView | null>(null);
  const asked = useRef(0);

  // Ctrl+K (or Cmd+K) opens it from anywhere in the console.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Search: asked a moment after the typing stops, and only the latest answer is shown.
  useEffect(() => {
    if (!open || mode !== 'search' || !client || !searchable(q)) {
      setFound(null);
      setBusy(false);
      return undefined;
    }
    const mine = ++asked.current;
    setBusy(true);
    const timer = setTimeout(() => {
      void client.api.consoleSearch(q.trim()).then((r: { data?: unknown; error?: SbgError | null }) => {
        if (mine !== asked.current) return;
        setBusy(false);
        if (r.error) return setFailed(refusalSentence(r.error));
        setFailed(null);
        setFound(r.data as BarFound);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [q, mode, open, client]);

  // Ask: the figures are read once, the first time Ask is used.
  useEffect(() => {
    if (!open || mode !== 'ask' || figures || !client) return;
    void client.api.figures().then((r: { data?: unknown; error?: SbgError | null }) => {
      if (r.error) return setFailed(refusalSentence(r.error));
      setFigures((r.data as FigureList).items);
      setAi(Boolean((r.data as FigureList).ai));
    });
  }, [open, mode, client, figures]);

  const close = () => {
    setOpen(false);
    setGot(null);
    asked.current += 1;
  };
  const put = async () => {
    const question = q.trim();
    if (!client || asking || question.length < 3) return;
    const mine = ++asked.current;
    setAsking(true);
    setGot(null);
    const r = (await client.api.askFigures({ question, ...(by ? { by } : {}) })) as { data?: FigureAskView; error?: SbgError | null };
    setAsking(false);
    // Closed, or typed on, meanwhile: nothing opens by itself any more.
    if (mine !== asked.current) return;
    setFailed(r.error ? refusalSentence(r.error) : null);
    if (r.data?.outcome === 'figure' && r.data.figureId) {
      onFigure({ id: r.data.figureId, period: r.data.period, question });
      close();
    } else setGot(r.data ?? null);
  };
  const pages = mode === 'search' ? pagesMatching(q, offered, nameOf) : [];
  const matches = mode === 'ask' && figures ? figuresMatching(q, figures) : [];
  const total = found ? HIT_KINDS.reduce((n, k) => n + (found[k]?.length ?? 0), 0) : 0;
  const first = (): (() => void) | null => {
    if (mode === 'ask') return matches[0] ? () => onFigure({ id: matches[0].figure.id }) : null;
    const kind = found ? HIT_KINDS.find((k) => found[k]?.length) : undefined;
    if (kind && found) return () => onOpenHit(kind, found[kind][0]);
    return pages[0] ? () => onOpenPage(pages[0]) : null;
  };

  return (
    <>
      <button type="button" class="twr-bar" title={t('tower.bar.openHint')} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Icon name="search" size={16} />
        <span class="twr-bar__text">{t('tower.bar.open')}</span>
      </button>
      {open ? (
        <Sheet open onClose={close} title={t('tower.bar.open')}>
          {asks ? (
            <div class="twr-tabs" role="tablist" aria-label={t('tower.bar.modes')}>
              {(['search', 'ask'] as BarMode[]).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} class={`cbtn cbtn--sm ${mode === m ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => setMode(m)}>
                  {t(m === 'search' ? 'tower.bar.modeSearch' : 'tower.bar.modeAsk')}
                </button>
              ))}
            </div>
          ) : null}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (mode === 'ask' && ai) return void put();
              const go = first();
              if (go) {
                go();
                close();
              }
            }}
          >
            <input
              class="cinput"
              data-bar-input
              value={q}
              autoFocus
              maxLength={400}
              onInput={(e) => {
                setQ((e.target as HTMLInputElement).value);
                if (mode === 'ask') {
                  setGot(null);
                  asked.current += 1;
                }
              }}
              placeholder={t(mode === 'search' ? 'tower.bar.searchPh' : 'tower.bar.askPh')}
              aria-label={t(mode === 'search' ? 'tower.bar.searchPh' : 'tower.bar.askPh')}
            />
          </form>

          {failed ? <p class="cerr">{failed}</p> : null}

          {mode === 'search' ? (
            <>
              {asks && readsAsQuestion(q) ? (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-suggest-ask onClick={() => setMode('ask')}>
                  {t('tower.bar.suggestAsk')}
                </button>
              ) : null}
              {pages.length ? (
                <div class="twr-bar__group" data-bar-pages>
                  <span class="cfield__label">{t('tower.bar.pages')}</span>
                  <div class="crows">
                    {pages.map((s) => (
                      <button
                        key={s}
                        type="button"
                        class="crow"
                        onClick={() => {
                          onOpenPage(s);
                          close();
                        }}
                      >
                        <span class="crow__body">
                          <span class="crow__name">{nameOf(s)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {found
                ? HIT_KINDS.filter((k) => found[k]?.length).map((k) => (
                    <div class="twr-bar__group" key={k} data-bar-kind={k}>
                      <span class="cfield__label">{t(HIT_HEADING[k])}</span>
                      <div class="crows">
                        {found[k].map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            class="crow"
                            onClick={() => {
                              onOpenHit(k, hit);
                              close();
                            }}
                          >
                            <span class="crow__body">
                              <span class="crow__name">{hit.label}</span>
                              {hit.sent !== undefined ? <span class="crow__sub">{t('tower.bar.customerLine', { sent: hit.sent, received: hit.received ?? 0 })}</span> : hit.line ? <span class="crow__sub">{hit.line}</span> : null}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                : null}
              {found?.byPhone ? <p class="chint">{t('tower.bar.phoneNoted')}</p> : null}
              {busy ? <p class="chint">{t('tower.bar.searching')}</p> : null}
              {!busy && q.trim() && !searchable(q) ? <p class="chint">{t('tower.bar.tooShort')}</p> : null}
              {!busy && found && total === 0 && !pages.length ? <p class="cons__empty" data-bar-none>{t('tower.bar.none')}</p> : null}
            </>
          ) : (
            <>
              {ai ? (
                <>
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" data-ask-do disabled={asking || q.trim().length < 3} onClick={() => void put()}>
                    {t(asking ? 'tower.bar.asking' : 'tower.bar.askDo')}
                  </button>
                  <p class="chint">{t('tower.bar.askAi')}</p>
                </>
              ) : (
                <p class="chint">{t('tower.bar.askNoAi')}</p>
              )}
              {got?.outcome === 'new_figure' && got.drafted ? (
                <div class="twr-bar__group" role="status" data-ask-new>
                  <p class="chint">{t('tower.bar.askNew')}</p>
                  <b class="crow__name">{got.drafted.name}</b>
                  <ul class="chint">
                    {definitionLines(got.drafted as NonNullable<FigureAsked['drafted']>, t).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    class="cbtn cbtn--sm"
                    onClick={() => {
                      onFigure({ drafted: got.drafted as FigureAsked['drafted'] });
                      close();
                    }}
                  >
                    {t('tower.bar.askNewDo')}
                  </button>
                  <p class="chint">{t('tower.bar.askNewNote')}</p>
                </div>
              ) : got ? (
                <p class="cnote" role="status" data-ask-said>
                  {got.outcome === 'not_counted' ? t('tower.bar.askNotCounted', { wanted: got.wanted ?? '' }) : t(got.why === 'enough_today' ? 'tower.bar.askEnough' : 'tower.bar.askByWords')}
                </p>
              ) : null}
              {matches.length ? (
                <div class="twr-bar__group" data-bar-figures>
                  <span class="cfield__label">{t('tower.bar.figures')}</span>
                  <div class="crows">
                    {matches.map((v) => (
                      <button
                        key={v.figure.id}
                        type="button"
                        class="crow"
                        onClick={() => {
                          onFigure({ id: v.figure.id });
                          close();
                        }}
                      >
                        <span class="crow__body">
                          <span class="crow__name">{v.figure.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : figures && !ai && q.trim().length >= 3 ? (
                <p class="cons__empty" data-ask-none>{t('tower.bar.askNone')}</p>
              ) : null}
            </>
          )}
        </Sheet>
      ) : null}
    </>
  );
}
