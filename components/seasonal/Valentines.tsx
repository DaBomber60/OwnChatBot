import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, round as n, seededRandom } from './drawing';

// Valentine's Day: February 7-14. Styles are in styles/seasonal-valentines.css.

const RED = '#e11d48';
const DEEP_RED = '#be123c';
const PINK = '#f472b6';
const BLUSH = '#fbcfe8';

// --- Hearts floating up ---

const FLOATING_HEART_COLORS = [RED, PINK, BLUSH, '#fb7185', DEEP_RED];

/** Small hearts drifting up from the bottom, rocking gently as they rise. */
export const FLOATING_HEARTS = (() => {
  const random = seededRandom(214);
  return Array.from({ length: 28 }, (_, i) => ({
    '--x': `${(random() * 100).toFixed(2)}%`,
    '--size': `${(8 + random() * 7).toFixed(1)}px`,
    '--color': FLOATING_HEART_COLORS[i % FLOATING_HEART_COLORS.length],
    '--rise': `${(15 + random() * 11).toFixed(1)}s`,
    // Negative delays start each heart part-way up, so the screen isn't empty on load.
    '--delay': `${(-random() * 26).toFixed(1)}s`,
    '--drift': `${((random() - 0.5) * 120).toFixed(0)}px`,
    '--sway': `${(2.6 + random() * 2).toFixed(1)}s`,
    '--sway-distance': `${(10 + random() * 14).toFixed(0)}px`,
    '--rock': `${(1.8 + random() * 1.4).toFixed(1)}s`,
    '--opacity': (0.5 + random() * 0.35).toFixed(2),
  }) as CSSProperties);
})();

// --- A garland of hearts on the top edge of a box ---

/** A heart 8.4 wide and 8 tall, centred on (0, 0) with its notch at (0, -2.8). */
const HEART = 'M0 4C-2 2.2 -4.2 0.6 -4.2 -1.5C-4.2 -3 -3.1 -4 -1.9 -4C-1.1 -4 -0.4 -3.6 0 -2.8C0.4 -3.6 1.1 -4 1.9 -4C3.1 -4 4.2 -3 4.2 -1.5C4.2 0.6 2 2.2 0 4Z';
const HEART_SHINE = 'M-3 -1.9Q-2.9 -3.1 -1.7 -3.2';

const SWAG_WIDTH = 120;
const SWAG_COUNT = CAP_STRIP_WIDTH / SWAG_WIDTH;
const HEARTS_PER_SWAG = 5;
const HOOK_Y = 1.5;
const SAGS = [6, 7.5, 5.5, 7];
const GARLAND_COLORS = [RED, PINK, BLUSH, DEEP_RED] as const;

/** Swags of cord between hooks along the top edge, with hearts threaded on through their notches. */
function heartGarland() {
  const cord: string[] = [];
  const byColor = new Map<string, string[]>(GARLAND_COLORS.map(color => [color, []]));
  const shine: string[] = [];
  const random = seededRandom(1402);
  const pitch = SWAG_WIDTH / HEARTS_PER_SWAG;

  for (let swag = 0; swag < SWAG_COUNT; swag++) {
    const x0 = swag * SWAG_WIDTH;
    const controlY = HOOK_Y + 2 * SAGS[swag % SAGS.length]!;
    cord.push(`M${x0} ${HOOK_Y}Q${x0 + SWAG_WIDTH / 2} ${controlY} ${x0 + SWAG_WIDTH} ${HOOK_Y}`);

    for (let i = 0; i < HEARTS_PER_SWAG; i++) {
      const t = (i + 0.5) / HEARTS_PER_SWAG;
      const cordY = (1 - t) ** 2 * HOOK_Y + 2 * (1 - t) * t * controlY + t ** 2 * HOOK_Y;
      const slope = (2 * (1 - t) * (controlY - HOOK_Y) + 2 * t * (HOOK_Y - controlY)) / SWAG_WIDTH;
      // Leans with the cord, and a little either way so they don't look stamped out.
      const tilt = (Math.atan(slope) * 180) / Math.PI / 2 + (random() - 0.5) * 16;
      const scale = 1.05 + random() * 0.3;
      // Threaded through the notch, so the heart hangs just below the cord.
      const transform = `translate(${n(x0 + pitch * (i + 0.5))} ${n(cordY + 2.8 * scale)}) rotate(${n(tilt)}) scale(${n(scale)})`;
      const color = GARLAND_COLORS[(swag * HEARTS_PER_SWAG + i) % GARLAND_COLORS.length]!;
      byColor.get(color)!.push(transform);
      shine.push(transform);
    }
  }
  return { cord: cord.join(''), byColor: [...byColor], shine };
}

const GARLAND = heartGarland();

