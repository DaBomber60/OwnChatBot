/** Seasonal themes: date-based decorations, switched on or off together from Settings. Client-safe. */

/** Seasonal themes are all on (each in its own season) or all off. */
export type SeasonalThemeMode = 'on' | 'off';

export const SEASONAL_THEME_SETTING = 'seasonalTheme';

export const SEASONAL_THEME_OPTIONS: ReadonlyArray<{ value: SeasonalThemeMode; label: string }> = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

export type SeasonalThemeId = 'valentines' | 'easter' | 'halloween' | 'new-year' | 'christmas';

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

/** Whole days from that year's Easter Sunday: negative before it, 0 on the day. */
function daysFromEaster({ year, month, day }: CalendarDate): number {
  const easter = easterSunday(year);
  // UTC, so daylight saving changes don't skew the count.
  return (Date.UTC(year, month, day) - Date.UTC(year, easter.month, easter.day)) / 86_400_000;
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