import React, { useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { CaptionSegment } from '../types/caption';
import { formatTimeDisplay, redistributeWordTimings } from '../utils/srt';

interface TimelineProps {
  duration: number;
  currentTime: number;
  segments: CaptionSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (seg: CaptionSegment) => void;
  onUpdateSegment: (updated: CaptionSegment) => void;
  onSeek: (time: number) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  currentTime,
  segments,
  selectedSegmentId,
  onSelectSegment,
  onUpdateSegment,
  onSeek,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>(2); // 2x default so CapCut blocks show readable text

  const safeDuration = Math.max(1, duration);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * safeDuration);
  };

  // CapCut-style drag-to-expand / trim left or right handle (mouse + touch via Pointer Events)
  const startTrimDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    seg: CaptionSegment,
    edge: 'start' | 'end'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const startX = e.clientX;
    const initialStart = seg.startTime;
    const initialEnd = seg.endTime;
    const trackWidth = trackRef.current?.getBoundingClientRect().width || 1;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dt = (dx / trackWidth) * safeDuration;

      if (edge === 'start') {
        const nextStart = Math.max(
          0,
          Math.min(initialEnd - 0.2, Number((initialStart + dt).toFixed(2)))
        );
        onUpdateSegment({
          ...seg,
          startTime: nextStart,
          words: redistributeWordTimings(seg.tanglishText, nextStart, initialEnd),
        });
      } else {
        const nextEnd = Math.min(
          safeDuration,
          Math.max(initialStart + 0.2, Number((initialEnd + dt).toFixed(2)))
        );
        onUpdateSegment({
          ...seg,
          endTime: nextEnd,
          words: redistributeWordTimings(seg.tanglishText, initialStart, nextEnd),
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      target.releasePointerCapture(ev.pointerId);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const playheadPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));
  const tickCount = Math.max(4, Math.min(40, Math.round(safeDuration * (zoom >= 3 ? 1 : 0.5))));

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-2.5 sm:p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <div className="flex items-center gap-2">
          <span className="font-medium text-zinc-300">Caption Timeline</span>
          <span className="font-mono text-[11px] text-zinc-500">
            {segments.length} segs • {formatTimeDisplay(duration)}
          </span>
        </div>

        {/* CapCut-style Timeline Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            disabled={zoom <= 1}
            className="rounded-md border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Zoom out timeline"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] text-zinc-300 w-9 text-center">
            {zoom}x
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(8, Number((z + 0.5).toFixed(1))))}
            disabled={zoom >= 8}
            className="rounded-md border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Expand / zoom in timeline"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontally Scrollable Expanded Timeline */}
      <div
        ref={scrollRef}
        className="w-full overflow-x-auto pb-1 touch-pan-x"
      >
        <div
          ref={trackRef}
          onClick={handleTrackClick}
          style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
          className="relative h-20 cursor-pointer rounded-lg bg-zinc-950 border border-zinc-800 select-none"
        >
          {/* Time Ruler Ticks */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 h-5 border-b border-zinc-800/80 flex justify-between px-1.5 items-center text-[10px] font-mono text-zinc-500">
            {Array.from({ length: tickCount + 1 }).map((_, idx) => {
              const t = (idx / tickCount) * safeDuration;
              return <span key={idx}>{formatTimeDisplay(t)}</span>;
            })}
          </div>

          {/* Caption Blocks */}
          <div className="absolute top-6 bottom-1.5 left-0 right-0">
            {segments.map((seg) => {
              const leftPct = (seg.startTime / safeDuration) * 100;
              const widthPct = Math.max(
                1.2,
                ((seg.endTime - seg.startTime) / safeDuration) * 100
              );
              const isActive =
                currentTime >= seg.startTime && currentTime <= seg.endTime;
              const isSelected = seg.id === selectedSegmentId;

              return (
                <div
                  key={seg.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSegment(seg);
                    onSeek(seg.startTime);
                  }}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  title={`${seg.tanglishText} (${formatTimeDisplay(seg.startTime)} - ${formatTimeDisplay(seg.endTime)})`}
                  className={`group absolute top-0.5 bottom-0.5 rounded-md flex items-center overflow-visible text-[11px] font-medium transition-colors border ${
                    isActive
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100 z-10'
                      : isSelected
                        ? 'bg-zinc-700/90 border-white text-white z-10'
                        : 'bg-zinc-800/90 border-zinc-700 text-zinc-200 hover:bg-zinc-700/80'
                  }`}
                >
                  {/* Left CapCut Trim Handle */}
                  {(isSelected || isActive) && (
                    <div
                      onPointerDown={(e) => startTrimDrag(e, seg, 'start')}
                      title="Drag to adjust start time"
                      className="absolute -left-1.5 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center z-20 touch-none"
                    >
                      <div className="h-6 w-1.5 rounded-full bg-white shadow" />
                    </div>
                  )}

                  <span className="px-2 truncate w-full text-left">
                    {seg.tanglishText}
                  </span>

                  {/* Right CapCut Trim Handle */}
                  {(isSelected || isActive) && (
                    <div
                      onPointerDown={(e) => startTrimDrag(e, seg, 'end')}
                      title="Drag to expand/trim end time"
                      className="absolute -right-1.5 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center z-20 touch-none"
                    >
                      <div className="h-6 w-1.5 rounded-full bg-white shadow" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Playhead */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)] z-30"
          >
            <div className="-ml-1.5 h-2.5 w-3.5 rounded-b bg-amber-400" />
          </div>
        </div>
      </div>
    </div>
  );
};
