import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, round, seededRandom } from './drawing';

// Easter: Good Friday to Easter Monday. Styles are in styles/seasonal-easter.css.

// --- Falling sakura petals ---

const PETAL_COLORS = ['#fbcfe8', '#fce7f3', '#f9a8d4', '#ffe4e6', '#fdf2f8'];

/** Loose petals rather than whole blossoms, drifting slowly and turning over as they fall. */
export const PETALS = (() => {
  const random = seededRandom(405);
  return Array.from({ length: 30 }, (_, i) => ({
    '--x': `${(random() * 100).toFixed(2)}%`,
    '--size': `${(7 + random() * 5).toFixed(1)}px`,
    '--color': PETAL_COLORS[i % PETAL_COLORS.length],
    '--fall': `${(14 + random() * 10).toFixed(1)}s`,
    // Negative delays start each petal part-way down, so the screen isn't empty on load.
    '--delay': `${(-random() * 24).toFixed(1)}s`,
    '--drift': `${((random() - 0.5) * 180).toFixed(0)}px`,
    '--sway': `${(2.8 + random() * 2.2).toFixed(1)}s`,
    '--sway-distance': `${(18 + random() * 22).toFixed(0)}px`,
    '--spin': `${(3 + random() * 3).toFixed(1)}s`,
    '--axis-x': random().toFixed(2),
    '--axis-y': random().toFixed(2),
    '--opacity': (0.55 + random() * 0.3).toFixed(2),
  }) as CSSProperties);
})();

// --- Eggs nestled in Easter grass along the top edge of a box ---

const GRASS_TILE_WIDTH = 240;
const GRASS_TILE_OFFSETS = Array.from({ length: CAP_STRIP_WIDTH / GRASS_TILE_WIDTH }, (_, i) => i * GRASS_TILE_WIDTH);
const GRASS_BAND = 4;
const GRASS_COLORS = ['#4ade80', '#86efac', '#bbf7d0', '#6ee7b7'];

/** Curling strands of shredded-paper grass hanging from the band along the top, one path per colour. */
function grassStrands(seed: number, count: number, minLength: number, maxLength: number): string[] {
  const random = seededRandom(seed);
  const byColor = GRASS_COLORS.map(() => [] as string[]);
  for (let i = 0; i < count; i++) {
    const x = random() * GRASS_TILE_WIDTH;
    const y = 1 + random() * (GRASS_BAND - 1);
    const length = minLength + random() * (maxLength - minLength);
    // Radians either side of straight down
    const lean = (random() - 0.5) * 0.9;
    const dx = Math.sin(lean) * length;
    const dy = Math.cos(lean) * length;
    const curl = (random() - 0.5) * 6;
    byColor[Math.floor(random() * GRASS_COLORS.length)]!.push(
      `M${round(x, 1)} ${round(y, 1)}q${round(dx / 2 + curl, 1)} ${round(dy / 2, 1)} ${round(dx, 1)} ${round(dy, 1)}`,
    );
  }
  return byColor.map(parts => parts.join(''));
}

/** Behind the eggs, and a shorter, sparser layer in front of them, so the eggs sit in the grass. */
const BACK_GRASS = grassStrands(331, 110, 5, 12);
const FRONT_GRASS = grassStrands(417, 50, 3, 8);

/** An egg centred on (0, 0), 18 tall, widest below the middle. */
const EGG = 'M0 -9C4.6 -9 7 -2.5 7 2.2C7 6.4 4 9 0 9C-4 9 -7 6.4 -7 2.2C-7 -2.5 -4.6 -9 0 -9Z';
const EGG_COLORS = ['#fbcfe8', '#ddd6fe', '#a7f3d0', '#fef08a', '#bae6fd', '#fed7aa'];
const EGG_TRIMS = ['#f472b6', '#a78bfa', '#34d399', '#facc15', '#38bdf8', '#fb923c'];
const EGG_PATTERNS = ['zigzag', 'dots', 'stripes'] as const;
type EggPattern = (typeof EGG_PATTERNS)[number];

interface Egg {
  x: number;
  y: number;
  tilt: number;
  scale: number;
  fill: string;
  trim: string;
  pattern: EggPattern;
}

