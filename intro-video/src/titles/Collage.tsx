import { Img, staticFile } from 'remotion';
import { BEATS } from './data';
import { clamp, easeOutExpo, lerp, rng } from '../util';

export const IMG_ASPECT = 1920 / 1220;
export const img = (name: string, v: 'a' | 'b' = 'a') => staticFile(`graded/${name}_${v}.webp`);

/** which part of an image a card shows: zoom s around image point (cx, cy) */
export type View = { src: string; s?: number; cx?: number; cy?: number; mirror?: boolean; ar?: number };

type Piece = { x: number; y: number; w: number; h: number; rot: number; bx: number; by: number; tone: number; poly: string; v0: 0 | 1; order: number; ax: number; ay: number };

/* ---------- deterministic guillotine split of the card into n paper fragments ---------- */
function split(w: number, h: number, n: number, seed: number) {
  const r = rng(seed);
  let rects = [{ x: 0, y: 0, w, h }];
  while (rects.length < n) {
    rects.sort((a, b) => b.w * b.h - a.w * a.h);
    const big = rects.shift()!;
    const vertical = big.w / big.h > 1.25 ? true : big.h / big.w > 1.1 ? false : r() < 0.5;
    const t = 0.32 + r() * 0.36;
    if (vertical) {
      const cut = Math.round(big.w * t);
      rects.push({ x: big.x, y: big.y, w: cut, h: big.h }, { x: big.x + cut, y: big.y, w: big.w - cut, h: big.h });
    } else {
      const cut = Math.round(big.h * t);
      rects.push({ x: big.x, y: big.y, w: big.w, h: cut }, { x: big.x, y: big.y + cut, w: big.w, h: big.h - cut });
    }
  }
  return rects;
}

/** torn or straight edges, as a clip-path polygon in px of the (padded) piece */
function edgePoly(w: number, h: number, r: () => number) {
  const pts: [number, number][] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const torn = r() < 0.55;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = torn ? Math.max(2, Math.round(len / 11)) : 1;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const d = torn && i > 0 ? 1 + r() * 5 + (r() < 0.12 ? 4 : 0) : 0;
      pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]);
    }
  };
  edge(0, 0, w, 0, 0, 1);
  edge(w, 0, w, h, -1, 0);
  edge(w, h, 0, h, 0, -1);
  edge(0, h, 0, 0, 1, 0);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
}

const cache = new Map<string, Piece[]>();
function pieces(w: number, h: number, n: number, seed: number): Piece[] {
  const key = `${w}x${h}x${n}x${seed}`;
  if (cache.has(key)) return cache.get(key)!;
  const r = rng(seed * 7 + 3);
  const PAD = 7;
  const ps = split(w, h, n, seed).map((q, i) => {
    const x = q.x - PAD;
    const y = q.y - PAD;
    const pw = q.w + PAD * 2;
    const ph = q.h + PAD * 2;
    const a = r() * Math.PI * 2;
    return {
      x,
      y,
      w: pw,
      h: ph,
      rot: (r() - 0.5) * 2.2,
      bx: (r() - 0.5) * 10,
      by: (r() - 0.5) * 10,
      tone: 0.84 + r() * 0.24,
      poly: edgePoly(pw, ph, r),
      v0: (r() < 0.3 ? 1 : 0) as 0 | 1,
      order: i,
      ax: Math.cos(a),
      ay: Math.sin(a),
    };
  });
  // left-to-right order for cascades
  [...ps].sort((p, q) => p.x + p.y * 0.4 - (q.x + q.y * 0.4)).forEach((p, i) => (p.order = i));
  cache.set(key, ps);
  return ps;
}

/* ---------- beat jitter: on each beat 3–5 fragments slide 6–14 px (expo-out) or swap version ---------- */
type Jit = { x: number; y: number; vx: number; vy: number; swap: number };
function jitter(i: number, n: number, f: number, from: number, seed: number): Jit {
  let px = 0, py = 0, tx = 0, ty = 0, at = -99, swap = 0;
  for (let k = 0; k < BEATS.length; k++) {
    const b = BEATS[k];
    if (b < from) continue;
    if (b > f) break;
    const r = rng(seed * 131 + k * 17);
    const count = 3 + Math.floor(r() * 3);
    const chosen = new Set<number>();
    while (chosen.size < count) chosen.add(Math.floor(r() * n));
    if (!chosen.has(i)) continue;
    const doSwap = r() < 0.28;
    if (doSwap) {
      swap ^= 1;
      continue;
    }
    // settle the previous move where it is now, then start the next
    px = tx;
    py = ty;
    const mag = 6 + r() * 8;
    const sgn = r() < 0.5 ? -1 : 1;
    if (r() < 0.5) {
      tx = Math.abs(tx + sgn * mag) > 16 ? tx - sgn * mag : tx + sgn * mag;
    } else {
      ty = Math.abs(ty + sgn * mag) > 16 ? ty - sgn * mag : ty + sgn * mag;
    }
    at = b;
  }
  const e = (fr: number) => easeOutExpo(clamp((fr - at) / 6));
  const x = lerp(px, tx, e(f));
  const y = lerp(py, ty, e(f));
  return { x, y, vx: x - lerp(px, tx, e(f - 1)), vy: y - lerp(py, ty, e(f - 1)), swap };
}

