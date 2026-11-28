import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, layerClassName, round as n, seededRandom, type LayerPlacement } from './drawing';

// Halloween: October 24-31. Styles are in styles/seasonal-halloween.css.

const ORANGE = '#f26a1f';
const BLACK = '#121212';
const GREY = '#a1a1aa';

// --- Falling leaves ---

const LEAF_COLORS = ['#c2410c', '#ea580c', '#f59e0b', '#b45309', '#dc2626', '#9a3412', '#ca8a04', '#7c2d12'];

export const LEAVES = (() => {
  const random = seededRandom(1031);
  return Array.from({ length: 36 }, (_, i) => ({
    '--x': `${(random() * 100).toFixed(2)}%`,
    '--size': `${(11 + random() * 8).toFixed(1)}px`,
    '--color': LEAF_COLORS[i % LEAF_COLORS.length],
    '--fall': `${(13 + random() * 11).toFixed(1)}s`,
    // Negative delays start each leaf part-way down, so the screen isn't empty on load.
    '--delay': `${(-random() * 24).toFixed(1)}s`,
    '--drift': `${((random() - 0.5) * 160).toFixed(0)}px`,
    '--sway': `${(2.6 + random() * 2).toFixed(1)}s`,
    '--sway-distance': `${(14 + random() * 16).toFixed(0)}px`,
    '--spin': `${(2.4 + random() * 2.4).toFixed(1)}s`,
    '--axis-x': random().toFixed(2),
    '--axis-y': random().toFixed(2),
    '--opacity': (0.6 + random() * 0.3).toFixed(2),
  }) as CSSProperties);
})();

// --- Bats ---

interface BatFlight {
  /** Height of the flight path, as a percentage of the layer. */
  y: string;
  /** Wingspan in px. */
  size: number;
  /** Seconds between crossings; each crossing takes 30% of this (see seasonal-halloween.css). */
  period: number;
  /** Seconds; negative values start part-way through. */
  delay: number;
  /** Flies right to left. */
  reverse?: boolean;
}

/** Long, uneven periods keep the bats occasional and out of step with each other. */
const BAT_FLIGHTS: readonly BatFlight[] = [
  { y: '14%', size: 40, period: 23, delay: -4 },
  { y: '40%', size: 30, period: 31, delay: -19, reverse: true },
  { y: '66%', size: 34, period: 41, delay: -33 },
];

/** The right wing: arching from the shoulder up to a pointed tip, with a deeply scalloped trailing edge. */
const BAT_WING = 'M21 8C24 3 32 0.5 39 3Q35 6 34.5 10.5Q32 8.5 29 12.5Q26.5 9.5 24 13Q22.5 10.5 21 12Z';

/** Bats now and then flapping across behind the content. Hidden for reduced motion. */
export function Bats({ placement }: { placement: LayerPlacement }) {
  return (
    <div className={layerClassName(placement, 'bats')} aria-hidden="true">
      {BAT_FLIGHTS.map((flight, i) => (
        <div
          key={i}
          className="bat-flight"
          style={{
            '--y': flight.y,
            '--size': `${flight.size}px`,
            '--period': `${flight.period}s`,
            '--delay': `${flight.delay}s`,
            '--direction': flight.reverse ? -1 : 1,
          } as CSSProperties}
        >
          <svg className="bat" viewBox="0 0 40 20" focusable="false">
            <g className="bat-wings">
              <path d={BAT_WING} />
              <path d={BAT_WING} transform="matrix(-1 0 0 1 40 0)" />
            </g>
            <ellipse cx="20" cy="10" rx="2.6" ry="3.8" />
            <circle cx="20" cy="6.6" r="2.2" />
            <path d="M18 6L18.3 2.6L19.6 5H20.4L21.7 2.6L22 6Z" />
          </svg>
        </div>
      ))}
    </div>
  );
}

// --- Bunting and cobwebs on the top edge of a box ---

const SWAG_WIDTH = 144;
const SWAG_COUNT = CAP_STRIP_WIDTH / SWAG_WIDTH;
const PENNANTS_PER_SWAG = 6;
const PENNANT_WIDTH = 17;
const PENNANT_LENGTH = 19;
const HOOK_Y = 1.5;
const SAGS = [7, 8.5, 6.5, 8];

