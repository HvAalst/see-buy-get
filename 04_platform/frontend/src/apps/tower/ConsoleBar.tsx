import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Sheet, refusalSentence } from '../../shared/ui';
import { useT } from '../../shared/i18n';
import type { SbgError } from '../../lib/sbg';
import { HIT_HEADING, HIT_KINDS, figuresMatching, pagesMatching, readsAsQuestion, searchable, type BarFound, type BarHit, type BarMode, type HitKind } from './bar';
import type { FigureList, FigureView } from './figures';
import type { TowerClient } from './api';
import type { Screen } from './useTowerApp';

export interface ConsoleBarProps {
  client: TowerClient | null;
  /** The pages this person is offered: only those are found by name. */
  offered: readonly Screen[];
  nameOf: (screen: Screen) => string;
  onOpenHit: (kind: HitKind, hit: BarHit) => void;
  onOpenPage: (screen: Screen) => void;
  onOpenFigure: (figureId: string) => void;
  /** Whether the Figures screen is offered: Ask is only for somebody who reads it. */
  asks: boolean;
}

/**
 * 2026-12-21 — THE CONSOLE'S ONE BAR (bar.ts): a box in the masthead on every screen, opened by a tap or Ctrl+K, with two modes.
 * Search finds records, people and pages; Ask answers from the figures. A sheet, as every console choice is, so it is the same at a
 * desk and on a phone.
 */
export function ConsoleBar({ client, offered, nameOf, onOpenHit, onOpenPage, onOpenFigure, asks }: ConsoleBarProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<BarMode>('search');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<BarFound | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [figures, setFigures] = useState<FigureView[] | null>(null);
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
    });
  }, [open, mode, client, figures]);

  const close = () => setOpen(false);
  const pages = mode === 'search' ? pagesMatching(q, offered, nameOf) : [];
  const matches = mode === 'ask' && figures ? figuresMatching(q, figures) : [];
  const total = found ? HIT_KINDS.reduce((n, k) => n + (found[k]?.length ?? 0), 0) : 0;
  const first = (): (() => void) | null => {
    if (mode === 'ask') return matches[0] ? () => onOpenFigure(matches[0].figure.id) : null;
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
              onInput={(e) => setQ((e.target as HTMLInputElement).value)}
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
              <p class="chint">{t('tower.bar.askNoAi')}</p>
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
                          onOpenFigure(v.figure.id);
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
              ) : figures && q.trim().length >= 3 ? (
                <p class="cons__empty" data-ask-none>{t('tower.bar.askNone')}</p>
              ) : null}
            </>
          )}
        </Sheet>
      ) : null}
    </>
  );
}
