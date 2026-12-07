import { CaptionSegment, CaptionWord } from '../types/caption';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms === 1000 ? 999 : ms)}`;
}

export function formatTimeDisplay(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${pad2(mins)}:${pad2(secs)}.${tenths}`;
}

export function generateSrt(segments: CaptionSegment[]): string {
  return segments
    .map((seg, idx) => {
      const start = formatSrtTime(seg.startTime);
      const end = formatSrtTime(seg.endTime);
      return `${idx + 1}\n${start} --> ${end}\n${seg.tanglishText.trim()}\n`;
    })
    .join('\n');
}

/**
 * Rebuilds word timings proportionally when a user edits a segment's text or start/end time.
 */
export function redistributeWordTimings(
  text: string,
  startTime: number,
  endTime: number
): CaptionWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDuration = Math.max(0.2, endTime - startTime);
  const totalChars = tokens.reduce((sum, t) => sum + Math.max(1, t.length), 0);

  let cursor = startTime;
  return tokens.map((token, idx) => {
    const weight = Math.max(1, token.length) / totalChars;
    const wordDur =
      idx === tokens.length - 1 ? endTime - cursor : totalDuration * weight;
    const wStart = Number(cursor.toFixed(3));
    const wEnd = Number((cursor + wordDur).toFixed(3));
    cursor += wordDur;
    return {
      text: token,
      startTime: wStart,
      endTime: Math.max(wStart + 0.05, wEnd),
    };
  });
}
