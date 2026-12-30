import { EXAMPLE_PAGE, EXAMPLE_SELLER } from '../../exampleSeller';
import { addEnglish, t, wordsOf } from '../../i18n';
import { enSeller } from '../../i18n/catalogs/en.seller';
import { cash } from '../../money';
import { Button, Card, OpensRow, QrBlock } from '../../ui';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-30 — PICTURES FOR THE LESSON OF SOMEBODY WHO SELLS IN A CHAT (../pictures.tsx says what a picture is): the Store app's own pages
 * (apps/vendor/seller), drawn from its parts with the names of the practice round. Its words come with them, so the console shows a
 * picture in the reader's language too.
 */
addEnglish(enSeller);
wordsOf('seller');

/** Example data, as the app shows it: a number to be paid on, a link and a code. Never words. */
const PAY_TO = '0911 000 000';
const LINK = `seebuyget.com/@${EXAMPLE_PAGE}/ABCDE-FGHJK`;
const PARCEL = 'SBG-4K7Q2M';
/** Example sums, in an example seller's money. */
const ETB = (n: number) => cash(n, 'ETB');

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;
const near = () => t('seller.practice.world.shopNear');
const market = () => t('seller.practice.world.shopMarket');

export const PICTURES: PictureSet = {
  /** "My store": where buyers pay them, and the ID that is looked at (MyStorePage). */
  needs: () => (
    <Screen>
      <p class="scr__title">{EXAMPLE_SELLER}</p>
      <div class="rows">
        <OpensRow icon="wallet" title={t('seller.pay.title')} sub={<bdi dir="ltr">{PAY_TO}</bdi>} onOpen={nothing} />
        <OpensRow icon="badge" title={t('seller.id.title')} sub={t('seller.id.waiting')} onOpen={nothing} />
      </div>
    </Screen>
  ),
  /** The link is ready: the message to paste in the chat (SellPage). */
  link: () => (
    <Screen>
      <p class="scr__title">{t('seller.made.title')}</p>
      <p class="t-body">{t('seller.made.lede')}</p>
      <blockquote class="salewords">
        <bdi>{t('seller.link.words', { what: t('seller.practice.world.dress'), price: ETB(1500) })}</bdi> <bdi dir="ltr">{LINK}</bdi>
      </blockquote>
      <Button icon="copy" chevron={false} onClick={nothing}>
        {t('seller.link.copy')}
      </Button>
    </Screen>
  ),
  /** An order to hand in: its code for the counter, and what is paid there (OrderSheet). */
  code: () => (
    <Screen>
      <Card title={t('seller.handIn.title', { shop: near() })}>
        <p class="t-body">{t('seller.handIn.body', { delivery: ETB(120) })}</p>
        <div class="saleqr">
          <QrBlock value={PARCEL} size={132} label={PARCEL} />
          <b class="mono" dir="ltr">{PARCEL}</b>
        </div>
        <Button variant="link" icon="close" onClick={nothing}>
          {t('seller.cancel.ask')}
        </Button>
      </Card>
    </Screen>
  ),
  /** The buyer says it is paid: the question, and its two answers (OrderSheet). */
  money: () => (
    <Screen>
      <Card title={t('seller.money.title', { sum: ETB(1620) })}>
        <p class="t-body">{t('seller.money.body', { name: t('seller.practice.world.buyerA') })}</p>
        <Button icon="check" chevron={false} onClick={nothing}>
          {t('seller.money.here')}
        </Button>
        <Button variant="outline" icon="close" chevron={false} onClick={nothing}>
          {t('seller.money.notHere')}
        </Button>
      </Card>
    </Screen>
  ),
  /** Not taken: the two ways back (OrderSheet). */
  back: () => (
    <Screen>
      <Card title={t('seller.back.title')}>
        <p class="t-body">{t('seller.back.why', { name: t('seller.practice.world.buyerB'), why: t('seller.why.not_as_shown'), shop: market() })}</p>
        <Button icon="truck" chevron={false} onClick={nothing}>
          {t('seller.back.home', { price: ETB(120), shop: near() })}
        </Button>
        <Button variant="outline" icon="home" chevron={false} onClick={nothing}>
          {t('seller.back.here', { shop: market() })}
        </Button>
      </Card>
    </Screen>
  ),
};