/** Red and pink hearts strung along the top edge of a box. */
export function HeartGarland() {
  const id = useId();
  return (
    <svg className="heart-garland" width="100%" height={CAP_HEIGHT} focusable="false">
      <defs>
        <path id={`${id}-heart`} d={HEART} />
      </defs>
      <path className="heart-garland-cord" d={GARLAND.cord} />
      {GARLAND.byColor.map(([color, transforms]) => (
        <g key={color} fill={color}>
          {transforms.map(transform => <use key={transform} href={`#${id}-heart`} transform={transform} />)}
        </g>
      ))}
      <g className="heart-garland-shine">
        {GARLAND.shine.map(transform => <path key={transform} d={HEART_SHINE} transform={transform} />)}
      </g>
    </svg>
  );
}

// --- Home page extras ---

/**
 * Cupid's arrow through an avatar: the fletching sticks out of the top left and the heart-tipped point out of the
 * bottom right. Drawn 140% of the avatar's size, centred on it, so the circle is 21.4 units across the middle.
 */
export function CupidArrow() {
  return (
    <svg className="cupid-arrow" viewBox="0 0 60 60" aria-hidden="true" focusable="false">
      {/* The shaft runs from (3, 12) to (57, 48), through the centre; it's hidden where it passes through. */}
      <path className="cupid-arrow-shaft" d="M3 12L12.6 18.4M47.4 41.6L52.6 45.1" />
      <path className="cupid-arrow-feather" d="M3.4 12.3L1.8 7.6L7.4 11.3L8.8 15.9ZM3.4 12.3L-0.6 13.4L5.2 17.3L8.8 15.9Z" />
      <path className="cupid-arrow-tip" d={HEART} transform="translate(54.4 46.3) rotate(-56.3) scale(0.95)" />
    </svg>
  );
}

/**
 * A rose bloom seen from the side, upright with its base at (0, 12): back petals, the bud's curled opening on top,
 * petals wrapped around the front, and green sepals cupping the base.
 */
const ROSE_BACK = 'M-12 -2C-13 -9 -8 -13.5 -3 -12.5Q0 -14.5 3 -12.5C8 -13.5 13 -9 12 -2C11 6 6 11 0 12C-6 11 -11 6 -12 -2Z';
const ROSE_OPENING = 'M-7 -7.5C-6 -11 6 -11 7 -7.5C6 -4.5 -6 -4.5 -7 -7.5Z';
const ROSE_CURL = 'M-3.6 -7.6Q0 -10.4 3.4 -7.8Q0.6 -6 -1.4 -7.8';
const ROSE_FRONT_LEFT = 'M-12.5 -3.5C-12.5 5.5 -6.5 11.5 0 12C-3.5 8 -4.5 1 -2 -5C-6 -7 -10.5 -6 -12.5 -3.5Z';
const ROSE_FRONT_RIGHT = 'M12.5 -4.5C12.5 5 6.5 11.5 0 12C-3 9.5 -3.5 3.5 -1.5 -2.5C3 -6.5 9 -7 12.5 -4.5Z';
const ROSE_SEPALS = 'M-1.5 10.5L-8 14.5L-2.2 13.4L-3.8 18.6L0.4 14L4.8 17.8L2.6 12.6L8.2 13.2L1.6 10.4Z';

const ROSE_LEAF = 'M0 0C4 -4.6 11 -5 15 -1C11 3.4 4 3.2 0 0Z';
const ROSE_LEAF_VEIN = 'M1 0Q7 -1.4 13.6 -1';

/** A long-stemmed red rose lying along the bottom edge of the home hero. */
export function Rose() {
  const id = useId();
  return (
    <svg className="valentine-rose" viewBox="0 0 120 46" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-petal`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fb7185" />
          <stop offset="0.6" stopColor={RED} />
          <stop offset="1" stopColor={DEEP_RED} />
        </linearGradient>
        <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#65a30d" />
          <stop offset="1" stopColor="#3f6212" />
        </linearGradient>
      </defs>
      <path className="rose-stem" d="M4 43C30 41.5 58 40 86 31" />
      <path className="rose-thorns" d="M30 41.6L27.4 38.6L33 41.1ZM56 39.6L58.4 42.8L52.8 40.4Z" />
      <g transform="translate(42 40.8) rotate(-38)">
        <path d={ROSE_LEAF} fill={`url(#${id}-leaf)`} />
        <path className="rose-leaf-vein" d={ROSE_LEAF_VEIN} />
      </g>
      <g transform="translate(64 38) rotate(28) scale(0.85)">
        <path d={ROSE_LEAF} fill={`url(#${id}-leaf)`} />
        <path className="rose-leaf-vein" d={ROSE_LEAF_VEIN} />
      </g>
      {/* Turned to carry on from the end of the stem */}
      <g transform="translate(99.7 26.55) rotate(72) scale(1.2)">
        <path className="rose-petal-back" d={ROSE_BACK} />
        <path className="rose-opening" d={ROSE_OPENING} />
        <path className="rose-curl" d={ROSE_CURL} />
        <path d={ROSE_FRONT_LEFT} fill={`url(#${id}-petal)`} />
        <path className="rose-petal-edge" d={ROSE_FRONT_RIGHT} fill={`url(#${id}-petal)`} />
        <path className="rose-sepals" d={ROSE_SEPALS} />
      </g>
    </svg>
  );
}
