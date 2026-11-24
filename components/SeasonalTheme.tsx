import { createContext, useContext, useEffect, useId, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useRouter } from 'next/router';
import useSWR from 'swr';
import { fetcher } from '../lib/fetcher';
import { SEASONAL_THEME_SETTING, isChristmasThemeActive, parseSeasonalThemeMode } from '../lib/seasonalTheme';

const ChristmasThemeContext = createContext(false);

const neverChanges = () => () => {};
const currentMonth = () => new Date().getMonth();
// Pages are prerendered without a date, so the theme only appears once the client knows the month.
const noMonthOnServer = () => null;

/** Decides whether the December theme is on for the current page and draws the background snowfall. */
export function SeasonalThemeProvider({ children }: { children: ReactNode }) {
  const { pathname } = useRouter();
  const month = useSyncExternalStore(neverChanges, currentMonth, noMonthOnServer);
  const { data: settings } = useSWR<Record<string, string> | null>('/api/settings', fetcher);
  // Waits for settings so someone who turned the theme off never sees it flash on.
  const christmas = month !== null && !!settings
    && isChristmasThemeActive(parseSeasonalThemeMode(settings[SEASONAL_THEME_SETTING]), pathname, month);

  return (
    <ChristmasThemeContext.Provider value={christmas}>
      {christmas && <Snowfall />}
      {children}
    </ChristmasThemeContext.Provider>
  );
}

// --- Background snowfall ---

/** Seeded rather than Math.random so rendering stays pure and the flakes are the same on every load. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const FLAKES = (() => {
  const random = seededRandom(1225);
  return Array.from({ length: 48 }, () => ({
    '--x': `${(random() * 100).toFixed(2)}%`,
    '--size': `${(2 + random() * 3.5).toFixed(1)}px`,
    '--fall': `${(10 + random() * 14).toFixed(1)}s`,
    // Negative delays start each flake part-way down, so the screen isn't empty on load.
    '--delay': `${(-random() * 24).toFixed(1)}s`,
    '--drift': `${((random() - 0.5) * 90).toFixed(0)}px`,
    '--sway': `${(2.5 + random() * 3).toFixed(1)}s`,
    '--opacity': (0.35 + random() * 0.5).toFixed(2),
  }) as CSSProperties);
})();

function SnowflakeLayer({ className }: { className: string }) {
  return (
    <div className={`snowfall ${className}`} aria-hidden="true">
      {FLAKES.map((style, i) => <span key={i} className="snowflake" style={style} />)}
    </div>
  );
}

function Snowfall() {
  // Lets the layer sit behind page content (z-index -1) without disappearing under the body's background.
  useEffect(() => {
    document.body.classList.add('has-snowfall');
    return () => document.body.classList.remove('has-snowfall');
  }, []);

  return <SnowflakeLayer className="snowfall--page" />;
}

/**
 * Snowfall confined to its parent box, behind the box's content. Used for the chat box on phones, where the
 * box fills the screen; CSS shows it only there. The parent must be a stacking context (positioned with a z-index).
 */
export function BoxSnowfall() {
  const christmas = useContext(ChristmasThemeContext);
  return christmas ? <SnowflakeLayer className="snowfall--box" /> : null;
}

// --- Snow resting on the top edge of a box ---

const CAP_TILE_WIDTH = 240;
const CAP_HEIGHT = 24;
// Taller than the cap so the next row of tiles (whose top edge is solid snow) never bleeds into the bottom pixel.
const CAP_TILE_HEIGHT = CAP_HEIGHT + 16;

interface CapAnchor {
  x: number;
  y: number;
  drip?: { width: number; length: number };
}

/** Points along the snow's lower edge, right to left; the first and last match so tiles join seamlessly. */
const CAP_ANCHORS: CapAnchor[] = [
  { x: 240, y: 5 },
  { x: 222, y: 7 },
  { x: 204, y: 5, drip: { width: 7, length: 9 } },
  { x: 186, y: 6.5 },
  { x: 170, y: 4.5 },
  { x: 152, y: 6, drip: { width: 9, length: 14 } },
  { x: 132, y: 5 },
  { x: 114, y: 7 },
  { x: 98, y: 5.5, drip: { width: 6, length: 7 } },
  { x: 80, y: 6.5 },
  { x: 62, y: 4.5 },
  { x: 44, y: 6, drip: { width: 8, length: 11 } },
  { x: 26, y: 5 },
  { x: 12, y: 7 },
  { x: 0, y: 5 },
];

/** One tile of snow: a band with a wavy lower edge and rounded drips that flare out of it. */
function capTilePath(): string {
  const n = (value: number) => Number(value.toFixed(2));
  const first = CAP_ANCHORS[0]!;
  const parts = [`M0 0H${CAP_TILE_WIDTH}V${first.y}`];
  let px = first.x;
  let py = first.y;
  // Horizontal tangents at every point keep the edge smooth, including across tile seams.
  const curveTo = (x: number, y: number) => {
    const third = (px - x) / 3;
    parts.push(`C${n(px - third)} ${n(py)} ${n(x + third)} ${n(y)} ${n(x)} ${n(y)}`);
    px = x;
    py = y;
  };

  for (const anchor of CAP_ANCHORS.slice(1)) {
    const { x, y, drip } = anchor;
    if (!drip) {
      curveTo(x, y);
      continue;
    }
    const { width: w, length: l } = drip;
    const flare = w * 0.4;
    curveTo(x + w / 2 + flare, y);
    parts.push(
      `C${n(x + w / 2)} ${n(y)} ${n(x + w * 0.45)} ${n(y + l * 0.55)} ${n(x + w * 0.3)} ${n(y + l * 0.85)}`,
      `C${n(x + w * 0.225)} ${n(y + l)} ${n(x - w * 0.225)} ${n(y + l)} ${n(x - w * 0.3)} ${n(y + l * 0.85)}`,
      `C${n(x - w * 0.45)} ${n(y + l * 0.55)} ${n(x - w / 2)} ${n(y)} ${n(x - w / 2 - flare)} ${n(y)}`,
    );
    px = x - w / 2 - flare;
    py = y;
  }
  parts.push('Z');
  return parts.join('');
}

const CAP_PATH = capTilePath();

/**
 * Snow drooping over the top edge of its parent while the December theme is on; renders nothing otherwise.
 * Place it as the first child of a box with rounded corners (the parent must be positioned, or a `.card`).
 */
export function SnowCap() {
  const christmas = useContext(ChristmasThemeContext);
  const patternId = useId();
  if (!christmas) return null;

  return (
    <div className="snow-cap" aria-hidden="true">
      <svg width="100%" height={CAP_HEIGHT} focusable="false">
        <defs>
          <pattern id={patternId} width={CAP_TILE_WIDTH} height={CAP_TILE_HEIGHT} patternUnits="userSpaceOnUse">
            <path className="snow-cap-shade" d={CAP_PATH} transform="translate(0 1.5)" />
            <path className="snow-cap-snow" d={CAP_PATH} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
