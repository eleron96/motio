import { supabase } from '@/shared/lib/supabaseClient';
import { parseAndroidRelease, type AndroidRelease } from '@/shared/domain/androidRelease';

const BUCKET = 'app-releases';
const FOLDER = 'android';
/** Long enough to start the download on a slow phone, too short to pass the link around. */
const LINK_LIFETIME_SECONDS = 300;

/** The current build of the Android app. Throws when it cannot be read. */
export const fetchAndroidRelease = async (): Promise<AndroidRelease> => {
  const { data, error } = await supabase.storage.from(BUCKET).download(`${FOLDER}/latest.json`);
  if (error) throw error;
  const release = parseAndroidRelease(await data.text());
  if (!release) throw new Error('Invalid Android release file.');
  return release;
};

/**
 * A short-lived link to the APK. A plain link rather than a blob: the phone's own
 * download manager takes it and then offers to install the file.
 */
export const createAndroidDownloadUrl = async (release: AndroidRelease): Promise<string> => {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(`${FOLDER}/${release.fileName}`, LINK_LIFETIME_SECONDS, { download: release.fileName });
  if (error) throw error;
  return data.signedUrl;
};
