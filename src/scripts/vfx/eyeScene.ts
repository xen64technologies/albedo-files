/**
 * "The Eye Opens" splash: one fullscreen shader.
 * An almond eye opens from a slit of light; the iris is a slowly turning world map
 * (azimuthal, north pole under the pupil) drawn in line-art with red case pins.
 * The camera can fall into the pupil (uZoom) with a radial streak (uBlur).
 *
 * Units in the shader: iris radius = 1. uScale = iris radius in device pixels.
 */
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  ClampToEdgeWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three';
import { WORLD_RINGS } from './worldLines';
import archive from '../../data/world-archive.json';

/** Eye proportions, shared with the DOM (text placement, zoom target). */
export const EYE = { halfWidth: 2.7, upper: 1.16, lower: 0.97 };
/** Latitude at the pupil edge and at the outer iris edge. */
const LAT_IN = 75;
const LAT_OUT = -58;

const vert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */ `
  precision highp float;
  uniform float uTime, uOpen, uPupil, uZoom, uBlur, uRot, uFlare, uDust, uScale, uVein;
  uniform vec2 uRes, uLook;
  uniform sampler2D uIris;
  #define PI 3.14159265
  #define TAU 6.2831853
  const float EW = ${EYE.halfWidth.toFixed(2)};
  const float HU = ${EYE.upper.toFixed(2)};
  const float HL = ${EYE.lower.toFixed(2)};

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }

  vec3 irisTex(float rn, float u){
    return texture2D(uIris, vec2(u + uRot, clamp(rn, 0.0, 1.0))).rgb;
  }

  void main(){
    vec2 fc = gl_FragCoord.xy;
    vec2 c = 0.5 * uRes;
    vec2 q = (fc - c) / uScale;          // screen, iris radius = 1
    vec2 w = q / uZoom;                  // camera falls toward the centre
    float px = 1.0 / (uScale * uZoom);   // one pixel in eye units
    float t = uTime;

    // ---------- lids: almond, opening from a slit
    float xn = clamp(w.x / EW, -1.0, 1.0);
    float shape = pow(max(0.0, 1.0 - xn * xn), 0.92);
    float wob = (vnoise(vec2(w.x * 3.0, 1.7)) - 0.5) * 0.025 * min(uOpen * 8.0, 1.0);  // hand-drawn edge
    float yU = uOpen * HU * shape + wob;
    float yL = -uOpen * HL * shape - wob * 0.6;
    float dIn = min(yU - w.y, w.y - yL);              // > 0 inside the opening
    float inside = smoothstep(-px, px, dIn) * step(abs(w.x), EW);
    float open = smoothstep(0.0, 0.04, uOpen);

    // ---------- sclera: dim luminous cream, shaded by the lids
    vec2 e = w * vec2(1.0 / EW, 1.0 / max(HU * uOpen, 0.05));
    float sclera = 0.34 * smoothstep(1.25, 0.1, length(vec2(e.x, e.y * 0.55)));
    vec3 col = vec3(0.88, 0.85, 0.77) * sclera;
    // a thin slit reads as pure light
    col += vec3(0.95, 0.9, 0.8) * (1.0 - smoothstep(0.0, 0.25, uOpen)) * 0.55 * shape;

    // ---------- iris
    vec2 d = w - uLook;
    float r = length(d);
    float a = atan(d.y, d.x);
    float pr = uPupil;
    float rn = (r - pr) / (1.0 - pr);
    vec3 iris = mix(vec3(0.05, 0.10, 0.105), vec3(0.015, 0.03, 0.035), smoothstep(0.0, 1.0, rn));
    vec3 tx = vec3(0.0);
    // angle -> texture u without a seam: pick the parametrisation that is continuous here
    float u1 = a / TAU;
    float u2 = fract(u1);
    float ua = fwidth(u1) < fwidth(u2) ? u1 : u2;
    float jit = hash(fc + fract(t) * 13.0);   // dithered samples: a smooth streak, no stepped copies
    for (int i = 0; i < BLUR_N; i++){
      float k = (float(i) + jit) / float(BLUR_N);
      tx += irisTex(rn - uBlur * k * 0.9, ua + uBlur * k * 0.024);
    }
    tx /= float(BLUR_N);
    // red channel lifted where it is a vein: slow pulse (well under 3 Hz)
    float vein = max(tx.r - tx.g * 1.3, 0.0);
    tx += vec3(0.8, 0.05, 0.12) * vein * uVein * (0.6 + 0.4 * sin(t * 1.6));
    iris += tx;
    iris *= mix(1.0, 0.25, smoothstep(0.86, 1.0, rn));         // dark limbal ring
    iris += vec3(0.37, 0.55, 0.54) * 0.10 * exp(-abs(rn) * 9.0); // teal glow at the pupil rim
    float irisM = smoothstep(1.0 + px * 1.5, 1.0 - px * 1.5, r);
    col = mix(col, iris, irisM);
    col += vec3(0.9, 0.87, 0.8) * 0.35 * exp(-abs(r - 1.0) / (px * 1.2 + 0.004)) * irisM; // limbus line

    // ---------- pupil: deep black with a drifting reflection
    float pupM = smoothstep(pr + px * 1.5, pr - px * 1.5, r);
    vec2 rp = d / pr - vec2(-0.36 + 0.07 * sin(t * 0.6), 0.36 + 0.05 * cos(t * 0.45));
    float refl = smoothstep(0.34, 0.08, length(rp * vec2(1.0, 1.25)));
    vec2 rp2 = d / pr - vec2(0.3 + 0.04 * cos(t * 0.5), -0.28);
    refl += 0.35 * smoothstep(0.12, 0.0, length(rp2));
    refl *= 0.2 * (1.0 - smoothstep(1.4, 3.5, uZoom));
    col = mix(col, vec3(refl * 0.9, refl * 0.95, refl), pupM);
    // a soft corneal highlight that spans the iris
    vec2 ch = (d - vec2(-0.55, 0.55)) * vec2(1.0, 1.6);
    col += vec3(0.9, 0.92, 0.95) * 0.05 * smoothstep(0.5, 0.0, length(ch)) * (1.0 - smoothstep(1.4, 3.5, uZoom));

    // ---------- eyelash shadows inside the lid line
    float shadowW = 0.12 + 0.16 * vnoise(vec2(w.x * 5.0, 0.5)) + 0.05 * vnoise(vec2(w.x * 23.0, 2.5));
    col *= mix(0.1, 1.0, smoothstep(0.0, shadowW, dIn));
    col *= inside;

    // ---------- lid line (the drawing's outline)
    float edge = exp(-abs(dIn) / (px * 1.4 + 0.006)) * step(abs(w.x), EW * 1.02);
    col += vec3(0.91, 0.89, 0.83) * edge * 0.55 * open;

    // ---------- bloom: light spills out of the opening, eyelashes cut through it
    float outD = max(-dIn, 0.0);
    float glow = exp(-outD * 2.6) * 0.16 * open * (1.0 - inside);
    float hU = w.y - yU;
    // irregular lashes: each strand its own length, lean and gap
    float ls = w.x * 9.0 - hU * 2.6 * xn;
    float lid = floor(ls);
    float lr = hash(vec2(lid, 4.0));
    float lenL = (0.12 + 0.3 * lr) * sqrt(shape);
    float lw = 0.16 * (1.0 - clamp(hU / lenL, 0.0, 1.0));
    float lf = fract(ls) - 0.5 - (hash(vec2(lid, 9.0)) - 0.5) * 0.5;
    float lashes = smoothstep(lw, lw * 0.2, abs(lf)) * step(0.0, hU) * step(hU, lenL) * step(0.25, hash(vec2(lid, 2.0)));
    glow *= 1.0 - 0.8 * lashes;
    col += vec3(0.86, 0.84, 0.76) * glow * shape;
    // anamorphic streak while it opens
    float sy = abs(fc.y - c.y) / (uScale * 0.035);
    col += vec3(0.7, 0.86, 0.84) * uFlare * 0.38 * exp(-sy) * exp(-abs(q.x) * 0.22);
    col += vec3(0.95, 0.88, 0.78) * uFlare * 0.12 * exp(-length(q * vec2(0.35, 2.4)));

    // ---------- dust in the dark (drifts, and rushes past on the fall)
    vec2 dc = c + (fc - c) / pow(uZoom, 0.55);
    vec2 g = dc / 44.0 + vec2(0.0, t * 0.1);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash(id);
    vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
    float dust = smoothstep(0.07, 0.0, length(f - off * 0.7)) * step(0.84, h);
    col += vec3(0.9, 0.88, 0.8) * dust * (0.08 + 0.08 * sin(t * 0.7 + h * 40.0)) * uDust;

    // ---------- vignette + grain
    vec2 vq = (fc / uRes - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    col *= mix(0.35, 1.0, smoothstep(1.1, 0.25, length(vq)));
    col += (hash(fc + fract(t * 7.0) * 91.0) - 0.5) * 0.022;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

/** The iris, unrolled: x = angle (longitude), y = pupil edge (0) .. outer edge (1). */
function drawIris(W: number, H: number) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const X = (lon: number) => ((lon + 180) / 360) * W;
  const Y = (lat: number) => ((LAT_IN - lat) / (LAT_IN - LAT_OUT)) * H;

  // seeded random, so every visit draws the same iris
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // fine radial fibres
  g.lineCap = 'round';
  for (let i = 0; i < 1100; i++) {
    const x = rnd() * W;
    const y0 = rnd() * H * 0.5;
    const y1 = y0 + H * (0.25 + rnd() * 0.6);
    const teal = rnd() < 0.75;
    g.strokeStyle = teal ? `rgba(95,150,146,${0.08 + rnd() * 0.18})` : `rgba(233,228,214,${0.04 + rnd() * 0.08})`;
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    g.moveTo(x, y0);
    g.bezierCurveTo(x + (rnd() - 0.5) * 14, y0 + (y1 - y0) * 0.4, x + (rnd() - 0.5) * 14, y0 + (y1 - y0) * 0.7, x + (rnd() - 0.5) * 10, y1);
    g.stroke();
  }

  // collarette: a wavy ring near the pupil
  g.strokeStyle = 'rgba(233,228,214,0.18)';
  g.lineWidth = 2;
  g.beginPath();
  for (let x = 0; x <= W; x += 4) {
    const y = H * (0.2 + 0.035 * Math.sin((x / W) * Math.PI * 36) + 0.015 * Math.sin((x / W) * Math.PI * 94));
    x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();

  // graticule
  g.strokeStyle = 'rgba(95,150,146,0.28)';
  g.lineWidth = 1.5;
  g.setLineDash([6, 10]);
  for (const lat of [60, 30, 0, -30]) { g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); g.stroke(); }
  for (let lon = -180; lon < 180; lon += 30) { g.beginPath(); g.moveTo(X(lon), 0); g.lineTo(X(lon), H); g.stroke(); }
  g.setLineDash([]);

  // coastlines: cream line-art with a faint glow
  const coast = (style: string, width: number, blur: number) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.shadowColor = style;
    g.shadowBlur = blur;
    for (const ring of WORLD_RINGS) {
      g.beginPath();
      for (let i = 0; i < ring.length; i += 2) {
        const x = X(ring[i]);
        const y = Y(Math.max(LAT_OUT - 2, ring[i + 1]));
        const jump = i > 0 && Math.abs(ring[i] - ring[i - 2]) > 180;
        i === 0 || jump ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
    }
    g.shadowBlur = 0;
  };
  coast('rgba(233,228,214,0.62)', 3.2, 6);

  // case pins: red dots with thin veins reaching toward the pupil
  for (const c of archive as { lat?: number; lon?: number }[]) {
    if (typeof c.lat !== 'number' || typeof c.lon !== 'number') continue;
    const x = X(c.lon);
    const y = Y(c.lat);
    g.strokeStyle = 'rgba(200,16,46,0.55)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    let vx = x;
    let vy = y;
    const steps = 6 + Math.floor(rnd() * 5);
    for (let s = 0; s < steps; s++) {
      vx += (rnd() - 0.5) * 22;
      vy -= (y / steps) * (0.7 + rnd() * 0.4);
      g.lineTo(vx, Math.max(0, vy));
    }
    g.stroke();
    g.fillStyle = '#ff2a45';
    g.shadowColor = '#c8102e';
    g.shadowBlur = 14;
    g.beginPath();
    g.arc(x, y, 5.5, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  }
  return cv;
}

export interface EyeScene {
  uniforms: Record<string, { value: any }>;
  /** Iris radius in CSS pixels. */
  radius(): number;
  start(): void;
  renderOnce(): void;
  dispose(): void;
}

export function createEyeScene(canvas: HTMLCanvasElement, opts: { lite: boolean }): EyeScene {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // phones: render at ~0.7x CSS resolution (it is soft, glowing art; the GPU cost drops ~5x vs device pixels)
  const dpr = Math.min(window.devicePixelRatio, opts.lite ? 1 : 1.5);
  renderer.setPixelRatio(dpr * (opts.lite ? 0.7 : 0.9));
  renderer.setClearColor(0x000000, 1);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const tex = new CanvasTexture(drawIris(2048, 512));
  tex.wrapS = RepeatWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;

  const uniforms = {
    uTime: { value: 0 },
    uOpen: { value: 0 },
    uPupil: { value: 0.36 },
    uZoom: { value: 1 },
    uBlur: { value: 0 },
    uRot: { value: 0 },
    uFlare: { value: 0 },
    uDust: { value: 1 },
    uVein: { value: 1 },
    uScale: { value: 100 },
    uRes: { value: new Vector2(1, 1) },
    uLook: { value: new Vector2(0, 0) },
    uIris: { value: tex },
  };
  const mat = new ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms,
    defines: { BLUR_N: opts.lite ? 3 : 8 },
    depthTest: false,
  });
  scene.add(new Mesh(new PlaneGeometry(2, 2), mat));

  let R = 100;
  const resize = () => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio();
    uniforms.uRes.value.set(w * pr, h * pr);
    R = Math.min(h * 0.2, w * 0.27); // phones: the eye runs past the screen edges, a close-up
    uniforms.uScale.value = R * pr;
  };
  resize();
  addEventListener('resize', resize);

  let raf = 0;
  let t0 = 0;
  let rot = 0;
  let last = 0;
  const frame = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    uniforms.uTime.value = (now - t0) / 1000;
    // the map turns slowly; faster as we fall
    rot += dt * (0.012 + uniforms.uBlur.value * 0.25);
    uniforms.uRot.value = rot;
    renderer.render(scene, camera);
  };
  const loop = (now: number) => {
    frame(now);
    raf = requestAnimationFrame(loop);
  };

  // compile the shader and upload the iris now, so the first animated frame doesn't stall
  renderer.render(scene, camera);

  return {
    uniforms,
    radius: () => R,
    start() { t0 = performance.now(); raf = requestAnimationFrame(loop); },
    renderOnce() { t0 = performance.now() - 2000; frame(performance.now()); },
    dispose() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      tex.dispose();
      mat.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
