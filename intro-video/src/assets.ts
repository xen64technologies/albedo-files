import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import { rng } from './util';

/*
 * Everything the 3D scene draws on is made here, procedurally, on 2D canvases:
 * the moon's relief (normal map) and albedo, fog noise, and the archive's
 * folders, Polaroids (with the user's B&W images) and torn documents.
 */

export const IMAGES = ['nessie', 'roswell', 'stonehenge', 'giza', 'moai', 'bermuda', 'mummy', 'blackhole', 'mirror', 'bigfoot', 'crop', 'mermaid'];
const CAPTIONS: Record<string, string> = {
  nessie: 'LOCH NESS', roswell: 'ROSWELL, 1947', stonehenge: 'SALISBURY', giza: 'GIZA', moai: 'RAPA NUI',
  bermuda: '25°N 71°W', mummy: 'TOMB', blackhole: 'SGR A*', mirror: 'THE MIRROR', bigfoot: 'BLUFF CREEK',
  crop: 'WILTSHIRE', mermaid: 'UNVERIFIED',
};

const CREAM = '#e9e4d6';

const tex = (c: HTMLCanvasElement, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

/* ---------- value noise (3D, for seamless sphere maps) ---------- */
const hash3 = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sm = (t: number) => t * t * (3 - 2 * t);
const vnoise3 = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
};
const fbm3 = (x: number, y: number, z: number, oct: number) => {
  let a = 0.5, s = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise3(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
};

/* ---------- the moon: height field -> normal map + albedo ---------- */
function moonMaps() {
  const W = 1024, H = 512;
  const height = new Float32Array(W * H);
  const maria = new Float32Array(W * H);
  // base relief + large dark "seas"
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2;
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      const i = y * W + x;
      height[i] = fbm3(px * 6 + 11, py * 6 + 3, pz * 6 + 7, 5) * 0.35;
      maria[i] = fbm3(px * 1.6 + 40, py * 1.6, pz * 1.6 - 9, 3);
    }
  }
  // craters: bowl + raised rim, many small, few large
  const r = rng(7);
  for (let k = 0; k < 520; k++) {
    const cu = r(), cv = Math.acos(2 * r() - 1) / Math.PI; // uniform on sphere
    const rad = 0.004 + Math.pow(r(), 3.2) * 0.06; // in v units
    const depth = 0.6 + r() * 0.5;
    const cy = cv * H, cx = cu * W;
    const latScale = Math.max(0.15, Math.sin(cv * Math.PI));
    const ry = rad * H * 1.35, rx = ry / latScale;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(H, Math.ceil(cy + ry)); y++) {
      for (let xx = Math.floor(cx - rx); xx < Math.ceil(cx + rx); xx++) {
        const x = ((xx % W) + W) % W;
        const d = Math.hypot((xx - cx) / rx, (y - cy) / ry);
        if (d > 1) continue;
        const bowl = d < 0.75 ? -(1 - (d / 0.75) ** 2) : 0;
        const rim = Math.exp(-(((d - 0.8) / 0.12) ** 2)) * 0.45;
        height[y * W + x] += (bowl + rim) * depth * rad * 9;
      }
    }
  }
  // normals (Sobel-ish central differences, wrapping in x)
  const [nc, nx] = canvas(W, H);
  const nimg = nx.createImageData(W, H);
  const [ac, ax] = canvas(W, H);
  const aimg = ax.createImageData(W, H);
  const k = 5.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const hl = height[y * W + ((x - 1 + W) % W)], hr = height[y * W + ((x + 1) % W)];
      const hu = height[Math.max(0, y - 1) * W + x], hd = height[Math.min(H - 1, y + 1) * W + x];
      let dx = (hr - hl) * k, dy = (hd - hu) * k;
      const len = Math.hypot(dx, dy, 1);
      const o = i * 4;
      nimg.data[o] = ((-dx / len) * 0.5 + 0.5) * 255;
      nimg.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      nimg.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      nimg.data[o + 3] = 255;
      // albedo: cream with soft darker maria and bright crater ejecta
      const m = Math.min(1, Math.max(0, (maria[i] - 0.48) * 4));
      const v = 1 - m * 0.22 + height[i] * 0.25;
      aimg.data[o] = Math.min(255, 246 * v);
      aimg.data[o + 1] = Math.min(255, 240 * v);
      aimg.data[o + 2] = Math.min(255, 226 * v);
      aimg.data[o + 3] = 255;
    }
  }
  nx.putImageData(nimg, 0, 0);
  ax.putImageData(aimg, 0, 0);
  const normal = tex(nc, false);
  const albedo = tex(ac);
  normal.wrapS = albedo.wrapS = THREE.RepeatWrapping;
  return { normal, albedo };
}

