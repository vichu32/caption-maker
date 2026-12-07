import React, { useRef } from 'react';
import { CaptionSegment } from '../types/caption';
import { formatTimeDisplay } from '../utils/srt';

interface TimelineProps {
  duration: number;
  currentTime: number;
  segments: CaptionSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (seg: CaptionSegment) => void;
  onSeek: (time: number) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  currentTime,
  segments,
  selectedSegmentId,
  onSelectSegment,
  onSeek,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const safeDuration = Math.max(1, duration);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * safeDuration);
  };

  const playheadPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
        <span className="font-medium text-zinc-300">Caption Timeline</span>
        <span className="font-mono text-[11px]">
          {segments.length} segment{segments.length === 1 ? '' : 's'} •{' '}
          {formatTimeDisplay(duration)}
        </span>
      </div>

      <div
        ref={trackRef}
        onClick={handleTrackClick}
        className="relative h-14 w-full cursor-pointer rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden select-none"
      >
        {/* Subtle time ticks */}
        <div className="pointer-events-none absolute inset-0 flex justify-between px-2 opacity-20">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="h-full w-px bg-zinc-600" />
          ))}
        </div>

        {/* Caption blocks */}
        {segments.map((seg) => {
          const leftPct = (seg.startTime / safeDuration) * 100;
          const widthPct = Math.max(
            0.8,
            ((seg.endTime - seg.startTime) / safeDuration) * 100
          );
          const isActive = currentTime >= seg.startTime && currentTime <= seg.endTime;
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
              className={`absolute top-2 bottom-2 rounded-md px-1.5 flex items-center overflow-hidden text-[11px] font-medium transition-colors border ${
                isActive
                  ? 'bg-amber-500/30 border-amber-400 text-amber-100'
                  : isSelected
                    ? 'bg-zinc-700/80 border-zinc-400 text-white'
                    : 'bg-zinc-800/90 border-zinc-700 text-zinc-300 hover:bg-zinc-700/80'
              }`}
            >
              <span className="truncate">{seg.tanglishText}</span>
            </div>
          );
        })}

        {/* Playhead */}
        <div
          style={{ left: `${playheadPct}%` }}
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
        >
          <div className=" -ml-1.5 h-2.5 w-3.5 rounded-b bg-amber-400" />
        </div>
      </div>
    </div>
  );
};
