import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import ffmpegStatic from 'ffmpeg-static';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const AVAILABLE_MODELS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Default • Ultra fast & lightweight',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    description: 'Fast & accurate',
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    description: 'Highest Tamil accuracy',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash-Lite',
    description: 'Ultra fast & lightweight',
  },
  {
    id: 'gemini-2.0-flash',
    label: 'Gemini 2.0 Flash',
    description: 'Previous gen fast model',
  },
];

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB audio limit
});

const exportUpload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const dir =
        (req as express.Request & { exportTmpDir?: string }).exportTmpDir ||
        fs.mkdtempSync(path.join(os.tmpdir(), 'tanglish-export-'));
      (req as express.Request & { exportTmpDir?: string }).exportTmpDir = dir;
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      cb(null, path.basename(file.originalname));
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024, files: 1000 }, // 500 MB max video
});

function runNativeFfmpeg(args: string[]): Promise<number> {
  const bin = ffmpegStatic as unknown as string;
  if (!bin) {
    return Promise.reject(new Error('ffmpeg-static binary not found on server.'));
  }
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) {
        console.error('[ffmpeg stderr]', stderr.slice(-1500));
      }
      resolve(code ?? 1);
    });
  });
}

interface WordTiming {
  text: string;
  startTime: number;
  endTime: number;
}

interface CaptionSegment {
  id: string;
  tamilText: string;
  tanglishText: string;
  startTime: number;
  endTime: number;
  words: WordTiming[];
}

function getGeminiClient(overrideKey?: string): GoogleGenAI {
  const apiKey = overrideKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key to server/.env or enter it in the UI.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

function sanitizeSegments(rawSegments: unknown[]): CaptionSegment[] {
  const cleaned: CaptionSegment[] = [];
  let prevEnd = 0;

  for (let i = 0; i < rawSegments.length; i++) {
    const item = rawSegments[i] as Record<string, unknown>;
    const tamilText = String(item.tamilText ?? '').trim();
    const tanglishText = String(item.tanglishText ?? '').trim();
    if (!tanglishText) continue;

    let startTime = Number(item.startTime);
    let endTime = Number(item.endTime);

    if (!Number.isFinite(startTime) || startTime < 0) startTime = prevEnd;
    if (startTime < prevEnd) startTime = prevEnd;
    if (!Number.isFinite(endTime) || endTime <= startTime) {
      endTime = startTime + Math.max(0.8, tanglishText.split(/\s+/).length * 0.4);
    }

    const rawWords = Array.isArray(item.words) ? item.words : [];
    let words: WordTiming[] = [];

    if (rawWords.length > 0) {
      let wPrev = startTime;
      for (const rw of rawWords) {
        const wObj = rw as Record<string, unknown>;
        const wText = String(wObj.text ?? '').trim();
        if (!wText) continue;
        let ws = Number(wObj.startTime);
        let we = Number(wObj.endTime);
        if (!Number.isFinite(ws) || ws < wPrev) ws = wPrev;
        if (ws > endTime) ws = Math.max(startTime, endTime - 0.15);
        if (!Number.isFinite(we) || we <= ws) {
          we = Math.min(endTime, ws + 0.25);
        }
        if (we > endTime) we = endTime;
        words.push({
          text: wText,
          startTime: Number(ws.toFixed(3)),
          endTime: Number(we.toFixed(3)),
        });
        wPrev = we;
      }
    }

    // Fallback: distribute word timings evenly if Gemini omitted or returned empty words
    if (words.length === 0) {
      const tokens = tanglishText.split(/\s+/).filter(Boolean);
      const dur = endTime - startTime;
      const step = dur / Math.max(1, tokens.length);
      words = tokens.map((token, idx) => ({
        text: token,
        startTime: Number((startTime + idx * step).toFixed(3)),
        endTime: Number((startTime + (idx + 1) * step).toFixed(3)),
      }));
    }

    cleaned.push({
      id: `seg-${i + 1}-${Date.now()}`,
      tamilText,
      tanglishText,
      startTime: Number(startTime.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      words,
    });

    prevEnd = endTime;
  }

  return cleaned;
}

app.get('/api/health', (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const configured = Boolean(apiKey && apiKey !== 'your_gemini_api_key_here');
  res.json({
    ok: true,
    configured,
    model: GEMINI_MODEL,
    availableModels: AVAILABLE_MODELS,
  });
});

app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No audio file uploaded.' });
      return;
    }

    const headerKey = req.headers['x-gemini-api-key'];
    const overrideKey =
      typeof headerKey === 'string'
        ? headerKey
        : typeof req.body?.apiKey === 'string'
          ? req.body.apiKey
          : undefined;
    const ai = getGeminiClient(overrideKey);
    const casing = (req.body?.casing as string) || 'uppercase';
    const maxWords = Math.min(8, Math.max(2, Number(req.body?.maxWords) || 3));
    const durationHint = Number(req.body?.duration) || 0;
    const requestedModel = String(req.body?.model ?? '').trim();
    const selectedModel =
      requestedModel && /^[a-zA-Z0-9._-]+$/.test(requestedModel)
        ? requestedModel
        : GEMINI_MODEL;

    const mimeType = req.file.mimetype || 'audio/mp3';
    const base64Audio = req.file.buffer.toString('base64');

    const casingInstruction =
      casing === 'uppercase'
        ? 'Format tanglishText and each word text in ALL UPPERCASE (e.g., "UNGAL VANIGATHAI").'
        : 'Format tanglishText and each word text in clean Title/Sentence case (e.g., "Ungal Vanigathai").';

    const prompt = `You are an expert Tamil audio transcriber and Tanglish captioning specialist.

Listen carefully to the Tamil spoken audio in this file and produce synchronized video caption segments.

STRICT RULES:
1. NEVER translate the Tamil speech into English. Keep the exact Tamil words spoken, written phonetically in English letters (Tanglish).
2. Example:
   Tamil spoken: "உங்கள் வணிகத்தை அடுத்த கட்டத்திற்கு கொண்டு செல்ல தயாரா?"
   Tanglish segments:
   - "UNGAL VANIGATHAI"
   - "ADUTHA KATTATHIRKU"
   - "KONDU SELLA THAYARA?"
3. Also provide the original Tamil script in "tamilText" for each segment so the editor can show it as reference.
4. ${casingInstruction}
5. Split the speech into short, punchy caption segments of about 2 to ${maxWords} words per segment, suitable for animated social/promo video captions.
6. Provide accurate "startTime" and "endTime" in seconds (decimal, e.g., 1.24) for each segment AND for every individual word in the "words" array.
7. Ensure segments are in chronological order, non-overlapping, and aligned with the actual audio timestamps.${durationHint > 0 ? ` Total audio duration is approximately ${durationHint.toFixed(2)} seconds.` : ''}
8. If there are English loanwords spoken inside the Tamil sentence (like "business", "studio", "offer"), write them naturally in English/Tanglish as spoken.
9. Ignore background music or silence; only caption spoken words.`;

    const response = await ai.models.generateContent({
      model: selectedModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
            { text: prompt },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullTamilTranscript: {
              type: Type.STRING,
              description: 'Complete Tamil script transcription of the audio.',
            },
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  tamilText: { type: Type.STRING },
                  tanglishText: { type: Type.STRING },
                  startTime: { type: Type.NUMBER },
                  endTime: { type: Type.NUMBER },
                  words: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        text: { type: Type.STRING },
                        startTime: { type: Type.NUMBER },
                        endTime: { type: Type.NUMBER },
                      },
                      required: ['text', 'startTime', 'endTime'],
                    },
                  },
                },
                required: ['tamilText', 'tanglishText', 'startTime', 'endTime', 'words'],
              },
            },
          },
          required: ['fullTamilTranscript', 'segments'],
        },
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = JSON.parse(text) as {
      fullTamilTranscript?: string;
      segments?: unknown[];
    };

    const segments = sanitizeSegments(parsed.segments ?? []);

    res.json({
      fullTamilTranscript: parsed.fullTamilTranscript ?? '',
      segments,
      model: selectedModel,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Transcription failed.';
    console.error('[/api/transcribe error]', err);
    res.status(500).json({ error: message });
  }
});

