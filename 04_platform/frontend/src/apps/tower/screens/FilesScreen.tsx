import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Icon, ServerListing, Sheet, useServerListing } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useLocale, useT } from '../../../shared/i18n';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';
import { ConsolePick } from '../ConsolePick';
import { momentWords } from '../connections';
import { Queue } from '../Queue';
import { stamp } from '../stamp';
import { fileSize, paperKindShort } from '../imports';
import { saveFile, showFile } from '../fileOut';
import { holds } from '../staffRoles';
import {
  FILE_KINDS,
  FILE_LANGUAGES,
  FOLDER_WORDS,
  KIND_WORDS,
  SUBFOLDER_NAME_MAX,
  changeLine,
  daysUntil,
  folderIsEmpty,
  foldersIn,
  languageWords,
  mayNest,
  outsideActs,
  outsideTags,
  shelfFiles,
  shelfName,
  shelfToOpen,
  shelfUse,
  shelvesInOrder,
  trailOf,
  type FileChangeView,
  type FileFolder,
  type FileRow,
  type ShelfView,
  type ShelvesView,
  type SubfolderView,
} from '../staffFiles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { FileAddSheet, type AddedFile } from './FileAddSheet';
import { FileSheet } from './FileSheet';

type Client = NonNullable<ReturnType<TowerActions['client']>>;
type Answer<T> = { data?: T; error?: SbgError | null };
type Showing = 'there' | 'waiting' | 'bin' | 'history';

/**
 * 2026-12-13 — FILES (the owner: "we have a folder structure in the console for staff per country and I can store these
 * files in the marketing folder. Can you propose a professional setup?"; then "All 3 as recommended").
 *
 * A shelf per country and one for every country; the same folders on each, so a colleague in another country knows where
 * to look; staff's own folders inside them. The shelf first shown is the country picked at the top of the console.
 * Three things are never a second screen away: what waits for a second member of staff, the bin, and the history.
 */
