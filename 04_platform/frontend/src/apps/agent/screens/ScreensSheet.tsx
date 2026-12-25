import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createAgentApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { Button, ErrorNote, Icon, Note, Sheet } from '../../../shared/ui';
import { ConnectScreenSheet, RemoveScreenSheet } from '../../../shared/tv/ConnectScreenSheet';
import { ScreenGuideSheet } from '../../../shared/tv/ScreenGuide';
import { ThroughSheet } from '../../../shared/tv/ThroughSheet';

type ShopScreensView = components['schemas']['ShopScreensView'];
type ShopScreenView = components['schemas']['ShopScreenView'];

const whenOf = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/** The code of a screen, scanned with the phone's own camera (`?screen=<code>`): the sheet that connects it opens with it. */
export interface ScreenAsk {
  code: string;
  at: number;
}

/**
 * 2026-12-24 — THE SHOP'S SCREENS (the owner: "What I am expecting to see also for a shop is parcels expected to come in, to go out
 * and shelves where to take from to handover and at take in the selected shelve row and column number/color"). A television at the
 * counter opens seebuyget.com/tv and shows a square code; the shop's owner scans it here, names the screen, and from then on it
 * shows by itself where each parcel goes on the shelf and where it is taken from. Listed with when each was connected and whether
 * it is on now; taken off, asked first. The sheets that connect, take off and teach are the Hub's and the Business app's too
 * (shared/tv). One sheet at a time: each of them stands in the list's place and gives it back.
 */
