import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import { useAssets } from './assets';
import { Scene } from './three/Scene';
import { DURATION, H, HIT, LOGO, W } from './timing';
import { clamp, easeOut3, lerp, noise1, prog } from './util';

/* ---------------- the flat logo (exactly the brand lockup geometry) ---------------- */
const LOCKUP_W = 1240; // px; puts the mark at (519, 540) with r = 156.6, matching the 3D end frame
function Logo({ f }: { f: number }) {
  const show = prog(f, LOGO.crossfade[0], LOGO.crossfade[1]);
  if (show <= 0) return null;
  const letters = 'ALBEDO'.split('');
  const lineP = easeOut3(prog(f, LOGO.typeStart + 18, LOGO.filesSlam + 2));
  const slam = prog(f, LOGO.filesSlam, LOGO.filesSlam + 5);
  const filesScale = slam <= 0 ? 1.35 : lerp(1.35, 1, easeOut3(slam));
  const filesGlow = f >= LOGO.filesSlam ? Math.exp(-(f - LOGO.filesSlam) / 7) : 0;
  const sweepX = lerp(-500, 1700, prog(f, LOGO.sweep[0], LOGO.sweep[1]));
  // one blink at 25.5 s
  const b = prog(f, LOGO.blink, LOGO.blink + 9);
  const blink = b <= 0 || b >= 1 ? 1 : 1 - Math.sin(b * Math.PI) * 0.94;
  // very slow push-in + gentle light flicker
  const push = 1 + 0.045 * prog(f, LOGO.crossfade[1], DURATION);
  const flick = 1 - 0.1 * Math.max(0, noise1(f * 0.8)) * (prog(f, 728, 732) - prog(f, 742, 748) + prog(f, 786, 789) - prog(f, 795, 800));
  const eye = 'M 310 164 C 348 208 348 304 310 348 C 272 304 272 208 310 164 Z';
  const slit = 'M 310 192 C 323 222 323 290 310 320 C 297 290 297 222 310 192 Z';
  return (
    <AbsoluteFill style={{ opacity: show * flick, transform: `scale(${push})`, transformOrigin: '50% 50%' }}>
      <svg width={LOCKUP_W} viewBox="64 64 1330 384" style={{ position: 'absolute', left: (W - LOCKUP_W) / 2, top: (H - (LOCKUP_W * 384) / 1330) / 2, overflow: 'visible' }}>
        <defs>
          <radialGradient id="lit" cx="28%" cy="34%" r="80%">
            <stop offset="0" stopColor="#f6f1e4" />
            <stop offset=".7" stopColor="#e4dcc9" />
            <stop offset="1" stopColor="#c9c0aa" />
          </radialGradient>
          <linearGradient id="iris" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff4a55" />
            <stop offset=".5" stopColor="#d0122f" />
            <stop offset="1" stopColor="#6e0512" />
          </linearGradient>
          <mask id="crescent">
            <rect x="0" y="0" width="512" height="512" fill="black" />
            <circle cx="256" cy="256" r="168" fill="white" />
            <circle cx="314" cy="256" r="160" fill="black" />
          </mask>
          <mask id="slitcut">
            <rect x="0" y="0" width="2000" height="600" fill="white" />
            <path d={slit} fill="black" />
          </mask>
          <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="shapes">
            <rect x="0" y="0" width="2000" height="600" fill="black" />
            <g mask="url(#crescent)">
              <circle cx="256" cy="256" r="168" fill="white" />
            </g>
            <text x="500" y="250" fontFamily="'Cormorant Garamond'" fontWeight={500} fontSize={150} letterSpacing={16} fill="white">ALBEDO</text>
            <text x="508" y="360" fontFamily="'IBM Plex Mono'" fontWeight={600} fontSize={54} letterSpacing={38} fill="white">FILES</text>
          </mask>
          <filter id="redglow" x="-50%" y="-100%" width="200%" height="300%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
        </defs>

        {/* mark */}
        <g mask="url(#crescent)">
          <circle cx="256" cy="256" r="168" fill="url(#lit)" />
        </g>
        <g transform={`translate(310 256) scale(1 ${blink}) translate(-310 -256)`}>
          <path d={eye} fill="url(#iris)" mask="url(#slitcut)" />
        </g>

        {/* ALBEDO types in */}
        <text x="500" y="250" fontFamily="'Cormorant Garamond'" fontWeight={500} fontSize={150} letterSpacing={16} fill="#e9e4d6">
          {letters.map((l, i) => {
            const p = prog(f, LOGO.typeStart + i * 3.4, LOGO.typeStart + i * 3.4 + 4);
            return (
              <tspan key={i} fillOpacity={p}>
                {l}
              </tspan>
            );
          })}
        </text>
        <line x1="506" y1="292" x2={lerp(506, 1300, lineP)} y2="292" stroke="#e9e4d6" strokeOpacity={0.22 * clamp(lineP * 3)} strokeWidth={2} />

        {/* FILES slams in, red */}
        {slam > 0 && (
          <g transform={`translate(640 340) scale(${filesScale}) translate(-640 -340)`} opacity={clamp(slam * 2)}>
            {filesGlow > 0.01 && (
              <text x="508" y="360" fontFamily="'IBM Plex Mono'" fontWeight={600} fontSize={54} letterSpacing={38} fill="#ff2b3c" opacity={filesGlow} filter="url(#redglow)">
                FILES
              </text>
            )}
            <text x="508" y="360" fontFamily="'IBM Plex Mono'" fontWeight={600} fontSize={54} letterSpacing={38} fill="#c8102e">
              FILES
            </text>
          </g>
        )}

        {/* light sweep across the lockup */}
        {f >= LOGO.sweep[0] && f <= LOGO.sweep[1] && (
          <g mask="url(#shapes)" style={{ mixBlendMode: 'screen' }}>
            <rect x={sweepX} y={-100} width={260} height={800} fill="url(#sweep)" transform={`rotate(18 ${sweepX + 130} 256)`} />
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
}

/* ---------------- film grain: new noise every frame ---------------- */
function Grain({ f }: { f: number }) {
  return (
    <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: 0.16, pointerEvents: 'none' }}>
      <svg width={W} height={H}>
        <filter id="g">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={f} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width={W} height={H} filter="url(#g)" />
      </svg>
    </AbsoluteFill>
  );
}

export function Intro() {
  const f = useCurrentFrame();
  const assets = useAssets();
  // the cut into the archive opens from black in 4 frames; the end fades out over 0.8 s
  const black = Math.max(f >= HIT.archive && f < HIT.archive + 4 ? 1 - (f - HIT.archive) / 4 : 0, prog(f, LOGO.fadeOut, DURATION - 1));
  return (
    <AbsoluteFill style={{ backgroundColor: '#07090c' }}>
      <Audio src={staticFile('audio/intro.mp3')} volume={(fr) => 1 - prog(fr, LOGO.fadeOut, DURATION)} />
      {assets && (
        <ThreeCanvas width={W} height={H} dpr={1} flat gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }} camera={{ fov: 35, near: 0.05, far: 400, position: [0, 0, 5] }}>
          <Scene assets={assets} />
        </ThreeCanvas>
      )}
      <Logo f={f} />
      <Grain f={f} />
      <AbsoluteFill style={{ backgroundColor: '#000', opacity: black }} />
    </AbsoluteFill>
  );
}
