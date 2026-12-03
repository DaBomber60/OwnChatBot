/** Seasonal themes: date-based decorations, switched on or off together from Settings. Client-safe. */

/** Seasonal themes are all on (each in its own season) or all off. */
export type SeasonalThemeMode = 'on' | 'off';

export const SEASONAL_THEME_SETTING = 'seasonalTheme';

export const SEASONAL_THEME_OPTIONS: ReadonlyArray<{ value: SeasonalThemeMode; label: string }> = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

export type SeasonalThemeId = 'lunar-new-year' | 'valentines' | 'easter' | 'halloween' | 'new-year' | 'christmas';

/** A date on the device's local calendar. `month` is a JavaScript month index (0 = January). */
export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

interface SeasonalThemeDefinition {
  id: SeasonalThemeId;
  inSeason: (today: CalendarDate) => boolean;
}

/** Router pathnames (Next's `router.pathname`, with route params unfilled) that get seasonal themes. */
export const SEASONAL_THEME_PAGES: ReadonlySet<string> = new Set([
  '/',
  '/chat',
  '/chat/[id]',
  '/personas',
  '/characters',
  '/lorebooks',
  '/lorebooks/[id]',
]);

/** Checked in order; the first theme in season wins. */
export const SEASONAL_THEMES: ReadonlyArray<SeasonalThemeDefinition> = [
  // New Year's Eve to the Lantern Festival. Ahead of Valentine's Day where they overlap, except on February 14.
  {
    id: 'lunar-new-year',
    inSeason: today => {
      const offset = daysFromLunarNewYear(today);
      return offset !== null && offset >= -1 && offset <= 14 && !(today.month === 1 && today.day === 14);
    },
  },
  { id: 'valentines', inSeason: ({ month, day }) => month === 1 && day >= 7 && day <= 14 },
  // Good Friday to Easter Monday
  { id: 'easter', inSeason: today => { const offset = daysFromEaster(today); return offset >= -2 && offset <= 1; } },
  { id: 'halloween', inSeason: ({ month, day }) => month === 9 && day >= 24 },
  // Ahead of Christmas so New Year's Eve gets the New Year theme.
  { id: 'new-year', inSeason: ({ month, day }) => (month === 11 && day === 31) || (month === 0 && day <= 7) },
  { id: 'christmas', inSeason: ({ month }) => month === 11 },
];

/**
 * Western (Gregorian) Easter Sunday for a year, by the anonymous Gregorian "computus" (Meeus/Jones/Butcher).
 * `month` is a JavaScript month index: 2 (March) or 3 (April).
 */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return { month: Math.floor(n / 31) - 1, day: (n % 31) + 1 };
}

/** Whole days from a date to another day of its year (`month` is a JavaScript month index): negative before it. */
function daysBetween({ year, month, day }: CalendarDate, to: { month: number; day: number }): number {
  // UTC, so daylight saving changes don't skew the count.
  return (Date.UTC(year, month, day) - Date.UTC(year, to.month, to.day)) / 86_400_000;
}

/** Whole days from that year's Easter Sunday: negative before it, 0 on the day. */
function daysFromEaster(today: CalendarDate): number {
  return daysBetween(today, easterSunday(today.year));
}

/**
 * Lunar New Year's Day (the first day of the Chinese lunisolar year) by Gregorian year, as "MM-DD". The lunisolar
 * calendar follows astronomical new moons, so these come from published tables rather than a formula. Extend the
 * table to keep the theme going after the last year listed.
 */
export const LUNAR_NEW_YEAR_DAYS: Readonly<Record<number, string>> = {
  2025: '01-29', 2026: '02-17', 2027: '02-06', 2028: '01-26', 2029: '02-13',
  2030: '02-03', 2031: '01-23', 2032: '02-11', 2033: '01-31', 2034: '02-19',
  2035: '02-08', 2036: '01-28', 2037: '02-15', 2038: '02-04', 2039: '01-24',
  2040: '02-12', 2041: '02-01', 2042: '01-22', 2043: '02-10', 2044: '01-30',
  2045: '02-17', 2046: '02-06', 2047: '01-26', 2048: '02-14', 2049: '02-02',
  2050: '01-23', 2051: '02-11', 2052: '02-01', 2053: '02-19', 2054: '02-08',
  2055: '01-28', 2056: '02-15', 2057: '02-04', 2058: '01-24', 2059: '02-12',
  2060: '02-02',
};

/**
 * Whole days from that year's Lunar New Year's Day (negative before it), or null for years missing from the table.
 * It always falls between January 21 and February 20, so the whole festival is in the same Gregorian year.
 */
function daysFromLunarNewYear(today: CalendarDate): number | null {
  const date = LUNAR_NEW_YEAR_DAYS[today.year];
  if (!date) return null;
  const [month, day] = date.split('-').map(Number) as [number, number];
  return daysBetween(today, { month: month - 1, day });
}

/** Fireworks join the Lunar New Year theme on New Year's Eve, New Year's Day and the Lantern Festival. */
export function isLunarFireworksDay(today: CalendarDate): boolean {
  const offset = daysFromLunarNewYear(today);
  return offset === -1 || offset === 0 || offset === 14;
}

/** Santa's sleigh joins the Christmas theme on Christmas Eve. */
export function isChristmasEve({ month, day }: CalendarDate): boolean {
  return month === 11 && day === 24;
}

/** Floating presents join the Christmas theme on Christmas Day. */
export function isChristmasDay({ month, day }: CalendarDate): boolean {
  return month === 11 && day === 25;
}

/** Fireworks join the New Year theme on New Year's Day. */
export function isNewYearsDay({ month, day }: CalendarDate): boolean {
  return month === 0 && day === 1;
}

/** The year being welcomed: next year on New Year's Eve, the current year in January. */
export function welcomedYear({ year, month }: CalendarDate): number {
  return month === 11 ? year + 1 : year;
}

/** Only an explicit "off" turns themes off; missing and older saved values ('auto', 'on') mean on. */
export function parseSeasonalThemeMode(value: unknown): SeasonalThemeMode {
  return value === 'off' ? 'off' : 'on';
}

/** The theme to show on a page on the given date, or null for none. */
export function activeSeasonalTheme(mode: SeasonalThemeMode, pathname: string, today: CalendarDate): SeasonalThemeId | null {
  if (mode === 'off' || !SEASONAL_THEME_PAGES.has(pathname)) return null;
  return SEASONAL_THEMES.find(theme => theme.inSeason(today))?.id ?? null;
}