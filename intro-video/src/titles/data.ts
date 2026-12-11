import lyricsJson from '../../public/audio/lyrics.json';
import beatsJson from '../../public/audio/beats.json';

export const FPS = 30;
export const W = 1920;
export const H = 1080;
/** audio is 27.873 s */
export const TOTAL = 836;

/* palette */
export const C = {
  paper: '#cfd8d6',
  mid: '#7f9592',
  ink: '#1b2224',
  deep: '#0d1213',
  void: '#060809',
  cream: '#e9e4d6',
  red1: '#ff4a55',
  red2: '#d0122f',
  red3: '#6e0512',
};
export const SERIF = "'Cormorant Garamond', Georgia, serif";
export const MONO = "'IBM Plex Mono', monospace";

/** precise hit frames (spectral flux, verified by ear) */
export const HIT = { paper: 82, files: 130, half: 168, parallel: 226, sees: 296, ghost: 316, ghostLand: 322, red: 335, montage: 394, eye: 454, hole: 514, sky: 548, gather: 580, open: 610, title: 658, blink: 765, fade: 812 };

/** librosa beats, corrected by -2 frames to match the onsets */
export const BEATS: number[] = (beatsJson as { beats: number[] }).beats.map((t) => Math.round(t * FPS) - 2).filter((b) => b >= 0);

type Word = { w: string; start: number; end: number };
const words: Word[] = (lyricsJson as { words: Word[] }[]).flatMap((s) => s.words);

export type Line = { words: { w: string; f0: number; f1: number }[]; f0: number; f1: number };
const groups: [number, number][] = [
  [0, 6],
  [6, 12],
  [12, 18],
  [18, 25],
  [25, 32],
  [32, 38],
  [38, 42],
];
export const LINES: Line[] = groups.map(([a, b]) => {
  const ws = words.slice(a, b).map((w) => ({ w: w.w, f0: Math.round(w.start * FPS), f1: Math.round(w.end * FPS) }));
  return { words: ws, f0: ws[0].f0, f1: ws[ws.length - 1].f1 };
});
