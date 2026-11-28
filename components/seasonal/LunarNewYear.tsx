import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, seededRandom } from './drawing';

// Lunar New Year: New Year's Eve to the Lantern Festival, with fireworks on the Eve, New Year's Day and the Lantern
// Festival. Styles are in styles/seasonal-lunar-new-year.css.

const RED = '#dc2626';
const GOLD = '#fbbf24';

// --- Falling gold coins and sparkles ---

/** Old-style coins with a square hole, flipping as they fall; every third piece is a twinkling sparkle instead. */
export const LUCKY_COINS = (() => {
  const random = seededRandom(1888);
  return Array.from({ length: 36 }, () => ({
    '--x': `${(random() * 100).toFixed(2)}%`,
    '--size': `${(8 + random() * 5).toFixed(1)}px`,
    '--fall': `${(11 + random() * 11).toFixed(1)}s`,
    // Negative delays start each piece part-way down, so the screen isn't empty on load.
    '--delay': `${(-random() * 22).toFixed(1)}s`,
    '--drift': `${((random() - 0.5) * 100).toFixed(0)}px`,
    '--sway': `${(2.4 + random() * 2.4).toFixed(1)}s`,
    '--spin': `${(1.6 + random() * 1.8).toFixed(1)}s`,
    '--axis-x': random().toFixed(2),
    '--axis-y': random().toFixed(2),
    '--opacity': (0.6 + random() * 0.3).toFixed(2),
  }) as CSSProperties);
})();

// --- Fireworks ---

/** Each burst picks one of these reds and golds at random. */
export const LUNAR_FIREWORK_COLORS = [RED, '#ef4444', '#f87171', '#e11d48', '#f59e0b', GOLD, '#fcd34d', '#fde68a'];

// --- Red lanterns hanging from the top edge of a box ---

const LANTERN_GAP = 96;
const HOOK_Y = 1.5;
/** How far below the cord each lantern hangs, in turn, so they don't line up in a row. */
const DROPS = [2, 6, 3.5, 5];
const LANTERNS = Array.from({ length: CAP_STRIP_WIDTH / LANTERN_GAP }, (_, i) => ({
  x: LANTERN_GAP / 2 + i * LANTERN_GAP,
  drop: DROPS[i % DROPS.length]!,
}));
/** Where the lantern's body is centred, below its top. */
const BODY_Y = 8.6;

/** The gold cord, swagging between the lanterns and running off both edges. */
const CORD_HOOKS = [-LANTERN_GAP / 2, ...LANTERNS.map(lantern => lantern.x), CAP_STRIP_WIDTH + LANTERN_GAP / 2];
const CORD = CORD_HOOKS.slice(1)
  .map((x, i) => {
    const from = CORD_HOOKS[i]!;
    return `M${from} ${HOOK_Y}Q${(from + x) / 2} ${HOOK_Y + 8} ${x} ${HOOK_Y}`;
  })
  .join('');

/** Glowing red lanterns with gold caps and red tassels, swaying gently from a gold cord along the top edge of a box. */
export function Lanterns() {
  const id = useId();
  return (
    <svg className="lanterns" width="100%" height={CAP_HEIGHT} focusable="false">
      <defs>
        <radialGradient id={`${id}-body`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.35" stopColor="#f97316" />
          <stop offset="0.75" stopColor={RED} />
          <stop offset="1" stopColor="#991b1b" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b45309" />
          <stop offset="0.5" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={GOLD} stopOpacity="0.4" />
          <stop offset="1" stopColor={GOLD} stopOpacity="0" />
        </radialGradient>
        {/* Top of the cap at (0, 0) */}
        <g id={`${id}-lantern`}>
          <ellipse cx="0" cy={BODY_Y} rx="8.4" ry="6.6" fill={`url(#${id}-body)`} />
          <path className="lantern-ribs" d="M0 2.2V15M-4.4 2.6Q-7 8.6 -4.4 14.6M4.4 2.6Q7 8.6 4.4 14.6" />
          <rect x="-4.5" y="0" width="9" height="2.4" rx="0.8" fill={`url(#${id}-gold)`} />
          <rect x="-4.5" y="14.2" width="9" height="2.4" rx="0.8" fill={`url(#${id}-gold)`} />
          <path className="lantern-tassel" d="M-1.4 17.6L-1.9 23.6M0 17.8V24.2M1.4 17.6L1.9 23.6" />
          <circle cx="0" cy="17.3" r="1" fill={GOLD} />
        </g>
      </defs>
      <path className="lantern-cord" d={CORD} />
      {LANTERNS.map(({ x, drop }) => (
        <g key={x} transform={`translate(${x} ${HOOK_Y})`}>
          <circle className="lantern-halo" cx="0" cy={drop + BODY_Y} r="13" fill={`url(#${id}-halo)`} />
          {/* Swings from the top of its string (the top of this group's box) */}
          <g className="lantern-swing">
            <path className="lantern-string" d={`M0 0V${drop}`} />
            <use href={`#${id}-lantern`} y={drop} />
          </g>
        </g>
      ))}
    </svg>
  );
}

// --- Home page extras ---

/** A red envelope with a gold seal, tucked behind an avatar so it peeks out over the top right. */
export function RedEnvelope() {
  const id = useId();
  return (
    <svg className="red-envelope" viewBox="0 0 24 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-paper`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef4444" />
          <stop offset="1" stopColor="#b91c1c" />
        </linearGradient>
      </defs>
      <rect width="24" height="32" rx="2" fill={`url(#${id}-paper)`} />
      <path className="red-envelope-flap" d="M0 2Q0 0 2 0H22Q24 0 24 2V8Q12 15 0 8Z" />
      <path className="red-envelope-trim" d="M0.6 8.3Q12 15 23.4 8.3" />
      <rect className="red-envelope-trim" x="1.6" y="1.6" width="20.8" height="28.8" rx="1.2" />
      <circle cx="12" cy="11.4" r="3.8" fill={GOLD} />
      <path d="M12 9L14.4 11.4L12 13.8L9.6 11.4Z" fill="#b91c1c" />
    </svg>
  );
}
