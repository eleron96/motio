import { describe, expect, it } from 'vitest';
import { parseAndroidRelease } from '@/shared/domain/androidRelease';
import { isAndroidDevice, offersAndroidApp } from '@/shared/lib/androidApp';

const release = { package: 'net.nikog.motio.android', versionCode: 35, versionName: '0.4.4', sha256: 'a'.repeat(64) };

describe('parseAndroidRelease', () => {
  it('names the APK the way the release steps upload it', () => {
    expect(parseAndroidRelease(JSON.stringify(release)))
      .toEqual({ versionName: '0.4.4', fileName: 'Motio-0.4.4-35.apk' });
  });

  it('refuses a file that could point at another path or is broken', () => {
    expect(parseAndroidRelease(JSON.stringify({ ...release, versionName: '../secret' }))).toBeNull();
    expect(parseAndroidRelease(JSON.stringify({ ...release, versionCode: '35/..' }))).toBeNull();
    expect(parseAndroidRelease(JSON.stringify({ ...release, versionCode: 0 }))).toBeNull();
    expect(parseAndroidRelease('null')).toBeNull();
    expect(parseAndroidRelease('<html>')).toBeNull();
  });
});

describe('offersAndroidApp', () => {
  it('is off unless the server turns it on', () => {
    expect(offersAndroidApp(undefined)).toBe(false);
    expect(offersAndroidApp('')).toBe(false);
    expect(offersAndroidApp('false')).toBe(false);
    expect(offersAndroidApp(' TRUE ')).toBe(true);
  });
});

describe('isAndroidDevice', () => {
  it('knows an Android phone from an iPhone and a computer', () => {
    expect(isAndroidDevice('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/143.0 Mobile Safari/537.36')).toBe(true);
    expect(isAndroidDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148')).toBe(false);
    expect(isAndroidDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0')).toBe(false);
  });
});
