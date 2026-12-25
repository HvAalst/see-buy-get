import { useEffect, useState } from 'preact/hooks';
import { AuthImage } from '../../../shared/ui';
import { useT, type Translate } from '../../../shared/i18n';
import { downscaleImage } from '../../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsolePick } from '../ConsolePick';
import { Queue } from '../Queue';
import { toCsv } from '../../../shared/csv';
import { triggerDownload } from '../../../shared/download';
import type { SbgError } from '../../../lib/sbg';

/**
 * 2026-12-02 — A PROFESSIONAL YARD, part 1 (the owner: "professionalise the yard"): stock by type, and a gate book.
 *
 * A depot's two questions all day are "what do you have" and "who took it". So a box carries its size and type, whose
 * it is and its state, and it comes and goes through a gate: every move dated, with the truck, the driver, who it came
 * from or went to, the state at the gate and a photograph. The book is only ever added to.
 *
 * Still not here, and not coming: a yard map, a slot allocation, a stacking plan. Where a box stands is the yard's own words.
 */
export type YardCondition = 'sound' | 'damaged' | 'repair';
export const YARD_CONDITIONS: YardCondition[] = ['sound', 'damaged', 'repair'];

export interface StockLine {
  typeCode?: string;
  typeLabel?: string;
  line?: string;
  sound: number;
  damaged: number;
  repair: number;
  unstated: number;
}

export interface GateMove {
  id: string;
  dir: 'in' | 'out';
  containerNo: string;
  at: string;
  /** Who of the yard made the move: absent where SeeBuyGet staff did, for anybody but staff (2026-12-08). */
  by?: string;
  byStaff?: boolean;
  typeCode?: string;
  typeLabel?: string;
  line?: string;
  condition: YardCondition;
  truckPlate?: string;
  driverName?: string;
  party?: string;
  note?: string;
  photoRefs: string[];
  arrivalId?: string;
}

export interface BoxType {
  code: string;
  label: string;
}

/**
 * 2026-12-08 — WHO DID IT AT A YARD, in the reader's language (the staff-names sweep, yards): the name where the reader is given
 * one (staff, or the yard reading its own people); "SeeBuyGet staff" where staff stood in for the yard and no name came; and
 * otherwise `fallback` — for another company, the yard itself, since the server hands it no person's name at all.
 */
export function yardWho(o: { by?: string; byStaff?: boolean }, t: Translate, fallback = ''): string {
  return o.by ? o.by : o.byStaff ? t('common.seeBuyGetStaff') : fallback;
}

export interface GateBody {
  containerNo: string;
  typeCode?: string;
  line?: string;
  position?: string;
  condition: YardCondition;
  truckPlate?: string;
  driverName?: string;
  party?: string;
  note?: string;
  photoIds?: string[];
  /** The accepted visit this move is made for: the server then ticks it off. */
  arrivalId?: string;
  by?: string;
}

type Failed = { error?: SbgError | null };

/** What a box is, as a person reads it: the code painted on it and how the standard's tables read that code. */
export function typeSaid(row: { typeCode?: string; typeLabel?: string }, unsaid: string): string {
  return row.typeCode ? `${row.typeCode}${row.typeLabel ? ` · ${row.typeLabel}` : ''}` : unsaid;
}

/** WHAT STANDS THERE, BY TYPE — counts by the state the yard says each is in, and never one total across states. */
export function YardStock({ stock }: { stock: StockLine[] }) {
  const t = useT();
  if (!stock.length) return null;
  return (
    <Queue
      data-yard-stock
      rows={stock}
      rowKey={(s) => `${s.typeCode ?? ''}|${s.line ?? ''}`}
      cols={[
        { head: t('tower.col.kind'), lead: true, cell: (s) => typeSaid(s, t('tower.depots.typeUnsaid')) },
        { head: t('tower.depots.f.line'), cell: (s) => s.line },
        {
          head: t('tower.col.howMany'),
          words: true,
          cell: (s) =>
            (['sound', 'damaged', 'repair', 'unstated'] as const)
              .filter((k) => s[k] > 0)
              .map((k) => t(`tower.depots.stock.${k}` as never, { n: s[k] }))
              .join(' · '),
        },
      ]}
    />
  );
}

