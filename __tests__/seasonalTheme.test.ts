import {
  activeSeasonalTheme,
  isNewYearsDay,
  parseSeasonalThemeMode,
  welcomedYear,
  type CalendarDate,
} from '../lib/seasonalTheme';

const date = (month: number, day: number, year = 2026): CalendarDate => ({ year, month, day });
const DECEMBER_1 = date(11, 1);

describe('activeSeasonalTheme', () => {
  it('shows Christmas through December 30, then New Year from December 31 to January 7', () => {
    expect(activeSeasonalTheme('on', '/', date(10, 30))).toBeNull();
    expect(activeSeasonalTheme('on', '/', DECEMBER_1)).toBe('christmas');
    expect(activeSeasonalTheme('on', '/', date(11, 30))).toBe('christmas');
    expect(activeSeasonalTheme('on', '/', date(11, 31))).toBe('new-year');
    expect(activeSeasonalTheme('on', '/', date(0, 1))).toBe('new-year');
    expect(activeSeasonalTheme('on', '/', date(0, 7))).toBe('new-year');
    expect(activeSeasonalTheme('on', '/', date(0, 8))).toBeNull();
  });

  it('shows Halloween for the last week of October', () => {
    expect(activeSeasonalTheme('on', '/', date(9, 23))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(9, 24))).toBe('halloween');
    expect(activeSeasonalTheme('on', '/', date(9, 31))).toBe('halloween');
    expect(activeSeasonalTheme('on', '/', date(10, 1))).toBeNull();
  });

  it('applies to the themed pages, including dynamic routes, and nowhere else', () => {
    for (const page of ['/chat', '/chat/[id]', '/personas', '/characters', '/lorebooks', '/lorebooks/[id]']) {
      expect(activeSeasonalTheme('on', page, DECEMBER_1)).toBe('christmas');
    }
    expect(activeSeasonalTheme('on', '/settings', DECEMBER_1)).toBeNull();
  });

  it('stays off all year when seasonal themes are off', () => {
    expect(activeSeasonalTheme('off', '/characters', DECEMBER_1)).toBeNull();
    expect(activeSeasonalTheme('off', '/characters', date(0, 1))).toBeNull();
  });
});

describe('New Year helpers', () => {
  it('saves the fireworks for New Year\'s Day', () => {
    expect(isNewYearsDay(date(11, 31))).toBe(false);
    expect(isNewYearsDay(date(0, 1))).toBe(true);
    expect(isNewYearsDay(date(0, 2))).toBe(false);
  });

  it('welcomes next year on New Year\'s Eve and the current year in January', () => {
    expect(welcomedYear(date(11, 31, 2026))).toBe(2027);
    expect(welcomedYear(date(0, 5, 2027))).toBe(2027);
  });
});

describe('parseSeasonalThemeMode', () => {
  it('treats anything but an explicit "off" as on, including older saved values', () => {
    expect(parseSeasonalThemeMode(undefined)).toBe('on');
    expect(parseSeasonalThemeMode('auto')).toBe('on');
    expect(parseSeasonalThemeMode('on')).toBe('on');
    expect(parseSeasonalThemeMode('off')).toBe('off');
  });
});