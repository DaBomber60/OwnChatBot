import { useId, type CSSProperties } from 'react';
import { CAP_HEIGHT, CAP_STRIP_WIDTH, round as n, seededRandom } from './drawing';

// Christmas: all of December up to New Year's Eve. Styles are in styles/seasonal-christmas.css.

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
