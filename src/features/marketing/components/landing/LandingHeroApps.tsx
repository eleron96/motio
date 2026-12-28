import { t } from '@lingui/macro';
import { offersAndroidApp } from '@/shared/lib/androidApp';
import { offersIosApp } from '@/shared/lib/iosApp';
import { useLocaleStore } from '@/shared/store/localeStore';
import { AndroidLogo } from '@/shared/ui/android-logo';
import { AppStoreBadge } from '@/shared/ui/app-store-badge';

/** The phone apps under the main buttons: the App Store badge first, as Apple asks. */
export const LandingHeroApps = () => {
  const locale = useLocaleStore((state) => state.locale);
  const ios = offersIosApp();
  const android = offersAndroidApp();
  if (!ios && !android) return null;
  return (
    <div className="mt-5 flex flex-col items-center justify-center gap-x-6 gap-y-2.5 text-sm text-slate-500 sm:flex-row">
      {ios && <AppStoreBadge locale={locale} />}
      {android && (
        <a href="#android" className="inline-flex items-center gap-2 py-2.5 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900">
          <AndroidLogo className="h-5 w-5" />
          {t`New: Motio for Android`}
        </a>
      )}
    </div>
  );
};
