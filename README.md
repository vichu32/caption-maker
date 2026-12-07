# Tanglish Animated Caption Studio

A web application that adds synchronized, animated **Tanglish** (phonetic Tamil written in English letters) captions to an existing video while **preserving the original video resolution and original Tamil voiceover audio untouched**.

## Key Guarantees

- **Original Video & Audio Preserved**: Never generates, replaces, translates, or modifies the Tamil voiceover. Export uses FFmpeg.wasm stream copy (`-c:a copy`) for MP4/MOV audio.
- **No English Translation**: Transcribes spoken Tamil and converts it phonetically into Tanglish (e.g., `"உங்கள் வணிகத்தை அடுத்த கட்டத்திற்கு கொண்டு செல்ல தயாரா?"` → `"UNGAL VANIGATHAI"`, `"ADUTHA KATTATHIRKU"`, `"KONDU SELLA THAYARA?"`).
- **7 Animation Presets**: Karaoke Highlight, Word-by-Word, Cinematic Reveal, Smooth Slide-Up, Pop Bounce, Fade In & Out, and Premium Promo.
- **Full Customization**: Font family, font size, text & highlight colors, bold/regular, position (top/center/bottom), animation speed, background pill/opacity, drop shadow, and sentence vs. word-by-word display.
- **Secure Backend**: Gemini API key stays on the Node.js/Express backend (`server/.env`) and is never exposed to the browser.

## Project Structure

```text
├── package.json          # Root scripts (dev, build, install:all)
├── server/               # Express + TypeScript backend for Gemini audio transcription
│   ├── .env.example      # Environment variables template
│   └── src/index.ts      # /api/health and /api/transcribe endpoints
└── client/               # React + TypeScript + Vite + Tailwind + FFmpeg.wasm
    └── src/
        ├── types/        # Caption & animation types
        ├── utils/        # Canvas animation renderer, FFmpeg.wasm service, SRT helper
        └── components/   # VideoUpload, VideoPreview, Timeline, CaptionEditor, StylePanel, ExportModal
```

## Setup Instructions

### 1. Install Dependencies

From the project root (`d:\editing`):

```bash
npm run install:all
```

### 2. Configure Your Gemini API Key

Copy `server/.env.example` to `server/.env` and add your Gemini API key:

```bash
cp server/.env.example server/.env
```

Edit `server/.env`:

```env
GEMINI_API_KEY=your_actual_gemini_api_key
PORT=3001
GEMINI_MODEL=gemini-2.5-flash
```

### 3. Run the Application

Start both the backend server (`http://localhost:3001`) and the React frontend (`http://localhost:5173`):

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

### 4. Production Build

```bash
npm run build
```

## Workflow

1. **Upload** an existing video containing your Tamil voiceover.
2. **Extract & Transcribe**: FFmpeg.wasm extracts a lightweight audio copy locally and sends it to the backend `/api/transcribe` endpoint, which uses Gemini to transcribe Tamil speech and generate word-timed Tanglish captions.
3. **Edit**: Adjust Tanglish text, split/add/delete segments, or fine-tune start/end timestamps in the editor or timeline.
4. **Animate & Style**: Choose an animation preset and customize typography, colors, speed, and position with real-time Canvas preview.
5. **Export**: Render and download the final MP4 with burned-in animated captions and your original Tamil audio preserved, plus an optional `.srt` subtitle file.
