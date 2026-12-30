'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Drawing size. The canvas is scaled to fit its box, so a signature made on a
// phone and one made on a desktop are stored at the same size.
const WIDTH = 600;
const HEIGHT = 180;

/** Sign with a finger, pen or mouse. The value is a PNG data URL, or null. */
export function SignaturePad({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  label: string;
  disabled?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  // Clear, or a reset of the form, empties the value: wipe the drawing too.
  useEffect(() => {
    if (!value) canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT);
  }, [value]);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) / box.width) * WIDTH,
      y: ((e.clientY - box.top) / box.height) * HEIGHT,
    };
  };

  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext('2d');
    if (disabled || !ctx) return;
    // Keeps the stroke going when the finger slips off the edge.
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = point(e);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    drawing.current = true;
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext('2d');
    const p = point(e);
    ctx?.lineTo(p.x, p.y);
    ctx?.stroke();
  };

  const end = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    // A tap alone is not a signature: only a drawn line makes the value.
    move(e);
    drawing.current = false;
    const pixels = e.currentTarget.getContext('2d')?.getImageData(0, 0, WIDTH, HEIGHT).data;
    let inked = 0;
    for (let i = 3; pixels && i < pixels.length; i += 4) if (pixels[i] > 0) inked += 1;
    if (inked > 100) onChange(e.currentTarget.toDataURL('image/png'));
  };

  return (
    <div className="space-y-1.5">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={`${label}: ${value ? 'signed' : 'sign here'}`}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={cn(
          // touch-none: on a tablet, signing must not scroll the page.
          'aspect-[10/3] w-full max-w-xl touch-none rounded-lg border-2 border-dashed border-border bg-white',
          disabled ? 'cursor-not-allowed opacity-70' : 'cursor-crosshair',
        )}
      />
      {!disabled && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{value ? 'Signed' : 'Sign inside the box with a finger, pen or mouse'}</span>
          {value && (
            <Button type="button" size="sm" variant="outline" onClick={() => onChange(null)}>
              Clear and sign again
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
