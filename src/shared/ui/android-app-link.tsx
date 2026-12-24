import { t } from '@lingui/macro';
import { ANDROID_APP_PATH } from '@/shared/lib/androidApp';
import { AndroidLogo } from '@/shared/ui/android-logo';

/** A quiet way to the Android app, next to "Help". Opens in a new tab: the plan stays open. */
export const AndroidAppLink = () => (
  <a
    href={ANDROID_APP_PATH}
    target="_blank"
    rel="noreferrer"
    className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground underline-offset-4 hover:underline"
  >
    <AndroidLogo className="h-4 w-4" />
    {t`Android app`}
  </a>
);
