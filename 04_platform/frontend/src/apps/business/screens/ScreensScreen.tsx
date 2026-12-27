import { useCallback, useEffect, useState } from 'preact/hooks';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import { ConnectScreenSheet, RemoveScreenSheet } from '../../../shared/tv/ConnectScreenSheet';
import { ScreenGuideSheet } from '../../../shared/tv/ScreenGuide';
import { flipTopic, TOPIC_WORDS, type ScreenTopic, type Through } from '../../../shared/tv/notices';
import { Button, Icon, Note, PastLink, refusalSentence, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ConsolePick } from '../../tower/ConsolePick';
import type { BusinessClient, BusinessView } from '../api';
import { mayAct } from '../logic';
import { firstShows, SCREEN_SHOWS, type BusinessScreensView, type BusinessScreenView, type ScreenChoice, type ScreenShows } from '../screens';
import type { BusinessActions } from '../useBusinessApp';

const SHOWS: Record<ScreenShows, MessageKey> = { both: 'business.screens.both', in: 'business.screens.in', out: 'business.screens.out' };
const whenOf = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/** How often the list is read again while it is open: whether each screen is on now. */
const LOOK_MS = 60_000;

/** A code a television shows, scanned with the phone's own camera (shared/launch.ts `screen`): opens the sheet that connects it. */
export interface ScreenAskedFor {
  code: string;
  seq: number;
}

/**
 * 2026-12-24 — THE BUSINESS'S SCREENS: the televisions that show its loads by themselves. Whoever may do things here connects one —
 * the code it shows is scanned or typed, its name given, and what it shows chosen — changes what it shows from here, and takes it off.
 * Each says whether it is on now or when it last was, and who connected it; those taken off stay listed.
 */