/** The repeating order along the cord, as on classic Halloween bunting. */
const PENNANT_FILLS = ['orange', 'black', 'orange-stripes', 'grey-stripes'] as const;
type PennantFill = (typeof PENNANT_FILLS)[number];

/** Swags of cord between hooks along the top edge, with triangular pennants sewn along them. */
function bunting() {
  const cord: string[] = [];
  const byFill = new Map<PennantFill, string[]>(PENNANT_FILLS.map(fill => [fill, []]));
  const all: string[] = [];
  const pitch = SWAG_WIDTH / PENNANTS_PER_SWAG;

  for (let swag = 0; swag < SWAG_COUNT; swag++) {
    const x0 = swag * SWAG_WIDTH;
    const controlY = HOOK_Y + 2 * SAGS[swag % SAGS.length]!;
    const cordY = (x: number) => {
      const t = (x - x0) / SWAG_WIDTH;
      return (1 - t) ** 2 * HOOK_Y + 2 * (1 - t) * t * controlY + t ** 2 * HOOK_Y;
    };
    cord.push(`M${x0} ${HOOK_Y}Q${x0 + SWAG_WIDTH / 2} ${controlY} ${x0 + SWAG_WIDTH} ${HOOK_Y}`);

    for (let i = 0; i < PENNANTS_PER_SWAG; i++) {
      const center = x0 + pitch * (i + 0.5);
      const left = center - PENNANT_WIDTH / 2;
      const right = center + PENNANT_WIDTH / 2;
      const leftY = cordY(left);
      const rightY = cordY(right);
      // Hangs halfway between square to the cord and straight down.
      const tilt = Math.atan2(rightY - leftY, PENNANT_WIDTH) / 2;
      const tipX = center - Math.sin(tilt) * PENNANT_LENGTH;
      const tipY = (leftY + rightY) / 2 + Math.cos(tilt) * PENNANT_LENGTH;
      const d = `M${n(left)} ${n(leftY)}L${n(right)} ${n(rightY)}L${n(tipX)} ${n(tipY)}Z`;
      byFill.get(PENNANT_FILLS[(swag * PENNANTS_PER_SWAG + i) % PENNANT_FILLS.length]!)!.push(d);
      all.push(d);
    }
  }

  const pennants = (fill: PennantFill) => byFill.get(fill)!.join('');
  return { cord: cord.join(''), pennants, all: all.join('') };
}

const BUNTING = bunting();

const WEB_REACH = 90;
/** Spoke angles (radians), from along the top edge (0) to down the side (π/2). */
const WEB_SPOKES = [0, 0.36, 0.8, 1.22, Math.PI / 2];
const WEB_RINGS = [24, 43.5, 63, 81];

/** A cobweb spun into the top-left corner (mirrored for the right). */
function cobwebPath(): string {
  const at = (r: number, angle: number) => `${n(r * Math.cos(angle))} ${n(r * Math.sin(angle))}`;
  // The spokes along the edges are the box itself, so only the inner ones are drawn.
  const parts = WEB_SPOKES.slice(1, -1).map(angle => `M0 0L${at(WEB_REACH, angle)}`);
  for (const r of WEB_RINGS) {
    for (let i = 1; i < WEB_SPOKES.length; i++) {
      const a1 = WEB_SPOKES[i - 1]!;
      const a2 = WEB_SPOKES[i]!;
      // Each strand sags towards the corner.
      parts.push(`M${at(r, a1)}Q${at(r * 0.8, (a1 + a2) / 2)} ${at(r, a2)}`);
    }
  }
  return parts.join('');
}

const COBWEB = cobwebPath();

/** Orange, black and striped bunting along the top edge of a box. */
export function Bunting() {
  const id = useId();
  return (
    <svg className="bunting" width="100%" height={CAP_HEIGHT} focusable="false">
      <defs>
        {/* As tall as the strip, so the stripes never break across tile rows. */}
        <pattern id={`${id}-orange-stripes`} width="4" height={CAP_HEIGHT} patternUnits="userSpaceOnUse">
          <rect width="4" height={CAP_HEIGHT} fill={BLACK} />
          <rect width="2" height={CAP_HEIGHT} fill={ORANGE} />
        </pattern>
        <pattern id={`${id}-grey-stripes`} width="4" height={CAP_HEIGHT} patternUnits="userSpaceOnUse">
          <rect width="4" height={CAP_HEIGHT} fill={BLACK} />
          <rect width="2" height={CAP_HEIGHT} fill={GREY} />
        </pattern>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path d={BUNTING.pennants('orange')} fill={ORANGE} />
      <path d={BUNTING.pennants('black')} fill={BLACK} />
      <path d={BUNTING.pennants('orange-stripes')} fill={`url(#${id}-orange-stripes)`} />
      <path d={BUNTING.pennants('grey-stripes')} fill={`url(#${id}-grey-stripes)`} />
      <path className="bunting-hem" d={BUNTING.all} fill={`url(#${id}-shade)`} />
      <path className="bunting-cord" d={BUNTING.cord} />
    </svg>
  );
}

