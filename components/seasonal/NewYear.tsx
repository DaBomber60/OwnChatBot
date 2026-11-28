import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, round, seededRandom } from './drawing';
import type { FireworkShow } from './Fireworks';

// New Year: December 31 to January 7, with fireworks on January 1. Styles are in styles/seasonal-new-year.css.

const GOLD = '#fbbf24';
const CHAMPAGNE = '#fde68a';
const VIOLET = '#a78bfa';
const PINK = '#f472b6';
const TEAL = '#2dd4bf';
const SILVER = '#e2e8f0';

// --- Falling confetti ---

const CONFETTI_COLORS = [GOLD, VIOLET, PINK, TEAL, SILVER, CHAMPAGNE];

export const CONFETTI = (() => {
  const random = seededRandom(2027);
  return Array.from({ length: 48 }, (_, i) => {
    // A mix of long strips and squarer flakes.
    const strip = random() < 0.4;
    const width = strip ? 3 : 5 + random() * 3;
    const height = strip ? 9 + random() * 5 : 4 + random() * 3;
    return {
      '--x': `${(random() * 100).toFixed(2)}%`,
      '--w': `${width.toFixed(1)}px`,
      '--h': `${height.toFixed(1)}px`,
      '--color': CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      '--fall': `${(9 + random() * 12).toFixed(1)}s`,
      // Negative delays start each piece part-way down, so the screen isn't empty on load.
      '--delay': `${(-random() * 21).toFixed(1)}s`,
      '--drift': `${((random() - 0.5) * 120).toFixed(0)}px`,
      '--sway': `${(2 + random() * 2.5).toFixed(1)}s`,
      '--spin': `${(1.2 + random() * 1.8).toFixed(1)}s`,
      '--axis-x': random().toFixed(2),
      '--axis-y': random().toFixed(2),
      '--opacity': (0.65 + random() * 0.3).toFixed(2),
    } as CSSProperties;
  });
})();

// --- New Year's Day fireworks ---

/** Spread over the viewport behind the page (or the chat box on phones). */
export const PAGE_FIREWORKS: readonly FireworkShow[] = [
  { x: '14%', y: '22%', color: GOLD, period: 5.2, delay: 0, reach: 70, rise: 160, tilt: 4 },
  { x: '80%', y: '15%', color: VIOLET, period: 6.1, delay: -2.1, reach: 80, rise: 180, tilt: -7 },
  { x: '47%', y: '36%', color: PINK, period: 5.7, delay: -3.6, reach: 60, rise: 150, tilt: 9 },
  { x: '90%', y: '50%', color: TEAL, period: 6.6, delay: -1.2, reach: 65, rise: 170, tilt: -3 },
  { x: '26%', y: '60%', color: SILVER, period: 5.9, delay: -4.4, reach: 75, rise: 160, tilt: 6 },
  { x: '64%', y: '72%', color: CHAMPAGNE, period: 6.3, delay: -5.2, reach: 55, rise: 140, tilt: -10 },
];

/** Around the edges of the home hero, clear of its title. */
export const HERO_FIREWORKS: readonly FireworkShow[] = [
  { x: '11%', y: '40%', color: GOLD, period: 4.6, delay: 0, reach: 46, rise: 90, tilt: 5 },
  { x: '88%', y: '32%', color: VIOLET, period: 5.3, delay: -1.8, reach: 52, rise: 100, tilt: -6 },
  { x: '24%', y: '74%', color: PINK, period: 5, delay: -3.1, reach: 40, rise: 80, tilt: 10 },
  { x: '76%', y: '70%', color: TEAL, period: 5.8, delay: -4, reach: 44, rise: 90, tilt: -2 },
];

// --- Tinsel and streamers on the top edge of a box ---

const SWAG_WIDTH = 120;
const SWAG_COUNT = CAP_STRIP_WIDTH / SWAG_WIDTH;
const HOOK_Y = 3;
/** Dark gold, gold, light gold and a few champagne glints. */
const TINSEL_COLORS = ['#b45309', '#f59e0b', '#fcd34d', '#fef3c7'];

/** One loop of tinsel hanging between two hooks: a cord fluffed out with short strands of foil. */
function tinselSwag(sag: number, seed: number, sparkleAt: number) {
  const random = seededRandom(seed);
  const controlY = HOOK_Y + 2 * sag;
  const pointAt = (t: number) => ({
    x: t * SWAG_WIDTH,
    y: (1 - t) ** 2 * HOOK_Y + 2 * (1 - t) * t * controlY + t ** 2 * HOOK_Y,
  });
  const strands = TINSEL_COLORS.map(() => [] as string[]);
  const samples = 90;
  for (let i = 0; i <= samples; i++) {
    const { x, y } = pointAt(i / samples);
    for (let k = 0; k < 4; k++) {
      const angle = random() * Math.PI * 2;
      const length = 2 + random() * 3.5;
      const sx = x + (random() - 0.5) * 4;
      const sy = y + (random() - 0.5) * 4;
      const shade = random();
      const color = shade < 0.25 ? 0 : shade < 0.6 ? 1 : shade < 0.9 ? 2 : 3;
      strands[color]!.push(
        `M${round(sx, 1)} ${round(sy, 1)}l${round(Math.cos(angle) * length, 1)} ${round(Math.sin(angle) * length, 1)}`,
      );
    }
  }
  return {
    cord: `M0 ${HOOK_Y}Q${SWAG_WIDTH / 2} ${controlY} ${SWAG_WIDTH} ${HOOK_Y}`,
    strands: strands.map(parts => parts.join('')),
    sparkle: pointAt(sparkleAt),
  };
}

