/** Seasonal decorations (currently the December snow theme). Client-safe. */

export type SeasonalThemeMode = 'auto' | 'on' | 'off';

export const SEASONAL_THEME_SETTING = 'seasonalTheme';

export const SEASONAL_THEME_OPTIONS: ReadonlyArray<{ value: SeasonalThemeMode; label: string }> = [
  { value: 'auto', label: 'Snow in December' },
  { value: 'on', label: 'Always on' },
  { value: 'off', label: 'Off' },
];

/** Router pathnames (Next's `router.pathname`, with route params unfilled) that get the snow theme. */
export const CHRISTMAS_THEME_PAGES: ReadonlySet<string> = new Set([
  '/',
  '/chat',
  '/chat/[id]',
  '/personas',
  '/characters',
  '/lorebooks',
  '/lorebooks/[id]',
]);

export function parseSeasonalThemeMode(value: unknown): SeasonalThemeMode {
  return value === 'on' || value === 'off' ? value : 'auto';
}

/** `month` is a JavaScript month index (0 = January), taken from the device's local date. */
export function isChristmasThemeActive(mode: SeasonalThemeMode, pathname: string, month: number): boolean {
  if (mode === 'off' || !CHRISTMAS_THEME_PAGES.has(pathname)) return false;
  return mode === 'on' || month === 11;
}
