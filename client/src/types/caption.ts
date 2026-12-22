export interface CaptionWord {
  text: string;
  startTime: number;
  endTime: number;
}

export interface CaptionSegment {
  id: string;
  tamilText: string;
  tanglishText: string;
  startTime: number;
  endTime: number;
  words: CaptionWord[];
  // Optional CapCut-style normalized positioning & transform (0..1 canvas space)
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number; // degrees
}

export interface TextLayer {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  scale: number;
  rotation: number; // degrees
  fontFamily: string;
  fontSize: number;
  fontWeight: 'bold' | 'regular';
  textColor: string;
  highlightColor: string;
  preset: AnimationPreset;
  showBackground: boolean;
  backgroundColor: string;
  backgroundOpacity: number;
  showShadow: boolean;
}

export interface SelectedTextTarget {
  kind: 'segment' | 'layer';
  id: string;
}

export interface RenderedTextBox {
  kind: 'segment' | 'layer';
  id: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotation: number;
  scale: number;
  normX: number;
  normY: number;
}

export type AnimationPreset =
  | 'clean-dim'
  | 'karaoke'
  | 'pill-box'
  | 'gold-condensed'
  | 'word-by-word'
  | 'cinematic-reveal'
  | 'slide-up'
  | 'pop'
  | 'fade'
  | 'promo';

export type CaptionPosition = 'bottom' | 'center' | 'top';

export type DisplayMode = 'sentence' | 'word';

export interface CaptionStyle {
  preset: AnimationPreset;
  fontFamily: string;
  fontSize: number; // Base size in px at 1080p reference height (scaled proportionally to video height)
  fontWeight: 'bold' | 'regular';
  textColor: string;
  highlightColor: string;
  position: CaptionPosition;
  animationSpeed: number; // 0.6 (slow), 1.0 (normal), 1.5 (fast)
  showBackground: boolean;
  backgroundColor: string;
  backgroundOpacity: number; // 0 to 1
  showShadow: boolean;
  displayMode: DisplayMode;
  // CapCut-style Text Effects
  strokeColor?: string;
  strokeWidth?: number; // 0..16 (relative to 1080p)
  glowColor?: string;
  glowBlur?: number; // 0..40
  hardShadowColor?: string;
  hardShadowOffset?: number; // 0..12
  letterSpacing?: number; // -2..12
}

export interface VideoMetadata {
  file: File;
  url: string;
  name: string;
  duration: number;
  width: number;
  height: number;
}

export interface ExportProgress {
  stage: 'idle' | 'loading-ffmpeg' | 'rendering-frames' | 'encoding-video' | 'done' | 'error';
  percent: number;
  message: string;
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  preset: 'karaoke',
  fontFamily: 'Montserrat',
  fontSize: 54,
  fontWeight: 'bold',
  textColor: '#FFFFFF',
  highlightColor: '#FACC15',
  position: 'bottom',
  animationSpeed: 1.0,
  showBackground: false,
  backgroundColor: '#09090B',
  backgroundOpacity: 0.72,
  showShadow: true,
  displayMode: 'sentence',
  strokeColor: '#000000',
  strokeWidth: 4,
  glowColor: '#FACC15',
  glowBlur: 0,
  hardShadowColor: '#000000',
  hardShadowOffset: 0,
  letterSpacing: 0,
};

export interface CapCutTextEffect {
  id: string;
  name: string;
  patch: Partial<CaptionStyle>;
}

export const CAPCUT_TEXT_EFFECTS: CapCutTextEffect[] = [
  {
    id: 'fx-classic-stroke',
    name: 'Classic Outline',
    patch: {
      textColor: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 5,
      glowBlur: 0,
      hardShadowOffset: 0,
      showShadow: true,
    },
  },
  {
    id: 'fx-heavy-comic',
    name: 'Heavy Comic',
    patch: {
      textColor: '#FACC15',
      strokeColor: '#000000',
      strokeWidth: 10,
      glowBlur: 0,
      hardShadowColor: '#000000',
      hardShadowOffset: 5,
      showShadow: true,
    },
  },
  {
    id: 'fx-neon-cyan',
    name: 'Neon Cyan',
    patch: {
      textColor: '#E0F2FE',
      strokeColor: '#0891B2',
      strokeWidth: 3,
      glowColor: '#22D3EE',
      glowBlur: 24,
      hardShadowOffset: 0,
      showShadow: false,
    },
  },
  {
    id: 'fx-neon-pink',
    name: 'Neon Pink',
    patch: {
      textColor: '#FCE7F3',
      strokeColor: '#BE185D',
      strokeWidth: 3,
      glowColor: '#EC4899',
      glowBlur: 26,
      hardShadowOffset: 0,
      showShadow: false,
    },
  },
  {
    id: 'fx-gold-glow',
    name: 'Gold Luxury',
    patch: {
      textColor: '#FEF08A',
      strokeColor: '#713F12',
      strokeWidth: 3,
      glowColor: '#F59E0B',
      glowBlur: 22,
      hardShadowOffset: 0,
      showShadow: true,
    },
  },
  {
    id: 'fx-3d-retro',
    name: '3D Block',
    patch: {
      textColor: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 4,
      glowBlur: 0,
      hardShadowColor: '#EF4444',
      hardShadowOffset: 7,
      showShadow: false,
    },
  },
  {
    id: 'fx-neon-green',
    name: 'Neon Mint',
    patch: {
      textColor: '#DCFCE7',
      strokeColor: '#15803D',
      strokeWidth: 3,
      glowColor: '#4ADE80',
      glowBlur: 24,
      hardShadowOffset: 0,
      showShadow: false,
    },
  },
  {
    id: 'fx-clean-soft',
    name: 'Clean Soft',
    patch: {
      textColor: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 0,
      glowBlur: 0,
      hardShadowOffset: 0,
      showShadow: true,
    },
  },
];

