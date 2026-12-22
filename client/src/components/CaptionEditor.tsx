import React from 'react';
import { Plus, Scissors, Sparkles, Trash2, Type } from 'lucide-react';
import {
  CaptionSegment,
  GeminiModelOption,
  SelectedTextTarget,
  TextLayer,
} from '../types/caption';
import { redistributeWordTimings } from '../utils/srt';

interface CaptionEditorProps {
  segments: CaptionSegment[];
  textLayers: TextLayer[];
  selectedSegmentId: string | null;
  selectedTarget: SelectedTextTarget | null;
  currentTime: number;
  isTranscribing: boolean;
  transcribeStatus: string;
  casing: 'uppercase' | 'title';
  onChangeCasing: (casing: 'uppercase' | 'title') => void;
  models: GeminiModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  onRetranscribe: () => void;
  onSelectSegment: (seg: CaptionSegment) => void;
  onUpdateSegment: (updated: CaptionSegment) => void;
  onDeleteSegment: (id: string) => void;
  onAddSegment: () => void;
  onSplitSegment: (seg: CaptionSegment) => void;
  onAddTextLayer: () => void;
  onSelectTextLayer: (layer: TextLayer) => void;
  onUpdateTextLayer: (updated: TextLayer) => void;
  onDeleteTextLayer: (id: string) => void;
}

