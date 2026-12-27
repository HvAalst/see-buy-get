import { LoadPostingService } from './load-posting.service';
import type { DispatchService } from './dispatch.service';
import type { PresenceService } from '../../foundation/presence/presence.service';
import type { BusinessClientService } from './business-client.service';
import type { RegisterFreightDto } from './pudo.dto';

/**
 * 2026-12-27 — A PERSON'S LOAD TO ANY COUNTRY (the owner: "In the Netherlands the destination doesn't find a foreign address"). What is
 * held to here: a load is written down as going to the country its pin is in, as the map service says it — it used to be the pickup's
 * wherever we knew no place nearby, so a load to Berlin was carried by a note that said the Netherlands; what nobody can say is asked
 * again and never guessed; and no load goes to or from a country under sanctions before its lawyer answered, whoever posts it.
 */
describe('a load to any country', () => {
  const made: Array<Record<string, unknown>> = [];
  const dispatch = { registerFreight: (input: Record<string, unknown>) => (made.push(input), { freightId: `frt_${made.length}`, ...input }) } as unknown as DispatchService;
  const presence = { can: (_: string, what: string) => what === 'takeIn', closedTo: () => false, waitsForTheLawyer: (c?: string) => ['RU', 'BY', 'IR', 'KP'].includes(c ?? '') } as unknown as PresenceService;
  /** The map service: what it says of each pin, by its latitude; nothing for the rest (out of reach, or the sea). */
  let says: Record<string, string> = {};
  const asked: number[] = [];
  const places = { countryAt: async (at: { lat: number }) => (asked.push(at.lat), says[String(at.lat)]) };
  const svc = new LoadPostingService(dispatch, presence, {} as BusinessClientService, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, places as never);
  const anna = { role: 'consumer', did: 'did:person:anna' } as never;
  const firm = { role: 'business', did: 'did:glos:biz-1', tenant: 'biz-1' } as never;
  const UTRECHT = { lat: 52.09, lng: 5.12 };
  const BERLIN = { lat: 52.52, lng: 13.4 };
  const MOSCOW = { lat: 55.75, lng: 37.62 };
  const load = (over: Partial<RegisterFreightDto> = {}) => ({ description: 'A cupboard', pickupLocation: UTRECHT, pickupLabel: 'Home', destLocation: BERLIN, destLabel: 'Berlin', weightKg: 40, contactPhone: '+31612345678', ...over }) as unknown as RegisterFreightDto;
  const post = async (dto: RegisterFreightDto, who = anna) => svc.post(await svc.withItsCountries(dto, who), who);
  const refusal = async (what: Promise<unknown>) => what.then(() => { throw new Error('it was posted'); }, (e) => e as { code: string; message: string; params?: { field?: string } });

  beforeEach(() => {
    made.length = 0;
    asked.length = 0;
    says = { '52.09': 'NL', '52.52': 'DE', '55.75': 'RU' };
  });

  it('is written down as going where its pin is: to Berlin is to Germany, and the word on goods between EU countries is asked', async () => {
    expect(await refusal(post(load()))).toMatchObject({ code: 'GOODS_WITH_OWN_RULES' });
    expect(made).toHaveLength(0);
    await post(load({ noGoodsWithOwnRules: true }));
    expect(made[0]).toMatchObject({ pickupCountry: 'NL', destCountry: 'DE', withinUnion: expect.objectContaining({ fromCountry: 'NL', toCountry: 'DE' }) });
  });

  it('takes the country from the pin, not from what the caller says it is', async () => {
    await post(load({ noGoodsWithOwnRules: true, pickupCountry: 'NL', destCountry: 'NL' }));
    expect(made[0]).toMatchObject({ destCountry: 'DE' });
  });

  it('asks again where nobody can say which country it goes to: never the pickup’s by default', async () => {
    says = { '52.09': 'NL' };
    expect(await refusal(post(load({ destLocation: { lat: 48.2, lng: 16.37 } })))).toMatchObject({ code: 'VALIDATION_FAILED', params: { field: 'destLocation' }, message: expect.stringMatching(/cannot tell just now which country it goes to/) });
    expect(made).toHaveLength(0);
  });

  it('a farm far from any town we know, in the pickup’s own country, still goes with no map service', async () => {
    says = {};
    const nairobi = { lat: -1.2864, lng: 36.8172 };
    // Marsabit's north: the nearest places we know, all in Kenya, are further than 60 km.
    await post(load({ pickupLocation: nairobi, destLocation: { lat: 1.2, lng: 37.6 }, contactPhone: '+254712345678' }));
    expect(made[0]).toMatchObject({ pickupCountry: 'KE', destCountry: 'KE' });
  });

  it('goes to no country under sanctions before its lawyer answered, whoever posts it', async () => {
    for (const refused of [post(load({ destLocation: MOSCOW })), post(load({ pickupCountry: 'NL', destCountry: 'RU', destLocation: MOSCOW }), firm), post(load({ pickupCountry: 'BY', destCountry: 'NL', destLocation: UTRECHT }), firm)]) {
      expect(await refusal(refused)).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/^SeeBuyGet carries no loads to or from (Russia|Belarus) yet$/) });
    }
    expect(made).toHaveLength(0);
  });

  it('asks the map service of a person’s pins only: a business says its two countries itself', async () => {
    await post(load({ noGoodsWithOwnRules: true, pickupCountry: 'NL', destCountry: 'DE' }), firm);
    expect(asked).toEqual([]);
  });

  it('says a pin’s country for when they pay: the map service first, then the places we know', async () => {
    says = { '51.79': 'DE' };
    expect(await svc.countryOf({ lat: 51.79, lng: 6.14 })).toBe('DE'); // Kleve: 20 km from Nijmegen, and in Germany
    says = {};
    expect(await svc.countryOf({ lat: 51.79, lng: 6.14 })).toBe('NL');
    expect(await svc.countryOf({ lat: -40, lng: -20 })).toBeUndefined();
  });
});
