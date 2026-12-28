import { t } from '@lingui/macro';
import badgeDe from '@/shared/assets/app-store/badge-de.svg';
import badgeEn from '@/shared/assets/app-store/badge-en.svg';
import badgeRu from '@/shared/assets/app-store/badge-ru.svg';
import { cn } from '@/shared/lib/classNames';
import { IOS_APP_STORE_URL } from '@/shared/lib/iosApp';
import type { Locale } from '@/shared/lib/locale';

const BADGE_BY_LOCALE: Record<Locale, string> = { en: badgeEn, ru: badgeRu, de: badgeDe };

/**
 * Apple's own artwork, as downloaded. Its rules: one badge per page, before the badges
 * of other platforms, at least 40 px high with 10 px of free space around it, never
 * redrawn, recoloured or animated. A page that shows it shows `AppStoreCredit` too.
 * https://developer.apple.com/app-store/marketing/guidelines/
 */
export const AppStoreBadge = ({ locale, className }: { locale: Locale; className?: string }) => (
  <a href={IOS_APP_STORE_URL} className={cn('inline-flex shrink-0', className)}>
    <img src={BADGE_BY_LOCALE[locale]} alt={t`Download on the App Store`} width={120} height={40} className="block h-10 w-auto" />
  </a>
);

/** The wording is Apple's. */
export const AppStoreCredit = ({ className }: { className?: string }) => (
  <p className={cn('text-xs leading-relaxed', className)}>
    {t`Apple, the Apple logo, iPhone and App Store are trademarks of Apple Inc., registered in the U.S. and other countries.`}
  </p>
);
