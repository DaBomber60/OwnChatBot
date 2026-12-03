import type { CSSProperties, ReactNode } from 'react';
import { layerClassName, type LayerPlacement } from './drawing';

interface FallingLayerProps {
  /** CSS variables for each piece (see the piece's styles). */
  pieces: readonly CSSProperties[];
  /** `snowflake`, `confetti`, `leaf`, `floating-heart`, ... */
  pieceClassName: string;
  placement: LayerPlacement;
  /** Drawn inside every piece, for pieces CSS alone can't draw; vary it per piece through the piece's variables. */
  children?: ReactNode;
}

/** Pieces drifting down (or up, depending on their styles) behind the content. Hidden for reduced motion. */
export function FallingLayer({ pieces, pieceClassName, placement, children }: FallingLayerProps) {
  return (
    <div className={layerClassName(placement, 'seasonal-fall')} aria-hidden="true">
      {pieces.map((style, i) => <span key={i} className={pieceClassName} style={style}>{children}</span>)}
    </div>
  );
}