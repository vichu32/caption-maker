import { CaptionSegment, CaptionStyle, CaptionWord } from '../types/caption';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeOutBack(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0,0,0,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

interface PositionedWord {
  word: CaptionWord;
  index: number;
  width: number;
  x: number;
  y: number;
}

export function renderCaptionsToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  segments: CaptionSegment[],
  style: CaptionStyle
): void {
  const activeSeg = segments.find(
    (s) => currentTime >= s.startTime && currentTime <= s.endTime
  );
  if (!activeSeg) return;

  const isCondensedPreset =
    style.preset === 'pill-box' || style.preset === 'gold-condensed';
  const scaleFactor = Math.min(width, height) / 1080;
  const fontSize = Math.max(
    16,
    Math.round(style.fontSize * (isCondensedPreset ? 1.18 : 1) * scaleFactor)
  );
  const effectiveFont = isCondensedPreset ? 'Bebas Neue' : style.fontFamily;
  const fontWeightNum = style.fontWeight === 'bold' ? '800' : '500';
  const fontStr = `${fontWeightNum} ${fontSize}px "${effectiveFont}", sans-serif`;

  ctx.save();
  ctx.font = fontStr;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const segDuration = Math.max(0.1, activeSeg.endTime - activeSeg.startTime);
  const elapsed = currentTime - activeSeg.startTime;
  const remaining = activeSeg.endTime - currentTime;

  const animInDur = Math.min(segDuration * 0.45, 0.28 / style.animationSpeed);
  const animOutDur = Math.min(segDuration * 0.3, 0.2 / style.animationSpeed);
  const inProgress = Math.min(1, elapsed / Math.max(0.05, animInDur));
  const outProgress =
    remaining < animOutDur ? Math.max(0, remaining / Math.max(0.05, animOutDur)) : 1;

  // Determine which words to render based on displayMode
  let wordsToRender: CaptionWord[] =
    activeSeg.words.length > 0
      ? activeSeg.words
      : activeSeg.tanglishText
          .split(/\s+/)
          .filter(Boolean)
          .map((t) => ({
            text: t,
            startTime: activeSeg.startTime,
            endTime: activeSeg.endTime,
          }));

  let activeWordIdx = wordsToRender.findIndex(
    (w) => currentTime >= w.startTime && currentTime <= w.endTime
  );
  if (activeWordIdx === -1) {
    // Find last word that started
    for (let i = wordsToRender.length - 1; i >= 0; i--) {
      if (currentTime >= wordsToRender[i].startTime) {
        activeWordIdx = i;
        break;
      }
    }
    if (activeWordIdx === -1) activeWordIdx = 0;
  }

  if (style.displayMode === 'word') {
    const singleWord = wordsToRender[activeWordIdx];
    if (!singleWord) {
      ctx.restore();
      return;
    }
    wordsToRender = [singleWord];
    activeWordIdx = 0;
  }

  // Filter for word-by-word preset (in sentence mode, reveal words sequentially)
  const visibleCount =
    style.preset === 'word-by-word' && style.displayMode === 'sentence'
      ? Math.max(
          1,
          wordsToRender.filter((w) => currentTime >= w.startTime).length
        )
      : wordsToRender.length;

  // Layout words into wrapped lines
  const maxLineWidth = width * 0.84;
  const spaceWidth = ctx.measureText(' ').width * 1.15;
  const lineHeight = fontSize * 1.32;

  const lines: { words: { word: CaptionWord; index: number; width: number }[]; totalWidth: number }[] = [];
  let currentLine: { word: CaptionWord; index: number; width: number }[] = [];
  let currentLineWidth = 0;

  for (let i = 0; i < wordsToRender.length; i++) {
    const w = wordsToRender[i];
    const wWidth = ctx.measureText(w.text).width;
    const needed = currentLine.length === 0 ? wWidth : spaceWidth + wWidth;

    if (currentLine.length > 0 && currentLineWidth + needed > maxLineWidth) {
      lines.push({ words: currentLine, totalWidth: currentLineWidth });
      currentLine = [{ word: w, index: i, width: wWidth }];
      currentLineWidth = wWidth;
    } else {
      currentLine.push({ word: w, index: i, width: wWidth });
      currentLineWidth += needed;
    }
  }
  if (currentLine.length > 0) {
    lines.push({ words: currentLine, totalWidth: currentLineWidth });
  }

  // Base Y coordinate from position setting
  const blockHeight = lines.length * lineHeight;
  let centerY = height * 0.84;
  if (style.position === 'top') centerY = height * 0.14;
  else if (style.position === 'center') centerY = height * 0.5;

  // Clamp so captions never clip off-screen
  const minCenterY = blockHeight / 2 + fontSize * 0.6;
  const maxCenterY = height - blockHeight / 2 - fontSize * 0.6;
  centerY = Math.max(minCenterY, Math.min(maxCenterY, centerY));

  // Compute global transform for segment-level animation presets
  let globalAlpha = 1;
  let offsetY = 0;
  let scale = 1;
  let letterExpand = 0;

  switch (style.preset) {
    case 'fade': {
      globalAlpha = Math.min(easeOutCubic(inProgress), outProgress);
      break;
    }
    case 'slide-up': {
      const e = easeOutCubic(inProgress);
      offsetY = (1 - e) * fontSize * 0.75;
      globalAlpha = Math.min(e, outProgress);
      break;
    }
    case 'pop': {
      const e = easeOutBack(inProgress);
      scale = 0.65 + 0.35 * e;
      globalAlpha = Math.min(easeOutCubic(inProgress * 1.4), outProgress);
      break;
    }
    case 'cinematic-reveal': {
      const e = easeOutCubic(inProgress);
      globalAlpha = Math.min(e, outProgress);
      letterExpand = (1 - e) * fontSize * 0.18;
      scale = 0.96 + 0.04 * e;
      break;
    }
    case 'promo': {
      const e = easeOutBack(inProgress);
      scale = 0.88 + 0.12 * e;
      offsetY = (1 - easeOutCubic(inProgress)) * fontSize * 0.35;
      globalAlpha = Math.min(easeOutCubic(inProgress * 1.4), outProgress);
      break;
    }
    case 'clean-dim':
    case 'pill-box':
    case 'gold-condensed':
    case 'karaoke':
    case 'word-by-word':
    default: {
      globalAlpha = Math.min(easeOutCubic(inProgress * 1.6), outProgress);
      if (style.displayMode === 'word') {
        const w = wordsToRender[0];
        const wElapsed = currentTime - w.startTime;
        const wIn = Math.min(1, wElapsed / Math.max(0.05, 0.14 / style.animationSpeed));
        scale = 0.78 + 0.22 * easeOutBack(wIn);
      }
      break;
    }
  }

  ctx.globalAlpha = Math.max(0, Math.min(1, globalAlpha));
  ctx.translate(width / 2, centerY + offsetY);
  ctx.scale(scale, scale);

  // Position words relative to (0, 0) center
  const positionedWords: PositionedWord[] = [];
  let maxRowWidth = 0;
  const startY = -((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, lineIdx) => {
    const y = startY + lineIdx * lineHeight;
    const rowWidth = line.totalWidth + Math.max(0, line.words.length - 1) * letterExpand;
    maxRowWidth = Math.max(maxRowWidth, rowWidth);
    let x = -rowWidth / 2;

    line.words.forEach((item) => {
      positionedWords.push({
        word: item.word,
        index: item.index,
        width: item.width,
        x,
        y,
      });
      x += item.width + spaceWidth + letterExpand;
    });
  });

  const padX = fontSize * 0.55;
  const padY = fontSize * 0.32;
  const boxW = maxRowWidth + padX * 2;
  const boxH = blockHeight + padY * 2;
  const boxX = -boxW / 2;
  const boxY = -boxH / 2;

  // Draw background card / pill only when explicitly enabled by the user
  if (style.showBackground) {
    const bgAlpha =
      style.preset === 'promo'
        ? Math.max(0.82, style.backgroundOpacity)
        : style.backgroundOpacity;
    const radius = style.preset === 'promo' ? fontSize * 0.32 : fontSize * 0.28;

    ctx.save();
    if (style.preset === 'promo') {
      ctx.shadowColor = hexToRgba(style.highlightColor, 0.35);
      ctx.shadowBlur = fontSize * 0.5;
    }
    ctx.fillStyle = hexToRgba(style.backgroundColor, bgAlpha);
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fill();

    if (style.preset === 'promo') {
      // Accent border & bottom highlight bar
      ctx.strokeStyle = hexToRgba(style.highlightColor, 0.75);
      ctx.lineWidth = Math.max(2, fontSize * 0.055);
      ctx.stroke();

      const barW = Math.min(boxW * 0.45, fontSize * 3.2);
      const barH = Math.max(3, fontSize * 0.09);
      ctx.fillStyle = style.highlightColor;
      drawRoundedRect(ctx, -barW / 2, boxY + boxH - barH / 2, barW, barH, barH / 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw each word
  for (const pw of positionedWords) {
    if (pw.index >= visibleCount) continue;

    const isCurrentWord = pw.index === activeWordIdx;
    const isPastOrCurrent = pw.index <= activeWordIdx;

    let wordScale = 1;
    let wordColor = style.textColor;
    let wordAlpha = 1;
    const displayText = isCondensedPreset
      ? pw.word.text.toUpperCase()
      : pw.word.text;

    if (style.preset === 'clean-dim') {
      if (isCurrentWord) {
        wordColor = style.textColor;
        const wDur = Math.max(0.08, pw.word.endTime - pw.word.startTime);
        const wProg = Math.min(1, (currentTime - pw.word.startTime) / Math.min(wDur, 0.16));
        wordScale = 1 + 0.06 * Math.sin(wProg * Math.PI);
      } else if (isPastOrCurrent) {
        wordColor = style.textColor;
      } else {
        wordAlpha = 0.42;
      }
    } else if (style.preset === 'karaoke') {
      if (isCurrentWord) {
        wordColor = style.highlightColor;
        const wDur = Math.max(0.08, pw.word.endTime - pw.word.startTime);
        const wProg = Math.min(1, (currentTime - pw.word.startTime) / Math.min(wDur, 0.18));
        wordScale = 1 + 0.08 * Math.sin(wProg * Math.PI);
      }
    } else if (style.preset === 'pill-box') {
      if (isCurrentWord) {
        wordColor = '#FFFFFF';
        const wDur = Math.max(0.08, pw.word.endTime - pw.word.startTime);
        const wProg = Math.min(1, (currentTime - pw.word.startTime) / Math.min(wDur, 0.16));
        wordScale = 1 + 0.07 * Math.sin(wProg * Math.PI);
      } else {
        wordColor = '#A1A1AA';
        wordAlpha = 0.68;
      }
    } else if (style.preset === 'gold-condensed') {
      if (isCurrentWord) {
        const wDur = Math.max(0.08, pw.word.endTime - pw.word.startTime);
        const wProg = Math.min(1, (currentTime - pw.word.startTime) / Math.min(wDur, 0.16));
        wordScale = 1 + 0.08 * Math.sin(wProg * Math.PI);
      } else {
        wordColor = '#A1A1AA';
        wordAlpha = 0.65;
      }
    } else if (style.preset === 'promo') {
      if (isCurrentWord) {
        wordColor = style.highlightColor;
        const wDur = Math.max(0.08, pw.word.endTime - pw.word.startTime);
        const wProg = Math.min(1, (currentTime - pw.word.startTime) / Math.min(wDur, 0.18));
        wordScale = 1 + 0.08 * Math.sin(wProg * Math.PI);
      }
    } else if (style.preset === 'word-by-word') {
      const wElapsed = currentTime - pw.word.startTime;
      const wProg = Math.min(1, wElapsed / Math.max(0.05, 0.14 / style.animationSpeed));
      wordScale = 0.72 + 0.28 * easeOutBack(wProg);
      if (isCurrentWord) wordColor = style.highlightColor;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, globalAlpha * wordAlpha));
    const wordCenterX = pw.x + pw.width / 2;
    ctx.translate(wordCenterX, pw.y);
    ctx.scale(wordScale, wordScale);

    // Purple/Magenta pill highlight for CapCut pill-box preset
    if (style.preset === 'pill-box' && isCurrentWord) {
      ctx.save();
      const pillColor =
        style.highlightColor.toUpperCase() === '#FACC15'
          ? '#C026D3'
          : style.highlightColor;
      ctx.fillStyle = pillColor;
      const pillPadX = fontSize * 0.2;
      const pillPadY = fontSize * 0.1;
      drawRoundedRect(
        ctx,
        -pw.width / 2 - pillPadX,
        -fontSize * 0.52 - pillPadY,
        pw.width + pillPadX * 2,
        fontSize * 1.04 + pillPadY * 2,
        fontSize * 0.18
      );
      ctx.fill();
      ctx.restore();
    }

    if (style.showShadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = fontSize * 0.22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = fontSize * 0.06;
    }

    // Subtle stroke for crisp legibility over bright footage
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = Math.max(2, fontSize * 0.075);
    ctx.strokeText(displayText, -pw.width / 2, 0);

    if (style.preset === 'gold-condensed' && isCurrentWord) {
      const grad = ctx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5);
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.55, '#FACC15');
      grad.addColorStop(1, '#B45309');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = wordColor;
    }
    ctx.fillText(displayText, -pw.width / 2, 0);
    ctx.restore();
  }

  ctx.restore();
}
