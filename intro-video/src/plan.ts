import * as THREE from 'three';
import { ARCHIVE_BEATS, DURATION, HIT } from './timing';
import { clamp, easeIn3, easeInOut, easeOut3, easeOutBack, easeOutExpo, lerp, noise1, prog, rng } from './util';

/* =====================================================================
 * The archive: 36 floating planes, laid out once, deterministically.
 * ===================================================================== */
export type Kind = 'folder' | 'polaroid' | 'doc';
export type Item = {
  kind: Kind;
  pos: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3; // rad / frame
  tex: number;
  scale: number;
  fall: number; // gravity multiplier for the fall-away
  hero?: 'folder' | 'polaroid';
};

export const HERO_FOLDER = new THREE.Vector3(1.0, 0.0, -38);
export const HERO_POLAROID = new THREE.Vector3(-1.1, 0.25, -66);

export const ITEMS: Item[] = (() => {
  const r = rng(42);
  const items: Item[] = [];
  const kinds: Kind[] = ['polaroid', 'doc', 'folder', 'polaroid', 'doc', 'polaroid'];
  let z = 0.5;
  let i = 0;
  while (z > -92) {
    const kind = kinds[i % kinds.length];
    // keep the corridor the camera flies through clear
    const side = r() < 0.5 ? -1 : 1;
    const x = side * (0.95 + r() * 2.6);
    const y = (r() - 0.5) * 3.2;
    const near = (p: THREE.Vector3) => Math.abs(p.z - z) < 4 && Math.hypot(p.x - x, p.y - y) < 2.2;
    if (!near(HERO_FOLDER) && !near(HERO_POLAROID)) {
      items.push({
        kind,
        pos: new THREE.Vector3(x, y, z),
        rot: new THREE.Euler((r() - 0.5) * 0.5, -side * (0.25 + r() * 0.45), (r() - 0.5) * 0.5),
        spin: new THREE.Vector3((r() - 0.5) * 0.002, (r() - 0.5) * 0.004, (r() - 0.5) * 0.003),
        tex: i,
        scale: 0.85 + r() * 0.4,
        fall: 0.6 + r() * 0.9,
      });
      i++;
    }
    z -= 1.6 + r() * 1.4;
  }
  items.push({ kind: 'folder', pos: HERO_FOLDER.clone(), rot: new THREE.Euler(0.02, -0.3, 0.03), spin: new THREE.Vector3(0, 0.0004, 0), tex: 0, scale: 1.25, fall: 0.8, hero: 'folder' });
  items.push({ kind: 'polaroid', pos: HERO_POLAROID.clone(), rot: new THREE.Euler(0, 0.0, -0.05), spin: new THREE.Vector3(), tex: 0, scale: 1.3, fall: 1.1, hero: 'polaroid' });
  return items;
})();

/** red threads between items (indices into ITEMS) and when they draw */
export const THREADS: { a: number; b: number; start: number }[] = (() => {
  const hf = ITEMS.length - 2, hp = ITEMS.length - 1;
  const nearest = (to: THREE.Vector3, n: number) =>
    ITEMS.map((it, i) => ({ i, d: it.pos.distanceTo(to) }))
      .filter((o) => o.i < hf && o.d > 1.2)
      .sort((p, q) => p.d - q.d)
      .slice(0, n)
      .map((o) => o.i);
  const t: { a: number; b: number; start: number }[] = [];
  // threads run between the items behind each hero, so they read as a web in the background
  const nf = nearest(HERO_FOLDER, 5);
  [[0, 1], [1, 2], [2, 3], [3, 4], [0, 3]].forEach(([a, b], k) => t.push({ a: nf[a], b: nf[b], start: 240 + k * 8 }));
  const np = nearest(HERO_POLAROID, 4);
  [[0, 1], [1, 2], [2, 3]].forEach(([a, b], k) => t.push({ a: np[a], b: np[b], start: 328 + k * 8 }));
  // a few in the first stretch too
  [[8, 10], [11, 13], [14, 16]].forEach(([a, b], k) => t.push({ a, b, start: 150 + k * 22 }));
  return t;
})();

