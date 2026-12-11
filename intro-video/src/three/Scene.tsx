import { useFrame, useThree } from '@react-three/fiber';
import { BloomEffect, ChromaticAberrationEffect, DepthOfFieldEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import { getInputProps, useCurrentFrame } from 'remotion';

const DBG = getInputProps() as Record<string, boolean>;
import * as THREE from 'three';
import type { Assets } from '../assets';
import { clampFrame, FX, HERO_FOLDER, HERO_POLAROID, LIMB, MOON1, MOON_START, moonRise, shotAt } from '../plan';
import { HIT, LOGO } from '../timing';
import { clamp, easeOutBack, lerp, noise1, prog } from '../util';
import { Archive } from './Archive';
import { Beam, Dust, FogCard, Streak } from './fx';
import { Moon, MOON_LIGHT_DIR } from './Moon';

/* ---------- whip blur: directional blur along the camera's screen motion ---------- */
class DirBlurEffect extends Effect {
  constructor() {
    super(
      'DirBlur',
      /* glsl */ `
      uniform vec2 uDir;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (dot(uDir, uDir) < 1e-7) { outputColor = inputColor; return; }
        vec4 acc = vec4(0.0); float ws = 0.0;
        for (int i = 0; i < 40; i++) {
          float t = float(i) / 39.0 - 0.5;
          float w = 1.0 - abs(t) * 1.1;
          acc += texture2D(inputBuffer, uv + uDir * t) * w; ws += w;
        }
        outputColor = acc / ws;
      }`,
      { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['uDir', new THREE.Uniform(new THREE.Vector2())]]) },
    );
  }
}

/* act 1: light from almost behind, so only a sliver of the limb catches it */
const ACT1_LIGHT = new THREE.Vector3(-Math.sin(THREE.MathUtils.degToRad(162)), 0.05, Math.cos(THREE.MathUtils.degToRad(162))).normalize();

/* ---------- light envelopes ---------- */
const act1Light = (f: number) => {
  if (f < 79) return 0;
  if (f <= HIT.flare) return lerp(0, 3.2, (f - 79) / 3);
  if (f < 98) return lerp(3.2, 1.3, (f - HIT.flare) / 16);
  return lerp(1.3, 0, prog(f, 98, 126));
};
const act1Hairline = (f: number) => {
  const draw = prog(f, 4, 76);
  let i = 2.4 * Math.min(1, draw * 4);
  if (f >= HIT.flare - 2) i = f <= HIT.flare ? lerp(2.4, 16, (f - HIT.flare + 2) / 2) : lerp(16, 0, prog(f, HIT.flare, 124) ** 0.6);
  return { draw, i };
};

function Composer({ f }: { f: number }) {
  const { gl, scene, camera } = useThree();
  const fx = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    const dof = new DepthOfFieldEffect(camera, { focusDistance: 5, focusRange: 2, bokehScale: 4, resolutionScale: 0.75 });
    const bloom = new BloomEffect({ mipmapBlur: true, intensity: 1.2, luminanceThreshold: 1.05, luminanceSmoothing: 0.35, radius: 0.78 });
    const dir = new DirBlurEffect();
    const ca = new ChromaticAberrationEffect({ offset: new THREE.Vector2(), radialModulation: true, modulationOffset: 0.15 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vig = new VignetteEffect({ offset: 0.12, darkness: 0.5 });
    composer.addPass(new RenderPass(scene, camera));
    if (!DBG.nodof) composer.addPass(new EffectPass(camera, dof));
    if (!DBG.nobloom) composer.addPass(new EffectPass(camera, bloom));
    if (!DBG.nodir) composer.addPass(new EffectPass(camera, dir));
    if (!DBG.noca) composer.addPass(new EffectPass(camera, ca));
    composer.addPass(new EffectPass(camera, tone, vig));
    composer.setSize(1920, 1080);
    return { composer, dof, bloom, dir, ca };
  }, [gl, scene, camera]);
  useEffect(() => () => fx.composer.dispose(), [fx]);

  const fr = useRef(f);
  fr.current = f;
  useFrame(() => {
    const f = fr.current;
    const shot = shotAt(f);
    const m = FX[clampFrame(f)];
    fx.dof.cocMaterial.adoptCameraSettings(camera);
    fx.dof.cocMaterial.focusDistance = m.focusDist;
    fx.dof.cocMaterial.focusRange = shot.focusRange;
    fx.dof.bokehScale = shot.bokeh;
    const blur = m.blur.length() > 0.003 ? m.blur : new THREE.Vector2();
    (fx.dir.uniforms.get('uDir')!.value as THREE.Vector2).copy(blur);
    const ca = Math.min(0.006, blur.length() * 0.05 + Math.max(0, m.speed - 0.4) * 0.0012);
    fx.ca.offset.set(ca, ca * 0.6);
    fx.composer.render();
  }, 1);
  return null;
}