export function FilesScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const who = state.who?.name;
  const by = who ? { by: who } : {};
  const admin = state.who?.mode !== 'operator' || holds(state.who.roles, 'admin');
  const [view, setView] = useState<ShelvesView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [folder, setFolder] = useState<FileFolder>('marketing');
  const [sub, setSub] = useState('');
  const [show, setShow] = useState<Showing>('there');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** What the last act came to, where the list alone does not tell it: said once, until the reader goes elsewhere. */
  const [said, setSaid] = useState<string | null>(null);
  /** What was refused of several approved together, each with why. Kept apart from `error`, which a good read wipes. */
  const [notApproved, setNotApproved] = useState<string[]>([]);
  const [naming, setNaming] = useState<{ sub?: SubfolderView; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Counted up when something was written: the list on screen is read again. */
  const [turn, setTurn] = useState(0);

  const picked = state.picked ?? null;
  // Only the latest read is shown: an answer coming late, for what was asked before, is dropped.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!client) return;
    const mine = ++asked.current;
    const r = (await client.api.fileShelves()) as unknown as Answer<ShelvesView>;
    if (mine !== asked.current) return;
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    const shelves = r.data;
    setError(null);
    setView(shelves);
    setCode((before) => shelfToOpen(shelves.shelves, picked, before));
  }, [client, picked]);
  useEffect(() => {
    void load();
  }, [load]);

  const changed = () => {
    setTurn((n) => n + 1);
    void load();
  };

  const shelf = view?.shelves.find((s) => s.country === code) ?? null;
  // A folder the reader is not shown (administration's, to somebody without the role) is never the one open.
  const here: FileFolder = shelf && !shelf.folders.some((f) => f.folder === folder) ? (shelf.folders[0]?.folder ?? 'marketing') : folder;
  const trail = shelf ? trailOf(shelf, sub || undefined) : [];
  const where = [t(FOLDER_WORDS[here].name), ...trail.map((s) => s.name)].join(' › ');

  const go = (next: { code?: string; folder?: FileFolder; sub?: string; show?: Showing }) => {
    if (next.code !== undefined) setCode(next.code);
    if (next.folder !== undefined) setFolder(next.folder);
    setSub(next.sub ?? '');
    setShow(next.show ?? 'there');
    setError(null);
    setSaid(null);
    setNotApproved([]);
  };

  /** One write from the screen itself (a folder made, renamed or removed; a file put back): then everything read again. */
  const write = async (key: string, call: () => Promise<unknown>, then?: () => void) => {
    setBusy(key);
    const r = (await call()) as Answer<unknown>;
    setBusy(null);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    then?.();
    changed();
  };

  /** One file on its way to the shelf, and one request that a colleague approves it: the add sheet calls them file by file. */
  const addOne = async (country: string, file: AddedFile): Promise<{ fileId: string } | { why: string }> => {
    const r = (await client!.api.addStaffFile(country, { folder: here, ...(sub ? { subfolderId: sub } : {}), ...file, ...by })) as unknown as Answer<FileRow>;
    return r.error || !r.data ? { why: (r.error && refusalSentence(r.error)) || t('tower.files.unreadable') } : { fileId: r.data.fileId };
  };
  const askOne = async (country: string, fileId: string, shops: boolean): Promise<string | null> => {
    const r = (await client!.api.staffFileAct(country, fileId, 'outside/ask', { shops, ...by })) as unknown as Answer<FileRow>;
    return r.error ? refusalSentence(r.error) : null;
  };

  /**
   * 2026-12-27 — SEVERAL APPROVED AT ONCE, by the second member of staff. One after another, each its own approval on the
   * server and in the history; one that is refused is named with why, and does not keep the others from going.
   */
  const approve = async (files: FileRow[]) => {
    if (!client) return;
    setBusy('approve');
    setSaid(null);
    setNotApproved([]);
    const refused: string[] = [];
    for (const f of files) {
      const r = (await client.api.staffFileAct(f.country, f.fileId, 'outside/approve', { ...by })) as unknown as Answer<FileRow>;
      if (r.error) refused.push(`${f.title} (${languageWords(f.language, t)}): ${refusalSentence(r.error)}`);
    }
    setBusy(null);
    setNotApproved(refused);
    if (refused.length < files.length) setSaid(t('tower.files.approve.done', { n: files.length - refused.length }));
    changed();
  };

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.files.title')}</h1>
        <p class="cons__lede">{t('tower.files.lede')}</p>
      </header>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {view === null || !client ? (
        error ? null : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )
      ) : !shelf ? (
        <p class="cons__empty">{t('tower.files.none.there')}</p>
      ) : (
        <>
          <nav class="twr-sisters" aria-label={t('tower.files.shelves')}>
            {shelvesInOrder(view.shelves, locale, t).map((s) => (
              <button type="button" key={s.country} class={`twr-sister${s.country === shelf.country ? ' twr-sister--on' : ''}`} aria-pressed={s.country === shelf.country} onClick={() => go({ code: s.country })}>
                <span class="twr-sister__n">{shelfName(s.country, locale, t)}</span>
                <span class="twr-sister__m">{t('tower.files.count', { n: shelfFiles(s) })}</span>
              </button>
            ))}
          </nav>
          <ShelfUse shelf={shelf} />

          <nav class="twr-sisters" aria-label={t('tower.files.folders')}>
            {shelf.folders.map((f) => {
              const on = show === 'there' && f.folder === here;
              return (
                <button type="button" key={f.folder} class={`twr-sister${on ? ' twr-sister--on' : ''}`} aria-pressed={on} onClick={() => go({ folder: f.folder })}>
                  <span class="twr-sister__n">{t(FOLDER_WORDS[f.folder].name)}</span>
                  <span class="twr-sister__m">{f.adminOnly ? `${t('tower.files.count', { n: f.files })} · ${t('tower.files.adminOnly')}` : t('tower.files.count', { n: f.files })}</span>
                </button>
              );
            })}
          </nav>
          <div class="twr-panelend">
            {(['waiting', 'bin', 'history'] as const).map((s) => (
              <button type="button" key={s} class={`cbtn cbtn--ghost cbtn--sm${show === s ? ' cbtn--on' : ''}`} aria-pressed={show === s} onClick={() => go(show === s ? {} : { show: s })}>
                {s === 'waiting' ? t('tower.files.show.waiting', { n: shelf.waiting }) : s === 'bin' ? t('tower.files.show.bin', { n: shelf.inBin }) : t('tower.files.show.history')}
              </button>
            ))}
          </div>

          <section class="cons__panel">
            <div class="cons__panelhead">
              <span class="cons__panelt">{show === 'there' ? where : show === 'waiting' ? t('tower.files.show.waiting', { n: shelf.waiting }) : show === 'bin' ? t('tower.files.show.bin', { n: shelf.inBin }) : t('tower.files.show.history')}</span>
              {show === 'there' && shelf.mayWrite ? (
                <span class="twr-panelend">
                  {mayNest(shelf, sub || undefined) ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setNaming({ name: '' })}>
                      {t('tower.files.newFolder')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    class="cbtn cbtn--primary cbtn--sm"
                    disabled={busy !== null}
                    onClick={() => {
                      setSaid(null);
                      setAdding(true);
                    }}
                  >
                    {t('tower.files.add')}
                  </button>
                </span>
              ) : null}
            </div>
            {said ? (
              <p class="cnote" role="status">
                {said}
              </p>
            ) : null}
            {notApproved.length ? (
              <div role="alert">
                {notApproved.map((line) => (
                  <p class="cerr" key={line}>
                    {line}
                  </p>
                ))}
              </div>
            ) : null}
            {show === 'there' ? <p class="chint">{t(FOLDER_WORDS[here].holds)}</p> : null}
            {show === 'bin' ? <p class="chint">{t('tower.files.removeHint', { days: view.binDays })}</p> : null}

            {show === 'there' && trail.length ? (
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => go({ sub: trail[trail.length - 2]?.subfolderId ?? '' })}>
                  {t('tower.files.upTo', { name: trail.length > 1 ? trail[trail.length - 2].name : t(FOLDER_WORDS[here].name) })}
                </button>
              </div>
            ) : null}

            {show === 'there' && foldersIn(shelf, here, sub || undefined).length ? (
              <div class="cdocs">
                {foldersIn(shelf, here, sub || undefined).map((s) => (
                  <div class="cdoc" key={s.subfolderId}>
                    <span class="cdoc__tile" aria-hidden="true">
                      <Icon name="box" />
                    </span>
                    <span class="cdoc__body">
                      <span class="cdoc__name">{s.name}</span>
                      <span class="cdoc__meta">{t('tower.files.count', { n: s.files })}</span>
                    </span>
                    <span class="cdoc__acts">
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => go({ sub: s.subfolderId })}>
                        {t('tower.imports.paper.open')}
                      </button>
                      {shelf.mayWrite ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setNaming({ sub: s, name: s.name })}>
                          {t('tower.files.rename')}
                        </button>
                      ) : null}
                      {shelf.mayWrite && folderIsEmpty(shelf, s) ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void write(`unfolder:${s.subfolderId}`, () => client.api.removeFileFolder(shelf.country, s.subfolderId, who))}>
                          {t('tower.files.removeFolder')}
                        </button>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {show === 'history' ? (
              <ShelfHistory key={shelf.country} client={client} country={shelf.country} turn={turn} />
            ) : (
              <FileList
                key={`${shelf.country}|${here}|${sub}|${show}`}
                client={client}
                shelf={shelf}
                folder={here}
                sub={sub}
                show={show}
                turn={turn}
                busy={busy !== null}
                onOpen={setOpenId}
                onApprove={(files) => void approve(files)}
                onRestore={(file) => void write(`restore:${file.fileId}`, () => client.api.staffFileAct(file.country, file.fileId, 'restore', { ...by }))}
                onError={setError}
              />
            )}
          </section>

          {adding ? (
            <FileAddSheet
              where={`${shelfName(shelf.country, locale, t)} › ${where}`}
              folder={here}
              maxBytes={view.fileBytes}
              onAdd={(file) => addOne(shelf.country, file)}
              onAsk={(fileId, shops) => askOne(shelf.country, fileId, shops)}
              onChanged={changed}
              onDone={(n, asked) => {
                setAdding(false);
                setSaid(t(asked ? 'tower.files.add.doneAsked' : 'tower.files.add.done', { n }));
              }}
              onClose={() => setAdding(false)}
            />
          ) : null}
          {openId ? <FileSheet client={client} country={shelf.country} fileId={openId} shelf={shelf} view={view} by={by} admin={admin} onChanged={changed} onClose={() => setOpenId(null)} /> : null}
          {naming ? (
            <Sheet open onClose={() => setNaming(null)} title={naming.sub ? t('tower.files.folderRename.title', { name: naming.sub.name }) : t('tower.files.folderNew.title', { where })}>
              <label class="cfield">
                <span class="cfield__label">{t('tower.files.folderName')}</span>
                <input class="cinput" maxLength={SUBFOLDER_NAME_MAX} value={naming.name} onInput={(e) => setNaming({ ...naming, name: (e.target as HTMLInputElement).value })} />
              </label>
              {error ? (
                <p class="cerr" role="alert">
                  {error}
                </p>
              ) : null}
              <div class="twr-panelend">
                <button
                  type="button"
                  class="cbtn cbtn--primary"
                  disabled={busy !== null || naming.name.trim().length < 2 || naming.name.trim() === naming.sub?.name}
                  onClick={() => {
                    const name = naming.name.trim();
                    const renamed = naming.sub;
                    void write(
                      'folder',
                      () => (renamed ? client.api.renameFileFolder(shelf.country, renamed.subfolderId, { name, ...by }) : client.api.makeFileFolder(shelf.country, { folder: here, ...(sub ? { parentId: sub } : {}), name, ...by })),
                      () => setNaming(null),
                    );
                  }}
                >
                  {naming.sub ? t('common.save') : t('tower.files.makeFolder')}
                </button>
              </div>
            </Sheet>
          ) : null}
        </>
      )}
    </>
  );
}

