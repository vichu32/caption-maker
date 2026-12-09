import React from 'react';
import { CheckCircle2, Download, FileText, Loader2, ShieldCheck, X } from 'lucide-react';
import { ExportProgress, VideoMetadata } from '../types/caption';

interface ExportModalProps {
  isOpen: boolean;
  video: VideoMetadata;
  progress: ExportProgress;
  exportedUrl: string | null;
  exportMode: 'fast' | '4k';
  onChangeExportMode: (mode: 'fast' | '4k') => void;
  onClose: () => void;
  onStartExport: () => void;
  onDownloadSrt: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  video,
  progress,
  exportedUrl,
  exportMode,
  onChangeExportMode,
  onClose,
  onStartExport,
  onDownloadSrt,
}) => {
  if (!isOpen) return null;

  const isBusy =
    progress.stage === 'loading-ffmpeg' ||
    progress.stage === 'rendering-frames' ||
    progress.stage === 'encoding-video';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Export Captioned Video</h2>
          <button
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Export Quality Selector */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onChangeExportMode('fast')}
            className={`rounded-xl border p-2.5 text-left transition-all ${
              exportMode === 'fast'
                ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <div className="text-xs font-semibold">Fast Clear (Mobile)</div>
            <div className="text-[11px] opacity-80 mt-0.5">
              Original res • 30fps • 20Mbps
            </div>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onChangeExportMode('4k')}
            className={`rounded-xl border p-2.5 text-left transition-all ${
              exportMode === '4k'
                ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <div className="text-xs font-semibold">4K Ultra HD</div>
            <div className="text-[11px] opacity-80 mt-0.5">
              4K UHD • 50fps • 50Mbps
            </div>
          </button>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 space-y-2 text-xs">
          <div className="flex justify-between text-zinc-300">
            <span className="text-zinc-500">Output Format</span>
            <span className="font-mono">MP4 (H.264)</span>
          </div>
          <div className="flex justify-between text-zinc-300">
            <span className="text-zinc-500">Resolution</span>
            <span className="font-mono text-amber-300">
              {exportMode === '4k'
                ? `${video.width >= video.height ? '3840×2160' : '2160×3840'} (4K UHD)`
                : `${video.width}×${video.height} (Original)`}
            </span>
          </div>
          <div className="flex justify-between text-zinc-300">
            <span className="text-zinc-500">Frame Rate & Bitrate</span>
            <span className="font-mono text-amber-300">
              {exportMode === '4k' ? '50 fps • 50 Mbps' : '30 fps • 20 Mbps'}
            </span>
          </div>
          <div className="flex justify-between text-emerald-300">
            <span className="text-zinc-500">Tamil Voiceover</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" />
              Original Audio Preserved
            </span>
          </div>
        </div>

        {progress.stage !== 'idle' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 flex items-center gap-2">
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />}
                {progress.stage === 'done' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                )}
                {progress.message}
              </span>
              <span className="font-mono text-zinc-400">{progress.percent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full transition-all duration-200 ${
                  progress.stage === 'error'
                    ? 'bg-red-500'
                    : progress.stage === 'done'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                }`}
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {!exportedUrl ? (
            <button
              onClick={onStartExport}
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Rendering MP4...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Render & Export MP4
                </>
              )}
            </button>
          ) : (
            <a
              href={exportedUrl}
              download={`tanglish-${video.name.replace(/\.[^/.]+$/, '')}.mp4`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download Captioned MP4
            </a>
          )}

          <button
            onClick={onDownloadSrt}
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/70 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            Download Optional SRT Subtitles
          </button>
        </div>
      </div>
    </div>
  );
};