/** item world transform at frame f (spin + the fall-away at 13.14 s) */
export function itemState(it: Item, f: number) {
  const t = f - HIT.archive;
  const pos = it.pos.clone();
  const rot = new THREE.Euler(it.rot.x + it.spin.x * t, it.rot.y + it.spin.y * t, it.rot.z + it.spin.z * t);
  // gentle bob
  pos.y += Math.sin(f * 0.03 + it.pos.z) * 0.04;
  if (it.hero === 'polaroid') {
    // edge-on until the big hit, then turns to camera with overshoot
    const p = prog(f, HIT.land2, HIT.land2 + 26);
    rot.y = lerp(1.5, 0.12, easeOutBack(p, 1.3)) + Math.sin(f * 0.02) * 0.03;
  }
  const fp = Math.max(0, f - HIT.fall);
  let opacity = 1;
  if (fp > 0) {
    const s = fp / 30;
    pos.y -= 9 * it.fall * s * s;
    pos.z -= 2 * s * s;
    rot.x += it.fall * s * s * 3;
    rot.z += (it.fall - 1) * s * s * 4;
    opacity = 1 - prog(fp, 6, 16);
  }
  return { pos, rot, opacity };
}

/** cover opening of the hero folder (0 closed .. 1 open) */
export const folderOpen = (f: number) => easeInOut(prog(f, HIT.whip1 + 8, HIT.whip1 + 44));

/* =====================================================================
 * The camera: one function per segment, defined slightly past its
 * bounds so the whip blur can look half a frame back.
 * ===================================================================== */
