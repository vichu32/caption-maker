import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import {
  CaptionSegment,
  CaptionStyle,
  ExportProgress,
  TextLayer,
} from '../types/caption';
import { renderCaptionsToCanvas } from './captionRenderer';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoading: Promise<FFmpeg> | null = null;

const CORE_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

export async function getFFmpeg(
  onStatus?: (msg: string) => void
): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoading) return ffmpegLoading;

  ffmpegLoading = (async () => {
    onStatus?.('Loading FFmpeg.wasm core...');
    const ffmpeg = new FFmpeg();
    const coreURL = await toBlobURL(
      `${CORE_BASE_URL}/ffmpeg-core.js`,
      'text/javascript'
    );
    const wasmURL = await toBlobURL(
      `${CORE_BASE_URL}/ffmpeg-core.wasm`,
      'application/wasm'
    );
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoading;
  } catch (err) {
    ffmpegLoading = null;
    throw err;
  }
}

/**
 * Extracts a lightweight 16kHz mono MP3 copy of the audio track solely for Gemini transcription.
 * The original video and its audio track remain completely untouched.
 */
export async function extractAudioForTranscription(
  videoFile: File,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  const ffmpeg = await getFFmpeg(onStatus);
  const ext = videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
  const inputName = `extract_in.${ext}`;
  const outputName = 'extract_out.mp3';

  onStatus?.('Extracting Tamil audio track for analysis...');
  await ffmpeg.writeFile(inputName, await fetchFile(videoFile));

  try {
    await ffmpeg.exec([
      '-i',
      inputName,
      '-vn',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-b:a',
      '64k',
      '-f',
      'mp3',
      outputName,
    ]);

    const data = await ffmpeg.readFile(outputName);
    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array();
    return new Blob([bytes], { type: 'audio/mp3' });
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode caption frame to PNG.'));
        return;
      }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
    }, 'image/png');
  });
}

export interface ExportOptions {
  target4K: boolean;
  fps: number;
  bitrateMbps: number;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  target4K: true,
  fps: 50,
  bitrateMbps: 50,
};

export const FAST_EXPORT_OPTIONS: ExportOptions = {
  target4K: false,
  fps: 30,
  bitrateMbps: 20,
};

function computeOutputDimensions(
  srcWidth: number,
  srcHeight: number,
  target4K: boolean
): { outWidth: number; outHeight: number } {
  if (!target4K) {
    return {
      outWidth: srcWidth % 2 === 0 ? srcWidth : srcWidth - 1,
      outHeight: srcHeight % 2 === 0 ? srcHeight : srcHeight - 1,
    };
  }

  const longEdge = 3840;
  const aspect = srcWidth / Math.max(1, srcHeight);
  let w: number;
  let h: number;

  if (srcWidth >= srcHeight) {
    w = longEdge;
    h = Math.round(longEdge / aspect);
  } else {
    h = longEdge;
    w = Math.round(longEdge * aspect);
  }

  // Ensure even dimensions for libx264 yuv420p
  w = Math.max(2, Math.round(w / 2) * 2);
  h = Math.max(2, Math.round(h / 2) * 2);
  return { outWidth: w, outHeight: h };
}

interface UniqueOverlayResult {
  uniqueFiles: { name: string; bytes: Uint8Array }[];
  concatText: string;
}

/**
 * Generates only unique PNG frames + an ffconcat timeline so neither the server
 * nor FFmpeg.wasm wastes time writing/encoding duplicate frames.
 */
