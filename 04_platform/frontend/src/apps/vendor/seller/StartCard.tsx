import { useT } from '../../../shared/i18n';
import { practiceHref } from '../../../shared/learn/learn';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { Button, Card, Icon, type IconName } from '../../../shared/ui';
import type { SellerView } from './api';
import { startsWith } from './logic';
import type { SellerActions } from './useSellerApp';

/**
 * 2026-12-30 — WHAT IS LEFT BEFORE THE FIRST SALE, on the first page and nowhere else: a photo of their ID, where buyers pay them, and
 * the first link. Each is one tap from where it is done, and says when it is; the card goes once all three are. Under them, the practice
 * round: a whole sale on these same pages with nothing real in it, before anybody orders.
 */
export function StartCard({ me, links, actions }: { me: SellerView; links: number; actions: SellerActions }) {
  const t = useT();
  const done = startsWith(me, links);
  const id = me.check.state;
  const rows: Array<{ key: string; ok: boolean; icon: IconName; title: string; sub: string; go: () => void }> = [
    { key: 'pay', ok: done.pay, icon: 'wallet', title: t('seller.start.pay'), sub: t(done.pay ? 'seller.start.done' : 'seller.start.paySub'), go: () => actions.openNeeds('pay') },
    { key: 'id', ok: id === 'ok', icon: 'badge', title: t('seller.start.id'), sub: id === 'ok' ? t('seller.start.done') : t(id === 'waiting' ? 'seller.start.idWaiting' : id === 'refused' ? 'seller.start.idAgain' : 'seller.start.idSub'), go: () => actions.openNeeds('id') },
    { key: 'link', ok: done.link, icon: 'plus', title: t('seller.start.link'), sub: t(done.link ? 'seller.start.done' : 'seller.start.linkSub'), go: () => actions.go('sell') },
  ];
  return (
    <Card title={t('seller.start.title')}>
      <ol class="rows sellstart">
        {rows.map((r) => (
          <li key={r.key}>
            <button type="button" class="row" onClick={r.go}>
              <span class="row__ic">
                <Icon name={r.ok ? 'check' : r.icon} size={24} />
              </span>
              <span class="row__body">
                <span class="row__t">{r.title}</span>
                <span class={r.ok ? 'row__s' : 'row__s row__s--warn'}>{r.sub}</span>
              </span>
              <span class="row__end">
                <Icon name="chevronRight" size={22} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      {id === 'waiting' && done.link ? <p class="card__note">{t('seller.start.waitNote')}</p> : null}
      {practiceRun() ? null : (
        <Button variant="link" icon="play" onClick={() => globalThis.location?.assign(practiceHref('first-sale', null, { country: me.country, currency: me.currency }))}>
          {t('seller.start.practise')}
        </Button>
      )}
    </Card>
  );
}
