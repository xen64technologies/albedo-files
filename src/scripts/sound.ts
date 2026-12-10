/**
 * Ambient sound — everything is synthesised with the Web Audio API.
 * No audio files, no licensing questions. OFF by default.
 *
 * Trigger an effect from anywhere:
 *   document.dispatchEvent(new CustomEvent('albedo:sfx', { detail: 'whoosh' }))
 */
export type Sfx = 'whoosh' | 'paper' | 'stamp' | 'type' | 'blip' | 'hum' | 'blink' | 'fall' | 'hit';

const KEY = 'albedo-sound';

class AmbientSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  enabled = false;

  private ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // shared white-noise buffer (2 s)
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.buildDrone();
    this.buildMusic();
    return ctx;
  }

  private buildDrone() {
    const ctx = this.ctx!;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.45;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    lp.Q.value = 6;
    lp.connect(this.droneGain);
    this.droneGain.connect(this.master!);

    // detuned low saws — slow beating gives unease
    for (const [f, g] of [[55, 0.12], [55.35, 0.12], [82.4, 0.04]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start();
    }
    // sub sine
    const sub = ctx.createOscillator();
    sub.frequency.value = 36.7;
    const sg = ctx.createGain();
    sg.gain.value = 0.22;
    sub.connect(sg).connect(this.droneGain);
    sub.start();

    // breathy wind: filtered noise
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 400;
    bp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.value = 0.035;
    n.connect(bp).connect(ng).connect(this.droneGain);
    n.start();

    // very slow LFOs on the filters
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 90;
    lfo.connect(lfoAmt).connect(lp.frequency);
    lfo.start();
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.07;
    const lfo2Amt = ctx.createGain();
    lfo2Amt.gain.value = 260;
    lfo2.connect(lfo2Amt).connect(bp.frequency);
    lfo2.start();
  }

  /* ---------- music: a slow, dark music-box melody over a minor chord pad ---------- */
  private musicBus: GainNode | null = null;
  private nextNote = 0;
  private step = 0;
  private melodyIdx = 2;

  private buildMusic() {
    const ctx = this.ctx!;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.55;
    // a soft echo makes single notes feel like a big dark room
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.48;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1800;
    this.musicBus.connect(this.master!);
    this.musicBus.connect(delay);
    delay.connect(tone).connect(fb).connect(delay);
    tone.connect(this.master!);
    // schedule a little ahead of time, so timing stays steady even if the page is busy
    setInterval(() => this.schedule(), 200);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    if (this.nextNote < ctx.currentTime) this.nextNote = ctx.currentTime + 0.1;
    const BEAT = 0.8; // seconds: slow
    // A minor: Am - F - Dm - E, one chord per 8 beats
    const chords = [[45, 52, 57, 60], [41, 48, 53, 57], [38, 45, 50, 53], [40, 47, 52, 56]];
    const scale = [57, 60, 62, 64, 67, 69, 72, 74, 76]; // A minor pentatonic, A3..E5
    while (this.nextNote < ctx.currentTime + 0.6) {
      const t = this.nextNote;
      const bar = Math.floor(this.step / 8) % chords.length;
      if (this.step % 8 === 0) this.pad(chords[bar], t, BEAT * 8);
      // melody: a gentle random walk, with rests
      if (Math.random() < 0.62) {
        this.melodyIdx = Math.max(0, Math.min(scale.length - 1, this.melodyIdx + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
        this.bell(scale[this.melodyIdx], t, 0.16);
      }
      this.step++;
      this.nextNote += BEAT;
    }
  }

  private hz(midi: number) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /** music-box note: sine + a soft octave, quick attack, long fade */
  private bell(midi: number, t: number, vol: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    g.connect(this.musicBus!);
    for (const [mul, amp] of [[1, 1], [2, 0.25], [3.01, 0.08]] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = this.hz(midi) * mul;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.7);
    }
  }

  /** slow swelling chord under the melody */
  private pad(notes: number[], t: number, dur: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 1.6);
    g.gain.setValueAtTime(0.05, t + dur - 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(g).connect(this.musicBus!);
    for (const n of notes) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = this.hz(n);
      o.detune.value = (Math.random() - 0.5) * 8;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.7);
    }
  }

  async setEnabled(on: boolean) {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    if (on) {
      const ctx = this.ensure();
      if (ctx.state !== 'running') await ctx.resume();
      const g = this.master!.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(0.4, ctx.currentTime + 2);
    } else if (this.ctx && this.master) {
      const ctx = this.ctx;
      const g = this.master.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      setTimeout(() => { if (!this.enabled) ctx.suspend(); }, 700);
    }
    document.dispatchEvent(new CustomEvent('albedo:sound', { detail: on }));
  }

  private noise(dur: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1;
    const off = Math.random() * 1.5;
    src.start(ctx.currentTime, off, dur + 0.05);
    return src;
  }

  play(kind: Sfx) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.connect(this.master!);

    if (kind === 'whoosh') {
      const n = this.noise(1.2);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(250, t);
      bp.frequency.exponentialRampToValueAtTime(1800, t + 0.45);
      bp.frequency.exponentialRampToValueAtTime(300, t + 1.1);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.5, t + 0.4);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      n.connect(bp).connect(out);
    } else if (kind === 'paper') {
      // a handful of tiny crinkles
      for (let i = 0; i < 6; i++) {
        const s = t + i * 0.035 + Math.random() * 0.03;
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800 + Math.random() * 2500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.25 * Math.random() + 0.08, s + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.06);
        n.connect(hp).connect(g).connect(out);
        n.start(s, Math.random(), 0.08);
      }
      out.gain.value = 0.8;
    } else if (kind === 'stamp') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.9, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + 0.45);
      const n = this.noise(0.12);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      n.connect(lp).connect(ng).connect(out);
      out.gain.value = 0.9;
    } else if (kind === 'hum') {
      // faint low swell under the splash
      for (const [f, g] of [[48, 0.22], [72.2, 0.06]] as const) {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = g;
        o.connect(og).connect(out);
        o.start(t);
        o.stop(t + 4.6);
      }
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.5, t + 1.4);
      out.gain.setValueAtTime(0.5, t + 3.2);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    } else if (kind === 'blink') {
      // soft, wet: a muffled tick with a tiny pitch drop
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(260, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.07);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.22, t + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + 0.12);
      const n = this.noise(0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.12, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      n.connect(lp).connect(ng).connect(out);
    } else if (kind === 'fall') {
      // deep whoosh: low band sweep plus a falling sub
      const n = this.noise(1.3);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.9;
      bp.frequency.setValueAtTime(90, t);
      bp.frequency.exponentialRampToValueAtTime(700, t + 1.0);
      bp.frequency.exponentialRampToValueAtTime(120, t + 1.25);
      n.connect(bp).connect(out);
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 1.2);
      const og = ctx.createGain();
      og.gain.value = 0.35;
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + 1.3);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.42, t + 1.0);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 1.28);
    } else if (kind === 'hit') {
      // quiet, deep landing
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(80, t);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.6);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + 1.2);
    } else if (kind === 'type' || kind === 'blip') {
      const n = this.noise(0.03);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'type' ? 3200 : 1200;
      bp.Q.value = 3;
      out.gain.setValueAtTime(kind === 'type' ? 0.18 : 0.12, t);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      n.connect(bp).connect(out);
    }
    setTimeout(() => out.disconnect(), kind === 'hum' ? 5000 : 2000);
  }

  /** Was sound left on during a previous page in this session? */
  get remembered() {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  }
}

export const sound = new AmbientSound();

export function sfx(kind: Sfx) {
  document.dispatchEvent(new CustomEvent('albedo:sfx', { detail: kind }));
}

document.addEventListener('albedo:sfx', (e) => sound.play((e as CustomEvent<Sfx>).detail));