async function buildUniqueOverlayConcat(
  segments: CaptionSegment[],
  textLayers: TextLayer[],
  style: CaptionStyle,
  ovWidth: number,
  ovHeight: number,
  duration: number,
  overlayFps: number,
  onProgress: (progress: ExportProgress) => void
): Promise<UniqueOverlayResult> {
  const canvas = document.createElement('canvas');
  canvas.width = ovWidth;
  canvas.height = ovHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D canvas context for caption rendering.');
  }

  ctx.clearRect(0, 0, ovWidth, ovHeight);
  const blankFrameBytes = await canvasToPngBytes(canvas);

  const uniqueFiles: { name: string; bytes: Uint8Array }[] = [
    { name: 'u_blank.png', bytes: blankFrameBytes },
  ];

  const frameEntries: { name: string; duration: number }[] = [];
  const totalSteps = Math.max(1, Math.ceil(duration * overlayFps));
  const stepDur = 1 / overlayFps;

  let lastCacheKey = '';
  let lastFileName = '';
  let uniqueCounter = 0;

  for (let i = 0; i < totalSteps; i++) {
    const t = i * stepDur;
    const dur = i === totalSteps - 1 ? Math.max(0.04, duration - t) : stepDur;
    const activeSeg = segments.find((s) => t >= s.startTime && t <= s.endTime);
    const activeLayers = textLayers.filter(
      (l) => t >= l.startTime && t <= l.endTime
    );

    let fileName = 'u_blank.png';

    if (!activeSeg && activeLayers.length === 0) {
      lastCacheKey = 'blank';
      lastFileName = 'u_blank.png';
    } else {
      const segKey = activeSeg
        ? (() => {
            const activeWordIdx = activeSeg.words.findIndex(
              (w) => t >= w.startTime && t <= w.endTime
            );
            const segDur = Math.max(0.1, activeSeg.endTime - activeSeg.startTime);
            const elapsed = t - activeSeg.startTime;
            const remaining = activeSeg.endTime - t;
            const inDur = Math.min(segDur * 0.45, 0.28 / style.animationSpeed);
            const outDur = Math.min(segDur * 0.3, 0.2 / style.animationSpeed);
            const settled = elapsed >= inDur && remaining >= outDur;
            return settled
              ? `${activeSeg.id}:${activeWordIdx}:settled`
              : `${activeSeg.id}:${activeWordIdx}:${i}`;
          })()
        : 'noseg';
      const layerKey = activeLayers.map((l) => `${l.id}:${i}`).join(',');
      const cacheKey = `${segKey}|${layerKey}`;

      if (cacheKey === lastCacheKey && lastFileName) {
        fileName = lastFileName;
      } else {
        ctx.clearRect(0, 0, ovWidth, ovHeight);
        renderCaptionsToCanvas(
          ctx,
          ovWidth,
          ovHeight,
          t,
          segments,
          style,
          textLayers
        );
        const pngBytes = await canvasToPngBytes(canvas);
        fileName = `u_${uniqueCounter++}.png`;
        uniqueFiles.push({ name: fileName, bytes: pngBytes });
        lastCacheKey = cacheKey;
        lastFileName = fileName;
      }
    }

    const prev = frameEntries[frameEntries.length - 1];
    if (prev && prev.name === fileName) {
      prev.duration += dur;
    } else {
      frameEntries.push({ name: fileName, duration: dur });
    }

    if (i % 10 === 0 || i === totalSteps - 1) {
      const pct = 5 + Math.round(((i + 1) / totalSteps) * 30);
      onProgress({
        stage: 'rendering-frames',
        percent: pct,
        message: `Preparing caption keyframes (${uniqueFiles.length} unique)...`,
      });
    }
  }

  const lines = ['ffconcat version 1.0'];
  for (const entry of frameEntries) {
    lines.push(`file ${entry.name}`);
    lines.push(`duration ${entry.duration.toFixed(4)}`);
  }
  if (frameEntries.length > 0) {
    lines.push(`file ${frameEntries[frameEntries.length - 1].name}`);
  }

  return { uniqueFiles, concatText: lines.join('\n') };
}

