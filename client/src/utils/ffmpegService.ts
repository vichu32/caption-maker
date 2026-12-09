import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { CaptionSegment, CaptionStyle, ExportProgress } from '../types/caption';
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

/**
 * Burns animated Tanglish captions into the original video (4K 50fps 50Mbps by default)
 * while preserving the original Tamil audio stream untouched (-c:a copy).
 */
export async function exportCaptionedVideo(
  videoFile: File,
  segments: CaptionSegment[],
  style: CaptionStyle,
  width: number,
  height: number,
  duration: number,
  onProgress: (progress: ExportProgress) => void,
  options: ExportOptions = DEFAULT_EXPORT_OPTIONS
): Promise<Blob> {
  onProgress({
    stage: 'loading-ffmpeg',
    percent: 2,
    message: 'Initializing FFmpeg.wasm...',
  });

  const ffmpeg = await getFFmpeg((msg) =>
    onProgress({ stage: 'loading-ffmpeg', percent: 5, message: msg })
  );

  const { outWidth, outHeight } = computeOutputDimensions(
    width,
    height,
    options.target4K
  );

  const fps = options.fps;
  const overlayFps = options.target4K ? 15 : 20; // Smooth text animation with far fewer PNGs on mobile
  const overlayScale = options.target4K ? 0.5 : 0.75; // Lower-res PNGs = much faster encoding, upscaled cleanly
  const ovWidth = Math.max(2, Math.round((outWidth * overlayScale) / 2) * 2);
  const ovHeight = Math.max(2, Math.round((outHeight * overlayScale) / 2) * 2);

  const bitrate = `${options.bitrateMbps}M`;
  const bufsize = `${options.bitrateMbps * 2}M`;
  const totalFrames = Math.max(1, Math.ceil(duration * overlayFps));

  const canvas = document.createElement('canvas');
  canvas.width = ovWidth;
  canvas.height = ovHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D canvas context for caption rendering.');
  }

  // Pre-render a reusable blank transparent frame for gaps between captions
  ctx.clearRect(0, 0, ovWidth, ovHeight);
  const blankFrameBytes = await canvasToPngBytes(canvas);

  const ext = videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
  const inputName = `export_in.${ext}`;
  const outputName = 'export_out.mp4';
  const writtenFrames: string[] = [];

  await ffmpeg.writeFile(inputName, await fetchFile(videoFile));

  // Cache identical consecutive caption frames to skip redundant PNG encoding
  let lastCacheKey = '';
  let lastPngBytes: Uint8Array | null = null;

  try {
    for (let i = 0; i < totalFrames; i++) {
      const t = i / overlayFps;
      const activeSeg = segments.find(
        (s) => t >= s.startTime && t <= s.endTime
      );
      const frameName = `cap_${String(i).padStart(5, '0')}.png`;

      if (!activeSeg) {
        await ffmpeg.writeFile(frameName, new Uint8Array(blankFrameBytes));
        lastCacheKey = '';
        lastPngBytes = null;
      } else {
        const activeWordIdx = activeSeg.words.findIndex(
          (w) => t >= w.startTime && t <= w.endTime
        );
        const segDur = Math.max(0.1, activeSeg.endTime - activeSeg.startTime);
        const elapsed = t - activeSeg.startTime;
        const remaining = activeSeg.endTime - t;
        const inDur = Math.min(segDur * 0.45, 0.28 / style.animationSpeed);
        const outDur = Math.min(segDur * 0.3, 0.2 / style.animationSpeed);
        const inSettled = elapsed >= inDur;
        const outSettled = remaining >= outDur;
        const cacheKey =
          inSettled && outSettled
            ? `${activeSeg.id}:${activeWordIdx}:settled`
            : `${activeSeg.id}:${activeWordIdx}:${i}`;

        if (cacheKey === lastCacheKey && lastPngBytes) {
          await ffmpeg.writeFile(frameName, new Uint8Array(lastPngBytes));
        } else {
          ctx.clearRect(0, 0, ovWidth, ovHeight);
          renderCaptionsToCanvas(ctx, ovWidth, ovHeight, t, segments, style);
          const pngBytes = await canvasToPngBytes(canvas);
          lastCacheKey = cacheKey;
          lastPngBytes = pngBytes;
          await ffmpeg.writeFile(frameName, new Uint8Array(pngBytes));
        }
      }
      writtenFrames.push(frameName);

      if (i % 6 === 0 || i === totalFrames - 1) {
        const pct = 10 + Math.round(((i + 1) / totalFrames) * 45);
        onProgress({
          stage: 'rendering-frames',
          percent: pct,
          message: `Rendering animated caption frames (${i + 1}/${totalFrames})...`,
        });
      }
    }

    // 2. Composite overlay onto 4K 50fps video & copy original Tamil audio
    onProgress({
      stage: 'encoding-video',
      percent: 58,
      message: 'Compositing 4K 50fps video & preserving original Tamil audio...',
    });

    const progressHandler = ({ progress }: { progress: number }) => {
      const clamped = Math.max(0, Math.min(1, progress));
      onProgress({
        stage: 'encoding-video',
        percent: 58 + Math.round(clamped * 40),
        message: `Encoding 4K 50fps MP4 (${Math.round(clamped * 100)}%)...`,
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
        '-framerate',
        String(overlayFps),
        '-i',
        'cap_%05d.png',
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

      // Fallback only if container audio codec (e.g. WebM Opus) cannot be stream-copied into MP4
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
    } finally {
      ffmpeg.off('progress', progressHandler);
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
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
    for (const f of writtenFrames) {
      await ffmpeg.deleteFile(f).catch(() => {});
    }
  }
}
