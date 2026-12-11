import React, { useLayoutEffect, useRef } from 'react';

/** Matches .variant-temp-popover width in globals.css. */
const POPOVER_WIDTH = 280;
const VIEWPORT_MARGIN = 12;
/** The popover is centred on the press point and lifted above it. */
const OFFSET_X = POPOVER_WIDTH / 2;
/** Space left between the popover's bottom edge and the press point, so the finger doesn't cover it. */
const PRESS_GAP = 46;

interface VariantTempPopoverProps {
  x: number;
  y: number;
  tempValue: number;
  setTempValue: (v: number) => void;
  /** Model for this variant only; the picker is hidden when there are no options. */
  model: string;
  setModel: (model: string) => void;
  modelOptions: string[];
  onGenerate: () => void;
  onClose: () => void;
}

export function VariantTempPopover({
  x, y, tempValue, setTempValue, model, setModel, modelOptions, onGenerate, onClose,
}: VariantTempPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);

  // The height varies (model picker, and phones stack the buttons), so measure it before placing
  useLayoutEffect(() => {
    const el = popoverRef.current;
    if (el) el.style.top = `${Math.max(VIEWPORT_MARGIN, y - el.offsetHeight - PRESS_GAP)}px`;
  }, [y, modelOptions.length]);

  return (
    <div
      className="popover-overlay popover-overlay-backdrop"
      onClick={onClose}
    >
      <div
        ref={popoverRef}
        className="popover-content variant-temp-popover"
        onClick={(e) => e.stopPropagation()}
        style={{
          left: Math.max(VIEWPORT_MARGIN, Math.min(window.innerWidth - POPOVER_WIDTH - 20, x - OFFSET_X)),
        }}
      >
        <div className="variant-temp-header">
          <div className="variant-temp-title">🧬 Variant options</div>
        </div>
        <div className="variant-temp-hint">These apply to this variant only.</div>
        {modelOptions.length > 0 && (
          <label className="variant-temp-field">
            <span className="variant-temp-label">Model</span>
            <select
              className="form-select variant-temp-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {modelOptions.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
        )}
        <div className="variant-temp-header">
          <span className="variant-temp-label">Temperature</span>
          <span className="variant-temp-badge">
            {tempValue.toFixed(1)}
          </span>
        </div>
        <div className="variant-temp-slider-row">
          <span className="variant-temp-range-label variant-temp-range-label--left">0.0</span>
          <input
            type="range"
            className="variant-temp-range"
            min={0}
            max={2}
            step={0.1}
            value={tempValue}
            onChange={(e) => setTempValue(parseFloat(e.target.value))}
          />
          <span className="variant-temp-range-label">2.0</span>
        </div>
        <div className="variant-temp-actions btn-pair">
          <button className="btn btn-secondary btn-small" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary btn-small" onClick={onGenerate}>Generate</button>
        </div>
      </div>
    </div>
  );
}
