import { useEffect, useMemo, useState } from 'preact/hooks';
import { useT } from '../../shared/i18n';
import { BUSINESS_SCREEN_KEY, keepScreenKey, SHOP_SCREEN_KEY } from '../../shared/tv/screenKeys';
import { appWithCode, HUB_WALL, TV_BASE, tvAddress, tvCodeSaid, tvLink } from '../../shared/tv/tvCode';
import { BrandMark, Button, Icon, LanguageSwitcher, Note, QrBlock } from '../../shared/ui';
import { useWakeLock } from '../../shared/wakeLock';
import { tvApi, type TvApi } from './api';
import { keepConnected, keysKept, pageOf, useConnect, type TvKind } from './connect';
import { BusinessBoard } from './BusinessBoard';
import { ShopBoard } from './ShopBoard';
import './tv.css';

/** To another of our addresses, in place of this page: Back never lands on a page that only sends on. */
const goTo = (address: string) => window.location.replace(address);

/**
 * 2026-12-24 — A TELEVISION AT seebuyget.com/tv (the owner: "yes pls, build it"). One short address, typed once with a remote and
 * kept as a bookmark: not connected, it shows a square code and what to do with it; connected, the board it was connected to, each
 * time it opens. A hub's screen goes on to the Hub app's wall board; a business's board is here, and a shop's. Nobody ever signs in
 * on it.
 */
export function App({ api, go = goTo }: { api?: TvApi; go?: (address: string) => void }) {
  const calls = useMemo(() => api ?? tvApi(), [api]);
  const [page, setPage] = useState(() => pageOf(typeof location === 'undefined' ? '' : location.search, keysKept()));
  useEffect(() => {
    if (page.at === 'hub') go(HUB_WALL);
    // Said once: a page saved as a bookmark now, or opened again tomorrow, says nothing about a screen taken off.
    if (page.at === 'connect' && page.off && typeof history !== 'undefined') history.replaceState(history.state, '', TV_BASE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  if (page.at === 'hub') return null;
  if (page.at === 'phone') return <OnAPhone code={page.code} />;
  if (page.at === 'board') {
    return (
      <BusinessBoard
        api={calls}
        boardKey={page.key}
        onOff={() => {
          keepScreenKey(BUSINESS_SCREEN_KEY, null);
          setPage({ at: 'connect', off: true });
        }}
      />
    );
  }
  if (page.at === 'shop') {
    return (
      <ShopBoard
        api={calls}
        boardKey={page.key}
        onOff={() => {
          keepScreenKey(SHOP_SCREEN_KEY, null);
          setPage({ at: 'connect', off: true });
        }}
      />
    );
  }
  return (
    <ConnectPage
      api={calls}
      off={page.off}
      onConnected={(kind, key) => {
        keepConnected(kind, key);
        setPage(kind === 'hub' ? { at: 'hub' } : kind === 'shop' ? { at: 'shop', key } : { at: 'board', key });
      }}
    />
  );
}

/** The code, large, and what to do with it: read from the middle of a room, with nothing to press but the language. */
function ConnectPage({ api, off, onConnected }: { api: TvApi; off: boolean; onConnected: (kind: TvKind, key: string) => void }) {
  const t = useT();
  const { code, noSignal, paused, again } = useConnect(api, onConnected);
  useWakeLock(!paused);
  const origin = typeof location === 'undefined' ? 'https://seebuyget.com' : location.origin;
  return (
    <main class="tv">
      <header class="tv__mast">
        <BrandMark size={44} />
        <span class="tv__brand">SeeBuyGet</span>
        <span class="tv__address mono">{tvAddress()}</span>
      </header>
      <div class="tvc">
        <section class="tvc__words">
          <h1 class="tv__title">{t('tv.title')}</h1>
          {off ? <Note tone="warn" icon="warning" title={t('tv.takenOff')} /> : null}
          <ol class="tvc__steps">
            <li>{t('tv.step1')}</li>
            <li>{t('tv.step2', { connect: t('screens.connect'), screens: t('screens.name') })}</li>
            <li>{t('tv.step3')}</li>
          </ol>
          <p class="tvc__mark">
            <Icon name="star" size={28} />
            <span>{t('tv.bookmark')}</span>
          </p>
        </section>
        <section class="tvc__code" aria-live="polite">
          {paused ? (
            <>
              <p class="tvc__wait">{t('tv.paused')}</p>
              <AgainButton onAgain={again} />
            </>
          ) : code ? (
            <>
              <QrBlock value={tvLink(origin, code)} size={320} ecc="M" label={t('tv.qrAria')} />
              <p class="tvc__typed mono">{tvCodeSaid(code)}</p>
              <p class="tvc__wait" role="status">
                {t(noSignal ? 'tv.noSignal' : 'tv.waiting')}
              </p>
            </>
          ) : (
            <p class="tvc__wait" role="status">
              {t(noSignal ? 'tv.noSignal' : 'tv.asking')}
            </p>
          )}
        </section>
      </div>
      <footer class="tvc__foot">
        <LanguageSwitcher />
      </footer>
    </main>
  );
}

/** The one thing to press once it has stopped: already chosen, so the remote's middle button is enough. */
function AgainButton({ onAgain }: { onAgain: () => void }) {
  const t = useT();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => box?.querySelector('button')?.focus(), [box]);
  return (
    <div ref={setBox}>
      <Button icon="refresh" chevron={false} full={false} onClick={onAgain}>
        {t('tv.again')}
      </Button>
    </div>
  );
}

/** The square code scanned with a phone's own camera, not in the app: which app its reader works with, opened with the code in it. */
function OnAPhone({ code }: { code: string }) {
  const t = useT();
  return (
    <main class="tv tv--phone">
      <header class="tv__mast">
        <BrandMark size={36} />
        <span class="tv__brand">SeeBuyGet</span>
      </header>
      <h1 class="tvp__title">{t('screens.connect')}</h1>
      <p class="tvp__code mono" aria-label={t('screens.connect.codeAria', { code: code.split('').join(' ') })}>
        {tvCodeSaid(code)}
      </p>
      <p class="tvp__body">{t('tv.phone.body')}</p>
      <div class="tvp__apps">
        <a class="btn btn--outline btn--full" href={appWithCode('/mdp/', code)}>
          <Icon name="grid" size={22} class="btn__ic" />
          {t('tv.phone.hub')}
        </a>
        <a class="btn btn--outline btn--full" href={appWithCode('/business/', code)}>
          <Icon name="box" size={22} class="btn__ic" />
          {t('tv.phone.business')}
        </a>
        <a class="btn btn--outline btn--full" href={appWithCode('/agent/', code)}>
          <Icon name="home" size={22} class="btn__ic" />
          {t('tv.phone.shop')}
        </a>
      </div>
    </main>
  );
}