app.post(
  '/api/export',
  exportUpload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'frames', maxCount: 950 },
  ]),
  async (req, res) => {
    const tmpDir = (req as express.Request & { exportTmpDir?: string })
      .exportTmpDir;
    const cleanup = () => {
      if (tmpDir && fs.existsSync(tmpDir)) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    };

    try {
      const files = req.files as
        | Record<string, Express.Multer.File[]>
        | undefined;
      const videoFile = files?.video?.[0];
      if (!videoFile || !tmpDir) {
        cleanup();
        res.status(400).json({ error: 'Missing video file for export.' });
        return;
      }

      const concatText = String(req.body?.concat ?? '');
      if (!concatText) {
        cleanup();
        res.status(400).json({ error: 'Missing overlay.ffconcat timeline.' });
        return;
      }

      const outWidth = Math.max(2, Number(req.body?.outWidth) || 2160);
      const outHeight = Math.max(2, Number(req.body?.outHeight) || 3840);
      const fps = Math.max(15, Math.min(60, Number(req.body?.fps) || 50));
      const bitrateMbps = Math.max(
        5,
        Math.min(80, Number(req.body?.bitrateMbps) || 50)
      );
      const target4K = String(req.body?.target4K) !== 'false';

      const concatPath = path.join(tmpDir, 'overlay.ffconcat');
      fs.writeFileSync(concatPath, concatText, 'utf8');

      const outputPath = path.join(tmpDir, 'output.mp4');
      const bitrate = `${bitrateMbps}M`;
      const bufsize = `${bitrateMbps * 2}M`;

      const filterComplex = target4K
        ? `[0:v]scale=${outWidth}:${outHeight}:flags=lanczos,fps=${fps}[base];[1:v]scale=${outWidth}:${outHeight}:flags=lanczos[ov];[base][ov]overlay=0:0:shortest=1[v]`
        : `[0:v]fps=${fps}[base];[1:v]scale=${outWidth}:${outHeight}:flags=bilinear[ov];[base][ov]overlay=0:0:shortest=1[v]`;

      const baseArgs = [
        '-y',
        '-threads',
        '0',
        '-i',
        videoFile.path,
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatPath,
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

      let exitCode = await runNativeFfmpeg([
        ...baseArgs,
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        outputPath,
      ]);

      if (exitCode !== 0) {
        exitCode = await runNativeFfmpeg([
          ...baseArgs,
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          outputPath,
        ]);
      }

      if (exitCode !== 0 || !fs.existsSync(outputPath)) {
        cleanup();
        res.status(500).json({ error: 'Native FFmpeg export failed.' });
        return;
      }

      res.setHeader('Content-Type', 'video/mp4');
      res.sendFile(outputPath, (err) => {
        cleanup();
        if (err) {
          console.error('[/api/export sendFile error]', err);
        }
      });
    } catch (err) {
      cleanup();
      const message = err instanceof Error ? err.message : 'Export failed.';
      console.error('[/api/export error]', err);
      res.status(500).json({ error: message });
    }
  }
);

// Serve built React frontend in production if client/dist exists
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Tanglish Caption Studio backend listening on http://localhost:${PORT}`);
});
