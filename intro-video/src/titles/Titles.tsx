import { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, staticFile, useCurrentFrame } from 'remotion';
import { BlurDefs, Collage, HALFTONE, View, img, motionBlur } from './Collage';
import { C, H, HIT, TOTAL, W } from './data';
import { FlashLabel, Finish, Label, Lockup, Lyric, Mark, Presents, Whisper, eyeCenter, lockupMark } from './parts';
import { MoonGL, MoonU } from './MoonGL';
import { Rooms, ROOMS_END } from './Rooms';
import { clamp, easeIn3, easeInOut, easeOut3, easeOutBack, easeOutExpo, lerp, noise1, prog, rng, smooth } from '../util';

/* ---------------- fonts ---------------- */
function useFonts() {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const faces = [
      new FontFace('Cormorant Garamond', `url(${staticFile('fonts/cormorant-garamond-latin-500-normal.woff2')})`, { weight: '500', style: 'normal' }),
      new FontFace('Cormorant Garamond', `url(${staticFile('fonts/cormorant-garamond-latin-500-italic.woff2')})`, { weight: '500', style: 'italic' }),
      new FontFace('Cormorant Garamond', `url(${staticFile('fonts/cormorant-garamond-latin-600-normal.woff2')})`, { weight: '600', style: 'normal' }),
      new FontFace('IBM Plex Mono', `url(${staticFile('fonts/ibm-plex-mono-latin-500-normal.woff2')})`, { weight: '500' }),
      new FontFace('IBM Plex Mono', `url(${staticFile('fonts/ibm-plex-mono-latin-600-normal.woff2')})`, { weight: '600' }),
    ];
    Promise.all(faces.map((ff) => ff.load().then((l) => document.fonts.add(l)))).then(() => continueRender(handle));
  }, [handle]);
}

/* ---------------- layout ---------------- */
const CARD = { w: 1100, h: 700, y: 170, right: 700, left: 120 };
const COL_L = 130;
const COL_R = 1300;
const PORTRAIT_OUT = 122; // leaves just before the black hole lands on "files"
const RED_PT = { x: 0.566 * 1102 - 1, y: 0.415 * 700 }; // the ghost's face, in card px

const MONTAGE: { n: string; v: 'a' | 'b'; at: number; label: string }[] = [
  { n: '12_mummy', v: 'a', at: 394, label: "LEGEND \u00B7 THE MUMMY'S CURSE" },
  { n: '14_illuminati', v: 'a', at: 406, label: 'CONSPIRACY \u00B7 ILLUMINATI' },
  { n: '10_multiverse', v: 'b', at: 412, label: 'THEORY \u00B7 MULTIVERSE' },
  { n: '02_ship', v: 'a', at: 418, label: 'LEGEND \u00B7 BERMUDA TRIANGLE' },
  { n: '03_nessie', v: 'a', at: 424, label: 'LEGEND \u00B7 LOCH NESS' },
  { n: '04_moai', v: 'a', at: 430, label: 'LEGEND \u00B7 RAPA NUI' },
  { n: '05_ufo', v: 'a', at: 436, label: 'LEGEND \u00B7 ROSWELL' },
  { n: '06_pyramid', v: 'b', at: 442, label: 'LEGEND \u00B7 GIZA' },
  { n: '16_shadow', v: 'a', at: 448, label: 'PARANORMAL \u00B7 SHADOW FIGURES' },
];
const PUPIL = { x: 0.565 * 1920, y: 0.498 * 1220 - 70 };

