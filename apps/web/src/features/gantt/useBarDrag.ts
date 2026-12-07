import { useState, type PointerEvent } from 'react';

export interface Drag {
  /** Whole days moved so far. */
  days: number;
  /** Shift held: moving the end instead of the start. */
  end: boolean;
}

/**
 * Pointer handling for one bar. A press that doesn't move is a click; a drag moves in whole days
 * and reports the result on release.
 */
export function useBarDrag(opts: {
  pxPerDay: number;
  enabled: boolean;
  onClick: () => void;
  onDrop: (days: number, end: boolean) => void;
}) {
  const [drag, setDrag] = useState<(Drag & { fromX: number }) | null>(null);
  const days = (e: PointerEvent, from: number) => Math.round((e.clientX - from) / opts.pxPerDay);
  return {
    drag,
    handlers: {
      onPointerDown: (e: PointerEvent<SVGElement>) => {
        e.currentTarget.setPointerCapture?.(e.pointerId); // absent in some test DOMs
        setDrag({ days: 0, end: e.shiftKey, fromX: e.clientX });
      },
      onPointerMove: (e: PointerEvent<SVGElement>) => {
        if (drag && opts.enabled) setDrag({ ...drag, days: days(e, drag.fromX) });
      },
      onPointerUp: (e: PointerEvent<SVGElement>) => {
        if (!drag) return;
        const moved = opts.enabled ? days(e, drag.fromX) : 0;
        setDrag(null);
        if (moved === 0) opts.onClick();
        else opts.onDrop(moved, drag.end);
      },
      onPointerCancel: () => setDrag(null),
    },
  };
}