/** directional motion-blur filters (declare once per frame) */
export function BlurDefs() {
  const ks = [1, 2, 3, 4, 6, 9, 14, 22];
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }}>
      <defs>
        {ks.map((k) => (
          <filter key={`x${k}`} id={`mbx${k}`} x="-20%" y="-5%" width="140%" height="110%">
            <feGaussianBlur stdDeviation={`${k} 0`} />
          </filter>
        ))}
        {ks.map((k) => (
          <filter key={`y${k}`} id={`mby${k}`} x="-5%" y="-20%" width="110%" height="140%">
            <feGaussianBlur stdDeviation={`0 ${k}`} />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
/** pick a blur filter for a velocity in px/frame */
export const motionBlur = (vx: number, vy: number) => {
  const ks = [1, 2, 3, 4, 6, 9, 14, 22];
  const ax = Math.abs(vx), ay = Math.abs(vy);
  const m = Math.max(ax, ay) * 0.45;
  if (m < 0.6) return '';
  const k = ks.reduce((best, c) => (Math.abs(c - m) < Math.abs(best - m) ? c : best), 1);
  return `url(#mb${ax >= ay ? 'x' : 'y'}${k})`;
};

export const HALFTONE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  backgroundImage: 'radial-gradient(circle at center, rgba(10,16,17,.55) 0.9px, transparent 1.6px)',
  backgroundSize: '5px 5px',
  mixBlendMode: 'multiply',
  opacity: 0.22,
};

/** image box inside a card of size w×h for a view */
function viewBox(v: View, w: number, h: number) {
  const s = v.s ?? 1;
  const ar = v.ar ?? IMG_ASPECT;
  const iw = Math.max(w, h * ar) * s;
  const ih = iw / ar;
  const cx = v.cx ?? 0.5;
  const cy = v.cy ?? 0.5;
  const left = clamp(w / 2 - cx * iw, w - iw, 0);
  const top = clamp(h / 2 - cy * ih, h - ih, 0);
  return { left, top, iw, ih };
}

export type CollageProps = {
  f: number;
  w: number;
  h: number;
  n: number;
  seed: number;
  /** version a and b of the image */
  views: [View, View];
  /** build: fragments land one by one from `at`, on the given frames */
  arrive?: number[];
  /** fragments fly in all at once and land on `land` */
  converge?: { from: number; land: number };
  /** cascade to another image, fragment by fragment */
  cascade?: { at: number; views: [View, View] };
  /** where beat jitter starts */
  jitterFrom: number;
};

export function Collage({ f, w, h, n, seed, views, arrive, converge, cascade, jitterFrom }: CollageProps) {
  const ps = pieces(w, h, n, seed);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {ps.map((p, i) => {
        // arrival
        let ax = 0, ay = 0, sc = 1, op = 1, vx = 0, vy = 0;
        if (arrive) {
          const t0 = arrive[Math.min(arrive.length - 1, p.order)];
          if (f < t0) return null;
          const e = easeOutExpo(clamp((f - t0) / 5));
          const e1 = easeOutExpo(clamp((f - 1 - t0) / 5));
          const d = 70;
          ax = p.ax * d * (1 - e);
          ay = p.ay * d * (1 - e);
          vx = p.ax * d * (e - e1);
          vy = p.ay * d * (e - e1);
          sc = lerp(1.12, 1, e);
        }
        if (converge) {
          const delay = (p.order % 4) * 0.6;
          const span = converge.land - converge.from;
          const q = clamp((f - converge.from - delay) / Math.max(1, span - delay));
          const q1 = clamp((f - 1 - converge.from - delay) / Math.max(1, span - delay));
          if (f < converge.from) return null;
          const d = 900;
          const k = (t: number) => 1 - easeOutExpo(t);
          ax = p.ax * d * k(q);
          ay = p.ay * d * 0.6 * k(q);
          vx = p.ax * d * (k(q) - k(q1));
          vy = p.ay * d * 0.6 * (k(q) - k(q1));
          sc = lerp(1.5, 1, easeOutExpo(q));
          op = clamp(q * 3);
        }
        const j = jitter(i, ps.length, f, jitterFrom, seed);
        let set = views;
        let flash = 0;
        if (cascade) {
          const t = cascade.at + p.order * 0.9;
          if (f >= t) {
            set = cascade.views;
            flash = Math.max(0, 1 - (f - t) / 4);
          }
        }
        const ver = (p.v0 ^ j.swap) as 0 | 1;
        const v = set[ver];
        const vb = viewBox(v, w, h);
        const fx = motionBlur(vx + j.vx, vy + j.vy);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: p.x + p.bx + ax + j.x,
              top: p.y + p.by + ay + j.y,
              width: p.w,
              height: p.h,
              transform: `rotate(${p.rot}deg) scale(${sc * (1 + flash * 0.03)})`,
              opacity: op,
              filter: `${fx} drop-shadow(0 5px 9px rgba(0,0,0,.5))`,
            }}
          >
            <div style={{ position: 'absolute', inset: 0, clipPath: p.poly, overflow: 'hidden', filter: `brightness(${p.tone + flash * 0.5}) contrast(${ver ? 1.06 : 1})` }}>
              <Img
                src={v.src}
                style={{
                  position: 'absolute',
                  left: vb.left - p.x,
                  top: vb.top - p.y,
                  width: vb.iw,
                  height: vb.ih,
                  transform: v.mirror ? 'scaleX(-1)' : undefined,
                }}
              />
              <div style={HALFTONE} />
              <div style={{ position: 'absolute', inset: 0, boxShadow: 'inset 0 0 0 1.5px rgba(233,228,214,.16), inset 0 0 22px rgba(0,0,0,.35)' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
