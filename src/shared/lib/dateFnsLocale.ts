import { format, formatDistanceToNow, parseISO } from 'date-fns';
import type { Locale as DateFnsLocale } from 'date-fns';
import { de, enUS, ru } from 'date-fns/locale';
import { resolveLocaleFromLanguages, type Locale } from '@/shared/lib/locale';

const DATE_FNS_LOCALES: Record<Locale, DateFnsLocale> = { en: enUS, ru, de };

export const resolveDateFnsLocale = (locale: Locale): DateFnsLocale => DATE_FNS_LOCALES[locale];

/**
 * "5 minutes ago" / "in 30 days" for an ISO timestamp, in the interface language.
 * Throws a RangeError for a string that is not a date, like date-fns itself.
 */
export const formatTimeAgo = (isoDate: string, locale: Locale): string => (
  formatDistanceToNow(parseISO(isoDate), { addSuffix: true, locale: resolveDateFnsLocale(locale) })
);

/**
 * A calendar day as day and month in the interface language:
 * "November 24" / "24 ноября" / "24. November".
 */
export const formatDayAndMonth = (isoDate: string, locale: Locale): string => (
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(parseISO(isoDate))
);

/** A full date in words: "December 23, 2026" / "23 декабря 2026 г." / "23. Dezember 2026". */
export const formatLongDate = (isoDate: string, locale: Locale): string => (
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(parseISO(isoDate))
);

interface ShortDatePatterns {
  /** "Dec 23" */
  day: string;
  /** "Dec 23, 2026" */
  dayWithYear: string;
  /** Both ends of a range inside one month: "Dec 23" and "28, 2026". */
  sameMonthStart: string;
  sameMonthEnd: string;
}

const SHORT_DATE_PATTERNS: Record<Locale, ShortDatePatterns> = {
  en: { day: 'MMM d', dayWithYear: 'MMM d, yyyy', sameMonthStart: 'MMM d', sameMonthEnd: 'd, yyyy' },
  ru: { day: 'd MMM', dayWithYear: 'd MMM yyyy', sameMonthStart: 'd', sameMonthEnd: 'd MMM yyyy' },
  de: { day: 'd. MMM', dayWithYear: 'd. MMM yyyy', sameMonthStart: 'd.', sameMonthEnd: 'd. MMM yyyy' },
};

/**
 * date-fns patterns for a short date in the order its language writes it:
 * "Dec 23" / "23 дек." / "23. Dez.". date-fns translates the month's name but
 * keeps the order of the pattern, so one pattern for every language is wrong.
 */
export const getShortDatePatterns = (dateLocale?: DateFnsLocale): ShortDatePatterns => (
  SHORT_DATE_PATTERNS[resolveLocaleFromLanguages(dateLocale && [dateLocale.code])]
);

const RU_WEEKDAY_SHORT_BY_INDEX: Record<number, string> = {
  0: 'Вс',
  1: 'Пн',
  2: 'Вт',
  3: 'Ср',
  4: 'Чт',
  5: 'Пт',
  6: 'Сб',
};

export const formatWeekdayLabel = (
  date: Date,
  locale: Locale,
  options?: {
    style?: 'narrow' | 'short' | 'abbreviated';
    dateLocale?: DateFnsLocale;
  },
): string => {
  if (locale === 'ru') {
    return RU_WEEKDAY_SHORT_BY_INDEX[date.getDay()];
  }

  const style = options?.style ?? 'short';
  const token = style === 'narrow'
    ? 'EEEEE'
    : style === 'abbreviated'
      ? 'EEE'
      : 'EE';

  return format(date, token, { locale: options?.dateLocale ?? resolveDateFnsLocale(locale) });
};
