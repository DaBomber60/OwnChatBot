import type { CSSProperties } from 'react';

interface FallingLayerProps {
  /** CSS variables for each piece (see the piece's styles). */
  pieces: readonly CSSProperties[];
  /** `snowflake`, `confetti`, ... */
  pieceClassName: string;
  /** `seasonal-fall--page` (behind the whole page) or `seasonal-fall--box` (inside a box; phones only). */
  className: string;
}

/** Pieces drifting down behind the page or a box's content. Hidden for reduced motion. */
export function FallingLayer({ pieces, pieceClassName, className }: FallingLayerProps) {
  return (
    <div className={`seasonal-fall ${className}`} aria-hidden="true">
      {pieces.map((style, i) => <span key={i} className={pieceClassName} style={style} />)}
    </div>
  );
}
