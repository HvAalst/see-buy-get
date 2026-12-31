import { useEffect, useState } from 'preact/hooks';
import type { components } from '../../../lib/sbg/schema';
import { narrow } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Facts } from '../Queue';
import { stamp, stampDay } from '../stamp';
import { countryNameOf } from '../presence';
import type { SaleThing, SellerTwin } from '../queues';
import type { TowerActions } from '../useTowerApp';
import { SellerThings } from './ThingsPanel';

type Seller = components['schemas']['SellerForStaff'];

/** 2026-12-31 — that buyers pay them on the account of a seller we stopped: whose, when and why, and that a person decides. */
export function TwinNote({ twin }: { twin: SellerTwin }) {
  const t = useT();
  const date = stampDay(twin.at);
  const { name, reason = '' } = twin;
  return (
    <div data-twin>
      <p class="cons__caveat">
        <Icon name="warning" size={16} />
        <span dir="auto">{!twin.reason ? t('tower.twin.abroad', { date, country: countryNameOf(twin.country, null) }) : name ? t('tower.twin.same', { name, date, reason }) : t('tower.twin.left', { date, reason })}</span>
      </p>
      <p class="chint">{t('tower.twin.look')}</p>
    </div>
  );
}

/** The shortest reason the server takes (seller.service.ts), and the longest. */
const REASON = { least: 3, most: 300 } as const;

/**
 * 2026-12-30 — ONE SELLER IN A CHAT, AND A WAY TO STOP THEM. Beside a case about an order of theirs and on their store: since when they sell,
 * whether their ID was looked at, how many orders went well. A seller who takes money and sends nothing is stopped here by a person, who
 * writes why: no link of theirs takes orders from then on, what is ordered goes on, and the seller reads the reason. Undone the same way.
 * 2026-12-31 — or one thing of theirs, where the rest is fine: taken down and put back in the same way.
 */
export function SellerPanel({ vendorId, actions }: { vendorId: string; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [seller, setSeller] = useState<Seller | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** What is being given a reason: stopping them, or taking one thing down. */
  const [saying, setSaying] = useState<'stop' | SaleThing | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!client) return;
    let mine = true;
    void client.api.sellerForStaff(vendorId).then((r) => {
      if (!mine) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setSeller(narrow<Seller>(r.data) ?? null);
    });
    return () => {
      mine = false;
    };
  }, [client, vendorId]);

  const done = async (asked: ReturnType<NonNullable<typeof client>['api']['stopSeller']>) => {
    setBusy(true);
    setFailed(null);
    const r = await asked;
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    setSaying(null);
    setReason('');
    setSeller(narrow<Seller>(r.data) ?? null);
  };
  const act = async (stop: boolean) => {
    if (client) await done(client.api.stopSeller(vendorId, stop ? { stop, reason: reason.trim() } : { stop }));
  };
  const take = async (thing: SaleThing, down: boolean) => {
    if (client) await done(client.api.takeThingDown(vendorId, thing.linkId, down ? { down, reason: reason.trim() } : { down }));
  };
  // Another question is another reason: words written to stop them are not sent with a thing.
  const ask = (what: 'stop' | SaleThing) => {
    setFailed(null);
    setReason('');
    setSaying(what);
  };

  return (
    <section class="cons__panel" data-seller>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.seller.title')}</span>
        {seller?.stopped ? <span class="ctag ctag--warn">{t('tower.seller.stopped')}</span> : null}
      </div>
      {failed && !saying ? (
        <p class="cerr" role="alert">
          {failed}
        </p>
      ) : null}
      {!seller ? (
        failed ? null : <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : (
        <>
          <Facts
            rows={[
              [t('tower.seller.name'), <bdi>{seller.name}</bdi>],
              [t('tower.seller.since'), stampDay(seller.since)],
              [t('tower.seller.id'), t(`tower.seller.id.${seller.check.state}`)],
              [t('tower.seller.links'), String(seller.openLinks)],
              [t('tower.seller.orders'), String(seller.openOrders)],
              [t('tower.seller.well'), String(seller.wentWell)],
              seller.stopped ? [t('tower.seller.stoppedBy'), `${seller.stopped.by} · ${stamp(seller.stopped.at)}`] : null,
              seller.stopped ? [t('tower.sale.why'), <bdi>{seller.stopped.reason}</bdi>] : null,
            ]}
          />
          {seller.twin ? <TwinNote twin={seller.twin} /> : null}
          <div class="twr-panelend">
            {seller.stopped ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(false)}>
                <Icon name="check" size={14} />
                {t('tower.seller.goOn')}
              </button>
            ) : (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => ask('stop')}>
                <Icon name="block" size={14} />
                {t('tower.seller.stop')}
              </button>
            )}
          </div>
          {seller.things.length ? <SellerThings things={seller.things} actions={actions} busy={busy} onDown={ask} onUp={(thing) => void take(thing, false)} /> : null}
        </>
      )}
      {saying && seller ? (
        <Sheet open onClose={() => setSaying(null)} title={saying === 'stop' ? t('tower.seller.stopWho', { name: seller.name }) : `${t('tower.things.down')}: ${saying.what}`}>
          <p class="chint">{t(saying === 'stop' ? 'tower.seller.stopDoes' : 'tower.things.downDoes')}</p>
          <label class="cfield">
            <span class="cfield__label">{t('tower.seller.why')}</span>
            <textarea class="ctextarea" rows={3} maxLength={REASON.most} value={reason} disabled={busy} onInput={(e) => setReason(e.currentTarget.value)} />
            <span class="chint">{t('tower.seller.whyHint')}</span>
          </label>
          {failed ? (
            <p class="cerr" role="alert">
              {failed}
            </p>
          ) : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || reason.trim().length < REASON.least} onClick={() => void (saying === 'stop' ? act(true) : take(saying, true))}>
              {t(saying === 'stop' ? 'tower.seller.stop' : 'tower.things.down')}
            </button>
          </div>
        </Sheet>
      ) : null}
    </section>
  );
}
