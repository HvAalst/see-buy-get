import { useEffect, useRef, useState } from 'preact/hooks';
import { narrow, type SbgClient, type SbgError } from '../../lib/sbg';
import { useT } from '../i18n';
import { paperForUpload } from '../media';
import { uploadHint } from '../upload';
import { Button } from '../ui/Button';
import { usePageCamera } from '../ui/usePageCamera';
import { DocumentButton } from '../ui/DocumentButton';
import { refusalSentence, uploadFailureSentence } from '../ui/ErrorNote';
import type { IconName } from '../ui/Icon';

export interface OwnPackingListView {
  at: string;
  pdf: boolean;
}

/** The file, as whoever reads the load's consignment note may open it. */
export const ownPackingListFile = (sbg: SbgClient, freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: freightId } }, parseAs: 'blob' }));

/**
 * 2026-12-24 — THE PACKING LIST THE SENDER ALREADY HAS (the owner: "companies put their packing list"), attached to the load as a PDF or
 * a photograph. It is opened from here by its sender, from the load by its driver and from "Coming in" by a business it goes to, and the
 * consignment note names it. With `change` it can be attached, replaced and taken off again: until the goods are taken over.
 */
export function OwnPackingList({ sbg, freightId, code, own, change, theirs, look = 'app' }: { sbg: SbgClient | null; freightId: string; code: string; own?: OwnPackingListView; change?: () => void; theirs?: boolean; look?: 'app' | 'console' }) {
  const t = useT();
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  // Shown at once as the server answered; the list read again afterwards says the same.
  const [kept, setKept] = useState<OwnPackingListView | undefined>(own);
  useEffect(() => setKept(own), [own?.at]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!sbg || (!kept && !change)) return null;
  const hint = look === 'console' ? 'chint' : 'hint';
  const link = (icon: IconName, words: string, onClick: () => void, danger?: boolean) =>
    look === 'console' ? (
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={onClick}>
        {words}
      </button>
    ) : (
      <Button variant="link" icon={icon} danger={danger} disabled={busy} onClick={onClick}>
        {words}
      </Button>
    );

  const attach = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ''; // the same file chosen again still counts as a choice
    if (file) await send(file);
  };
  const send = async (file: File) => {
    setBusy(true);
    setProblem(null);
    try {
      const dataUrl = await paperForUpload(file);
      const r = await sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: freightId } }, body: { dataUrl } }));
      if (r.error) throw r.error;
      setKept(narrow<{ ownPackingList: OwnPackingListView }>(r.data).ownPackingList);
      setAdding(false);
      change?.();
    } catch (e) {
      setProblem(uploadFailureSentence(e, 'document'));
    }
    setBusy(false);
  };
  // 2026-12-25 — on a phone, the page's own camera: the phone's camera app could make the phone throw this page away.
  const pageCamera = usePageCamera((file) => void send(file), { title: t('packages.own.photo') });
  const takeOff = async () => {
    setBusy(true);
    setProblem(null);
    const r = await sbg.request((c) => c.DELETE('/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: freightId } } }));
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error as SbgError));
    setKept(undefined);
    setAdding(false);
    change?.();
  };

  return (
    <>
      {kept ? <DocumentButton look={look} label={t(theirs ? 'packages.own.theirs' : 'packages.own.open')} title={t('packages.own.title', { code })} fetch={() => ownPackingListFile(sbg, freightId)} /> : null}
      {change && !adding ? link(kept ? 'edit' : 'plus', t(kept ? 'packages.own.replace' : 'packages.own.attach'), () => setAdding(true)) : null}
      {change && adding ? (
        <div class="pkgs__add">
          {pageCamera.view}
          <p class={hint}>{t('packages.own.hint')}</p>
          <input ref={files} type="file" hidden data-upload="document" accept="application/pdf,image/*" aria-label={t('packages.own.choose')} onChange={(e) => void attach(e.currentTarget)} />
          <input ref={camera} type="file" hidden data-upload="document" accept="image/*" capture="environment" aria-label={t('packages.own.photo')} onClick={pageCamera.tap} onChange={(e) => void attach(e.currentTarget)} />
          {look === 'console' ? null : (
            <Button variant="outline" icon="paper" chevron={false} busy={busy} onClick={() => files.current?.click()}>
              {busy ? t('packages.own.sending') : t('packages.own.choose')}
            </Button>
          )}
          <p class={hint}>{uploadHint('document')}</p>
          <div class={look === 'console' ? 'pkgs__acts' : 'linkcol'}>
            {look === 'console' ? link('paper', busy ? t('packages.own.sending') : t('packages.own.choose'), () => files.current?.click()) : null}
            {link('camera', t('packages.own.photo'), () => camera.current?.click())}
            {kept ? link('trash', t('packages.own.remove'), () => void takeOff(), true) : null}
            {link('close', t('common.cancel'), () => {
              setAdding(false);
              setProblem(null);
            })}
          </div>
        </div>
      ) : null}
      {problem ? (
        <p class={hint} role="alert">
          {problem}
        </p>
      ) : null}
    </>
  );
}
