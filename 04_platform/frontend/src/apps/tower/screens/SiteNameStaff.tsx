import { useState } from 'preact/hooks';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { useT, readerLocale } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { TowerActions } from '../useTowerApp';

/**
 * 2026-12-09 — STAFF REFUSE A SHOP'S OR A HUB'S NAME (moderation, the platform's own act; the coordinator, settled by common
 * practice). For a name that is offensive or misleading: with why, by the reader's own sign-in — never a name typed for the
 * place (S2). It goes back to its previous name at once (a hub's counter with it), is told why in its bell, never who, and is
 * asked to choose another, which does not wait 30 days. Who and why: its staff history (SiteStopStaff's History).
 *
 * `may`: the reader holds vetting, whose doors these are (staff-areas.table.ts); nobody else sees the control. `refused`: the
 * last name refused, until the place takes another — said to staff who vet places.
 */
export function SiteNameStaff({ kind, id, refused, may, actions, onDone }: { kind: 'shop' | 'hub'; id: string; refused?: { name: string; reason: string; at: string }; may: boolean; actions: TowerActions; onDone: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (!may) return null;
  const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { dateStyle: 'medium' });
  return (
    <div style="margin-top:6px">
      {refused ? <p class="chint">{t('tower.siteName.refusedLine', { name: refused.name, day: day(refused.at), reason: refused.reason })}</p> : null}
      {done ? (
        <p class="chint" role="status">
          {done}
        </p>
      ) : null}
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
          {t('tower.siteName.ask')}
        </button>
      </span>
      {open ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.siteName.why')}</span>
            <textarea class="ctextarea" rows={2} maxLength={500} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t(kind === 'hub' ? 'tower.siteName.hubNote' : 'tower.siteName.shopNote')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--danger cbtn--sm"
              disabled={busy || !why.trim()}
              onClick={async () => {
                setBusy(true);
                const r = await actions.refuseSiteName(kind, id, why.trim());
                setBusy(false);
                if (!r) return;
                if ('error' in r) return setRefusal(r.error);
                setRefusal(null);
                setOpen(false);
                setWhy('');
                setDone(t('tower.siteName.done', { name: r.refused, previous: r.shownAs }));
                onDone();
              }}
            >
              {t('tower.siteName.do')}
            </button>
          </span>
        </>
      ) : null}
    </div>
  );
}
