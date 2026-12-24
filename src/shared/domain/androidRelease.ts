// android/latest.json in the `app-releases` bucket: which build of the Android app
// is current. The app itself reads the same file to offer updates.

export interface AndroidRelease {
  versionName: string;
  fileName: string;
}

const VERSION_NAME = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

/** Null when the file is not what the Android release steps write. */
export const parseAndroidRelease = (text: string): AndroidRelease | null => {
  let raw: { versionName?: unknown; versionCode?: unknown } | null;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const versionName = raw?.versionName;
  const versionCode = raw?.versionCode;
  if (typeof versionName !== 'string' || !VERSION_NAME.test(versionName)) return null;
  if (typeof versionCode !== 'number' || !Number.isInteger(versionCode) || versionCode < 1) return null;
  // The name is put together here, as in the app, so the file cannot point elsewhere.
  return { versionName, fileName: `Motio-${versionName}-${versionCode}.apk` };
};