/* ---------------- A + B backdrop: the paper plate ---------------- */
function Paper({ f }: { f: number }) {
  const inP = easeOut3(prog(f, 0, 40));
  const blur = lerp(14, 0, easeOut3(prog(f, 0, 50)));
  const dim = smooth(prog(f, 88, 106)); // "dim the light"
  const bright = lerp(0.8, 0.4, dim) - 0.05 * prog(f, 130, 394);
  const push = 1.03 + 0.07 * prog(f, 0, 394);
  const curtain = easeOutExpo(prog(f, 44, 76)); // "close the curtains"
  return (
    <AbsoluteFill style={{ backgroundColor: C.deep }}>
      <Img src={img('09_paper', 'a')} style={{ position: 'absolute', left: 0, top: -70, width: W, height: 1220, opacity: inP, filter: `blur(${blur}px) brightness(${bright})`, transform: `scale(${push}) translate(${-14 * prog(f, 0, 394)}px, ${6 * prog(f, 0, 394)}px)`, transformOrigin: '45% 45%' }} />
      {/* the lamp pool that dims */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 55% 60% at 42% 46%, rgba(233,228,214,.22), transparent 70%)', mixBlendMode: 'screen', opacity: inP * (1 - dim) }} />
      {/* shade behind the first lyric */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 34% 22% at 22% 62%, rgba(8,12,13,.5), transparent 100%)', opacity: inP * (1 - dim) }} />
      {/* curtains */}
      <AbsoluteFill style={{ background: `linear-gradient(90deg, rgba(8,12,13,.92) 0%, rgba(8,12,13,.35) ${lerp(0, 22, curtain)}%, rgba(8,12,13,0) ${lerp(0, 40, curtain)}%, rgba(8,12,13,0) ${lerp(100, 74, curtain)}%, rgba(8,12,13,.92) 100%)`, opacity: curtain }} />
    </AbsoluteFill>
  );
}

function Card({ x, children, style }: { x: number; children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ position: 'absolute', left: x, top: CARD.y, width: CARD.w, height: CARD.h, ...style }}>{children}</div>;
}

