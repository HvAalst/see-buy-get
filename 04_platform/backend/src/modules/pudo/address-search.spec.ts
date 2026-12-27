import { AddressSearchService, GazetteerGeocoder, addressFoundTo, spacedOut, streetAndNumberAlone } from './geocoder';

/*
 * AN ADDRESS, ANYWHERE THE NETWORK RUNS (the user, 2026-10-25: "A map is the better option and a toggle for an address
 * which would work for pretty many countries as well"). What is held to here: with no service set, the offline
 * gazetteer answers what it knows; with one set, the service is asked as Nominatim asks to be asked, its answers kept;
 * when it fails, the gazetteer answers; and what nobody finds is NOT FOUND — never a stand-in point drawn as a pin.
 */
describe('finding an address', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  /** A service that answers `hits`, and remembers what it was asked. */
  function serviceAnswering(hits: unknown, ok = true) {
    const svc = new AddressSearchService(new GazetteerGeocoder());
    const asked: Array<{ url: string; headers: Record<string, string> }> = [];
    svc.fetcher = async (url, init) => {
      asked.push({ url, headers: init.headers });
      return { ok, status: ok ? 200 : 503, json: async () => hits };
    };
    return { svc, asked };
  }

  it('with no service set, answers the places the gazetteer knows — and nothing for a name it does not', async () => {
    delete process.env.GLOS_GEOCODER_URL;
    const svc = new AddressSearchService(new GazetteerGeocoder());
    expect(await svc.search('Westlands')).toMatchObject({ confidence: 'exact', matched: 'Westlands' });
    // The gazetteer's stand-in for an unknown name (a point near the middle) is not a place anybody said.
    expect(new GazetteerGeocoder().geocode('12 Nowhere Lane, Atlantis').confidence).toBe('fallback'); // the guard reads one
    expect(await svc.search('12 Nowhere Lane, Atlantis')).toBeNull();
  });

  it('asks a Nominatim-compatible service as it asks to be asked, in the countries named, and says a house from a street', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org/';
    process.env.SBG_PUBLIC_URL = 'https://seebuyget.com';
    process.env.GLOS_GEOCODER_KEY = 'k-123';
    const house = serviceAnswering([{ lat: '-1.2836', lon: '36.8233', display_name: '12, Moi Avenue, Nairobi, Kenya', address: { house_number: '12' } }]);
    expect(await house.svc.search('12 Moi Avenue, Nairobi', ['KE', 'ug', 'nonsense'])).toEqual({
      location: { lat: -1.2836, lng: 36.8233 },
      confidence: 'exact',
      matched: '12, Moi Avenue, Nairobi, Kenya',
      precision: 'street',
    });
    const url = new URL(house.asked[0].url);
    expect(url.origin + url.pathname).toBe('https://geo.example.org/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: '12 Moi Avenue, Nairobi', format: 'jsonv2', addressdetails: '1', limit: '1', countrycodes: 'ke,ug', key: 'k-123' });
    // Named, as OpenStreetMap's own service asks of every app.
    expect(house.asked[0].headers['User-Agent']).toBe('SeeBuyGet (https://seebuyget.com)');

    // 2026-12-23 — with the parts of the address sent, it is said as people write it (address-words.ts), not as the map strings it.
    const whole = serviceAnswering([{ lat: '52.1', lon: '5.1', name: '', display_name: '12, Dorpsstraat, Voorbeeld, Utrecht, Nederland, 1234 AB, Nederland', address: { house_number: '12', road: 'Dorpsstraat', village: 'Voorbeeld', state: 'Utrecht', postcode: '1234 AB', country: 'Nederland', country_code: 'nl' } }]);
    expect(await whole.svc.search('Dorpsstraat 12', ['NL'])).toMatchObject({ confidence: 'exact', matched: 'Dorpsstraat 12, 1234 AB Voorbeeld, Nederland', precision: 'street' });

    const street = serviceAnswering([{ lat: '0.3476', lon: '32.5825', display_name: 'Kampala Road, Kampala, Uganda', address: {} }]);
    expect(await street.svc.search('Kampala Road', ['UG'])).toMatchObject({ confidence: 'approx', matched: 'Kampala Road, Kampala, Uganda' });
  });

  /*
   * 2026-12-09 (w6-hub round 2) — HOW PRECISE A FOUND PLACE IS, as geocoders grade a result (rooftop or street against
   * approximate): a house number or a street is the street; a town, a suburb or an area is the town only — and the offline list,
   * whose places are towns and neighbourhoods at their middle, is always the town only.
   */
  it('grades what it found: the street where a house or a street was found, the town only where a town or an area was', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    const graded = async (hit: Record<string, unknown>) => (await serviceAnswering([{ lat: '1', lon: '2', display_name: 'x', ...hit }]).svc.search(`q ${JSON.stringify(hit)}`))?.precision;
    expect(await graded({ address: { house_number: '4' } })).toBe('street');
    expect(await graded({ address: {}, place_rank: 26 })).toBe('street');
    expect(await graded({ address: {}, place_rank: 30 })).toBe('street');
    expect(await graded({ address: {}, place_rank: 16 })).toBe('town');
    expect(await graded({ address: {} })).toBe('town');
    delete process.env.GLOS_GEOCODER_URL;
    expect(await new AddressSearchService(new GazetteerGeocoder()).search('Moi Avenue, Nairobi')).toMatchObject({ precision: 'town' });
    expect(addressFoundTo({ precision: 'street' })).toBe('street');
    expect(addressFoundTo({})).toBe('town');
    expect(addressFoundTo(null)).toBe('town');
  });

  it('keeps an answer, so the same address is not asked for twice in a day', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    const { svc, asked } = serviceAnswering([{ lat: '1', lon: '2', display_name: 'A street', address: {} }]);
    const now = Date.now();
    await svc.search('A street', [], now);
    await svc.search('a street ', [], now + 3_600_000);
    expect(asked).toHaveLength(1);
    await svc.search('A street', [], now + 25 * 3_600_000); // a day on, asked again
    expect(asked).toHaveLength(2);
  });

  it('when the service finds nothing, the gazetteer may; when it fails, the gazetteer answers — and nothing found is nothing', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    expect(await serviceAnswering([]).svc.search('Westlands')).toMatchObject({ matched: 'Westlands' });
    expect(await serviceAnswering([]).svc.search('12 Nowhere Lane, Atlantis')).toBeNull();
    expect(await serviceAnswering({ error: 'busy' }, false).svc.search('Westlands')).toMatchObject({ matched: 'Westlands' });
    const unreachable = new AddressSearchService(new GazetteerGeocoder());
    unreachable.fetcher = async () => {
      throw new Error('getaddrinfo ENOTFOUND');
    };
    expect(await unreachable.search('Westlands')).toMatchObject({ matched: 'Westlands' });
    expect(await unreachable.search('12 Nowhere Lane, Atlantis')).toBeNull();
  });

  /*
   * Our own address search (the owner, 2026-12-09: "run our own (G1)"): OpenStreetMap's own service allows one ask a second, and
   * is asked no faster; our own, on the private network, is asked as fast as people type — a wait there is a person waiting.
   */
  it('spaces its asks to a service on the internet, one a second — and not to our own on the private network', async () => {
    const waitsFor = (base: string) => {
      process.env.GLOS_GEOCODER_URL = base;
      const { svc, asked } = serviceAnswering([{ lat: '52.37', lon: '4.89', display_name: 'Damrak, Amsterdam', address: {} }]);
      const waited: number[] = [];
      svc.sleep = async (ms) => {
        waited.push(ms);
      };
      return { svc, asked, waited };
    };
    const now = Date.now();

    const osm = waitsFor('https://nominatim.openstreetmap.org');
    await osm.svc.search('Damrak 1, Amsterdam', ['NL'], now);
    await osm.svc.search('Damrak 2, Amsterdam', ['NL'], now);
    await osm.svc.countryAt({ lat: 52.37, lng: 4.89 }, now);
    expect(osm.asked).toHaveLength(3);
    expect(osm.waited).toHaveLength(2); // the second and the third waited their turn
    for (const ms of osm.waited) expect(ms).toBeGreaterThan(1_000);

    const own = waitsFor('http://10.110.0.7:8080');
    await own.svc.search('Damrak 1, Amsterdam', ['NL'], now);
    await own.svc.search('Damrak 2, Amsterdam', ['NL'], now);
    await own.svc.countryAt({ lat: 52.37, lng: 4.89 }, now);
    expect(own.asked).toHaveLength(3);
    expect(own.waited).toEqual([]);
    expect(new URL(own.asked[0].url).origin).toBe('http://10.110.0.7:8080');
  });

  it('counts as ours only an address on the private network — anything else, or one that does not read, is spaced out', () => {
    for (const ours of ['http://10.110.0.7:8080', 'http://172.16.0.2:8080', 'http://172.31.255.1', 'http://192.168.1.20:8080/', 'http://127.0.0.1:8080', 'http://localhost:8080', 'http://nominatim:8080', 'http://geocoder.internal:8080', 'http://[::1]:8080']) {
      expect([ours, spacedOut(ours)]).toEqual([ours, false]);
    }
    for (const out of ['https://nominatim.openstreetmap.org', 'https://us1.locationiq.com/v1', 'http://172.32.0.1:8080', 'http://11.0.0.1', 'http://203.0.113.9:8080', 'not an address', '']) {
      expect([out, spacedOut(out)]).toEqual([out, true]);
    }
  });

  /*
   * 2026-12-27 — A PLACE ANYWHERE (the owner: "In the Netherlands the destination doesn't find a foreign address"). A load goes from
   * door to door, to any country: no country limits it, its names come in the reader's language, and only a street and a number with
   * no town is looked for around the other end first.
   */
  describe('for a load, anywhere', () => {
    const UTRECHT = { lat: 52.0907, lng: 5.1214 };
    const FAR = { lat: '51.05', lon: '3.72', address: { house_number: '10', road: 'Kerkstraat', city: 'Gent', country: 'België', country_code: 'be' } };
    const NEAR = { lat: '52.084', lon: '5.039', address: { house_number: '10', road: 'Kerkstraat', city: 'Utrecht', country: 'Nederland', country_code: 'nl' } };
    /** A service that answers by whether it was asked inside a box. */
    function boxed(inBox: unknown[], anywhere: unknown[]) {
      process.env.GLOS_GEOCODER_URL = 'http://10.0.0.7:8080';
      const svc = new AddressSearchService(new GazetteerGeocoder());
      const asked: Array<Record<string, string>> = [];
      svc.fetcher = async (url) => {
        const params = Object.fromEntries(new URL(url).searchParams);
        asked.push(params);
        return { ok: true, status: 200, json: async () => (params.viewbox ? inBox : anywhere) };
      };
      return { svc, asked };
    }

    it('limits it to no country, and asks for its names in the reader’s language', async () => {
      const { svc, asked } = boxed([], [{ lat: '52.51', lon: '13.38', place_rank: 8, name: 'Berlijn', address: { city: 'Berlijn', country: 'Duitsland', country_code: 'de' } }]);
      expect(await svc.search('Berlin', [], undefined, { near: UTRECHT, lang: 'nl' })).toMatchObject({ matched: 'Berlijn, Duitsland', precision: 'town' });
      // Once, and never inside a box: a stop called Berlin around the corner is not Berlin.
      expect(asked).toEqual([{ q: 'Berlin', format: 'jsonv2', addressdetails: '1', limit: '1', 'accept-language': 'nl' }]);
      // A language that is not two letters is not passed on.
      await svc.search('Köln', [], undefined, { lang: 'nl&limit=50' });
      expect(asked[1]).not.toHaveProperty('accept-language');
    });

    it('a street and a number with no town: the one around the other end, before one far away', async () => {
      const { svc, asked } = boxed([NEAR], [FAR]);
      expect(await svc.search('kerkstraat 10', [], undefined, { near: UTRECHT, lang: 'nl' })).toMatchObject({ location: { lat: 52.084, lng: 5.039 }, matched: 'Kerkstraat 10, Utrecht, Nederland' });
      expect(asked[1]).toMatchObject({ q: 'kerkstraat 10', viewbox: '4.1,51.1,6.1,53.1', bounded: '1' });
      // Kept with where it was near: the same words around another end are another question.
      expect(await svc.search('kerkstraat 10', [], undefined, { near: UTRECHT, lang: 'nl' })).toMatchObject({ location: { lat: 52.084, lng: 5.039 } });
      expect(asked).toHaveLength(2);
      expect(await svc.search('kerkstraat 10')).toMatchObject({ location: { lat: 51.05, lng: 3.72 } });
      expect(asked).toHaveLength(3);
    });

    it('with its town said, or with none around the other end, the first answer stands', async () => {
      const said = boxed([NEAR], [FAR]);
      expect(await said.svc.search('Kerkstraat 10, Gent', [], undefined, { near: UTRECHT })).toMatchObject({ location: { lat: 51.05, lng: 3.72 } });
      expect(said.asked).toHaveLength(1);
      const alone = boxed([], [FAR]);
      expect(await alone.svc.search('Kerkstraat 10', [], undefined, { near: UTRECHT })).toMatchObject({ location: { lat: 51.05, lng: 3.72 } });
      const street = boxed([{ ...NEAR, address: { road: 'Kerkstraat', city: 'Utrecht' } }], [FAR]);
      expect(await street.svc.search('Kerkstraat 10', [], undefined, { near: UTRECHT })).toMatchObject({ location: { lat: 51.05, lng: 3.72 } }); // a street without the house is no better
    });

    it('reads a street and a number however they are written, and nothing else as one', () => {
      const berlin = { house_number: '43', road: 'Friedrichstraße' };
      for (const q of ['Friedrichstrasse 43', '43 friedrichstraße', ' Friedrichstraße, 43 ']) expect([q, streetAndNumberAlone(q, berlin)]).toEqual([q, true]);
      for (const q of ['Friedrichstraße 43 Berlin', 'Friedrichstraße', '43', '']) expect([q, streetAndNumberAlone(q, berlin)]).toEqual([q, false]);
      expect(streetAndNumberAlone('Rue de l’Église 5', { house_number: '5', road: 'Rue de l\'Eglise' })).toBe(true);
      expect(streetAndNumberAlone('Kerkstraat 10', undefined)).toBe(false);
    });
  });

  /* The country a pin is in (the user, 2026-10-27: "Look up the pin's country"): a door across a border is refused by it. */
  it('reads the country a pin is in from the service, asked as it asks to be asked, and keeps it', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org/';
    process.env.GLOS_GEOCODER_KEY = 'k-9';
    const { svc, asked } = serviceAnswering({ address: { country_code: 'tz', state: 'Arusha' } });
    const now = Date.now();
    expect(await svc.countryAt({ lat: -3.3869, lng: 36.683 }, now)).toBe('TZ');
    const url = new URL(asked[0].url);
    expect(`${url.origin}${url.pathname}`).toBe('https://geo.example.org/reverse');
    expect(Object.fromEntries(url.searchParams)).toEqual({ lat: '-3.3869', lon: '36.683', format: 'jsonv2', zoom: '3', addressdetails: '1', key: 'k-9' });
    expect(asked[0].headers['User-Agent']).toMatch(/^SeeBuyGet \(/);
    // The same pin, to ten metres, within the day: not asked again.
    expect(await svc.countryAt({ lat: -3.38691, lng: 36.68301 }, now + 3_600_000)).toBe('TZ');
    expect(asked).toHaveLength(1);
  });

  it('says no country where none is set, where it cannot be reached or refuses, or where it finds none — never a guess', async () => {
    delete process.env.GLOS_GEOCODER_URL;
    const none = serviceAnswering({ address: { country_code: 'ke' } });
    expect(await none.svc.countryAt({ lat: -1.28, lng: 36.82 })).toBeUndefined();
    expect(none.asked).toHaveLength(0);
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    expect(await serviceAnswering({ error: 'busy' }, false).svc.countryAt({ lat: -1.28, lng: 36.82 })).toBeUndefined();
    expect(await serviceAnswering({ error: 'Unable to geocode' }).svc.countryAt({ lat: -4.5, lng: 40.5 })).toBeUndefined(); // the sea
    expect(await serviceAnswering({ address: { country_code: 'kenya' } }).svc.countryAt({ lat: -1.28, lng: 36.82 })).toBeUndefined();
    const unreachable = new AddressSearchService(new GazetteerGeocoder());
    let calls = 0;
    unreachable.fetcher = async () => {
      calls++;
      throw new Error('getaddrinfo ENOTFOUND');
    };
    expect(await unreachable.countryAt({ lat: -1.28, lng: 36.82 })).toBeUndefined();
    // Out of reach is not kept: asked again next time.
    expect(await unreachable.countryAt({ lat: -1.28, lng: 36.82 })).toBeUndefined();
    expect(calls).toBe(2);
    expect(await unreachable.countryAt({ lat: Number.NaN, lng: 36.82 })).toBeUndefined();
    expect(calls).toBe(2);
  });

  /*
   * 2026-12-24 — THE ADDRESS A PIN STANDS AT (the owner, of the Store app: "besides the three words, the address if available is
   * preferred"): the house where the pin is on it, the street where the house is a neighbour's, the town where no street is near.
   */
  const PIN = { lat: 52.0907, lng: 5.1214 };
  const at = (address: Record<string, string>, metresNorth = 5, name?: string) => ({ lat: String(PIN.lat + metresNorth / 111_320), lon: String(PIN.lng), ...(name ? { name } : {}), address: { city: 'Utrecht', state: 'Utrecht', country: 'Nederland', country_code: 'nl', ...address } });

  it('says the address a pin stands at, asked as the service asks to be, and once a day', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    delete process.env.GLOS_GEOCODER_KEY;
    const { svc, asked } = serviceAnswering(at({ house_number: '12', road: 'Dorpsstraat', postcode: '3511AB' }, 5, 'Bakker Jansen'));
    const now = Date.now();
    // A shop that is on the map at that house is a neighbour or the store itself under another name: its name is no part of the address.
    expect(await svc.addressAt(PIN, now)).toEqual({ address: 'Dorpsstraat 12, 3511 AB Utrecht, Nederland', precision: 'street' });
    const url = new URL(asked[0].url);
    expect(`${url.origin}${url.pathname}`).toBe('https://geo.example.org/reverse');
    expect(Object.fromEntries(url.searchParams)).toEqual({ lat: '52.0907', lon: '5.1214', format: 'jsonv2', zoom: '18', addressdetails: '1' });
    expect(await svc.addressAt(PIN, now + 3_600_000)).toMatchObject({ precision: 'street' });
    expect(asked).toHaveLength(1);
    // The house next door is another address: asked on its own.
    await svc.addressAt({ lat: PIN.lat + 0.0001, lng: PIN.lng }, now + 3_600_000);
    expect(asked).toHaveLength(2);
    await svc.addressAt(PIN, now + 25 * 3_600_000);
    expect(asked).toHaveLength(3);
  });

  it('never says more than it knows: a neighbour’s number is left out, and with no street near, the town alone', async () => {
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    const house = { house_number: '12', road: 'Dorpsstraat', postcode: '3511AB' };
    expect(await serviceAnswering(at(house, 49)).svc.addressAt(PIN)).toEqual({ address: 'Dorpsstraat 12, 3511 AB Utrecht, Nederland', precision: 'street' });
    expect(await serviceAnswering(at(house, 51)).svc.addressAt(PIN)).toEqual({ address: 'Dorpsstraat, Utrecht, Nederland', precision: 'street' });
    expect(await serviceAnswering(at(house, 249)).svc.addressAt(PIN)).toEqual({ address: 'Dorpsstraat, Utrecht, Nederland', precision: 'street' });
    expect(await serviceAnswering(at(house, 251)).svc.addressAt(PIN)).toEqual({ address: 'Utrecht, Nederland', precision: 'town' });
    expect(await serviceAnswering(at({})).svc.addressAt(PIN)).toEqual({ address: 'Utrecht, Nederland', precision: 'town' });
    // Where the service does not say how far it is, the street is not taken for the pin's.
    expect(await serviceAnswering({ address: at(house).address }).svc.addressAt(PIN)).toEqual({ address: 'Utrecht, Nederland', precision: 'town' });
  });

  it('says nothing where none is set, where it cannot be reached or refuses, or where nothing is there', async () => {
    delete process.env.GLOS_GEOCODER_URL;
    const none = serviceAnswering(at({ road: 'Dorpsstraat' }));
    expect(await none.svc.addressAt(PIN)).toBeUndefined();
    expect(none.asked).toHaveLength(0);
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    expect(await serviceAnswering({ error: 'busy' }, false).svc.addressAt(PIN)).toBeUndefined();
    const sea = serviceAnswering({ error: 'Unable to geocode' });
    expect(await sea.svc.addressAt(PIN)).toBeUndefined();
    expect(await sea.svc.addressAt(PIN)).toBeUndefined();
    expect(sea.asked).toHaveLength(1); // nothing there is an answer, and is kept
    expect(await sea.svc.addressAt({ lat: Number.NaN, lng: 5 })).toBeUndefined();
    const refusing = serviceAnswering({}, false);
    await refusing.svc.addressAt(PIN);
    await refusing.svc.addressAt(PIN);
    expect(refusing.asked).toHaveLength(2); // no answer is not kept
  });
});
