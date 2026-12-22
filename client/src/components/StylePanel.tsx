import React, { useEffect, useRef } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Check,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  ANIMATION_PRESETS,
  AnimationPreset,
  CAPCUT_TEMPLATES,
  CAPCUT_TEXT_EFFECTS,
  CapCutTemplate,
  CaptionPosition,
  CaptionSegment,
  CaptionStyle,
  DisplayMode,
  FONT_OPTIONS,
  SelectedTextTarget,
  TextLayer,
} from '../types/caption';
import { renderCaptionsToCanvas } from '../utils/captionRenderer';

interface StylePanelProps {
  style: CaptionStyle;
  onChange: (next: CaptionStyle) => void;
  selectedTarget: SelectedTextTarget | null;
  segments: CaptionSegment[];
  textLayers: TextLayer[];
  currentTime: number;
  onTransformChange: (
    target: SelectedTextTarget,
    patch: { x?: number; y?: number; scale?: number; rotation?: number },
    commitHistory: boolean
  ) => void;
  onApplyPositionToAllCaptions: (x: number, y: number, scale: number, rotation: number) => void;
}

const COLOR_SWATCHES = [
  // Neutrals & Classics
  '#FFFFFF',
  '#FEF3C7',
  '#E4E4E7',
  '#A1A1AA',
  '#18181B',
  '#000000',
  // Golds, Yellows & Oranges
  '#FEF08A',
  '#FACC15',
  '#F59E0B',
  '#FB923C',
  '#F97316',
  '#EA580C',
  // Reds, Corals & Pinks
  '#EF4444',
  '#F43F5E',
  '#FB7185',
  '#EC4899',
  '#D946EF',
  '#C026D3',
  // Purples, Blues & Cyans
  '#A855F7',
  '#8B5CF6',
  '#6366F1',
  '#3B82F6',
  '#38BDF8',
  '#22D3EE',
  // Greens & Teals
  '#14B8A6',
  '#10B981',
  '#34D399',
  '#4ADE80',
  '#84CC16',
  '#A3E635',
];

const DEMO_LOOP_DURATION = 2.4;

const DEMO_SEGMENT: CaptionSegment[] = [
  {
    id: 'demo-preview',
    tamilText: 'உங்கள் வணிகத்தை',
    tanglishText: 'UNGAL VANIGATHAI',
    startTime: 0.15,
    endTime: 2.15,
    words: [
      { text: 'UNGAL', startTime: 0.15, endTime: 1.05 },
      { text: 'VANIGATHAI', startTime: 1.05, endTime: 2.15 },
    ],
  },
];

