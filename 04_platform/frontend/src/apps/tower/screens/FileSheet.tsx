import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useLocale, useT } from '../../../shared/i18n';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { resolveBaseUrl, type SbgError } from '../../../lib/sbg';
import { ConsolePick } from '../ConsolePick';
import { momentWords } from '../connections';
import { fileSize, paperKindShort } from '../imports';
import { saveFile, showFile } from '../fileOut';
import {
  ADMIN_FOLDERS,
  FILE_KINDS,
  FILE_LANGUAGES,
  FILE_NOTE_MAX,
  FILE_TITLE_MAX,
  FILE_WHY_MAX,
  FOLDER_WORDS,
  KIND_WORDS,
  changeLine,
  daysUntil,
  languageWords,
  linkAddress,
  linkWords,
  outsideActs,
  outsideTags,
  placesIn,
  shelfName,
  shopsMaySee,
  type FileDetail,
  type FileFolder,
  type FileKind,
  type FileLanguage,
  type FileLinkMade,
  type ShelfView,
  type ShelvesView,
} from '../staffFiles';
import type { TowerActions } from '../useTowerApp';
import { FilePick, NoPersonalTick, type PickedFile } from './FileAddSheet';

type Client = NonNullable<ReturnType<TowerActions['client']>>;
type Answer<T> = { data?: T; error?: SbgError | null };
/** An act that is said with why: asked for in the sheet before it is done. */
type WhyAct = 'outside/decline' | 'outside/stop' | 'delete-now';

/**
 * ONE FILE OF THE LIBRARY: what it is, where it stands outside, its versions, and what was done with it.
 *
 * OUTSIDE TAKES TWO. One member of staff asks, a second, different one approves; until then nothing leaves, and what was
 * approved before stays what outside gets. Stopping takes one, at once: going back to safe waits for nobody.
 * A LINK'S ADDRESS IS SHOWN ONCE, when it is made. The server keeps only its fingerprint, so it cannot be shown again.
 */
