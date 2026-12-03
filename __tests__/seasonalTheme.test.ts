import {
  LUNAR_NEW_YEAR_DAYS,
  activeSeasonalTheme,
  easterSunday,
  isChristmasDay,
  isChristmasEve,
  isLunarFireworksDay,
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

  it('shows Valentine\'s Day for the week leading up to February 14', () => {
    expect(activeSeasonalTheme('on', '/', date(1, 6))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(1, 7))).toBe('valentines');
    expect(activeSeasonalTheme('on', '/', date(1, 14))).toBe('valentines');
    expect(activeSeasonalTheme('on', '/', date(1, 15))).toBeNull();
  });

  it('shows Lunar New Year from New Year\'s Eve to the Lantern Festival, except on Valentine\'s Day', () => {
    // Lunar New Year 2027 is February 6; the Lantern Festival is February 20.
    expect(activeSeasonalTheme('on', '/', date(1, 4, 2027))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(1, 5, 2027))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 13, 2027))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 14, 2027))).toBe('valentines');
    expect(activeSeasonalTheme('on', '/', date(1, 15, 2027))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 20, 2027))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 21, 2027))).toBeNull();
  });

  it('hands the rest of Valentine\'s week back once the Lantern Festival is over, and runs into March', () => {
    // 2028: Lunar New Year is January 26, so the festival ends February 9.
    expect(activeSeasonalTheme('on', '/', date(0, 25, 2028))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 9, 2028))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(1, 10, 2028))).toBe('valentines');
    // 2026: Lunar New Year is February 17, so the festival runs to March 3.
    expect(activeSeasonalTheme('on', '/', date(1, 16, 2026))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(2, 3, 2026))).toBe('lunar-new-year');
    expect(activeSeasonalTheme('on', '/', date(2, 4, 2026))).toBeNull();
  });

  it('skips Lunar New Year in years missing from its table', () => {
    expect(activeSeasonalTheme('on', '/', date(1, 1, 2099))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(1, 10, 2099))).toBe('valentines');
  });

  it('shows Easter from Good Friday to Easter Monday', () => {
    // Easter Sunday 2026 is April 5.
    expect(activeSeasonalTheme('on', '/', date(3, 2))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(3, 3))).toBe('easter');
    expect(activeSeasonalTheme('on', '/', date(3, 6))).toBe('easter');
    expect(activeSeasonalTheme('on', '/', date(3, 7))).toBeNull();
  });

  it('carries the Easter window across the end of March', () => {
    // Easter Sunday 2029 is April 1, so Good Friday is March 30.
    expect(activeSeasonalTheme('on', '/', date(2, 29, 2029))).toBeNull();
    expect(activeSeasonalTheme('on', '/', date(2, 30, 2029))).toBe('easter');
    expect(activeSeasonalTheme('on', '/', date(3, 2, 2029))).toBe('easter');
    expect(activeSeasonalTheme('on', '/', date(3, 3, 2029))).toBeNull();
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

describe('Lunar New Year helpers', () => {
  it('lists every Lunar New Year\'s Day between January 21 and February 20', () => {
    for (const [year, monthDay] of Object.entries(LUNAR_NEW_YEAR_DAYS)) {
      expect(`${year}-${monthDay}` >= `${year}-01-21` && `${year}-${monthDay}` <= `${year}-02-20`).toBe(true);
    }
  });

  it('saves the fireworks for New Year\'s Eve, New Year\'s Day and the Lantern Festival', () => {
    expect(isLunarFireworksDay(date(1, 5, 2027))).toBe(true);
    expect(isLunarFireworksDay(date(1, 6, 2027))).toBe(true);
    expect(isLunarFireworksDay(date(1, 7, 2027))).toBe(false);
    expect(isLunarFireworksDay(date(1, 20, 2027))).toBe(true);
  });
});

describe('easterSunday', () => {
  it('matches published Western Easter dates, including the earliest and latest possible', () => {
    const MARCH = 2;
    const APRIL = 3;
    expect(easterSunday(2024)).toEqual({ month: MARCH, day: 31 });
    expect(easterSunday(2025)).toEqual({ month: APRIL, day: 20 });
    expect(easterSunday(2026)).toEqual({ month: APRIL, day: 5 });
    expect(easterSunday(2027)).toEqual({ month: MARCH, day: 28 });
    expect(easterSunday(2028)).toEqual({ month: APRIL, day: 16 });
    expect(easterSunday(2038)).toEqual({ month: APRIL, day: 25 });
    expect(easterSunday(2285)).toEqual({ month: MARCH, day: 22 });
  });
});

describe('Christmas helpers', () => {
  it('saves the sleigh for Christmas Eve and the presents for Christmas Day', () => {
    expect(isChristmasEve(date(11, 24))).toBe(true);
    expect(isChristmasEve(date(11, 25))).toBe(false);
    expect(isChristmasDay(date(11, 25))).toBe(true);
    expect(isChristmasDay(date(11, 24))).toBe(false);
    expect(isChristmasDay(date(0, 25))).toBe(false);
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