import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import path from 'node:path';

const inputProps = JSON.parse(process.argv[3] ?? '{}');
const tag = process.argv[4] ?? '';
const frames = (process.argv[2] ?? '30,84,180,270,405,540,615,675,780').split(',').map(Number);
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts') });
const chromiumOptions = { gl: 'angle' };
const composition = await selectComposition({ serveUrl, id: process.env.COMP ?? 'AlbedoIntro', chromiumOptions, inputProps });
for (const frame of frames) {
  const t0 = Date.now();
  await renderStill({ composition, inputProps, serveUrl, frame, output: `out/${process.env.DIR ?? "stills"}/f${String(frame).padStart(3, '0')}${tag}.jpg`, imageFormat: 'jpeg', jpegQuality: 92, chromiumOptions, onBrowserLog: (l) => { if (l.type === 'error' || l.type === 'warning') console.log('[browser]', l.text.slice(0, 300)); } });
  console.log(`frame ${frame} (${(frame / 30).toFixed(2)} s) ${Date.now() - t0} ms`);
}
