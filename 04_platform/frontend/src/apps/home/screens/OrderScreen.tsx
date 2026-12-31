import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { addEnglish, useT, wordsOf, type MessageKey } from '../../../shared/i18n';
import { enOrder } from '../../../shared/i18n/catalogs/en.order';
import { Button, Icon, type IconName } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { dropOrder, heldOrder, keepOrder, codeInAddress, codeSaid, keepSeen, liveDoors, orderCode, orderPath, pollMs, sessionOver, unreachable, type ExampleMove, type Order, type OrderDoors, type OrderLink, type OrderPlaced, type OrderShop } from '../order';
import { exampleAsked, exampleDoors, exampleOf } from '../orderExample';
import { pathIn, splitLocale } from '../sitePaths';
import { townPrice } from '../townPrice';
import { OrderAgain, OrderForm } from './OrderForm';
import { OrderMine } from './OrderMine';
import { BackToStore, FROM_STORE, Said, fromStorePage } from './OrderParts';
import { ReportSheet } from './ReportSheet';
import '../pages.css';
import './order.css';

// The page's words come with its code, never in the front page's first download.
addEnglish(enOrder);
wordsOf('order');

/**
 * 2026-12-30 — THE BUYER'S PAGE OF AN ORDER LINK, at /@seller/CODE or /order/CODE (the owner: whoever sells in a chat pastes a link, and the buyer opens it with no
 * app and no account). What is sold and by whom, the shop they collect at, what they pay, their name and number with one code; then the same
 * page is their order, from "ordered" to "you have your parcel" (OrderForm.tsx, OrderMine.tsx).
 *
 * THE MONEY FOR THE GOODS NEVER TOUCHES US: they pay the seller straight, with their own phone, once the parcel is at the shop. We keep the
 * parcel at the counter until the seller says that the money is there, and the page says so in those words.
 *
 * A POOR CONNECTION: whatever is on the screen stays there. A question that found no answer is asked again by itself, and the page says from
 * when what it shows is. The page asks more often while somebody stands at the counter, and not at all while it is hidden (order.ts pollMs).
 *
 * The page is built with nothing in it and is kept out of search engines (prerender.tsx). A visit to it is not counted (shared/visits.ts).
 * `/order/?example` is the same page on made-up data, for a seller who wants to see what their buyer sees (orderExample.ts).
 */
type Phase =
  | { at: 'start' }
  | { at: 'ask'; wrong?: string }
  | { at: 'away' }
  /** `read` is when the server last said so; `stale` once it could not be asked again since. */
  | { at: 'open'; link: OrderLink; read: string; stale: boolean };

/** While the server cannot be reached, it is asked again this often. */
const RETRY_MS = 10_000;

const CLOSED: Record<Exclude<OrderLink['state'], 'open'>, { title: MessageKey; note: MessageKey; icon: IconName }> = {
  waiting: { title: 'order.link.waiting', note: 'order.link.waitingNote', icon: 'clock' },
  busy: { title: 'order.link.busy', note: 'order.link.busyNote', icon: 'clock' },
  full: { title: 'order.link.full', note: 'order.link.fullNote', icon: 'bag' },
  over: { title: 'order.link.over', note: 'order.link.overNote', icon: 'close' },
  off: { title: 'order.link.off', note: 'order.link.offNote', icon: 'pause' },
};
const MOVE: Record<ExampleMove, MessageKey> = {
  on_way: 'order.example.on_way',
  at_shop: 'order.example.at_shop',
  shown: 'order.example.shown',
  paid: 'order.example.paid',
  done: 'order.example.done',
  again: 'order.example.again',
};

/** The bar says the link's own address: under the seller's page, whatever was typed or shared before it, in the language it is read in. */
function settle(code: string, page?: string): void {
  const { locale, rest } = splitLocale(location.pathname);
  const want = orderPath(code, page);
  if (rest === want && !location.hash) return;
  try {
    history.replaceState(history.state, '', `${pathIn(locale, want)}${location.search}`);
  } catch {
    /* a browser that refuses the rewrite shows the page all the same */
  }
}