export function ScreensScreen({ business, actions, client, asked = null, onAsked }: { business: BusinessView; actions: BusinessActions; client: BusinessClient | null; asked?: ScreenAskedFor | null; onAsked?: () => void }) {
  const t = useT();
  const may = mayAct(business.you.role);
  const [view, setView] = useState<BusinessScreensView | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The sheet that connects one: with the code the phone's camera read, or none yet. */
  const [connecting, setConnecting] = useState<{ code: string | null } | null>(null);
  const [choice, setChoice] = useState<ScreenChoice>({ shows: firstShows(business.activities), siteId: '' });
  const [changing, setChanging] = useState<BusinessScreenView | null>(null);
  /** 2026-12-25 — what the screen being changed says the moment it happens: its ticks and its sound. */
  const [through, setThrough] = useState<Through>({ topics: [], sound: true });
  const [removing, setRemoving] = useState<BusinessScreenView | null>(null);
  const [learning, setLearning] = useState(false);

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.screens.list();
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setView(r.data);
  }, [client]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), LOOK_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const connect = (code: string | null) => {
    setChoice({ shows: firstShows(business.activities), siteId: '' });
    setConnecting({ code });
  };
  useEffect(() => {
    if (!asked) return;
    // A viewer reads this list and no more: the note on it says who connects a screen.
    if (may) {
      setLearning(false);
      connect(asked.code);
    }
    onAsked?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const on = view?.items.filter((s) => !s.removedAt) ?? [];
  const off = view?.items.filter((s) => s.removedAt) ?? [];
  const full = view ? view.connected >= view.most : false;
  const places = view?.places ?? [];

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('screens.name')}</h1>
        <p class="cons__lede">{t('business.screens.lede')}</p>
      </header>

      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}

      <section class="cons__panel">
        {view === null ? (
          error ? null : <p class="cons__empty">{t('business.loading')}</p>
        ) : (
          <>
            <div class="cons__panelhead">
              <span class="cons__panelt">{t('screens.count', { count: view.connected, most: view.most })}</span>
              <div class="btnrow">
                {may && !full ? (
                  <button type="button" class="cbtn cbtn--primary" onClick={() => connect(null)}>
                    {t('screens.connect')}
                  </button>
                ) : null}
                <Button variant="link" icon="help" full={false} onClick={() => setLearning(true)}>
                  {t('screens.learnMore')}
                </Button>
              </div>
            </div>
            {full && may ? <p class="chint">{t('screens.full', { most: view.most })}</p> : null}
            {on.length ? (
              <div class="crows">
                {on.map((s) => (
                  <div class="crow biz-screen" key={s.screenId}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <Icon name="tv" size={20} />
                        <span class="crow__name">{s.name}</span>
                        {s.on ? (
                          <span class="ctag ctag--ok">
                            <Icon name="check" size={14} /> {t('screens.onNow')}
                          </span>
                        ) : null}
                      </span>
                      <span class="crow__sub">{`${t(SHOWS[s.shows])} · ${s.siteName ?? t('business.screens.everyPlace')}`}</span>
                      <span class="crow__sub">{t('screens.connectedLine', { when: whenOf(s.connectedAt), by: s.connectedBy })}</span>
                      {!s.on && s.lastSeenAt ? <span class="crow__sub">{t('screens.seenLine', { when: whenOf(s.lastSeenAt) })}</span> : null}
                    </span>
                    {may ? (
                      <span class="crow__tail biz-people__acts">
                        <button
                          type="button"
                          class="cbtn cbtn--ghost cbtn--sm"
                          aria-label={t('business.screens.changeTitle', { name: s.name })}
                          onClick={() => {
                            setChoice({ shows: s.shows, siteId: s.siteId ?? '' });
                            setThrough({ topics: [...(s.topics ?? [])], sound: s.sound !== false });
                            setChanging(s);
                          }}
                        >
                          {t('business.screens.change')}
                        </button>
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-label={t('screens.removeAria', { name: s.name })} onClick={() => setRemoving(s)}>
                          {t('screens.remove')}
                        </button>
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p class="cons__empty">{t('screens.none')}</p>
            )}
            {may ? null : <p class="chint">{t('business.screens.viewer')}</p>}
            {/* 2026-12-27 — those taken off, with who and when, behind a link (PastLink.tsx). */}
            <PastLink look="console" title={t('screens.history')} count={off.length}>
              <div class="crows">
                {off.map((s) => (
                  <div class="crow biz-screen" key={s.screenId}>
                    <span class="crow__body">
                      <span class="crow__sub">{t('screens.removedLine', { name: s.name, connected: whenOf(s.connectedAt), connectedBy: s.connectedBy, when: whenOf(s.removedAt ?? s.connectedAt), by: s.removedBy ?? '' })}</span>
                    </span>
                  </div>
                ))}
              </div>
            </PastLink>
          </>
        )}
      </section>


      {learning && view ? (
        <ScreenGuideSheet
          what={[t('business.screens.what'), t('business.screens.loadsOnly')]}
          boardSaid={`${t('business.screens.in')}: 3`}
          most={view.most}
          canConnect={may && !full}
          cannot={t(may ? 'screens.full' : 'business.screens.viewer', { most: view.most })}
          onClose={() => setLearning(false)}
          onConnectNow={() => {
            setLearning(false);
            connect(null);
          }}
        />
      ) : null}
      {connecting && client ? (
        <ConnectScreenSheet key={connecting.code ?? 'none'} code={connecting.code} connect={(code, name) => client.screens.connect({ code, name, ...choice })} onConnected={() => void load()} onClose={() => setConnecting(null)}>
          <ShowsFields choice={choice} places={places} onChange={setChoice} />
        </ConnectScreenSheet>
      ) : null}
      {changing && client ? (
        <ChangeSheet
          screen={changing}
          choice={choice}
          places={places}
          onChange={setChoice}
          offered={view?.offered ?? []}
          through={through}
          onThrough={setThrough}
          save={() => client.screens.change(changing.screenId, { ...choice, ...through })}
          onClose={() => setChanging(null)}
          onDone={() => {
            actions.say(t('business.screens.changed', { name: changing.name }));
            setChanging(null);
            void load();
          }}
        />
      ) : null}
      {removing && client ? (
        <RemoveScreenSheet
          name={removing.name}
          remove={() => client.screens.remove(removing.screenId)}
          onClose={() => setRemoving(null)}
          onDone={() => {
            actions.say(t('business.screens.removed', { name: removing.name }));
            setRemoving(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

/** What the screen shows, and of which place — asked only where the business has more than one. */
function ShowsFields({ choice, places, onChange }: { choice: ScreenChoice; places: BusinessScreensView['places']; onChange: (next: ScreenChoice) => void }) {
  const t = useT();
  return (
    <>
      <fieldset class="cfield biz-acts">
        <legend class="cfield__label">{t('screens.whatItShows')}</legend>
        {SCREEN_SHOWS.map((s) => (
          <label class="cfield--check biz-act" key={s}>
            <input type="radio" name="biz-screen-shows" checked={choice.shows === s} onChange={() => onChange({ ...choice, shows: s })} />
            <span>
              <strong>{t(SHOWS[s])}</strong>
            </span>
          </label>
        ))}
      </fieldset>
      {places.length > 1 || choice.siteId ? (
        <ConsolePick
          label={t('business.screens.place')}
          value={choice.siteId}
          options={[{ value: '', label: t('business.screens.everyPlace') }, ...places.map((p) => ({ value: p.siteId, label: p.name }))]}
          onChange={(siteId) => onChange({ ...choice, siteId })}
        />
      ) : null}
    </>
  );
}

/**
 * 2026-12-25 — WHAT THE SCREEN SAYS THE MOMENT IT HAPPENS (the owner: "I like your ideas and you can build them for tv"): a tick
 * for each thing the business's bell can tell it — the list is the server's — and one for the sound. The words beside a tick are
 * the very words the screen then says: it says THAT it happened, the app says what.
 */
function ThroughTicks({ offered, value, onChange }: { offered: readonly ScreenTopic[]; value: Through; onChange: (next: Through) => void }) {
  const t = useT();
  return (
    <fieldset class="cfield biz-acts">
      <legend class="cfield__label">{t('screens.notices')}</legend>
      <p class="chint">{t('screens.through.lede')}</p>
      {offered.map((id) => (
        <label class="cfield--check biz-act" key={id}>
          <input type="checkbox" checked={value.topics.includes(id)} onChange={() => onChange({ ...value, topics: flipTopic(offered, value.topics, id) })} />
          <span>{t(TOPIC_WORDS[id])}</span>
        </label>
      ))}
      {value.topics.length ? null : (
        <p class="chint" role="status">
          {t('screens.through.none')}
        </p>
      )}
      <label class="cfield--check biz-act">
        <input type="checkbox" checked={value.sound} onChange={(e) => onChange({ ...value, sound: e.currentTarget.checked })} />
        <span>{t('screens.through.sound')}</span>
      </label>
      <p class="chint">{t('screens.through.soundHint')}</p>
    </fieldset>
  );
}

/** What a connected screen shows, and what it says the moment it happens, changed from here: it takes it within a minute, with nobody near it. */
function ChangeSheet({ screen, choice, places, onChange, offered, through, onThrough, save, onClose, onDone }: { screen: BusinessScreenView; choice: ScreenChoice; places: BusinessScreensView['places']; onChange: (next: ScreenChoice) => void; offered: readonly ScreenTopic[]; through: Through; onThrough: (next: Through) => void; save: () => Promise<{ error?: Parameters<typeof refusalSentence>[0] | null }>; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setProblem(null);
    setBusy(true);
    const r = await save();
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onDone();
  };
  return (
    <Sheet open onClose={onClose} title={t('business.screens.changeTitle', { name: screen.name })}>
      <ShowsFields choice={choice} places={places} onChange={onChange} />
      {offered.length ? <ThroughTicks offered={offered} value={through} onChange={onThrough} /> : null}
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} onClick={() => void send()}>
        {t('business.screens.save')}
      </Button>
      <Button variant="link" icon="close" disabled={busy} onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}
