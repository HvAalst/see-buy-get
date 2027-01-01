import { useEffect, useState } from 'preact/hooks';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Markdown } from '../../../shared/documents/markdown';
import { sitePage } from '../../../shared/frontDoor';
import { narrow, type SbgError } from '../../../lib/sbg';
import { useT, type MessageKey } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { BeforeItHappens } from '../GuidedSteps';
import { readinessLine } from '../company';
import { LINE_ORDER, companyLines, companyReady, type CompanyLine, type LineBy } from '../countrySteps';
import { partOfItem, type RecordPart } from '../folds';
import { Administrators } from './CompanyPeopleScreen';
import { CompanyRecordScreen } from './CompanyRecordScreen';
import { OnFoot, type CountryCtx } from './countryStepCtx';

/** The parts of a company's record, in the order they stand in. */
const PART_ORDER: readonly RecordPart[] = ['legal', 'addresses', 'representatives', 'beneficialOwners', 'taxRegistrations', 'bankAccounts', 'licences', 'insurance', 'obligations', 'documents'];

const BY_WORDS: Record<LineBy, MessageKey> = {
  us: 'tower.oc.co.by.us',
  check: 'tower.oc.co.by.check',
  terms: 'tower.oc.co.by.terms',
  admin: 'tower.oc.co.by.admin',
  rules: 'tower.oc.co.by.rules',
  build: 'tower.oc.co.by.build',
};

/**
 * THE COMPANY THERE (OpenCountrySteps.tsx): made as a draft, its details and papers, the second look at each paper, its terms of use, and the
 * few lines only its own administrator can write. Four people's work, on four pages: here each line says whose it is, and the part it is done
 * in stands under it. It is switched on by the approval of a later step, never here.
 */