export function OrderScreen({ doors: given }: { /** The tests bring their own. */ doors?: OrderDoors }) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ at: 'start' });
  const [typed, setTyped] = useState('');
  const [photo, setPhoto] = useState<string | 'none' | null>(null);
  /** The number is asked again: they say they ordered here, or it was confirmed too long ago (`over`). */
  const [again, setAgain] = useState<'asked' | 'over' | null>(null);
  const [had, setHad] = useState(false);
  /** "Is something wrong with this? Tell us" is open. */
  const [telling, setTelling] = useState(false);
  const doors = useRef<OrderDoors>(given ?? liveDoors);
  const code = useRef<string | null>(null);
  // In memory as well as in the browser's storage, which may be blocked.
  const session = useRef<string | undefined>(undefined);
  const shop = useRef<OrderShop | undefined>(undefined);
  /** What was asked before an act of theirs is not laid over what the act answered. */
  const turn = useRef(0);
  const asking = useRef(false);
  const shown = useRef(false);
  shown.current = phase.at === 'open';

  const read = useCallback(async () => {
    const mine = code.current;
    if (!mine) return;
    const at = ++turn.current;
    asking.current = true;
    const held = session.current;
    const r = await doors.current.look(mine, held);
    if (at !== turn.current) return;
    asking.current = false;
    if (r.error) {
      // Never an empty page over one that stood there: what was read last stays, and says from when it is.
      if (shown.current) return setPhase((p) => (p.at === 'open' ? { ...p, stale: true } : p));
      const seen = doors.current.example ? undefined : heldOrder(mine)?.seen;
      if (unreachable(r.error)) return setPhase(seen ? { at: 'open', link: seen.link, read: seen.at, stale: true } : { at: 'away' });
      setTyped(codeSaid(mine));
      return setPhase({ at: 'ask', wrong: refusalSentence(r.error) });
    }
    if (held && !r.data.mine) {
      session.current = undefined;
      dropOrder(mine);
      setAgain('over');
    }
    if (!doors.current.example) {
      keepSeen(mine, r.data);
      settle(mine, r.data.page);
    }
    if (r.data.photo) setPhoto(r.data.photo);
    setPhase({ at: 'open', link: r.data, read: new Date().toISOString(), stale: false });
  }, []);

  const open = useCallback(
    (given: string) => {
      const held = doors.current.example ? undefined : heldOrder(given);
      code.current = given;
      session.current = held?.session;
      shop.current = held?.shop;
      setPhoto(null);
      setAgain(null);
      setHad(false);
      setTelling(false);
      shown.current = false;
      setPhase({ at: 'start' });
      void read();
    },
    [read],
  );

  // The address says which link: opened from a chat, or another link pasted over it. The page is built without one.
  useEffect(() => {
    const follow = () => {
      const asked = codeInAddress(location);
      const thing = exampleOf(asked);
      const example = given ? null : (thing?.country ?? exampleAsked(location.search));
      if (example && !doors.current.example) doors.current = exampleDoors(example, thing?.item);
      const at = doors.current.example?.code ?? asked;
      if (at && at !== code.current) open(at);
      else if (!at && !code.current) setPhase({ at: 'ask' });
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);

  // By itself, as often as it matters; at once when the page is looked at again, or the connection is back.
  const every = phase.at === 'away' ? RETRY_MS : phase.at !== 'open' ? null : phase.stale ? RETRY_MS : pollMs(phase.link);
  useEffect(() => {
    if (!every) return;
    const now = () => {
      if (!document.hidden && !asking.current) void read();
    };
    const id = setInterval(now, every);
    document.addEventListener('visibilitychange', now);
    window.addEventListener('online', now);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('online', now);
    };
  }, [every, read]);

  // The photo comes after the words, so a thin connection reads what is sold and what it costs first.
  const wantsPhoto = phase.at === 'open' && !phase.stale && photo === null;
  const readPhoto = async () => {
    const mine = code.current;
    if (!mine) return;
    const r = await doors.current.look(mine, session.current, true);
    if (mine === code.current) setPhoto(r.data?.photo ?? 'none');
  };
  useEffect(() => {
    if (wantsPhoto) void readPhoto();
  }, [wantsPhoto]);

  /** What an act of theirs answered: the order as it stands now. */
  const take = (o: Order) => {
    turn.current += 1;
    asking.current = false;
    setPhase((p) => {
      if (p.at !== 'open') return p;
      const link = { ...p.link, mine: o };
      if (!doors.current.example && code.current) keepSeen(code.current, link);
      return { at: 'open', link, read: new Date().toISOString(), stale: false };
    });
  };
  const placed = (done: OrderPlaced, at: OrderShop | null) => {
    session.current = done.session;
    shop.current = at ?? undefined;
    if (!doors.current.example && code.current) keepOrder(code.current, done.session, at);
    setAgain(null);
    setHad(Boolean(done.had));
    window.scrollTo(0, 0);
    take(done.order);
  };
  const leave = () => {
    if (code.current) dropOrder(code.current);
    session.current = undefined;
    shop.current = undefined;
    setHad(false);
    window.scrollTo(0, 0);
    setPhase((p) => {
      if (p.at !== 'open') return p;
      const { mine: _over, ...link } = p.link;
      return { ...p, link };
    });
  };
  const out = (e: SbgError): boolean => {
    if (!sessionOver(e)) return false;
    leave();
    setAgain('over');
    return true;
  };

  if (phase.at === 'open' && code.current) {
    const { link } = phase;
    const mine = session.current ? link.mine : undefined;
    const key = code.current;
    const picture = photo && photo !== 'none' ? photo : undefined;
    const story = doors.current.example;
    return (
      <article class="land pg ord">
        <BackToStore example={Boolean(story)} />
        {story ? (
          <ExampleBar
            move={story.next()}
            started={Boolean(mine)}
            onMove={() => {
              const move = story.next();
              story.move();
              if (move === 'again') leave();
              void read();
            }}
          />
        ) : null}
        {mine ? (
          <OrderMine
            doors={doors.current}
            code={key}
            session={session.current!}
            o={mine}
            limit={link.limit}
            photo={picture}
            stale={phase.stale ? phase.read : undefined}
            had={had}
            kept={shop.current}
            onTake={take}
            onOut={out}
            onRead={() => void read()}
            onNew={link.state === 'open' && !phase.stale ? leave : undefined}
          />
        ) : (
          <>
            <Sold link={link} photo={picture} onPhoto={photo === 'none' && link.state !== 'off' ? () => void readPhoto() : undefined} />
            {again ? (
              <OrderAgain key={key} doors={doors.current} code={key} country={link.country} over={again === 'over'} onPlaced={placed} onBack={() => setAgain(null)} />
            ) : link.state === 'open' ? (
              <OrderForm key={key} doors={doors.current} code={key} link={link} onPlaced={placed} onMoved={() => void read()} />
            ) : (
              <Said icon={CLOSED[link.state].icon} title={t(CLOSED[link.state].title)}>
                <p>{t(CLOSED[link.state].note, { seller: link.seller })}</p>
              </Said>
            )}
            <div class="ord__acts">
              {again || story ? null : (
                <Button variant="link" icon="parcel" full={false} onClick={() => setAgain('asked')}>
                  {t('order.again.link')}
                </Button>
              )}
              {link.page ? (
                <a class="land__link" href={`${pathIn(splitLocale(location.pathname).locale, `/@${link.page}`)}${story ? `?example=${link.country}` : fromStorePage() ? `?${FROM_STORE}` : ''}`}>
                  <Icon name="bag" size={20} />
                  {t('order.more', { seller: link.seller })}
                </a>
              ) : null}
              {/* What we took down, or stopped, needs no telling. */}
              {doors.current.report && link.state !== 'off' ? (
                <Button variant="link" icon="warning" full={false} onClick={() => setTelling(true)}>
                  {t('order.report.link')}
                </Button>
              ) : null}
            </div>
            {telling && doors.current.report ? <ReportSheet things={[{ code: key, what: link.what }]} report={doors.current.report} onClose={() => setTelling(false)} /> : null}
          </>
        )}
      </article>
    );
  }

  const pasted = orderCode(typed);
  return (
    <article class="land pg ord">
      {phase.at === 'away' ? <BackToStore example={false} /> : null}
      <header class="pg__head">
        <h1 class="land__title">{t(phase.at === 'away' ? 'order.away' : 'order.title')}</h1>
        <p class="land__lede" role="status">
          {t(phase.at === 'away' ? 'order.awayNote' : phase.at === 'ask' ? 'order.lede' : 'order.reading')}
        </p>
      </header>
      {phase.at === 'away' ? (
        <Button icon="refresh" chevron={false} onClick={() => void read()}>
          {t('common.retry')}
        </Button>
      ) : null}
      {phase.at === 'ask' ? (
        <form
          class="ord__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pasted) return;
            settle(pasted);
            open(pasted);
          }}
        >
          {phase.wrong ? <Said icon="warning" title={phase.wrong} alert /> : null}
          <div>
            <label class="land__tracklabel" for="ord-link">
              {t('order.link')}
            </label>
            <div class="land__trackrow">
              <input id="ord-link" class="input ord__mono" maxLength={600} autocomplete="off" spellcheck={false} placeholder="ABCDE-FGHJK" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} />
              <button type="submit" class="btn btn--primary land__trackgo" disabled={!pasted}>
                {t('order.open')}
              </button>
            </div>
          </div>
        </form>
      ) : null}
    </article>
  );
}

