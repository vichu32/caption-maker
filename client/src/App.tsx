import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  Palette,
  RotateCcw,
  Sparkles,
  Subtitles,
} from 'lucide-react';
import {
  CaptionSegment,
  CaptionStyle,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_GEMINI_MODELS,
  ExportProgress,
  GeminiModelOption,
  VideoMetadata,
} from './types/caption';
import {
  exportCaptionedVideo,
  extractAudioForTranscription,
} from './utils/ffmpegService';
import { generateSrt, redistributeWordTimings } from './utils/srt';
import { VideoUpload } from './components/VideoUpload';
import { VideoPreview } from './components/VideoPreview';
import { Timeline } from './components/Timeline';
import { CaptionEditor } from './components/CaptionEditor';
import { StylePanel } from './components/StylePanel';
import { ExportModal } from './components/ExportModal';

function readVideoMetadata(file: File): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.onloadedmetadata = () => {
      resolve({
        file,
        url,
        name: file.name,
        duration: Number.isFinite(vid.duration) ? vid.duration : 10,
        width: vid.videoWidth || 1280,
        height: vid.videoHeight || 720,
      });
    };
    vid.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read video metadata.'));
    };
    vid.src = url;
  });
}

export function App() {
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [models, setModels] = useState<GeminiModelOption[]>(DEFAULT_GEMINI_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.5-flash-lite');
  const [customApiKey, setCustomApiKey] = useState<string>(() => {
    return localStorage.getItem('tanglish_gemini_api_key') || '';
  });

  const handleApiKeyChange = (key: string) => {
    setCustomApiKey(key);
    if (key.trim()) {
      localStorage.setItem('tanglish_gemini_api_key', key.trim());
    } else {
      localStorage.removeItem('tanglish_gemini_api_key');
    }
  };
  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [segments, setSegments] = useState<CaptionSegment[]>([]);
  const [style, setStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [seekRequest, setSeekRequest] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<'captions' | 'style'>('captions');
  const [casing, setCasing] = useState<'uppercase' | 'title'>('uppercase');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeStatus, setTranscribeStatus] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    stage: 'idle',
    percent: 0,
    message: '',
  });

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        setBackendConfigured(Boolean(data.configured));
        if (Array.isArray(data.availableModels) && data.availableModels.length > 0) {
          setModels(data.availableModels);
        }
        if (typeof data.model === 'string' && data.model) {
          setSelectedModel(data.model);
        }
      })
      .catch(() => setBackendConfigured(false));
  }, []);

  const runTranscription = useCallback(
    async (
      targetVideo: VideoMetadata,
      targetCasing: 'uppercase' | 'title',
      targetModel: string
    ) => {
      setIsTranscribing(true);
      setErrorBanner(null);
      try {
        const audioBlob = await extractAudioForTranscription(
          targetVideo.file,
          (msg) => setTranscribeStatus(msg)
        );

        setTranscribeStatus(
          `Transcribing Tamil speech with ${targetModel}...`
        );
        const form = new FormData();
        form.append('audio', audioBlob, 'audio.mp3');
        form.append('casing', targetCasing);
        form.append('model', targetModel);
        form.append('duration', String(targetVideo.duration));

        const headers: Record<string, string> = {};
        if (customApiKey.trim()) {
          headers['x-gemini-api-key'] = customApiKey.trim();
        }

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers,
          body: form,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Transcription request failed.');
        }

        const nextSegments: CaptionSegment[] = data.segments ?? [];
        setSegments(nextSegments);
        if (nextSegments.length > 0) {
          setSelectedSegmentId(nextSegments[0].id);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to transcribe audio.';
        setErrorBanner(msg);
      } finally {
        setIsTranscribing(false);
        setTranscribeStatus('');
      }
    },
    [customApiKey]
  );

  const handleFileSelected = async (file: File) => {
    try {
      if (video?.url) URL.revokeObjectURL(video.url);
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      setExportedUrl(null);
      setSegments([]);
      setCurrentTime(0);
      setIsPlaying(false);

      const meta = await readVideoMetadata(file);
      setVideo(meta);

      if (backendConfigured !== false || customApiKey.trim()) {
        await runTranscription(meta, casing, selectedModel);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to load video.'
      );
    }
  };

  const handleLoadSampleCaptions = () => {
    const dur = video?.duration ?? 9;
    const step = Math.min(2.5, dur / 3);
    const samples = [
      {
        tamil: 'உங்கள் வணிகத்தை',
        tanglish:
          casing === 'uppercase' ? 'UNGAL VANIGATHAI' : 'Ungal Vanigathai',
        start: 0.2,
        end: Math.max(1.2, step),
      },
      {
        tamil: 'அடுத்த கட்டத்திற்கு',
        tanglish:
          casing === 'uppercase' ? 'ADUTHA KATTATHIRKU' : 'Adutha Kattathirku',
        start: Math.max(1.2, step),
        end: Math.max(2.4, step * 2),
      },
      {
        tamil: 'கொண்டு செல்ல தயாரா?',
        tanglish:
          casing === 'uppercase'
            ? 'KONDU SELLA THAYARA?'
            : 'Kondu Sella Thayara?',
        start: Math.max(2.4, step * 2),
        end: Math.min(dur, Math.max(3.8, step * 3)),
      },
    ];

    setSegments(
      samples.map((s, idx) => ({
        id: `sample-${idx + 1}-${Date.now()}`,
        tamilText: s.tamil,
        tanglishText: s.tanglish,
        startTime: Number(s.start.toFixed(2)),
        endTime: Number(s.end.toFixed(2)),
        words: redistributeWordTimings(s.tanglish, s.start, s.end),
      }))
    );
  };

  const handleUpdateSegment = (updated: CaptionSegment) => {
    setSegments((prev) =>
      prev
        .map((s) => (s.id === updated.id ? updated : s))
        .sort((a, b) => a.startTime - b.startTime)
    );
  };

  const handleDeleteSegment = (id: string) => {
    setSegments((prev) => prev.filter((s) => s.id !== id));
    if (selectedSegmentId === id) setSelectedSegmentId(null);
  };

  const handleAddSegment = () => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(
      Math.min(video?.duration ?? start + 2, start + 2).toFixed(2)
    );
    const text = casing === 'uppercase' ? 'NEW TANGLISH CAPTION' : 'New Tanglish Caption';
    const newSeg: CaptionSegment = {
      id: `seg-${Date.now()}`,
      tamilText: '',
      tanglishText: text,
      startTime: start,
      endTime: Math.max(start + 0.5, end),
      words: redistributeWordTimings(text, start, Math.max(start + 0.5, end)),
    };
    setSegments((prev) =>
      [...prev, newSeg].sort((a, b) => a.startTime - b.startTime)
    );
    setSelectedSegmentId(newSeg.id);
  };

  const handleSplitSegment = (seg: CaptionSegment) => {
    const words = seg.tanglishText.trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return;
    const midIdx = Math.ceil(words.length / 2);
    const firstText = words.slice(0, midIdx).join(' ');
    const secondText = words.slice(midIdx).join(' ');
    const midTime = Number(((seg.startTime + seg.endTime) / 2).toFixed(2));

    const first: CaptionSegment = {
      ...seg,
      tanglishText: firstText,
      endTime: midTime,
      words: redistributeWordTimings(firstText, seg.startTime, midTime),
    };
    const second: CaptionSegment = {
      id: `seg-split-${Date.now()}`,
      tamilText: seg.tamilText,
      tanglishText: secondText,
      startTime: midTime,
      endTime: seg.endTime,
      words: redistributeWordTimings(secondText, midTime, seg.endTime),
    };

    setSegments((prev) =>
      prev
        .flatMap((s) => (s.id === seg.id ? [first, second] : [s]))
        .sort((a, b) => a.startTime - b.startTime)
    );
  };

  const handleDownloadSrt = () => {
    const srtContent = generateSrt(segments);
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(video?.name || 'captions').replace(/\.[^/.]+$/, '')}-tanglish.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartExport = async () => {
    if (!video) return;
    setIsPlaying(false);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      setExportedUrl(null);
    }

    try {
      const mp4Blob = await exportCaptionedVideo(
        video.file,
        segments,
        style,
        video.width,
        video.height,
        video.duration,
        (prog) => setExportProgress(prog)
      );
      const url = URL.createObjectURL(mp4Blob);
      setExportedUrl(url);
    } catch (err) {
      setExportProgress({
        stage: 'error',
        percent: 0,
        message:
          err instanceof Error ? err.message : 'Export failed in FFmpeg.wasm.',
      });
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Top Navbar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/90 px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-zinc-950 font-black text-sm">
            TA
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-white">
              Tanglish Caption Studio
            </span>
            {video && (
              <span className="ml-3 hidden md:inline-block rounded bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-xs text-zinc-400">
                {video.name}
              </span>
            )}
          </div>
        </div>

        {video && (
          <div className="flex items-center gap-2">
            {segments.length === 0 && !isTranscribing && (
              <button
                onClick={handleLoadSampleCaptions}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Load Demo Captions
              </button>
            )}

            <button
              onClick={() => {
                if (video.url) URL.revokeObjectURL(video.url);
                setVideo(null);
                setSegments([]);
                setErrorBanner(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Video
            </button>

            <button
              onClick={handleDownloadSrt}
              disabled={segments.length === 0}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
            >
              <FileText className="h-3.5 w-3.5" />
              SRT
            </button>

            <button
              onClick={() => {
                setExportProgress({ stage: 'idle', percent: 0, message: '' });
                setExportedUrl(null);
                setExportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Export MP4
            </button>
          </div>
        )}
      </header>

      {errorBanner && (
        <div className="flex items-center justify-between gap-3 border-b border-red-900/60 bg-red-950/50 px-4 py-2 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            onClick={() => setErrorBanner(null)}
            className="rounded px-2 py-0.5 text-red-300 hover:bg-red-900/50"
          >
            Dismiss
          </button>
        </div>
      )}

      {!video ? (
        <VideoUpload
          onFileSelected={handleFileSelected}
          backendConfigured={backendConfigured}
          models={models}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          customApiKey={customApiKey}
          onChangeCustomApiKey={handleApiKeyChange}
        />
      ) : (
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0 overflow-hidden">
          {/* Left: Video Preview + Timeline */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3 min-h-0">
            <div className="flex-1 min-h-0">
              <VideoPreview
                video={video}
                segments={segments}
                style={style}
                currentTime={currentTime}
                isPlaying={isPlaying}
                onTimeUpdate={setCurrentTime}
                onPlayPause={setIsPlaying}
                onSeekRequest={seekRequest}
                onClearSeekRequest={() => setSeekRequest(null)}
              />
            </div>

            <Timeline
              duration={video.duration}
              currentTime={currentTime}
              segments={segments}
              selectedSegmentId={selectedSegmentId}
              onSelectSegment={(seg) => setSelectedSegmentId(seg.id)}
              onSeek={(t) => setSeekRequest(t)}
            />
          </div>

          {/* Right: Caption Editor & Style/Animation Panel */}
          <aside className="lg:col-span-5 xl:col-span-4 flex flex-col rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 min-h-0 overflow-hidden">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1 mb-3 border border-zinc-800/80 shrink-0">
              <button
                onClick={() => setActiveTab('captions')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  activeTab === 'captions'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Subtitles className="h-3.5 w-3.5" />
                Captions ({segments.length})
              </button>
              <button
                onClick={() => setActiveTab('style')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  activeTab === 'style'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                Animation & Style
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              {activeTab === 'captions' ? (
                <CaptionEditor
                  segments={segments}
                  selectedSegmentId={selectedSegmentId}
                  currentTime={currentTime}
                  isTranscribing={isTranscribing}
                  transcribeStatus={transcribeStatus}
                  casing={casing}
                  onChangeCasing={setCasing}
                  models={models}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  onRetranscribe={() =>
                    runTranscription(video, casing, selectedModel)
                  }
                  onSelectSegment={(seg) => {
                    setSelectedSegmentId(seg.id);
                    setSeekRequest(seg.startTime);
                  }}
                  onUpdateSegment={handleUpdateSegment}
                  onDeleteSegment={handleDeleteSegment}
                  onAddSegment={handleAddSegment}
                  onSplitSegment={handleSplitSegment}
                />
              ) : (
                <StylePanel style={style} onChange={setStyle} />
              )}
            </div>
          </aside>
        </main>
      )}

      {video && (
        <ExportModal
          isOpen={exportOpen}
          video={video}
          progress={exportProgress}
          exportedUrl={exportedUrl}
          onClose={() => setExportOpen(false)}
          onStartExport={handleStartExport}
          onDownloadSrt={handleDownloadSrt}
        />
      )}
    </div>
  );
}

export default App;
