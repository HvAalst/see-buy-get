import { Button, Card, Icon, Listing, Note } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { LooseParcel } from '../types';
import { shopChoiceLine } from './ShopClosedSheet';

/**
 * 2026-11-06 — THE PARCELS HANDED TO THIS DRIVER LOOSE over a counter (the owner, point 6): never shown before. Each one's
 * shop; a shop closed — "Find another shop", its buyer choosing from the driver's pick; open but shut at the door — said so.
 */
export function LooseParcels({ loose, onFind }: { loose: LooseParcel[]; onFind: (p: LooseParcel, shut: boolean) => void }) {
  const t = useT();
  if (!loose.length) return null;
  return (
    <Card title={t('driver.loose.title', { count: loose.length })}>
      <Listing rows={loose} words={(p) => [p.parcelId, p.destShop?.name]}>
        {(shown) => (
      <ul class="rows">
        {shown.map((p) => (
          <li key={p.parcelId} class="loadcard">
            <div class="row row--static">
              <span class="row__body">
                <span class="row__t mono">{p.parcelId}</span>
                {p.destShop ? <span class="row__s">{t('driver.loose.to', { shop: p.destShop.name })}</span> : null}
              </span>
            </div>
            <div class="loadcard__acts">
            {p.destShop && !p.shopChoice?.settled ? (
              p.shopChoice ? (
                <p class="hint loadcard__part">{shopChoiceLine(p.shopChoice, t as never)}</p>
              ) : p.destShop.closed ? (
                <>
                  <div class="loadcard__part">
                  <Note tone="warn" icon="warning" title={t('driver.shopClosed.title', { shop: p.destShop.name })} detail={t('driver.loose.closedDetail')} />
                  </div>
                  <Button variant="link" onClick={() => onFind(p, false)}>
                    <Icon name="search" size={20} /> {t('driver.shopClosed.find')}
                  </Button>
                </>
              ) : (
                <Button variant="link" onClick={() => onFind(p, true)}>
                  <Icon name="home" size={20} /> {t('driver.shopClosed.shut')}
                </Button>
              )
            ) : null}
            </div>
          </li>
        ))}
      </ul>
        )}
      </Listing>
    </Card>
  );
}