export const CaptionEditor: React.FC<CaptionEditorProps> = ({
  segments,
  textLayers,
  selectedSegmentId,
  selectedTarget,
  currentTime,
  isTranscribing,
  transcribeStatus,
  casing,
  onChangeCasing,
  models,
  selectedModel,
  onSelectModel,
  onRetranscribe,
  onSelectSegment,
  onUpdateSegment,
  onDeleteSegment,
  onAddSegment,
  onSplitSegment,
  onAddTextLayer,
  onSelectTextLayer,
  onUpdateTextLayer,
  onDeleteTextLayer,
}) => {
  const handleTextChange = (seg: CaptionSegment, newText: string) => {
    onUpdateSegment({
      ...seg,
      tanglishText: newText,
      words: redistributeWordTimings(newText, seg.startTime, seg.endTime),
    });
  };

  const handleTimeChange = (
    seg: CaptionSegment,
    field: 'startTime' | 'endTime',
    value: number
  ) => {
    if (!Number.isFinite(value) || value < 0) return;
    const nextStart = field === 'startTime' ? value : seg.startTime;
    const nextEnd = field === 'endTime' ? value : seg.endTime;
    const clampedEnd = Math.max(nextStart + 0.2, nextEnd);
    onUpdateSegment({
      ...seg,
      startTime: Number(nextStart.toFixed(2)),
      endTime: Number(clampedEnd.toFixed(2)),
      words: redistributeWordTimings(seg.tanglishText, nextStart, clampedEnd),
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header / Re-transcribe */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/80">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Tanglish Captions
          </h2>
          <p className="text-[11px] text-zinc-400">
            Edit text or timing; word highlights auto-sync
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value)}
            disabled={isTranscribing}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none max-w-[155px]"
            title="Choose Gemini model"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={casing}
            onChange={(e) =>
              onChangeCasing(e.target.value as 'uppercase' | 'title')
            }
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
            title="Transcription casing"
          >
            <option value="uppercase">UPPERCASE</option>
            <option value="title">Title Case</option>
          </select>

          <button
            onClick={onRetranscribe}
            disabled={isTranscribing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isTranscribing ? 'Analyzing...' : 'Transcribe'}
          </button>

          <button
            onClick={onAddSegment}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
            title="Add caption at current time"
          >
            <Plus className="h-3.5 w-3.5" />
            Caption
          </button>

          <button
            onClick={onAddTextLayer}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors"
            title="Add an independent draggable text layer"
          >
            <Type className="h-3.5 w-3.5" />
            + Text Layer
          </button>
        </div>
      </div>

      {isTranscribing && (
        <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
          <span>{transcribeStatus || 'Transcribing Tamil audio...'}</span>
        </div>
      )}

      {/* Segments & Text Layers list */}
      <div className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-1">
        {textLayers.length > 0 && (
          <div className="space-y-2 pb-2 border-b border-zinc-800/80">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              <span className="flex items-center gap-1.5">
                <Type className="h-3 w-3" />
                Text Layers ({textLayers.length})
              </span>
              <span className="text-[10px] font-normal text-zinc-500">
                Drag on preview
              </span>
            </div>

            {textLayers.map((layer, lIdx) => {
              const isLayerSelected =
                selectedTarget?.kind === 'layer' &&
                selectedTarget.id === layer.id;
              const isLayerVisible =
                currentTime >= layer.startTime && currentTime <= layer.endTime;

              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectTextLayer(layer)}
                  className={`rounded-xl border p-2.5 transition-colors cursor-pointer ${
                    isLayerSelected
                      ? 'border-cyan-400 bg-cyan-500/10'
                      : isLayerVisible
                        ? 'border-cyan-500/40 bg-zinc-900/70'
                        : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono text-[11px] font-semibold text-cyan-300">
                      Layer #{lIdx + 1}
                    </span>

                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        inputMode="decimal"
                        step={0.1}
                        min={0}
                        value={layer.startTime}
                        onChange={(e) =>
                          onUpdateTextLayer({
                            ...layer,
                            startTime: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-14 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-center font-mono text-xs text-zinc-100"
                      />
                      <span className="text-[11px] text-zinc-500">→</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step={0.1}
                        min={0}
                        value={layer.endTime}
                        onChange={(e) =>
                          onUpdateTextLayer({
                            ...layer,
                            endTime: Math.max(
                              layer.startTime + 0.2,
                              Number(e.target.value) || layer.startTime + 1
                            ),
                          })
                        }
                        className="w-14 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-center font-mono text-xs text-zinc-100"
                      />
                      <button
                        onClick={() => onDeleteTextLayer(layer.id)}
                        className="rounded p-1 text-zinc-400 hover:bg-red-950/60 hover:text-red-400"
                        title="Delete text layer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={layer.text}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateTextLayer({ ...layer, text: e.target.value })
                    }
                    className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-white focus:border-cyan-400 focus:outline-none"
                    placeholder="Enter overlay text..."
                  />
                </div>
              );
            })}
          </div>
        )}
        {segments.length === 0 && !isTranscribing && (
          <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-400">
            No captions yet. Click <strong>Transcribe</strong> to analyze Tamil audio
            with Gemini, or click <strong>Add</strong> to create captions manually.
          </div>
        )}

        {segments.map((seg, index) => {
          const isActive =
            currentTime >= seg.startTime && currentTime <= seg.endTime;
          const isSelected = seg.id === selectedSegmentId;

          return (
            <div
              key={seg.id}
              onClick={() => onSelectSegment(seg)}
              className={`rounded-xl border p-3 transition-colors cursor-pointer ${
                isActive
                  ? 'border-amber-500/70 bg-amber-500/10'
                  : isSelected
                    ? 'border-zinc-600 bg-zinc-900'
                    : 'border-zinc-800/90 bg-zinc-900/50 hover:border-zinc-700'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="font-mono text-[11px] font-semibold text-zinc-400">
                  #{index + 1}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Start Time Stepper */}
                  <div
                    className="flex items-center rounded-lg border border-zinc-700 bg-zinc-950 overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleTimeChange(
                          seg,
                          'startTime',
                          Math.max(0, Number((seg.startTime - 0.1).toFixed(2)))
                        )
                      }
                      className="px-2 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:bg-zinc-700"
                      title="Start -0.1s"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      inputMode="decimal"
                      step={0.1}
                      min={0}
                      value={seg.startTime}
                      onChange={(e) =>
                        handleTimeChange(seg, 'startTime', Number(e.target.value))
                      }
                      className="w-12 bg-transparent py-1 text-center font-mono text-xs text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleTimeChange(
                          seg,
                          'startTime',
                          Number((seg.startTime + 0.1).toFixed(2))
                        )
                      }
                      className="px-2 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:bg-zinc-700"
                      title="Start +0.1s"
                    >
                      +
                    </button>
                  </div>

                  <span className="text-[11px] text-zinc-500">→</span>

                  {/* End Time Stepper */}
                  <div
                    className="flex items-center rounded-lg border border-zinc-700 bg-zinc-950 overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleTimeChange(
                          seg,
                          'endTime',
                          Math.max(0, Number((seg.endTime - 0.1).toFixed(2)))
                        )
                      }
                      className="px-2 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:bg-zinc-700"
                      title="End -0.1s"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      inputMode="decimal"
                      step={0.1}
                      min={0}
                      value={seg.endTime}
                      onChange={(e) =>
                        handleTimeChange(seg, 'endTime', Number(e.target.value))
                      }
                      className="w-12 bg-transparent py-1 text-center font-mono text-xs text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleTimeChange(
                          seg,
                          'endTime',
                          Number((seg.endTime + 0.1).toFixed(2))
                        )
                      }
                      className="px-2 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 active:bg-zinc-700"
                      title="End +0.1s"
                    >
                      +
                    </button>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSplitSegment(seg);
                    }}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                    title="Split segment in two"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSegment(seg.id);
                    }}
                    className="rounded p-1.5 text-zinc-400 hover:bg-red-950/60 hover:text-red-400"
                    title="Delete segment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                rows={2}
                value={seg.tanglishText}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => handleTextChange(seg, e.target.value)}
                placeholder="Enter Tanglish caption..."
                className="w-full resize-none rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-sm font-medium text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />

              {seg.tamilText && (
                <p className="mt-1.5 text-[11px] text-zinc-400 truncate">
                  <span className="text-zinc-500">Tamil:</span> {seg.tamilText}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
