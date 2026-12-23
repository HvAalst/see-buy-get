import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createConversationsApi, narrow, type ConversationsApi, type SbgClient, type SbgError } from '../lib/sbg';
import { ConversationSheet } from './conversation/Conversations';
import type { ChatThread } from './conversation/logic';
import { readerLocale, useT, type MessageKey } from './i18n';
import { AuthImage, Button, Note, Sheet, refusalSentence } from './ui';

/**
 * 2026-12-23 — A LOAD AND ITS DRIVER, FOR WHOEVER SENT IT (the owner: "In the consignment note it states the sender picture proof, but in
 * the send app I can't see the actual image"; "the sender can't send a message to the driver … How does this work common practice?").
 *
 * Three things a sender looks for once a driver has the load, the same in the Send, Shop, Store and Business apps: whether it is later than
 * it should be and what the driver said of it, the photographs its note names, and a message to the driver. The server says what there is
 * (backend load-photos.ts, load-overdue.ts, conversation.types.ts); nothing shows where there is nothing. `look` draws it as the phone apps
 * or as the console.
 */
export interface LoadPhotoView {
  mediaId: string;
  of: 'inspected' | 'loaded' | 'delivered' | 'found';
  at: string;
}

export interface LoadLateView {
  expectedAt: string;
  late: boolean;
  asked?: boolean;
  said?: { when: 'hour' | 'today' | 'tomorrow'; at: string };
}

/** The part of a load's row this reads. Every app's own load type has it. */
export interface LoadToContact {
  freightId: string;
  code: string;
  photos?: LoadPhotoView[];
  canMessage?: boolean;
  late?: LoadLateView;
}

const PHOTO_WORD: Record<LoadPhotoView['of'], MessageKey> = {
  inspected: 'common.load.photo.inspected',
  loaded: 'common.load.photo.loaded',
  delivered: 'common.load.photo.delivered',
  found: 'common.load.photo.found',
};
const SAID_WORD: Record<NonNullable<LoadLateView['said']>['when'], MessageKey> = {
  hour: 'common.load.late.hour',
  today: 'common.load.late.today',
  tomorrow: 'common.load.late.tomorrow',
};

/** "22 Dec, 14:05" — or the time alone, for today. */
export function loadMoment(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toDateString() === now.toDateString()
    ? at.toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' })
    : at.toLocaleString(readerLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function LoadContact({ load, sbg, look = 'app' }: { load: LoadToContact; sbg: SbgClient | null; look?: 'app' | 'console' }) {
  return (
    <>
      <LateLine late={load.late} look={look} />
      <LoadPhotos load={load} sbg={sbg} look={look} />
      {load.canMessage ? <MessageAboutLoad sbg={sbg} freightId={load.freightId} to="driver" look={look} /> : null}
    </>
  );
}

/** Later than it should be, and what its driver said: in words, with a sign, never a tint alone. */
export function LateLine({ late, look = 'app' }: { late?: LoadLateView; look?: 'app' | 'console' }) {
  const t = useT();
  if (!late) return null;
  const said = late.said ? t(SAID_WORD[late.said.when], { at: loadMoment(late.said.at) }) : late.asked ? t('common.load.late.asked') : '';
  const title = t(late.late ? 'common.load.late.late' : 'common.load.late.expected', { when: loadMoment(late.expectedAt) });
  if (look === 'console')
    return (
      <p class="cnote" role="status">
        <b>{title}</b>
        {said ? ` · ${said}` : ''}
      </p>
    );
  return <Note tone={late.late ? 'warn' : 'info'} icon="clock" title={title} detail={said || undefined} />;
}

/** The photographs of the load, each with what it shows and when; tapped, it opens large. */
function LoadPhotos({ load, sbg, look }: { load: LoadToContact; sbg: SbgClient | null; look: 'app' | 'console' }) {
  const t = useT();
  const [large, setLarge] = useState<LoadPhotoView | null>(null);
  // The one last opened stays drawn while its sheet slides away.
  const last = useRef<LoadPhotoView | null>(null);
  if (large) last.current = large;
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  if (!load.photos?.length || !sbg) return null;
  const bytes = (variant?: 'thumb') => (mediaId: string) =>
    sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/photos/{mediaId}', { params: { path: { id: load.freightId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)) as Promise<{ data: Blob | null; error: unknown }>;
  const missing = (mediaId: string) => setGone((was) => (was.has(mediaId) ? was : new Set([...was, mediaId])));
  const what = (p: LoadPhotoView) => t(PHOTO_WORD[p.of]);
  const shown = large ?? last.current;
  return (
    <div class="loadpics">
      <p class={look === 'console' ? 'cfield__label' : 'field__label'}>{t('common.load.photos')}</p>
      <ul class="loadpics__grid">
        {load.photos.map((p) => (
          <li key={p.mediaId}>
            <button type="button" class="loadpics__one" disabled={gone.has(p.mediaId)} aria-label={t('common.load.photo.open', { what: what(p), when: loadMoment(p.at) })} onClick={() => setLarge(p)}>
              <AuthImage mediaId={p.mediaId} load={bytes('thumb')} alt="" class="loadpics__img" onFailed={missing} />
              <span class="loadpics__what">{what(p)}</span>
              <span class="loadpics__when">{loadMoment(p.at)}</span>
            </button>
          </li>
        ))}
      </ul>
      {gone.size ? <p class={look === 'console' ? 'chint' : 'hint'}>{t('common.load.photo.gone')}</p> : null}
      <Sheet open={large !== null} onClose={() => setLarge(null)} title={shown ? `${load.code} · ${what(shown)}` : load.code}>
        {shown ? (
          <>
            <AuthImage mediaId={shown.mediaId} load={bytes()} alt={what(shown)} class="loadpics__large" />
            <p class="hint">{loadMoment(shown.at)}</p>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

/**
 * A MESSAGE ABOUT A LOAD, to the other of its two: the sender to the driver who has it, the driver to whoever sent it. The one chat about
 * that load, whoever begins it; no number is shown to either. What stands in the way is said in the server's words.
 */
export function MessageAboutLoad({ sbg, chats, freightId, to, look = 'app' }: { sbg?: SbgClient | null; chats?: ConversationsApi | null; freightId: string; to: 'driver' | 'sender'; look?: 'app' | 'console' }) {
  const t = useT();
  const api = useMemo(() => chats ?? (sbg ? createConversationsApi(sbg) : null), [chats, sbg]);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [begun, setBegun] = useState(false); // the sheet is drawn from the first tap on: a list of loads draws none of them before
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => () => void (here.current = false), []);
  if (!api) return null;
  const open = async () => {
    setBusy(true);
    setProblem(null);
    const r = await api.open(freightId);
    if (!here.current) return;
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error as SbgError));
    setBegun(true);
    setThread(narrow<ChatThread>(r.data));
  };
  const label = t(to === 'driver' ? 'common.load.message.driver' : 'common.load.message.sender');
  return (
    <>
      {look === 'console' ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm loadmsg" disabled={busy} onClick={() => void open()}>
          {label}
        </button>
      ) : (
        <Button variant="link" icon="chat" full={false} busy={busy} onClick={() => void open()}>
          {label}
        </Button>
      )}
      {problem ? (
        <p class={look === 'console' ? 'chint' : 'hint'} role="alert">
          {problem}
        </p>
      ) : null}
      {begun ? <ConversationSheet api={api} thread={thread} onClose={() => setThread(null)} /> : null}
    </>
  );
}
