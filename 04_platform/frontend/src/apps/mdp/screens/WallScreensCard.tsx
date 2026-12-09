import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { useLiveTick } from '../../../shared/useLiveTick';
import { Button, Card, ErrorNote, Icon, Note, QrBlock, refusalSentence, Sheet } from '../../../shared/ui';
import { PEOPLE_LIVE } from '../hubLive';
import { byWhom, wallLink, type WallPairCodeView, type WallScreensView, type WallScreenView } from '../wallScreen';
import { WallGuideSheet } from './WallGuide';

/** The most letters a wall screen's name has (the server's PairWallScreenDto). */
export const WALL_NAME_MOST = 40;

const whenOf = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/**
 * 2026-12-09 — ITS WALL SCREENS (weakness A2): the screens on the floor that show the wall board by themselves, nobody signed in on
 * them. Its owner or a supervisor pairs one with a one-time code shown here, as letters and as a square code; sees each by the name
 * typed when pairing, when and by whom; and takes one off, asked first — its board goes dark at once. Five at most (twenty at a sort centre: its level's, from the server), said when full.
 * Those taken off stay listed, with who took them off. Read again when another phone pairs or takes one off (the live view).
 */
export function WallScreensCard({ sbg }: { sbg: SbgClient | null }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<WallScreensView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [pairing, setPairing] = useState(false);
  const [removing, setRemoving] = useState<WallScreenView | null>(null);
  const [learning, setLearning] = useState(false);
  const told = useLiveTick(PEOPLE_LIVE);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.wallScreens();
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<WallScreensView>(r.data));
  }, [api]);

  useEffect(() => {
    void load();
  }, [load, told]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  const paired = view.items.filter((s) => !s.removedAt);
  const off = view.items.filter((s) => s.removedAt);
  const full = view.paired >= view.most;
  // 2026-12-09 — the most is the hub's level's (five; twenty at a sort centre). A level lowered below the screens it has keeps
  // them all, and says so: none more until fewer than its new most are left.
  const over = view.paired > view.most;
  const owner = t('mdp.wallScreens.byOwner');
  const overNote = t('mdp.wallScreens.over', { paired: view.paired, most: view.most });
  const fullNote = t('mdp.wallScreens.full', { most: view.most });

  return (
    <>
      <Card title={t('mdp.wallScreens.title')} aside={<b class="mono">{t('mdp.wallScreens.count', { paired: view.paired, most: view.most })}</b>}>
        {/* 2026-12-09 — the owner: in place of the text, "learn more" and the way to pair; the count, list and history as they were. */}
        {over ? (
          <Note tone="info" icon="info" title={overNote} />
        ) : full ? (
          <Note tone="info" icon="info" title={fullNote} />
        ) : null}
        <div class="btnrow">
          {!full ? (
            <Button variant="outline" full={false} chevron={false} onClick={() => setPairing(true)}>
              {t('mdp.wallScreens.pair')}
            </Button>
          ) : null}
          <Button variant="link" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.wallGuide.learnMore')}
          </Button>
        </div>
        {paired.length ? (
          <div class="rows" role="list">
            {paired.map((s) => (
              <div key={s.screenId} class="row row--static" role="listitem">
                <span class="row__ic">
                  <Icon name="grid" size={24} />
                </span>
                <span class="row__body">
                  <span class="row__t">{s.name}</span>
                  <span class="row__s">{t('mdp.wallScreens.pairedLine', { when: whenOf(s.pairedAt), by: byWhom(s.pairedBy, owner) })}</span>
                  {s.lastSeenAt ? <span class="row__s">{t('mdp.wallScreens.seenLine', { when: whenOf(s.lastSeenAt) })}</span> : null}
                </span>
                <span class="row__end">
                  <Button variant="link" full={false} aria-label={t('mdp.wallScreens.removeAria', { name: s.name })} onClick={() => setRemoving(s)}>
                    {t('mdp.wallScreens.remove')}
                  </Button>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p class="t-body">{t('mdp.wallScreens.none')}</p>
        )}
        {off.length ? (
          <>
            <h3 class="wallscreens__h">{t('mdp.wallScreens.history')}</h3>
            <ul class="wallscreens__off">
              {off.map((s) => (
                <li key={s.screenId} class="hint">
                  {t('mdp.wallScreens.removedLine', { name: s.name, paired: whenOf(s.pairedAt), pairedBy: byWhom(s.pairedBy, owner), when: whenOf(s.removedAt ?? s.pairedAt), by: byWhom(s.removedBy, owner) })}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Card>
      {learning ? (
        <WallGuideSheet
          most={view.most}
          canPair={!full && Boolean(api)}
          fullNote={over ? overNote : fullNote}
          onClose={() => setLearning(false)}
          onPairNow={() => {
            setLearning(false);
            setPairing(true);
          }}
        />
      ) : null}
      {pairing && api ? (
        <PairSheet
          ask={(name) => api.pairWallScreen(name)}
          onClose={() => {
            setPairing(false);
            void load();
          }}
        />
      ) : null}
      {removing && api ? (
        <RemoveSheet
          screen={removing}
          remove={() => api.removeWallScreen(removing.screenId)}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

type Api = ReturnType<typeof createMdpApi>;

/** A name typed, then the one-time code for it: as letters to type on the screen, and as a square code its link is in. */
function PairSheet({ ask, onClose }: { ask: (name: string) => ReturnType<Api['pairWallScreen']>; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [code, setCode] = useState<WallPairCodeView | null>(null);

  const send = async () => {
    setProblem(null);
    setBusy(true);
    const r = await ask(name.trim());
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    setCode(narrow<WallPairCodeView>(r.data));
  };

  if (code) {
    const until = new Date(code.expiresAt).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' });
    const link = typeof location === 'undefined' ? code.code : wallLink(location.origin, location.pathname, code.code);
    return (
      <Sheet open onClose={onClose} title={t('mdp.wallScreens.codeTitle', { name: code.name })}>
        <p class="wallscreens__code mono" aria-label={t('mdp.wallScreens.codeAria', { code: code.code.split('').join(' ') })}>
          {code.code}
        </p>
        <p class="hint">{t('mdp.wallScreens.codeUntil', { time: until })}</p>
        <ol class="wallscreens__steps">
          <li>{t('mdp.wallScreens.step1')}</li>
          <li>{t('mdp.wallScreens.step2')}</li>
          <li>{t('mdp.wallScreens.step3')}</li>
        </ol>
        <QrBlock value={link} label={t('mdp.wallScreens.qrAria', { name: code.name })} />
        <Button chevron={false} onClick={onClose}>
          {t('mdp.wallScreens.done')}
        </Button>
      </Sheet>
    );
  }

  return (
    <Sheet open onClose={onClose} title={t('mdp.wallScreens.pair')}>
      <div class="field">
        <label class="field__label" for="wall-screen-name">
          {t('mdp.wallScreens.nameLabel')}
        </label>
        <input id="wall-screen-name" class="input" maxLength={WALL_NAME_MOST} autoComplete="off" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <p class="hint">{t('mdp.wallScreens.nameHint')}</p>
      </div>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} disabled={name.trim().length < 2} onClick={() => void send()}>
        {t('mdp.wallScreens.getCode')}
      </Button>
      <Button variant="link" onClick={onClose}>
        {t('mdp.wall.openNo')}
      </Button>
    </Sheet>
  );
}

/** Taking a screen off, asked first: its board goes dark at once, and only a new code shows it again. */
function RemoveSheet({ screen, remove, onClose, onDone }: { screen: WallScreenView; remove: () => ReturnType<Api['removeWallScreen']>; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setProblem(null);
    setBusy(true);
    const r = await remove();
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onDone();
  };
  return (
    <Sheet open onClose={onClose} title={t('mdp.wallScreens.removeTitle', { name: screen.name })}>
      <p class="t-body">{t('mdp.wallScreens.removeBody')}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} onClick={() => void send()}>
        {t('mdp.wallScreens.removeYes')}
      </Button>
      <Button variant="link" onClick={onClose}>
        {t('mdp.wallScreens.removeNo')}
      </Button>
    </Sheet>
  );
}