/** Cobwebs spun into the top corners of a box. Drawn inside `.seasonal-corners`, behind the box's content. */
export function Cobwebs() {
  return (
    <>
      <svg className="cobweb cobweb--left" viewBox={`0 0 ${WEB_REACH} ${WEB_REACH}`} focusable="false">
        <path d={COBWEB} />
      </svg>
      <svg className="cobweb cobweb--right" viewBox={`0 0 ${WEB_REACH} ${WEB_REACH}`} focusable="false">
        <path d={COBWEB} />
      </svg>
    </>
  );
}

// --- Home page extras ---

interface Candle {
  x: number;
  width: number;
  top: number;
  bottom: number;
  /** Where wax has run down the front: `at` is a fraction across the candle. */
  drips: Array<{ at: number; length: number; width: number }>;
}

/** Back to front: a tall candle behind two shorter ones, all standing on the bottom edge. */
const CANDLES: readonly Candle[] = [
  { x: 25, width: 16, top: 22, bottom: 70, drips: [{ at: 0.28, length: 9, width: 3.6 }, { at: 0.74, length: 15, width: 4.2 }] },
  { x: 9, width: 17, top: 38, bottom: 70, drips: [{ at: 0.62, length: 8, width: 4 }] },
  { x: 39, width: 13, top: 48, bottom: 70, drips: [{ at: 0.36, length: 6, width: 3 }] },
];

function candleBody({ x, width, top, bottom }: Candle): string {
  const right = x + width;
  return `M${x} ${top}V${bottom - 1.5}Q${x} ${bottom} ${x + 1.5} ${bottom}H${right - 1.5}Q${right} ${bottom} ${right} ${bottom - 1.5}V${top}Z`;
}

function candleDrips({ x, width, top, drips }: Candle): string {
  return drips.map(drip => {
    const cx = x + drip.at * width;
    const half = drip.width / 2;
    const end = top + drip.length;
    return `M${n(cx - half)} ${top}C${n(cx - half)} ${n(top + drip.length * 0.7)} ${n(cx - half * 0.9)} ${end} ${n(cx)} ${end}`
      + `C${n(cx + half * 0.9)} ${end} ${n(cx + half)} ${n(top + drip.length * 0.7)} ${n(cx + half)} ${top}Z`;
  }).join('');
}

/** A teardrop flame standing on the wick at (cx, base). */
function flamePath(cx: number, base: number): string {
  const tip = base - 17;
  const shoulder = base - 6;
  return `M${n(cx)} ${tip}C${n(cx + 1.6)} ${tip + 4} ${n(cx + 3.8)} ${shoulder - 3} ${n(cx + 3.2)} ${shoulder}`
    + `A3.2 3.2 0 0 1 ${n(cx - 3.2)} ${shoulder}C${n(cx - 3.8)} ${shoulder - 3} ${n(cx - 1.6)} ${tip + 4} ${n(cx)} ${tip}Z`;
}

