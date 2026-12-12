import { AbsoluteFill, Img, staticFile } from 'remotion';
import { C, H, LINES, MONO, SERIF, W } from './data';
import { clamp, easeOut3, easeOutBack, easeOutExpo, lerp, noise1, prog, rng } from '../util';

/* ---------------- typed case label ---------------- */
export function Label({ f, at, until, text, x, y, align = 'left' }: { f: number; at: number; until: number; text: string; x: number; y: number; align?: 'left' | 'right' }) {
  if (f < at || f > until + 8) return null;
  const n = Math.min(text.length, Math.floor((f - at) * 1.6) + 1);
  const out = 1 - prog(f, until, until + 8);
  const cursorOn = n < text.length || Math.floor((f - at) / 8) % 2 === 0;
  return (
    <div style={{ position: 'absolute', left: align === 'left' ? x : undefined, right: align === 'right' ? W - x : undefined, top: y, opacity: out, display: 'flex', alignItems: 'center', gap: 16, flexDirection: align === 'left' ? 'row' : 'row-reverse' }}>
      <div style={{ width: lerp(0, 34, easeOutExpo(prog(f, at, at + 10))), height: 1.5, background: C.mid }} />
      <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: '0.22em', color: C.paper, whiteSpace: 'pre', textShadow: '0 1px 10px rgba(0,0,0,.7)' }}>
        {text.slice(0, n)}
        <span style={{ display: 'inline-block', width: 11, height: 19, marginLeft: 4, verticalAlign: -3, background: C.paper, opacity: cursorOn ? 0.75 : 0 }} />
      </div>
    </div>
  );
}

/** a label that is simply there (montage: 6-frame flashes) */
export function FlashLabel({ text }: { text: string }) {
  return (
    <div style={{ position: 'absolute', left: 120, top: 104, display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ width: 34, height: 1.5, background: C.paper, opacity: 0.7 }} />
      <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: '0.22em', color: C.paper, textShadow: '0 1px 12px rgba(0,0,0,.9)' }}>{text}</div>
    </div>
  );
}

/* ---------------- kinetic lyrics ---------------- */
const BIG = new Set(['curtains', 'light', 'moon', 'half', 'tonight', 'sleeping', 'sees', 'red', 'eye', 'trees', 'open', 'files']);
const SMALL = new Set(['the', 'a', 'is', 'and', 'with', 'me', 'to', 'be']);
export type LyricPos = { left: number; bottom: number; width: number; size?: number; align?: 'left' | 'right'; steady?: boolean; endAt?: number };
export function Lyric({ f, i, pos }: { f: number; i: number; pos: LyricPos }) {
  const L = LINES[i];
  const end = pos.endAt ?? L.f1 + 9; // fades 0.3 s after the last word
  if (f < L.f0 || f > end + 9) return null;
  const out = 1 - prog(f, end, end + 9);
  const size = pos.size ?? 56;
  return (
    <div
      style={{
        position: 'absolute',
        left: pos.left,
        bottom: pos.bottom,
        width: pos.width,
        textAlign: pos.align ?? 'left',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        justifyContent: pos.align === 'right' ? 'flex-end' : 'flex-start',
        columnGap: size * 0.26,
        fontFamily: SERIF,
        fontStyle: 'italic',
        fontWeight: 500,
        fontSize: size,
        lineHeight: 1.04,
        color: C.cream,
        opacity: out,
        textShadow: '0 2px 22px rgba(0,0,0,.75), 0 0 2px rgba(0,0,0,.4)',
      }}
    >
      {L.words.map((w, k) => {
        const t = pos.steady ? prog(f, L.f0, L.f0 + 6) : prog(f, w.f0, w.f0 + 7);
        const key = w.w.toLowerCase().replace(/[^a-z]/g, '');
        // mixed sizes: the image words are set large, the small words in a little mono
        const style: React.CSSProperties = BIG.has(key)
          ? { fontSize: size * 1.55, lineHeight: 1 }
          : SMALL.has(key)
            ? { fontFamily: MONO, fontStyle: 'normal', fontSize: size * 0.32, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.paper }
            : {};
        return (
          <span key={k} style={{ display: 'inline-block', opacity: easeOut3(t), transform: `translateY(${(1 - easeOut3(t)) * 10}px)`, ...style }}>
            {w.w}
          </span>
        );
      })}
    </div>
  );
}

/* ---------------- whisper, letter by letter ---------------- */
export function Whisper({ f, y }: { f: number; y: number }) {
  const L = LINES[6];
  const text = '...this is Albedo Files.';
  // spread letters over the sung word times
  const words = text.split(' ');
  let k = 0;
  const spans = words.flatMap((w, wi) => {
    const src = L.words[Math.min(wi, L.words.length - 1)];
    const chars = (wi > 0 ? ' ' : '') + w;
    return chars.split('').map((ch, ci) => {
      const t0 = src.f0 + ((src.f1 - src.f0) * ci) / chars.length;
      const on = f >= t0;
      return (
        <span key={k++} style={{ opacity: on ? lerp(0.25, 1, clamp((f - t0) / 4)) : 0 }}>
          {ch}
        </span>
      );
    });
  });
  return (
    <div style={{ position: 'absolute', left: 0, width: W, top: y, textAlign: 'center', fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: '0.28em', color: C.paper, opacity: 0.82, whiteSpace: 'pre' }}>
      {spans}
    </div>
  );
}