/**
 * THE GATE FORM. In: what it is, whose it is, where it is put. Out: only the state at the gate and who takes it —
 * what the box is travels from its entry, so nobody types it twice.
 */
export function GateForm({
  dir,
  containerNo,
  types,
  who,
  preset,
  arrivalId,
  upload,
  save,
  onDone,
}: {
  dir: 'in' | 'out';
  /** Fixed for a box going out; typed for one coming in. */
  containerNo?: string;
  types: BoxType[];
  who?: string;
  /** What an announced visit already said: the truck, the driver, who is coming, the type. Shown filled in, and still the gate’s to correct. */
  preset?: { typeCode?: string; truckPlate?: string; driverName?: string; party?: string; note?: string };
  arrivalId?: string;
  upload: (dataUrl: string, thumbDataUrl?: string) => Promise<{ data?: unknown; error?: unknown }>;
  save: (body: GateBody) => Promise<Failed>;
  onDone: () => void;
}) {
  const t = useT();
  const [f, setF] = useState({
    containerNo: containerNo ?? '',
    typeCode: preset?.typeCode ?? '',
    line: '',
    position: '',
    truckPlate: preset?.truckPlate ?? '',
    driverName: preset?.driverName ?? '',
    party: preset?.party ?? '',
    note: preset?.note ?? '',
  });
  const [condition, setCondition] = useState<YardCondition | null>(null);
  const [shot, setShot] = useState<{ dataUrl: string; thumbDataUrl?: string } | null>(null);
  const [shotSaid, setShotSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  const readShot = async (file: File | null) => {
    setShotSaid(null);
    if (!file) return;
    try {
      setShot(await downscaleImage(file));
    } catch (e) {
      setShot(null);
      setShotSaid(uploadFailureSentence(e, 'photo'));
    }
  };

  const go = async () => {
    if (!condition || busy) return;
    setBusy(true);
    setError(null);
    let photoIds: string[] = [];
    if (shot) {
      const up = await upload(shot.dataUrl, shot.thumbDataUrl || undefined);
      const id = (up.data as { mediaId?: string } | null)?.mediaId;
      // A photograph that did not go stops the move and says why: a book that says "saved" without it is worse.
      if (!id) {
        setBusy(false);
        setError(uploadFailureSentence(up.error, 'photo'));
        return;
      }
      photoIds = [id];
    }
    const text = (v: string) => (v.trim() ? v.trim() : undefined);
    const r = await save({
      containerNo: f.containerNo.trim(),
      ...(dir === 'in' && f.typeCode ? { typeCode: f.typeCode } : {}),
      ...(dir === 'in' && text(f.line) ? { line: text(f.line) } : {}),
      ...(dir === 'in' && text(f.position) ? { position: text(f.position) } : {}),
      condition,
      ...(text(f.truckPlate) ? { truckPlate: text(f.truckPlate) } : {}),
      ...(text(f.driverName) ? { driverName: text(f.driverName) } : {}),
      ...(text(f.party) ? { party: text(f.party) } : {}),
      ...(text(f.note) ? { note: text(f.note) } : {}),
      ...(photoIds.length ? { photoIds } : {}),
      ...(arrivalId ? { arrivalId } : {}),
      ...(who ? { by: who } : {}),
    });
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      return;
    }
    onDone();
  };

  return (
    <div data-gate-form={dir}>
      {dir === 'in' ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.depots.f.containerNo')}</span>
            <input class="cinput" data-gate="containerNo" maxLength={13} value={f.containerNo} onInput={(e) => setF({ ...f, containerNo: (e.target as HTMLInputElement).value.toUpperCase() })} placeholder="MSCU1234566" />
          </label>
          {/* A sheet of the console's own rows: no popup the page does not own. */}
          <div data-gate="typeCode">
            <ConsolePick
              label={t('tower.depots.f.type')}
              value={f.typeCode}
              onChange={(typeCode) => setF({ ...f, typeCode })}
              options={[{ value: '', label: t('tower.depots.typeUnsaid') }, ...types.map((b) => ({ value: b.code, label: b.code, sub: b.label }))]}
            />
          </div>
          <label class="cfield">
            <span class="cfield__label">{t('tower.depots.f.line')}</span>
            <input class="cinput" data-gate="line" maxLength={60} value={f.line} onInput={set('line')} />
          </label>
          {/* THEIR words. We record a position; we never assign one. */}
          <label class="cfield">
            <span class="cfield__label">{t('tower.depots.f.position')}</span>
            <input class="cinput" data-gate="position" maxLength={60} value={f.position} onInput={set('position')} placeholder={t('tower.depots.f.positionPh')} />
          </label>
        </>
      ) : (
        <p class="cons__lede">{f.containerNo}</p>
      )}

      <p class="cfield__label" id={`gate-cond-${dir}`}>
        {t('tower.depots.f.condition')}
      </p>
      <div class="twr-panelend" role="group" aria-labelledby={`gate-cond-${dir}`}>
        {YARD_CONDITIONS.map((c) => (
          <button key={c} type="button" class={`cbtn ${condition === c ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={condition === c} data-condition={c} onClick={() => setCondition(c)}>
            {t(`tower.depots.cond.${c}` as never)}
          </button>
        ))}
      </div>

      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.truck')}</span>
        <input class="cinput" data-gate="truckPlate" maxLength={20} value={f.truckPlate} onInput={set('truckPlate')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.driver')}</span>
        <input class="cinput" data-gate="driverName" maxLength={80} value={f.driverName} onInput={set('driverName')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t(dir === 'in' ? 'tower.depots.f.partyIn' : 'tower.depots.f.partyOut')}</span>
        <input class="cinput" data-gate="party" maxLength={120} value={f.party} onInput={set('party')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.visitNote')}</span>
        <input class="cinput" data-gate="note" maxLength={300} value={f.note} onInput={set('note')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.gatePhoto')}</span>
        <input class="cinput" type="file" data-upload="photo" accept="image/*" onChange={(e) => void readShot((e.target as HTMLInputElement).files?.[0] ?? null)} />
        {shotSaid ? <span class="cerr">{shotSaid}</span> : null}
      </label>

      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" data-gate-save disabled={busy || !condition || f.containerNo.trim().length < 11} onClick={() => void go()}>
          {t(dir === 'in' ? 'tower.depots.gateInSave' : 'tower.depots.gateOutSave')}
        </button>
      </div>
    </div>
  );
}

/**
 * THE GATE BOOK — the latest moves, or one month of them, newest first. Read-only: a move is never edited, and a
 * mistake is put right by the move that undoes it.
 */
export function GateBook({
  latest,
  readMonth,
  photo,
}: {
  latest: GateMove[];
  readMonth: (month: string) => Promise<{ data?: unknown; error?: unknown }>;
  photo: (mediaId: string, variant: 'full' | 'thumb') => Promise<unknown>;
}) {
  const t = useT();
  const [month, setMonth] = useState('');
  const [months, setMonths] = useState<string[]>([]);
  const [asked, setAsked] = useState<GateMove[] | null>(null);
  const [big, setBig] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  // The months there are, learned once from this month's own read; the list on the register is the latest across months.
  useEffect(() => {
    let live = true;
    void readMonth('').then((r) => {
      const book = r.data as { months?: string[] } | null;
      if (live && book?.months) setMonths(book.months);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest.length]);

  const choose = async (m: string) => {
    setMonth(m);
    if (!m) {
      setAsked(null);
      return;
    }
    const r = await readMonth(m);
    setAsked(((r.data as { moves?: GateMove[] } | null)?.moves ?? []) as GateMove[]);
  };

  const moves = month ? (asked ?? []) : latest;
  // One month of the book as a file for a spreadsheet: the month chosen, or the newest there is. Read again, whole —
  // the list on the page is only the latest few.
  const fileMonth = month || months[0] || '';
  const download = async () => {
    if (!fileMonth || fetching) return;
    setFetching(true);
    const r = await readMonth(fileMonth);
    setFetching(false);
    const all = ((r.data as { moves?: GateMove[] } | null)?.moves ?? []) as GateMove[];
    triggerDownload(
      `gate-book-${fileMonth}.csv`,
      // The mark at the start tells a spreadsheet the letters are UTF-8, so an Amharic or Bulgarian name stays readable.
      '\uFEFF' +
        toCsv(
          [
            t('tower.depots.csv.when'),
            t('tower.depots.csv.dir'),
            t('tower.depots.f.containerNo'),
            t('tower.depots.f.type'),
            t('tower.depots.f.line'),
            t('tower.depots.f.condition'),
            t('tower.depots.f.truck'),
            t('tower.depots.f.driver'),
            t('tower.depots.csv.party'),
            t('tower.depots.csv.note'),
            t('tower.depots.csv.by'),
            t('tower.depots.csv.photos'),
          ],
          all.map((m) => [m.at, t(`tower.depots.gate.${m.dir}` as never), m.containerNo, typeSaid(m, ''), m.line, t(`tower.depots.cond.${m.condition}` as never), m.truckPlate, m.driverName, m.party, m.note, yardWho(m, t), m.photoRefs.length]),
        ),
    );
  };
  return (
    <div data-gate-book>
      {months.length > 1 ? (
        <div data-gate-month>
          <ConsolePick label={t('tower.depots.f.month')} value={month} onChange={(m) => void choose(m)} options={[{ value: '', label: t('tower.depots.gateLatest') }, ...months.map((m) => ({ value: m, label: m }))]} />
        </div>
      ) : null}
      {moves.length === 0 ? (
        <p class="chint">{t('tower.depots.gateBookNone')}</p>
      ) : (
        <Queue
          rows={moves}
          rowKey={(m) => m.id}
          rowProps={(m) => ({ 'data-gate-move': m.dir })}
          cols={[
            { head: t('tower.col.state'), cell: (m) => <span class={`ctag ${m.dir === 'in' ? 'ctag--quiet' : 'ctag--warn'}`}>{t(`tower.depots.gate.${m.dir}` as never)}</span> },
            { head: t('tower.depots.f.containerNo'), lead: true, cell: (m) => m.containerNo },
            {
              head: t('tower.col.details'),
              words: true,
              cell: (m) => (
                <>
                  {t('tower.depots.gateLine', { d: m.at.slice(0, 16).replace('T', ' '), by: yardWho(m, t) })} · {t(`tower.depots.cond.${m.condition}` as never)}
                </>
              ),
              sub: (m) =>
                [
                  typeSaid(m, ''),
                  m.line,
                  m.truckPlate ? t('tower.depots.gateTruck', { plate: m.truckPlate }) : '',
                  m.driverName,
                  m.party ? t(m.dir === 'in' ? 'tower.depots.gateFrom' : 'tower.depots.gateTo', { party: m.party }) : '',
                  m.note ? `“${m.note}”` : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
            },
            {
              head: t('tower.depots.csv.photos'),
              cell: (m) =>
                m.photoRefs.length ? (
                  <div class="cons__shots">
                    {m.photoRefs.map((ref) => (
                      <button key={`${ref}-${big === ref ? 'full' : 'thumb'}`} type="button" class={`cons__shot${big === ref ? ' cons__shot--big' : ''}`} onClick={() => setBig(big === ref ? null : ref)} title={t('tower.depots.gatePhotoOpen')}>
                        <AuthImage key={`${ref}-${big === ref ? 'full' : 'thumb'}`} mediaId={ref} alt={t('tower.depots.gatePhotoAlt')} load={(id) => photo(id, big === ref ? 'full' : 'thumb') as never} />
                      </button>
                    ))}
                  </div>
                ) : null,
            },
          ]}
        />
      )}
      {fileMonth ? (
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost" data-gate-download disabled={fetching} onClick={() => void download()}>
            {t('tower.depots.gateDownload', { month: fileMonth })}
          </button>
        </div>
      ) : null}
    </div>
  );
}
