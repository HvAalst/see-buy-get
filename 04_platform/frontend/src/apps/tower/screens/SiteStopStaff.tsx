import { useRef, useState } from 'preact/hooks';
import { ctag } from '../../../shared/ui/ctag';
import { Icon, Listing } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { useT, readerLocale } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { SiteStaffStep, SiteStop } from '../network';
import type { TowerActions } from '../useTowerApp';

/**
 * 2026-12-09 — A SHOP OR A HUB STOPPED BY STAFF (the owner's S3: "build as recommended" — the same stop as a fleet's). On the
 * shop's row and the hub's card: the stop, when, why and which of us; the way to stop it or let it work again, each with why,
 * which the place is shown; and its staff history. Only NEW work is refused: what it holds goes on. Drivers and the public read
 * nothing of why. A hub's "down" is another thing, and stays beside it.
 *
 * `may`: the reader holds vetting, whose doors these are (staff-areas.table.ts); anybody else reads the stop line only.
 */
export function SiteStopStaff({ kind, id, name, stopped, may, actions, onDone }: { kind: 'shop' | 'hub'; id: string; name: string; stopped?: SiteStop; may: boolean; actions: TowerActions; onDone: () => void }) {
  const t = useT();
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  const [done, setDone] = useState<string | null>(null);
  if (!stopped && !may) return null;
  return (
    <div style="margin-top:6px">
      {stopped ? (
        <p class="chint">
          <span class={ctag('warn')}>{t('tower.siteStop.tag')}</span>{' '}
          {stopped.by
            ? t('tower.fleets.stop.stoppedBy', { when: when(stopped.at), name: stopped.by, reason: stopped.reason })
            : t('tower.fleets.stop.stoppedNoName', { when: when(stopped.at), reason: stopped.reason })}
        </p>
      ) : null}
      {done ? (
        <p class="chint" role="status">
          {done}
        </p>
      ) : null}
      {may ? (
        <>
          {/* Keyed by the stop, as a fleet's: an open History closes when a stop is made or lifted, and is read again when next
              opened, so it never says "nobody has stopped this place" under the stop just made. */}
          <SiteStaffHistory key={stopped?.at ?? 'none'} kind={kind} id={id} actions={actions} />
          {/* Keyed by what it does, and by the stop it lifts: words written to stop a place are never sent as why it may work
              again, and words about an old stop never lift a new one. The server is told which stop it lifts, and refuses another. */}
          <SiteStopAct
            key={stopped ? `again:${stopped.at}` : 'stop'}
            kind={kind}
            id={id}
            again={Boolean(stopped)}
            stoppedAt={stopped?.at}
            actions={actions}
            onDone={(again) => {
              setDone(again ? t('tower.siteStop.againDone', { name }) : t(kind === 'hub' ? 'tower.siteStop.hubDone' : 'tower.siteStop.done', { name }));
              onDone();
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function SiteStopAct({ kind, id, again, stoppedAt, actions, onDone }: { kind: 'shop' | 'hub'; id: string; again: boolean; stoppedAt?: string; actions: TowerActions; onDone: (again: boolean) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          disabled={busy}
          aria-expanded={open}
          onClick={() => {
            setRefusal(null);
            setOpen(!open);
          }}
        >
          {t(again ? 'tower.fleets.stop.againAsk' : kind === 'hub' ? 'tower.siteStop.hub.ask' : 'tower.siteStop.shop.ask')}
        </button>
      </span>
      {open ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(again ? 'tower.fleets.stop.againWhy' : kind === 'hub' ? 'tower.siteStop.hub.why' : 'tower.siteStop.shop.why')}</span>
            <textarea class="ctextarea" rows={2} maxLength={500} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t(again ? 'tower.siteStop.againNote' : kind === 'hub' ? 'tower.siteStop.hub.note' : 'tower.siteStop.shop.note')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          <span class="twr-clear__act">
            <button
              type="button"
              class={again ? 'cbtn cbtn--primary cbtn--sm' : 'cbtn cbtn--danger cbtn--sm'}
              disabled={busy || !why.trim()}
              onClick={async () => {
                const said = why.trim();
                setBusy(true);
                const r = again ? await actions.letSiteWorkAgain(kind, id, said, stoppedAt) : await actions.stopSite(kind, id, said);
                setBusy(false);
                setRefusal(r);
                if (r) return;
                setOpen(false);
                setWhy('');
                onDone(again);
              }}
            >
              {t(again ? 'tower.fleets.stop.againDo' : kind === 'hub' ? 'tower.siteStop.hub.do' : 'tower.siteStop.shop.do')}
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

/**
 * A SHOP'S OR A HUB'S STAFF HISTORY: every stop and every way back, when, by whom and why, newest first. Read for this place each
 * time History is opened, and held by this row alone; an answer to an older opening is dropped.
 */
function SiteStaffHistory({ kind, id, actions }: { kind: 'shop' | 'hub'; id: string; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<SiteStaffStep[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const asked = useRef(0);
  const read = async () => {
    const mine = ++asked.current;
    setAsking(true);
    setRefusal(null);
    setSteps(null);
    const r = await actions.siteStaffHistory(kind, id);
    if (mine !== asked.current) return;
    setAsking(false);
    if (!r) return;
    if (Array.isArray(r)) setSteps(r);
    else setRefusal(r);
  };
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  const what = (s: SiteStaffStep) => t(s.act === 'stopped' ? 'tower.fleets.historyStep.stopped' : 'tower.fleets.historyStep.workAgain');
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void read();
          }}
        >
          <Icon name="clock" size={14} />
          {t('tower.fleets.history')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.siteStop.historyNote')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          {steps === null ? (
            asking ? (
              <p class="cons__empty">{t('tower.queues.loading')}</p>
            ) : null
          ) : steps.length === 0 ? (
            <p class="cons__empty">{t('tower.siteStop.historyNone')}</p>
          ) : (
            <Listing rows={steps} words={(s) => [what(s), s.by, s.reason, when(s.at)]}>
              {(shown) => (
                <table class="ctbl ctbl--stack">
                  <thead>
                    <tr>
                      <th>{t('tower.badgePhotos.col.when')}</th>
                      <th>{t('tower.badgePhotos.col.what')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => (
                      <tr key={`${s.at}:${s.act}:${i}`}>
                        <td class="ctbl__sub">
                          <span class="ctbl__lbl">{t('tower.badgePhotos.col.when')}</span>
                          {when(s.at)}
                        </td>
                        <td>
                          <div class="ctbl__strong">{what(s)}</div>
                          {s.by ? <div class="ctbl__sub">{t('tower.badgePhotos.historyBy', { by: s.by })}</div> : null}
                          {s.reason ? <div class="ctbl__sub">{t('tower.badgePhotos.historyWhy', { reason: s.reason })}</div> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Listing>
          )}
        </>
      ) : null}
    </>
  );
}
