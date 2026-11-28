import { useEffect, useRef, type AnimationEvent, type CSSProperties } from 'react';
import { layerClassName, type LayerPlacement } from './drawing';

interface FireworkSpot {
  /** Where the burst happens, as percentages of the layer. */
  x: string;
  y: string;
  /** Seconds between launches. Giving each spot a different period keeps the bursts from syncing up. */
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

/** Spread over the viewport behind the page (or the chat box on phones). */
const PAGE_SPOTS: readonly FireworkSpot[] = [
  { x: '14%', y: '22%', period: 5.2, delay: 0, reach: 70, rise: 160, tilt: 4 },
  { x: '80%', y: '15%', period: 6.1, delay: -2.1, reach: 80, rise: 180, tilt: -7 },
  { x: '47%', y: '36%', period: 5.7, delay: -3.6, reach: 60, rise: 150, tilt: 9 },
  { x: '90%', y: '50%', period: 6.6, delay: -1.2, reach: 65, rise: 170, tilt: -3 },
  { x: '26%', y: '60%', period: 5.9, delay: -4.4, reach: 75, rise: 160, tilt: 6 },
  { x: '64%', y: '72%', period: 6.3, delay: -5.2, reach: 55, rise: 140, tilt: -10 },
];

/** Around the edges of the home hero, clear of its title. */
const HERO_SPOTS: readonly FireworkSpot[] = [
  { x: '11%', y: '40%', period: 4.6, delay: 0, reach: 46, rise: 90, tilt: 5 },
  { x: '88%', y: '32%', period: 5.3, delay: -1.8, reach: 52, rise: 100, tilt: -6 },
  { x: '24%', y: '74%', period: 5, delay: -3.1, reach: 40, rise: 80, tilt: 10 },
  { x: '76%', y: '70%', period: 5.8, delay: -4, reach: 44, rise: 90, tilt: -2 },
];

/** A random colour from the palette, other than the burst's last one. */
function nextColor(palette: readonly string[], current: string): string {
  const options = palette.length > 1 ? palette.filter(color => color !== current) : palette;
  return options[Math.floor(Math.random() * options.length)]!;
}

function recolor(firework: HTMLElement, palette: readonly string[]) {
  firework.style.setProperty('--color', nextColor(palette, firework.style.getPropertyValue('--color').trim()));
}

interface FireworksProps {
  /** Each burst picks a colour from here at random, afresh every time its rocket launches. */
  palette: readonly string[];
  placement: LayerPlacement;
}

/** Rockets rising and bursting behind the content. Hidden for reduced motion. */
export function Fireworks({ palette, placement }: FireworksProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const spots = placement === 'hero' ? HERO_SPOTS : PAGE_SPOTS;

  // Rendering starts from the palette in order (rendering must stay pure); this shuffles them once mounted.
  useEffect(() => {
    layerRef.current?.querySelectorAll<HTMLElement>('.firework').forEach(firework => recolor(firework, palette));
  }, [palette]);

  // The rocket's animation restarts just before each launch, while the last burst has already faded out.
  const onAnimationIteration = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.animationName !== 'firework-rocket') return;
    const firework = (event.target as HTMLElement).closest<HTMLElement>('.firework');
    if (firework) recolor(firework, palette);
  };

  return (
    <div ref={layerRef} className={layerClassName(placement, 'fireworks')} aria-hidden="true" onAnimationIteration={onAnimationIteration}>
      {spots.map((spot, i) => (
        <div
          key={i}
          className="firework"
          style={{
            '--x': spot.x,
            '--y': spot.y,
            '--color': palette[i % palette.length],
            '--period': `${spot.period}s`,
            '--delay': `${spot.delay}s`,
            '--reach': `${spot.reach}px`,
            '--rise': `${spot.rise}px`,
            '--tilt': `${spot.tilt}deg`,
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