export const StylePanel: React.FC<StylePanelProps> = ({
  style,
  onChange,
  selectedTarget,
  segments,
  textLayers,
  currentTime,
  onTransformChange,
  onApplyPositionToAllCaptions,
}) => {
  const canvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const templateCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});

  // Resolve target for Position & Transform controls (selected item, or active caption at playhead)
  const activeSeg = segments.find(
    (s) => currentTime >= s.startTime && currentTime <= s.endTime
  );
  const resolvedTarget: SelectedTextTarget | null =
    selectedTarget ??
    (activeSeg ? { kind: 'segment', id: activeSeg.id } : null);

  const targetItem =
    resolvedTarget?.kind === 'layer'
      ? textLayers.find((l) => l.id === resolvedTarget.id)
      : resolvedTarget?.kind === 'segment'
        ? segments.find((s) => s.id === resolvedTarget.id)
        : undefined;

  const defaultY =
    style.position === 'top' ? 0.14 : style.position === 'center' ? 0.5 : 0.84;
  const curX = targetItem?.x ?? 0.5;
  const curY = targetItem?.y ?? defaultY;
  const curScale = targetItem?.scale ?? 1;
  const curRotation = targetItem?.rotation ?? 0;

  const update = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) => {
    onChange({ ...style, [key]: value });
  };

  const applyTemplate = (tpl: CapCutTemplate) => {
    onChange({
      ...style,
      ...tpl.style,
      showBackground: false,
    });
  };

  const isTemplateActive = (tpl: CapCutTemplate) =>
    tpl.style.preset === style.preset &&
    tpl.style.fontFamily === style.fontFamily &&
    tpl.style.highlightColor?.toUpperCase() === style.highlightColor.toUpperCase() &&
    tpl.style.displayMode === style.displayMode;

  // Shared 60fps loop to animate all CapCut Templates & Animation preset cards simultaneously
  useEffect(() => {
    let rafId = 0;
    const startMs = performance.now();

    const renderPreviews = (now: number) => {
      const loopTime = ((now - startMs) / 1000) % DEMO_LOOP_DURATION;

      for (const tpl of CAPCUT_TEMPLATES) {
        const canvas = templateCanvasRefs.current[tpl.id];
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const tplStyle: CaptionStyle = {
          ...style,
          ...tpl.style,
          position: 'center',
          showBackground: false,
          fontSize: tpl.style.displayMode === 'word' ? 195 : 155,
        };

        renderCaptionsToCanvas(ctx, w, h, loopTime, DEMO_SEGMENT, tplStyle);
      }

      for (const preset of ANIMATION_PRESETS) {
        const canvas = canvasRefs.current[preset.id];
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const previewStyle: CaptionStyle = {
          ...style,
          preset: preset.id as AnimationPreset,
          position: 'center',
          displayMode: 'sentence',
          showBackground: false,
          fontSize: 165,
        };

        renderCaptionsToCanvas(ctx, w, h, loopTime, DEMO_SEGMENT, previewStyle);
      }

      rafId = requestAnimationFrame(renderPreviews);
    };

    rafId = requestAnimationFrame(renderPreviews);
    return () => cancelAnimationFrame(rafId);
  }, [style]);

  return (
    <div className="space-y-5 overflow-y-auto h-full pr-1">
      {/* CapCut-style Text Templates */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            CapCut Templates
          </h3>
          <span className="text-[11px] text-zinc-500">1-Click Styles</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CAPCUT_TEMPLATES.map((tpl) => {
            const active = isTemplateActive(tpl);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-600'
                }`}
              >
                <div className="relative h-16 w-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 overflow-hidden">
                  <canvas
                    ref={(el) => {
                      templateCanvasRefs.current[tpl.id] = el;
                    }}
                    width={320}
                    height={128}
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded bg-zinc-900/90 border border-zinc-700/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-300">
                    {tpl.tag}
                  </span>
                  {active && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-zinc-950 shadow">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="px-2.5 py-1.5 border-t border-zinc-800/80 bg-zinc-950/60">
                  <div
                    className={`text-[11px] font-semibold truncate ${
                      active ? 'text-amber-300' : 'text-zinc-200'
                    }`}
                  >
                    {tpl.name}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* CapCut-style Live Animation Preview Grid */}
      <div className="pt-2 border-t border-zinc-800/80">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Text Animations
          </h3>
          <span className="text-[11px] text-zinc-500">Live Preview</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {ANIMATION_PRESETS.map((preset) => {
            const active = style.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => update('preset', preset.id)}
                title={preset.description}
                className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-600'
                }`}
              >
                {/* Live Canvas Preview Stage */}
                <div className="relative h-16 w-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 overflow-hidden">
                  <div
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 50% 35%, rgba(250,204,21,0.18), transparent 70%)',
                    }}
                  />
                  <canvas
                    ref={(el) => {
                      canvasRefs.current[preset.id] = el;
                    }}
                    width={320}
                    height={128}
                    className="h-full w-full object-contain"
                  />
                  {active && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-zinc-950 shadow">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                {/* Preset Label */}
                <div className="px-2.5 py-1.5 border-t border-zinc-800/80 bg-zinc-950/60">
                  <div
                    className={`text-[11px] font-semibold truncate ${
                      active ? 'text-amber-300' : 'text-zinc-200'
                    }`}
                  >
                    {preset.name}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Display Mode & Position */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            Display Mode
          </label>
          <div className="grid grid-cols-2 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {(['sentence', 'word'] as DisplayMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => update('displayMode', mode)}
                className={`rounded-md py-1.5 capitalize font-medium transition-colors ${
                  style.displayMode === mode
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            Position
          </label>
          <div className="grid grid-cols-3 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
              <button
                key={pos}
                onClick={() => update('position', pos)}
                className={`rounded-md py-1.5 capitalize font-medium transition-colors ${
                  style.position === pos
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {pos}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Position, Alignment, Scale & Rotation Controls */}
      {resolvedTarget && targetItem && (
        <div className="space-y-3 pt-2 border-t border-zinc-800/80">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Position & Transform
            </h3>
            <button
              type="button"
              onClick={() =>
                onTransformChange(
                  resolvedTarget,
                  { x: 0.5, y: defaultY, scale: 1, rotation: 0 },
                  true
                )
              }
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              title="Reset position, scale, and rotation"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {/* Horizontal & Vertical Alignment */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] text-zinc-500 mb-1">
                Horizontal Align
              </span>
              <div className="grid grid-cols-3 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { x: 0.2 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Align Left"
                >
                  <AlignStartVertical className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { x: 0.5 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Center Horizontally"
                >
                  <AlignCenterVertical className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { x: 0.8 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Align Right"
                >
                  <AlignEndVertical className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <span className="block text-[11px] text-zinc-500 mb-1">
                Vertical Align
              </span>
              <div className="grid grid-cols-3 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { y: 0.14 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Align Top"
                >
                  <AlignStartHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { y: 0.5 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Center Vertically"
                >
                  <AlignCenterHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTransformChange(resolvedTarget, { y: 0.84 }, true)
                  }
                  className="flex items-center justify-center rounded-md py-1.5 text-zinc-300 hover:bg-zinc-800"
                  title="Align Bottom"
                >
                  <AlignEndHorizontal className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Scale</span>
                <span className="font-mono text-zinc-200">
                  {Math.round(curScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={3.0}
                step={0.05}
                value={curScale}
                onChange={(e) =>
                  onTransformChange(
                    resolvedTarget,
                    { scale: Number(e.target.value) },
                    true
                  )
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Rotation</span>
                <span className="font-mono text-zinc-200">{curRotation}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={curRotation}
                onChange={(e) =>
                  onTransformChange(
                    resolvedTarget,
                    { rotation: Number(e.target.value) },
                    true
                  )
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          {resolvedTarget.kind === 'segment' && segments.length > 1 && (
            <button
              type="button"
              onClick={() =>
                onApplyPositionToAllCaptions(curX, curY, curScale, curRotation)
              }
              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              Apply Position & Size to All Captions
            </button>
          )}
        </div>
      )}

      {/* Typography */}
      <div className="space-y-3 pt-2 border-t border-zinc-800/80">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Typography
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Font Family</label>
            <select
              value={style.fontFamily}
              onChange={(e) => update('fontFamily', e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Weight</label>
            <div className="grid grid-cols-2 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
              {(['bold', 'regular'] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => update('fontWeight', w)}
                  className={`rounded-md py-1 capitalize font-medium ${
                    style.fontWeight === w
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-zinc-400 mb-1">
            <span>Font Size</span>
            <span className="font-mono text-zinc-200">{style.fontSize}px</span>
          </div>
          <input
            type="range"
            min={28}
            max={96}
            step={2}
            value={style.fontSize}
            onChange={(e) => update('fontSize', Number(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs text-zinc-400 mb-1">
            <span>Animation Speed</span>
            <span className="font-mono text-zinc-200">{style.animationSpeed}x</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: 'Slow (0.6x)', val: 0.6 },
              { label: 'Normal (1x)', val: 1.0 },
              { label: 'Fast (1.5x)', val: 1.5 },
            ].map((sp) => (
              <button
                key={sp.val}
                onClick={() => update('animationSpeed', sp.val)}
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                  style.animationSpeed === sp.val
                    ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Colors & Effects */}
      <div className="space-y-3 pt-2 border-t border-zinc-800/80">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Colors & Effects
        </h3>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs text-zinc-400">Text Color</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={style.textColor}
                onChange={(e) => update('textColor', e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent"
              />
              <input
                type="text"
                value={style.textColor.toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (/^#[0-9A-Fa-f]{6}$/.test(v)) update('textColor', v);
                }}
                className="w-20 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none"
                maxLength={7}
              />
            </div>
          </div>
          <div className="grid grid-cols-10 gap-1.5">
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={`txt-${hex}`}
                type="button"
                onClick={() => update('textColor', hex)}
                style={{ backgroundColor: hex }}
                className={`h-5 w-5 rounded-full border transition-transform ${
                  style.textColor.toUpperCase() === hex
                    ? 'border-white scale-110 ring-1 ring-amber-400'
                    : 'border-zinc-700 hover:scale-105'
                }`}
                title={`Text: ${hex}`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <label className="text-xs text-zinc-400">Highlight Color</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={style.highlightColor}
                onChange={(e) => update('highlightColor', e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent"
              />
              <input
                type="text"
                value={style.highlightColor.toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (/^#[0-9A-Fa-f]{6}$/.test(v)) update('highlightColor', v);
                }}
                className="w-20 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none"
                maxLength={7}
              />
            </div>
          </div>
          <div className="grid grid-cols-10 gap-1.5">
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={`hl-${hex}`}
                type="button"
                onClick={() => update('highlightColor', hex)}
                style={{ backgroundColor: hex }}
                className={`h-5 w-5 rounded-full border transition-transform ${
                  style.highlightColor.toUpperCase() === hex
                    ? 'border-white scale-110 ring-1 ring-amber-400'
                    : 'border-zinc-700 hover:scale-105'
                }`}
                title={`Highlight: ${hex}`}
              />
            ))}
          </div>
        </div>

        {/* CapCut Text Effects / Styles Grid */}
        <div className="space-y-2 pt-2 border-t border-zinc-800/70">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-300">
              CapCut Text Effects
            </label>
            <span className="text-[10px] text-zinc-500">1-Tap Style</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {CAPCUT_TEXT_EFFECTS.map((fx) => {
              const p = fx.patch;
              const isFxActive =
                (p.strokeWidth ?? 0) === (style.strokeWidth ?? 4) &&
                (p.glowBlur ?? 0) === (style.glowBlur ?? 0) &&
                (p.hardShadowOffset ?? 0) === (style.hardShadowOffset ?? 0) &&
                (p.textColor?.toUpperCase() ?? '') === style.textColor.toUpperCase();
              return (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => onChange({ ...style, ...p })}
                  className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 transition-all ${
                    isFxActive
                      ? 'border-amber-500 bg-amber-500/15'
                      : 'border-zinc-800 bg-zinc-950 hover:border-zinc-600'
                  }`}
                  title={fx.name}
                >
                  <span
                    className="text-base font-extrabold leading-none"
                    style={{
                      color: p.textColor || '#FFFFFF',
                      WebkitTextStroke:
                        (p.strokeWidth ?? 0) > 0
                          ? `1px ${p.strokeColor || '#000'}`
                          : undefined,
                      textShadow:
                        (p.glowBlur ?? 0) > 0
                          ? `0 0 8px ${p.glowColor || '#FACC15'}`
                          : (p.hardShadowOffset ?? 0) > 0
                            ? `2px 2px 0 ${p.hardShadowColor || '#000'}`
                            : '0 1px 2px rgba(0,0,0,0.8)',
                    }}
                  >
                    Aa
                  </span>
                  <span className="mt-1 text-[9px] font-medium text-zinc-400 truncate w-full text-center">
                    {fx.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine-tune Stroke, Glow & 3D Shadow */}
        <div className="space-y-2.5 pt-2 border-t border-zinc-800/70">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Outline</span>
                <span className="font-mono text-zinc-200">
                  {style.strokeWidth ?? 4}px
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={style.strokeColor ?? '#000000'}
                  onChange={(e) => update('strokeColor', e.target.value)}
                  className="h-5 w-6 cursor-pointer rounded border border-zinc-700 bg-transparent shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={style.strokeWidth ?? 4}
                  onChange={(e) => update('strokeWidth', Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Neon Glow</span>
                <span className="font-mono text-zinc-200">
                  {style.glowBlur ?? 0}px
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={style.glowColor ?? '#FACC15'}
                  onChange={(e) => update('glowColor', e.target.value)}
                  className="h-5 w-6 cursor-pointer rounded border border-zinc-700 bg-transparent shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={2}
                  value={style.glowBlur ?? 0}
                  onChange={(e) => update('glowBlur', Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
              <span>3D Block Shadow</span>
              <span className="font-mono text-zinc-200">
                {style.hardShadowOffset ?? 0}px
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={style.hardShadowColor ?? '#000000'}
                onChange={(e) => update('hardShadowColor', e.target.value)}
                className="h-5 w-6 cursor-pointer rounded border border-zinc-700 bg-transparent shrink-0"
              />
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={style.hardShadowOffset ?? 0}
                onChange={(e) =>
                  update('hardShadowOffset', Number(e.target.value))
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-zinc-300">Background Box</span>
          <input
            type="checkbox"
            checked={style.showBackground}
            onChange={(e) => update('showBackground', e.target.checked)}
            className="h-4 w-4 accent-amber-500 cursor-pointer"
          />
        </div>

        {style.showBackground && (
          <div className="grid grid-cols-2 gap-3 pl-2 border-l-2 border-zinc-800">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Bg Color
              </label>
              <input
                type="color"
                value={style.backgroundColor}
                onChange={(e) => update('backgroundColor', e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Opacity</span>
                <span>{Math.round(style.backgroundOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={style.backgroundOpacity}
                onChange={(e) =>
                  update('backgroundOpacity', Number(e.target.value))
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-300">Drop Shadow & Outline</span>
          <input
            type="checkbox"
            checked={style.showShadow}
            onChange={(e) => update('showShadow', e.target.checked)}
            className="h-4 w-4 accent-amber-500 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