/* ---------------- brand mark: crescent + red slit eye ---------------- */
const EYE = 'M 310 164 C 348 208 348 304 310 348 C 272 304 272 208 310 164 Z';
const SLIT = 'M 310 192 C 323 222 323 290 310 320 C 297 290 297 222 310 192 Z';
function MarkDefs({ id }: { id: string }) {
  return (
    <>
      <radialGradient id={`${id}lit`} cx="28%" cy="34%" r="80%">
        <stop offset="0" stopColor="#f6f1e4" />
        <stop offset=".7" stopColor="#e4dcc9" />
        <stop offset="1" stopColor="#c9c0aa" />
      </radialGradient>
      <linearGradient id={`${id}iris`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={C.red1} />
        <stop offset=".5" stopColor={C.red2} />
        <stop offset="1" stopColor={C.red3} />
      </linearGradient>
      <mask id={`${id}cres`}>
        <rect x="0" y="0" width="512" height="512" fill="black" />
        <circle cx="256" cy="256" r="168" fill="white" />
        <circle cx="314" cy="256" r="160" fill="black" />
      </mask>
      <mask id={`${id}slit`}>
        <rect x="0" y="0" width="2000" height="600" fill="white" />
        <path d={SLIT} fill="black" />
      </mask>
    </>
  );
}
function MarkShapes({ id, eyeX, eyeOpacity = 1, crescent = 1 }: { id: string; eyeX: number; eyeOpacity?: number; crescent?: number }) {
  return (
    <>
      <g mask={`url(#${id}cres)`} opacity={crescent}>
        <circle cx="256" cy="256" r="168" fill={`url(#${id}lit)`} />
      </g>
      {eyeX > 0 && (
        <g transform={`translate(310 256) scale(${eyeX} 1) translate(-310 -256)`} opacity={eyeOpacity}>
          <path d={EYE} fill={`url(#${id}iris)`} mask={`url(#${id}slit)`} />
        </g>
      )}
    </>
  );
}

/** the crescent alone / with the eye, centred, mark radius r px */
export function Mark({ r, eyeX, eyeOpacity, crescent, style }: { r: number; eyeX: number; eyeOpacity?: number; crescent?: number; style?: React.CSSProperties }) {
  const size = (384 * r) / 168;
  return (
    <svg width={size} height={size} viewBox="64 64 384 384" style={{ position: 'absolute', left: W / 2 - size / 2, top: H / 2 - size / 2, overflow: 'visible', ...style }}>
      <defs>
        <MarkDefs id="m" />
      </defs>
      <MarkShapes id="m" eyeX={eyeX} eyeOpacity={eyeOpacity} crescent={crescent} />
    </svg>
  );
}
/** where the eye centre sits on screen for a centred Mark of radius r */
export const eyeCenter = (r: number) => ({ x: W / 2 + ((310 - 256) * r) / 168, y: H / 2 });

/* ---------------- "MR ALBEDO presents", over the lockup ---------------- */
const AV = 64;
export function Presents({ f, at, y }: { f: number; at: number; y: number }) {
  if (f < at) return null;
  const s = LOCKUP_W / 1330;
  const x = (W - LOCKUP_W) / 2 + 40 + (500 - 64) * s + 4; // flush with the A of ALBEDO
  const p = easeOut3(prog(f, at, at + 24));
  const word = 'PRESENTS';
  const n = Math.max(0, Math.min(word.length, Math.floor((f - at - 12) / 1.5)));
  return (
    <div style={{ position: 'absolute', left: x, top: y, display: 'flex', alignItems: 'baseline', gap: 22, whiteSpace: 'pre' }}>
      {/* the host's portrait, just ahead of his name */}
      <Img src={staticFile('brand/mr_albedo_avatar.webp')} style={{ position: 'absolute', left: -AV - 20, top: 41 / 2 - AV / 2, width: AV, height: AV, borderRadius: '50%', boxShadow: `0 0 0 1.5px rgba(233,228,214,${0.55 * p}), 0 0 24px rgba(208,18,47,${0.25 * p})`, opacity: p, transform: `scale(${lerp(0.85, 1, p)})`, filter: `brightness(${lerp(0.4, 1, p)})` }} />
      <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 34, letterSpacing: `${lerp(0.6, 0.3, p)}em`, color: C.cream, opacity: p }}>MR ALBEDO</span>
      <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 15, letterSpacing: '0.5em', color: C.mid }}>{word.slice(0, n)}</span>
    </div>
  );
}