/** How full the shelf is, in words and as a bar; said louder when it is nearly full, and who keeps it when the reader does not. */
function ShelfUse({ shelf }: { shelf: ShelfView }) {
  const t = useT();
  const use = shelfUse(shelf);
  return (
    <>
      <p class="chint">
        <span class="twr-share" aria-hidden="true">
          <span class="twr-share__fill" style={`width:${use.percent}%`} />
        </span>{' '}
        {t('tower.files.used', { used: fileSize(shelf.usedBytes), quota: fileSize(shelf.quotaBytes), percent: use.percent })}
      </p>
      {use.full || use.near ? (
        <p class="cnote" role="status">
          {t(use.full ? 'tower.files.full' : 'tower.files.nearFull')}
        </p>
      ) : null}
      {shelf.mayWrite ? null : <p class="chint">{t('tower.files.readOnly')}</p>}
    </>
  );
}

/** The files of one place, a page at a time, searched on the server; narrowed by language and by kind. */
function FileList({
  client,
  shelf,
  folder,
  sub,
  show,
  turn,
  busy,
  onOpen,
  onApprove,
  onRestore,
  onError,
}: {
  client: Client;
  shelf: ShelfView;
  folder: FileFolder;
  sub: string;
  show: Exclude<Showing, 'history'>;
  turn: number;
  busy: boolean;
  onOpen: (fileId: string) => void;
  onApprove: (files: FileRow[]) => void;
  onRestore: (file: FileRow) => void;
  onError: (message: string | null) => void;
}) {
  const t = useT();
  const [language, setLanguage] = useState('');
  const [kind, setKind] = useState('');
  const list = useServerListing<FileRow>(
    async (ask) => {
      const r = (await client.api.staffFiles({
        country: shelf.country,
        // In a folder: what is directly in it. What waits, and the bin, are of the whole shelf.
        ...(show === 'there' ? { folder, subfolderId: sub } : { show }),
        ...(language ? { language } : {}),
        ...(kind ? { kind } : {}),
        ...(ask.q ? { q: ask.q } : {}),
        limit: ask.limit,
        offset: ask.offset,
      })) as unknown as Answer<{ items: FileRow[]; total: number }>;
      return r.error || !r.data ? null : { items: r.data.items, total: r.data.total };
    },
    [turn, language, kind],
  );
  // Another language or kind is another list: from its first page.
  useEffect(() => {
    list.setOffset(0);
  }, [language, kind]);

  const bytes = (file: FileRow) => async (): Promise<Blob | null> => {
    const r = (await client.api.staffFileContent(file.country, file.fileId)) as unknown as Answer<Blob>;
    if (r.error || !r.data) {
      onError((r.error && refusalSentence(r.error)) || t('tower.files.unreadable'));
      return null;
    }
    onError(null);
    return r.data;
  };
  /** What waits, ticked to approve together. Only what is on this page and not the reader's own asking counts. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const mayApprove = (file: FileRow) => show === 'waiting' && outsideActs(file, shelf.mayWrite).approve;
  const tick = (ids: string[], on: boolean) =>
    setTicked((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const narrowed = Boolean(language || kind);
  const searching = Boolean(list.typed.trim());

  return (
    <>
      {show === 'there' && ((list.whole ?? 0) > 0 || narrowed) ? (
        <div class="twr-panelend">
          <ConsolePick bare small label={t('tower.files.f.language')} value={language} onChange={setLanguage} options={[{ value: '', label: t('tower.files.everyLanguage') }, ...FILE_LANGUAGES.map((l) => ({ value: l, label: languageWords(l, t) }))]} />
          <ConsolePick bare small label={t('tower.files.f.kind')} value={kind} onChange={setKind} options={[{ value: '', label: t('tower.files.everyKind') }, ...FILE_KINDS.map((k) => ({ value: k, label: t(KIND_WORDS[k]) }))]} />
        </div>
      ) : null}
      <ServerListing
        list={list}
        placeholder={t('tower.files.search')}
        loading={<p class="cons__empty">{t('tower.imports.loading')}</p>}
        empty={<p class="cons__empty">{t(narrowed ? 'common.noMatches' : show === 'waiting' ? 'tower.files.none.waiting' : show === 'bin' ? 'tower.files.none.bin' : 'tower.files.none.there')}</p>}
      >
        {(rows) => (
          <>
            <ApproveBar rows={rows.filter(mayApprove)} ticked={ticked} busy={busy} onTick={tick} onApprove={onApprove} />
            <div class="cdocs">
              {rows.map((file) => {
                const current = file.versions[0];
                // Where it is, said when the list is not of one place: a search, what waits, the bin.
                const place = show !== 'there' || searching ? `${[t(FOLDER_WORDS[file.folder].name), ...file.path].join(' › ')} · ` : '';
                return (
                  <div class="cdoc" key={file.fileId}>
                    {mayApprove(file) ? (
                      <input type="checkbox" class="cdoc__tick" aria-label={t('tower.files.approve.tick', { title: file.title, language: languageWords(file.language, t) })} disabled={busy} checked={ticked.has(file.fileId)} onChange={(e) => tick([file.fileId], (e.target as HTMLInputElement).checked)} />
                    ) : null}
                    <span class="cdoc__tile" aria-hidden="true">
                      {paperKindShort(file.contentType)}
                    </span>
                    <span class="cdoc__body">
                      <span class="cdoc__name">
                        {file.title}{' '}
                        {outsideTags(file, t).map((tag) => (
                          <span class={ctag(tag.tone)} key={tag.words}>
                            {tag.words}
                          </span>
                        ))}
                      </span>
                      <span class="cdoc__meta">
                        {file.removedAt
                          ? `${place}${t('tower.files.row.inBin', { who: file.removedBy ?? '', when: momentWords(file.removedAt), days: daysUntil(file.goesAt, Date.now()) })}`
                          : `${place}${t(KIND_WORDS[file.kind])} · ${languageWords(file.language, t)} · ${t('tower.files.version', { n: file.version })} · ${fileSize(file.bytes)}${current ? ` · ${current.by}, ${momentWords(current.at)}` : ''}`}
                      </span>
                      {show === 'waiting' && file.ask ? (
                        <span class="cdoc__meta">
                          {t('tower.files.outside.waiting', { n: file.ask.version, asked: file.ask.askedBy, when: momentWords(file.ask.askedAt) })}
                          {file.ask.shops ? ` ${t('tower.files.outside.waitingShops')}` : ''}
                          {file.ask.mine ? ` ${t('tower.files.outside.mine')}` : ''}
                        </span>
                      ) : null}
                    </span>
                    <span class="cdoc__acts">
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void showFile(bytes(file))}>
                        {t('tower.imports.paper.open')}
                      </button>
                      {file.removedAt ? (
                        shelf.mayWrite ? (
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onRestore(file)}>
                            {t('tower.files.restore')}
                          </button>
                        ) : null
                      ) : (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void saveFile(bytes(file), file.fileName)}>
                          {t('tower.imports.paper.save')}
                        </button>
                      )}
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onOpen(file.fileId)}>
                        {t('tower.files.details')}
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </ServerListing>
    </>
  );
}

/**
 * 2026-12-27 — WHAT WAITS, APPROVED TOGETHER: a tick per file, one for all of this page, and one button that says how many.
 * Drawn only where the reader may approve something; what they asked for themselves carries no tick.
 */
function ApproveBar({ rows, ticked, busy, onTick, onApprove }: { rows: FileRow[]; ticked: ReadonlySet<string>; busy: boolean; onTick: (ids: string[], on: boolean) => void; onApprove: (files: FileRow[]) => void }) {
  const t = useT();
  if (!rows.length) return null;
  const chosen = rows.filter((f) => ticked.has(f.fileId));
  return (
    <>
      <p class="chint">{t('tower.files.approve.hint')}</p>
      <div class="twr-panelend">
        <label class="checkline">
          <input type="checkbox" disabled={busy} checked={chosen.length === rows.length} onChange={(e) => onTick(rows.map((f) => f.fileId), (e.target as HTMLInputElement).checked)} />
          <span>{t('tower.files.approve.all', { n: rows.length })}</span>
        </label>
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !chosen.length} onClick={() => onApprove(chosen)}>
          {chosen.length ? t('tower.files.approve.ticked', { n: chosen.length }) : t('tower.files.outside.approve')}
        </button>
      </div>
    </>
  );
}