export function FileSheet({
  client,
  country,
  fileId,
  shelf,
  view,
  by,
  admin,
  onChanged,
  onClose,
}: {
  client: Client;
  country: string;
  fileId: string;
  shelf: ShelfView;
  view: ShelvesView;
  by: { by?: string };
  admin: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [detail, setDetail] = useState<FileDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [shops, setShops] = useState(false);
  const [asking, setAsking] = useState<{ act: WhyAct; why: string } | null>(null);
  const [made, setMade] = useState<FileLinkMade | null>(null);
  const [copied, setCopied] = useState(false);
  const [next, setNext] = useState<{ picked: PickedFile | null; why: string; noPersonalData: boolean }>({ picked: null, why: '', noPersonalData: false });
  const [edit, setEdit] = useState<{ title: string; kind: FileKind; language: FileLanguage; note: string; folder: FileFolder; place: string } | null>(null);

  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    const r = (await client.api.staffFile(country, fileId)) as unknown as Answer<FileDetail>;
    if (mine !== asked.current) return;
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.files.unreadable'));
    setDetail(r.data);
    const f = r.data.file;
    setEdit({ title: f.title, kind: f.kind, language: f.language, note: f.note ?? '', folder: f.folder, place: f.subfolderId ?? '' });
  }, [client, country, fileId]);
  useEffect(() => {
    void load();
  }, [load]);

  /** One write: said busy by its key, its refusal shown in the sheet, then the file and the list behind it read again. */
  const run = async (key: string, write: () => Promise<unknown>, then?: (data: unknown) => void): Promise<void> => {
    setBusy(key);
    const r = (await write()) as Answer<unknown>;
    setBusy(null);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setAsking(null);
    onChanged();
    if (then) return then(r.data);
    await load();
  };

  const bytes = (version?: number) => async (): Promise<Blob | null> => {
    const r = (await client.api.staffFileContent(country, fileId, version)) as unknown as Answer<Blob>;
    if (r.error || !r.data) {
      setError((r.error && refusalSentence(r.error)) || t('tower.files.unreadable'));
      return null;
    }
    return r.data;
  };

  const file = detail?.file;
  if (!file || !edit) {
    return (
      <Sheet open onClose={onClose} title={t('tower.files.details')}>
        {error ? (
          <p class="cerr" role="alert">
            {error}
          </p>
        ) : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )}
      </Sheet>
    );
  }

  const mayWrite = shelf.mayWrite;
  const acts = outsideActs(file, mayWrite);
  const current = file.versions[0];
  const where = [t(FOLDER_WORDS[file.folder].name), ...file.path].join(' › ');
  const editChanged = edit.title.trim() !== file.title || edit.kind !== file.kind || edit.language !== file.language || edit.note.trim() !== (file.note ?? '') || edit.folder !== file.folder || edit.place !== (file.subfolderId ?? '');
  const whyReady = (asking?.why.trim().length ?? 0) >= 3;

  /** The field an act with why is confirmed in: the words are kept in the history, and read by the one who asked. */
  const whyField = (act: WhyAct, confirm: string) =>
    asking?.act === act ? (
      <div class="twr-knobs">
        <label class="cfield">
          <span class="cfield__label">{t('tower.files.why')}</span>
          <input class="cinput" maxLength={FILE_WHY_MAX} value={asking.why} onInput={(e) => setAsking({ act, why: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="twr-panelend">
          <button
            type="button"
            class={`cbtn ${act === 'delete-now' ? 'cbtn--danger' : 'cbtn--primary'} cbtn--sm`}
            disabled={busy !== null || !whyReady}
            onClick={() => void run(act, () => client.api.staffFileAct(country, fileId, act, { why: asking.why.trim(), ...by }), act === 'delete-now' ? () => onClose() : undefined)}
          >
            {confirm}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setAsking(null)}>
            {t('common.cancel')}
          </button>
        </div>
      </div>
    ) : null;

  return (
    <Sheet open onClose={onClose} title={file.title}>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {file.removedAt ? (
        <p class="cnote" role="status">
          {t('tower.files.row.inBin', { who: file.removedBy ?? '', when: momentWords(file.removedAt), days: daysUntil(file.goesAt, Date.now()) })}
        </p>
      ) : null}
      <div class="twr-panelend">
        {outsideTags(file, t).map((tag) => (
          <span class={ctag(tag.tone)} key={tag.words}>
            {tag.words}
          </span>
        ))}
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => void showFile(bytes())}>
          {t('tower.imports.paper.open')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void saveFile(bytes(), file.fileName)}>
          {t('tower.imports.paper.save')}
        </button>
      </div>
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.fact.shelf')}</dt>
          <dd class="cons__factv">{shelfName(file.country, locale, t)}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.fact.folder')}</dt>
          <dd class="cons__factv">{where}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.f.kind')}</dt>
          <dd class="cons__factv">
            {t(KIND_WORDS[file.kind])} · {languageWords(file.language, t)}
          </dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.fact.version')}</dt>
          <dd class="cons__factv">
            {t('tower.files.version', { n: file.version })} · {paperKindShort(file.contentType)} · {fileSize(file.bytes)} · {current ? `${current.by}, ${momentWords(current.at)}` : ''}
          </dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.fact.added')}</dt>
          <dd class="cons__factv">
            {file.addedBy}, {momentWords(file.addedAt)}
          </dd>
        </div>
        {file.note ? (
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.files.fact.note')}</dt>
            <dd class="cons__factv">{file.note}</dd>
          </div>
        ) : null}
      </dl>

      <h3 class="cons__sub">{t('tower.files.outside.title')}</h3>
      {ADMIN_FOLDERS.includes(file.folder) ? (
        <p class="chint">{t('tower.files.outside.never')}</p>
      ) : (
        <>
          {file.shared ? (
            <p class="chint">
              {t('tower.files.outside.shared', { n: file.shared.version, asked: file.shared.askedBy, approved: file.shared.approvedBy, when: momentWords(file.shared.approvedAt) })}
              {file.shared.shops ? ` ${t('tower.files.outside.sharedShops')}` : ''}
              {file.shared.version < file.version ? ` ${t('tower.files.outside.older', { n: file.shared.version })}` : ''}
            </p>
          ) : file.ask ? null : (
            <p class="chint">{t('tower.files.outside.none')}</p>
          )}
          {file.ask ? (
            <p class="cnote" role="status">
              {t('tower.files.outside.waiting', { n: file.ask.version, asked: file.ask.askedBy, when: momentWords(file.ask.askedAt) })}
              {file.ask.shops ? ` ${t('tower.files.outside.waitingShops')}` : ''}
              {file.ask.mine ? ` ${t('tower.files.outside.mine')}` : ''}
            </p>
          ) : null}
          {acts.ask ? (
            <>
              {shopsMaySee(file.folder) ? (
                <label class="cfield cfield--check">
                  <input type="checkbox" checked={shops} onChange={(e) => setShops((e.target as HTMLInputElement).checked)} />
                  <span>{t('tower.files.outside.shopsTick')}</span>
                </label>
              ) : null}
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => void run('ask', () => client.api.staffFileAct(country, fileId, 'outside/ask', { shops: shops && shopsMaySee(file.folder), ...by }))}>
                  {t('tower.files.outside.ask')}
                </button>
              </div>
            </>
          ) : null}
          {acts.approve || acts.takeBack || acts.stop ? (
            <div class="twr-panelend">
              {acts.approve ? (
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => void run('approve', () => client.api.staffFileAct(country, fileId, 'outside/approve', { ...by }))}>
                  {t('tower.files.outside.approve')}
                </button>
              ) : null}
              {acts.decline || acts.takeBack ? (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setAsking({ act: 'outside/decline', why: '' })}>
                  {acts.takeBack ? t('tower.files.outside.takeBack') : t('tower.files.outside.decline')}
                </button>
              ) : null}
              {acts.stop ? (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setAsking({ act: 'outside/stop', why: '' })}>
                  {t('tower.files.outside.stop')}
                </button>
              ) : null}
            </div>
          ) : null}
          {whyField('outside/decline', t('tower.files.confirm'))}
          {asking?.act === 'outside/stop' ? <p class="chint">{t('tower.files.outside.stopHint')}</p> : null}
          {whyField('outside/stop', t('tower.files.outside.stop'))}

          {file.shared || detail.links.length ? (
            <>
              <h3 class="cons__sub">{t('tower.files.links.title')}</h3>
              <p class="chint">{t('tower.files.links.lede', { days: view.linkDays })}</p>
              {made ? (
                <div class="twr-knobs">
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.files.links.once')}</span>
                    <input class="cinput" readOnly value={linkAddress(made, resolveBaseUrl(), window.location.origin)} onFocus={(e) => (e.target as HTMLInputElement).select()} />
                  </label>
                  <div class="twr-panelend">
                    <button
                      type="button"
                      class="cbtn cbtn--primary cbtn--sm"
                      onClick={() => {
                        const address = linkAddress(made, resolveBaseUrl(), window.location.origin);
                        void Promise.resolve(navigator.clipboard?.writeText(address))
                          .then(() => setCopied(Boolean(navigator.clipboard)))
                          .catch(() => setCopied(false));
                      }}
                    >
                      {t('tower.files.links.copy')}
                    </button>
                    {copied ? (
                      <span class={ctag('ok')} role="status">
                        {t('tower.files.links.copied')}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {detail.links.length ? (
                <div class="cdocs">
                  {detail.links.map((l) => {
                    const said = linkWords(l.state);
                    return (
                      <div class="cdoc" key={l.linkId}>
                        <span class="cdoc__body">
                          <span class="cdoc__name">
                            <span class={ctag(said.tone)}>{t(said.words)}</span>
                          </span>
                          <span class="cdoc__meta">{t('tower.files.links.row', { who: l.madeBy, when: momentWords(l.madeAt), until: momentWords(l.expiresAt), n: l.opened })}</span>
                        </span>
                        <span class="cdoc__acts">
                          {l.state === 'ready' && mayWrite ? (
                            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void run(`stop:${l.linkId}`, () => client.api.stopStaffFileLink(country, fileId, l.linkId, { ...by }))}>
                              {t('tower.files.links.stop')}
                            </button>
                          ) : null}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p class="chint">{t('tower.files.links.none')}</p>
              )}
              {acts.link ? (
                <div class="twr-panelend">
                  <button
                    type="button"
                    class="cbtn cbtn--ghost cbtn--sm"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(
                        'link',
                        () => client.api.makeStaffFileLink(country, fileId, { ...by }),
                        (data) => {
                          setCopied(false);
                          setMade(data as FileLinkMade);
                          void load();
                        },
                      )
                    }
                  >
                    {t('tower.files.links.make')}
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      )}

      <h3 class="cons__sub">{t('tower.files.versions.title')}</h3>
      <div class="cdocs">
        {file.versions.map((v) => (
          <div class="cdoc" key={v.n}>
            <span class="cdoc__tile" aria-hidden="true">
              {paperKindShort(v.contentType)}
            </span>
            <span class="cdoc__body">
              <span class="cdoc__name">{t('tower.files.version', { n: v.n })}</span>
              <span class="cdoc__meta">
                {fileSize(v.bytes)} · {v.by}, {momentWords(v.at)}
                {v.why ? ` · ${v.why}` : ''}
              </span>
            </span>
            <span class="cdoc__acts">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void showFile(bytes(v.n))}>
                {t('tower.imports.paper.open')}
              </button>
            </span>
          </div>
        ))}
      </div>

      {mayWrite && !file.removedAt ? (
        <>
          <h3 class="cons__sub">{t('tower.files.replace.title')}</h3>
          <p class="chint">{t('tower.files.replace.hint')}</p>
          <FilePick label={t('tower.files.replace.file')} maxBytes={view.fileBytes} disabled={busy !== null} picked={next.picked} onPicked={(picked) => setNext((n) => ({ ...n, picked }))} />
          {next.picked ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.files.replace.why')}</span>
                <input class="cinput" maxLength={FILE_WHY_MAX} value={next.why} onInput={(e) => setNext({ ...next, why: (e.target as HTMLInputElement).value })} />
              </label>
              <NoPersonalTick checked={next.noPersonalData} onChange={(noPersonalData) => setNext({ ...next, noPersonalData })} />
              <div class="twr-panelend">
                <button
                  type="button"
                  class="cbtn cbtn--primary cbtn--sm"
                  disabled={busy !== null || next.why.trim().length < 3 || !next.noPersonalData}
                  onClick={() => {
                    const picked = next.picked;
                    if (!picked) return;
                    void run(
                      'replace',
                      () => client.api.replaceStaffFile(country, fileId, { dataUrl: picked.dataUrl, originalName: picked.name, why: next.why.trim(), noPersonalData: true, ...by }),
                      () => {
                        setNext({ picked: null, why: '', noPersonalData: false });
                        void load();
                      },
                    );
                  }}
                >
                  {t('tower.files.replace.cta')}
                </button>
              </div>
            </>
          ) : null}

          <h3 class="cons__sub">{t('tower.files.edit.title')}</h3>
          <label class="cfield">
            <span class="cfield__label">{t('tower.files.f.title')}</span>
            <input class="cinput" maxLength={FILE_TITLE_MAX} value={edit.title} onInput={(e) => setEdit({ ...edit, title: (e.target as HTMLInputElement).value })} />
          </label>
          <ConsolePick label={t('tower.files.f.kind')} value={edit.kind} onChange={(kind) => setEdit({ ...edit, kind: kind as FileKind })} options={FILE_KINDS.map((k) => ({ value: k, label: t(KIND_WORDS[k]) }))} />
          <ConsolePick label={t('tower.files.f.language')} value={edit.language} onChange={(language) => setEdit({ ...edit, language: language as FileLanguage })} options={FILE_LANGUAGES.map((l) => ({ value: l, label: languageWords(l, t) }))} />
          <label class="cfield">
            <span class="cfield__label">{t('tower.files.f.note')}</span>
            <textarea class="ctextarea" rows={2} maxLength={FILE_NOTE_MAX} value={edit.note} onInput={(e) => setEdit({ ...edit, note: (e.target as HTMLTextAreaElement).value })} />
          </label>
          <ConsolePick
            label={t('tower.files.fact.folder')}
            value={edit.folder}
            onChange={(folder) => setEdit({ ...edit, folder: folder as FileFolder, place: '' })}
            options={shelf.folders.map((f) => ({ value: f.folder, label: t(FOLDER_WORDS[f.folder].name), ...(f.adminOnly ? { sub: t('tower.files.adminOnly') } : {}) }))}
          />
          {placesIn(shelf, edit.folder, '').length > 1 ? (
            <ConsolePick label={t('tower.files.edit.place')} value={edit.place} onChange={(place) => setEdit({ ...edit, place })} options={placesIn(shelf, edit.folder, t('tower.files.edit.itself'))} />
          ) : null}
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy !== null || !editChanged || edit.title.trim().length < 3}
              onClick={() =>
                void run('edit', () =>
                  client.api.editStaffFile(country, fileId, {
                    ...(edit.title.trim() !== file.title ? { title: edit.title.trim() } : {}),
                    ...(edit.kind !== file.kind ? { kind: edit.kind } : {}),
                    ...(edit.language !== file.language ? { language: edit.language } : {}),
                    ...(edit.note.trim() !== (file.note ?? '') ? { note: edit.note.trim() } : {}),
                    ...(edit.folder !== file.folder || edit.place !== (file.subfolderId ?? '') ? { folder: edit.folder, subfolderId: edit.place } : {}),
                    ...by,
                  }),
                )
              }
            >
              {t('common.save')}
            </button>
          </div>
        </>
      ) : null}

      <h3 class="cons__sub">{t('tower.files.show.history')}</h3>
      <ul class="twr-checklist">
        {detail.changes.map((c) => (
          <li key={c.changeId}>
            {momentWords(c.at)} · {c.by} · {changeLine(c, t)}
          </li>
        ))}
      </ul>

      {mayWrite ? (
        <>
          <div class="twr-panelend">
            {file.removedAt ? (
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => void run('restore', () => client.api.staffFileAct(country, fileId, 'restore', { ...by }))}>
                {t('tower.files.restore')}
              </button>
            ) : (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void run('remove', () => client.api.staffFileAct(country, fileId, 'remove', { ...by }))}>
                {t('tower.files.remove')}
              </button>
            )}
            {admin ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setAsking({ act: 'delete-now', why: '' })}>
                {t('tower.files.deleteNow')}
              </button>
            ) : null}
          </div>
          {file.removedAt ? null : <p class="chint">{t('tower.files.removeHint', { days: view.binDays })}</p>}
          {asking?.act === 'delete-now' ? <p class="chint">{t('tower.files.deleteNowHint')}</p> : null}
          {whyField('delete-now', t('tower.files.deleteNow'))}
        </>
      ) : null}
    </Sheet>
  );
}
