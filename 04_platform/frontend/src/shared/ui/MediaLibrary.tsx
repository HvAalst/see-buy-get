import { AuthImage } from './AuthImage';
import { Button } from './Button';
import { Card } from './Card';
import { Listing } from './Listing';
import { Pill } from './Pill';
import type { MediaView } from '../media';
import { groupByBin, retentionLabel } from '../media-logic';
import { useT } from '../i18n';

export interface MediaLibraryProps {
  media: MediaView[];
  /** Authenticated byte loader (persona.mediaBlob) — a media endpoint needs the bearer. */
  load: (mediaId: string) => Promise<{ data: Blob | null; error: unknown }>;
  /** Remove an item early — only shown for deletable (asset) bins. Omit to make the library view-only. */
  onRemove?: (mediaId: string) => void;
  removingId?: string | null;
  emptyText?: string;
  /** Injectable clock for deterministic tests. */
  nowMs?: number;
}

/**
 * The media library (S27) — all a person's images in one place, grouped by retention BIN, each carrying a
 * plain-language chip ("Kept 42 more days", "Removing…", "Saved") so the retention is VISIBLE: the user
 * can see the network keeps proof for a while and then clears it, never that it hoards their photos.
 * Evidence bins are view-only; asset bins get a Remove action (when onRemove is wired).
 */
export function MediaLibrary({ media, load, onRemove, removingId, emptyText, nowMs }: MediaLibraryProps) {
  const t = useT();
  const kept = (it: MediaView) => { const r = retentionLabel(it, now); return { tone: r.tone, text: t(r.text, { n: r.days ?? 0 }) }; };
  const groups = groupByBin(media);
  const now = nowMs ?? Date.now();
  if (!groups.length) return <p class="hint">{emptyText ?? t('send.photos.none')}</p>;

  return (
    <div class="medlib">
      {groups.map((g) => (
        <Card key={g.bin} title={t(g.meta.title)}>
          <p class="hint">{t(g.meta.blurb)}</p>
          <Listing rows={g.items} words={(it) => [t(g.meta.title), kept(it).text]}>
            {(shown) => (
          <div class="medgrid" role="list">
            {shown.map((it) => {
              const r = kept(it);
              return (
                <figure key={it.mediaId} class="medcell" role="listitem">
                  <AuthImage mediaId={it.mediaId} load={load} alt={t('send.photos.alt', { kind: t(g.meta.title) })} class="medcell__img" />
                  <figcaption class="medcell__cap">
                    <Pill tone={r.tone}>{r.text}</Pill>
                    {g.meta.deletable && onRemove ? (
                      <Button
                        variant="link"
                        icon="trash"
                        full={false}
                        busy={removingId === it.mediaId}
                        disabled={Boolean(removingId)} /* single-flight: no concurrent removes while one is running */
                        onClick={() => onRemove(it.mediaId)}
                      >
                        {t('send.photos.remove')}
                      </Button>
                    ) : null}
                  </figcaption>
                </figure>
              );
            })}
          </div>
            )}
          </Listing>
        </Card>
      ))}
    </div>
  );
}
