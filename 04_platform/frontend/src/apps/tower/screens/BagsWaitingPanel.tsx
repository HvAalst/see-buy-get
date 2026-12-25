import { useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { narrow } from '../../../lib/sbg';
import { Listing } from '../../../shared/ui/Listing';
import type { TowerActions, TowerState } from '../useTowerApp';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { stampTime } from '../stamp';
import { Queue } from '../Queue';

interface ChainStep {
  name: string;
  km: number;
  at: string;
  until: string;
  outcome?: 'taken' | 'not_now' | 'no_answer' | 'passed_over';
  /** 2026-11-06 — the try it was asked in (0 the first). */
  round?: number;
}
/** A bag's chain of offers, as the server keeps it. */
export interface OfferChain {
  state: 'asking' | 'waiting' | 'taken' | 'nobody' | 'gone';
  steps: ChainStep[];
  /** 2026-11-06 — the try it is on; how many times it has been offered again on the hour; when next, while waiting. */
  round?: number;
  tries?: number;
  nextTryAt?: string;
  /** When the people of its parcels were told it is held up — and that it is on the road again. */
  heldUpToldAt?: string;
  onRoadToldAt?: string;
}
interface CaseBag {
  code: string;
  destination?: string;
  waitedHours: number;
  claimed: boolean;
  offeredWide: boolean;
  /** 2026-11-06 — whom it was offered to from here, in order, and how it stands. */
  chain?: OfferChain;
}

const STEP: Record<NonNullable<ChainStep['outcome']>, MessageKey> = {
  taken: 'tower.bags.step.taken',
  not_now: 'tower.bags.step.not_now',
  no_answer: 'tower.bags.step.no_answer',
  passed_over: 'tower.bags.step.passed_over',
};

/** One driver asked, in words: how it ended — or, still asked, the minutes left to answer. */
export function stepWords(st: ChainStep, t: (key: MessageKey, values?: Record<string, unknown>) => string, now: number = Date.now()): string {
  if (st.outcome) return t(STEP[st.outcome], { name: st.name });
  return t('tower.bags.step.asking', { name: st.name, minutes: Math.max(0, Math.ceil((Date.parse(st.until) - now) / 60_000)) });
}
/**
 * 2026-11-06 — A CHAIN IN WORDS (the owner: "check every hour after 24 hour checks"): the drivers asked in the try it is
 * on, and how each went; waiting, when it is offered again, and how often it has been; whether its people have been told.
 */
export function chainWords(chain: OfferChain, t: (key: MessageKey, values?: Record<string, unknown>) => string, now: number = Date.now()): string {
  const round = chain.round ?? 0;
  const parts: string[] = [];
  const steps = chain.steps.filter((st) => (st.round ?? 0) === round).map((st) => stepWords(st, t, now));
  if (steps.length) parts.push(steps.join(' · '));
  if (chain.state === 'nobody') parts.push(t('tower.bags.chain.nobody'));
  if (chain.state === 'waiting' && chain.nextTryAt) parts.push(t('tower.bags.chain.waiting', { time: stampTime(chain.nextTryAt) }));
  if (chain.tries) parts.push(t('tower.bags.chain.tries', { count: chain.tries }));
  if (chain.onRoadToldAt) parts.push(t('tower.bags.chain.onRoadTold'));
  else if (chain.heldUpToldAt) parts.push(t('tower.bags.chain.heldUpTold'));
  return parts.join(' — ');
}
interface BagDriver {
  driverDid: string;
  name: string;
  km: number;
  vehicleClass?: string;
}

/**
 * 2026-11-06 — A BAGS_WAITING CASE'S BAGS (the owner: "go ahead"): the closed bags waiting at the place the case is named
 * after, and — for one a driver is not already coming for — the working drivers an offer would reach now, nearest first.
 * Staff offer it to the one they choose: that driver's own offer, a notice that opens it, a note on the case.
 */
export function BagsWaitingPanel({ caseId, state, actions }: { caseId: string; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [bags, setBags] = useState<CaseBag[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<BagDriver[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const load = () => {
    if (!client) return;
    void client.api.caseBags(caseId).then((r) => {
      if (r.error) return setFailed(refusalSentence(r.error));
      setBags(narrow<{ bags: CaseBag[] }>(r.data)?.bags ?? []);
    });
  };
  useEffect(load, [client, caseId]);

  const choose = (code: string) => {
    if (!client) return;
    setChoosing(code);
    setDrivers(null);
    setDone(null);
    void client.api.bagDrivers(code).then((r) => {
      if (r.error) return setFailed(refusalSentence(r.error));
      setDrivers(narrow<BagDriver[]>(r.data) ?? []);
    });
  };

  const offer = async (code: string, d: BagDriver) => {
    if (!client) return;
    setBusy(true);
    const by = state.who?.name;
    const r = await client.api.offerBag(code, d.driverDid, by);
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    setFailed(null);
    setChoosing(null);
    setDrivers(null);
    setDone(t('tower.bags.offered', { name: d.name }));
    load();
  };

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.bags.title')}</span>
      </div>
      <p class="chint">{t('tower.bags.lede')}</p>
      {failed ? <p class="cerr">{failed}</p> : null}
      {done ? <p class="chint">{done}</p> : null}
      {bags === null ? (
        <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : bags.length === 0 ? (
        <p class="cons__empty">{t('tower.bags.none')}</p>
      ) : (
        <Listing rows={bags} words={(b) => [b.code, b.destination]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(b) => b.code}
              cols={[
                { head: t('tower.col.state'), cell: (b) => (b.claimed ? <span class="ctag ctag--info">{t('tower.bags.coming')}</span> : b.offeredWide ? <span class="ctag ctag--quiet">{t('tower.bags.offeredWide')}</span> : null) },
                { head: t('tower.col.bag'), lead: true, cell: (b) => t('tower.bags.line', { code: b.code, destination: b.destination ?? '—', hours: b.waitedHours }) },
                /* 2026-11-06 — offered from here: each driver asked in this try and how it went; waiting for the next hour; who is told. */
                { head: t('tower.col.details'), words: true, cell: (b) => (b.chain?.steps.length ? chainWords(b.chain, t as never) : null) },
                { head: t('tower.col.act'), cell: (b) => (!b.claimed && choosing !== b.code ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => choose(b.code)}>
                    {t('tower.bags.choose')}
                  </button>
                ) : null) },
              ]}
              under={(b) =>
                !b.claimed && choosing === b.code ? (
                  drivers === null ? (
                    <p class="chint">{t('tower.bags.loading')}</p>
                  ) : drivers.length === 0 ? (
                    <p class="chint">{t('tower.bags.noDrivers')}</p>
                  ) : (
                    <span class="twr-bagdrivers">
                      {drivers.map((d) => (
                        <span class="twr-bagdriver" key={d.driverDid}>
                          <span>{t('tower.bags.driver', { name: d.name, km: d.km })}</span>
                          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void offer(b.code, d)}>
                            {t('tower.bags.offer')}
                          </button>
                        </span>
                      ))}
                    </span>
                  )
                ) : null
              }
            />
          )}
        </Listing>
      )}
    </section>
  );
}
