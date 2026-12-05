import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { readerLocale, useT } from '../i18n';
import { Icon } from './Icon';

/** The badge photo every counter shows now (the server's BadgePhotoShownView). */
export interface BadgePhotoNow {
  /** Small, as a data URL: absent when counters show no photo. */
  photo?: string;
  /** When SeeBuyGet compared it with the driver's ID: absent for a photo that came with the papers. */
  checkedAt?: string;
}

/** How a sheet asks: the answer, or null when it could not be read (no signal, the server out of reach). */
export type BadgePhotoRead = () => Promise<BadgePhotoNow | null>;

/**
 * 2026-12-05 — THE BADGE PHOTO COUNTERS SEE NOW, for the driver themselves and the office of their fleet (the owner:
 * "Improve as recommended"): a driver told that their office's new photo of them was accepted sees it is them, and an office
 * deciding whether to send a new one sees the one shown. In the look of the counter's own card (BadgeHolder), read when it is
 * shown and whenever `version` changes (a new photo accepted), never kept on the phone. Only a picture carried in the
 * answer itself is drawn; `whenPhoto` only under one.
 */
export function BadgePhotoShown({ read, name, version, whenPhoto }: { read: BadgePhotoRead; name: string; version?: string; whenPhoto?: ComponentChildren }) {
  const t = useT();
  const [now, setNow] = useState<BadgePhotoNow | null | undefined>(undefined);
  const reader = useRef(read);
  reader.current = read;

  useEffect(() => {
    let current = true;
    setNow(undefined);
    void reader
      .current()
      .catch(() => null)
      .then((r) => {
        if (current) setNow(r);
      });
    return () => {
      current = false;
    };
  }, [version]);

  if (now === undefined) {
    return (
      <p class="hint" role="status">
        {t('common.badgePhoto.reading')}
      </p>
    );
  }
  if (now === null) return <p class="hint">{t('common.badgePhoto.unread')}</p>;
  const photo = now.photo?.startsWith('data:image/') ? now.photo : undefined;
  return (
    <>
      <div class="badgeholder">
        <span class="badgeholder__face">{photo ? <img src={photo} alt={t('common.badgePhoto.alt', { name })} /> : <Icon name="person" size={40} />}</span>
        <span class="badgeholder__body">
          <span class="badgeholder__name">{t('common.badgePhoto.shownTitle')}</span>
          <span class="badgeholder__s">
            {!photo
              ? t('common.badgePhoto.none')
              : now.checkedAt
                ? t('common.badgePhoto.checked', { day: new Date(now.checkedAt).toLocaleDateString(readerLocale()) })
                : t('common.badgePhoto.fromPapers')}
          </span>
        </span>
      </div>
      {photo ? whenPhoto : null}
    </>
  );
}
