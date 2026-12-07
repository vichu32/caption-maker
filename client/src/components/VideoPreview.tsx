import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { CaptionSegment, CaptionStyle, VideoMetadata } from '../types/caption';
import { renderCaptionsToCanvas } from '../utils/captionRenderer';
import { formatTimeDisplay } from '../utils/srt';

interface VideoPreviewProps {
  video: VideoMetadata;
  segments: CaptionSegment[];
  style: CaptionStyle;
  currentTime: number;
  isPlaying: boolean;
  onTimeUpdate: (time: number) => void;
  onPlayPause: (playing: boolean) => void;
  onSeekRequest: number | null;
  onClearSeekRequest: () => void;
}

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  video,
  segments,
  style,
  currentTime,
  isPlaying,
  onTimeUpdate,
  onPlayPause,
  onSeekRequest,
  onClearSeekRequest,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [muted, setMuted] = useState(false);

  // Sync external seek requests (e.g. clicking timeline or caption segment)
  useEffect(() => {
    if (onSeekRequest !== null && videoRef.current) {
      videoRef.current.currentTime = onSeekRequest;
      onTimeUpdate(onSeekRequest);
      onClearSeekRequest();
    }
  }, [onSeekRequest, onTimeUpdate, onClearSeekRequest]);

  // Sync play/pause state
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isPlaying && el.paused) {
      el.play().catch(() => onPlayPause(false));
    } else if (!isPlaying && !el.paused) {
      el.pause();
    }
  }, [isPlaying, onPlayPause]);

  // Real-time 60fps Canvas caption overlay loop
  useEffect(() => {
    let rafId = 0;

    const drawFrame = () => {
      const vid = videoRef.current;
      const canvas = canvasRef.current;
      if (vid && canvas) {
        const w = video.width || 1280;
        const h = video.height || 720;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          renderCaptionsToCanvas(ctx, w, h, vid.currentTime, segments, style);
        }
        if (!vid.paused) {
          onTimeUpdate(vid.currentTime);
        }
      }
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [segments, style, video.width, video.height, onTimeUpdate]);

  const togglePlay = () => {
    onPlayPause(!isPlaying);
  };

  return (
    <div className="flex flex-col items-center justify-center bg-zinc-950/80 rounded-xl border border-zinc-800/80 p-2.5 sm:p-3 h-full min-h-0">
      <div className="relative flex-1 w-full flex items-center justify-center min-h-0 max-h-[46dvh] lg:max-h-full overflow-hidden">
        <div
          className="relative max-h-full max-w-full flex items-center justify-center rounded-lg overflow-hidden bg-black shadow-2xl"
          style={{
            aspectRatio: `${video.width} / ${video.height}`,
          }}
        >
          <video
            ref={videoRef}
            src={video.url}
            muted={muted}
            playsInline
            onClick={togglePlay}
            onEnded={() => onPlayPause(false)}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            className="h-full w-full object-contain cursor-pointer"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
        </div>
      </div>

      {/* Transport Controls */}
      <div className="mt-3 flex w-full items-center gap-3 px-1">
        <button
          onClick={togglePlay}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors shrink-0"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <span className="font-mono text-xs text-zinc-300 w-24 shrink-0">
          {formatTimeDisplay(currentTime)} / {formatTimeDisplay(video.duration)}
        </span>

        <input
          type="range"
          min={0}
          max={Math.max(0.1, video.duration)}
          step={0.01}
          value={currentTime}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (videoRef.current) videoRef.current.currentTime = val;
            onTimeUpdate(val);
          }}
          className="flex-1 accent-amber-500 cursor-pointer h-1.5 bg-zinc-800 rounded-lg"
        />

        <button
          onClick={() => setMuted((m) => !m)}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors shrink-0"
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <span className="hidden sm:inline-block rounded bg-zinc-800/90 px-2 py-1 font-mono text-[11px] text-zinc-400 shrink-0">
          {video.width}×{video.height}
        </span>
      </div>
    </div>
  );
};
