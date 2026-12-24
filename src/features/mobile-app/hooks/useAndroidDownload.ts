import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createAndroidDownloadUrl, fetchAndroidRelease } from '@/infrastructure/mobile-app/androidAppRepository';

/** The current Android build and the button that downloads it. */
export const useAndroidDownload = () => {
  const { data: release, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['android-release'],
    queryFn: fetchAndroidRelease,
    retry: 1,
  });
  const [starting, setStarting] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  const download = useCallback(async () => {
    if (!release) return;
    setStarting(true);
    setDownloadFailed(false);
    try {
      // The server answers with an attachment, so the page stays where it is.
      window.location.assign(await createAndroidDownloadUrl(release));
    } catch (error) {
      console.error('[mobile-app] android download failed', error);
      setDownloadFailed(true);
    } finally {
      setStarting(false);
    }
  }, [release]);

  return {
    release,
    loading: isPending,
    unavailable: isError,
    retrying: isError && isFetching,
    retry: refetch,
    starting,
    downloadFailed,
    download,
  };
};
