import React, { useRef, useState } from 'react';
import { Cpu, Film, KeyRound, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { GeminiModelOption } from '../types/caption';

interface VideoUploadProps {
  onFileSelected: (file: File) => void;
  backendConfigured: boolean | null;
  models: GeminiModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  customApiKey: string;
  onChangeCustomApiKey: (key: string) => void;
}

export const VideoUpload: React.FC<VideoUploadProps> = ({
  onFileSelected,
  backendConfigured,
  models,
  selectedModel,
  onSelectModel,
  customApiKey,
  onChangeCustomApiKey,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('video/')) {
      alert('Please select a valid video file (MP4, MOV, WebM).');
      return;
    }
    onFileSelected(file);
  };

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Tamil Voiceover → Animated Tanglish Captions
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Tanglish Animated Caption Studio
          </h1>
          <p className="text-sm text-zinc-400 max-w-lg mx-auto">
            Upload your finished Tamil video. We transcribe the spoken Tamil, convert it
            to phonetic Tanglish (never translated), and burn studio-grade animated
            captions while keeping your original video and audio untouched.
          </p>
        </div>

        {backendConfigured === false && !customApiKey.trim() && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200">
            <strong className="font-semibold">Backend API key not configured:</strong>{' '}
            Set <code className="rounded bg-zinc-900 px-1.5 py-0.5">GEMINI_API_KEY</code>{' '}
            in <code className="rounded bg-zinc-900 px-1.5 py-0.5">server/.env</code> or
            paste your key below to enable automatic Tamil transcription.
          </div>
        )}

        {/* Gemini Model & Optional API Key */}
        <div className="space-y-3 rounded-xl border border-zinc-800/90 bg-zinc-900/60 px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <Cpu className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="font-medium text-zinc-100">Gemini Model</span>
            </div>
            <select
              value={selectedModel}
              onChange={(e) => onSelectModel(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-100 focus:border-amber-500 focus:outline-none"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.description}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <KeyRound className="h-4 w-4 text-amber-400 shrink-0" />
              <div>
                <span className="font-medium text-zinc-100">Gemini API Key</span>
                <span className="ml-2 text-zinc-500">
                  (leave blank to use <code className="text-zinc-400">server/.env</code>)
                </span>
              </div>
            </div>
            <input
              type="password"
              value={customApiKey}
              onChange={(e) => onChangeCustomApiKey(e.target.value)}
              placeholder={
                backendConfigured
                  ? 'Using server/.env key (optional override)'
                  : 'Paste AIza... Gemini API key'
              }
              className="sm:w-64 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`group cursor-pointer rounded-2xl border-2 border-dashed p-12 text-center transition-all ${
            isDragging
              ? 'border-amber-400 bg-amber-500/10 scale-[1.01]'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900/80'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/*"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-800/80 text-amber-400 group-hover:scale-105 transition-transform">
            <Upload className="h-8 w-8" />
          </div>
          <p className="text-base font-semibold text-zinc-100">
            Drop your Tamil video here, or click to browse
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Supports MP4, MOV, WebM • Processed locally in your browser via FFmpeg.wasm
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-400">
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-zinc-200">Original Audio Preserved</p>
              <p className="mt-0.5 text-zinc-400">
                Your Tamil voiceover is never replaced, translated, or re-generated.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
            <Film className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-zinc-200">Example Output</p>
              <p className="mt-0.5 text-zinc-400">
                “UNGAL VANIGATHAI / ADUTHA KATTATHIRKU / KONDU SELLA THAYARA?”
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
