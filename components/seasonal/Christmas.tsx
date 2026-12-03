import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, layerClassName, round as n, seededRandom, type LayerPlacement } from './drawing';

// Christmas: all of December up to New Year's Eve, with Santa's sleigh on Christmas Eve and floating presents on
// Christmas Day. Styles are in styles/seasonal-christmas.css.

// --- Falling snow ---

export const SNOWFLAKES = (() => {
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

// --- Christmas Eve: Santa's sleigh ---

/** Seconds the sleigh takes to fly across the screen. */
const SLEIGH_CROSSING_SECONDS = 14;

/**
 * Seconds from the start of one pass to the start of the next, taking turns between the lanes below. Raise it to make
 * Santa rarer; keep it at least SLEIGH_CROSSING_SECONDS, or two sleighs can be in the sky at once.
 */
const SECONDS_BETWEEN_SLEIGH_PASSES = 300;

/** Seconds after the page loads before Santa's first pass; until then the sky is empty. */
const SECONDS_BEFORE_FIRST_SLEIGH = 15;

interface SleighLane {
  /** Height of the flight path, as a percentage of the layer. */
  y: string;
  /** Flies right to left. */
  reverse?: boolean;
}

/**
 * Out one way, then back the other lower down. The heights line up with the gaps between the home page's sections,
 * like the bats' at Halloween.
 */
const SLEIGH_LANES: readonly SleighLane[] = [
  { y: '37%' },
  { y: '67%', reverse: true },
];

/** Each lane flies once per round of passes. */
const SLEIGH_LANE_PERIOD = SLEIGH_LANES.length * SECONDS_BETWEEN_SLEIGH_PASSES;

/** A four-pointed twinkle. */
function sparklePath(cx: number, cy: number, r: number): string {
  const c = `${cx} ${cy}`;
  return `M${cx} ${cy - r}Q${c} ${cx + r} ${cy}Q${c} ${cx} ${cy + r}Q${c} ${cx - r} ${cy}Q${c} ${cx} ${cy - r}Z`;
}

/** Fading out behind the runners. */
const SLEIGH_TRAIL = [
  sparklePath(25, 45, 2.8),
  sparklePath(17, 40, 2.2),
  sparklePath(10, 46, 1.8),
  sparklePath(3.5, 41, 1.4),
];

/** The sleigh's side: a tall back, a low seat and a front that curls up. */
const SLEIGH_SIDE = 'M36 18Q33 18 33 22L34 34Q35 42 44 42H80Q90 42 91 32V28Q91 25 88.5 25Q86 25 86 28V31Q85.5 34 81 34H48Q44 34 44 30V22Q44 18 40 18Z';
const SLEIGH_RIM = 'M33.2 22Q33 18 36 18H40Q44 18 44 22V30Q44 34 48 34H81Q85.5 34 86 31V28Q86 25 88.5 25Q91 25 91 28';

/** Santa in his sleigh, facing right behind one galloping reindeer, with a trail of sparkles. */
function Sleigh() {
  const id = useId();
  return (
    <svg className="santa-sleigh" viewBox="0 0 160 56" focusable="false">
      <defs>
        <linearGradient id={`${id}-paint`} x1="0" y1="18" x2="0" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ef4444" />
          <stop offset="1" stopColor="#991b1b" />
        </linearGradient>
      </defs>
      {SLEIGH_TRAIL.map((d, i) => <path key={i} className={`sleigh-sparkle sleigh-sparkle--${i + 1}`} d={d} />)}
      <path className="sleigh-harness" d="M91 33Q114 41 136 34M75.5 26.6Q107 33 139 26" />

      {/* Presents and Santa sit inside the sleigh, so its side hides their lower halves. */}
      <rect className="sleigh-present sleigh-present--green" x="34.5" y="8.5" width="8" height="10" />
      <rect className="sleigh-present-ribbon sleigh-present-ribbon--gold" x="37.7" y="8.5" width="1.6" height="10" />
      <rect className="sleigh-present sleigh-present--blue" x="44.4" y="27.5" width="6" height="6.5" />
      <rect className="sleigh-present-ribbon sleigh-present-ribbon--white" x="46.7" y="27.5" width="1.4" height="6.5" />
      <path className="santa-coat" d="M49.5 34Q49 22 56.5 20Q65 19.5 66 34Z" />
      <path className="santa-arm" d="M61.5 24Q68 22.6 73.2 25.6" />
      <circle className="santa-fur" cx="73.4" cy="25.8" r="2.3" />
      <circle className="santa-glove" cx="75.6" cy="26.6" r="1.9" />
      <circle className="santa-face" cx="58" cy="15" r="4.6" />
      <path className="santa-fur" d="M53.4 14.6Q53.4 23.6 58.4 23.8Q63.4 23.6 63 14.8Q61.4 18 58.2 18Q55.2 18 53.4 14.6Z" />
      <circle className="santa-eye" cx="60.6" cy="14" r="0.65" />
      <circle className="santa-nose" cx="62.6" cy="15.6" r="1" />
      <path className="santa-hat-tail" d="M55.4 7.4Q50.6 7.6 49.2 12.6" />
      <path className="santa-coat" d="M53 12.6C53.8 6.2 60.4 5.4 63 12.6Z" />
      <circle className="santa-fur" cx="49" cy="13.4" r="1.9" />
      <rect className="santa-fur" x="52.4" y="11.4" width="11.2" height="2.8" rx="1.4" />

      <path d={SLEIGH_SIDE} fill={`url(#${id}-paint)`} />
      <path className="sleigh-trim" d={`${SLEIGH_RIM}M52 39Q58 36 64 39T76 39`} />
      <path className="sleigh-runner" d="M31 49H84Q95 49 95.5 41.5Q95.6 37.2 92 38.4M42 41.5V49M79 42V49" />

      <g className="reindeer-legs reindeer-legs--back">
        <path d="M119 31L111 36L105.5 35M122 32L115 38.5L109.5 39" />
        <circle cx="105.5" cy="35" r="1.2" />
        <circle cx="109.5" cy="39" r="1.2" />
      </g>
      <g className="reindeer-legs reindeer-legs--front">
        <path d="M135 31L142 36.5L147 35M133 32L138.5 38.5L143.5 39.5" />
        <circle cx="147" cy="35" r="1.2" />
        <circle cx="143.5" cy="39.5" r="1.2" />
      </g>
      <ellipse className="reindeer-tail" cx="113.5" cy="26.5" rx="2.4" ry="1.5" transform="rotate(-25 113.5 26.5)" />
      <path className="reindeer-antlers" d="M147.4 10.6Q146 5 141.6 1.6M146.3 6.4Q143.6 5.8 141.4 7.2M144.6 3.8Q144.4 1.6 146 0.6M149.2 10.8Q150.6 5.4 154.8 3M150.4 6.6Q153.2 6.6 155.4 8.4" />
      <ellipse className="reindeer-coat" cx="127" cy="29.5" rx="14.5" ry="6.8" transform="rotate(-5 127 29.5)" />
      <path className="reindeer-belly" d="M116 32Q127 38 138 32Q127 35 116 32Z" />
      <path className="reindeer-coat" d="M135 26.5Q140 19 145 13.5L150 16.5Q145 23 141 31.5Z" />
      <path className="reindeer-coat" d="M144.5 13Q148.5 9.6 153.5 12.4L157.4 15.4Q157.6 18.4 154.4 18.2L148.4 17.8Q144.2 17 144.5 13Z" />
      <ellipse className="reindeer-ear" cx="145.6" cy="11.2" rx="2.6" ry="1.1" transform="rotate(-35 145.6 11.2)" />
      <circle className="reindeer-eye" cx="151" cy="13.8" r="0.75" />
      <circle className="reindeer-nose" cx="157" cy="16.3" r="1.2" />
      <path className="reindeer-collar" d="M137.6 24.8Q140.4 28.8 141.6 31.6" />
      <circle className="reindeer-bell" cx="140" cy="29.6" r="1.4" />
    </svg>
  );
}

/** Santa's sleigh now and then flying across behind the content, on Christmas Eve. Hidden for reduced motion. */
export function SantaSleigh({ placement }: { placement: LayerPlacement }) {
  return (
    <div className={layerClassName(placement, 'santa-sleighs')} aria-hidden="true">
      {SLEIGH_LANES.map((lane, i) => (
        <div
          key={i}
          className="sleigh-flight"
          style={{
            '--y': lane.y,
            '--period': `${SLEIGH_LANE_PERIOD}s`,
            // Each lane's passes start one interval after the previous lane's. While a lane waits for its first
            // pass, its sleigh sits just offscreen.
            '--delay': `${SECONDS_BEFORE_FIRST_SLEIGH + i * SECONDS_BETWEEN_SLEIGH_PASSES}s`,
            '--stretch': SLEIGH_LANE_PERIOD / SLEIGH_CROSSING_SECONDS,
            '--direction': lane.reverse ? -1 : 1,
          } as CSSProperties}
        >
          <Sleigh />
        </div>
      ))}
    </div>
  );
}

// --- Christmas Day: floating presents ---

const PRESENT_WRAPS = [
  { box: '#dc2626', ribbon: '#facc15' },
  { box: '#15803d', ribbon: '#f87171' },
  { box: '#2563eb', ribbon: '#f8fafc' },
  { box: '#f8fafc', ribbon: '#dc2626' },
  { box: '#7c3aed', ribbon: '#fde047' },
  { box: '#eab308', ribbon: '#b91c1c' },
];

/** Fewer, bigger and slower than the snowflakes, each turning slowly one way or the other as it drifts down. */
export const PRESENTS = (() => {
  const random = seededRandom(2512);
  return Array.from({ length: 14 }, (_, i) => {
    const wrap = PRESENT_WRAPS[i % PRESENT_WRAPS.length]!;
    return {
      '--x': `${(random() * 100).toFixed(2)}%`,
      '--size': `${(20 + random() * 10).toFixed(1)}px`,
      '--box': wrap.box,
      '--ribbon': wrap.ribbon,
      '--fall': `${(18 + random() * 10).toFixed(1)}s`,
      '--delay': `${(-random() * 28).toFixed(1)}s`,
      '--drift': `${((random() - 0.5) * 140).toFixed(0)}px`,
      '--sway': `${(3 + random() * 2.5).toFixed(1)}s`,
      '--sway-distance': `${(10 + random() * 14).toFixed(0)}px`,
      '--spin': `${(9 + random() * 8).toFixed(1)}s`,
      '--turn': random() < 0.5 ? '-360deg' : '360deg',
      '--opacity': (0.8 + random() * 0.15).toFixed(2),
    } as CSSProperties;
  });
})();

/** A wrapped present with a bow, coloured by its piece's `--box` and `--ribbon`. Drawn inside each `.present`. */
export function Present() {
  return (
    <svg viewBox="0 0 24 26" focusable="false">
      <path className="present-ribbon" d="M12 8.5C9.5 4.5 5 3.2 4.6 5.6C4.2 8 8 8.8 12 8.5ZM12 8.5C14.5 4.5 19 3.2 19.4 5.6C19.8 8 16 8.8 12 8.5Z" />
      <rect className="present-box" x="2.5" y="12" width="19" height="13" rx="1" />
      <rect className="present-shade" x="2.5" y="13" width="19" height="1.6" />
      <rect className="present-box" x="1" y="8.5" width="22" height="4.5" rx="1" />
      <rect className="present-shine" x="1" y="8.5" width="22" height="1.6" rx="0.8" />
      <rect className="present-ribbon" x="10.4" y="8.5" width="3.2" height="16.5" />
      <ellipse className="present-ribbon" cx="12" cy="8.6" rx="1.9" ry="1.4" />
    </svg>
  );
}

// --- Snow and fairy lights on the top edge of a box ---

const CAP_TILE_WIDTH = 240;
const CAP_TILES = CAP_STRIP_WIDTH / CAP_TILE_WIDTH;

interface CapAnchor {
  x: number;
  y: number;
  drip?: { width: number; length: number };
}

/** Points along the snow's lower edge across one tile, left to right. The tile ends back at the first point's height. */
const CAP_ANCHORS: CapAnchor[] = [
  { x: 0, y: 10 },
  { x: 10, y: 12 },
  { x: 24, y: 10.5, drip: { width: 8, length: 10 } },
  { x: 46, y: 12.5 },
  { x: 66, y: 9 },
  { x: 86, y: 11.5, drip: { width: 12, length: 14 } },
  { x: 106, y: 9.5 },
  { x: 126, y: 13 },
  { x: 146, y: 11, drip: { width: 9, length: 11 } },
  { x: 166, y: 9 },
  { x: 184, y: 12.5 },
  { x: 204, y: 10, drip: { width: 11, length: 13 } },
  { x: 226, y: 12 },
];

// Drawn out in full rather than as an SVG pattern, which can leave hairline seams between tiles.
const STRIP_ANCHORS: CapAnchor[] = [
  ...Array.from({ length: CAP_TILES }, (_, tile) =>
    CAP_ANCHORS.map(anchor => ({ ...anchor, x: anchor.x + tile * CAP_TILE_WIDTH }))).flat(),
  { x: CAP_STRIP_WIDTH, y: CAP_ANCHORS[0]!.y },
];

/** A band of snow with a wavy lower edge and rounded drips that flare out of it. */
function snowPath(): string {
  const [first, ...rest] = STRIP_ANCHORS;
  const parts = [`M0 0V${first!.y}`];
  let px = first!.x;
  let py = first!.y;
  // Horizontal tangents at every point keep the edge smooth.
  const curveTo = (x: number, y: number) => {
    const third = (x - px) / 3;
    parts.push(`C${n(px + third)} ${n(py)} ${n(x - third)} ${n(y)} ${n(x)} ${n(y)}`);
    px = x;
    py = y;
  };

  for (const { x, y, drip } of rest) {
    if (!drip) {
      curveTo(x, y);
      continue;
    }
    const { width: w, length: l } = drip;
    const shoulder = w * 0.9;
    curveTo(x - shoulder, y);
    parts.push(
      `C${n(x - w / 2)} ${n(y)} ${n(x - w * 0.45)} ${n(y + l * 0.55)} ${n(x - w * 0.3)} ${n(y + l * 0.85)}`,
      `C${n(x - w * 0.225)} ${n(y + l)} ${n(x + w * 0.225)} ${n(y + l)} ${n(x + w * 0.3)} ${n(y + l * 0.85)}`,
      `C${n(x + w * 0.45)} ${n(y + l * 0.55)} ${n(x + w / 2)} ${n(y)} ${n(x + shoulder)} ${n(y)}`,
    );
    px = x + shoulder;
    py = y;
  }
  parts.push('V0Z');
  return parts.join('');
}

const SNOW_PATH = snowPath();

const BULB_COLORS = { red: '#ef4444', gold: '#facc15', green: '#22c55e', blue: '#3b82f6' } as const;
type BulbColor = keyof typeof BULB_COLORS;
const BULB_COLOR_ORDER = Object.keys(BULB_COLORS) as BulbColor[];
/** Bulbs in a group twinkle together; each group has its own rhythm (see seasonal-christmas.css). */
const TWINKLE_GROUPS = 3;

interface Bulb {
  x: number;
  y: number;
  color: BulbColor;
  group: number;
}

/** A wire swagging between the snow's drips (which hide where it's hooked on), with bulbs hanging from it. */
function fairyLights() {
  const tileDrips = CAP_ANCHORS.filter(anchor => anchor.drip);
  const firstDrip = tileDrips[0]!;
  const lastDrip = tileDrips[tileDrips.length - 1]!;
  // Includes the hooks just past each end so the wire runs off both edges.
  const hooks = [
    { x: lastDrip.x - CAP_TILE_WIDTH, y: lastDrip.y },
    ...STRIP_ANCHORS.filter(anchor => anchor.drip),
    { x: firstDrip.x + CAP_STRIP_WIDTH, y: firstDrip.y },
  ];
  const sags = [5.5, 6.5, 5, 6];
  const wire: string[] = [];
  const bulbs: Bulb[] = [];

  hooks.slice(1).forEach((end, i) => {
    const start = hooks[i]!;
    // Hooked a little inside each drip.
    const y1 = start.y + 1.5;
    const y2 = end.y + 1.5;
    const cx = (start.x + end.x) / 2;
    const cy = (y1 + y2) / 2 + 2 * sags[i % sags.length]!;
    wire.push(`M${n(start.x)} ${n(y1)}Q${n(cx)} ${n(cy)} ${n(end.x)} ${n(y2)}`);
    for (const t of [0.22, 0.5, 0.78]) {
      const u = 1 - t;
      bulbs.push({
        x: n(u * u * start.x + 2 * u * t * cx + t * t * end.x),
        y: n(u * u * y1 + 2 * u * t * cy + t * t * y2),
        color: BULB_COLOR_ORDER[bulbs.length % BULB_COLOR_ORDER.length]!,
        group: bulbs.length % TWINKLE_GROUPS,
      });
    }
  });

  const visible = bulbs.filter(bulb => bulb.x > -8 && bulb.x < CAP_STRIP_WIDTH + 8);
  return {
    wire: wire.join(''),
    sockets: visible.map(({ x, y }) => `M${n(x - 1.3)} ${n(y - 0.6)}h2.6v2.4h-2.6Z`).join(''),
    groups: Array.from({ length: TWINKLE_GROUPS }, (_, group) => visible.filter(bulb => bulb.group === group)),
  };
}

const LIGHTS = fairyLights();

/** Snow drooping over the top edge of a box, strung with fairy lights. Drawn inside `.seasonal-cap`. */
export function SnowDrift() {
  const id = useId();
  return (
    <>
      <svg className="snow-cap-drift" width="100%" height={CAP_HEIGHT} focusable="false">
        <defs>
          <linearGradient id={`${id}-snow`} x1="0" y1="0" x2="0" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.5" stopColor="#f1f5f9" />
            <stop offset="1" stopColor="#cbd5e1" />
          </linearGradient>
        </defs>
        <path className="fairy-wire" d={LIGHTS.wire} />
        <path className="snow-cap-shade" d={SNOW_PATH} transform="translate(0 2)" />
        <path d={SNOW_PATH} fill={`url(#${id}-snow)`} />
        <path className="fairy-sockets" d={LIGHTS.sockets} />
      </svg>
      {/* Separate from the drift so its twinkling doesn't redraw the drift's shadow every frame. */}
      <svg className="snow-cap-lights" width="100%" height={CAP_HEIGHT} focusable="false">
        <defs>
          {BULB_COLOR_ORDER.map(color => (
            <radialGradient key={color} id={`${id}-glow-${color}`}>
              <stop offset="0" stopColor={BULB_COLORS[color]} stopOpacity="0.6" />
              <stop offset="1" stopColor={BULB_COLORS[color]} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        {LIGHTS.groups.map((bulbs, group) => (
          <g key={group} className={`fairy-bulbs fairy-bulbs--${group + 1}`}>
            {bulbs.map(({ x, y, color }) => (
              <g key={x}>
                <circle cx={x} cy={y + 5} r={6} fill={`url(#${id}-glow-${color})`} />
                <ellipse cx={x} cy={y + 4.8} rx={2.2} ry={3} fill={BULB_COLORS[color]} />
              </g>
            ))}
          </g>
        ))}
      </svg>
    </>
  );
}

// --- Home page extras ---

const HOLLY_LEAF = 'M0 0Q3 -0.3 6 -4.6Q9.6 -2.6 13 -5.4Q16.4 -2.6 20 -4.2Q23.2 -0.8 26 0Q23.2 0.8 20 4.2Q16.4 2.6 13 5.4Q9.6 2.6 6 4.6Q3 0.3 0 0Z';

function HollyLeaf({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path className="holly-leaf" d={HOLLY_LEAF} />
      <path className="holly-vein" d="M1.5 0H23" />
    </g>
  );
}

/** A sprig of holly tucked into the snow at the top of the home page's hero. */
export function Holly() {
  return (
    <svg className="seasonal-holly" viewBox="0 0 72 48" aria-hidden="true" focusable="false">
      <HollyLeaf transform="translate(36 23) rotate(94) scale(0.8)" />
      <HollyLeaf transform="translate(34 22) rotate(152)" />
      <HollyLeaf transform="translate(38 22) rotate(28)" />
      <circle className="holly-berry" cx="32.5" cy="20" r="3.4" />
      <circle className="holly-berry" cx="39.5" cy="19.5" r="3.4" />
      <circle className="holly-berry" cx="36" cy="25.5" r="3.4" />
      <path className="holly-shine" d="M31.4 18.6a1 1 0 0 1 1.4-0.6M38.4 18.1a1 1 0 0 1 1.4-0.6M34.9 24.1a1 1 0 0 1 1.4-0.6" />
    </svg>
  );
}

export function SantaHat() {
  return (
    <svg className="santa-hat" viewBox="0 0 40 34" aria-hidden="true" focusable="false">
      <path className="santa-hat-body" d="M5 25C6 15 13 6 24 5C30 4.5 35 8 37 14L33.5 15.5C32 12 29.5 10.5 27 11C30 15 32 20 33 25Z" />
      <circle className="santa-hat-fur" cx="36.5" cy="15" r="3.8" />
      <rect className="santa-hat-fur" x="2" y="22.5" width="34" height="8" rx="4" />
    </svg>
  );
}
