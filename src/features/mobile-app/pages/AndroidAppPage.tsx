import { Link } from 'react-router-dom';
import { t, Trans } from '@lingui/macro';
import { Download, Loader2 } from 'lucide-react';
import { AndroidLogo, AndroidLogoCredit } from '@/shared/ui/android-logo';
import { Button } from '@/shared/ui/button';
import { ANDROID_APP_PATH, isAndroidDevice } from '@/shared/lib/androidApp';
import { usePageSeo } from '@/shared/lib/seo/usePageSeo';
import { useAndroidDownload } from '@/features/mobile-app/hooks/useAndroidDownload';

const CONTACT = 'inbox@nikog.net';

/** Where a signed-in person gets the Android app: the file and how to install it. */
const AndroidAppPage = () => {
  const { release, loading, unavailable, retrying, retry, starting, downloadFailed, download } = useAndroidDownload();
  const onAndroid = isAndroidDevice();
  const pageAddress = `${window.location.host}${ANDROID_APP_PATH}`;

  usePageSeo({
    title: t`Motio for Android`,
    description: t`Download the Motio app for Android phones.`,
    canonicalPath: ANDROID_APP_PATH,
    robots: 'noindex, nofollow',
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto max-w-xl px-4 py-4 sm:px-6">
          <Link to="/app" className="text-sm font-semibold hover:text-primary">
            ← {t`Back to Motio`}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#3DDC84]/15">
          <AndroidLogo className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{t`Motio for Android`}</h1>

        {unavailable ? (
          <>
            <p role="alert" className="mt-4 text-sm leading-relaxed">
              {t`The app cannot be downloaded right now. Please try again later.`}
            </p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => { void retry(); }} disabled={retrying}>
              {t`Retry`}
            </Button>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {release && <>{t`Version ${release.versionName}.`}{' '}</>}
              {t`Android 8.0 or newer.`}
            </p>

            {!onAndroid && (
              <p className="mt-6 rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed">
                {t`It is easiest to open this page on the phone itself:`}
                <strong className="block break-all font-semibold">{pageAddress}</strong>
              </p>
            )}

            <Button
              type="button"
              size="lg"
              // On a computer the file is of little use: opening the page on the phone comes first.
              variant={onAndroid ? 'default' : 'outline'}
              className="mt-6 w-full gap-2 sm:w-auto"
              onClick={() => { void download(); }}
              disabled={loading || starting}
            >
              {starting
                ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <Download className="h-4 w-4" aria-hidden="true" />}
              {t`Download the app`}
            </Button>
            {downloadFailed && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {t`Could not start the download. Please try again.`}
              </p>
            )}

            <h2 className="mt-10 text-base font-semibold">{t`How to install`}</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>{t`Open the downloaded file: it is in the notifications or in the Downloads folder.`}</li>
              <li>{t`The app is not from Google Play, so the phone will ask for permission. Turn it on and go back. You can turn it off again afterwards.`}</li>
              <li>{t`Tap Install, open Motio and sign in with the same email and password as on the website.`}</li>
            </ol>
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              {t`The app tells you about new versions itself. While it is closed, notifications arrive with a delay of 15 minutes or more.`}
            </p>
          </>
        )}

        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          <Trans>
            Something does not work? Write to{' '}
            <a href={`mailto:${CONTACT}`} className="font-medium text-foreground underline underline-offset-4">{CONTACT}</a>.
          </Trans>
        </p>
        <AndroidLogoCredit className="mt-12 text-muted-foreground" />
      </main>
    </div>
  );
};

export default AndroidAppPage;
