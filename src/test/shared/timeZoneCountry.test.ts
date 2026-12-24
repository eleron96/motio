import { describe, expect, it } from 'vitest';
import { getCountryForTimeZone } from '@/shared/domain/timeZoneCountry';

describe('getCountryForTimeZone', () => {
  it.each([
    ['Europe/Paris', 'FR'],
    ['Europe/Berlin', 'DE'],
    ['Europe/Moscow', 'RU'],
    ['Asia/Novosibirsk', 'RU'],
    ['Asia/Almaty', 'KZ'],
    ['Asia/Tbilisi', 'GE'],
    ['America/New_York', 'US'],
    ['America/Los_Angeles', 'US'],
    ['America/Toronto', 'CA'],
    ['America/Argentina/Buenos_Aires', 'AR'],
  ])('%s is %s', (timeZone, country) => {
    expect(getCountryForTimeZone(timeZone)).toBe(country);
  });

  // What Chrome and Safari report for some places is a name from decades ago.
  it.each([
    ['Europe/Kiev', 'UA'],
    ['America/Buenos_Aires', 'AR'],
    ['Asia/Saigon', 'VN'],
    ['Africa/Asmera', 'ER'],
    ['America/Coral_Harbour', 'CA'],
  ])('knows the older name %s', (timeZone, country) => {
    expect(getCountryForTimeZone(timeZone)).toBe(country);
  });

  it.each([
    [null],
    [''],
    ['UTC'],
    ['Etc/GMT-3'],
    ['Europe/Atlantis'],
    // No holidays for India in the source: the default is no worse.
    ['Asia/Kolkata'],
    // Part of a name is not a match.
    ['Paris'],
    ['Europe/Paris Europe/Berlin'],
  ])('cannot tell a country from %j', (timeZone) => {
    expect(getCountryForTimeZone(timeZone)).toBeNull();
  });

  it('knows nearly every zone a browser can report', () => {
    // The app's TypeScript library is older than this method.
    const { supportedValuesOf } = Intl as unknown as { supportedValuesOf: (key: string) => string[] };
    const zones = supportedValuesOf('timeZone');
    const known = zones.filter((zone) => getCountryForTimeZone(zone) !== null);
    expect(known.length / zones.length).toBeGreaterThan(0.85);
  });
});