export const ANIMATION_PRESETS: {
  id: AnimationPreset;
  name: string;
  description: string;
}[] = [
  {
    id: 'clean-dim',
    name: 'Clean White',
    description: 'Bright white active words with muted gray upcoming words',
  },
  {
    id: 'karaoke',
    name: 'Gold Active',
    description: 'Crisp white text with bright yellow/gold active word',
  },
  {
    id: 'pill-box',
    name: 'Purple Pill',
    description: 'Condensed uppercase with vibrant pill highlight on active word',
  },
  {
    id: 'gold-condensed',
    name: 'Gold Condensed',
    description: 'Tall condensed uppercase with gold gradient active word',
  },
  {
    id: 'word-by-word',
    name: 'Word-by-Word',
    description: 'Reveals each word sequentially as it is spoken',
  },
  {
    id: 'cinematic-reveal',
    name: 'Cinematic Reveal',
    description: 'Smooth letter-spacing & opacity filmic reveal',
  },
  {
    id: 'slide-up',
    name: 'Smooth Slide-Up',
    description: 'Crisp upward motion with eased entrance',
  },
  {
    id: 'pop',
    name: 'Pop Bounce',
    description: 'Punchy spring scale pop for reels & shorts',
  },
  {
    id: 'fade',
    name: 'Fade In & Out',
    description: 'Clean, subtle cross-fade transitions',
  },
  {
    id: 'promo',
    name: 'Premium Promo',
    description: 'Bold promotional badge with accent bar & glow',
  },
];

export const FONT_OPTIONS = [
  'Montserrat',
  'Poppins',
  'Inter',
  'Bebas Neue',
  'Space Grotesk',
  'Playfair Display',
];

export interface CapCutTemplate {
  id: string;
  name: string;
  tag: string;
  style: Partial<CaptionStyle>;
}

export const CAPCUT_TEMPLATES: CapCutTemplate[] = [
  {
    id: 'tpl-hormozi-gold',
    name: 'Hormozi Gold',
    tag: 'Viral',
    style: {
      preset: 'karaoke',
      fontFamily: 'Montserrat',
      fontSize: 56,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#FACC15',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.0,
    },
  },
  {
    id: 'tpl-purple-pill',
    name: 'Purple Pill',
    tag: 'Reels',
    style: {
      preset: 'pill-box',
      fontFamily: 'Bebas Neue',
      fontSize: 60,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#FACC15',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.0,
    },
  },
  {
    id: 'tpl-gold-condensed',
    name: 'Gold Impact',
    tag: 'Bold',
    style: {
      preset: 'gold-condensed',
      fontFamily: 'Bebas Neue',
      fontSize: 62,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#FACC15',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.0,
    },
  },
  {
    id: 'tpl-neon-cyan',
    name: 'Neon Cyan',
    tag: 'Pop',
    style: {
      preset: 'word-by-word',
      fontFamily: 'Space Grotesk',
      fontSize: 54,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#22D3EE',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.5,
    },
  },
  {
    id: 'tpl-clean-white',
    name: 'Clean White',
    tag: 'Minimal',
    style: {
      preset: 'clean-dim',
      fontFamily: 'Inter',
      fontSize: 52,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#FFFFFF',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.0,
    },
  },
  {
    id: 'tpl-one-word-punch',
    name: '1-Word Punch',
    tag: 'Shorts',
    style: {
      preset: 'pop',
      fontFamily: 'Montserrat',
      fontSize: 68,
      fontWeight: 'bold',
      textColor: '#4ADE80',
      highlightColor: '#4ADE80',
      displayMode: 'word',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.5,
    },
  },
  {
    id: 'tpl-cinematic-serif',
    name: 'Cinematic',
    tag: 'Film',
    style: {
      preset: 'cinematic-reveal',
      fontFamily: 'Playfair Display',
      fontSize: 52,
      fontWeight: 'bold',
      textColor: '#FEF3C7',
      highlightColor: '#F59E0B',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 0.6,
    },
  },
  {
    id: 'tpl-coral-slide',
    name: 'Coral Slide',
    tag: 'Promo',
    style: {
      preset: 'slide-up',
      fontFamily: 'Poppins',
      fontSize: 54,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      highlightColor: '#F43F5E',
      displayMode: 'sentence',
      showBackground: false,
      showShadow: true,
      animationSpeed: 1.0,
    },
  },
];

export interface GeminiModelOption {
  id: string;
  label: string;
  description: string;
}

export const DEFAULT_GEMINI_MODELS: GeminiModelOption[] = [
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