function SectionB({ f }: { f: number }) {
  const out: React.ReactNode[] = [];
  /* MR ALBEDO: the host's portrait assembles on the beats, then whips off before the black hole */
  if (f >= 11 && f < PORTRAIT_OUT + 8) {
    const ex = easeIn3(prog(f, PORTRAIT_OUT, PORTRAIT_OUT + 7));
    const ex1 = easeIn3(prog(f - 1, PORTRAIT_OUT, PORTRAIT_OUT + 7));
    const drift = lerp(1.07, 1, easeOut3(prog(f, 11, PORTRAIT_OUT))); // a slow zoom out
    out.push(
      <Card key="host" x={CARD.right + 1500 * ex} style={{ transform: `scale(${drift})`, filter: motionBlur(1500 * (ex - ex1), 0) || undefined }}>
        <Collage
          f={f}
          w={CARD.w}
          h={CARD.h}
          n={12}
          seed={7}
          views={[{ src: img('00_albedo', 'a') }, { src: img('00_albedo', 'b') }]}
          arrive={[11, 22, 34, 46, 46, 58, 58, 70, 70, 82, 82, 82]}
          jitterFrom={83}
        />
      </Card>,
    );
  }
  /* black hole */
  if (f >= HIT.files && f < HIT.parallel + 8) {
    const ex = easeIn3(prog(f, HIT.parallel, HIT.parallel + 7));
    const ex1 = easeIn3(prog(f - 1, HIT.parallel, HIT.parallel + 7));
    const dx = 1500 * ex;
    const drift = 1 + 0.025 * prog(f, HIT.files, HIT.parallel);
    out.push(
      <Card key="lake" x={CARD.right + dx} style={{ transform: `scale(${drift})`, filter: motionBlur(1500 * (ex - ex1), 0) || undefined }}>
        <Collage
          f={f}
          w={CARD.w}
          h={CARD.h}
          n={12}
          seed={11}
          views={[{ src: img('13_blackhole', 'a') }, { src: img('13_blackhole', 'b') }]}
          arrive={[130, 141, 141, 154, 154, 154, 166, 166, 166, 178, 178, 178]}
          jitterFrom={179}
        />
      </Card>,
    );
  }
  /* parallel worlds: flips in, then flips to its mirror on "sees" */
  if (f >= HIT.parallel && f < HIT.ghost + 8) {
    const inP = easeOutExpo(prog(f, HIT.parallel, HIT.parallel + 12));
    const flip = 180 * easeInOut(prog(f, HIT.sees, HIT.sees + 10));
    const back = flip > 90;
    const ex = easeIn3(prog(f, HIT.ghost, HIT.ghost + 6));
    const ex1 = easeIn3(prog(f - 1, HIT.ghost, HIT.ghost + 6));
    const ang = lerp(-92, 0, inP) + (back ? flip - 180 : flip);
    const views: [View, View] = back ? [{ src: img('11_parallel', 'b'), mirror: true }, { src: img('11_parallel', 'a'), mirror: true }] : [{ src: img('11_parallel', 'a') }, { src: img('11_parallel', 'b') }];
    const sleep = smooth(prog(f, 245, 262)) * (1 - smooth(prog(f, HIT.sees, HIT.sees + 6)));
    out.push(
      <div key="par" style={{ position: 'absolute', inset: 0, perspective: 1800, transform: `translateX(${-1500 * ex}px)`, filter: motionBlur(-1500 * (ex - ex1), 0) || undefined }}>
        <Card x={CARD.left} style={{ transform: `rotateY(${ang}deg) scale(${1 + 0.02 * prog(f, HIT.parallel, HIT.ghost)})`, transformStyle: 'flat' }}>
          <Collage f={f} w={CARD.w} h={CARD.h} n={10} seed={back ? 23 : 21} views={views} jitterFrom={HIT.parallel + 12} />
          {/* "one side sleeping" */}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(6,9,10,.7), rgba(6,9,10,.5) 45%, transparent 55%)', opacity: sleep }} />
        </Card>
      </div>,
    );
  }
  /* ghost: fragments converge on the hit, then a slow push to the red point */
  if (f >= HIT.ghost && f < HIT.montage) {
    const push = 1 + 0.08 * easeInOut(prog(f, HIT.ghostLand, HIT.montage));
    const red = f >= HIT.red && f < HIT.red + 6;
    const glow = red ? [0.7, 1, 1, 0.95, 0.7, 0.35][f - HIT.red] : 0;
    out.push(
      <Card key="ghost" x={CARD.right} style={{ transform: `scale(${push})`, transformOrigin: `${RED_PT.x}px ${RED_PT.y}px` }}>
        <Collage f={f} w={CARD.w} h={CARD.h} n={13} seed={31} views={[{ src: img('15_ghost', 'a') }, { src: img('15_ghost', 'b') }]} converge={{ from: HIT.ghost, land: HIT.ghostLand }} jitterFrom={HIT.ghostLand + 1} />
        {red && (
          <>
            <div style={{ position: 'absolute', left: RED_PT.x - 26, top: RED_PT.y - 26, width: 52, height: 52, borderRadius: '50%', background: `radial-gradient(circle, rgba(208,18,47,${0.4 * glow}) 0%, rgba(110,5,18,${0.18 * glow}) 35%, transparent 70%)` }} />
            <div style={{ position: 'absolute', left: RED_PT.x - 2.5, top: RED_PT.y - 2.5, width: 5, height: 5, borderRadius: '50%', background: C.red1, opacity: glow, boxShadow: `0 0 5px 1px ${C.red2}` }} />
          </>
        )}
      </Card>,
    );
  }
  return <>{out}</>;
}

