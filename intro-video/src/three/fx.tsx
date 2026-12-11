import { useMemo } from 'react';
import * as THREE from 'three';
import { rng } from '../util';

/* ----------------------------------------------------------------------
 * Dust: an endless box of motes that wraps around the camera, so there is
 * always real parallax. Brighter on the side of the key light.
 * -------------------------------------------------------------------- */
export function Dust({ cam, time, box, size, bright, fov, count = 1400 }: { cam: THREE.Vector3; time: number; box: number; size: number; bright: number; fov: number; count?: number }) {
  const geo = useMemo(() => {
    const r = rng(9);
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seed[i * 3] = r();
      seed[i * 3 + 1] = r();
      seed[i * 3 + 2] = r();
      rnd[i] = r();
    }
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }, [count]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uCam: { value: new THREE.Vector3() },
          uTime: { value: 0 },
          uBox: { value: 10 },
          uSize: { value: 1 },
          uPx: { value: 1000 },
          uBright: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute float rnd;
          uniform vec3 uCam; uniform float uTime; uniform float uBox; uniform float uSize; uniform float uPx;
          varying float vA;
          void main() {
            vec3 p = position * uBox;
            p += vec3(sin(uTime * 0.011 + rnd * 20.0) * 0.35, uTime * 0.0035 * (0.4 + rnd), cos(uTime * 0.009 + rnd * 9.0) * 0.35);
            vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
            vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = max(0.05, -mv.z);
            float big = step(0.985, rnd); // a few big out-of-focus motes
            gl_PointSize = clamp(uSize * (0.5 + rnd * 1.1 + big * 5.0) * uPx / d, 1.0, 90.0);
            float key = 0.45 + 0.55 * smoothstep(-uBox * 0.5, uBox * 0.5, -rel.x + rel.y * 0.6);
            vA = smoothstep(0.15, 1.0, d) * (1.0 - smoothstep(uBox * 0.32, uBox * 0.5, length(rel))) * (0.25 + 0.75 * fract(rnd * 7.31)) * key * (1.0 - big * 0.75);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uBright; varying float vA;
          void main() {
            float r = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, r);
            gl_FragColor = vec4(vec3(0.96, 0.94, 0.89) * uBright, a * a * vA);
          }`,
      }),
    [],
  );
  mat.uniforms.uCam.value.copy(cam);
  mat.uniforms.uTime.value = time;
  mat.uniforms.uBox.value = box;
  mat.uniforms.uSize.value = size;
  mat.uniforms.uBright.value = bright;
  mat.uniforms.uPx.value = 540 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}

/* ----------------------------------------------------------------------
 * Fog cards: soft noise planes, additive, drifting.
 * -------------------------------------------------------------------- */
export function FogCard({ tex, position, size, opacity, offset, rotation = [0, 0, 0] }: { tex: THREE.Texture; position: [number, number, number]; size: [number, number]; opacity: number; offset: [number, number]; rotation?: [number, number, number] }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { map: { value: tex }, uOff: { value: new THREE.Vector2() }, uOpacity: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D map; uniform vec2 uOff; uniform float uOpacity; varying vec2 vUv;
          void main(){
            float n = texture2D(map, vUv * vec2(1.6, 0.8) + uOff).r;
            float n2 = texture2D(map, vUv * vec2(0.9, 0.5) - uOff * 0.6 + 0.37).r;
            float edge = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
            float a = n * n2 * edge * uOpacity;
            gl_FragColor = vec4(vec3(0.62, 0.62, 0.64) * a, 1.0);
          }`,
      }),
    [tex],
  );
  mat.uniforms.uOff.value.set(offset[0], offset[1]);
  mat.uniforms.uOpacity.value = opacity;
  return (
    <mesh position={position} rotation={rotation} material={mat} renderOrder={4}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/* ----------------------------------------------------------------------
 * Light beam: an open cone, additive, bright at the source, soft edges.
 * -------------------------------------------------------------------- */
const beamGeo = new THREE.CylinderGeometry(0.12, 2.6, 14, 48, 1, true);
beamGeo.translate(0, -7, 0); // pivot at the source
export function Beam({ position, rotation, intensity }: { position: [number, number, number]; rotation: [number, number, number]; intensity: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uI: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD;
          void main(){
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vD = -mv.z;
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uI; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD;
          void main(){
            float facing = abs(dot(vN, vV));
            float a = pow(max(vUv.y, 1e-4), 1.6) * pow(max(facing, 1e-4), 2.2) * uI;
            a *= exp(-max(vD, 0.0) * 0.085); // distant beams sink into the dark
            gl_FragColor = vec4(vec3(0.95, 0.93, 0.86) * a, 1.0);
          }`,
      }),
    [],
  );
  mat.uniforms.uI.value = intensity;
  return <mesh geometry={beamGeo} material={mat} position={position} rotation={rotation} renderOrder={3} />;
}

/* ----------------------------------------------------------------------
 * Anamorphic streak + core glow: a camera-facing plane.
 * -------------------------------------------------------------------- */
export function Streak({ position, quaternion, scale, intensity }: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number; intensity: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: { uI: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uI; varying vec2 vUv;
          void main(){
            vec2 p = vUv - 0.5;
            float streak = exp(-p.y * p.y * 30000.0) * exp(-p.x * p.x * 26.0);
            vec2 q = p * vec2(6.0 / 2.2, 1.0);
            float halo = exp(-dot(q, q) * 260.0);
            float a = (streak * 1.4 + halo * 0.9) * uI;
            gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * a, 1.0);
          }`,
      }),
    [],
  );
  mat.uniforms.uI.value = intensity;
  return (
    <mesh position={position} quaternion={quaternion} scale={[scale * 6, scale * 2.2, 1]} material={mat} renderOrder={10}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

/* ----------------------------------------------------------------------
 * The eye: the logo's almond with the slit cut out, drawn analytically.
 * Units are the logo's 512-px space (moon radius 168).
 * -------------------------------------------------------------------- */
export const EYE_PX = { w: 64, h: 196 };
export function eyeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false, // a decal on the moon: the sphere's bulge must never cover it
    toneMapped: false,
    uniforms: { uGain: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uGain; uniform float uOpacity; varying vec2 vUv;
      // half-width of a cubic almond between y0..y1 with control offset c: x(t) = 3c t(1-t)
      float halfW(float y, float y0, float y1, float c) {
        float s = clamp((y - y0) / (y1 - y0), 0.0, 1.0);
        // invert y(t) for symmetric controls (y(t) ~ smoothstep-like): a few Newton steps
        float t = s;
        for (int i = 0; i < 4; i++) {
          float yt = 3.0 * (1.0 - t) * (1.0 - t) * t * 0.239 + 3.0 * (1.0 - t) * t * t * 0.761 + t * t * t;
          float dy = 3.0 * (1.0 - t) * (1.0 - t) * 0.239 + 6.0 * (1.0 - t) * t * (0.761 - 0.239) + 3.0 * t * t * (1.0 - 0.761);
          t = clamp(t - (yt - s) / max(dy, 1e-3), 0.0, 1.0);
        }
        return 3.0 * c * t * (1.0 - t);
      }
      void main(){
        float X = (vUv.x - 0.5) * ${EYE_PX.w.toFixed(1)};
        float Y = 256.0 + (0.5 - vUv.y) * ${EYE_PX.h.toFixed(1)};
        float aa = fwidth(X) * 1.2;
        float outer = halfW(Y, 164.0, 348.0, 38.0);
        float inner = halfW(Y, 192.0, 320.0, 13.0);
        float inO = smoothstep(outer + aa, outer - aa, abs(X)) * step(164.0, Y) * step(Y, 348.0);
        float inI = smoothstep(inner + aa, inner - aa, abs(X)) * step(192.0, Y) * step(Y, 320.0);
        float a = inO * (1.0 - inI);
        float s = clamp((Y - 164.0) / 184.0, 0.0, 1.0);
        vec3 c1 = vec3(1.0, 0.29, 0.333), c2 = vec3(0.816, 0.071, 0.184), c3 = vec3(0.431, 0.02, 0.071);
        vec3 col = s < 0.5 ? mix(c1, c2, s * 2.0) : mix(c2, c3, (s - 0.5) * 2.0);
        // sRGB -> linear for the HDR pipeline
        col = pow(max(col, vec3(1e-4)), vec3(2.2));
        gl_FragColor = vec4(col * uGain, a * uOpacity);
      }`,
  });
}

/* soft red glow behind the eye */
export function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    toneMapped: false,
    uniforms: { uI: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uI; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * vec2(1.0, 0.55);
        float r = length((vUv - 0.5) * 2.0);
        float g = 1.0 - smoothstep(0.0, 1.0, r);
        g = g * g * g;
        gl_FragColor = vec4(vec3(0.78, 0.02, 0.08) * g * uI, 1.0);
      }`,
  });
}