/** Two slightly different loops, alternated so the garland doesn't look stamped out. */
const SWAGS = [tinselSwag(11, 31, 0.32), tinselSwag(9, 1231, 0.7)];

const HOOKS = Array.from({ length: SWAG_COUNT + 1 }, (_, i) => i * SWAG_WIDTH);

function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${round(cx + r * Math.cos(angle))} ${round(cy + r * Math.sin(angle))}`;
  });
  return `M${points.join('L')}Z`;
}

const HOOK_STARS = HOOKS.map(x => starPath(x, HOOK_Y + 3, 6, 2.6)).join('');

/** A curled ribbon hanging from a hook. */
function streamerPath(x: number, length: number, curlRight: boolean): string {
  const parts = [`M${x} ${HOOK_Y + 3}`];
  let side = curlRight ? 1 : -1;
  for (let drop = 0; drop < length; drop += 6) {
    parts.push(`q${3 * side} 3 0 6`);
    side = -side;
  }
  return parts.join('');
}

const STREAMER_COLORS = [VIOLET, PINK, TEAL, SILVER, GOLD];
const STREAMER_LENGTHS = [18, 24, 12, 18];
const STREAMERS = HOOKS.map((x, i) => ({
  d: streamerPath(x, STREAMER_LENGTHS[i % STREAMER_LENGTHS.length]!, i % 2 === 0),
  color: STREAMER_COLORS[i % STREAMER_COLORS.length]!,
}));

/** A four-pointed glint. */
function sparklePath(x: number, y: number, r: number): string {
  return `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
}

const TINSEL_SPARKLES = Array.from({ length: SWAG_COUNT }, (_, i) => {
  const { x, y } = SWAGS[i % SWAGS.length]!.sparkle;
  return sparklePath(round(x + i * SWAG_WIDTH), round(y - 1), 3.6);
});

/** Gold tinsel looped along the top edge of a box, with stars at the hooks and streamers hanging from them. */
export function Tinsel() {
  const id = useId();
  return (
    <>
      <svg className="tinsel-streamers" width="100%" height={CAP_HEIGHT} focusable="false">
        {STREAMERS.map(({ d, color }, i) => <path key={i} className="tinsel-streamer" d={d} stroke={color} />)}
      </svg>
      {/* Static, and separate from the moving parts so its shadow isn't redrawn every frame. */}
      <svg className="tinsel-garland" width="100%" height={CAP_HEIGHT} focusable="false">
        <defs>
          {SWAGS.map((swag, i) => (
            <g key={i} id={`${id}-swag-${i}`}>
              <path d={swag.cord} fill="none" stroke="#d97706" strokeWidth="3" />
              {swag.strands.map((d, shade) => (
                <path key={shade} d={d} fill="none" stroke={TINSEL_COLORS[shade]} strokeWidth="0.9" strokeLinecap="round" />
              ))}
            </g>
          ))}
        </defs>
        {Array.from({ length: SWAG_COUNT }, (_, i) => (
          <use key={i} href={`#${id}-swag-${i % SWAGS.length}`} x={i * SWAG_WIDTH} />
        ))}
        <path className="tinsel-stars" d={HOOK_STARS} />
      </svg>
      <svg className="tinsel-sparkles" width="100%" height={CAP_HEIGHT} focusable="false">
        {TINSEL_SPARKLES.map((d, i) => <path key={i} className="tinsel-sparkle" d={d} />)}
      </svg>
    </>
  );
}

// --- Home page extras ---

const YEAR_SPARKLES = [
  { left: '-12%', top: '30%', size: 12, delay: 0 },
  { left: '106%', top: '18%', size: 14, delay: -1.1 },
  { left: '24%', top: '-18%', size: 8, delay: -0.6 },
  { left: '80%', top: '100%', size: 9, delay: -1.7 },
  { left: '58%', top: '-24%', size: 7, delay: -2.2 },
].map(({ left, top, size, delay }) => ({ left, top, '--size': `${size}px`, '--delay': `${delay}s` }) as CSSProperties);

/** The year being welcomed, in shimmering gold with glints around it. Sits above the hero's title. */
export function HeroYear({ year }: { year: number }) {
  return (
    <div className="new-year-year" aria-hidden="true">
      <span className="new-year-year-text">{year}</span>
      {YEAR_SPARKLES.map((style, i) => <span key={i} className="new-year-sparkle" style={style} />)}
    </div>
  );
}

export function PartyHat() {
  return (
    <svg className="party-hat" viewBox="0 0 32 40" aria-hidden="true" focusable="false">
      <path className="party-hat-cone" d="M5 33L16 5L27 33Q16 37.5 5 33Z" />
      <circle className="party-hat-dot party-hat-dot--gold" cx="13" cy="27" r="1.9" />
      <circle className="party-hat-dot party-hat-dot--pink" cx="19.5" cy="21.5" r="1.7" />
      <circle className="party-hat-dot party-hat-dot--teal" cx="14.5" cy="16" r="1.4" />
      <circle className="party-hat-dot party-hat-dot--teal" cx="21" cy="30" r="1.7" />
      <path className="party-hat-trim" d="M4 31Q16 36 28 31L28 34.5Q16 39.5 4 34.5Z" />
      <circle className="party-hat-pompom" cx="16" cy="5" r="3.8" />
    </svg>
  );
}