/* ---------------- C: beat-cut montage + eye ---------------- */
function Montage({ f }: { f: number }) {
  if (f >= HIT.eye) {
    const p = prog(f, HIT.eye, HIT.hole);
    const s = 1.08 * Math.exp(Math.log(16) * easeIn3(p) + 0.12 * p);
    const tx = (W / 2 - PUPIL.x) * easeInOut(p);
    const ty = (H / 2 - PUPIL.y) * easeInOut(p);
    return (
      <AbsoluteFill style={{ backgroundColor: C.deep, overflow: 'hidden' }}>
        <Img src={img('07_eye', 'a')} style={{ position: 'absolute', left: 0, top: -70, width: W, height: 1220, transformOrigin: `${PUPIL.x}px ${PUPIL.y + 70}px`, transform: `translate(${tx}px, ${ty}px) scale(${s})`, filter: `brightness(${lerp(1, 0.75, p)})` }} />
        <div style={HALFTONE} />
        <AbsoluteFill style={{ background: 'linear-gradient(to top, rgba(5,8,9,.8), rgba(5,8,9,0) 34%)', opacity: 1 - prog(f, 490, 506) }} />
      </AbsoluteFill>
    );
  }
  let i = 0;
  while (i + 1 < MONTAGE.length && f >= MONTAGE[i + 1].at) i++;
  const c = MONTAGE[i];
  const t = f - c.at;
  const whip = i % 2 === 1;
  const dir = i % 4 === 1 ? 1 : -1;
  let x = 0, vx = 0, s: number;
  if (whip) {
    const e = (k: number) => easeOutExpo(clamp(k / 4));
    x = dir * 260 * (1 - e(t));
    vx = dir * 260 * (e(t - 1) - e(t)) * 0.5;
    s = 1.1 + 0.006 * t;
  } else {
    s = lerp(1.28, 1.07, easeOutExpo(clamp(t / 5))) + 0.004 * t;
  }
  return (
    <AbsoluteFill style={{ backgroundColor: C.deep, overflow: 'hidden' }}>
      <Img src={img(c.n, c.v)} style={{ position: 'absolute', left: 0, top: -70, width: W, height: 1220, transform: `translateX(${x}px) scale(${s})`, filter: [motionBlur(vx, 0), t === 0 ? 'brightness(1.25)' : ''].join(' ') || undefined }} />
      <div style={HALFTONE} />
      <AbsoluteFill style={{ background: 'linear-gradient(to top, rgba(5,8,9,.78), rgba(5,8,9,0) 38%), linear-gradient(to bottom, rgba(5,8,9,.55), rgba(5,8,9,0) 22%)' }} />
      <FlashLabel text={c.label} />
    </AbsoluteFill>
  );
}

