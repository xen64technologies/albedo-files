/**
 * Splash sounds, synthesized (no audio files): a low hum and a soft whoosh.
 * Off by default; only loaded when the visitor turns sound on.
 */
let ctx: AudioContext | null = null;
let humGain: GainNode | null = null;
let oscs: OscillatorNode[] = [];

const ac = () => (ctx ??= new AudioContext());

export function startHum() {
  const c = ac();
  if (c.state === 'suspended') c.resume();
  if (humGain) return;
  humGain = c.createGain();
  humGain.gain.value = 0;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 160;
  lp.connect(humGain).connect(c.destination);
  oscs = [
    [55, 'sawtooth', 0.11],
    [55.5, 'sawtooth', 0.11],
    [110.2, 'sine', 0.05],
  ].map(([f, type, g]) => {
    const o = c.createOscillator();
    o.type = type as OscillatorType;
    o.frequency.value = f as number;
    const og = c.createGain();
    og.gain.value = g as number;
    o.connect(og).connect(lp);
    o.start();
    return o;
  });
  humGain.gain.linearRampToValueAtTime(0.4, c.currentTime + 1.2);
}

export function stopHum(fade = 0.6) {
  if (!ctx || !humGain) return;
  const g = humGain;
  const os = oscs;
  humGain = null;
  oscs = [];
  g.gain.cancelScheduledValues(ctx.currentTime);
  g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
  setTimeout(() => os.forEach((o) => o.stop()), fade * 1000 + 100);
}

/** A soft whoosh, starting `delay` seconds from now. */
export function whoosh(delay = 0) {
  const c = ac();
  const t = c.currentTime + Math.max(0, delay);
  const len = Math.floor(c.sampleRate * 1.1);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(280, t);
  bp.frequency.exponentialRampToValueAtTime(2400, t + 0.8);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.32, t + 0.45);
  g.gain.linearRampToValueAtTime(0, t + 1.05);
  src.connect(bp).connect(g).connect(c.destination);
  src.start(t);
}