/** A cluster of flickering candles for the bottom-left corner of the home hero. */
export function Candles() {
  const id = useId();
  return (
    <svg className="halloween-candles" viewBox="0 0 62 70" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-wax`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#c9b68a" />
          <stop offset="0.35" stopColor="#f8f0dc" />
          <stop offset="0.7" stopColor="#ece0c0" />
          <stop offset="1" stopColor="#bba574" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#fdba74" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fdba74" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-flame`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f97316" />
          <stop offset="0.45" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#fffbeb" />
        </linearGradient>
      </defs>
      {/* Centred on the bottom edge, so half of it pools on the floor line. */}
      <ellipse className="candle-glow" cx="31" cy="70" rx="30" ry="5" fill={`url(#${id}-glow)`} />
      {CANDLES.map((candle, i) => {
        const cx = candle.x + candle.width / 2;
        return (
          <g key={i}>
            <path d={candleBody(candle)} fill={`url(#${id}-wax)`} />
            <ellipse className="candle-rim" cx={cx} cy={candle.top} rx={candle.width / 2} ry="1.8" />
            <path className="candle-drips" d={candleDrips(candle)} />
            <circle className={`candle-glow candle-glow--${i + 1}`} cx={cx} cy={candle.top - 9} r="11" fill={`url(#${id}-glow)`} />
            <path className={`candle-flame candle-flame--${i + 1}`} d={flamePath(cx, candle.top)} fill={`url(#${id}-flame)`} />
            <path className="candle-wick" d={`M${cx} ${candle.top}v-3.4`} />
          </g>
        );
      })}
    </svg>
  );
}

/** Back to front, so the middle rib sits on top. */
const PUMPKIN_RIBS = [
  { cx: 21, cy: 39, rx: 15, ry: 18.5 },
  { cx: 55, cy: 39, rx: 15, ry: 18.5 },
  { cx: 29, cy: 38.5, rx: 14, ry: 20.5 },
  { cx: 47, cy: 38.5, rx: 14, ry: 20.5 },
  { cx: 38, cy: 38, rx: 12, ry: 21.5 },
];

/** Triangle eyes and nose, and a grin with two teeth hanging from the top and one standing up from the bottom. */
const PUMPKIN_FACE = [
  'M23 34H31.5L27.5 25.5Z',
  'M44.5 34H53L48.5 25.5Z',
  'M36 40.5H40L38 36.5Z',
  'M21 43L27 45.5V49.5H31V46.8H45V49.5H49V45.5L55 43Q53.5 53 44 55.4L41.5 55.7V52H34.5V55.7L32 55.4Q22.5 53 21 43Z',
].join('');

/** A carved pumpkin lit from inside, for the bottom-right corner of the home hero. */
export function JackOLantern() {
  const id = useId();
  return (
    // Cropped to the pumpkin, so it sits right on the bottom edge.
    <svg className="jack-o-lantern" viewBox="0 5 76 54.5" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-ground`}>
          <stop offset="0" stopColor="#fb923c" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fb923c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-skin`} cx="0.42" cy="0.38" r="0.7">
          <stop offset="0" stopColor="#fb923c" />
          <stop offset="0.6" stopColor="#ea580c" />
          <stop offset="1" stopColor="#9a3412" />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor="#fde047" stopOpacity="0.4" />
          <stop offset="1" stopColor="#fde047" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-light`} cx="0.5" cy="0.6" r="0.6">
          <stop offset="0" stopColor="#fef9c3" />
          <stop offset="0.5" stopColor="#fde047" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
      <ellipse className="pumpkin-glow" cx="38" cy="59.5" rx="36" ry="5" fill={`url(#${id}-ground)`} />
      <path className="pumpkin-stem" d="M35.5 19C35 13.5 36.5 9.5 40.5 7L43 9.6C40.2 11.4 39.6 14.6 40.3 19Z" />
      {PUMPKIN_RIBS.map((rib, i) => <ellipse key={i} className="pumpkin-rib" {...rib} fill={`url(#${id}-skin)`} />)}
      <ellipse className="pumpkin-glow" cx="38" cy="43" rx="20" ry="13" fill={`url(#${id}-halo)`} />
      <path className="pumpkin-face" d={PUMPKIN_FACE} fill={`url(#${id}-light)`} />
    </svg>
  );
}

export function WitchHat() {
  return (
    <svg className="witch-hat" viewBox="0 0 48 40" aria-hidden="true" focusable="false">
      <path className="witch-hat-cone" d="M11 31L19 9Q21 4 26 3Q31 2.5 35 6Q29 6 27 10L37 31Z" />
      <path className="witch-hat-band" d="M14.1 22.5H32.95L35.35 27.5H12.25Z" />
      <rect className="witch-hat-buckle" x="21" y="22.9" width="5.4" height="4.2" rx="0.6" />
      <ellipse className="witch-hat-brim" cx="24" cy="31.5" rx="23" ry="4.5" />
    </svg>
  );
}