export function CompanyStep(p: CountryCtx) {
  const { f, way, country, busy, goTo, state, actions, onCompany } = p;
  const t = useT();
  const view = f.company;
  const entityId = view?.entity.entityId;
  // Its people are read with the company that is open in the console: this one, from here.
  useEffect(() => {
    if (entityId && state.entityId !== entityId) void actions.chooseEntity(entityId);
  }, [entityId]);
  const today = new Date().toISOString().slice(0, 10);
  const lines = !view || companyReady(view) ? [] : companyLines(view, f.me, f.named);
  const partOf = (l: CompanyLine): RecordPart | null => (view && (l.by === 'us' || l.by === 'check') ? partOfItem(l.item.key, view.record, today) : null);
  // The part of the record that is next opens by itself, and the one after it once that is done; what was opened stays open. A paper that waits
  // for the reader's second look comes first.
  const [opened, setOpened] = useState<Partial<Record<RecordPart, number>>>({});
  const mine = new Set(lines.filter((l) => l.by === 'us').map(partOf));
  const next = lines.some((l) => l.by === 'check' && !l.mine) ? 'documents' : PART_ORDER.find((part) => mine.has(part));
  useEffect(() => {
    if (next) setOpened((was) => (was[next] ? was : { ...was, [next]: 1 }));
  }, [next]);
  const show = (place: string, part?: RecordPart) => {
    const at = () => document.querySelector<HTMLElement>(`[data-part="${place}"]`);
    // Open already: only brought into sight, since drawing it anew would lose what is typed in it.
    if (part && !at()?.querySelector('.cfold--open')) setOpened((was) => ({ ...was, [part]: (was[part] ?? 0) + 1 }));
    setTimeout(() => at()?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 60);
  };
  const foot = (
    <OnFoot
      onBack={() => goTo('rules')}
      onNext={() => goTo(way === 'own' ? 'prices' : 'test')}
      primary={way === 'match' || companyReady(view)}
    />
  );
  if (way === 'match' || !way) {
    return (
      <>
        <p>{t(way ? 'tower.oc.co.match' : 'tower.oc.way', { country })}</p>
        {foot}
      </>
    );
  }
  // Several partners in one country is usual, a customs agent among them: which of them stands in for us is said, never guessed.
  const partners = way === 'partner' ? (f.row.companies ?? []).filter((c) => c.kind === 'partner') : [];
  const which =
    partners.length && !partners.some((c) => c.status === 'active') ? (
      <div class="twr-oc__note">
        <ConsolePick label={t('tower.oc.co.which')} value={entityId ?? ''} onChange={p.setCompany} options={[...partners.map((c) => ({ value: c.entityId, label: c.name })), { value: '', label: t('tower.oc.co.which.new') }]} />
      </div>
    ) : null;
  if (!view || !entityId)
    return (
      <>
        {which}
        <NewCompany {...p} />
      </>
    );

  const has = (by: LineBy) => lines.some((l) => l.by === by);
  return (
    <>
      {which}
      {companyReady(view) ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {t(view.entity.status === 'active' ? 'tower.oc.co.on' : 'tower.oc.co.ready', { company: view.entity.name })}
        </p>
      ) : (
        <>
          <p>{t('tower.oc.co.left', { n: lines.length, company: view.entity.name })}</p>
          {LINE_ORDER.filter(has).map((by) => (
            <section key={by} class="twr-oc__lines">
              <h3 class="cons__panelt">{t(BY_WORDS[by], { country })}</h3>
              <ul class="twr-oc__list">
                {lines
                  .filter((l) => l.by === by)
                  .map((l) => {
                    const part = partOf(l);
                    const place = part ?? (by === 'terms' || by === 'admin' || by === 'rules' ? by : null);
                    const said = (
                      <>
                        <Icon name={by === 'check' ? 'clock' : 'warning'} size={16} />
                        <span>
                          {readinessLine(l.item, t)}
                          {l.mine ? <span class="chint">{t('tower.oc.co.minePaper')}</span> : null}
                        </span>
                      </>
                    );
                    return (
                      <li key={l.item.key}>
                        {place ? (
                          <button type="button" class="twr-oc__line" onClick={() => (place === 'rules' ? goTo('rules') : show(place, part ?? undefined))}>
                            {said}
                            <Icon name={place === 'rules' ? 'chevronRight' : 'chevronDown'} size={16} class="twr-oc__go" />
                          </button>
                        ) : (
                          <span class="twr-oc__line">{said}</span>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </>
      )}

      <section class="twr-oc__part">
        <h3 class="cons__panelt">{t('tower.oc.co.record')}</h3>
        <CompanyRecordScreen state={state} actions={actions} within={{ entityId, onView: onCompany, opened }} />
      </section>

      {has('terms') ? <TermsPart {...p} /> : f.terms ? <p class="chint">{t('tower.oc.co.terms.waits', { who: f.terms.writtenBy })}</p> : null}

      {view.entity.status === 'draft' || has('admin') ? (
        <section class="twr-oc__part" data-part="admin">
          <h3 class="cons__panelt">{t('tower.oc.co.admin')}</h3>
          <p>{t(way === 'partner' ? 'tower.oc.co.admin.partner' : 'tower.oc.co.admin.how')}</p>
          {state.saveError ? <p class="cerr" role="alert">{refusalSentence(state.saveError)}</p> : null}
          <Administrators entityId={entityId} company={view.entity.name} state={state} actions={actions} startOpen={has('admin')} />
        </section>
      ) : null}

      {busy ? null : foot}
    </>
  );
}

/** The company itself, as a draft: its name, and nothing that works yet. */
function NewCompany({ f, way, country, goTo, setCompany, reload, state, actions }: CountryCtx) {
  const t = useT();
  const [name, setName] = useState('');
  const own = way === 'own';
  const make = async () => {
    const made = await actions.createCompany(own ? 'sister' : 'partner', f.code, name.trim());
    if (!made) return;
    if (own) await reload();
    else setCompany(made);
  };
  return (
    <>
      <p>{t(own ? 'tower.oc.co.new.own' : 'tower.oc.co.new.partner', { country })}</p>
      {own && f.entry?.spoken === false ? <p class="cerr">{t('tower.oc.noWords', { country })}</p> : null}
      <label class="cfield twr-oc__note">
        <span class="cfield__label">{t('tower.companies.f.name')}</span>
        <input id="oc-company" class="cinput" maxLength={120} value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <span class="chint">{t(own ? 'tower.oc.co.new.nameOwn' : 'tower.oc.co.new.namePartner')}</span>
      </label>
      {state.queueError ? <p class="cerr" role="alert">{state.queueError}</p> : null}
      <OnFoot onBack={() => goTo('rules')} onNext={() => void make()} primary next={t('tower.companies.create')} disabled={!name.trim() || state.busyId === 'company'} />
    </>
  );
}

/** Its terms of use, from its own record, put forward in one press; published by the approval that switches it on. */
function TermsPart({ f, country, busy, run, onTerms, api }: CountryCtx) {
  const t = useT();
  const [draft, setDraft] = useState<{ title: string; body: string; changeNote: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const record = f.company?.record;
  useEffect(() => {
    let live = true;
    void api.termsDraft(f.code).then((r) => {
      if (!live) return;
      if (r.error) return setFailed(refusalSentence(r.error as SbgError));
      const d = narrow<{ title?: string; body?: string; changeNote?: string }>(r.data);
      setFailed(null);
      setDraft(d?.body ? { title: d.title ?? '', body: d.body, changeNote: d.changeNote ?? '' } : null);
    });
    return () => {
      live = false;
    };
    // The text carries its legal name, its number and its address: read again when one of them changes.
  }, [f.code, record?.legalName, record?.registrationNumber, record?.registeredAddress?.line1]);
  const early = !record?.legalName || !record.registrationNumber || !record.registeredAddress;
  return (
    <section class="twr-oc__part" data-part="terms">
      <h3 class="cons__panelt">{t('tower.oc.co.by.terms')}</h3>
      <p>{t('tower.oc.co.terms.how', { company: record?.legalName || f.company?.entity.name || '', country })}</p>
      {failed ? <p class="cerr">{failed}</p> : null}
      {early ? <p class="chint">{t('tower.oc.co.terms.early')}</p> : null}
      {draft ? (
        <>
          <details>
            <summary>{t('tower.oc.co.terms.read')}</summary>
            <div class="twr-oc__terms">
              <Markdown text={draft.body} page={sitePage} />
            </div>
          </details>
          {early ? null : (
            <BeforeItHappens
              said={{
                what: t('tower.oc.co.terms.b.what'),
                who: t('tower.oc.co.terms.b.who', { country }),
                when: t('tower.oc.co.terms.b.when'),
                told: t('tower.oc.co.terms.b.told'),
                undo: t('tower.oc.co.terms.b.undo'),
              }}
            >
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void run('terms', () => api.proposeDocument('terms', { title: draft.title, body: draft.body, changeNote: draft.changeNote, askAgain: true, from: t('tower.dt.from.record', { company: record?.legalName ?? '' }), country: f.code, ...(f.me ? { by: f.me } : {}) }), t('tower.oc.co.terms.done'))}>
                {t('tower.oc.co.terms.put')}
              </button>
              <button type="button" class="cbtn cbtn--ghost" onClick={onTerms}>
                {t('tower.oc.co.terms.own')}
              </button>
            </BeforeItHappens>
          )}
        </>
      ) : null}
    </section>
  );
}
