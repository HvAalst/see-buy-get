import { useState } from 'preact/hooks';
import { CopyButton } from '../../../shared/CopyButton';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { Button, Card, ErrorNote, Icon, PastLink, Sheet } from '../../../shared/ui';
import { money } from '../logic';
import type { SaleLinkView, SellerView } from './api';
import { sorted, startsWith } from './logic';
import { OrderSheet } from './OrderSheet';
import { BusyNote, GoodsPhoto, GoodsRow, OrderRow, StoppedNote } from './parts';
import { StartCard } from './StartCard';
import { StatusSheet } from './StatusSheet';
import type { SellerActions, SellerState } from './useSellerApp';

/**
 * 2026-12-30 — THE FIRST PAGE OF SOMEBODY WHO SELLS IN A CHAT: what waits for them, what goes on by itself, their links. What is over
 * stands behind a link. Before the first order it says what is left to do, in three steps, each opening where it is done.
 */
export function OrdersPage({ state, actions }: { state: SellerState; actions: SellerActions }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const { me, sales } = state;
  if (!me || !sales) return <p class="hint" role="status">{t(state.stale ? 'seller.orders.noSignal' : 'seller.orders.reading')}</p>;
  const { waiting, going, over } = sorted(sales.orders);
  const links = sales.links.filter((l) => l.open);
  const ended = sales.links.filter((l) => !l.open);
  const link = sales.links.find((l) => l.linkId === open);
  const start = startsWith(me, sales.links.length);
  return (
    <div class="scr">
      <h1 class="scr__title">{t('seller.orders.title')}</h1>
      <StoppedNote me={me} />
      {start.all ? null : <StartCard me={me} links={sales.links.length} actions={actions} />}

      {waiting.length ? (
        <section class="sect" aria-labelledby="seller-waiting">
          <h2 class="sect__title" id="seller-waiting">{t('seller.orders.waiting')}</h2>
          <div class="rows">
            {waiting.map((o) => (
              <OrderRow key={o.orderId} order={o} actions={actions} />
            ))}
          </div>
        </section>
      ) : null}
      {going.length ? (
        <section class="sect" aria-labelledby="seller-going">
          <h2 class="sect__title" id="seller-going">{t('seller.orders.going')}</h2>
          <div class="rows">
            {going.map((o) => (
              <OrderRow key={o.orderId} order={o} actions={actions} />
            ))}
          </div>
        </section>
      ) : null}
      {!waiting.length && !going.length && start.all ? (
        <Card>
          <p class="t-body">{t(links.length ? 'seller.orders.none' : 'seller.orders.noneNoLink')}</p>
        </Card>
      ) : null}

      <section class="sect" aria-labelledby="seller-links">
        <h2 class="sect__title" id="seller-links">{t('seller.links.title')}</h2>
        <BusyNote me={me} />
        {links.length ? (
          <div class="rows">
            {links.map((l) => (
              <LinkRow key={l.linkId} link={l} actions={actions} onOpen={() => setOpen(l.linkId)} />
            ))}
          </div>
        ) : (
          <p class="hint">{t('seller.links.none')}</p>
        )}
        <Button icon="plus" chevron={false} onClick={() => actions.go('sell')}>
          {t('seller.links.new')}
        </Button>
      </section>

      <div class="linkcol">
        <PastLink title={t('seller.orders.over')} count={over.length}>
          {(close) => (
            <div class="rows">
              {over.map((o) => (
                <GoodsRow
                  key={o.orderId}
                  photo={<GoodsPhoto mediaId={o.photoRef} what={o.what} actions={actions} />}
                  title={<bdi>{o.what}</bdi>}
                  sub={<>{t(`seller.state.${({ done: 'done', back_done: 'backDone', cancelled: 'cancelled', lost: 'lost' } as const)[o.state as 'done']}`)} · <bdi>{o.buyer}</bdi> · {formatDate(o.endedAt ?? o.at)}</>}
                  onOpen={() => {
                    close();
                    actions.openOrder(o.orderId);
                  }}
                />
              ))}
            </div>
          )}
        </PastLink>
        <PastLink title={t('seller.links.over')} count={ended.length}>
          {(close) => (
            <div class="rows">
              {ended.map((l) => (
                <LinkRow
                  key={l.linkId}
                  link={l}
                  actions={actions}
                  onOpen={() => {
                    close();
                    setOpen(l.linkId);
                  }}
                />
              ))}
            </div>
          )}
        </PastLink>
      </div>

      <OrderSheet key={state.order ?? ''} order={sales.orders.find((o) => o.orderId === state.order)} state={state} actions={actions} />
      {link ? <LinkSheet link={link} me={me} state={state} actions={actions} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/** What is left on a link, or that everything on it was ordered. */
const leftSaid = (l: SaleLinkView, t: Translate) => (l.left ? t(l.left === 1 ? 'seller.links.leftOne' : 'seller.links.leftMany', { n: l.left }) : t('seller.links.leftNone'));

function LinkRow({ link: l, actions, onOpen }: { link: SaleLinkView; actions: SellerActions; onOpen: () => void }) {
  const t = useT();
  const left = l.open ? leftSaid(l, t) : t(l.said?.down ? 'seller.links.down' : 'seller.links.ended');
  return <GoodsRow photo={<GoodsPhoto mediaId={l.photoRef} what={l.what} actions={actions} />} title={<bdi>{l.what}</bdi>} sub={<>{money(l.price, l.currency)} · {left}</>} onOpen={onOpen} />;
}

/** The words that go before the link in a chat: what it is, what it costs, and what a buyer does with it. */
export const linkWords = (l: SaleLinkView, t: Translate): string => t('seller.link.words', { what: l.what, price: money(l.price, l.currency) });

export function LinkShare({ link: l, onStatus }: { link: SaleLinkView; /** Opens the picture for a status. */ onStatus: () => void }) {
  const t = useT();
  const words = linkWords(l, t);
  return (
    <div class="saleshare">
      <blockquote class="salewords">
        <bdi>{words}</bdi> <bdi dir="ltr">{l.url}</bdi>
      </blockquote>
      <p class="card__note">{t('seller.link.card')}</p>
      <CopyButton text={l.url} words={words} withWords label={t('seller.link.copy')} copied={t('seller.copied')} variant="primary" />
      <CopyButton text={l.url} words={words} withWords share label={t('seller.link.share')} copied={t('seller.copied')} />
      <div class="linkcol">
        <Button variant="link" icon="image" onClick={onStatus}>
          {t('seller.status.open')}
        </Button>
        <a class="btn btn--link" href={l.url} target="_blank" rel="noopener noreferrer" data-example={practiceRun() ? '' : undefined}>
          <Icon name="eye" size={20} class="btn__ic" />
          <span>{t('seller.link.see')}</span>
        </a>
      </div>
    </div>
  );
}

/**
 * 2026-12-31 — WHAT ONE OF US SAID OF IT, AND WHY (the owner: "build the photo check"): taken down, or not on our own page while the link goes on;
 * and before that whether it can stand there. The reason is the one our staff wrote, and the way to answer stands under it.
 */
function OursSaid({ link: l, me }: { link: SaleLinkView; me: SellerView }) {
  const t = useT();
  const { said } = l;
  if (said)
    return (
      <div data-link-said={said.down ? 'down' : 'off'}>
        <p class="salesaid">
          <Icon name="warning" size={20} /> <b>{t(said.down ? 'seller.link.down' : 'seller.link.oursNo')}</b>
        </p>
        <p class="t-body">
          <bdi>{t('seller.link.saidWhy', { reason: said.why })}</bdi>
        </p>
        <p class="hint">{t(said.down ? 'seller.link.downNote' : 'seller.link.oursNoNote')}</p>
        <p class="hint">{t('seller.link.saidAnswer')}</p>
      </div>
    );
  // Until their ID was looked at no link of theirs takes orders, and the page says that above.
  if (!l.open || !l.ours || l.ours === 'no' || me.check.state !== 'ok') return null;
  return <p class="hint">{t(l.ours === 'shown' ? 'seller.link.oursShown' : 'seller.link.oursWaits')}</p>;
}

function LinkSheet({ link: l, me, state, actions, onClose }: { link: SaleLinkView; me: SellerView; state: SellerState; actions: SellerActions; onClose: () => void }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const [status, setStatus] = useState(false);
  const sold = l.pieces - l.left;
  if (status) return <StatusSheet link={l} me={me} words={linkWords(l, t)} actions={actions} onClose={() => setStatus(false)} />;
  return (
    <Sheet open onClose={onClose} title={l.what}>
      {state.error ? <ErrorNote error={state.error} showDetail /> : null}
      <GoodsPhoto mediaId={l.photoRef} what={l.what} actions={actions} large />
      <p class="t-body">
        {money(l.price, l.currency)} · {leftSaid(l, t)} · {t(sold === 1 ? 'seller.links.soldOne' : 'seller.links.soldMany', { n: sold })}
      </p>
      {l.open ? (
        <>
          <LinkShare link={l} onStatus={() => setStatus(true)} />
          <p class="hint">{t('seller.link.until', { when: formatDate(l.until, { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>
          <p class="hint">{t(l.onPage ? 'seller.link.onPage' : 'seller.link.offPage')}</p>
          <OursSaid link={l} me={me} />
          <Button variant="link" icon={l.onPage ? 'lock' : 'globe'} busy={state.busy === l.linkId} onClick={() => void actions.linkOnPage(l.linkId, !l.onPage)}>
            {t(l.onPage ? 'seller.link.takeOff' : 'seller.link.putOn')}
          </Button>
          {sure ? (
            <>
              <p>{t('seller.link.stopSure')}</p>
              <Button variant="outline" icon="close" chevron={false} busy={state.busy === l.linkId} onClick={() => void actions.closeLink(l.linkId).then((ok) => ok && setSure(false))}>
                {t('seller.link.stopYes')}
              </Button>
            </>
          ) : (
            <Button variant="link" icon="close" onClick={() => setSure(true)}>
              {t('seller.link.stop')}
            </Button>
          )}
        </>
      ) : l.said?.down ? (
        <OursSaid link={l} me={me} />
      ) : (
        <p>{t('seller.link.over')}</p>
      )}
      <Button variant="link" icon="check" onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}
