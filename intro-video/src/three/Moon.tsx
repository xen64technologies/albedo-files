import { useMemo } from 'react';
import { getInputProps } from 'remotion';
import * as THREE from 'three';
import type { Assets } from '../assets';
import { END } from '../plan';
import { EYE_PX, eyeMaterial, glowMaterial } from './fx';

/* Light direction (towards the light): 128 degrees from the view axis, to the left,
 * so the lit crescent is exactly as wide as the logo's (0.39 r at the middle). */
export const MOON_LIGHT_DIR = new THREE.Vector3(-Math.sin(THREE.MathUtils.degToRad(128)), 0.0, Math.cos(THREE.MathUtils.degToRad(128))).normalize();

const DBG = getInputProps() as Record<string, boolean>;
const sphere = new THREE.SphereGeometry(1, 256, 128);

/** Rim: a fresnel shell that only glows where the sphere is lit (never outlines the dark side). */
function rimMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uL: { value: MOON_LIGHT_DIR.clone() }, uI: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vWN;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vWN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uL; uniform float uI; varying vec3 vN; varying vec3 vV; varying vec3 vWN;
      void main(){
        float fr = pow(clamp(1.0 - dot(vN, vV), 1e-4, 1.0), 3.5);
        float lit = smoothstep(-0.05, 0.35, dot(vWN, uL));
        gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * fr * lit * uI, 1.0);
      }`,
  });
}

export function Moon({
  assets,
  radius,
  position = [0, 0, 0],
  eyeOpen = 0,
  eyeBlink = 1,
  eyeGlow = 0,
  rim = 0.6,
  opacity = 1,
  lightDir = MOON_LIGHT_DIR,
  relief = 1.4,
}: {
  assets: Assets;
  radius: number;
  position?: [number, number, number];
  eyeOpen?: number;
  eyeBlink?: number;
  eyeGlow?: number;
  rim?: number;
  opacity?: number;
  lightDir?: THREE.Vector3;
  relief?: number;
}) {
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: assets.moon.albedo,
        normalMap: assets.moon.normal,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughness: 1,
        metalness: 0,
        transparent: true,
        // the unlit side must be exactly the background colour, so the dark disc is invisible
        emissive: new THREE.Color('#07090c'),
      }),
    [assets],
  );
  mat.opacity = opacity;
  mat.normalScale.set(relief, relief);
  const rimMat = useMemo(rimMaterial, []);
  rimMat.uniforms.uI.value = rim * opacity;
  rimMat.uniforms.uL.value.copy(lightDir);
  const eyeMat = useMemo(eyeMaterial, []);
  eyeMat.uniforms.uGain.value = 1.1 + eyeGlow * 0.5;
  eyeMat.uniforms.uOpacity.value = opacity;
  const glowMat = useMemo(glowMaterial, []);
  glowMat.uniforms.uI.value = eyeGlow * 0.3 * opacity;

  // The eye sits a hair in front of the sphere. Its x and size are corrected so that,
  // at the final camera distance, it projects exactly where the flat logo draws it.
  const k = (END.D - 0.97) / END.D;
  const ex = (54 / 168) * k;
  const ew = (EYE_PX.w / 168) * k;
  const eh = (EYE_PX.h / 168) * k;

  return (
    <group position={position} scale={radius}>
      {/* rotate so the relief isn't the same old face; uv seam is behind */}
      <mesh geometry={sphere} material={mat} rotation={[0.25, -1.9, 0.1]} renderOrder={1} />
      {!DBG.norim && <mesh geometry={sphere} material={rimMat} scale={1.004} renderOrder={2} />}
      {eyeOpen > 0.001 && (
        <group position={[ex, 0, 0.97]}>
          {!DBG.noglow && <mesh material={glowMat} scale={[ew * 4 * Math.max(eyeOpen, 0.2), eh * 1.5, 1]} renderOrder={6}>
            <planeGeometry args={[1, 1]} />
          </mesh>}
          {!DBG.noeye && <mesh material={eyeMat} scale={[ew * eyeOpen, eh * eyeBlink, 1]} renderOrder={7}>
            <planeGeometry args={[1, 1]} />
          </mesh>}
        </group>
      )}
    </group>
  );
}