export type Shot = {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  roll: number;
  fov: number;
  viewOffsetX: number;
  focus: THREE.Vector3 | null; // world point to focus on
  focusRange: number;
  bokeh: number;
  seg: number;
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* Act 1: telephoto on the limb of a huge moon (R = 40) */
export const MOON1 = { R: 40, D: 150 };
const limb = (() => {
  const { R, D } = MOON1;
  const c0 = R * R / D;
  const rs = R * Math.sqrt(1 - (R * R) / (D * D));
  return { c0, rs, at: (theta: number, k = 1) => v(Math.cos(theta) * rs * k, Math.sin(theta) * rs * k, c0) };
})();
export const LIMB = limb;

function act1(f: number): Shot {
  const p = f / HIT.archive;
  const S = limb.at(Math.PI + 0.05 - p * 0.1);
  const target = S.clone().add(v(5.2, 0.6 - p * 0.8, 0));
  const pos = v(1.5 - p * 1.5, -1 + p * 1.2, MOON1.D - p * 6);
  return { pos, target, roll: -0.42 + p * 0.06, fov: 9, viewOffsetX: 0, focus: S, focusRange: 70, bokeh: 3, seg: 1 };
}

/* Act 2A: glide down the corridor with speed ramps on the beats */
const speedA = (f: number) => {
  let s = 0.085;
  for (const b of ARCHIVE_BEATS) if (f >= b) s += 0.32 * Math.exp(-(f - b) / 5.5);
  return s;
};
const distA: number[] = (() => {
  const d: number[] = [];
  let acc = 0;
  for (let f = 0; f <= DURATION + 2; f++) {
    if (f > HIT.archive - 4) acc += speedA(f);
    d.push(acc);
  }
  return d;
})();
const dAt = (f: number) => {
  const i = Math.floor(f), t = f - i;
  return lerp(distA[Math.max(0, i)] ?? 0, distA[Math.max(0, i + 1)] ?? 0, t);
};

const yawAround = (pos: THREE.Vector3, target: THREE.Vector3, yaw: number, pitch = 0) => {
  const dir = target.clone().sub(pos);
  dir.applyAxisAngle(v(0, 1, 0), yaw);
  dir.applyAxisAngle(v(1, 0, 0), pitch);
  return pos.clone().add(dir);
};

function act2a(f: number): Shot {
  const pos = v(Math.sin(f / 60) * 0.5, 0.15 + Math.sin(f / 47) * 0.2, 7 - dAt(f));
  let target = pos.clone().add(v(Math.sin(f / 80) * 0.8, -0.1 + Math.sin(f / 55) * 0.15, -8));
  // whip out
  const w = easeIn3(prog(f, HIT.whip1 - 7, HIT.whip1));
  target = yawAround(pos, target, -w * 1.15, w * 0.1);
  return { pos, target, roll: Math.sin(f / 70) * 0.03 + w * 0.08, fov: 38, viewOffsetX: 0, focus: null, focusRange: 1.4, bokeh: 6, seg: 2 };
}

function act2b(f: number): Shot {
  const t = prog(f, HIT.whip1, HIT.whip2);
  const az = lerp(0.35, -0.25, easeInOut(t));
  const dist = lerp(3.3, 2.6, easeOut3(t));
  const fp = HERO_FOLDER.clone().add(v(-0.2, 0.02, 0));
  const pos = fp.clone().add(v(Math.sin(az) * dist, 0.45 - t * 0.2, Math.cos(az) * dist));
  let target = fp.clone().add(v(-0.15, -0.05, 0));
  const win = 1 - easeOut3(prog(f, HIT.whip1, HIT.whip1 + 8));
  target = yawAround(pos, target, win * 0.55);
  const wout = easeIn3(prog(f, HIT.whip2 - 6, HIT.whip2));
  target = yawAround(pos, target, wout * 1.0, -wout * 0.15);
  return { pos, target, roll: -0.04 + win * -0.1 + wout * -0.1, fov: 36, viewOffsetX: 0, focus: fp, focusRange: 0.9, bokeh: 7, seg: 3 };
}

function act2c(f: number): Shot {
  const t = prog(f, HIT.land2, HIT.fall);
  const az = lerp(-0.3, 0.06, easeOut3(t));
  const bump = Math.exp(-Math.max(0, f - HIT.accent) / 6) * (f >= HIT.accent ? 0.22 : 0);
  const dist = lerp(2.4, 1.75, easeInOut(t)) - bump;
  const pp = HERO_POLAROID;
  const fallTilt = easeInOut(prog(f, HIT.fall, HIT.fall + 22));
  const pos = pp.clone().add(v(Math.sin(az) * dist, 0.12 + fallTilt * 0.2, Math.cos(az) * dist));
  let target = pp.clone().add(v(0, 0.02 + fallTilt * 0.9, 0));
  const win = 1 - easeOutExpo(prog(f, HIT.whip2, HIT.land2 + 3));
  target = yawAround(pos, target, -win * 0.9, win * 0.12);
  return { pos, target, roll: win * 0.12 + Math.sin(f / 50) * 0.02, fov: 34, viewOffsetX: 0, focus: pp, focusRange: 0.7, bokeh: 7, seg: 4 };
}

/* Act 3 + 4: the moon (R = 1), then the pull-back into the logo */
export const MOON_START = HIT.fall + 16; // archive gone, moon shot begins
export const moonRise = (f: number) => lerp(-2.6, 0, easeOut3(prog(f, MOON_START, MOON_START + 80)));

/* final framing must match the flat logo: radius 156.6 px at (519, 540) */
const TANH = Math.tan(THREE.MathUtils.degToRad(35 / 2));
const END_D = 1 / Math.sin(Math.atan((156.6 * TANH) / 540));
const END_OFFSET = 960 - 519;
export const END = { D: END_D, OFFSET: END_OFFSET };

function act3(f: number): Shot {
  const t = prog(f, MOON_START, HIT.eye - 6);
  const az = lerp(-0.62, 0, easeInOut(t));
  const el = lerp(0.16, 0, easeInOut(t));
  let dist = lerp(7.8, 4.2, easeInOut(prog(f, MOON_START, HIT.eye)));
  // eye + logo
  dist = lerp(dist, 3.7, easeInOut(prog(f, HIT.eye, HIT.pull)));
  const pull = easeOutExpo(prog(f, HIT.pull, HIT.pull + 16));
  dist = lerp(dist, END.D, pull);
  const pos = v(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  const target = v(0, 0, 0);
  // drift: never static
  const drift = 1 - pull * 0.85;
  pos.x += noise1(f / 45) * 0.06 * drift;
  pos.y += noise1(f / 52 + 9) * 0.05 * drift;
  // shake on 17.14 s, a touch on the eye
  const sh = (f >= HIT.shake ? Math.exp(-(f - HIT.shake) / 9) * 0.05 : 0) + (f >= HIT.eye ? Math.exp(-(f - HIT.eye) / 6) * 0.015 : 0);
  target.x += noise1(f * 0.9) * sh;
  target.y += noise1(f * 0.9 + 40) * sh;
  return { pos, target, roll: Math.sin(f / 90) * 0.015 * drift, fov: 35, viewOffsetX: END.OFFSET * pull, focus: v(0, 0, 0.6), focusRange: 2.2, bokeh: 4 * (1 - pull), seg: 5 };
}

const SEGMENTS: { end: number; fn: (f: number) => Shot }[] = [
  { end: HIT.archive, fn: act1 },
  { end: HIT.whip1, fn: act2a },
  { end: HIT.whip2, fn: act2b },
  { end: MOON_START, fn: act2c },
  { end: Infinity, fn: act3 },
];
const segOf = (f: number) => SEGMENTS.find((s) => f < s.end)!;
export const shotAt = (f: number) => segOf(f).fn(f);

/* =====================================================================
 * Precomputed per frame: focus distance (with a smooth pull) and the
 * screen-space motion vector for the whip blur / chromatic aberration.
 * ===================================================================== */
const camOf = (s: Shot) => {
  const c = new THREE.PerspectiveCamera(s.fov, 16 / 9, 0.05, 1000);
  c.position.copy(s.pos);
  c.up.set(Math.sin(s.roll), Math.cos(s.roll), 0);
  c.lookAt(s.target);
  c.updateMatrixWorld();
  return c;
};

export type FrameFx = { focusDist: number; blur: THREE.Vector2; speed: number };
export const FX: FrameFx[] = (() => {
  const out: FrameFx[] = [];
  let focus = 0;
  let held = -1, heldSince = -999;
  for (let f = 0; f < DURATION; f++) {
    const seg = segOf(f);
    const s = seg.fn(f);
    const cam = camOf(s);
    // what to focus on
    let goal: number;
    if (s.focus) goal = s.pos.distanceTo(s.focus);
    else {
      // act 2A: hold focus on one item at a time (min 18 frames)
      const fwd = s.target.clone().sub(s.pos).normalize();
      let best = -1, bestScore = Infinity;
      ITEMS.forEach((it, i) => {
        const d = it.pos.clone().sub(s.pos);
        const along = d.dot(fwd);
        if (along < 2.2 || along > 9) return;
        const ang = d.clone().normalize().angleTo(fwd);
        if (ang > 0.42) return;
        const score = ang * 3 + along * 0.15;
        if (score < bestScore) (bestScore = score), (best = i);
      });
      if (best !== -1 && (held === -1 || f - heldSince > 18 || ITEMS[held].pos.clone().sub(s.pos).dot(fwd) < 1.6)) {
        if (best !== held) (held = best), (heldSince = f);
      }
      goal = held === -1 ? 5 : ITEMS[held].pos.distanceTo(s.pos);
    }
    focus = f === 0 || segOf(f - 1) !== seg ? goal : lerp(focus, goal, 0.18);
    // motion of the view centre over the last half frame (same segment only)
    const prev = camOf(seg.fn(f - 0.5));
    const fwd = s.target.clone().sub(s.pos).normalize().multiplyScalar(10).add(s.pos);
    const q = fwd.clone().project(prev); // where the current centre was, in NDC
    const blur = new THREE.Vector2(-q.x, -q.y).multiplyScalar(0.5);
    // translation blur for the fast pull-back
    const speed = s.pos.distanceTo(prev.position) * 2;
    if (blur.length() > 0.12) blur.setLength(0.12);
    out.push({ focusDist: focus, blur, speed });
  }
  return out;
})();

export const clampFrame = (f: number) => clamp(f, 0, DURATION - 1);
