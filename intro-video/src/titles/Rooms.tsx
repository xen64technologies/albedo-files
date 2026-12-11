import { AbsoluteFill, Img, staticFile } from 'remotion';
import { BEATS, C, H, MONO, SERIF, W } from './data';
import { HALFTONE } from './Collage';
import { clamp, easeOut3, lerp, noise1, prog, rng } from '../util';

/* "every secret wants to be free": a horror-opener section with the old legend photographs.
 * Each sung word gets a framed plate in the centre, darker echoes of it on either side, a huge
 * word over it with one letter that glitches, flicker, one-frame inserts on the beats, and an
 * out-of-focus shadow drifting through the foreground. */
const old = (n: string) => staticFile(`graded/old_${n}.webp`);

type Slot = { at: number; img: string; word: string; size: number; font: 'serif' | 'mono'; glitch: number; cap?: string };
export const ROOMS: Slot[] = [
  { at: 514, img: 'bigfoot', word: 'EVERY', size: 190, font: 'serif', glitch: 2, cap: 'LEGEND · BIGFOOT' },
  { at: 529, img: 'mermaid', word: 'SECRET', size: 270, font: 'serif', glitch: 3, cap: 'LEGEND · MERMAIDS' },
  { at: 548, img: 'mirror', word: 'WANTS', size: 200, font: 'serif', glitch: 1, cap: 'THEORY · MIRROR WORLDS' },
  { at: 565, img: 'roswell', word: 'TO', size: 64, font: 'mono', glitch: -1, cap: 'LEGEND · ROSWELL' },
  { at: 575, img: 'crop', word: 'BE', size: 64, font: 'mono', glitch: -1, cap: 'MYSTERY · CROP CIRCLES' },
  { at: 588, img: '', word: 'FREE', size: 330, font: 'serif', glitch: 2 },
];
const INSERTS = ['nessie', 'mummy', 'moai', 'bermuda', 'giza', 'blackhole'];
export const ROOMS_END = 604;

const PW = 1040;
const PH = 640;
const PX = (W - PW) / 2;
const PY = (H - PH) / 2 - 20;

function Plate({ src, t, f }: { src: string; t: number; f: number }) {
  const push = 1 + 0.045 * easeOut3(clamp(t / 16));
  const inner = lerp(1.1, 1.0, easeOut3(clamp(t / 14)));
  const copy = (dx: number, mirror: boolean) => (
    <div style={{ position: 'absolute', left: PX + dx, top: PY, width: PW, height: PH, overflow: 'hidden', filter: 'brightness(.32) blur(2.5px)', transform: `scale(${0.97 * push})` }}>
      <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${inner}) ${mirror ? 'scaleX(-1)' : ''}` }} />
    </div>
  );
  return (
    <>
      {copy(-PW - 30, true)}
      {copy(PW + 30, true)}
      <div style={{ position: 'absolute', left: PX, top: PY, width: PW, height: PH, overflow: 'hidden', transform: `scale(${push})`, boxShadow: '0 30px 80px rgba(0,0,0,.85), 0 0 0 2px rgba(233,228,214,.10)' }}>
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${inner}) translateX(${6 * noise1(f * 0.07)}px)`, filter: 'contrast(1.12)' }} />
        <div style={HALFTONE} />
        <div style={{ position: 'absolute', inset: 0, boxShadow: 'inset 0 0 120px rgba(0,0,0,.75)' }} />
      </div>
    </>
  );
}

function BigWord({ s, f }: { s: Slot; f: number }) {
  const t = f - s.at;
  const pop = lerp(1.07, 1, easeOut3(clamp(t / 5)));
  const r = rng(f * 131 + 7);
  const mode = r() < 0.45 ? 0 : r() < 0.6 ? 1 : 2; // normal, hollow, displaced
  const letters = s.word.split('');
  const serif = s.font === 'serif';
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        width: W,
        top: PY + PH / 2,
        transform: `translateY(-50%) scale(${pop})`,
        textAlign: 'center',
        fontFamily: serif ? SERIF : MONO,
        fontWeight: serif ? 600 : 500,
        fontSize: s.size,
        lineHeight: 1,
        letterSpacing: serif ? '0.05em' : '0.6em',
        paddingLeft: serif ? '0.05em' : '0.6em',
        color: C.cream,
        textShadow: '0 6px 40px rgba(0,0,0,.8)',
        whiteSpace: 'pre',
      }}
    >
      {letters.map((l, i) => {
        if (i !== s.glitch || mode === 0) return <span key={i}>{l}</span>;
        if (mode === 1)
          return (
            <span key={i} style={{ color: 'transparent', WebkitTextStroke: `3px ${C.cream}`, textShadow: 'none' }}>
              {l}
            </span>
          );
        return (
          <span key={i} style={{ display: 'inline-block', opacity: 0.55, transform: `translate(${(r() - 0.5) * 22}px, ${(r() - 0.5) * 8}px)` }}>
            {l}
          </span>
        );
      })}
    </div>
  );
}

export function Rooms({ f }: { f: number }) {
  let i = 0;
  while (i + 1 < ROOMS.length && f >= ROOMS[i + 1].at) i++;
  const s = ROOMS[i];
  const t = f - s.at;
  // one-frame inserts on the beats (not on a word's own cut)
  const beat = BEATS.find((b) => f >= b && f < b + 2 && Math.abs(b - s.at) > 2);
  const insert = beat !== undefined && s.img ? INSERTS[BEATS.indexOf(beat) % INSERTS.length] : null;
  const r = rng(f * 977 + 3);
  // horror flicker: a cut flashes; the odd frame drops out
  const flash = t === 0 ? 1.7 : t === 1 ? 1.25 : 1;
  const dip = r() < 0.09 ? 0.45 : 1;
  const exp = (0.9 + 0.1 * noise1(f * 0.9)) * flash * dip;
  const freeOut = 1 - prog(f, 596, ROOMS_END);
  // the out-of-focus shadow crossing the foreground
  const sx = lerp(1500, 150, prog(f, 514, 600));
  return (
    <AbsoluteFill style={{ backgroundColor: s.img ? C.void : 'transparent' }}>
      <AbsoluteFill style={{ filter: `brightness(${exp})` }}>
        {s.img && <Plate src={old(insert ?? s.img)} t={insert ? 0 : t} f={f} />}
        {s.cap && !insert && (
          <div style={{ position: 'absolute', left: 0, width: W, top: PY + PH + 46, textAlign: 'center', fontFamily: MONO, fontWeight: 500, fontSize: 16, letterSpacing: '0.42em', color: C.mid }}>{s.cap}</div>
        )}
      </AbsoluteFill>
      {!insert && (
        <AbsoluteFill style={{ opacity: i === ROOMS.length - 1 ? freeOut : 1 }}>
          <BigWord s={s} f={f} />
        </AbsoluteFill>
      )}
      <div style={{ position: 'absolute', left: sx, top: -300, width: 150, height: 1700, background: 'rgba(3,4,5,.85)', filter: 'blur(26px)', transform: 'rotate(24deg)', opacity: s.img ? 1 : 0 }} />
    </AbsoluteFill>
  );
}
