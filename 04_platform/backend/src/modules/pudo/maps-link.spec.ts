import { isMapsLink, readMapsLink, readMapsUrl } from './maps-link';

const NEVER = async () => {
  throw new Error('opened');
};

describe('a place from a Google Maps link', () => {
  it('reads the place pin and name from a full place address, preferring the pin to the map middle', () => {
    const r = readMapsUrl(new URL('https://www.google.com/maps/place/Gikomba+Market/@-1.2850,36.8400,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-1.2834!4d36.8350'));
    expect(r).toEqual({ point: { lat: -1.2834, lng: 36.835 }, name: 'Gikomba Market' });
  });

  it('reads q= as a position when it is one, and as a name when it is words', () => {
    expect(readMapsUrl(new URL('https://maps.google.com/?q=52.3702,4.8952'))).toEqual({ point: { lat: 52.3702, lng: 4.8952 } });
    expect(readMapsUrl(new URL('https://maps.google.com/?q=Sofia+Central+Station&ftid=0x1:0x2'))).toEqual({ name: 'Sofia Central Station' });
  });

  it('follows a short link by its redirect alone, and reads the map address it points at', async () => {
    const hops: string[] = [];
    const r = await readMapsLink('https://maps.app.goo.gl/abc123', async (u) => {
      hops.push(u);
      return 'https://www.google.com/maps/place/Ruse/@43.85,25.97,12z';
    });
    expect(hops).toEqual(['https://maps.app.goo.gl/abc123']);
    expect(r).toEqual({ point: { lat: 43.85, lng: 25.97 }, name: 'Ruse' });
  });

  it('never goes where a redirect leaves Google’s map addresses', async () => {
    const hops: string[] = [];
    const r = await readMapsLink('https://maps.app.goo.gl/abc123', async (u) => {
      hops.push(u);
      return hops.length === 1 ? 'http://169.254.169.254/latest/meta-data/' : 'https://www.google.com/maps/@1,1,1z';
    });
    expect(hops).toHaveLength(1);
    expect(r).toEqual({});
  });

  it('reads past Google’s cookie question without opening it', async () => {
    const inner = encodeURIComponent('https://www.google.com/maps/place/Nairobi/@-1.29,36.82,12z');
    const r = await readMapsLink(`https://consent.google.com/m?continue=${inner}`, NEVER);
    expect(r).toEqual({ point: { lat: -1.29, lng: 36.82 }, name: 'Nairobi' });
  });

  it('opens nothing for a full map address, and reads nothing that is not a map link', async () => {
    await expect(readMapsLink('https://www.google.com/maps/@-1.29,36.82,12z', NEVER)).resolves.toEqual({ point: { lat: -1.29, lng: 36.82 } });
    await expect(readMapsLink('https://example.com/maps/place/x/@1,1', NEVER)).resolves.toBeUndefined();
    await expect(readMapsLink('https://goo.gl/abc', NEVER)).resolves.toBeUndefined();
    expect(isMapsLink('https://evil.google.com.example.org/maps')).toBe(false);
    expect(isMapsLink('javascript:alert(1)')).toBe(false);
    expect(isMapsLink('https://www.google.co.ke/maps/place/x')).toBe(true);
  });

  it('gives up after a few hops, and says nothing for a link without a place', async () => {
    let n = 0;
    const r = await readMapsLink('https://maps.app.goo.gl/loop', async () => `https://maps.app.goo.gl/loop${++n}`);
    expect(r).toEqual({});
    expect(n).toBeLessThanOrEqual(5);
    expect(readMapsUrl(new URL('https://www.google.com/maps/dir/A/B'))).toEqual({});
  });
});