/** What is sold, its photo, the price and who sells it: the first thing whoever opens the link has to know again. */
function Sold({ link, photo, onPhoto }: { link: OrderLink; photo?: string; /** The photo did not come: asked for again by a tap. */ onPhoto?: () => void }) {
  const t = useT();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <header class="pg__head ord__head">
      <div>
        <h1 class="land__title" ref={title} tabIndex={-1}>
          <bdi>{link.what}</bdi>
        </h1>
        <p class="ord__price">{townPrice(link.price, link.currency)}</p>
        <p class="ord__seller">
          <Icon name="person" size={20} />
          <span>{t('order.soldBy', { seller: link.seller })}</span>
        </p>
      </div>
      {photo ? <img class="ord__photo" src={photo} alt={t('order.photoOf', { what: link.what })} /> : null}
      {onPhoto ? (
        <Button variant="link" icon="image" full={false} onClick={onPhoto}>
          {t('order.photoAgain')}
        </Button>
      ) : null}
    </header>
  );
}

/** That it is an example, and the button for what others do in it: the seller, the van and the shop. */
function ExampleBar({ move, started, onMove }: { move: ExampleMove | null; started: boolean; onMove: () => void }) {
  const t = useT();
  return (
    <aside class="ord__example" aria-label={t('order.example.title')}>
      <p class="ord__saidt">
        <Icon name="info" size={22} />
        {t('order.example.title')}
      </p>
      <p class="land__p">{started ? t(move ? 'order.example.moves' : 'order.example.you') : t('order.example.note')}</p>
      {move ? (
        <Button variant="outline" icon={move === 'again' ? 'repeat' : 'play'} onClick={onMove}>
          {t(MOVE[move])}
        </Button>
      ) : null}
    </aside>
  );
}