/* ---------------- E: sunlight sweeps the moon into the crescent; the eye opens in the dark side ---------------- */
const MARK_R = 260;
const DEG = Math.PI / 180;
const pushE = (f: number) => lerp(1.05, 1, easeOut3(prog(f, 592, 614))) * (1 + 0.05 * easeInOut(prog(f, 604, HIT.title)));
function SectionE({ f }: { f: number }) {
  const moon: MoonU = {
    cx: W / 2,
    cy: H / 2,
    R: MARK_R,
    // the sun swings round from behind the moon: a hairline of light grows into the logo's crescent
    theta: lerp(170, 128, easeInOut(prog(f, 596, 630))) * DEG,
    expo: smooth(prog(f, 592, 602)),
    spin: 0.004 * (f - 590),
    relief: 1,
    sheen: 0.6 * (1 - prog(f, 628, 650)),
  };
  const flat = smooth(prog(f, 634, 652)); // the moon settles into the clean logo crescent
  const moonOp = 1 - smooth(prog(f, 646, 656));
  const glare = Math.min(smooth(prog(f, 596, 610)), 1 - 0.75 * smooth(prog(f, 612, 640))) * (1 - prog(f, 646, 658));
  const line = prog(f, 603, 609);
  const open = f < HIT.open ? 0.035 : Math.max(0.035, easeOutBack(prog(f, HIT.open, HIT.open + 12), 2.4));
  const bloom = f < HIT.open ? 0 : clamp((f - HIT.open) / 4) * Math.exp(-Math.max(0, f - HIT.open - 4) / 13);
  const ec = eyeCenter(MARK_R);
  return (
    <AbsoluteFill style={{ transform: `scale(${pushE(f)})` }}>
      {/* the sun, just off frame to the left */}
      <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: glare, background: 'radial-gradient(circle 900px at -140px 430px, rgba(255,248,232,.55), rgba(233,228,214,.16) 35%, transparent 70%)' }} />
      <div style={{ position: 'absolute', left: -200, top: 426, width: 1500, height: 6, opacity: glare * 0.5, mixBlendMode: 'screen', background: 'linear-gradient(90deg, rgba(255,248,232,.9), rgba(255,248,232,.25) 45%, transparent)', filter: 'blur(3px)' }} />
      <MoonGL u={moon} opacity={moonOp} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 420px at ${ec.x}px ${ec.y}px, rgba(208,18,47,${0.5 * bloom}), rgba(110,5,18,${0.22 * bloom}) 40%, transparent 75%)` }} />
      <Mark r={MARK_R} eyeX={open} eyeOpacity={f < HIT.open ? line : 1} crescent={flat} />
    </AbsoluteFill>
  );
}

/* ---------------- F: the logo forms on full black ---------------- */
function SectionF({ f }: { f: number }) {
  const push = 1 + 0.045 * easeInOut(prog(f, HIT.title, TOTAL));
  const lm = lockupMark();
  const mv = easeOutExpo(prog(f, HIT.title, 690));
  const handoff = f >= 690;
  const r0 = MARK_R * pushE(HIT.title);
  const r = lerp(r0, lm.r, mv);
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      <AbsoluteFill style={{ transform: `scale(${push})` }}>
        {!handoff && <Mark r={r} eyeX={1} style={{ transform: `translate(${lerp(0, lm.x - W / 2, mv)}px, ${lerp(0, lm.y - H / 2, mv)}px)` }} />}
        <Presents f={f} at={HIT.title + 6} y={lm.y - lm.r - 66} />
        <Lockup f={f} t0={HIT.title + 10} blink={HIT.blink} showMark={handoff} />
        <Whisper f={f} y={760} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

/* ---------------- lyrics placement per section ---------------- */
function Lyrics({ f }: { f: number }) {
  return (
    <>
      <Lyric f={f} i={0} pos={{ left: COL_L, bottom: 430, width: 520 }} />
      <Lyric f={f} i={1} pos={{ left: COL_L, bottom: 210, width: 520 }} />
      <Lyric f={f} i={2} pos={{ left: COL_R, bottom: 210, width: 500 }} />
      <Lyric f={f} i={3} pos={{ left: COL_L, bottom: 210, width: 520, endAt: HIT.montage }} />
      <Lyric f={f} i={4} pos={{ left: 120, bottom: 110, width: 1200, steady: true, endAt: 505 }} />
    </>
  );
}

/* ---------------- the composition ---------------- */
export function Titles({ offset = 0 }: { offset?: number }) {
  useFonts();
  const f = useCurrentFrame() + offset;
  // the camera is never static: a slow handheld drift over everything before the lockup
  const calm = 1 - smooth(prog(f, 626, 654));
  const sway = f < HIT.title ? `translate(${5 * calm * noise1(f * 0.031)}px, ${4 * calm * noise1(f * 0.027 + 7)}px) rotate(${0.12 * calm * noise1(f * 0.02 + 3)}deg) scale(${1 + 0.012 * calm})` : undefined;
  const black = prog(f, HIT.fade, TOTAL - 1);
  return (
    <AbsoluteFill style={{ backgroundColor: C.void, overflow: 'hidden' }}>
      <Audio src={staticFile('audio/intro.mp3')} trimBefore={offset || undefined} volume={(fr) => (offset ? clamp(fr / 6) : 1)} />
      <BlurDefs />
      <AbsoluteFill style={{ transform: sway }}>
        {f < HIT.montage && (
          <>
            <Paper f={f} />
            <SectionB f={f} />
            <Label f={f} at={24} until={PORTRAIT_OUT - 4} text={"HOST \u00B7 MR ALBEDO"} x={COL_L} y={CARD.y + 6} />
            <Label f={f} at={HIT.files} until={HIT.parallel - 4} text={"THEORY \u00B7 BLACK HOLES"} x={COL_L} y={CARD.y + 6} />
            <Label f={f} at={HIT.parallel + 6} until={HIT.ghost - 4} text={"THEORY \u00B7 PARALLEL WORLDS"} x={COL_R} y={CARD.y + 6} />
            <Label f={f} at={HIT.ghostLand + 2} until={HIT.montage - 2} text={"PARANORMAL \u00B7 GHOSTS"} x={COL_L} y={CARD.y + 6} />
          </>
        )}
        {f >= HIT.montage && f < HIT.hole && <Montage f={f} />}
        {f >= HIT.hole && f < HIT.title && (
          <>
            {/* the moon rises behind the last word, "FREE" */}
            {f >= 590 && <SectionE f={f} />}
            {f < ROOMS_END && <Rooms f={f} />}
          </>
        )}
        {f < HIT.title && <Lyrics f={f} />}
      </AbsoluteFill>
      {f >= HIT.title && <SectionF f={f} />}
      <Finish f={f} />
      <AbsoluteFill style={{ backgroundColor: '#000', opacity: black }} />
    </AbsoluteFill>
  );
}
