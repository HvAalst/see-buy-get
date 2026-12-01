// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ReleaseScreen } from './screens/ReleaseScreen';

/*
 * 2026-12-01 — HAND OUT, TAPPED THROUGH ON A PAGE (the owner: "fix the weaknesses": a tap-through for each app's main
 * daily act, Hand out first). The counter's one act that gives a parcel to a person: the button that does it must not
 * answer before the receiver's code is whole, and must answer once when it is.
 */
const parcel = { parcelId: 'QR-0001', status: 'Ready_For_Pickup', binSlot: 'Green-3', size: 'M', destZone: 'Westlands' };

describe('Hand out, tapped', () => {
  let host: HTMLElement;
  const did: string[] = [];
  const mount = async (over: { otp?: string; code?: string; parcel?: typeof parcel | null; status?: string } = {}) => {
    did.length = 0;
    host = document.createElement('div');
    document.body.appendChild(host);
    const p = over.parcel === null ? null : { ...parcel, ...(over.status ? { status: over.status } : {}) };
    await act(async () => {
      render(
        <ReleaseScreen
          state={{
            release: { stickerId: p?.parcelId ?? '', parcel: p, otp: over.otp ?? '', stars: 0, photoRef: '' },
            collect: { code: over.code ?? '', found: null, disputing: false },
            shopParcels: [],
            agent: { did: 'did:agent:1' },
            error: null,
            busy: null,
          } as never}
          actions={{
            setCollect: (v: unknown) => void did.push(`collect:${JSON.stringify(v)}`),
            setRelease: (v: unknown) => void did.push(`release:${JSON.stringify(v)}`),
            handOver: async () => void did.push('handOver'),
            findRelease: async () => void did.push('find'),
            markArrived: async () => void did.push('arrived'),
            submitPickup: async () => void did.push('pickup'),
            submitRating: async () => void did.push('rating'),
            uploadPhoto: async () => null,
            chatApi: null,
          } as never}
        />,
        host,
      );
    });
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const handOverButton = () => withText(document, 'button', t('agent.release.confirmHandover')) as HTMLButtonElement | undefined;

  it('names the slot to fetch it from, with its letter', async () => {
    await mount();
    expect(document.body.textContent).toContain(t('agent.release.fetchShelf', { slot: 'Green-3 · D3' }));
  });

  it('does not hand over before the receiver’s code is whole', async () => {
    await mount({ otp: '48' });
    expect(handOverButton()?.disabled).toBe(true);
    await tap(handOverButton());
    expect(did).not.toContain('pickup');
  });

  it('hands over once when the code is whole and the button is tapped', async () => {
    await mount({ otp: '4826' });
    expect(handOverButton()?.disabled).toBe(false);
    await tap(handOverButton());
    expect(did.filter((d) => d === 'pickup')).toEqual(['pickup']);
  });

  it('a parcel still on the bus is marked arrived first: there is no hand-over button to tap', async () => {
    await mount({ status: 'On_Bus', otp: '4826' });
    expect(handOverButton()).toBeUndefined();
    await tap(withText(document, 'button', t('agent.release.markArrived')));
    expect(did).toEqual(['arrived']);
  });

  it('with no code typed the counter’s own button does nothing; with an order code it looks the parcel up', async () => {
    await mount({ parcel: null });
    const go = () => withText(document, 'button', t('agent.counter.go')) as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    await tap(go());
    expect(did).toEqual([]);
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    await mount({ parcel: null, code: 'COL-1A2B3C4D' });
    expect(go().disabled).toBe(false);
    await tap(go());
    expect(did).toEqual(['handOver']);
  });
});
