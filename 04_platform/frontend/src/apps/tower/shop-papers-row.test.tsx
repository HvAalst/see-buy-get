// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import { ApprovalRowView } from './screens/QueuesScreen';
import { documentsOf, type ApprovalRow } from './queues';

/*
 * 2026-12-14 — A JOINING SHOP'S PAPERS, ON ITS ROW (the owner: "fix weaknesses as recommended"). The row counted three papers and showed one.
 * 2027-01-01 — THEY STAND IN THE STEPS NOW, each beside what it is held against (join-steps-taps.test.tsx). The row counts them, says where
 * there are none, and has one button: an ID photo is opened by whoever checks it, and not by whoever passes the list.
 */
const SHOP = 'did:glos:papers';
const sent = { tradingLicenceRef: 'med_licence', idCopyRef: 'med_id', shopPhotoRefs: ['med_front'] };

describe('a joining shop’s papers on its row', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const draw = (row: Partial<ApprovalRow>) =>
    act(async () =>
      render(
        <table>
          <tbody>
            <ApprovalRowView row={{ did: SHOP, shopName: 'Duka la Karatasi', locatedBy: 'pin', ...row } as ApprovalRow} />
          </tbody>
        </table>,
        host,
      ),
    );

  it('are counted, and no photo is opened by looking at the list', async () => {
    expect(documentsOf({ did: SHOP, kyc: sent })).toEqual(['med_licence', 'med_id', 'med_front']);
    await draw({ kyc: sent });
    expect(host.textContent).toContain(t('tower.approvals.nDocs', { n: 3 }));
    expect(host.querySelector('.twr-evidence__shot')).toBeNull();
    expect(host.querySelectorAll('button').length).toBe(1);
    expect(withText(host, 'button', t('tower.jn.go'))).toBeDefined();
  });

  it('a row with nothing attached says so', async () => {
    await draw({});
    expect(host.textContent).toContain(t('tower.approvals.noDocs'));
  });
});
