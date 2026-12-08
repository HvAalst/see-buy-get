import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { downloadZpl } from '../../../shared/download';
import { Button, Card, Note, refusalSentence } from '../../../shared/ui';
import { bayCardsPage, type HubBayView, type HubBaysView } from '../bays';
import { bagLine } from '../logic';
import { loadOutsPage, loadOutVehicle, type HubLoadOutView } from '../outOnTime';
import { bagTagsPage, bagTagsZpl, chosenOf, TAGS_AT_ONCE, type BagTagGot } from '../print';
import type { ToteView } from '../types';

type HubLoadOutsView = components['schemas']['HubLoadOutsView'];

/** When a list was finished, in the reader's language. */
const whenOf = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/** The ticked boxes of one list: chosen and let go one by one, all, or none. */
function usePick(start: () => string[]) {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(start()));
  const flip = (key: string, on: boolean) =>
    setChosen((was) => {
      const next = new Set(was);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  return { chosen, flip, set: (keys: string[]) => setChosen(new Set(keys)) };
}

/** "Choose all" and "Choose none", and how many of how many are chosen. */
function PickBar({ chosen, all, onAll, onNone }: { chosen: number; all: number; onAll: () => void; onNone: () => void }) {
  const t = useT();
  return (
    <div class="btnrow">
      <span class="hint">{t('mdp.print.chosen', { count: chosen, all })}</span>
      <Button variant="link" full={false} disabled={chosen === all} onClick={onAll}>
        {t('mdp.print.all')}
      </Button>
      <Button variant="link" full={false} disabled={chosen === 0} onClick={onNone}>
        {t('mdp.print.none')}
      </Button>
    </div>
  );
}

/** One box to tick: its words beside it, the whole line a tap. */
function PickLine({ id, checked, onChange, main, sub }: { id: string; checked: boolean; onChange: (on: boolean) => void; main: string; sub?: string }) {
  return (
    <li>
      <label class="checkline" for={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
        <span class="printpick__words">
          <span class="mono printpick__main">{main}</span>
          {sub ? <span class="hint">{sub}</span> : null}
        </span>
      </label>
    </li>
  );
}

/**
 * 2026-12-09 — PRINTING IN A BATCH (hub plan part 8; the owner, D10: "a"): the bags' tags, the bays' cards and the day's load-out
 * lists, each chosen from its list and printed at once — one page each — through the slide-up's Print, which opens the phone's or
 * computer's own print screen. The tags also go, as one file, to a thermal label printer. Every person on the floor prints; the
 * server gives a bag's tag only to the hub it stands at.
 */
export function PrintScreen({ sbg, mdpId, hubName, bags, onPrint }: { sbg: SbgClient | null; mdpId: string | undefined; hubName: string; bags: readonly ToteView[]; onPrint: (title: string, html: string) => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const lang = readerLocale() ?? 'en';

  /* ----------------------------------------------------------- bag tags */
  const here = useMemo(() => [...bags].sort((a, b) => a.code.localeCompare(b.code)), [bags]);
  // The open bags chosen to start with: the tags a floor most often prints again.
  const tags = usePick(() => here.filter((b) => b.status === 'filling').map((b) => b.code));
  const [reading, setReading] = useState<{ n: number; of: number } | null>(null);
  const [tagsLeft, setTagsLeft] = useState<string[]>([]);
  const chosenBags = chosenOf(here, (b) => b.code, tags.chosen);

  /** The chosen tags, read one after the other; those that could not be read are left out and said. */
  const readTags = useCallback(async (): Promise<BagTagGot[]> => {
    if (!api) return [];
    const got: BagTagGot[] = [];
    const left: string[] = [];
    for (const [i, bag] of chosenBags.entries()) {
      setReading({ n: i + 1, of: chosenBags.length });
      const r = await api.bagTag(bag.code);
      const tag = r.error ? null : narrow<{ code?: string; svg?: string; zpl?: string }>(r.data);
      if (tag?.svg) got.push({ code: tag.code ?? bag.code, svg: tag.svg, ...(tag.zpl ? { zpl: tag.zpl } : {}) });
      else left.push(bag.code);
    }
    setReading(null);
    setTagsLeft(left);
    return got;
  }, [api, chosenBags]);

  const printTags = async () => {
    const page = bagTagsPage(await readTags(), t('mdp.print.tagsPageTitle', { hub: hubName }), lang);
    if (page) onPrint(t('mdp.print.tagsPageTitle', { hub: hubName }), page);
  };
  const thermalTags = async () => {
    const file = bagTagsZpl(await readTags());
    if (file) downloadZpl(`bag-tags-${hubName || 'hub'}`, file);
  };
  const tooMany = chosenBags.length > TAGS_AT_ONCE;

  /* ---------------------------------------------------------- bay cards */
  const [bays, setBays] = useState<HubBayView[] | null>(null);
  const cards = usePick(() => []);
  /* ----------------------------------------------------- load-out lists */
  const [lists, setLists] = useState<HubLoadOutView[] | null>(null);
  const picked = usePick(() => []);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!api || !mdpId) return;
    let live = true;
    void api.bays(mdpId).then((r) => {
      if (!live) return;
      if (r.error) return setProblem(refusalSentence(r.error));
      const named = (narrow<HubBaysView>(r.data)?.stops ?? []).filter((s) => s.bay);
      setBays(named);
      cards.set(named.map((s) => s.nextStopId));
    });
    void api.loadOuts(mdpId).then((r) => {
      if (!live) return;
      if (r.error) return setProblem(refusalSentence(r.error));
      const items = narrow<HubLoadOutsView>(r.data)?.items ?? [];
      setLists(items);
      picked.set(items.map((o) => o.loadOutId));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, mdpId]);

  const chosenCards = chosenOf(bays ?? [], (s) => s.nextStopId, cards.chosen);
  const chosenLists = chosenOf(lists ?? [], (o) => o.loadOutId, picked.chosen);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.print.title')}</h1>
      <p class="scr__lede">{t('mdp.print.lede')}</p>
      {problem ? <Note tone="warn" icon="warning" title={problem} /> : null}

      <Card title={t('mdp.print.tagsTitle')}>
        <p class="card__note">{t('mdp.print.tagsLede')}</p>
        {here.length ? (
          <>
            <PickBar chosen={chosenBags.length} all={here.length} onAll={() => tags.set(here.map((b) => b.code))} onNone={() => tags.set([])} />
            <ul class="printpick">
              {here.map((b) => (
                <PickLine key={b.code} id={`print-tag-${b.code}`} checked={tags.chosen.has(b.code)} onChange={(on) => tags.flip(b.code, on)} main={b.code} sub={bagLine(b, t)} />
              ))}
            </ul>
            {tooMany ? <Note tone="info" icon="info" title={t('mdp.print.most', { most: TAGS_AT_ONCE })} /> : null}
            {reading ? (
              <p class="hint" role="status">
                {t('mdp.print.reading', { n: reading.n, count: reading.of })}
              </p>
            ) : null}
            {tagsLeft.length ? <Note tone="warn" icon="warning" title={t('mdp.print.tagsLeft', { list: tagsLeft.join(', ') })} /> : null}
            <div class="btnrow">
              <Button full={false} chevron={false} busy={Boolean(reading)} disabled={!chosenBags.length || tooMany || Boolean(reading)} onClick={() => void printTags()}>
                {t('mdp.print.printTags', { count: chosenBags.length })}
              </Button>
              <Button variant="outline" full={false} chevron={false} disabled={!chosenBags.length || tooMany || Boolean(reading)} onClick={() => void thermalTags()}>
                {t('mdp.print.thermal')}
              </Button>
            </div>
          </>
        ) : (
          <p class="hint">{t('mdp.print.tagsNone')}</p>
        )}
      </Card>

      <Card title={t('mdp.print.cardsTitle')}>
        <p class="card__note">{t('mdp.print.cardsLede')}</p>
        {bays === null ? null : bays.length ? (
          <>
            <PickBar chosen={chosenCards.length} all={bays.length} onAll={() => cards.set(bays.map((s) => s.nextStopId))} onNone={() => cards.set([])} />
            <ul class="printpick">
              {bays.map((s) => (
                <PickLine key={s.nextStopId} id={`print-bay-${s.nextStopId}`} checked={cards.chosen.has(s.nextStopId)} onChange={(on) => cards.flip(s.nextStopId, on)} main={s.bay ?? ''} sub={s.label} />
              ))}
            </ul>
            <div class="btnrow">
              <Button
                full={false}
                chevron={false}
                disabled={!chosenCards.length}
                onClick={() => {
                  const page = bayCardsPage(chosenCards, hubName, t, lang);
                  if (page) onPrint(t('mdp.bays.cardsTitle', { hub: hubName }), page);
                }}
              >
                {t('mdp.print.printCards', { count: chosenCards.length })}
              </Button>
            </div>
          </>
        ) : (
          <p class="hint">{t('mdp.print.cardsNone')}</p>
        )}
      </Card>

      <Card title={t('mdp.print.listsTitle')}>
        <p class="card__note">{t('mdp.print.listsLede')}</p>
        {lists === null ? null : lists.length ? (
          <>
            <PickBar chosen={chosenLists.length} all={lists.length} onAll={() => picked.set(lists.map((o) => o.loadOutId))} onNone={() => picked.set([])} />
            <ul class="printpick">
              {lists.map((o) => (
                <PickLine
                  key={o.loadOutId}
                  id={`print-list-${o.loadOutId}`}
                  checked={picked.chosen.has(o.loadOutId)}
                  onChange={(on) => picked.flip(o.loadOutId, on)}
                  main={`${loadOutVehicle(o, t)} · ${o.driverName ?? '—'}`}
                  sub={`${whenOf(o.at)} · ${t('mdp.loadOut.totalsLine', { bags: o.bags.length, parcels: o.parcels })}`}
                />
              ))}
            </ul>
            <div class="btnrow">
              <Button
                full={false}
                chevron={false}
                disabled={!chosenLists.length}
                onClick={() => {
                  const page = loadOutsPage(chosenLists, t, lang, whenOf);
                  if (page) onPrint(t('mdp.print.listsPageTitle', { hub: hubName }), page);
                }}
              >
                {t('mdp.print.printLists', { count: chosenLists.length })}
              </Button>
            </div>
          </>
        ) : (
          <p class="hint">{t('mdp.print.listsNone')}</p>
        )}
      </Card>
    </div>
  );
}
