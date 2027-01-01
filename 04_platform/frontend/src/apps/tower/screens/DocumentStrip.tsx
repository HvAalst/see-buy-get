import { useCallback, useState } from 'preact/hooks';
import { AuthImage, Icon } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { TowerActions, TowerState } from '../useTowerApp';
import { tabAtTheTap } from '../../../shared/openPage';

/** The console's signed-in API, as a door to a picture is asked through. */
type TowerApi = NonNullable<ReturnType<TowerActions['client']>>['api'];

/**
 * 2026-12-15 — the bytes of a picture through the door of the record it belongs to (staff-papers and staff-pictures controllers),
 * never the general media door: `open` names the door; offline, nothing. For a `load` prop, or a `CardPhoto`'s.
 */
export function throughDoor(actions: TowerActions, open: (api: TowerApi, mediaId: string, variant: 'full' | 'thumb') => Promise<{ data?: unknown; error?: unknown }>) {
  const client = actions.client();
  return (mediaId: string, variant: 'full' | 'thumb') => (client ? open(client.api, mediaId, variant) : Promise.resolve({ data: null, error: 'offline' }));
}

/**
 * THE DOCUMENTS THEMSELVES, shown where the decision is taken.
 *
 * Three screens in this console asked somebody to decide on evidence they could not see. The claims queue
 * said "2 photos" and showed none. The driver vetting queue had no screen at all, though the route and the
 * uploads had both been live for months. The papers screen invited an operator to type a new licence expiry
 * under a comment reading "recorded by staff who have seen the paper", while showing them no paper.
 *
 * In every case the refs were already on the row and the media route already allowed an operator through.
 * Nothing was missing except the asking — which is the thing worth remembering: a surface that never asks
 * for what it needs looks complete, because there is no error anywhere.
 *
 * A thumbnail opens the full image in a new tab, since a licence date or a broken pallet is not a thing to
 * judge at 112px. When there are NO refs, the empty message is a warning rather than a blank: the decision
 * is still takeable and it is a different decision, so the screen says which one is being taken.
 */
export function DocumentStrip({
  refs,
  state,
  actions,
  titleKey,
  emptyKey,
  goneKey,
  load,
  large,
}: {
  refs: string[];
  /** Only whether something is being done: a panel without the console's state passes its own. */
  state: Pick<TowerState, 'busyId'>;
  actions: TowerActions;
  titleKey: MessageKey;
  emptyKey: MessageKey;
  /** What to do where one of them cannot be opened, in place of "say so in your note": where nobody decides without it. */
  goneKey?: MessageKey;
  /**
   * 2026-12-14 — where the bytes come from, when not the general media door: a joining shop's papers come through the shop's own
   * door, which only staff who check papers in its country pass (`shopPaperBlob`). Since the same day every picture staff decide on
   * comes through its own record's door — a hub's, a driver's or rider's, a fleet's papers, an ID dispute's photos, a claim's
   * evidence — and an ID photo never opens for staff through the general one.
   */
  load?: (mediaId: string, variant: 'full' | 'thumb') => Promise<{ data?: unknown; error?: unknown }>;
  /** 2027-01-01 — one picture that is read right here, beside what it is held against: wide enough for a name on a card. A tap still opens it whole. */
  large?: boolean;
}) {
  const t = useT();
  const client = actions.client();
  // 2026-12-15 — and since then the general media door opens no picture to staff at all, so there is nothing to fall back on: a
  // strip given no door (one with nothing to show) asks for nothing, and a picture without its record's door shows as missing.
  const fetchBytes = (mediaId: string, variant: 'full' | 'thumb') => (load ? load(mediaId, variant) : Promise.resolve({ data: null, error: 'no door' }));
  /*
   * WHICH OF THEM ARE ACTUALLY THERE.
   *
   * The heading counted references, and a reference is a claim about a photograph rather than the
   * photograph — so a row could say "2 attached" and produce neither, which is the same defect as the
   * count that started this component, one layer deeper. An adjudicator reading "2 attached" and seeing
   * two grey squares cannot tell a slow connection from evidence that was never uploaded, and the
   * difference decides whether they wait or decide without it.
   *
   * So the strip now reports the gap, in words, and a missing photograph is itself information: somebody
   * cited evidence that cannot be produced.
   */
  const [missing, setMissing] = useState<string[]>([]);
  const noteMissing = useCallback((id: string) => setMissing((m) => (m.includes(id) ? m : [...m, id])), []);

  if (!refs.length) {
    return (
      <p class="cons__caveat">
        <Icon name="camera" size={16} />
        <span>{t(emptyKey)}</span>
      </p>
    );
  }

  return (
    <div class="twr-evidence">
      <div class="twr-evidence__head">{t(titleKey, { n: refs.length })}</div>
      {/* Said next to the count it contradicts, never instead of it: the record claims this many, and
          this many of them cannot be produced. Both facts matter to the decision. */}
      {missing.length ? (
        <p class="twr-evidence__gap">
          <Icon name="warning" size={16} />
          <span>{goneKey ? t(goneKey) : t('tower.claims.evidenceMissing', { n: missing.length, of: refs.length })}</span>
        </p>
      ) : null}
      <div class="twr-evidence__strip">
        {refs.map((mediaId, i) => {
          const gone = missing.includes(mediaId);
          return (
            <button
              key={mediaId}
              type="button"
              class={`twr-evidence__shot${large ? ' twr-evidence__shot--large' : ''}`}
              title={gone ? t('tower.claims.evidenceGoneTitle') : t('tower.claims.evidenceOpen')}
              // A tile with nothing behind it is not a control: pressing it used to do nothing at all,
              // silently, which reads as a broken console rather than as missing evidence.
              disabled={!client || gone || state.busyId != null}
              onClick={async () => {
                if (!client) return;
                const tab = tabAtTheTap();
                try {
                  const r = await fetchBytes(mediaId, 'full');
                  const blob = r.error ? null : (r.data as unknown as Blob | null);
                  // Opened, never downloaded: this is somebody's document, and the retention clock owns the copy.
                  if (blob) tab.show(blob);
                } finally {
                  tab.cancel();
                }
              }}
            >
              {/* No client, no loader: AuthImage fetches on mount, so rendering it before sign-in would
                  call through a null client rather than simply showing nothing. */}
              {client ? (
                <AuthImage
                  mediaId={mediaId}
                  load={(id) => fetchBytes(id, large ? 'full' : 'thumb') as Promise<{ data: Blob | null; error: unknown }>}
                  alt={t('tower.claims.evidenceAlt', { n: i + 1 })}
                  class="twr-evidence__img"
                  onFailed={noteMissing}
                />
              ) : null}
              {gone ? <span class="twr-evidence__goneline">{t('tower.claims.evidenceGone')}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