function CameraRig({ f }: { f: number }) {
  const { camera } = useThree();
  const fr = useRef(f);
  fr.current = f;
  useFrame(() => {
    const s = shotAt(fr.current);
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = s.fov;
    cam.near = s.seg === 1 ? 1 : 0.05;
    cam.far = s.seg === 1 ? 400 : 160;
    cam.position.copy(s.pos);
    cam.up.set(Math.sin(s.roll), Math.cos(s.roll), 0);
    cam.lookAt(s.target);
    if (s.viewOffsetX > 0.25) cam.setViewOffset(1920, 1080, s.viewOffsetX, 0, 1920, 1080);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }, 0);
  return null;
}

export function Scene({ assets }: { assets: Assets }) {
  const f = useCurrentFrame();
  const shot = shotAt(f);
  const fogRef = useRef<THREE.FogExp2>(null);
  const act = f < HIT.archive ? 1 : f < MOON_START ? 2 : 3;

  // hairline: the silhouette of the act-1 moon
  const hairGeo = useMemo(() => {
    const pts = Array.from({ length: 200 }, (_, i) => LIMB.at(Math.PI * 0.84 + (i / 199) * Math.PI * 0.3, 1.0015));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.028, 6, false);
  }, []);
  const hairMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.88), toneMapped: false, transparent: true }), []);
  const camQ = useMemo(() => {
    const c = new THREE.PerspectiveCamera();
    c.position.copy(shot.pos);
    c.up.set(Math.sin(shot.roll), Math.cos(shot.roll), 0);
    c.lookAt(shot.target);
    return c.quaternion.clone();
  }, [shot]);

  /* --- envelopes per act --- */
  let moonLight = 0, keyLight = 0, ambient = 0, beam = 0, dustB = 0.5, fogDensity = 0;
  let eyeOpen = 0, eyeGlow = 0, moonOpacity = 1;
  if (act === 1) {
    moonLight = act1Light(f);
    dustB = 0.35 + moonLight * 0.08;
  } else if (act === 2) {
    const inn = prog(f, HIT.archive, HIT.archive + 5);
    const out = 1 - prog(f, HIT.fall + 2, MOON_START - 2);
    keyLight = 1.5 * inn * out;
    ambient = 0.16 * inn * out;
    beam = 0.045 * inn * out * (1 + 0.25 * noise1(f / 13));
    dustB = 0.55 * inn * (0.4 + 0.6 * out);
    fogDensity = 0.055;
  } else {
    moonLight = 2.1 * prog(f, MOON_START, MOON_START + 40) ** 1.4;
    // tension: the light breathes a little before the eye
    moonLight *= 1 + 0.04 * noise1(f / 7) * prog(f, HIT.shake - 30, HIT.eye);
    dustB = 0.5 * (1 - 0.6 * prog(f, LOGO.crossfade[0], LOGO.crossfade[1]));
    const t = prog(f, HIT.eye, HIT.eye + 12);
    eyeOpen = t <= 0 ? 0 : Math.max(0.03, easeOutBack(t, 2.2));
    eyeGlow = clamp(t * 3) * (1.2 * Math.exp(-Math.max(0, f - HIT.eye) / 14) + 0.45);
    moonOpacity = 1 - prog(f, LOGO.crossfade[0], LOGO.crossfade[1]);
  }
  if (fogRef.current) fogRef.current.density = fogDensity;
  const hair = act1Hairline(f);
  if (act === 1) {
    hairGeo.setDrawRange(0, Math.floor(hair.draw * 600) * 6 * 6);
    hairMat.color.setRGB(1, 0.96, 0.88).multiplyScalar(hair.i);
    hairMat.opacity = clamp(hair.i);
  }
  const streakI = f >= HIT.flare - 1 && act === 1 ? (f < HIT.flare ? 0.3 : Math.exp(-(f - HIT.flare) / 4) * 2.2) : 0;
  const lightPos = (act === 1 ? ACT1_LIGHT : MOON_LIGHT_DIR).clone().multiplyScalar(act === 1 ? 400 : 50);

  return (
    <>
      <color attach="background" args={['#07090c']} />
      <fogExp2 ref={fogRef} attach="fog" args={['#07090c', fogDensity]} />
      <CameraRig f={f} />
      <Composer f={f} />

      <ambientLight intensity={ambient} color="#e9e4d6" />
      <directionalLight position={lightPos} intensity={moonLight} color="#f6f1e4" />
      {act === 2 && (
        <>
          <directionalLight position={[-4, 7, 5]} intensity={keyLight} color="#efe9da" />
          <pointLight position={HERO_FOLDER.clone().add(new THREE.Vector3(-0.6, 1.4, 1.7))} intensity={keyLight * 4} distance={7} decay={2} color="#f3ecdc" />
          <pointLight position={HERO_POLAROID.clone().add(new THREE.Vector3(0.7, 1.2, 1.5))} intensity={keyLight * 4} distance={7} decay={2} color="#f3ecdc" />
        </>
      )}

      {!DBG.nodust && act !== 1 && <Dust cam={shot.pos} time={f} box={9} size={0.012} bright={dustB} fov={shot.fov} />}
      {/* act 1 is a telephoto shot: put a deep field of motes in front of the lens instead */}
      {!DBG.nodust && act === 1 && <Dust cam={shot.target.clone().sub(shot.pos).setLength(22).add(shot.pos)} time={f * 3} box={34} size={0.03} bright={0.55 + moonLight * 0.12} fov={shot.fov} count={2600} />}

      {/* ACT 1: the limb of a huge moon */}
      {act === 1 && (
        <>
          <Moon assets={assets} radius={MOON1.R} rim={moonLight * 0.3} lightDir={ACT1_LIGHT} relief={0.35} />
          <mesh geometry={hairGeo} material={hairMat} renderOrder={8} />
          {streakI > 0.01 && <Streak position={LIMB.at(Math.PI + 0.02, 1.002)} quaternion={camQ} scale={15} intensity={streakI} />}
        </>
      )}

      {/* ACT 2: the archive */}
      {act === 2 && (
        <>
          {!DBG.noarchive && <Archive assets={assets} f={f} />}
          {Array.from({ length: 9 }, (_, k) => {
            const z = 1 - k * 11;
            const x = (k % 2 ? 1 : -1) * (1.3 + (k % 3) * 0.6);
            return DBG.nobeam ? null : <Beam key={k} position={[x, 5.6, z]} rotation={[0.12 * Math.sin(f / 90 + k), 0, (k % 2 ? -1 : 1) * 0.16 + 0.05 * Math.sin(f / 70 + k * 2)]} intensity={beam} />;
          })}
          {!DBG.nofog && Array.from({ length: 14 }, (_, k) => (
            <FogCard key={k} tex={assets.fog} position={[(k % 2 ? 1 : -1) * 1.2, -1.1 + (k % 3) * 0.6, 2 - k * 7]} size={[13, 5]} opacity={0.16 * (keyLight / 1.5)} offset={[f * 0.0009 + k * 0.17, k * 0.31]} />
          ))}
        </>
      )}

      {/* ACT 3 + 4: the moon, the eye */}
      {act === 3 && (
        <>
          <Moon assets={assets} radius={1} position={[0, moonRise(f), 0]} rim={0.55} eyeOpen={eyeOpen} eyeGlow={eyeGlow} opacity={moonOpacity} />
          <FogCard tex={assets.fog} position={[0, -1.15, 1.6]} size={[9, 3]} opacity={0.5 * (1 - prog(f, HIT.eye - 10, HIT.pull))} offset={[f * 0.0012, 0.2]} />
          <FogCard tex={assets.fog} position={[-0.6, -0.4, -2.6]} size={[11, 5]} opacity={0.18 * (1 - prog(f, HIT.shake, HIT.eye - 10))} offset={[-f * 0.0008, 0.6]} />
          <FogCard tex={assets.fog} position={[0.8, 1.3, 1.1]} size={[8, 2.4]} opacity={0.22 * (1 - prog(f, HIT.eye - 20, HIT.eye))} offset={[f * 0.001 + 0.4, 0.1]} />
        </>
      )}
    </>
  );
}
