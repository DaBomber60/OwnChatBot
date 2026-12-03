import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter } from 'next/router';
import useSWR from 'swr';
import { fetcher } from '../lib/fetcher';
import {
  SEASONAL_THEME_SETTING,
  activeSeasonalTheme,
  isChristmasDay,
  isChristmasEve,
  isLunarFireworksDay,
  isNewYearsDay,
  parseSeasonalThemeMode,
  welcomedYear,
  type CalendarDate,
  type SeasonalThemeId,
} from '../lib/seasonalTheme';
import { FallingLayer } from './seasonal/FallingLayer';
import { Fireworks } from './seasonal/Fireworks';
import { Holly, Present, PRESENTS, SantaHat, SantaSleigh, SNOWFLAKES, SnowDrift } from './seasonal/Christmas';
import { CONFETTI, HeroYear, NEW_YEAR_FIREWORK_COLORS, PartyHat, Tinsel } from './seasonal/NewYear';
import { Bats, Bunting, Candles, Cobwebs, JackOLantern, LEAVES, WitchHat } from './seasonal/Halloween';
import { BunnyEars, EasterGrass, PETALS } from './seasonal/Easter';
import { CupidArrow, FLOATING_HEARTS, HeartGarland, Rose } from './seasonal/Valentines';
import { LUCKY_COINS, LUNAR_FIREWORK_COLORS, Lanterns, RedEnvelope } from './seasonal/LunarNewYear';

// Each theme draws its own pieces (components/seasonal/<Theme>.tsx); the components below place them on the page.

interface ActiveSeasonalTheme {
  id: SeasonalThemeId;
  today: CalendarDate;
}

const SeasonalThemeContext = createContext<ActiveSeasonalTheme | null>(null);

/** The seasonal theme showing on the current page, or null. */
export function useSeasonalTheme(): SeasonalThemeId | null {
  return useContext(SeasonalThemeContext)?.id ?? null;
}

/** Re-reads the date just after each midnight, so an open tab switches themes (and starts the fireworks) on time. */
function subscribeToMidnight(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, midnight.getTime() - now.getTime() + 500);
  };
  schedule();
  return () => clearTimeout(timer);
}

// A string so the snapshot stays equal until the date changes.
const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
};
// Pages are prerendered without a date, so themes only appear once the client knows the date.
const noDateOnServer = () => null;

/**
 * Picks the seasonal theme for the current page, marks `<html data-seasonal-theme>` so CSS can restyle shared
 * pieces (spinner, buttons), and draws the theme's moving backdrop.
 */
export function SeasonalThemeProvider({ children }: { children: ReactNode }) {
  const { pathname } = useRouter();
  const dateKey = useSyncExternalStore(subscribeToMidnight, todayKey, noDateOnServer);
  const { data: settings } = useSWR<Record<string, string> | null>('/api/settings', fetcher);
  // Waits for settings so someone who turned themes off never sees one flash on.
  const mode = settings ? parseSeasonalThemeMode(settings[SEASONAL_THEME_SETTING]) : null;

  const active = useMemo<ActiveSeasonalTheme | null>(() => {
    if (!dateKey || !mode) return null;
    const [year, month, day] = dateKey.split('-').map(Number) as [number, number, number];
    const today = { year, month, day };
    const id = activeSeasonalTheme(mode, pathname, today);
    return id ? { id, today } : null;
  }, [dateKey, mode, pathname]);

  const themeId = active?.id;
  useEffect(() => {
    if (!themeId) return;
    const root = document.documentElement;
    root.dataset.seasonalTheme = themeId;
    return () => { delete root.dataset.seasonalTheme; };
  }, [themeId]);

  return (
    <SeasonalThemeContext.Provider value={active}>
      {active && <SeasonalBackdrop theme={active} onHome={pathname === '/'} />}
      {children}
    </SeasonalThemeContext.Provider>
  );
}

/** Moving decorations behind the whole page. */
function SeasonalBackdrop({ theme, onHome }: { theme: ActiveSeasonalTheme; onHome: boolean }) {
  // Lets the layers sit behind page content (z-index -1) without disappearing under the body's background.
  useEffect(() => {
    document.body.classList.add('has-seasonal-backdrop');
    return () => document.body.classList.remove('has-seasonal-backdrop');
  }, []);

  return <MovingLayers theme={theme} placement="page" onHome={onHome} />;
}

/**
 * Moving decorations confined to their parent box, behind the box's content. Used for the chat box on phones,
 * where the box fills the screen; CSS shows them only there. The parent must be a stacking context (positioned
 * with a z-index).
 */
export function SeasonalBoxLayer() {
  const theme = useContext(SeasonalThemeContext);
  return theme ? <MovingLayers theme={theme} placement="box" onHome={false} /> : null;
}

