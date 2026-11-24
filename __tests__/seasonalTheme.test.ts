import { isChristmasThemeActive, parseSeasonalThemeMode } from '../lib/seasonalTheme';

const NOVEMBER = 10;
const DECEMBER = 11;
const JANUARY = 0;

describe('isChristmasThemeActive', () => {
  it('turns on automatically in December only', () => {
    expect(isChristmasThemeActive('auto', '/', DECEMBER)).toBe(true);
    expect(isChristmasThemeActive('auto', '/', NOVEMBER)).toBe(false);
    expect(isChristmasThemeActive('auto', '/', JANUARY)).toBe(false);
  });

  it('applies to the themed pages, including dynamic routes, and nowhere else', () => {
    for (const page of ['/chat', '/chat/[id]', '/personas', '/characters', '/lorebooks', '/lorebooks/[id]']) {
      expect(isChristmasThemeActive('auto', page, DECEMBER)).toBe(true);
    }
    expect(isChristmasThemeActive('auto', '/settings', DECEMBER)).toBe(false);
    expect(isChristmasThemeActive('on', '/import', DECEMBER)).toBe(false);
  });

  it('follows the setting: always on, or off even in December', () => {
    expect(isChristmasThemeActive('on', '/characters', NOVEMBER)).toBe(true);
    expect(isChristmasThemeActive('off', '/characters', DECEMBER)).toBe(false);
  });
});

describe('parseSeasonalThemeMode', () => {
  it('treats a missing or unknown value as automatic', () => {
    expect(parseSeasonalThemeMode(undefined)).toBe('auto');
    expect(parseSeasonalThemeMode('true')).toBe('auto');
    expect(parseSeasonalThemeMode('off')).toBe('off');
  });
});
