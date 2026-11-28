/** Height of the top-edge decorations; matches `.seasonal-cap` in seasonal.css. */
export const CAP_HEIGHT = 32;

/** Top-edge decorations are drawn this wide, wider than the widest decorated box (the 1200px page container). */
export const CAP_STRIP_WIDTH = 1440;

/** Seeded rather than Math.random so rendering stays pure and decorations look the same on every load. */
export function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Keeps SVG path data short. */
export function round(value: number, places = 2): number {
  return Number(value.toFixed(places));
}

/**
 * Where a moving layer plays, behind the content: `page` (the whole viewport), `box` (inside the chat box; phones
 * only) or `hero` (inside the home hero). See `.seasonal-layer` in seasonal.css.
 */
export type LayerPlacement = 'page' | 'box' | 'hero';

export function layerClassName(placement: LayerPlacement, kind: string): string {
  return `seasonal-layer seasonal-layer--${placement} ${kind}`;
}