function postExportToServer(
  form: FormData,
  onProgress: (progress: ExportProgress) => void
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/export');
    xhr.responseType = 'blob';

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const upPct = Math.round((ev.loaded / ev.total) * 100);
        onProgress({
          stage: 'encoding-video',
          percent: 38 + Math.round(upPct * 0.22),
          message: `Uploading to fast 4K encoder (${upPct}%)...`,
        });
      }
    };

    xhr.upload.onload = () => {
      onProgress({
        stage: 'encoding-video',
        percent: 65,
        message: 'Server encoding 4K 50fps MP4 (multi-core)...',
      });
    };

    xhr.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const dlPct = Math.round((ev.loaded / ev.total) * 100);
        onProgress({
          stage: 'encoding-video',
          percent: 82 + Math.round(dlPct * 0.16),
          message: `Downloading 4K MP4 (${dlPct}%)...`,
        });
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response) {
        resolve(xhr.response as Blob);
      } else {
        reject(new Error(`Server export failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during server export.'));
    xhr.send(form);
  });
}

/**
 * Burns animated Tanglish captions into the original video.
 * Uses native multi-threaded server FFmpeg for CapCut-like speed, with FFmpeg.wasm fallback.
 */
export async function exportCaptionedVideo(
  videoFile: File,
  segments: CaptionSegment[],
  style: CaptionStyle,
  width: number,
  height: number,
  duration: number,
  onProgress: (progress: ExportProgress) => void,
  options: ExportOptions = DEFAULT_EXPORT_OPTIONS,
  textLayers: TextLayer[] = []
): Promise<Blob> {
  const { outWidth, outHeight } = computeOutputDimensions(
    width,
    height,
    options.target4K
  );

  const fps = options.fps;
  const overlayFps = options.target4K ? 20 : 24;
  const overlayScale = options.target4K ? 0.5 : 0.75;
  const ovWidth = Math.max(2, Math.round((outWidth * overlayScale) / 2) * 2);
  const ovHeight = Math.max(2, Math.round((outHeight * overlayScale) / 2) * 2);

  onProgress({
    stage: 'rendering-frames',
    percent: 3,
    message: 'Generating caption keyframes...',
  });

  const { uniqueFiles, concatText } = await buildUniqueOverlayConcat(
    segments,
    textLayers,
    style,
    ovWidth,
    ovHeight,
    duration,
    overlayFps,
    onProgress
  );

  // 1. Try fast multi-threaded native FFmpeg on the backend first
  try {
    const form = new FormData();
    const ext = videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
    form.append('video', videoFile, `source.${ext}`);
    form.append('concat', concatText);
    form.append('outWidth', String(outWidth));
    form.append('outHeight', String(outHeight));
    form.append('fps', String(fps));
    form.append('bitrateMbps', String(options.bitrateMbps));
    form.append('target4K', String(options.target4K));
    for (const uf of uniqueFiles) {
      const copy = new Uint8Array(uf.bytes);
      form.append(
        'frames',
        new Blob([copy], { type: 'image/png' }),
        uf.name
      );
    }

    const blob = await postExportToServer(form, onProgress);
    onProgress({
      stage: 'done',
      percent: 100,
      message: 'Export complete!',
    });
    return blob;
  } catch (serverErr) {
    console.warn('Server export unavailable, falling back to FFmpeg.wasm:', serverErr);
  }

  // 2. Fallback: local FFmpeg.wasm using the same deduplicated ffconcat frames
  onProgress({
    stage: 'loading-ffmpeg',
    percent: 40,
    message: 'Using local FFmpeg.wasm fallback...',
  });

  const ffmpeg = await getFFmpeg((msg) =>
    onProgress({ stage: 'loading-ffmpeg', percent: 42, message: msg })
  );

  const bitrate = `${options.bitrateMbps}M`;
  const bufsize = `${options.bitrateMbps * 2}M`;
  const ext = videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
  const inputName = `export_in.${ext}`;
  const outputName = 'export_out.mp4';

  await ffmpeg.writeFile(inputName, await fetchFile(videoFile));
  await ffmpeg.writeFile('overlay.ffconcat', new TextEncoder().encode(concatText));
  for (const uf of uniqueFiles) {
    await ffmpeg.writeFile(uf.name, new Uint8Array(uf.bytes));
  }

  const progressHandler = ({ progress }: { progress: number }) => {
    const clamped = Math.max(0, Math.min(1, progress));
    onProgress({
      stage: 'encoding-video',
      percent: 45 + Math.round(clamped * 53),
      message: `Encoding MP4 (${Math.round(clamped * 100)}%)...`,
    });
  };

  ffmpeg.on('progress', progressHandler);

  try {
    const filterComplex = options.target4K
      ? `[0:v]scale=${outWidth}:${outHeight}:flags=lanczos,fps=${fps}[base];[1:v]scale=${outWidth}:${outHeight}:flags=lanczos[ov];[base][ov]overlay=0:0:shortest=1[v]`
      : `[0:v]fps=${fps}[base];[1:v]scale=${outWidth}:${outHeight}:flags=bilinear[ov];[base][ov]overlay=0:0:shortest=1[v]`;

    const commonArgs = [
      '-i',
      inputName,
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'overlay.ffconcat',
      '-filter_complex',
      filterComplex,
      '-map',
      '[v]',
      '-map',
      '0:a?',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-b:v',
      bitrate,
      '-maxrate',
      bitrate,
      '-bufsize',
      bufsize,
      '-r',
      String(fps),
      '-pix_fmt',
      'yuv420p',
    ];

    const copyExit = await ffmpeg.exec([
      ...commonArgs,
      '-c:a',
      'copy',
      '-movflags',
      '+faststart',
      outputName,
    ]);

    if (copyExit !== 0) {
      await ffmpeg.exec([
        ...commonArgs,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        outputName,
      ]);
    }

    const outData = await ffmpeg.readFile(outputName);
    const outBytes =
      outData instanceof Uint8Array ? new Uint8Array(outData) : new Uint8Array();

    onProgress({
      stage: 'done',
      percent: 100,
      message: 'Export complete!',
    });

    return new Blob([outBytes], { type: 'video/mp4' });
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile('overlay.ffconcat').catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
    for (const uf of uniqueFiles) {
      await ffmpeg.deleteFile(uf.name).catch(() => {});
    }
  }
}