export function ScreensSheet({ open, onClose, sbg, asked = null, onAsked }: { open: boolean; onClose: () => void; sbg: SbgClient; asked?: ScreenAsk | null; onAsked?: () => void }) {
  const t = useT();
  const api = useMemo(() => createAgentApi(sbg), [sbg]);
  const [view, setView] = useState<ShopScreensView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  /** The sheet that connects one: with the code the phone's camera read, or none yet. */
  const [connecting, setConnecting] = useState<{ code: string | null } | null>(null);
  const [removing, setRemoving] = useState<ShopScreenView | null>(null);
  /** 2026-12-25 — the screen whose ticks are open: what it says the moment it happens. And the one just saved, said once. */
  const [through, setThrough] = useState<ShopScreenView | null>(null);
  const [throughSaved, setThroughSaved] = useState<string | null>(null);
  const [learning, setLearning] = useState(false);

  const load = useCallback(async () => {
    const r = await api.screens();
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<ShopScreensView>(r.data));
  }, [api]);

  // Read when it is opened, never at the start of the app: a shop connects a screen once.
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  // A code met by the phone's camera: its sheet opens over the list, once.
  useEffect(() => {
    if (!asked || !open) return;
    setLearning(false);
    setRemoving(null);
    setThrough(null);
    setConnecting({ code: asked.code });
    onAsked?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, open]);

  if (!open) return null;
  if (connecting) {
    return <ConnectScreenSheet key={connecting.code ?? 'none'} code={connecting.code} connect={(code, name) => api.connectScreen(code, name)} onConnected={() => void load()} onClose={() => setConnecting(null)} />;
  }
  if (removing) {
    return (
      <RemoveScreenSheet
        name={removing.name}
        remove={() => api.removeScreen(removing.screenId)}
        onClose={() => setRemoving(null)}
        onDone={() => {
          setRemoving(null);
          void load();
        }}
      />
    );
  }
  if (through && view) {
    return (
      <ThroughSheet
        name={through.name}
        offered={view.offered ?? []}
        topics={through.topics ?? []}
        sound={through.sound !== false}
        save={(next) => api.setScreenThrough(through.screenId, next)}
        onClose={() => setThrough(null)}
        onDone={() => {
          setThroughSaved(through.name);
          setThrough(null);
          void load();
        }}
      />
    );
  }
  const full = view ? view.connected >= view.most : false;
  const fullNote = view ? t('screens.full', { most: view.most }) : '';
  if (learning && view) {
    return (
      <ScreenGuideSheet
        what={[t('agent.screens.what1'), t('agent.screens.what2')]}
        boardSaid={t('agent.screens.boardSaid')}
        boardMore={[t('agent.screens.customers')]}
        most={view.most}
        canConnect={!full}
        cannot={fullNote}
        onClose={() => setLearning(false)}
        onConnectNow={() => {
          setLearning(false);
          setConnecting({ code: null });
        }}
      />
    );
  }
  const here = view?.items.filter((s) => !s.removedAt) ?? [];
  const off = view?.items.filter((s) => s.removedAt) ?? [];
  return (
    <Sheet open onClose={onClose} title={t('screens.name')}>
      <p class="t-body">{t('agent.screens.lede')}</p>
      {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
      {view ? (
        <>
          {throughSaved ? <Note tone="ok" icon="check" title={t('screens.through.saved', { name: throughSaved })} /> : null}
          {full ? <Note tone="info" icon="info" title={fullNote} /> : null}
          {!full ? (
            <Button icon="tv" chevron={false} onClick={() => setConnecting({ code: null })}>
              {t('screens.connect')}
            </Button>
          ) : null}
          <Button variant="link" icon="help" onClick={() => setLearning(true)}>
            {t('screens.learnMore')}
          </Button>
          <h3 class="shopscreens__h">{t('agent.screens.connected', { count: view.connected, most: view.most })}</h3>
          {here.length ? (
            <div class="rows" role="list">
              {here.map((s) => (
                <div key={s.screenId} class="row row--static" role="listitem">
                  <span class="row__ic">
                    <Icon name="tv" size={24} />
                  </span>
                  <span class="row__body">
                    <span class="row__t">{s.name}</span>
                    <span class="row__s">{t('agent.screens.connectedLine', { when: whenOf(s.connectedAt) })}</span>
                    {s.on ? (
                      <span class="row__s">
                        <Icon name="check" size={16} /> {t('screens.onNow')}
                      </span>
                    ) : s.lastSeenAt ? (
                      <span class="row__s">{t('screens.seenLine', { when: whenOf(s.lastSeenAt) })}</span>
                    ) : null}
                  </span>
                  <span class="row__end linkcol">
                    {view.offered?.length ? (
                      <Button variant="link" icon="bell" full={false} aria-label={t('screens.through.aria', { name: s.name })} onClick={() => setThrough(s)}>
                        {t('notify.title')}
                      </Button>
                    ) : null}
                    <Button variant="link" icon="trash" full={false} aria-label={t('screens.removeAria', { name: s.name })} onClick={() => setRemoving(s)}>
                      {t('screens.remove')}
                    </Button>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p class="t-body">{t('screens.none')}</p>
          )}
          {off.length ? (
            <>
              <h3 class="shopscreens__h">{t('screens.history')}</h3>
              <ul class="shopscreens__off">
                {off.map((s) => (
                  <li key={s.screenId} class="hint">
                    {t('agent.screens.removedLine', { name: s.name, connected: whenOf(s.connectedAt), when: whenOf(s.removedAt ?? s.connectedAt) })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('agent.home.notNow')}
      </Button>
    </Sheet>
  );
}

/** One of the shop's people scanned a screen's code: connecting it is the owner's, said here in place of a sheet that would refuse. */
/**
 * The shop's screens, as the person signed in may have them: its owner the list and the connecting; one of its people (who got
 * here by scanning a screen's code) the word that the owner connects it, and the server is asked nothing in their name.
 */
export function ShopScreens({ staff, sbg, open, onClose, asked = null, onAsked }: { staff: boolean; sbg: SbgClient | null; open: boolean; onClose: () => void; asked?: ScreenAsk | null; onAsked?: () => void }) {
  if (staff) return <ScreensOwnerOnlySheet open={open} onClose={onClose} />;
  return sbg ? <ScreensSheet open={open} onClose={onClose} sbg={sbg} asked={asked} onAsked={onAsked} /> : null;
}

export function ScreensOwnerOnlySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('screens.connect')}>
      <Note tone="info" icon="info" title={t('agent.screens.ownerOnly')} />
      <Button chevron={false} onClick={onClose}>
        {t('screens.connect.close')}
      </Button>
    </Sheet>
  );
}