/* ---------- tileable fog noise ---------- */
function fogTexture() {
  const S = 256;
  const [c, x] = canvas(S, S);
  const img = x.createImageData(S, S);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      // map the square onto a torus in 4D-ish by using two circles -> seamless
      const a = (i / S) * Math.PI * 2, b = (j / S) * Math.PI * 2;
      const v = fbm3(Math.cos(a) * 1.6 + Math.sin(b) * 0.3, Math.sin(a) * 1.6, Math.cos(b) * 1.6 + Math.sin(b) * 1.6, 5);
      const o = (j * S + i) * 4;
      const g = Math.max(0, Math.min(255, (v - 0.25) * 2 * 255));
      img.data[o] = img.data[o + 1] = img.data[o + 2] = g;
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = tex(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- archive paper ---------- */
const grain = (x: CanvasRenderingContext2D, w: number, h: number, seed: number, amt = 18) => {
  const r = rng(seed);
  const img = x.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) continue;
    const n = (r() - 0.5) * amt;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  x.putImageData(img, 0, 0);
};
const placeholderLines = (x: CanvasRenderingContext2D, x0: number, y0: number, w: number, rows: number, gap: number, seed: number, color = 'rgba(60,58,54,.55)') => {
  const r = rng(seed);
  x.fillStyle = color;
  for (let i = 0; i < rows; i++) {
    const lw = w * (i % 5 === 4 ? 0.45 + r() * 0.2 : 0.8 + r() * 0.2);
    x.fillRect(x0, y0 + i * gap, lw, Math.max(3, gap * 0.28));
  }
};

function folderFront(no: number, seed: number) {
  const [c, x] = canvas(640, 500);
  // tab
  x.fillStyle = '#9d978a';
  x.beginPath();
  x.roundRect(30, 0, 220, 60, 10);
  x.fill();
  x.fillStyle = '#a9a394';
  x.fillRect(0, 36, 640, 464);
  x.strokeStyle = 'rgba(40,38,34,.35)';
  x.lineWidth = 3;
  x.strokeRect(14, 50, 612, 436);
  x.fillStyle = '#2c2a26';
  x.font = '600 26px "IBM Plex Mono"';
  x.fillText(`FILE ${String(no).padStart(3, '0')}`, 52, 34);
  x.font = '600 30px "IBM Plex Mono"';
  x.fillText('CASE FILE', 60, 130);
  x.font = '500 22px "IBM Plex Mono"';
  x.fillStyle = 'rgba(44,42,38,.75)';
  x.fillText('ALBEDO ARCHIVE  /  DO NOT REMOVE', 60, 170);
  placeholderLines(x, 60, 230, 300, 3, 34, seed, 'rgba(44,42,38,.35)');
  // a grey stamp box, rotated
  x.save();
  x.translate(470, 380);
  x.rotate(-0.18);
  x.strokeStyle = 'rgba(40,38,34,.6)';
  x.lineWidth = 5;
  x.strokeRect(-110, -36, 220, 72);
  x.font = '600 30px "IBM Plex Mono"';
  x.fillStyle = 'rgba(40,38,34,.65)';
  x.textAlign = 'center';
  x.fillText(['UNSOLVED', 'SEALED', 'CLASSIFIED', 'REOPENED'][seed % 4], 0, 11);
  x.restore();
  grain(x, 640, 500, seed);
  return tex(c);
}
function folderInside(seed: number) {
  const [c, x] = canvas(640, 500);
  x.fillStyle = '#8f897c';
  x.fillRect(0, 36, 640, 464);
  grain(x, 640, 500, seed + 1);
  return tex(c);
}

function tornEdge(x: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const r = rng(seed);
  x.beginPath();
  x.moveTo(0, 0);
  x.lineTo(w, 0);
  // right edge straight, bottom torn
  x.lineTo(w, h * 0.86);
  for (let i = 1; i <= 40; i++) x.lineTo(w - (w * i) / 40, h * 0.86 + (r() - 0.3) * h * 0.06 + Math.sin(i * 0.9) * h * 0.02);
  x.closePath();
}
function documentTex(seed: number) {
  const W = 512, H = 660;
  const [c, x] = canvas(W, H);
  tornEdge(x, W, H, seed);
  x.fillStyle = '#d8d2c2';
  x.fill();
  x.save();
  x.clip();
  x.fillStyle = 'rgba(40,38,34,.85)';
  x.font = '600 22px "IBM Plex Mono"';
  x.fillText(['REPORT', 'TRANSCRIPT', 'MEMORANDUM', 'FIELD NOTES', 'WITNESS'][seed % 5], 40, 64);
  x.fillStyle = 'rgba(40,38,34,.55)';
  x.fillRect(40, 80, W - 80, 2);
  placeholderLines(x, 40, 112, W - 80, 13, 30, seed);
  // redaction bars (black, not red)
  const r = rng(seed + 9);
  x.fillStyle = '#121212';
  for (let i = 0; i < 3; i++) x.fillRect(40 + r() * 160, 140 + Math.floor(r() * 12) * 30, 90 + r() * 140, 14);
  // coffee ring / fold
  x.strokeStyle = 'rgba(80,70,55,.18)';
  x.lineWidth = 6;
  x.beginPath();
  x.arc(360 + r() * 60, 470 + r() * 40, 58, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = 'rgba(0,0,0,.08)';
  x.fillRect(0, H * 0.45, W, 3);
  x.restore();
  grain(x, W, H, seed, 22);
  return tex(c);
}

function polaroidTex(img: HTMLImageElement, caption: string, seed: number) {
  const W = 512, H = 616;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#e6e1d4';
  x.fillRect(0, 0, W, H);
  const pad = 30, iw = W - pad * 2, ih = iw;
  // cover-fit, B&W, slightly crushed
  const s = Math.max(iw / img.width, ih / img.height);
  const sw = iw / s, sh = ih / s;
  x.save();
  x.filter = 'grayscale(1) contrast(1.15) brightness(.92)';
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, pad, pad, iw, ih);
  x.restore();
  // inner vignette on the photo
  const g = x.createRadialGradient(W / 2, pad + ih / 2, ih * 0.3, W / 2, pad + ih / 2, ih * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.45)');
  x.fillStyle = g;
  x.fillRect(pad, pad, iw, ih);
  x.fillStyle = 'rgba(40,38,34,.8)';
  x.font = '500 24px "IBM Plex Mono"';
  x.fillText(caption, pad + 6, pad + ih + 52);
  grain(x, W, H, seed, 14);
  return tex(c);
}

export type Assets = Awaited<ReturnType<typeof buildAssets>>;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

async function buildAssets() {
  const fonts = [
    new FontFace('Cormorant Garamond', `url(${staticFile('fonts/cormorant-garamond-latin-500-normal.woff2')})`, { weight: '500' }),
    new FontFace('IBM Plex Mono', `url(${staticFile('fonts/ibm-plex-mono-latin-600-normal.woff2')})`, { weight: '600' }),
  ];
  await Promise.all(fonts.map((f) => f.load().then((ff) => document.fonts.add(ff))));
  // canvas text uses weight 500 for Plex too: register the same file for 500
  const plex500 = new FontFace('IBM Plex Mono', `url(${staticFile('fonts/ibm-plex-mono-latin-600-normal.woff2')})`, { weight: '500' });
  document.fonts.add(await plex500.load());

  const imgs = await Promise.all(IMAGES.map((n) => loadImage(staticFile(`images/${n}.webp`))));
  const polaroids = imgs.map((im, i) => polaroidTex(im, CAPTIONS[IMAGES[i]], 100 + i));
  const folders = Array.from({ length: 6 }, (_, i) => folderFront(i * 7 + 3, 200 + i));
  const folderIn = folderInside(300);
  const docs = Array.from({ length: 6 }, (_, i) => documentTex(400 + i));
  const moon = moonMaps();
  const fog = fogTexture();
  return { polaroids, folders, folderIn, docs, moon, fog };
}

let cache: Promise<Assets> | null = null;
export function useAssets() {
  const [assets, set] = useState<Assets | null>(null);
  const [handle] = useState(() => delayRender('Building textures'));
  useEffect(() => {
    cache ??= buildAssets();
    cache.then((a) => {
      set(a);
      continueRender(handle);
    });
  }, [handle]);
  return assets;
}

export { CREAM };
