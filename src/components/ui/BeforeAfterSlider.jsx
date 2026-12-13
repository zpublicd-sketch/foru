import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'Before Handover',
  afterLabel = 'After Return',
  className = '',
}) {
  const containerRef = useRef(null);
  const [position, setPosition] = useState(50);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(4, Math.min(96, pct)));
  };

  if (!beforeUrl && !afterUrl) {
    return (
      <div className={`rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-sm text-slate-500 dark:text-slate-400 ${className}`}>
        Upload both Before-Rental and After-Return condition photos to activate the interactive split comparison slider.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseDown={(e) => {
        setDragging(true);
        updateFromClientX(e.clientX);
      }}
      onMouseMove={(e) => {
        if (dragging) updateFromClientX(e.clientX);
      }}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
      onTouchMove={(e) => {
        if (e.touches[0]) updateFromClientX(e.touches[0].clientX);
      }}
      className={`relative w-full aspect-[16/10] rounded-2xl overflow-hidden select-none cursor-ew-resize border border-slate-200 dark:border-white/10 bg-[#0D1017] ${className}`}
    >
      {/* After Image (Full background) */}
      {afterUrl ? (
        <img src={afterUrl} alt={afterLabel} className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-xs text-slate-400">
          Awaiting {afterLabel} photo
        </div>
      )}

      {/* Before Image (Clipped) */}
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        {beforeUrl ? (
          <img src={beforeUrl} alt={beforeLabel} className="w-full h-full object-cover" draggable={false} />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-slate-800 text-xs text-slate-400">
            Awaiting {beforeLabel} photo
          </div>
        )}
      </div>

      {/* Labels */}
      <span className="absolute top-3 left-3 z-20 rounded-full bg-black/70 backdrop-blur-md px-3 py-1 text-[11px] font-mono text-white border border-white/15">
        {beforeLabel}
      </span>
      <span className="absolute top-3 right-3 z-20 rounded-full bg-black/70 backdrop-blur-md px-3 py-1 text-[11px] font-mono text-emerald-300 border border-emerald-400/30">
        {afterLabel}
      </span>

      {/* Divider Line & Handle */}
      <div
        className="absolute top-0 bottom-0 z-30 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.8)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-loop-gradient text-white flex items-center justify-center shadow-lg border-2 border-white">
          <MoveHorizontal className="w-4 h-4" />
        </div>
      </div>

      {/* Accessible Range Input Fallback */}
      <input
        type="range"
        min={4}
        max={96}
        value={Math.round(position)}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Compare before and after condition photos"
        className="sr-only"
      />
    </div>
  );
}