interface MovingLayersProps {
  theme: ActiveSeasonalTheme;
  placement: 'page' | 'box';
  onHome: boolean;
}

function MovingLayers({ theme, placement, onHome }: MovingLayersProps) {
  switch (theme.id) {
    case 'christmas':
      return (
        <>
          {isChristmasEve(theme.today) && <SantaSleigh placement={placement} />}
          {isChristmasDay(theme.today) && (
            <FallingLayer pieces={PRESENTS} pieceClassName="present" placement={placement}>
              <Present />
            </FallingLayer>
          )}
          <FallingLayer pieces={SNOWFLAKES} pieceClassName="snowflake" placement={placement} />
        </>
      );
    case 'new-year':
      return (
        <>
          {/* The home page has its fireworks in the hero instead. */}
          {isNewYearsDay(theme.today) && !onHome && <Fireworks palette={NEW_YEAR_FIREWORK_COLORS} placement={placement} />}
          <FallingLayer pieces={CONFETTI} pieceClassName="confetti" placement={placement} />
        </>
      );
    case 'halloween':
      return (
        <>
          <Bats placement={placement} />
          <FallingLayer pieces={LEAVES} pieceClassName="leaf" placement={placement} />
        </>
      );
    case 'easter':
      return <FallingLayer pieces={PETALS} pieceClassName="petal" placement={placement} />;
    case 'valentines':
      return <FallingLayer pieces={FLOATING_HEARTS} pieceClassName="floating-heart" placement={placement} />;
    case 'lunar-new-year':
      return (
        <>
          {isLunarFireworksDay(theme.today) && !onHome && (
            <Fireworks palette={LUNAR_FIREWORK_COLORS} placement={placement} />
          )}
          <FallingLayer pieces={LUCKY_COINS} pieceClassName="lucky-coin" placement={placement} />
        </>
      );
  }
}

/**
 * Decorates the top edge of its parent: snow and fairy lights at Christmas, tinsel at New Year, bunting at
 * Halloween (plus cobwebs in the top corners, behind the content), eggs in Easter grass at Easter, a garland of
 * hearts for Valentine's Day and red lanterns at Lunar New Year. Renders nothing outside a theme. Place it as the
 * first child of a box with rounded corners (the parent must be positioned, or a `.card`).
 */
export function SeasonalCap() {
  const theme = useSeasonalTheme();
  if (!theme) return null;
  return (
    <>
      <div className={`seasonal-cap seasonal-cap--${theme}`} aria-hidden="true">
        {theme === 'christmas' && <SnowDrift />}
        {theme === 'new-year' && <Tinsel />}
        {theme === 'halloween' && <Bunting />}
        {theme === 'easter' && <EasterGrass />}
        {theme === 'valentines' && <HeartGarland />}
        {theme === 'lunar-new-year' && <Lanterns />}
      </div>
      {theme === 'halloween' && (
        <div className="seasonal-corners" aria-hidden="true">
          <Cobwebs />
        </div>
      )}
    </>
  );
}

/**
 * Extras for the home page's hero: holly at Christmas; at New Year, the year in gold (in the flow, above the
 * title) and fireworks on New Year's Day; candles and a jack-o'-lantern at Halloween; a rose at Valentine's Day;
 * and fireworks on Lunar New Year's key days. Place it right after the hero's SeasonalCap.
 */
export function SeasonalHeroOrnament() {
  const theme = useContext(SeasonalThemeContext);
  switch (theme?.id) {
    case 'christmas':
      return <Holly />;
    case 'new-year':
      return (
        <>
          {isNewYearsDay(theme.today) && <Fireworks palette={NEW_YEAR_FIREWORK_COLORS} placement="hero" />}
          <HeroYear year={welcomedYear(theme.today)} />
        </>
      );
    case 'halloween':
      return (
        <>
          <Candles />
          <JackOLantern />
        </>
      );
    case 'valentines':
      return <Rose />;
    case 'lunar-new-year':
      return isLunarFireworksDay(theme.today) ? <Fireworks palette={LUNAR_FIREWORK_COLORS} placement="hero" /> : null;
    default:
      return null;
  }
}

/**
 * Dresses an avatar for the season (a Santa hat, party hat, witch hat, bunny ears, Cupid's arrow or a red envelope);
 * renders the avatar unchanged otherwise.
 */
export function SeasonalAvatarAccessory({ children }: { children: ReactNode }) {
  const theme = useSeasonalTheme();
  if (!theme) return children;
  return (
    <span className="seasonal-accessory-host">
      {children}
      {theme === 'christmas' && <SantaHat />}
      {theme === 'new-year' && <PartyHat />}
      {theme === 'halloween' && <WitchHat />}
      {theme === 'easter' && <BunnyEars />}
      {theme === 'valentines' && <CupidArrow />}
      {theme === 'lunar-new-year' && <RedEnvelope />}
    </span>
  );
}