/** What was done on the shelf, newest first, a page at a time: who, when, to which file, and why where it was said. */
function ShelfHistory({ client, country, turn }: { client: Client; country: string; turn: number }) {
  const t = useT();
  const list = useServerListing<FileChangeView>(
    async (ask) => {
      const r = (await client.api.staffFileChanges(country, { ...(ask.q ? { q: ask.q } : {}), limit: ask.limit, offset: ask.offset })) as unknown as Answer<{ items: FileChangeView[]; total: number }>;
      return r.error || !r.data ? null : { items: r.data.items, total: r.data.total };
    },
    [turn],
  );
  return (
    <ServerListing list={list} loading={<p class="cons__empty">{t('tower.imports.loading')}</p>} empty={<p class="cons__empty">{t('tower.files.none.history')}</p>}>
      {(rows) => (
        <Queue
          rows={rows}
          rowKey={(c) => c.changeId}
          cols={[
            { head: t('tower.col.when'), num: true, cell: (c) => stamp(c.at) },
            { head: t('tower.col.byWhom'), cell: (c) => c.by },
            { head: t('tower.col.place'), cell: (c) => t(FOLDER_WORDS[c.folder]?.name ?? 'tower.files.folder.marketing') },
            { head: t('tower.col.paper'), lead: true, cell: (c) => c.title },
            { head: t('tower.col.what'), words: true, cell: (c) => changeLine(c, t) },
          ]}
        />
      )}
    </ServerListing>
  );
}
