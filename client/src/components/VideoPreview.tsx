import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCw, Volume2, VolumeX } from 'lucide-react';
import {
  CaptionSegment,
  CaptionStyle,
  RenderedTextBox,
  SelectedTextTarget,
  TextLayer,
  VideoMetadata,
} from '../types/caption';
import { renderAllToCanvas } from '../utils/captionRenderer';
import { formatTimeDisplay } from '../utils/srt';

interface TextTransformPatch {
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
}

interface VideoPreviewProps {
  video: VideoMetadata;
  segments: CaptionSegment[];
  textLayers: TextLayer[];
  style: CaptionStyle;
  currentTime: number;
  isPlaying: boolean;
  selectedTarget: SelectedTextTarget | null;
  onSelectTarget: (target: SelectedTextTarget | null) => void;
  onTransformChange: (
    target: SelectedTextTarget,
    patch: TextTransformPatch,
    commitHistory: boolean
  ) => void;
  onTimeUpdate: (time: number) => void;
  onPlayPause: (playing: boolean) => void;
  onSeekRequest: number | null;
  onClearSeekRequest: () => void;
}

const SNAP_THRESHOLD = 0.016;

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  video,
  segments,
  textLayers,
  style,
  currentTime,
  isPlaying,
  selectedTarget,
  onSelectTarget,
  onTransformChange,
  onTimeUpdate,
  onPlayPause,
  onSeekRequest,
  onClearSeekRequest,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const boxesRef = useRef<RenderedTextBox[]>([]);

  const [muted, setMuted] = useState(false);
  const [renderedBoxes, setRenderedBoxes] = useState<RenderedTextBox[]>([]);
  const [guides, setGuides] = useState<{ vCenter: boolean; hCenter: boolean }>({
    vCenter: false,
    hCenter: false,
  });
  const [dragHud, setDragHud] = useState<string | null>(null);

  // Sync external seek requests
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

  // Real-time 60fps Canvas caption & text layer overlay loop
  useEffect(() => {
    let rafId = 0;
    let lastBoxSig = '';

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
          const boxes = renderAllToCanvas(
            ctx,
            w,
            h,
            vid.currentTime,
            segments,
            style,
            textLayers
          );
          boxesRef.current = boxes;

          const sig = boxes
            .map(
              (b) =>
                `${b.kind}:${b.id}:${Math.round(b.cx)}:${Math.round(b.cy)}:${Math.round(b.width)}:${Math.round(b.height)}:${Math.round(b.rotation)}`
            )
            .join('|');
          if (sig !== lastBoxSig) {
            lastBoxSig = sig;
            setRenderedBoxes(boxes);
          }
        }
        if (!vid.paused) {
          onTimeUpdate(vid.currentTime);
        }
      }
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [segments, textLayers, style, video.width, video.height, onTimeUpdate]);

  const togglePlay = () => {
    onPlayPause(!isPlaying);
  };

  const hitTestBox = (clientX: number, clientY: number): RenderedTextBox | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * (video.width || 1280);
    const py = ((clientY - rect.top) / rect.height) * (video.height || 720);

    // Check topmost rendered boxes first
    for (let i = boxesRef.current.length - 1; i >= 0; i--) {
      const box = boxesRef.current[i];
      const dx = px - box.cx;
      const dy = py - box.cy;
      const rad = (-box.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const pad = Math.max(24, (video.width || 1280) * 0.02);
      if (
        Math.abs(lx) <= box.width / 2 + pad &&
        Math.abs(ly) <= box.height / 2 + pad
      ) {
        return box;
      }
    }
    return null;
  };

  const startMoveDrag = (
    e: React.PointerEvent<HTMLElement>,
    box: RenderedTextBox
  ) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;

    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);

    const rect = stage.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startNormX = box.normX;
    const startNormY = box.normY;
    let moved = false;

    const target: SelectedTextTarget = { kind: box.kind, id: box.id };
    onSelectTarget(target);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;

      let nextX = Math.max(0.05, Math.min(0.95, startNormX + dx / rect.width));
      let nextY = Math.max(0.05, Math.min(0.95, startNormY + dy / rect.height));

      const snapV = Math.abs(nextX - 0.5) < SNAP_THRESHOLD;
      const snapH = Math.abs(nextY - 0.5) < SNAP_THRESHOLD;
      if (snapV) nextX = 0.5;
      if (snapH) nextY = 0.5;

      setGuides({ vCenter: snapV, hCenter: snapH });
      setDragHud(
        `X ${Math.round(nextX * 100)}% • Y ${Math.round(nextY * 100)}%`
      );
      onTransformChange(
        target,
        { x: Number(nextX.toFixed(4)), y: Number(nextY.toFixed(4)) },
        false
      );
    };

    const onUp = (ev: PointerEvent) => {
      targetEl.releasePointerCapture(ev.pointerId);
      targetEl.removeEventListener('pointermove', onMove);
      targetEl.removeEventListener('pointerup', onUp);
      targetEl.removeEventListener('pointercancel', onUp);
      setGuides({ vCenter: false, hCenter: false });
      setDragHud(null);
      if (moved) {
        onTransformChange(target, {}, true);
      }
    };

    targetEl.addEventListener('pointermove', onMove);
    targetEl.addEventListener('pointerup', onUp);
    targetEl.addEventListener('pointercancel', onUp);
  };

  const startResizeDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    box: RenderedTextBox
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    const handleEl = e.currentTarget;
    handleEl.setPointerCapture(e.pointerId);

    const rect = stage.getBoundingClientRect();
    const centerClientX = rect.left + box.normX * rect.width;
    const centerClientY = rect.top + box.normY * rect.height;
    const startDist = Math.max(
      12,
      Math.hypot(e.clientX - centerClientX, e.clientY - centerClientY)
    );
    const startScale = box.scale || 1;
    const target: SelectedTextTarget = { kind: box.kind, id: box.id };

    const onMove = (ev: PointerEvent) => {
      const dist = Math.max(
        10,
        Math.hypot(ev.clientX - centerClientX, ev.clientY - centerClientY)
      );
      const nextScale = Math.max(
        0.35,
        Math.min(3.5, Number((startScale * (dist / startDist)).toFixed(3)))
      );
      setDragHud(`${Math.round(nextScale * 100)}%`);
      onTransformChange(target, { scale: nextScale }, false);
    };

    const onUp = (ev: PointerEvent) => {
      handleEl.releasePointerCapture(ev.pointerId);
      handleEl.removeEventListener('pointermove', onMove);
      handleEl.removeEventListener('pointerup', onUp);
      handleEl.removeEventListener('pointercancel', onUp);
      setDragHud(null);
      onTransformChange(target, {}, true);
    };

    handleEl.addEventListener('pointermove', onMove);
    handleEl.addEventListener('pointerup', onUp);
    handleEl.addEventListener('pointercancel', onUp);
  };

  const startRotateDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    box: RenderedTextBox
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    const handleEl = e.currentTarget;
    handleEl.setPointerCapture(e.pointerId);

    const rect = stage.getBoundingClientRect();
    const centerClientX = rect.left + box.normX * rect.width;
    const centerClientY = rect.top + box.normY * rect.height;
    const startAngle =
      (Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX) * 180) /
      Math.PI;
    const startRotation = box.rotation || 0;
    const target: SelectedTextTarget = { kind: box.kind, id: box.id };

    const onMove = (ev: PointerEvent) => {
      const curAngle =
        (Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX) *
          180) /
        Math.PI;
      let deg = startRotation + (curAngle - startAngle);
      // Normalize to -180..180
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;

      // Snap near 0, 90, -90, 180
      for (const snap of [0, 90, -90, 180, -180]) {
        if (Math.abs(deg - snap) < 3.5) {
          deg = snap === -180 ? 180 : snap;
          break;
        }
      }

      const rounded = Math.round(deg);
      setDragHud(`${rounded}°`);
      onTransformChange(target, { rotation: rounded }, false);
    };

    const onUp = (ev: PointerEvent) => {
      handleEl.releasePointerCapture(ev.pointerId);
      handleEl.removeEventListener('pointermove', onMove);
      handleEl.removeEventListener('pointerup', onUp);
      handleEl.removeEventListener('pointercancel', onUp);
      setDragHud(null);
      onTransformChange(target, {}, true);
    };

    handleEl.addEventListener('pointermove', onMove);
    handleEl.addEventListener('pointerup', onUp);
    handleEl.addEventListener('pointercancel', onUp);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const hit = hitTestBox(e.clientX, e.clientY);
    if (hit) {
      startMoveDrag(e, hit);
    } else if (selectedTarget) {
      onSelectTarget(null);
    } else {
      togglePlay();
    }
  };

  const activeSelectedBox = selectedTarget
    ? renderedBoxes.find(
        (b) => b.kind === selectedTarget.kind && b.id === selectedTarget.id
      )
    : null;

  const vw = video.width || 1280;
  const vh = video.height || 720;

  return (
    <div className="flex flex-col items-center justify-center bg-zinc-950/80 rounded-xl border border-zinc-800/80 p-2.5 sm:p-3 h-full min-h-0">
      <div className="relative flex-1 w-full flex items-center justify-center min-h-0 max-h-[46dvh] lg:max-h-full overflow-hidden">
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          className="relative max-h-full max-w-full flex items-center justify-center rounded-lg overflow-hidden bg-black shadow-2xl select-none touch-none"
          style={{
            aspectRatio: `${video.width} / ${video.height}`,
          }}
        >
          <video
            ref={videoRef}
            src={video.url}
            muted={muted}
            playsInline
            onEnded={() => onPlayPause(false)}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            className="h-full w-full object-contain pointer-events-none"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />

          {/* CapCut Center Alignment Guides */}
          {guides.vCenter && (
            <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px border-l-2 border-dashed border-cyan-400/90 shadow-[0_0_8px_rgba(34,211,238,0.8)] z-20" />
          )}
          {guides.hCenter && (
            <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px border-t-2 border-dashed border-cyan-400/90 shadow-[0_0_8px_rgba(34,211,238,0.8)] z-20" />
          )}

          {/* CapCut Selection Box, Corner Resize Handles & Rotation Handle */}
          {activeSelectedBox && (
            <div
              onPointerDown={(e) => startMoveDrag(e, activeSelectedBox)}
              style={{
                left: `${(activeSelectedBox.cx / vw) * 100}%`,
                top: `${(activeSelectedBox.cy / vh) * 100}%`,
                width: `${Math.max(8, (activeSelectedBox.width / vw) * 100)}%`,
                height: `${Math.max(5, (activeSelectedBox.height / vh) * 100)}%`,
                transform: `translate(-50%, -50%) rotate(${activeSelectedBox.rotation}deg)`,
              }}
              className="absolute border-2 border-amber-400 rounded-md cursor-move z-30 shadow-[0_0_0_1px_rgba(0,0,0,0.5)] touch-none"
            >
              {/* Corner Resize Handles */}
              <div
                onPointerDown={(e) => startResizeDrag(e, activeSelectedBox)}
                title="Drag to resize"
                className="absolute -top-2 -left-2 h-4 w-4 rounded-full bg-white border-2 border-amber-500 shadow cursor-nwse-resize touch-none"
              />
              <div
                onPointerDown={(e) => startResizeDrag(e, activeSelectedBox)}
                title="Drag to resize"
                className="absolute -top-2 -right-2 h-4 w-4 rounded-full bg-white border-2 border-amber-500 shadow cursor-nesw-resize touch-none"
              />
              <div
                onPointerDown={(e) => startResizeDrag(e, activeSelectedBox)}
                title="Drag to resize"
                className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full bg-white border-2 border-amber-500 shadow cursor-nesw-resize touch-none"
              />
              <div
                onPointerDown={(e) => startResizeDrag(e, activeSelectedBox)}
                title="Drag to resize"
                className="absolute -bottom-2 -right-2 h-4 w-4 rounded-full bg-white border-2 border-amber-500 shadow cursor-nwse-resize touch-none"
              />

              {/* Rotation Handle */}
              <div
                onPointerDown={(e) => startRotateDrag(e, activeSelectedBox)}
                title="Drag to rotate"
                className="absolute left-1/2 -top-9 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-zinc-900 border-2 border-amber-500 shadow">
                  <RotateCw className="h-3 w-3" />
                </div>
                <div className="h-3 w-0.5 bg-amber-400" />
              </div>
            </div>
          )}

          {/* Live Drag/Scale/Rotation HUD */}
          {dragHud && (
            <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-zinc-950/90 border border-amber-500/50 px-3 py-1 font-mono text-[11px] font-semibold text-amber-300 shadow-lg z-40">
              {dragHud}
            </div>
          )}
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