/* ---------------- end lockup ---------------- */
export const LOCKUP_W = 1240;
/** where the lockup puts its mark: centre and radius in px */
export const lockupMark = () => {
  const s = LOCKUP_W / 1330;
  const top = H / 2 - 70 - (384 * s) / 2;
  return { x: (W - LOCKUP_W) / 2 + 40 + (256 - 64) * s, y: top + (256 - 64) * s, r: 168 * s };
};
export function Lockup({ f, t0, blink, showMark }: { f: number; t0: number; blink: number; showMark: boolean }) {
  const s = LOCKUP_W / 1330;
  const top = H / 2 - 70 - (384 * s) / 2;
  const track = lerp(16, 24, easeOut3(prog(f, t0, t0 + 110)));
  const rule = easeOutExpo(prog(f, t0 + 4, t0 + 30));
  const files = prog(f, t0 + 22, t0 + 32);
  const filesN = Math.min(5, Math.floor((f - t0 - 22) / 2) + 1);
  const sweepX = lerp(-400, 1700, prog(f, t0 + 34, t0 + 62));
  const b = prog(f, blink, blink + 8);
  const lid = b <= 0 || b >= 1 ? 1 : 1 - Math.sin(b * Math.PI) * 0.95;
  return (
    <svg width={LOCKUP_W} viewBox="64 64 1330 384" style={{ position: 'absolute', left: (W - LOCKUP_W) / 2 + 40, top, overflow: 'visible' }}>
      <defs>
        <MarkDefs id="l" />
        <linearGradient id="lsweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="lshapes">
          <rect x="0" y="0" width="2000" height="600" fill="black" />
          <g mask="url(#lcres)">
            <circle cx="256" cy="256" r="168" fill="white" />
          </g>
          <text x="500" y="250" fontFamily="'Cormorant Garamond'" fontWeight={500} fontSize={150} letterSpacing={track} fill="white">
            ALBEDO
          </text>
        </mask>
        <filter id="lglow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      {showMark && <MarkShapes id="l" eyeX={lid} />}
      <text x="500" y="250" fontFamily="'Cormorant Garamond'" fontWeight={500} fontSize={150} letterSpacing={track} fill={C.cream} opacity={easeOut3(prog(f, t0, t0 + 8))}>
        ALBEDO
      </text>
      <line x1="506" y1="292" x2={lerp(506, 1300, rule)} y2="292" stroke={C.cream} strokeOpacity={0.3} strokeWidth={2} />
      {files > 0 && (
        <text x="508" y="360" fontFamily="'IBM Plex Mono'" fontWeight={600} fontSize={54} letterSpacing={38} fill="#c8102e">
          {'FILES'.slice(0, filesN)}
        </text>
      )}
      {f >= t0 + 34 && f <= t0 + 62 && (
        <g mask="url(#lshapes)" style={{ mixBlendMode: 'screen' }}>
          <rect x={sweepX} y={-100} width={240} height={800} fill="url(#lsweep)" transform={`rotate(18 ${sweepX + 120} 256)`} />
        </g>
      )}
    </svg>
  );
}

/* ---------------- finish: paper grain, dust & scratches, vignette, exposure flicker ---------------- */
export function Finish({ f }: { f: number }) {
  const r = rng(f * 9973 + 11);
  const specks = Array.from({ length: 5 + Math.floor(r() * 9) }, () => ({ x: r() * W, y: r() * H, s: 1 + r() * r() * 5, d: r() < 0.7, o: 0.25 + r() * 0.45, ry: 0.6 + r() * 0.8 }));
  const hair = r() < 0.08 ? { x: r() * W, y: r() * H, a: r() * 360, l: 20 + r() * 40 } : null;
  // scratches persist for a few frames
  const scratches: { x: number; o: number; w: number }[] = [];
  for (let k = 0; k < 2; k++) {
    const win = Math.floor((f + k * 5) / 11);
    const rs = rng(win * 31 + k * 7 + 5);
    if (rs() < 0.45) scratches.push({ x: rs() * W + (f % 11) * (rs() - 0.5) * 2, o: 0.06 + rs() * 0.12, w: rs() < 0.7 ? 1 : 2 });
  }
  const flick = 0.03 + 0.03 * noise1(f * 0.7) + (r() < 0.06 ? 0.025 : 0);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: 0.2 }}>
        <svg width={W} height={H}>
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves={2} seed={f} stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width={W} height={H} filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        {scratches.map((s, i) => (
          <line key={i} x1={s.x} y1={0} x2={s.x + 3} y2={H} stroke={i % 2 ? '#e9e4d6' : '#0a0d0e'} strokeWidth={s.w} opacity={s.o} />
        ))}
        {specks.map((p, i) => (
          <ellipse key={i} cx={p.x} cy={p.y} rx={p.s} ry={p.s * p.ry} fill={p.d ? '#0a0d0e' : '#e9e4d6'} opacity={p.o} />
        ))}
        {hair && <path d={`M ${hair.x} ${hair.y} q ${hair.l * 0.5} ${hair.l * 0.3} ${hair.l} ${-hair.l * 0.1}`} stroke="#0a0d0e" strokeWidth={1.2} fill="none" opacity={0.4} transform={`rotate(${hair.a} ${hair.x} ${hair.y})`} />}
      </svg>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 75% 70% at 50% 50%, transparent 55%, rgba(4,7,8,.55) 100%)' }} />
      <AbsoluteFill style={{ backgroundColor: '#000', opacity: flick }} />
    </AbsoluteFill>
  );
}
