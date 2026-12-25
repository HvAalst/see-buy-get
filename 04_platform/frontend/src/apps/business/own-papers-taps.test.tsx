// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import type { CompanyDocument } from '../tower/company';
import type { BusinessView } from './api';
import { HomeScreen } from './screens/HomeScreen';

/*
 * 2026-12-08 — A BUSINESS READS ITS OWN PAPERS (the staff-names sweep, family D, group 3): a paper its own person added is
 * "added by" that person; one SeeBuyGet staff put on record is "added by SeeBuyGet staff" — the server sends no name of staff,
 * and this line is the only thing that says it rather than nothing.
 */
const business = (over: Partial<BusinessView> = {}): BusinessView => ({
  entityId: 'ent_kudu',
  name: 'Kudu Traders Ltd',
  country: 'KE',
  activities: ['shipper'],
  registrationNo: 'PVT-2026-0042',
  check: { state: 'unverified', missing: [] },
  createdAt: '2026-11-02T08:00:00.000Z',
  you: { memberId: 'mem_1', name: 'Amina Odhiambo', role: 'owner', state: 'joined', phoneEnds: '5678', invitedBy: 'Amina Odhiambo', invitedAt: '2026-11-02T08:00:00.000Z', you: true },
  ...over,
});
const paper = (over: Partial<CompanyDocument>): CompanyDocument => ({
  documentId: 'doc_1',
  entityId: 'ent_kudu',
  kind: 'certificate_of_incorporation',
  title: 'Certificate',
  version: 1,
  fingerprint: 'f'.repeat(64),
  contentType: 'application/pdf',
  size: 1000,
  uploadedAt: '2026-12-08T10:00:00.000Z',
  status: 'awaiting_verification',
  ...over,
});

let host: HTMLElement | null = null;
afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
});

describe('a business reads who added each of its papers', () => {
  it('its own person by name; SeeBuyGet staff as SeeBuyGet staff', async () => {
    const documents = [
      paper({ documentId: 'doc_c', kind: 'certificate_of_incorporation', uploadedByStaff: true }),
      paper({ documentId: 'doc_id', kind: 'representative_id', uploadedBy: 'Amina Odhiambo' }),
    ];
    const client = { api: { companyRecord: async () => ({ data: { documents }, error: null }) } };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(h(HomeScreen, { business: business(), actions: { readAgreement: async () => ({ data: { needed: false } }) } as never, client: client as never }), host!);
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    // 2026-12-25 — the papers are in the sheet the start screen's one button opens.
    expect(host.textContent ?? '').not.toContain('Amina Odhiambo');
    await act(async () => {
      (host!.querySelector('[data-open-check]') as HTMLElement).click();
    });
    const text = host.textContent ?? '';
    expect(text).toContain(t('business.paper.added', { who: t('common.seeBuyGetStaff'), when: '2026-12-08' }));
    expect(text).toContain(t('business.paper.added', { who: 'Amina Odhiambo', when: '2026-12-08' }));
  });
});
