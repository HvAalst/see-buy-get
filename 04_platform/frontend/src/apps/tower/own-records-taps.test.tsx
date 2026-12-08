// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import type { CompanyDocument, CompanyRecordView } from './company';
import { reporterRoleSaid, type PaperCase } from './paperReports';
import type { EntityPricing } from './money';
import { Changes, DocumentRow } from './screens/CompanyRecordScreen';
import { CaseDetail } from './screens/PaperReportsScreen';
import { PaperFile } from './screens/PaperFile';
import { RecentChanges } from './screens/RatesScreen';

/*
 * 2026-12-08 — A COMPANY'S OWN RECORDS, DRAWN (the staff-names sweep, family D, group 3): the server gives a company no name of
 * SeeBuyGet staff on its papers or in its history, only the side; each line here is the only thing that says "SeeBuyGet staff"
 * in the reader's language rather than nothing. Staff read the name the server gives them.
 */
const STAFF = t('common.seeBuyGetStaff');
/** A phrase up to where its date goes, so the date's own wording does not matter. */
const upTo = (key: Parameters<typeof t>[0], who: string, extra: Record<string, string> = {}) => t(key, { who, when: '§', ...extra }).split('§')[0];
const AT = '2026-12-08T10:00:00.000Z';

const doc = (over: Partial<CompanyDocument>): CompanyDocument => ({
  documentId: 'doc_1',
  entityId: 'sbg-ke',
  kind: 'licence',
  title: 'Courier licence',
  version: 1,
  fingerprint: 'f'.repeat(64),
  contentType: 'application/pdf',
  size: 1000,
  uploadedAt: AT,
  status: 'awaiting_verification',
  ...over,
});

let host: HTMLElement | null = null;
async function draw(node: Parameters<typeof render>[0]): Promise<HTMLElement> {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(node, host!);
  });
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
  return host;
}
afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
  document.body.innerHTML = '';
});

const row = (d: CompanyDocument) =>
  renderToString(
    h('table', null,
      h('tbody', null,
        h(DocumentRow, {
          document: d, who: 'Wanjiru', named: true, canVerify: false, reader: 'company', reportable: false, opens: false, busy: false,
          onVerify: async () => true, onReject: async () => true, onOpen: async () => undefined, onReport: async () => true, onAnswer: async () => true,
        }),
      ),
    ),
  );

describe('a company reads its own papers', () => {
  it('a paper staff put on record: "SeeBuyGet staff", never nobody', () => {
    const html = row(doc({ uploadedByStaff: true }));
    expect(html).toContain(upTo('tower.company.doc.by', STAFF));
    expect(row(doc({ status: 'declared', uploadedByStaff: true }))).toContain(t('tower.company.doc.status.declared', { who: STAFF }));
  });

  it('verified or rejected by staff: "SeeBuyGet staff" where the server gives no name; staff read the name', () => {
    expect(row(doc({ status: 'verified', uploadedBy: 'Wanjiru' }))).toContain(t('tower.company.doc.status.verified', { who: STAFF }));
    expect(row(doc({ status: 'rejected', uploadedBy: 'Wanjiru', rejectionReason: 'unreadable' }))).toContain(t('tower.company.doc.status.rejected', { who: STAFF, reason: 'unreadable' }));
    expect(row(doc({ status: 'verified', uploadedBy: 'Wanjiru', verifiedBy: 'Ops Two' }))).toContain(t('tower.company.doc.status.verified', { who: 'Ops Two' }));
  });

  it('its own person is named where they put it on record', () => {
    const html = row(doc({ status: 'declared', uploadedBy: 'Wanjiru' }));
    expect(html).toContain(t('tower.company.doc.status.declared', { who: 'Wanjiru' }));
    expect(html).toContain(upTo('tower.company.doc.by', 'Wanjiru'));
  });

  it('a paper on an import, put there by staff', () => {
    const html = renderToString(h(PaperFile, { doc: doc({ uploadedByStaff: true }), importId: 'imp_1', api: null, onError: () => undefined }));
    expect(html).toContain(t('tower.imports.paper.added', { when: '2026-12-08', who: STAFF }));
  });
});

describe('a company reads its history', () => {
  const changes = [
    { at: AT, byStaff: true, what: 'record', from: 'courier licence', to: 'struck — back as it was' },
    { at: AT, by: 'Wanjiru', what: 'record', from: '—', to: 'licences' },
  ];

  it('on its record: "SeeBuyGet staff" for ours, its own person by name', async () => {
    const page = await draw(h(Changes, { view: { changes } as unknown as CompanyRecordView }));
    await tap(page.querySelector('button.cfold'));
    const text = page.textContent ?? '';
    expect(text).toContain(`${STAFF}, `);
    expect(text).toContain('Wanjiru, ');
  });

  it('beside its terms: the same', async () => {
    const page = await draw(h(RecentChanges, { pricing: { recentChanges: changes } as unknown as EntityPricing }));
    await tap(page.querySelector('button.cfold'));
    const cells = [...page.querySelectorAll('td.ctbl__strong')].map((c) => c.textContent ?? '');
    expect(cells).toEqual([`${t('tower.changes.col.who')}${STAFF}`, `${t('tower.changes.col.who')}Wanjiru`]);
  });
});

describe('who reported a paper, as staff read it', () => {
  it('each side said in the reader’s language from its code, never as English kept in the record', () => {
    expect(reporterRoleSaid('staff', t)).toBe(STAFF);
    expect(reporterRoleSaid('admin', t)).toBe(t('tower.paperReport.role.admin'));
    expect(reporterRoleSaid('parentAdmin', t)).toBe(t('tower.paperReport.role.parentAdmin'));
    expect(reporterRoleSaid('constructor', t)).toBe('');
    expect(reporterRoleSaid(undefined, t)).toBe('');
  });

  it('the case: the side of each reporter, and who put the paper on record', async () => {
    const theCase: PaperCase = {
      caseId: 'pc_1',
      entityId: 'sbg-ke',
      company: 'SeeBuyGet Kenya',
      documentId: 'doc_1',
      paper: { title: 'Courier licence', kind: 'licence', status: 'declared', uploadedByStaff: true, uploadedAt: AT },
      openedAt: AT,
      answerBy: AT,
      strikeFrom: AT,
      state: 'open',
      reports: [
        { reportId: 'pr_1', at: AT, category: 'expired', note: 'Run out.', by: 'Ops One', role: 'staff' },
        { reportId: 'pr_2', at: AT, category: 'other', note: 'Wrong.', by: 'Hans', role: 'parentAdmin' },
      ],
    };
    const client = { api: { paperReport: async () => ({ data: theCase, error: null }) } };
    await draw(h(CaseDetail, { caseId: 'pc_1', state: { who: { name: 'Ops Two' } } as never, actions: { client: () => client, refresh: async () => undefined } as never, onClose: () => undefined }));
    const text = document.body.textContent ?? '';
    expect(text).toContain(`Ops One, ${STAFF}`);
    expect(text).toContain(`Hans, ${t('tower.paperReport.role.parentAdmin')}`);
    expect(text).toContain(upTo('tower.paperReport.fact.putBy', STAFF));
  });
});
