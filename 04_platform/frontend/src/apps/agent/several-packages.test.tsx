// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { linesGap, type PackageLineForm } from '../../shared/packageLines';
import { SHOP, openShop, runShopApp, standInServer } from './hookHarness';
import { EMPTY_ACCEPT, bookFreightMissing, freightStepMissing, measuredLine, packagesBooked, type AcceptForm } from './logic';
import { FreightBooking } from './screens/FreightBooking';

/*
 * 2026-12-24 — A COUNTER BOOKING OF SEVERAL PACKAGES (the owner: "Our freight booking takes only one while one delivery could exist of
 * 3 or whatever colli"): the package that was measured is the first line, the clerk adds the others, and the load is booked at what they
 * weigh together.
 */

const OTHER = 'did:sbg:pudo:mama';
const NOW = new Date(2026, 11, 24, 10, 0, 0).getTime();
const measured = (over: Partial<AcceptForm> = {}): AcceptForm => ({ ...EMPTY_ACCEPT, dims: { l: '120', w: '80', h: '144.6', kg: '240' }, destPudoDid: OTHER, destShopName: 'Mama Shop', budgetCap: '9000', packaging: 'palletised', ...over });
const cage: PackageLineForm = { ...measuredLine(measured()), count: '2', kind: 'roll_cage', weightKg: '80', lengthCm: '', widthCm: '', heightCm: '' };
const draw = (step: 'load' | 'check', f: AcceptForm) => renderToString(<FreightBooking state={{ accept: f, busy: null, agent: { currency: 'KES' } } as never} actions={{ setAccept: () => undefined, submitBookFreight: async () => undefined } as never} onTakeIn={() => undefined} start={step} now={NOW} />);

afterEach(() => localStorage.clear());

describe('a counter booking of several packages', () => {
  it('starts from the package that was measured, as the kind it is packed as', () => {
    expect(measuredLine(measured())).toMatchObject({ count: '1', kind: 'pallet', weightKg: '240', lengthCm: '120', widthCm: '80', heightCm: '145' });
    expect(measuredLine(measured({ packaging: 'drummed' })).kind).toBe('drum');
    expect(measuredLine(measured({ packaging: '' as never })).kind).toBe('piece');
    // Nothing measured yet: nothing to copy.
    expect(measuredLine({ ...measured(), dims: { l: '', w: '', h: '', kg: '' } }).weightKg).toBe('');
  });

  it('is asked with one tick, and never of a loose load', () => {
    const one = draw('load', measured());
    expect(one).toContain(t('agent.accept.morePackages'));
    expect(one).not.toContain('id="freight-packages');
    const several = draw('load', measured({ packageLines: [measuredLine(measured()), cage] }));
    expect(several).toContain(t('agent.accept.morePackagesNote'));
    expect(several).toContain('id="freight-packages');
    const loose = measured({ packaging: 'loose', packageLines: [cage] });
    expect(draw('load', loose)).not.toContain(t('agent.accept.morePackages'));
    // Lines written before it was said to be loose are not booked, and hold nothing up.
    expect(packagesBooked(loose)).toBeNull();
    expect(bookFreightMissing({ ...loose, packageLines: [{ ...cage, weightKg: '' }] }, NOW, t)).toBeNull();
  });

  it('is not booked while a line is unfinished, and says what is missing on the step that asks it', () => {
    const bad = measured({ packageLines: [measuredLine(measured()), { ...cage, weightKg: '' }] });
    const why = t(linesGap(bad.packageLines!)!);
    expect(bookFreightMissing(bad, NOW, t)).toBe(why);
    expect(freightStepMissing('load', bad, NOW, t)).toBe(why);
    expect(bookFreightMissing(measured({ packageLines: [measuredLine(measured()), cage] }), NOW, t)).toBeNull();
  });

  it('shows every line and what they come to before it is booked', () => {
    const html = draw('check', measured({ packageLines: [measuredLine(measured()), cage] }));
    expect(html).toContain(t('packages.kind.roll_cage'));
    expect(html).toContain('400');
  });

  it('sends the lines, and the weight of all of them', async () => {
    const server = standInServer(openShop({ classify: { data: { size: 'P4', dedicated: true } }, bookFreight: { data: { freightId: 'frt_1', code: 'FRT-1' } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '120', w: '80', h: '145', kg: '240' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.setAccept({ destPudoDid: OTHER, budgetCap: '9000', packaging: 'palletised', packageLines: [measuredLine(measured()), cage] }));
    await app.act((a) => a.submitBookFreight());
    expect(server.called('bookFreight')).toHaveLength(1);
    expect(server.called('bookFreight')[0][0]).toMatchObject({
      agentDid: SHOP,
      weightKg: 400,
      packageLines: [
        { count: 1, kind: 'pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145 },
        { count: 2, kind: 'roll_cage', weightKg: 80 },
      ],
    });
    // One package: as before, no lines.
    await app.act((a) => a.setDims({ l: '120', w: '80', h: '145', kg: '240' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.setAccept({ destPudoDid: OTHER, budgetCap: '9000', packaging: 'palletised', packageLines: null }));
    await app.act((a) => a.submitBookFreight());
    const sent = server.called('bookFreight');
    const last = sent[sent.length - 1][0] as Record<string, unknown>;
    expect(last.weightKg).toBe(240);
    expect('packageLines' in last).toBe(false);
    await app.stop();
  });
});