const EGGS: readonly Egg[] = (() => {
  const random = seededRandom(2026);
  const eggs: Egg[] = [];
  let x = 30 + random() * 30;
  for (let i = 0; x < CAP_STRIP_WIDTH; i++) {
    // Steps through the colours so neighbours never match, trimmed in another egg's colour.
    const color = (i * 5) % EGG_COLORS.length;
    eggs.push({
      x: round(x, 1),
      y: round(13 + random() * 2.5, 1),
      tilt: round((random() - 0.5) * 36, 1),
      scale: round(0.9 + random() * 0.2, 2),
      fill: EGG_COLORS[color]!,
      trim: EGG_TRIMS[(color + 2) % EGG_TRIMS.length]!,
      pattern: EGG_PATTERNS[i % EGG_PATTERNS.length]!,
    });
    x += 80 + random() * 45;
  }
  return eggs;
})();

/** The painted decoration, in the egg's own coordinates; clipped to the egg's outline. */
function EggDecoration({ pattern, color }: { pattern: EggPattern; color: string }) {
  switch (pattern) {
    case 'zigzag':
      return (
        <path
          d="M-8 1.5L-6 -1L-4 1.5L-2 -1L0 1.5L2 -1L4 1.5L6 -1L8 1.5"
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      );
    case 'dots':
      return (
        <g fill={color}>
          <circle cx="-3" cy="-3.5" r="1.3" />
          <circle cx="2.6" cy="-1.2" r="1.3" />
          <circle cx="-2.2" cy="3.2" r="1.3" />
          <circle cx="3.4" cy="5" r="1.1" />
          <circle cx="0.4" cy="-6.6" r="1" />
        </g>
      );
    case 'stripes':
      return (
        <g fill={color}>
          <rect x="-8" y="-4.2" width="16" height="1.6" />
          <rect x="-8" y="1.6" width="16" height="2.2" />
        </g>
      );
  }
}

function GrassStrands({ strands }: { strands: readonly string[] }) {
  return (
    <g fill="none" strokeWidth="1.4" strokeLinecap="round">
      {strands.map((d, i) => <path key={i} d={d} stroke={GRASS_COLORS[i]} />)}
    </g>
  );
}

/** Pastel painted eggs nestled in a fringe of Easter grass along the top edge of a box. */
export function EasterGrass() {
  const id = useId();
  return (
    <svg className="easter-grass" width="100%" height={CAP_HEIGHT} focusable="false">
      <defs>
        <clipPath id={`${id}-egg`}>
          <path d={EGG} />
        </clipPath>
        <radialGradient id={`${id}-shine`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </radialGradient>
        <g id={`${id}-back`}>
          <GrassStrands strands={BACK_GRASS} />
        </g>
        <g id={`${id}-front`}>
          <GrassStrands strands={FRONT_GRASS} />
        </g>
      </defs>
      <rect className="easter-grass-band" width="100%" height={GRASS_BAND} />
      {GRASS_TILE_OFFSETS.map(x => <use key={x} href={`#${id}-back`} x={x} />)}
      {EGGS.map((egg, i) => (
        <g key={i} transform={`translate(${egg.x} ${egg.y}) rotate(${egg.tilt}) scale(${egg.scale})`}>
          <path d={EGG} fill={egg.fill} />
          <g clipPath={`url(#${id}-egg)`}>
            <EggDecoration pattern={egg.pattern} color={egg.trim} />
          </g>
          <path d={EGG} fill={`url(#${id}-shine)`} />
        </g>
      ))}
      {GRASS_TILE_OFFSETS.map(x => <use key={x} href={`#${id}-front`} x={x} />)}
    </svg>
  );
}

// --- Home page extras ---

export function BunnyEars() {
  return (
    <svg className="bunny-ears" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      {[{ x: 13, tilt: -14 }, { x: 27, tilt: 14 }].map(({ x, tilt }) => (
        <g key={x} transform={`translate(${x} 17) rotate(${tilt})`}>
          <ellipse className="bunny-ear" rx="5.2" ry="14" />
          <ellipse className="bunny-ear-inner" cy="1.5" rx="2.6" ry="10" />
        </g>
      ))}
      <path className="bunny-band" d="M5 33Q20 24 35 33" />
    </svg>
  );
}
