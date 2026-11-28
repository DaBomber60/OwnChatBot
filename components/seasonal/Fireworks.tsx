import type { CSSProperties } from 'react';

export interface FireworkShow {
  /** Where the burst happens, as percentages of the layer. */
  x: string;
  y: string;
  color: string;
  /** Seconds between launches. Giving each show a different period keeps the bursts from syncing up. */
  period: number;
  /** Seconds; negative values start part-way through the first launch. */
  delay: number;
  /** How far the sparks fly, in px. */
  reach: number;
  /** How far below the burst the rocket launches from, in px. */
  rise: number;
  /** Turns the spark pattern (degrees) so bursts don't all line up. */
  tilt: number;
}

const SPARK_COUNT = 16;
const SPARKS = Array.from({ length: SPARK_COUNT }, (_, i) => ({ '--angle': `${(i * 360) / SPARK_COUNT}deg` }) as CSSProperties);

/**
 * Rockets rising and bursting behind the content of the page or a box. `className` picks the placement:
 * `fireworks--page`, `fireworks--box` (phones only) or `fireworks--hero`. Hidden for reduced motion.
 */
export function Fireworks({ shows, className }: { shows: readonly FireworkShow[]; className: string }) {
  return (
    <div className={`fireworks ${className}`} aria-hidden="true">
      {shows.map((show, i) => (
        <div
          key={i}
          className="firework"
          style={{
            '--x': show.x,
            '--y': show.y,
            '--color': show.color,
            '--period': `${show.period}s`,
            '--delay': `${show.delay}s`,
            '--reach': `${show.reach}px`,
            '--rise': `${show.rise}px`,
            '--tilt': `${show.tilt}deg`,
          } as CSSProperties}
        >
          <span className="firework-rocket" />
          <span className="firework-burst">
            {SPARKS.map((style, j) => <span key={j} className="firework-spark" style={style} />)}
          </span>
        </div>
      ))}
    </div>
  );
}
