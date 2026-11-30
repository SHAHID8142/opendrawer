// SPDX-License-Identifier: AGPL-3.0-or-later
// The page stage for whiteout: the page controls, the rendered canvas and the boxes drawn on it.
// Pointer handling lives here because it is the only thing that needs a drag in progress.
import { useState } from 'react';
import { normalizeRect, type NormalizedRect, type Point } from './engine';
import type { Whiteout } from './useWhiteout';

interface Props {
  whiteout: Whiteout;
}

type Drag = { start: Point; end: Point; width: number; height: number };

/** Positions a box in percentages over the canvas, flipping y because PDF origin is bottom-left. */
function overlayStyle(rect: NormalizedRect) {
  return {
    left: `${rect.x * 100}%`,
    top: `${(1 - rect.y - rect.height) * 100}%`,
    width: `${rect.width * 100}%`,
    height: `${rect.height * 100}%`,
  };
}

export function PageStage({ whiteout }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const { canvasRef, pageNumber, pageCount, pageRects, rendering, busy } = whiteout;

  const stageRect = drag
    ? {
        left: `${(Math.min(drag.start.x, drag.end.x) / drag.width) * 100}%`,
        top: `${(Math.min(drag.start.y, drag.end.y) / drag.height) * 100}%`,
        width: `${(Math.abs(drag.end.x - drag.start.x) / drag.width) * 100}%`,
        height: `${(Math.abs(drag.end.y - drag.start.y) / drag.height) * 100}%`,
      }
    : null;

  return (
    <>
      <div className="form__row">
        <div className="field">
          <span className="field__label">
            Page {pageNumber} of {pageCount}
          </span>
          <div className="drop-bar__actions">
            <button type="button" className="btn btn--secondary" disabled={pageNumber <= 1} onClick={() => whiteout.goTo(pageNumber - 1)}>
              Previous
            </button>
            <button type="button" className="btn btn--secondary" disabled={pageNumber >= (pageCount ?? 1)} onClick={() => whiteout.goTo(pageNumber + 1)}>
              Next
            </button>
          </div>
        </div>
        <div className="field">
          <span className="field__label">
            {pageRects.length} box{pageRects.length === 1 ? '' : 'es'} on this page
          </span>
          <div className="drop-bar__actions">
            <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={whiteout.undo}>
              Undo last
            </button>
            <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={whiteout.clearPage}>
              Clear this page
            </button>
          </div>
        </div>
      </div>

      <div
        className="whiteout-stage"
        onPointerDown={(event) => {
          if (rendering || busy) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const point = whiteout.canvasPoint(event.clientX, event.clientY);
          const canvas = canvasRef.current;
          if (!canvas) return;
          setDrag({ start: point, end: point, width: canvas.width, height: canvas.height });
        }}
        onPointerMove={(event) => {
          if (!drag) return;
          setDrag({ ...drag, end: whiteout.canvasPoint(event.clientX, event.clientY) });
        }}
        onPointerUp={(event) => {
          if (!drag) return;
          const rect = normalizeRect(drag.start, whiteout.canvasPoint(event.clientX, event.clientY), drag.width, drag.height);
          if (rect) whiteout.addRect(rect);
          setDrag(null);
        }}
      >
        <canvas ref={canvasRef} aria-label={`Page ${pageNumber} preview`} />
        <div className="whiteout-overlay">
          {pageRects.map((rect, index) => (
            <span key={`${index}-${rect.x}`} className="whiteout-box" style={overlayStyle(rect)} />
          ))}
          {stageRect && <span className="whiteout-box" style={stageRect} />}
        </div>
      </div>
      <p className="field__hint">
        Drag across the page to paint a white box. Remember: whatever is under the box stays inside the file.
      </p>
    </>
  );
}
