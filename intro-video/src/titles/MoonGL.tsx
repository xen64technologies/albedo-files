import { useEffect, useRef } from 'react';
import { H, W } from './data';

const VERT = `#version 300 es
in vec2 pos; out vec2 vUv;
void main(){ vUv = pos * .5 + .5; gl_Position = vec4(pos, 0., 1.); }`;

/* A sunlit moon: a sphere with procedural craters, maria and relief, lit by a sun whose
 * angle sweeps round from behind. Theta = 128 deg gives exactly the logo's crescent.
 * The unlit side is solid background black, so it eclipses the sky behind it and then vanishes. */
const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 ctr; uniform float R, theta, expo, spin, relief, sheen;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * noise(p); p *= 2.03; a *= .5; } return s; }
vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6))); return fract(sin(p) * 43758.5453); }
float craters(vec3 p){
  vec3 i = floor(p), f = fract(p); float h = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++){
    vec3 g = vec3(x, y, z); vec3 r = h3(i + g);
    if (r.z < .35) continue;
    float d = length(g + r - f); float rad = .22 + .26 * r.x; float t = d / rad;
    h += (t < 1. ? (t*t - 1.) * .55 : 0.) + exp(-pow((t - 1.) * 4.5, 2.)) * .3;
  }
  return h;
}
float height(vec3 p){ return craters(p * 2.6) * .55 + craters(p * 6.5 + 7.) * .22 + fbm(p * 9.) * .35; }
vec3 rotY(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
void main(){
  vec2 q = (vUv * vec2(${W}., ${H}.) - ctr) / R;
  float d = length(q);
  if (d > 1.) { o = vec4(0.); return; }
  vec3 n = vec3(q, sqrt(max(1. - d*d, 0.)));
  vec3 sp = rotY(n, spin + 1.3);
  vec3 t1 = normalize(cross(vec3(0,1,0), n) + vec3(1e-4, 0, 0)); vec3 t2 = cross(n, t1);
  float e = .006; float h0 = height(sp);
  float hx = height(rotY(normalize(n + t1 * e), spin + 1.3)) - h0;
  float hy = height(rotY(normalize(n + t2 * e), spin + 1.3)) - h0;
  vec3 nb = normalize(n - (t1 * hx + t2 * hy) / e * relief * .012);
  vec3 L = vec3(-sin(theta), 0., cos(theta));
  float geo = smoothstep(-.015, .07, dot(n, L));
  float lam = max(dot(nb, L), 0.);
  float maria = smoothstep(.48, .66, fbm(sp * 1.5 + 3.));
  float alb = mix(1., .66, maria) * (.86 + .28 * fbm(sp * 14.));
  // the logo's warm cream; a soft sheen where the sun grazes the limb
  vec3 cream = mix(vec3(.79, .75, .67), vec3(.965, .945, .894), smoothstep(0., .6, lam));
  float graze = pow(max(dot(reflect(-L, nb), vec3(0,0,1)), 1e-4), 18.) * sheen;
  float lit = (lam * 1.45 * alb + graze) * geo * expo;
  // the dark side is solid: it eclipses whatever is behind it, in exactly the background black
  float a = smoothstep(1., 1. - 1.6 / R, d);
  vec3 col = vec3(6., 8., 9.) / 255. + cream * lit;
  o = vec4(col * a, a);
}`;

export type MoonU = { cx: number; cy: number; R: number; theta: number; expo: number; spin: number; relief: number; sheen: number };

/** full-frame WebGL moon. cx, cy in screen px (y down). */
export function MoonGL({ u, opacity }: { u: MoonU; opacity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef<{ gl: WebGL2RenderingContext; loc: Record<string, WebGLUniformLocation | null> } | null>(null);

  useEffect(() => {
    const gl = ref.current!.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: true })!;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(prog, 'pos');
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const loc: Record<string, WebGLUniformLocation | null> = {};
    ['ctr', 'R', 'theta', 'expo', 'spin', 'relief', 'sheen'].forEach((n) => (loc[n] = gl.getUniformLocation(prog, n)));
    st.current = { gl, loc };
  }, []);

  useEffect(() => {
    const s = st.current;
    if (!s) return;
    const { gl, loc } = s;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc.ctr, u.cx, H - u.cy);
    gl.uniform1f(loc.R, u.R);
    gl.uniform1f(loc.theta, u.theta);
    gl.uniform1f(loc.expo, u.expo);
    gl.uniform1f(loc.spin, u.spin);
    gl.uniform1f(loc.relief, u.relief);
    gl.uniform1f(loc.sheen, u.sheen);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  });

  return <canvas ref={ref} width={W} height={H} style={{ position: 'absolute', inset: 0, width: W, height: H, opacity }} />;
}
