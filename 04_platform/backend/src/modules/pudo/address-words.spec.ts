import { addressWords } from './address-words';

/*
 * AN ADDRESS AS PEOPLE WRITE IT (2026-12-23): the street and the number, the postcode and the town, the country — in the order the
 * country itself has. Every address here is made up.
 */
describe('an address as people write it', () => {
  it('the Netherlands: the number after the street, the postcode in its two parts before the town, the country once', () => {
    expect(
      addressWords({ house_number: '12', road: 'Dorpsstraat', village: 'Voorbeeld', municipality: 'Voorbeeldgemeente', state: 'Utrecht', country: 'Nederland', postcode: '1234AB', country_code: 'nl' }, ''),
    ).toBe('Dorpsstraat 12, 1234 AB Voorbeeld, Nederland');
    expect(addressWords({ house_number: '12', road: 'Dorpsstraat', town: 'Voorbeeld', country: 'Nederland', postcode: '1234 AB', country_code: 'nl' })).toBe('Dorpsstraat 12, 1234 AB Voorbeeld, Nederland');
  });

  it('Kenya, Britain and France: the number before the street; the postcode after the town, or before it in France', () => {
    expect(addressWords({ house_number: '12', road: 'Example Avenue', city: 'Nairobi', state: 'Nairobi County', country: 'Kenya', postcode: '00100', country_code: 'ke' })).toBe('12 Example Avenue, Nairobi 00100, Kenya');
    expect(addressWords({ house_number: '12', road: 'Example Road', city: 'London', country: 'United Kingdom', postcode: 'AB1 2CD', country_code: 'gb' })).toBe('12 Example Road, London AB1 2CD, United Kingdom');
    expect(addressWords({ house_number: '12', road: 'Rue Exemple', city: 'Lyon', country: 'France', postcode: '69000', country_code: 'fr' })).toBe('12 Rue Exemple, 69000 Lyon, France');
  });

  it('Bulgaria: the number after the street, the words as the map has them', () => {
    expect(addressWords({ house_number: '7', road: 'ул. Пример', city: 'София', country: 'България', postcode: '1000', country_code: 'bg' })).toBe('ул. Пример 7, 1000 София, България');
  });

  it('a street with no number says no postcode: it has several', () => {
    expect(addressWords({ road: 'Dorpsstraat', town: 'Voorbeeld', country: 'Nederland', postcode: '1234 AB', country_code: 'nl' }, 'Dorpsstraat')).toBe('Dorpsstraat, Voorbeeld, Nederland');
  });

  it('a town says its province, for two towns of one name; an area says its town', () => {
    expect(addressWords({ town: 'Voorbeeld', state: 'Gelderland', country: 'Nederland', country_code: 'nl' }, 'Voorbeeld')).toBe('Voorbeeld, Gelderland, Nederland');
    expect(addressWords({ city: 'Nairobi', state: 'Nairobi County', country: 'Kenya', country_code: 'ke' }, 'Example Estate')).toBe('Example Estate, Nairobi, Kenya');
  });

  it('a place with a name of its own says it first', () => {
    expect(addressWords({ road: 'Example Road', city: 'Kampala', country: 'Uganda', country_code: 'ug' }, 'Example Market')).toBe('Example Market, Example Road, Kampala, Uganda');
  });

  it('a square, or a place without streets, stands where the street does', () => {
    expect(addressWords({ house_number: '3', pedestrian: 'Marktplein', city: 'Voorbeeld', country: 'Nederland', country_code: 'nl' })).toBe('Marktplein 3, Voorbeeld, Nederland');
    expect(addressWords({ house_number: '3', place: 'Buurtschap', town: 'Voorbeeld', country: 'Nederland', country_code: 'nl' })).toBe('Buurtschap 3, Voorbeeld, Nederland');
  });

  it('says nothing twice, whatever the map repeats', () => {
    expect(addressWords({ state: 'Luxembourg', city: 'Luxembourg', country: 'Luxembourg', country_code: 'lu' }, 'Luxembourg')).toBe('Luxembourg');
  });

  it('with too little to make an address of, none: the map’s own line is used', () => {
    expect(addressWords(undefined, 'x')).toBeUndefined();
    expect(addressWords({})).toBeUndefined();
    expect(addressWords({ house_number: '12' }, '')).toBeUndefined();
    expect(addressWords({ country: 'Kenya', country_code: 'ke' }, '')).toBeUndefined();
  });
});
