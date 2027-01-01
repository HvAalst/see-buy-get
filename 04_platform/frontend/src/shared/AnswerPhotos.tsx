import { useRef, useState } from 'preact/hooks';
import { narrow, type SbgClient } from '../lib/sbg';
import { createMediaApi } from '../lib/sbg/personas/media';
import { useT } from './i18n';
import { downscaleImage } from './media';
import { AuthImage, Button, PhotoField, Sheet } from './ui';
import { uploadFailureSentence } from './ui/ErrorNote';
import type { Uploaded } from './upload';

/**
 * 2027-01-01 — PHOTOS WITH THE ANSWER TO A STOP (the owner: "Add the picture anyway"; StoppedCard.tsx). Three at most, each made smaller on the
 * phone and without the place it was taken (media.ts), sent as it is taken: the answer then names them. One taken wrong is taken again, or left
 * out. Nothing of them is kept on the phone: an answer left half written keeps its words, and its photos are taken again.
 */
export const ANSWER_PHOTOS_MOST = 3;

interface Taken {
  slot: number;
  ref: string;
}

export interface AnswerPhotos {
  refs: string[];
  /** One is on its way: an answer sent now would go without it. */
  sending: boolean;
  clear: () => void;
  taken: Taken[];
  /** The place for the next one: a number of its own, so that the picture a place shows never belongs to the one before. */
  next: number;
  put: (slot: number, ref: string) => void;
  leaveOut: (slot: number) => void;
  upload: (file: File) => Promise<Uploaded>;
}

export function useAnswerPhotos(sbg: SbgClient | null): AnswerPhotos {
  const t = useT();
  const [taken, setTaken] = useState<Taken[]>([]);
  const [next, setNext] = useState(0);
  const [onTheWay, setOnTheWay] = useState(0);
  const at = useRef(next);
  at.current = next;
  const put = (slot: number, ref: string) => {
    setTaken((was) => (was.some((x) => x.slot === slot) ? was.map((x) => (x.slot === slot ? { slot, ref } : x)) : [...was, { slot, ref }]));
    if (slot === at.current) setNext(slot + 1);
  };
  const upload = async (file: File): Promise<Uploaded> => {
    if (!sbg) return { failed: t('upload.failed') };
    setOnTheWay((n) => n + 1);
    try {
      const { dataUrl, thumbDataUrl } = await downscaleImage(file);
      const r = await createMediaApi(sbg).uploadMedia('stop_answer', dataUrl, thumbDataUrl);
      if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
      return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
    } catch (e) {
      return { failed: uploadFailureSentence(e, 'photo') };
    } finally {
      setOnTheWay((n) => n - 1);
    }
  };
  const clear = () => {
    setTaken([]);
    setNext((n) => n + 1);
  };
  return { refs: taken.map((x) => x.ref), sending: onTheWay > 0, clear, taken, next, put, leaveOut: (slot) => setTaken((was) => was.filter((x) => x.slot !== slot)), upload };
}

/** Where they are taken: each one taken, and a place for the next while there is room. */
export function AnswerPhotoFields({ photos, disabled }: { photos: AnswerPhotos; disabled?: boolean }) {
  const t = useT();
  const places = photos.taken.length < ANSWER_PHOTOS_MOST ? [...photos.taken, { slot: photos.next, ref: '' }] : photos.taken;
  return (
    <div class="field">
      {places.map((x) => (
        <div key={x.slot}>
          <PhotoField
            id={`stopped-photo-${x.slot}`}
            value={x.ref}
            label={t(photos.taken.length ? 'common.stopped.photoMore' : 'common.stopped.photo')}
            upload={photos.upload}
            earlier
            onCapture={(ref) => photos.put(x.slot, ref)}
            disabled={disabled}
          />
          {x.ref ? (
            <Button variant="link" icon="close" disabled={disabled} onClick={() => photos.leaveOut(x.slot)}>
              {t('common.stopped.photoOut')}
            </Button>
          ) : null}
        </div>
      ))}
      <p class="hint">{t('common.stopped.photoHint')}</p>
    </div>
  );
}

/** The ones that went with an answer, small, under its words; a tap shows one large. They open through the stop, for whoever was stopped. */
export function SentPhotos({ sbg, refs }: { sbg: SbgClient | null; refs: string[] | undefined }) {
  const t = useT();
  const [large, setLarge] = useState<number | null>(null);
  if (!sbg || !refs?.length) return null;
  const load = (variant: 'full' | 'thumb') => async (mediaId: string) => {
    const r = await sbg.request((c) => c.GET('/v1/sbg/stopped/mine/photos/{mediaId}', { params: { path: { mediaId }, query: { variant } }, parseAs: 'blob' } as never));
    return { data: (r.data as unknown as Blob | null) ?? null, error: r.error };
  };
  return (
    <div class="sentphotos">
      {refs.map((mediaId, i) => (
        <button key={mediaId} type="button" class="sentphotos__one" onClick={() => setLarge(i)}>
          <AuthImage mediaId={mediaId} load={load('thumb')} alt={t('common.stopped.photoShown', { n: i + 1 })} class="photos__thumb" />
        </button>
      ))}
      <Sheet open={large !== null} onClose={() => setLarge(null)} title={large === null ? '' : t('common.stopped.photoShown', { n: large + 1 })}>
        {large === null ? null : <AuthImage mediaId={refs[large]} load={load('full')} alt={t('common.stopped.photoShown', { n: large + 1 })} />}
        <Button variant="link" icon="close" onClick={() => setLarge(null)}>
          {t('common.close')}
        </Button>
      </Sheet>
    </div>
  );
}
