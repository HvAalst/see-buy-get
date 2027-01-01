import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../../shared/i18n';
import { HubStoppedCard } from './screens/HubStoppedCard';
import type { MdpView } from './types';

/*
 * 2026-12-09 — THE HUB STOPPED BY SEEBUYGET STAFF, on its own home screen (the owner's S3): since when and why in staff's words,
 * never who of staff; what goes on said beside it; said in words, not by a tone alone; nothing while it is not stopped.
 */
describe('a hub stopped by SeeBuyGet staff, on its home screen', () => {
  const AT = '2026-12-09T08:00:00.000Z';
  const hub = (over: Partial<MdpView> = {}) => ({ mdpId: 'mdp_ruiru', name: 'Ruiru hub', ...over }) as MdpView;

  it('says since when and why in their words — never who — and what goes on', () => {
    const html = renderToString(<HubStoppedCard sbg={null} hub={hub({ stoppedByStaff: { reason: 'The floor flooded', at: AT } })} />);
    expect(html).toContain(t('mdp.stopped.title'));
    expect(html).toContain(formatDate(AT, { day: 'numeric', month: 'long', year: 'numeric' }));
    expect(html).toContain('The floor flooded');
    expect(html).toContain(t('mdp.stopped.goesOn'));
    expect(html).toContain(t('common.stopped.answer'));
  });

  it('says nothing while the hub is not stopped, or before it is read', () => {
    expect(renderToString(<HubStoppedCard sbg={null} hub={hub()} />)).toBe('');
    expect(renderToString(<HubStoppedCard sbg={null} hub={null} />)).toBe('');
  });
});
